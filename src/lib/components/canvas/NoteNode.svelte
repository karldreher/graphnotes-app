<script lang="ts">
	import { getContext, type Component } from 'svelte';
	import {
		Handle,
		Position,
		useConnection,
		useInternalNode,
		useNodeConnections,
		useSvelteFlow,
		useViewport,
		type Node,
		type NodeProps
	} from '@xyflow/svelte';
	import { noteStore } from '$lib/state/notes.svelte';
	import { templateStore } from '$lib/state/templates.svelte';
	import { linkStore } from '$lib/state/links.svelte';
	import { parseTemplateDefinition } from '$lib/templates/parser';
	import { slugifyTitle, titleOf } from '$lib/templates/mentions';
	import StringField from '$lib/components/fields/StringField.svelte';
	import NumberField from '$lib/components/fields/NumberField.svelte';
	import BooleanField from '$lib/components/fields/BooleanField.svelte';
	import MarkdownField from '$lib/components/fields/MarkdownField.svelte';
	import DateField from '$lib/components/fields/DateField.svelte';
	import LinksField from '$lib/components/fields/LinksField.svelte';
	import type { FieldType, FieldValue } from '$lib/types';
	import { LINKED_NOTES_CONTEXT, type LinkedNotesGetter, type NoteNodeData } from './types';

	/** The props every storage-backed field component (StringField, NumberField, ...) accepts. */
	interface FieldComponentProps {
		/** Field label shown with the value. */
		label: string;
		/** Current field value. */
		value: FieldValue;
		/** `'view'` renders read-only content; `'edit'` renders an input. */
		mode: 'view' | 'edit';
		/** Tab order position for this field's input. */
		tabindex: number;
		/** Called with the new value on edit. */
		onChange: (value: FieldValue) => void;
		/** Called with the raw keydown event, for Enter-to-save. */
		onKeydown: (event: KeyboardEvent) => void;
	}

	/** How one field type renders: its component, and the value shown when the note has none stored. */
	interface FieldRenderer {
		/** The field's view/edit component. */
		component: Component<FieldComponentProps>;
		/** Default for a missing key (a new field, or a note older than its template's latest edit). */
		empty: FieldValue;
	}

	/**
	 * Widens a field component's narrow `value`/`onChange` types (e.g. `string`) to
	 * {@link FieldValue}. Safe because {@link FIELD_RENDERERS} pairs each component only with
	 * its own field type, and `Note.data` holds that type's storage shape for that key; only the
	 * runtime `field.type` (from a template parsed at runtime) proves which union member a key
	 * holds, which the compiler can't see. `empty` covers a missing key.
	 * @param component - A field component whose props match {@link FieldComponentProps} except for the `value` type.
	 * @returns The same component, typed to accept any {@link FieldValue}.
	 */
	function widen(component: unknown): Component<FieldComponentProps> {
		return component as Component<FieldComponentProps>;
	}

	/**
	 * Renderer per field type. `date` is stored as a `number` (epoch ms; see `src/lib/date.ts`).
	 * `links` is `null`: it's computed from link relationships, not stored, and always rendered
	 * once at the bottom of the card regardless of where the template declares it.
	 */
	const FIELD_RENDERERS: Record<FieldType, FieldRenderer | null> = {
		string: { component: widen(StringField), empty: '' },
		number: { component: widen(NumberField), empty: 0 },
		boolean: { component: widen(BooleanField), empty: false },
		date: { component: widen(DateField), empty: 0 },
		markdown: { component: widen(MarkdownField), empty: '' },
		links: null
	};

	let { data, positionAbsoluteX, positionAbsoluteY }: NodeProps<Node<NoteNodeData>> = $props();

	const note = $derived(noteStore.get(data.noteId));
	const template = $derived(note ? templateStore.get(note.templateId) : undefined);
	const fields = $derived(template ? parseTemplateDefinition(template.definition).fields : []);

	/** Whether this note is showing editable inputs (`true`) or read-only rendered content. */
	const editing = $derived(noteStore.editingNoteId === data.noteId);
	/** Whether a different note is currently being edited, so this note's Edit button should be disabled. */
	const editingBlocked = $derived(
		noteStore.editingNoteId !== null && noteStore.editingNoteId !== data.noteId
	);
	/** Whether the note's title field is set to a non-blank value, gating Enter-to-save. */
	const hasTitle = $derived(note !== undefined && titleOf(note).trim() !== '');

	/**
	 * The board's shared linked-notes index, computed once per board by `CanvasBoard` (scoped to
	 * its workspace, so same-titled notes in different workspaces never link) rather than per node.
	 * `getContext` can only run during component init, which is where this line is.
	 */
	const getLinkedNotesIndex = getContext<LinkedNotesGetter>(LINKED_NOTES_CONTEXT);

	/** This note's linked notes, reduced to what `LinksField` needs to render badges. */
	const linkedNotes = $derived(
		(getLinkedNotesIndex().get(data.noteId) ?? []).map((linked) => ({
			id: linked.id,
			slug: slugifyTitle(titleOf(linked))
		}))
	);

	const { deleteElements, fitView } = useSvelteFlow();

	/**
	 * Navigates the canvas to `noteId`'s note, animating the viewport so the
	 * node is centered and fully visible. Used by a `links` field's badges to
	 * jump to the linked note.
	 * @param noteId - The {@link Note.id} to navigate to.
	 * @returns Nothing.
	 */
	function navigateToNote(noteId: string): void {
		fitView({ nodes: [{ id: noteId }], duration: 400, maxZoom: 1.5 });
	}

	/*
	 * Connections are looked up per handle, not per node: a note is very often wired
	 * on one side only, and pinning both handles whenever the note had any edge left
	 * an orphan dot floating on the unused side. Neither hook takes an `id` — inside
	 * a custom node they read the node id from Svelte Flow's context, which also
	 * avoids capturing `data.noteId` non-reactively at setup.
	 */
	const targetConnections = useNodeConnections({ handleType: 'target' });
	const sourceConnections = useNodeConnections({ handleType: 'source' });
	const connection = useConnection();
	const viewport = useViewport();
	/**
	 * This note's live measured size, for the whole-card hit test below.
	 * `NodeProps.width`/`.height` (unlike `positionAbsoluteX`/`positionAbsoluteY`)
	 * are only a node's explicit size *override* — `noteToFlowNode` never sets
	 * one, so they're always `undefined` here. The actual rendered size only
	 * ever reaches `measured.width`/`.height` on the internal node record.
	 */
	// svelte-ignore state_referenced_locally -- `data.noteId` is this node's stable identity for
	// its whole lifetime (Svelte Flow tears down and remounts the component if a node's id ever
	// changes, the same guarantee @xyflow/svelte's own NodeWrapper relies on for its `let { id }`).
	const internalNode = useInternalNode(data.noteId);

	/**
	 * Whether this note's whole card is the current, valid drop target of an
	 * in-progress connection drag started on some other note — not just its
	 * tiny handle dot. `connection.current.pointer` is container-relative
	 * screen pixels (an `@xyflow/system` internal detail, not flow
	 * coordinates), so it's converted through the current viewport pan/zoom
	 * before being rectangle-tested against this node's own flow-space bounds.
	 * `fromHandle.type` decides which end of the eventual link `fromNode` is:
	 * a drag can start from either this note's target or source dot (neither
	 * sets `isConnectableStart={false}`), so when it started on a target
	 * handle, `fromNode` is the link's target and this hovered note is the
	 * source, not the other way around.
	 * @returns `true` while a connection drag is in progress, aimed at this
	 * note's card, and {@link LinkStore.canConnect} allows it. Only ever
	 * considers this note's single target handle today; a future
	 * account-level setting adding more anchors per note would pick among
	 * them here instead.
	 */
	const isValidDropTarget = $derived.by(() => {
		const c = connection.current;
		if (!c.inProgress || c.fromNode.id === data.noteId) return false;

		const width = internalNode.current?.measured.width;
		const height = internalNode.current?.measured.height;
		if (width == null || height == null) return false;

		const flowX = (c.pointer.x - viewport.current.x) / viewport.current.zoom;
		const flowY = (c.pointer.y - viewport.current.y) / viewport.current.zoom;
		const overCard =
			flowX >= positionAbsoluteX &&
			flowX <= positionAbsoluteX + width &&
			flowY >= positionAbsoluteY &&
			flowY <= positionAbsoluteY + height;
		// The pointer is over at most a card or two, so checking the link rules only after the cheap
		// rect test keeps this per-pointermove work off every other node on the canvas.
		if (!overCard) return false;

		const [sourceId, targetId] =
			c.fromHandle.type === 'source' ? [c.fromNode.id, data.noteId] : [data.noteId, c.fromNode.id];
		return linkStore.canConnect(sourceId, targetId);
	});

	/**
	 * Builds a handle's class list. A handle stays visible without hover when it has an
	 * edge (`@mention` edges included; an edge ending at an invisible dot looks detached)
	 * or while any connection drag is in progress (it's a drop target). Otherwise it only
	 * shows on hover. Hidden handles use `opacity`, never `hidden`/`display: none`:
	 * Svelte Flow measures each handle to anchor edges and hit-test drops, so it must
	 * stay laid out.
	 * @param attached - Whether this specific handle has at least one edge on it.
	 * @returns The Tailwind class string to pass to the handle.
	 */
	function handleClass(attached: boolean): string {
		const pinned = attached || connection.current.inProgress;
		const visibility = pinned ? '!opacity-100' : '!opacity-0 group-hover:!opacity-100';
		return `!h-3 !w-3 !bg-slate-400 transition-opacity ${visibility}`;
	}

	/**
	 * Writes a single field's new value back into the note's data.
	 * @param name - The {@link TemplateField.name} being edited.
	 * @param value - The field's new value.
	 * @returns Nothing.
	 */
	function setField(name: string, value: FieldValue): void {
		noteStore.updateData(data.noteId, { [name]: value });
	}

	/**
	 * Toggles this note between edit and view mode via the note store, so
	 * entering edit mode goes through {@link NoteStore.startEditing}'s
	 * exclusivity check (the Edit button is disabled whenever it would fail,
	 * so this is only reachable when the store is guaranteed to accept it).
	 * @returns Nothing.
	 */
	function toggleEditing(): void {
		if (editing) {
			noteStore.stopEditing(data.noteId);
		} else {
			noteStore.startEditing(data.noteId);
		}
	}

	/**
	 * Commits the note's edits on a plain Enter keypress from any field, as
	 * long as the title is non-blank. Relies on event bubbling from whichever
	 * field input is focused, rather than a handler per field. Shift+Enter is
	 * left untouched so the markdown field's textarea can still insert
	 * newlines; when the title is blank, plain Enter is also left untouched so
	 * the markdown field keeps its native newline behavior instead of the
	 * keystroke being silently swallowed.
	 * @param event - The bubbled keydown event from a field input.
	 * @returns Nothing.
	 */
	function handleFieldsKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Enter' || event.shiftKey || !hasTitle) return;
		event.preventDefault();
		noteStore.stopEditing(data.noteId);
	}

	/**
	 * Deletes this note after a confirmation prompt, via Svelte Flow's
	 * `deleteElements` so the canvas's existing delete handler removes it
	 * from the note/link stores and the bound canvas state the same way
	 * pressing Backspace/Delete on a selected note already does.
	 * @returns Nothing.
	 */
	function handleDeleteClick(): void {
		if (!confirm('Delete this note? This cannot be undone.')) return;
		deleteElements({ nodes: [{ id: data.noteId }] });
	}
