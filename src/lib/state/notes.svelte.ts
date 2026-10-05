import { createLocalStorageAdapter } from '../storage';
import type { Note } from '../types';

const storage = createLocalStorageAdapter();

/** Quiet period before a burst of field edits / moves is written to storage. */
const SAVE_DEBOUNCE_MS = 300;

/**
 * Reactive singleton owning the collection of notes placed on the canvas.
 * Every mutating method persists the full collection via {@link storage}
 * immediately after applying the change.
 */
class NoteStore {
	/** All notes, reactive via Svelte 5 runes. */
	notes = $state<Note[]>(storage.loadNotes());

	/** Notes indexed by id, rebuilt only when the collection's membership changes. */
	private byId = $derived(new Map(this.notes.map((n) => [n.id, n])));

	/** Ids of every template at least one note references, rebuilt only when the collection changes. */
	usedTemplateIds = $derived(new Set(this.notes.map((n) => n.templateId)));

	/** Pending debounced-save timer, or `null` when nothing is waiting to be saved. */
	private saveTimer: ReturnType<typeof setTimeout> | null = null;

	/** Id of the note currently in edit mode canvas-wide, or `null` if none is. Runtime UI state, not persisted. */
	editingNoteId = $state<string | null>(null);

	/**
	 * Creates a new note of `templateId` at canvas position `(x, y)` and returns it.
	 * @param templateId - The {@link Template.id} the new note is an instance of.
	 * @param workspaceId - The {@link Workspace.id} this note belongs to.
	 * @param x - Initial canvas x-position.
	 * @param y - Initial canvas y-position.
	 * @returns The newly created note.
	 */
	create(templateId: string, workspaceId: string, x: number, y: number): Note {
		const now = new Date().toISOString();
		const note: Note = {
			id: crypto.randomUUID(),
			templateId,
			workspaceId,
			x,
			y,
			data: {},
			createdAt: now,
			updatedAt: now
		};
		this.notes.push(note);
		this.persist();
		return note;
	}

	/**
	 * Updates a note's canvas position after a drag. No-op if the id doesn't exist.
	 * @param id - The {@link Note.id} to move.
	 * @param x - New canvas x-position.
	 * @param y - New canvas y-position.
	 * @returns Nothing.
	 */
	move(id: string, x: number, y: number): void {
		const note = this.byId.get(id);
		if (!note) return;
		note.x = x;
		note.y = y;
		note.updatedAt = new Date().toISOString();
		this.persistSoon();
	}

	/**
	 * Merges `patch` into a note's field `data`. No-op if the id doesn't exist.
	 * @param id - The {@link Note.id} to update.
	 * @param patch - Field values to merge into the note's existing `data`.
	 * @returns Nothing.
	 */
	updateData(id: string, patch: Note['data']): void {
		const note = this.byId.get(id);
		if (!note) return;
		Object.assign(note.data, patch);
		note.updatedAt = new Date().toISOString();
		this.persistSoon();
	}

	/**
	 * Attempts to put a note into edit mode. Enforces that only one note can be
	 * edited at a time: fails if a different note already holds edit mode.
	 * @param id - The {@link Note.id} to start editing.
	 * @returns `true` if edit mode was entered, `false` if another note is already being edited.
	 */
	startEditing(id: string): boolean {
		if (this.editingNoteId !== null && this.editingNoteId !== id) return false;
		this.editingNoteId = id;
		return true;
	}

	/**
	 * Exits edit mode for a note. No-op if a different note currently holds edit mode.
	 * @param id - The {@link Note.id} to stop editing.
	 * @returns Nothing.
	 */
	stopEditing(id: string): void {
		if (this.editingNoteId === id) this.editingNoteId = null;
	}

	/**
	 * Looks up a note by id.
	 * @param id - The {@link Note.id} to look up.
	 * @returns The matching note, or `undefined` if none exists.
	 */
	get(id: string): Note | undefined {
		return this.byId.get(id);
	}

