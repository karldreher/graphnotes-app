<script lang="ts">
	/** Props for {@link BooleanField}. */
	interface Props {
		/** Field label shown next to the value. */
		label: string;
		/** Current field value. */
		value: boolean;
		/** `'view'` shows a read-only badge; `'edit'` shows a checkbox. */
		mode: 'view' | 'edit';
		/** Called with the new value when toggled in edit mode. */
		onChange: (value: boolean) => void;
	}

	let { label, value, mode, onChange }: Props = $props();
</script>

{#if mode === 'edit'}
	<label class="flex items-center gap-2">
		<input
			type="checkbox"
			checked={value}
			onchange={(e) => onChange(e.currentTarget.checked)}
			class="nodrag size-4 rounded border-slate-300"
		/>
		<span class="text-sm font-medium text-slate-600">{label}</span>
	</label>
{:else}
	<div class="flex items-center gap-2">
		<span class="text-xs font-medium text-slate-400">{label}</span>
		<span
			class="rounded px-1.5 py-0.5 text-xs font-medium {value
				? 'bg-emerald-50 text-emerald-700'
				: 'bg-slate-100 text-slate-500'}"
		>
			{value ? 'Yes' : 'No'}
		</span>
	</div>
{/if}
