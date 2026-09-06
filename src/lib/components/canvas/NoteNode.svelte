<script lang="ts">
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
	import { getLinkedNotes } from '$lib/templates/links';
	import { slugifyTitle } from '$lib/templates/mentions';
	import StringField from '$lib/components/fields/StringField.svelte';
	import NumberField from '$lib/components/fields/NumberField.svelte';
	import BooleanField from '$lib/components/fields/BooleanField.svelte';
	import MarkdownField from '$lib/components/fields/MarkdownField.svelte';
	import DateField from '$lib/components/fields/DateField.svelte';
	import LinksField from '$lib/components/fields/LinksField.svelte';
	import type { FieldValue } from '$lib/types';
	import type { NoteNodeData } from './types';

	let { data, positionAbsoluteX, positionAbsoluteY }: NodeProps<Node<NoteNodeData>> = $props();

	const note = $derived(noteStore.get(data.noteId));
	const template = $derived(note ? templateStore.get(note.templateId) : undefined);
	const fields = $derived(template ? parseTemplateDefinition(template.definition).fields : []);
	/**
	 * Every field except `links`, which is never rendered at its declared
	 * struct position — it's always pinned to the bottom of the card (see
	 * the fixed block after this loop below), regardless of where the
	 * author placed it or that {@link parseTemplateDefinition} auto-appends it.
	 */
	const displayFields = $derived(fields.filter((field) => field.type !== 'links'));

	/** Whether this note is showing editable inputs (`true`) or read-only rendered content. */
	const editing = $derived(noteStore.editingNoteId === data.noteId);
	/** Whether a different note is currently being edited, so this note's Edit button should be disabled. */
	const editingBlocked = $derived(
		noteStore.editingNoteId !== null && noteStore.editingNoteId !== data.noteId
	);
	/** Whether the note's title field is set to a non-blank value, gating Enter-to-save. */
	const hasTitle = $derived(((note?.data.title as string) ?? '').trim().length > 0);

	/** This note's linked notes, reduced to what `LinksField` needs to render badges. */
	const linkedNotes = $derived(
		note
			? getLinkedNotes({
					noteId: data.noteId,
					// Scoped to this node's workspace: deriveMentionLinks (used internally here) matches
					// @mentions by title slug across whatever notes it's given, so leaving this
					// unfiltered would let two same-titled notes in different workspaces falsely link.
					notes: noteStore.notes.filter((n) => n.workspaceId === data.workspaceId),
					templates: templateStore.templates,
					// Unfiltered: note ids are globally-unique UUIDs, and a manual link can't reference
					// a note outside this workspace anyway (see NoteLink's TSDoc invariant).
					manualLinks: linkStore.links
				}).map((linked) => ({
					id: linked.id,
					// `title` is guaranteed a string on every note (parseTemplateDefinition always
					// includes a `title: string` field), the same narrowing deriveMentionLinks relies on.
					slug: slugifyTitle(typeof linked.data.title === 'string' ? linked.data.title : '')
				}))
			: []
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

		const [sourceId, targetId] =
			c.fromHandle.type === 'source' ? [c.fromNode.id, data.noteId] : [data.noteId, c.fromNode.id];
		if (!linkStore.canConnect(sourceId, targetId)) return false;

		const flowX = (c.pointer.x - viewport.current.x) / viewport.current.zoom;
		const flowY = (c.pointer.y - viewport.current.y) / viewport.current.zoom;
		return (
			flowX >= positionAbsoluteX &&
			flowX <= positionAbsoluteX + width &&
			flowY >= positionAbsoluteY &&
			flowY <= positionAbsoluteY + height
		);
	});

	/**
	 * Whether a handle stays visible regardless of hover. An unattached handle is
	 * visual noise until it's actionable, so it only shows on hover (you're about to
	 * drag from it) or while a connection is being dragged anywhere on the canvas
	 * (you need a visible drop target). A handle that already has an edge is always
	 * drawn, since an edge terminating at an invisible dot would look detached.
	 * `@mention` edges count here too — they anchor to the same handles as manual links.
	 * @param attached - Whether this specific handle has at least one edge on it.
	 * @returns `true` when the handle should be visible without hovering the note.
	 */
	function isHandlePinned(attached: boolean): boolean {
		return attached || connection.current.inProgress;
	}

	/**
	 * Builds a handle's class list. Hidden handles use `opacity`, never `hidden` /
	 * `display: none`: Svelte Flow measures each handle's position to anchor its edges
	 * and to hit-test connection drops, and an unrendered handle would break both. At
	 * `opacity-0` the handle is still laid out and still a valid drop target mid-drag,
	 * it just isn't drawn.
	 * @param pinned - The {@link isHandlePinned} result for this handle.
	 * @returns The Tailwind class string to pass to the handle.
	 */
	function handleClass(pinned: boolean): string {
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
			class={handleClass(isHandlePinned(targetConnections.current.length > 0))}
		/>
		<Handle
			type="source"
			position={Position.Right}
			class={handleClass(isHandlePinned(sourceConnections.current.length > 0))}
		/>

		<div class="mb-2">
			<span class="text-[10px] font-semibold tracking-wide text-slate-400 uppercase"
				>{template.name}</span
			>
		</div>

		<!--
			The `as string` / `as number` / `as boolean` casts below are a deliberate, narrow escape
			hatch at the boundary between this app's dynamic, user-authored schema (a template's
			fields, parsed from text at runtime) and TypeScript's static types: `Note.data`'s value
			type is necessarily the union of every field type's storage shape, and only the runtime
			match on `field.type` (never verified by the compiler) tells us which member of that union
			a given key actually holds. This is not a "trust me, it's fine" shortcut hiding a bug — the
			`?? ''` / `?? 0` / `?? false` right after each cast is the real safety net, supplying a
			valid default whenever a key is missing (new field, or a field removed from an old
			template). `date` is stored as `number` (epoch milliseconds), same storage shape as
			`number`, formatted to a calendar date only for display — see `src/lib/date.ts`. `links`
			is exempt from this pattern entirely: it never reads `note.data[field.name]`, since it's
			computed from this note's link relationships rather than stored, and isn't rendered by
			this loop at all — see `displayFields` and the fixed block below it.
		-->
		<div class="space-y-2">
			{#each displayFields as field, index (field.name)}
				{#if field.type === 'string'}
					<StringField
						label={field.name}
						value={(note.data[field.name] as string) ?? ''}
						mode={editing ? 'edit' : 'view'}
						tabindex={index + 1}
						onChange={(v) => setField(field.name, v)}
						onKeydown={handleFieldsKeydown}
					/>
				{:else if field.type === 'number'}
					<NumberField
						label={field.name}
						value={(note.data[field.name] as number) ?? 0}
						mode={editing ? 'edit' : 'view'}
						tabindex={index + 1}
						onChange={(v) => setField(field.name, v)}
						onKeydown={handleFieldsKeydown}
					/>
				{:else if field.type === 'boolean'}
					<BooleanField
						label={field.name}
						value={(note.data[field.name] as boolean) ?? false}
						mode={editing ? 'edit' : 'view'}
						tabindex={index + 1}
						onChange={(v) => setField(field.name, v)}
						onKeydown={handleFieldsKeydown}
					/>
				{:else if field.type === 'date'}
					<DateField
						label={field.name}
						value={(note.data[field.name] as number) ?? 0}
						mode={editing ? 'edit' : 'view'}
						tabindex={index + 1}
						onChange={(v) => setField(field.name, v)}
						onKeydown={handleFieldsKeydown}
					/>
				{:else if field.type === 'markdown'}
					<MarkdownField
						label={field.name}
						value={(note.data[field.name] as string) ?? ''}
						mode={editing ? 'edit' : 'view'}
						tabindex={index + 1}
						onChange={(v) => setField(field.name, v)}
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