	/**
	 * Deletes a note by id. See {@link removeMany}.
	 * @param id - The {@link Note.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.removeMany([id]);
	}

	/**
	 * Deletes every note in `ids` in one pass and one persist. Also exits edit
	 * mode if a deleted note held it — otherwise `editingNoteId` would keep
	 * pointing at a note that no longer exists, permanently blocking every other
	 * note's Edit button (see `editingBlocked` in `NoteNode.svelte`) until the
	 * page is reloaded. Link cleanup is the caller's responsibility.
	 * @param ids - The {@link Note.id}s to delete; unknown ids are ignored.
	 * @returns Nothing.
	 */
	removeMany(ids: string[]): void {
		if (ids.length === 0) return;
		const removed = new Set(ids);
		this.notes = this.notes.filter((n) => !removed.has(n.id));
		if (this.editingNoteId !== null && removed.has(this.editingNoteId)) this.editingNoteId = null;
		this.persist();
	}

	/**
	 * Deletes every note belonging to `workspaceId` in one batch. Used when a
	 * workspace is deleted; link cleanup is the caller's responsibility, using
	 * the returned ids (see `WorkspaceStore.remove`).
	 * @param workspaceId - The {@link Workspace.id} whose notes should all be deleted.
	 * @returns The ids of the notes that were deleted.
	 */
	removeForWorkspace(workspaceId: string): string[] {
		const removedIds = this.notes.filter((n) => n.workspaceId === workspaceId).map((n) => n.id);
		this.removeMany(removedIds);
		return removedIds;
	}

	/**
	 * Backfills `workspaceId` onto any notes persisted before workspaces
	 * existed, assigning `defaultWorkspaceId`. A no-op (and doesn't persist)
	 * once every note already has one. Lives on `NoteStore` rather than
	 * `WorkspaceStore` so it can mutate `this.notes` directly; `WorkspaceStore`'s
	 * constructor calls it exactly once, passing its seeded/resolved default
	 * workspace's id — this keeps the import edge one-directional
	 * (`workspaces.svelte.ts` → `notes.svelte.ts`), avoiding a cycle.
	 * @param defaultWorkspaceId - The {@link Workspace.id} to assign to any note missing one.
	 * @returns Nothing.
	 */
	backfillMissingWorkspaceId(defaultWorkspaceId: string): void {
		let changed = false;
		for (const note of this.notes) {
			// `!note.workspaceId` is a runtime guard, not a type-level one: legacy JSON loaded via
			// `readJson<Note[]>` is blindly cast, so a pre-migration record can lack this field at
			// runtime even though TS believes it's always a `string`.
			if (!note.workspaceId) {
				note.workspaceId = defaultWorkspaceId;
				changed = true;
			}
		}
		if (changed) this.persist();
	}

	/**
	 * Registers listeners that flush any pending debounced save when the page is
	 * hidden or unloaded, so a trailing {@link persistSoon} is never lost.
	 */
	constructor() {
		if (typeof window === 'undefined') return;
		const flush = () => {
			if (this.saveTimer !== null) this.persist();
		};
		window.addEventListener('pagehide', flush);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'hidden') flush();
		});
	}

	/**
	 * Saves the full collection now, cancelling any pending {@link persistSoon}.
	 * @returns Nothing.
	 */
	private persist(): void {
		if (this.saveTimer !== null) clearTimeout(this.saveTimer);
		this.saveTimer = null;
		storage.saveNotes(this.notes);
	}

	/**
	 * Schedules a save after {@link SAVE_DEBOUNCE_MS} of quiet, coalescing a burst
	 * of per-keystroke / per-drag-frame edits into one full-collection serialization.
	 * @returns Nothing.
	 */
	private persistSoon(): void {
		if (this.saveTimer !== null) clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => this.persist(), SAVE_DEBOUNCE_MS);
	}
}

/** Singleton note store for the whole app. */
export const noteStore = new NoteStore();
