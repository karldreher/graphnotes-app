<script lang="ts">
	import { setContext, untrack } from 'svelte';
	import {
		Background,
		Controls,
		MiniMap,
		SvelteFlow,
		useSvelteFlow,
		type Connection,
		type Edge,
		type Node,
		type OnConnectEnd
	} from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';
	import { noteStore } from '$lib/state/notes.svelte';
	import { templateStore } from '$lib/state/templates.svelte';
	import { linkStore } from '$lib/state/links.svelte';
	import { deriveMentionLinks } from '$lib/templates/mentions';
	import { buildLinkedNotesIndex } from '$lib/templates/links';
	import type { NoteLink } from '$lib/types';
	import NoteNode from './NoteNode.svelte';
	import DeletableEdge from './DeletableEdge.svelte';
	import { LINKED_NOTES_CONTEXT, type LinkedNotesGetter, type NoteNodeData } from './types';

	/** Props for the canvas board. */
	interface Props {
		/** The {@link Workspace.id} whose notes and links this instance renders, and that new notes are created into. */
		workspaceId: string;
	}

	let { workspaceId }: Props = $props();

	const nodeTypes = { note: NoteNode };
	/**
	 * Overrides Svelte Flow's built-in default edge (the bezier curve every
	 * edge here renders as, since none set an explicit `type`) with one that
	 * adds a press-and-hold-to-delete gesture — the only way to remove a link
	 * on a touchscreen, where there's no keyboard for `deleteKey` to catch.
	 */
	const edgeTypes = { default: DeletableEdge };

	/**
	 * Maps a persisted {@link Note} to the Svelte Flow node that renders it.
	 * @param note - The note's id and canvas position.
	 * @returns A Svelte Flow node whose data is just the note id; {@link NoteNode} reads the rest live.
	 */
	function noteToFlowNode(note: { id: string; x: number; y: number }): Node<NoteNodeData> {
		return {
			id: note.id,
			type: 'note',
			position: { x: note.x, y: note.y },
			data: { noteId: note.id, workspaceId }
		};
	}

	/**
	 * Maps a persisted, manually drawn {@link NoteLink} to a selectable/deletable Svelte Flow edge.
	 * @param link - The persisted manual link.
	 * @returns The equivalent Svelte Flow edge.
	 */
	function manualLinkToEdge(link: NoteLink): Edge {
		return { id: link.id, source: link.sourceNoteId, target: link.targetNoteId };
	}

	/**
	 * Maps a derived `@mention` link to a read-only, dashed Svelte Flow edge.
	 * @param link - The derived mention link (id prefixed `mention:`).
	 * @returns A non-selectable, non-deletable Svelte Flow edge styled as dashed.
	 */
	function mentionLinkToEdge(link: NoteLink): Edge {
		return {
			id: link.id,
			source: link.sourceNoteId,
			target: link.targetNoteId,
			style: 'stroke-dasharray: 5 4; stroke: #94a3b8;',
			selectable: false,
			deletable: false,
			focusable: false
		};
	}

	/** This board's notes, scoped to {@link workspaceId}. */
	const workspaceNotes = $derived(noteStore.notes.filter((n) => n.workspaceId === workspaceId));

	/** `@mention` links among this board's notes. Scoped so same-titled notes in different workspaces never link. */
	const mentionLinks = $derived(deriveMentionLinks(workspaceNotes, templateStore.templates));

	/**
	 * Every note's linked notes, built once here from the shared {@link mentionLinks} and read by
	 * each {@link NoteNode} via context, instead of each node re-deriving all links itself.
	 * Manual links are unfiltered: note ids are globally-unique UUIDs, and a manual link can't
	 * reference a note outside this workspace (see NoteLink's TSDoc invariant).
	 */
	const linkedNotesIndex = $derived(
		buildLinkedNotesIndex({
			notes: workspaceNotes,
			templates: templateStore.templates,
			manualLinks: linkStore.links,
			mentionLinks
		})
	);
	setContext<LinkedNotesGetter>(LINKED_NOTES_CONTEXT, () => linkedNotesIndex);

	// svelte-ignore state_referenced_locally -- the three seeds below deliberately snapshot this
	// board's notes/mentions once at mount: `nodes` and `edges` are Svelte Flow's `bind:` state, which
	// it owns from then on (the effect below re-syncs only mention edges). The board fully remounts on
	// workspace switch (see the `{#key}` block in `+page.svelte`), so the snapshot never goes stale.
	// Both endpoints of a manual link share a workspace by construction (see NoteLink's TSDoc),
	// so checking only sourceNoteId is sufficient to scope this board's links.
	const initialNoteIds = new Set(workspaceNotes.map((n) => n.id));
	const initialLinks = linkStore.links.filter((l) => initialNoteIds.has(l.sourceNoteId));

	// svelte-ignore state_referenced_locally -- same one-time snapshot as above.
	let nodes = $state.raw<Node<NoteNodeData>[]>(workspaceNotes.map(noteToFlowNode));
	// svelte-ignore state_referenced_locally -- same one-time snapshot as above.
	let edges = $state.raw<Edge[]>([
		...initialLinks.map(manualLinkToEdge),
		...mentionLinks.map(mentionLinkToEdge)
	]);

	/**
	 * Identity of the current mention-edge set. `mentionLinks` is a fresh array on every note
	 * edit (each keystroke), but the edge set rarely changes; comparing this string instead lets
	 * the effect below skip rebuilding every edge (and Svelte Flow re-diffing them) per keystroke.
	 */
	const mentionEdgeKey = $derived(mentionLinks.map((link) => link.id).join('\n'));

	/**
	 * Keeps `@mention`-derived edges (id-prefixed `mention:`) in sync when the mention set
	 * changes, without touching manually connected edges that Svelte Flow itself owns via
	 * `bind:edges`. `edges` and `mentionLinks` are read inside `untrack` deliberately: this
	 * effect both reads and writes `edges`, and tracking that read would make `edges` one of its
	 * own dependencies — every write would re-trigger it, an infinite loop
	 * (`effect_update_depth_exceeded`); `mentionLinks` is covered by `mentionEdgeKey`, which only
	 * changes when the edge set does.
	 */
	$effect(() => {
		void mentionEdgeKey;
		const freshMentionEdges = untrack(() => mentionLinks).map(mentionLinkToEdge);
		const manual = untrack(() => edges).filter((edge) => !edge.id.startsWith('mention:'));
		edges = [...manual, ...freshMentionEdges];
	});

	const { screenToFlowPosition } = useSvelteFlow();

	let pickerPosition = $state<{ x: number; y: number } | null>(null);

	/** Ids of notes created this session, in creation order — a Ctrl+Z/Cmd+Z undo stack for note creation. */
	let createdNoteIds = $state.raw<string[]>([]);

	/**
	 * Opens the new-note template picker anchored at a viewport position.
	 * @param clientX - Viewport x-coordinate to anchor the picker at.
	 * @param clientY - Viewport y-coordinate to anchor the picker at.
	 * @returns Nothing.
	 */
	function openPickerAt(clientX: number, clientY: number): void {
		pickerPosition = { x: clientX, y: clientY };
	}

	/**
	 * Creates a note of `templateId` at the picker's last opened position and closes it.
	 * @param templateId - The {@link Template.id} to instantiate.
	 * @returns Nothing.
	 */
	function placeTemplate(templateId: string): void {
		if (!pickerPosition) return;
		const flowPosition = screenToFlowPosition({ x: pickerPosition.x, y: pickerPosition.y });
		const note = noteStore.create(templateId, workspaceId, flowPosition.x, flowPosition.y);
		nodes = [...nodes, noteToFlowNode(note)];
		createdNoteIds = [...createdNoteIds, note.id];
		pickerPosition = null;
	}

	/**
	 * Undoes the most recent note creation (Ctrl+Z / Cmd+Z): removes that
	 * note, its links, and its flow node, then targets the creation before
	 * it on the next press. Ignored while focus is in a text input or
	 * contenteditable, so it doesn't fight the browser's native text-undo
	 * while editing a note field.
	 * @param event - The keydown event to check and possibly consume.
	 * @returns Nothing.
	 */
	function handleUndoKeydown(event: KeyboardEvent): void {
		if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey) {
			return;
		}
		const target = event.target;
		if (
			target instanceof HTMLElement &&
			(target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
		) {
			return;
		}
		const id = createdNoteIds.at(-1);
		if (!id) return;
		event.preventDefault();
		createdNoteIds = createdNoteIds.slice(0, -1);
		noteStore.remove(id);
		linkStore.removeForNotes([id]);
		nodes = nodes.filter((node) => node.id !== id);
		edges = edges.filter((edge) => edge.source !== id && edge.target !== id);
	}

	/**
	 * Persists a note's final position once the user releases a drag.
	 * @param dragStop - The drag-stop payload; its `targetNode` is the dragged node, with final position.
	 * @returns Nothing.
	 */
	function handleNodeDragStop(dragStop: { targetNode: Node<NoteNodeData> | null }): void {
		if (!dragStop.targetNode) return;
		noteStore.move(
			dragStop.targetNode.id,
			dragStop.targetNode.position.x,
			dragStop.targetNode.position.y
		);
	}

	/**
	 * Rejects connections a manual link should never represent: a note dragged onto
	 * itself, or a second link in a direction that already has one. Svelte Flow calls
	 * this during the drag rather than on drop, so a rejected connection shows the
	 * invalid-connection styling and never reaches {@link handleConnect} — checking
	 * inside `onconnect` would be too late, since the edge is pushed into the bound
	 * `edges` array before that fires and would linger on screen unpersisted.
	 * Only manual links are consulted; shadowing a derived `@mention` edge with an
	 * explicit link is legitimate.
	 * @param connection - The candidate connection's `source` and `target` note ids.
	 * @returns `true` when the link may be created.
	 */
	function isValidConnection(connection: Edge | Connection): boolean {
		return linkStore.canConnect(connection.source, connection.target);
	}

	/**
	 * Persists a manually drawn connection once Svelte Flow has added it to the bound edges.
	 * @param connection - The new connection's `source` and `target` note ids.
	 * @returns Nothing.
	 */
	function handleConnect(connection: { source: string; target: string }): void {
		linkStore.connect(connection.source, connection.target);
	}

	/**
	 * Falls back to a whole-card hit test when a connection drag is released
	 * away from the small handle dot Svelte Flow itself snaps to within its
	 * own `connectionRadius`. Runs in the same pointer-up call stack as
	 * `onconnect`/{@link handleConnect}, after it: a non-null `toNode` here
	 * means Svelte Flow's own near-the-dot attempt already ran (successfully
	 * or not), so there is nothing left for this fallback to do.
	 * @param event - The event that ended the drag. A touch release reports
	 * its final position via `changedTouches`, since `touches` is already
	 * empty by the time `touchend` fires.
	 * @param connectionState - The drag's final state; `fromNode`/`fromHandle`
	 * identify where it started, and are `null` when no drag was in progress.
	 * @returns Nothing.
	 */
	const handleConnectEnd: OnConnectEnd = (event, connectionState) => {
		if (!connectionState.fromNode || connectionState.toNode) return;

		const client =
			event instanceof MouseEvent
				? { x: event.clientX, y: event.clientY }
				: { x: event.changedTouches[0].clientX, y: event.changedTouches[0].clientY };
		const point = screenToFlowPosition(client);

		const target = nodes.find(
			(node) =>
				node.id !== connectionState.fromNode.id &&
				point.x >= node.position.x &&
				point.x <= node.position.x + (node.measured?.width ?? 0) &&
				point.y >= node.position.y &&
				point.y <= node.position.y + (node.measured?.height ?? 0)
		);
		if (!target) return;

		// TODO: once account-level settings add more than the 2 anchors notes
		// have today, this is where the anchor nearest the opposing card would
		// be picked instead of always connecting to this note's one target handle.
		const [sourceId, targetId] =
			connectionState.fromHandle.type === 'source'
				? [connectionState.fromNode.id, target.id]
				: [target.id, connectionState.fromNode.id];
		if (!linkStore.canConnect(sourceId, targetId)) return;

		const link = linkStore.connect(sourceId, targetId);
		if (link) edges = [...edges, manualLinkToEdge(link)];
	};

	/**
	 * Mirrors deletions Svelte Flow already applied to the bound arrays back into the stores.
	 * @param deleted - The `nodes` and `edges` Svelte Flow just removed.
	 * @returns Nothing.
	 */
	function handleDelete(deleted: { nodes: Node[]; edges: Edge[] }): void {
		const deletedIds = deleted.nodes.map((node) => node.id);
		noteStore.removeMany(deletedIds);
		linkStore.removeForNotes(deletedIds);
		linkStore.removeByEndpoints(deleted.edges);
		// Keep the undo stack accurate: a note deleted this way is no longer there to undo.
		const gone = new Set(deletedIds);
		createdNoteIds = createdNoteIds.filter((id) => !gone.has(id));
	}
