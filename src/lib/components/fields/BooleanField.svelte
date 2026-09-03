<script lang="ts">
	/** Props for {@link BooleanField}. */
	interface Props {
		/** Field label shown next to the value. */
		label: string;
		/** Current field value. */
		value: boolean;
		/** `'view'` shows a read-only badge; `'edit'` shows a checkbox. */
		mode: 'view' | 'edit';
		/** Tab order position for this field's input. */
		tabindex: number;
		/** Called with the new value when toggled in edit mode. */
		onChange: (value: boolean) => void;
		/** Called with the raw keydown event, so a parent can handle Enter-to-save. */
		onKeydown: (event: KeyboardEvent) => void;
	}

	let { label, value, mode, tabindex, onChange, onKeydown }: Props = $props();
</script>

{#if mode === 'edit'}
	<label class="flex items-center gap-2">
		<input
			type="checkbox"
			checked={value}
			{tabindex}
			onchange={(e) => onChange(e.currentTarget.checked)}
			onkeydown={onKeydown}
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
