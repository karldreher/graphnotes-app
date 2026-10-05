import { createLocalStorageAdapter } from '../storage';
import type { NoteLink } from '../types';

const storage = createLocalStorageAdapter();

/**
 * Builds the direction-sensitive key identifying a link by its endpoints.
 * @param sourceNoteId - The {@link Note.id} the link starts from.
 * @param targetNoteId - The {@link Note.id} the link points to.
 * @returns A key unique per ordered (source, target) pair.
 */
function pairKey(sourceNoteId: string, targetNoteId: string): string {
	return `${sourceNoteId}->${targetNoteId}`;
}

/**
 * Reactive singleton owning manually drawn, persisted connections between
 * notes. Does not include `@mention`-derived links — those are computed on
 * the fly by `src/lib/templates/mentions.ts` and never stored here.
 */
class LinkStore {
	/**
	 * All manual note links, reactive via Svelte 5 runes. Self-links are dropped on
	 * load: earlier builds let a note be dragged onto itself, so previously saved
	 * data can still contain rows {@link connect} would reject today.
	 */
	links = $state<NoteLink[]>(storage.loadLinks().filter((l) => l.sourceNoteId !== l.targetNoteId));

	/** Keys of every existing link's endpoints, rebuilt only when {@link links} changes, so {@link canConnect} is O(1). */
	private connectedPairs = $derived(
		new Set(this.links.map((l) => pairKey(l.sourceNoteId, l.targetNoteId)))
	);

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
		return !this.connectedPairs.has(pairKey(sourceNoteId, targetNoteId));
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
	 * Removes every manual link whose endpoints match one of `edges`, in one
	 * pass and one persist. Svelte Flow reports deleted edges by endpoints
	 * rather than by link id.
	 * @param edges - Deleted edges' `source` / `target` note ids.
	 * @returns Nothing.
	 */
	removeByEndpoints(edges: { source: string; target: string }[]): void {
		if (edges.length === 0) return;
		const doomed = new Set(edges.map((e) => pairKey(e.source, e.target)));
		this.links = this.links.filter((l) => !doomed.has(pairKey(l.sourceNoteId, l.targetNoteId)));
		this.persist();
	}

	/**
	 * Removes every manual link touching any note in `noteIds` in one batch, so
	 * deleting several notes (or a whole workspace) persists once instead of
	 * once per note.
	 * @param noteIds - The {@link Note.id}s whose links should all be removed.
	 * @returns Nothing.
	 */
	removeForNotes(noteIds: string[]): void {
		if (noteIds.length === 0) return;
		const removed = new Set(noteIds);
		this.links = this.links.filter(
			(l) => !removed.has(l.sourceNoteId) && !removed.has(l.targetNoteId)
		);
		this.persist();
	}

	private persist(): void {
		storage.saveLinks(this.links);
	}
}

/** Singleton link store for the whole app. */
export const linkStore = new LinkStore();