</script>

<svelte:window onkeydown={handleUndoKeydown} />

<div class="relative h-full w-full">
	<SvelteFlow
		bind:nodes
		bind:edges
		{nodeTypes}
		{edgeTypes}
		fitView
		deleteKey={['Backspace', 'Delete']}
		onpaneclick={({ event }) => openPickerAt(event.clientX, event.clientY)}
		onnodedragstop={handleNodeDragStop}
		{isValidConnection}
		onconnect={handleConnect}
		onconnectend={handleConnectEnd}
		ondelete={handleDelete}
		proOptions={{ hideAttribution: true }}
	>
		<Background />
		<Controls />
		<MiniMap pannable zoomable class="!hidden sm:!block" />
	</SvelteFlow>

	<button
		onclick={(e) => {
			const rect = e.currentTarget.getBoundingClientRect();
			openPickerAt(rect.left, rect.bottom + 8);
		}}
		class="absolute top-4 left-4 z-10 rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg hover:bg-slate-700"
	>
		+ New Note
	</button>

	{#if pickerPosition}
		<button
			class="fixed inset-0 z-10 cursor-default appearance-none border-0 bg-transparent p-0"
			aria-label="Close template picker"
			onclick={() => (pickerPosition = null)}
		></button>
		<div
			class="fixed z-20 w-52 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl"
			style={`left:${pickerPosition.x}px; top:${pickerPosition.y}px;`}
		>
			<p class="px-2 py-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
				New note from
			</p>
			{#each templateStore.templates as template (template.id)}
				<button
					onclick={() => placeTemplate(template.id)}
					class="block w-full rounded-md px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100"
				>
					{template.name}
				</button>
			{/each}
			{#if templateStore.templates.length === 0}
				<p class="px-2 py-2 text-xs text-slate-400">
					No templates yet. Create one in the <a href="/templates" class="underline">Templates</a>
					tab.
				</p>
			{/if}
		</div>
	{/if}
</div>
