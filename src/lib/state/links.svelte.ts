import { createLocalStorageAdapter } from '../storage';
import type { NoteLink } from '../types';
import { newId, now } from './entity';
import { EntityStore } from './entityStore.svelte';

const storage = createLocalStorageAdapter();

/**
 * Reactive singleton owning manually drawn, persisted connections between
 * notes. Does not include `@mention`-derived links — those are computed on
 * the fly by `src/lib/templates/mentions.ts` and never stored here.
 */
class LinkStore extends EntityStore<NoteLink> {
	/**
	 * All manual note links, reactive via Svelte 5 runes.
	 * @returns The current collection of manual links.
	 */
	get links(): NoteLink[] {
		return this.items;
	}

	/**
	 * Self-links are dropped on load: earlier builds let a note be dragged onto
	 * itself, so previously saved data can still contain rows {@link connect}
	 * would reject today.
	 */
	constructor() {
		super(
			storage.loadLinks().filter((l) => l.sourceNoteId !== l.targetNoteId),
			storage.saveLinks
		);
	}

	/**
	 * Draws a new manual link from `sourceNoteId` to `targetNoteId` and returns it.
	 * A note linked to itself carries no meaning here (the `@mention` path skips
	 * self-references for the same reason), and a second link in a direction that
	 * already has one adds nothing but an overlapping edge — both are refused.
	 * The opposite direction is a distinct link and is always allowed.
	 * @param sourceNoteId - The {@link Note.id} the link starts from.
	 * @param targetNoteId - The {@link Note.id} the link points to.
	 * @returns The newly created link, or `null` if it was a self-link or a
	 * duplicate of an existing link in the same direction.
	 */
	connect(sourceNoteId: string, targetNoteId: string): NoteLink | null {
		if (!this.canConnect(sourceNoteId, targetNoteId)) return null;

		const link: NoteLink = {
			id: newId(),
			sourceNoteId,
			targetNoteId,
			createdAt: now()
		};
		this.links.push(link);
		this.persist();
		return link;
	}

	/**
	 * Reports whether a manual link may be drawn from `sourceNoteId` to
	 * `targetNoteId`. Split out of {@link connect} so the canvas can consult the
	 * same rule mid-drag and reject the connection before Svelte Flow creates it.
	 * @param sourceNoteId - The {@link Note.id} the candidate link starts from.
	 * @param targetNoteId - The {@link Note.id} the candidate link points to.
	 * @returns `false` for a self-link or a duplicate of an existing link in the
	 * same direction, `true` otherwise.
	 */
	canConnect(sourceNoteId: string, targetNoteId: string): boolean {
		if (sourceNoteId === targetNoteId) return false;
		return !this.links.some(
			(l) => l.sourceNoteId === sourceNoteId && l.targetNoteId === targetNoteId
		);
	}

	/**
	 * Removes a manual link by id.
	 * @param id - The {@link NoteLink.id} to remove.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.removeById(id);
	}

	/**
	 * Removes every manual link touching `noteId`, used when a note is deleted.
	 * @param noteId - The {@link Note.id} whose links should be removed.
	 * @returns Nothing.
	 */
	removeForNote(noteId: string): void {
		this.items = this.items.filter((l) => l.sourceNoteId !== noteId && l.targetNoteId !== noteId);
		this.persist();
	}

	/**
	 * Removes every manual link touching any note in `noteIds` in one batch — a
	 * plural counterpart to {@link removeForNote} used when a workspace is
	 * deleted and all its notes are removed together, so this persists once
	 * instead of once per note.
	 * @param noteIds - The {@link Note.id}s whose links should all be removed.
	 * @returns Nothing.
	 */
	removeForNotes(noteIds: string[]): void {
		if (noteIds.length === 0) return;
		const removed = new Set(noteIds);
		this.items = this.items.filter(
			(l) => !removed.has(l.sourceNoteId) && !removed.has(l.targetNoteId)
		);
		this.persist();
	}
}

/** Singleton link store for the whole app. */
export const linkStore = new LinkStore();
