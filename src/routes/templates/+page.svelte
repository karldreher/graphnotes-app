<script lang="ts">
	import { DEFAULT_TEMPLATE_ID, templateStore } from '$lib/state/templates.svelte';
	import { noteStore } from '$lib/state/notes.svelte';
	import {
		FIELD_TYPES,
		parseTemplateDefinition,
		type TemplateValidationResult
	} from '$lib/templates/parser';
	import TemplateEditor from '$lib/components/templates/TemplateEditor.svelte';

	/** Hover help text for the template-syntax "?" badge next to the name input. */
	const TEMPLATE_HELP_TEXT = `Define fields as "name: type", one per line, inside { }.\nValid types: ${FIELD_TYPES.join(', ')}.\nEvery template must include a "title" field of type string.\nA "links" field is always included automatically.`;

	let selectedId = $state<string | null>(null);
	let validation = $state<TemplateValidationResult | null>(null);

	const selected = $derived(templateStore.templates.find((t) => t.id === selectedId) ?? null);

	/**
	 * Selects a template by id and refreshes the live validation shown beside the editor.
	 * @param id - The {@link Template.id} to select.
	 * @returns Nothing.
	 */
	function selectTemplate(id: string): void {
		selectedId = id;
		const template = templateStore.get(id);
		validation = template ? parseTemplateDefinition(template.definition) : null;
	}

	if (templateStore.templates[0]) {
		selectTemplate(templateStore.templates[0].id);
	}

	/** Creates a new template and selects it. */
	function createTemplate(): void {
		const template = templateStore.create(`Template ${templateStore.templates.length + 1}`);
		selectTemplate(template.id);
	}

	/**
	 * Deletes a template, falling back to the next available selection.
	 * @param id - The {@link Template.id} to delete.
	 * @returns Nothing.
	 */
	function removeTemplate(id: string): void {
		templateStore.remove(id);
		if (selectedId !== id) return;
		const next = templateStore.templates[0];
		if (next) {
			selectTemplate(next.id);
		} else {
			selectedId = null;
			validation = null;
		}
	}

	/**
	 * Applies live editor changes: updates the field preview, and autosaves when valid.
	 * @param value - The editor's current raw text.
	 * @param result - The live validation result for `value`.
	 * @returns Nothing.
	 */
	function handleChange(value: string, result: TemplateValidationResult): void {
		validation = result;
		if (selectedId && result.isValid) {
			templateStore.updateDefinition(selectedId, value);
		}
	}
</script>

<div class="flex h-full">
	<aside class="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
		<div class="flex items-center justify-between border-b border-slate-200 p-3">
			<h2 class="text-sm font-semibold text-slate-700">Templates</h2>
			<button
				onclick={createTemplate}
				class="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-700"
			>
				+ New
			</button>
		</div>
		<ul class="flex-1 space-y-0.5 overflow-y-auto p-2">
			{#each templateStore.templates as template (template.id)}
				<li
					class="group flex items-center gap-1 rounded-md {selectedId === template.id
						? 'bg-slate-100'
						: 'hover:bg-slate-50'}"
				>
					<button
						onclick={() => selectTemplate(template.id)}
						class="flex-1 truncate px-3 py-2 text-left text-sm {selectedId === template.id
							? 'font-medium text-slate-900'
							: 'text-slate-600'}"
					>
						{template.name}
					</button>
					{#if template.id !== DEFAULT_TEMPLATE_ID}
						{@const inUse = noteStore.notes.some((n) => n.templateId === template.id)}
						<button
							onclick={() => removeTemplate(template.id)}
							disabled={inUse}
							aria-label={`Delete ${template.name}`}
							title={inUse ? 'Cannot delete: in use by one or more notes.' : undefined}
							class="mr-2 hidden text-slate-400 hover:text-red-500 group-hover:inline disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:text-slate-300"
						>
							✕
						</button>
					{/if}
				</li>
			{/each}
			{#if templateStore.templates.length === 0}
				<p class="p-3 text-xs text-slate-400">No templates yet.</p>
			{/if}
		</ul>
	</aside>

	<section class="flex min-w-0 flex-1 flex-col gap-3 p-4">
		{#if selected}
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-1.5">
					<input
						value={selected.name}
						disabled={selected.id === DEFAULT_TEMPLATE_ID}
						onchange={(e) => templateStore.rename(selected.id, e.currentTarget.value)}
						class="rounded-md border border-transparent px-2 py-1 text-lg font-semibold text-slate-800 hover:border-slate-200 focus:border-slate-300 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:border-transparent"
					/>
					{#if selected.id === DEFAULT_TEMPLATE_ID}
						<span class="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
							Built-in, cannot be edited
						</span>
					{/if}
					<span
						class="flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-500"
						title={TEMPLATE_HELP_TEXT}
						aria-label="Template syntax help"
					>
						?
					</span>
				</div>
				<span class="text-xs {validation?.isValid === false ? 'text-red-500' : 'text-emerald-600'}">
					{validation?.isValid === false ? `${validation.errors.length} error(s)` : 'Saved'}
				</span>
			</div>

			<div class="flex min-h-0 flex-1 gap-4">
				<div class="min-w-0 flex-1">
					{#key selected.id}
						<TemplateEditor
							value={selected.definition}
							onChange={handleChange}
							readOnly={selected.id === DEFAULT_TEMPLATE_ID}
						/>
					{/key}
				</div>
				<aside class="w-56 shrink-0 rounded-lg border border-slate-200 bg-white p-3">
					<h3 class="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">Fields</h3>
					<ul class="space-y-1.5">
						{#each validation?.fields ?? [] as field (field.name)}
							<li class="flex items-center justify-between text-sm">
								<span class="text-slate-700">{field.name}</span>
								<span class="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500"
									>{field.type}</span
								>
							</li>
						{/each}
					</ul>
				</aside>
			</div>
		{:else}
			<div class="flex h-full items-center justify-center text-slate-400">
				Select or create a template to get started.
			</div>
		{/if}
	</section>
</div>
