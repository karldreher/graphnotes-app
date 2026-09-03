<script lang="ts">
	/** Props for {@link StringField}. */
	interface Props {
		/** Field label shown above the value. */
		label: string;
		/** Current field value. */
		value: string;
		/** `'view'` shows read-only text; `'edit'` shows a text input. */
		mode: 'view' | 'edit';
		/** Tab order position for this field's input. */
		tabindex: number;
		/** Called with the new value on every keystroke while in edit mode. */
		onChange: (value: string) => void;
		/** Called with the raw keydown event, so a parent can handle Enter-to-save. */
		onKeydown: (event: KeyboardEvent) => void;
	}

	let { label, value, mode, tabindex, onChange, onKeydown }: Props = $props();
</script>

{#if mode === 'edit'}
	<label class="block">
		<span class="mb-1 block text-xs font-medium text-slate-500">{label}</span>
		<input
			{value}
			{tabindex}
			oninput={(e) => onChange(e.currentTarget.value)}
			onkeydown={onKeydown}
			class="nodrag w-full rounded-md border border-slate-200 px-2 py-1 text-sm focus:border-slate-400 focus:outline-none"
		/>
	</label>
{:else}
	<div>
		<span class="mb-0.5 block text-xs font-medium text-slate-400">{label}</span>
		<p class="text-sm break-words text-slate-800">{value || '—'}</p>
	</div>
{/if}
