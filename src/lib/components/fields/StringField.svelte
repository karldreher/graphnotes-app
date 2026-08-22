<script lang="ts">
	/** Props for {@link StringField}. */
	interface Props {
		/** Field label shown above the value. */
		label: string;
		/** Current field value. */
		value: string;
		/** `'view'` shows read-only text; `'edit'` shows a text input. */
		mode: 'view' | 'edit';
		/** Called with the new value on every keystroke while in edit mode. */
		onChange: (value: string) => void;
	}

	let { label, value, mode, onChange }: Props = $props();
</script>

{#if mode === 'edit'}
	<label class="block">
		<span class="mb-1 block text-xs font-medium text-slate-500">{label}</span>
		<input
			{value}
			oninput={(e) => onChange(e.currentTarget.value)}
			class="nodrag w-full rounded-md border border-slate-200 px-2 py-1 text-sm focus:border-slate-400 focus:outline-none"
		/>
	</label>
{:else}
	<div>
		<span class="mb-0.5 block text-xs font-medium text-slate-400">{label}</span>
		<p class="text-sm break-words text-slate-800">{value || '—'}</p>
	</div>
{/if}
