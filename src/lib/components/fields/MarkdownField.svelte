<script lang="ts">
	import { renderMarkdownToHtml } from '$lib/markdown';

	/** Props for {@link MarkdownField}. */
	interface Props {
		/** Field label shown above the value. */
		label: string;
		/** Current field value, raw markdown source. */
		value: string;
		/** `'view'` renders the markdown to formatted HTML; `'edit'` shows a raw-text textarea. */
		mode: 'view' | 'edit';
		/** Called with the new raw markdown value on every keystroke while in edit mode. */
		onChange: (value: string) => void;
	}

	let { label, value, mode, onChange }: Props = $props();
</script>

{#if mode === 'edit'}
	<label class="block">
		<span class="mb-1 block text-xs font-medium text-slate-500">{label}</span>
		<textarea
			{value}
			oninput={(e) => onChange(e.currentTarget.value)}
			rows="4"
			class="nodrag w-full resize-y rounded-md border border-slate-200 px-2 py-1 font-mono text-sm focus:border-slate-400 focus:outline-none"
		></textarea>
	</label>
{:else}
	<div>
		<span class="mb-0.5 block text-xs font-medium text-slate-400">{label}</span>
		{#if value.trim()}
			<div class="prose-sm space-y-1 text-sm text-slate-800">
				{@html renderMarkdownToHtml(value)}
			</div>
		{:else}
			<p class="text-sm text-slate-400">—</p>
		{/if}
	</div>
{/if}
