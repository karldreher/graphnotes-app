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