</script>

{#if note && template}
	<div
		class="group w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-md {isValidDropTarget
			? 'ring-2 ring-slate-700'
			: ''}"
	>
		<Handle
			type="target"
			position={Position.Left}
			class={handleClass(targetConnections.current.length > 0)}
		/>
		<Handle
			type="source"
			position={Position.Right}
			class={handleClass(sourceConnections.current.length > 0)}
		/>

		<div class="mb-2">
			<span class="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
				{template.name}
			</span>
		</div>

		<div class="space-y-2">
			{#each fields as field, index (field.name)}
				{@const renderer = FIELD_RENDERERS[field.type]}
				{#if renderer}
					<renderer.component
						label={field.name}
						value={note.data[field.name] ?? renderer.empty}
						mode={editing ? 'edit' : 'view'}
						tabindex={index + 1}
						onChange={(v: FieldValue) => setField(field.name, v)}
						onKeydown={handleFieldsKeydown}
					/>
				{/if}
			{/each}
			{#if linkedNotes.length > 0}
				<LinksField label="links" {linkedNotes} onNavigate={navigateToNote} />
			{/if}
		</div>

		<div class="mt-3 flex items-center justify-end gap-2">
			{#if editing}
				<button
					onclick={handleDeleteClick}
					class="nodrag rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600 hover:bg-red-100"
				>
					Delete
				</button>
			{/if}
			<button
				onclick={toggleEditing}
				disabled={editingBlocked}
				title={editingBlocked ? 'Finish editing the other note first' : undefined}
				class="nodrag rounded px-2 py-0.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 {editing
					? 'bg-emerald-600 text-white hover:bg-emerald-700'
					: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
			>
				{editing ? 'Save' : 'Edit'}
			</button>
		</div>
	</div>
{/if}
