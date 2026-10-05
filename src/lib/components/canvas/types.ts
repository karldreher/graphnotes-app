import type { Note } from '$lib/types';

/** Data payload Svelte Flow passes to every `note`-typed node. */
export interface NoteNodeData extends Record<string, unknown> {
	/** The referenced note's id; {@link NoteNode} looks up everything else from the stores. */
	noteId: string;
	/**
	 * The {@link Workspace.id} this node's board is scoped to, so {@link NoteNode}
	 * can resolve `@mention`/link matches only against notes in the same
	 * workspace, instead of matching titles across every workspace.
	 */
	workspaceId: string;
}

/** Svelte context key under which {@link CanvasBoard} shares its {@link LinkedNotesGetter} with every {@link NoteNode}. */
export const LINKED_NOTES_CONTEXT = Symbol('linked-notes');

/**
 * Reads the board's linked-notes index, computed once per board (not once per
 * note) and rebuilt whenever notes, templates, or links change. A getter, not
 * the map itself, so a reader inside `$derived` stays reactive.
 * @returns Each note id's linked notes, sorted by title; notes with none have no entry.
 */
export type LinkedNotesGetter = () => Map<string, Note[]>;
