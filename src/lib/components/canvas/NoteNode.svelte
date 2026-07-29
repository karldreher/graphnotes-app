<script lang="ts">
	import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
	import { noteStore } from '$lib/state/notes.svelte';
	import { templateStore } from '$lib/state/templates.svelte';
	import { parseTemplateDefinition } from '$lib/templates/parser';
	import StringField from '$lib/components/fields/StringField.svelte';
	import NumberField from '$lib/components/fields/NumberField.svelte';
	import BooleanField from '$lib/components/fields/BooleanField.svelte';
	import MarkdownField from '$lib/components/fields/MarkdownField.svelte';
	import DateField from '$lib/components/fields/DateField.svelte';
	import type { FieldValue } from '$lib/types';
	import type { NoteNodeData } from './types';

	let { data }: NodeProps<Node<NoteNodeData>> = $props();

	/** Whether this note is showing editable inputs (`true`) or read-only rendered content. */
	let editing = $state(false);

	const note = $derived(noteStore.get(data.noteId));
	const template = $derived(note ? templateStore.get(note.templateId) : undefined);
	const fields = $derived(template ? parseTemplateDefinition(template.definition).fields : []);

	/**
	 * Writes a single field's new value back into the note's data.
	 * @param name - The {@link TemplateField.name} being edited.
	 * @param value - The field's new value.
	 * @returns Nothing.
	 */
	function setField(name: string, value: FieldValue): void {
		noteStore.updateData(data.noteId, { [name]: value });
	}
</script>

{#if note && template}
	<div class="w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-md">
		<Handle type="target" position={Position.Left} class="!h-3 !w-3 !bg-slate-400" />
		<Handle type="source" position={Position.Right} class="!h-3 !w-3 !bg-slate-400" />

		<div class="mb-2 flex items-center justify-between gap-2">
			<span class="text-[10px] font-semibold tracking-wide text-slate-400 uppercase"
				>{template.name}</span
			>
			<button
				onclick={() => (editing = !editing)}
				class="nodrag rounded px-2 py-0.5 text-xs font-medium {editing
					? 'bg-slate-900 text-white'
					: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
			>
				{editing ? 'Done' : 'Edit'}
			</button>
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
			`number`, formatted to a calendar date only for display — see `src/lib/date.ts`.
		-->
		<div class="space-y-2">
			{#each fields as field (field.name)}
				{#if field.type === 'string'}
					<StringField
						label={field.name}
						value={(note.data[field.name] as string) ?? ''}
						mode={editing ? 'edit' : 'view'}
						onChange={(v) => setField(field.name, v)}
					/>
				{:else if field.type === 'number'}
					<NumberField
						label={field.name}
						value={(note.data[field.name] as number) ?? 0}
						mode={editing ? 'edit' : 'view'}
						onChange={(v) => setField(field.name, v)}
					/>
				{:else if field.type === 'boolean'}
					<BooleanField
						label={field.name}
						value={(note.data[field.name] as boolean) ?? false}
						mode={editing ? 'edit' : 'view'}
						onChange={(v) => setField(field.name, v)}
					/>
				{:else if field.type === 'date'}
					<DateField
						label={field.name}
						value={(note.data[field.name] as number) ?? 0}
						mode={editing ? 'edit' : 'view'}
						onChange={(v) => setField(field.name, v)}
					/>
				{:else}
					<MarkdownField
						label={field.name}
						value={(note.data[field.name] as string) ?? ''}
						mode={editing ? 'edit' : 'view'}
						onChange={(v) => setField(field.name, v)}
					/>
				{/if}
			{/each}
		</div>
	</div>
{/if}
