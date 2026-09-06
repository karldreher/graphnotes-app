import { createLocalStorageAdapter } from '../storage';
import type { Note } from '../types';

const storage = createLocalStorageAdapter();

/**
 * Reactive singleton owning the collection of notes placed on the canvas.
 * Every mutating method persists the full collection via {@link storage}
 * immediately after applying the change.
 */
class NoteStore {
	/** All notes, reactive via Svelte 5 runes. */
	notes = $state<Note[]>(storage.loadNotes());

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
		const note = this.notes.find((n) => n.id === id);
		if (!note) return;
		note.x = x;
		note.y = y;
		note.updatedAt = new Date().toISOString();
		this.persist();
	}

	/**
	 * Merges `patch` into a note's field `data`. No-op if the id doesn't exist.
	 * @param id - The {@link Note.id} to update.
	 * @param patch - Field values to merge into the note's existing `data`.
	 * @returns Nothing.
	 */
	updateData(id: string, patch: Note['data']): void {
		const note = this.notes.find((n) => n.id === id);
		if (!note) return;
		Object.assign(note.data, patch);
		note.updatedAt = new Date().toISOString();
		this.persist();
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
		return this.notes.find((n) => n.id === id);
	}

	/**
	 * Deletes a note by id. Also exits edit mode if the deleted note held it —
	 * otherwise `editingNoteId` would keep pointing at a note that no longer
	 * exists, permanently blocking every other note's Edit button (see
	 * `editingBlocked` in `NoteNode.svelte`) until the page is reloaded.
	 * @param id - The {@link Note.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.notes = this.notes.filter((n) => n.id !== id);
		this.stopEditing(id);
		this.persist();
	}

	/**
	 * Deletes every note belonging to `workspaceId` in one batch, exiting edit
	 * mode if the note that held it is among them. Used when a workspace is
	 * deleted; link cleanup is the caller's responsibility (see
	 * `WorkspaceStore.remove`, which also calls `linkStore.removeForNotes`).
	 * @param workspaceId - The {@link Workspace.id} whose notes should all be deleted.
	 * @returns Nothing.
	 */
	removeForWorkspace(workspaceId: string): void {
		const removedIds = new Set(
			this.notes.filter((n) => n.workspaceId === workspaceId).map((n) => n.id)
		);
		if (removedIds.size === 0) return;
		this.notes = this.notes.filter((n) => !removedIds.has(n.id));
		if (this.editingNoteId !== null && removedIds.has(this.editingNoteId)) {
			this.editingNoteId = null;
		}
		this.persist();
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

	private persist(): void {
		storage.saveNotes(this.notes);
	}
}

/** Singleton note store for the whole app. */
export const noteStore = new NoteStore();
