/** Data payload Svelte Flow passes to every `note`-typed node. */
export interface NoteNodeData extends Record<string, unknown> {
	/** The referenced note's id; {@link NoteNode} looks up everything else from the stores. */
	noteId: string;
}
