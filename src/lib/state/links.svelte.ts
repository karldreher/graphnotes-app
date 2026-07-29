import { createLocalStorageAdapter } from '../storage';
import type { NoteLink } from '../types';

const storage = createLocalStorageAdapter();

/**
 * Reactive singleton owning manually drawn, persisted connections between
 * notes. Does not include `@mention`-derived links — those are computed on
 * the fly by `src/lib/templates/mentions.ts` and never stored here.
 */
class LinkStore {
	/** All manual note links, reactive via Svelte 5 runes. */
	links = $state<NoteLink[]>(storage.loadLinks());

	/**
	 * Draws a new manual link from `sourceNoteId` to `targetNoteId` and returns it.
	 * @param sourceNoteId - The {@link Note.id} the link starts from.
	 * @param targetNoteId - The {@link Note.id} the link points to.
	 * @returns The newly created link.
	 */
	connect(sourceNoteId: string, targetNoteId: string): NoteLink {
		const link: NoteLink = {
			id: crypto.randomUUID(),
			sourceNoteId,
			targetNoteId,
			createdAt: new Date().toISOString()
		};
		this.links.push(link);
		this.persist();
		return link;
	}

	/**
	 * Removes a manual link by id.
	 * @param id - The {@link NoteLink.id} to remove.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.links = this.links.filter((l) => l.id !== id);
		this.persist();
	}

	/**
	 * Removes every manual link touching `noteId`, used when a note is deleted.
	 * @param noteId - The {@link Note.id} whose links should be removed.
	 * @returns Nothing.
	 */
	removeForNote(noteId: string): void {
		this.links = this.links.filter((l) => l.sourceNoteId !== noteId && l.targetNoteId !== noteId);
		this.persist();
	}

	private persist(): void {
		storage.saveLinks(this.links);
	}
}

/** Singleton link store for the whole app. */
export const linkStore = new LinkStore();
