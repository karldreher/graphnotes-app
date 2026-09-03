<script lang="ts">
	/** A linked note reduced to what a badge needs to render and navigate. */
	interface LinkedNote {
		/** The linked note's id, passed to `onNavigate` when its badge is clicked. */
		id: string;
		/** The linked note's dash-cased slug, shown as `@slug` (see `slugifyTitle`). */
		slug: string;
	}

	/**
	 * Props for {@link LinksField}. The caller only renders this component
	 * when `linkedNotes` has more than one entry — a note linked to at most
	 * one other doesn't get a links section at all.
	 */
	interface Props {
		/** Field label shown above the badges. */
		label: string;
		/** The notes currently linked to this note, in display order. */
		linkedNotes: LinkedNote[];
		/** Called with a linked note's id when its badge is clicked. */
		onNavigate: (noteId: string) => void;
	}

	let { label, linkedNotes, onNavigate }: Props = $props();
</script>

<div>
	<span class="mb-0.5 block text-xs font-medium text-slate-400">{label}</span>
	<div class="flex flex-wrap gap-1">
		{#each linkedNotes as linked (linked.id)}
			<button
				type="button"
				onclick={() => onNavigate(linked.id)}
				class="nodrag rounded bg-sky-50 px-1 text-sm text-sky-700 hover:bg-sky-100 hover:underline"
			>
				@{linked.slug}
			</button>
		{/each}
	</div>
</div>
