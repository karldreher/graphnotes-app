<script lang="ts">
	import { formatDate, fromDateInputValue, toDateInputValue } from '$lib/date';

	/** Props for {@link DateField}. */
	interface Props {
		/** Field label shown above the value. */
		label: string;
		/** Current field value, epoch milliseconds. */
		value: number;
		/** `'view'` shows a formatted date; `'edit'` shows a native date picker. */
		mode: 'view' | 'edit';
		/** Called with the new epoch-milliseconds value when a date is picked in edit mode. */
		onChange: (value: number) => void;
	}

	let { label, value, mode, onChange }: Props = $props();
</script>

{#if mode === 'edit'}
	<label class="block">
		<span class="mb-1 block text-xs font-medium text-slate-500">{label}</span>
		<input
			type="date"
			value={toDateInputValue(value)}
			oninput={(e) => onChange(fromDateInputValue(e.currentTarget.value))}
			class="nodrag w-full rounded-md border border-slate-200 px-2 py-1 text-sm focus:border-slate-400 focus:outline-none"
		/>
	</label>
{:else}
	<div>
		<span class="mb-0.5 block text-xs font-medium text-slate-400">{label}</span>
		<p class="text-sm text-slate-800">{value ? formatDate(value) : '—'}</p>
	</div>
{/if}
