<script lang="ts">
	import { workspaceStore } from '$lib/state/workspaces.svelte';
	import { noteStore } from '$lib/state/notes.svelte';
	import type { Workspace } from '$lib/types';

	/** The id of the workspace currently mid double-click rename, or `null` if none is. */
	let renamingId = $state<string | null>(null);
	/** Live text of the in-progress rename, bound to the inline input. */
	let renameDraft = $state('');
	/** The id of the workspace currently being dragged, or `null` if no drag is in progress. */
	let draggingId = $state<string | null>(null);

	/**
	 * Svelte action that focuses and selects an input's text as soon as it's mounted — used on the
	 * rename input, since it only exists while `renamingId` is set, so the plain `autofocus`
	 * attribute (parsed once at initial page load) wouldn't fire reliably here.
	 * @param node - The input element to focus and select.
	 * @returns Nothing.
	 */
	function focusAndSelect(node: HTMLInputElement): void {
		node.focus();
		node.select();
	}

	/**
	 * Enters rename mode for a workspace, seeding the draft with its current name.
	 * @param workspace - The workspace to rename.
	 * @returns Nothing.
	 */
	function startRename(workspace: Workspace): void {
		renamingId = workspace.id;
		renameDraft = workspace.name;
	}

	/**
	 * Commits the in-progress rename to {@link workspaceStore} and exits rename mode.
	 * @returns Nothing.
	 */
	function commitRename(): void {
		if (renamingId) workspaceStore.rename(renamingId, renameDraft);
		renamingId = null;
	}

	/**
	 * Discards the in-progress rename and exits rename mode.
	 * @returns Nothing.
	 */
	function cancelRename(): void {
		renamingId = null;
	}

	/**
	 * Commits the rename on Enter, discards it on Escape.
	 * @param event - The keydown event from the rename input.
	 * @returns Nothing.
	 */
	function handleRenameKeydown(event: KeyboardEvent): void {
		if (event.key === 'Enter') commitRename();
		else if (event.key === 'Escape') cancelRename();
	}

	/**
	 * Begins dragging a tab for reordering.
	 * @param event - The native drag-start event.
	 * @param id - The {@link Workspace.id} being dragged.
	 * @returns Nothing.
	 */
	function handleDragStart(event: DragEvent, id: string): void {
		draggingId = id;
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
	}

	/**
	 * Allows a tab to be dropped on — required by the native drag-and-drop API, which otherwise
	 * refuses to fire `drop` on this element.
	 * @param event - The native drag-over event.
	 * @returns Nothing.
	 */
	function handleDragOver(event: DragEvent): void {
		event.preventDefault();
	}

	/**
	 * Completes a tab drag, moving the dragged workspace to the dropped-on tab's position.
	 * @param event - The native drop event.
	 * @param targetId - The {@link Workspace.id} of the tab dropped onto.
	 * @returns Nothing.
	 */
	function handleDrop(event: DragEvent, targetId: string): void {
		event.preventDefault();
		if (draggingId && draggingId !== targetId) {
			const toIndex = workspaceStore.workspaces.findIndex((w) => w.id === targetId);
			workspaceStore.reorder(draggingId, toIndex);
		}
		draggingId = null;
	}

	/** Clears drag state once a drag ends, including when dropped outside any tab. */
	function handleDragEnd(): void {
		draggingId = null;
	}

	/**
	 * Closes a workspace tab, confirming first if it still has notes on it (an
	 * irreversible, cascading delete).
	 * @param event - The click event, stopped so it doesn't also activate the tab underneath.
	 * @param workspace - The workspace to close.
	 * @returns Nothing.
	 */
	function handleClose(event: MouseEvent, workspace: Workspace): void {
		event.stopPropagation();
		const hasNotes = noteStore.notes.some((n) => n.workspaceId === workspace.id);
		if (
			hasNotes &&
			!confirm(
				`Delete "${workspace.name}"? This will permanently delete all of its notes and links.`
			)
		) {
			return;
		}
		workspaceStore.remove(workspace.id);
	}
</script>

<div
	role="tablist"
	aria-label="Workspaces"
	class="flex min-w-0 items-center gap-1 overflow-x-auto rounded-full bg-slate-100 p-1"
>
	{#each workspaceStore.workspaces as workspace (workspace.id)}
		{@const active = workspaceStore.activeId === workspace.id}
		<div
			role="tab"
			aria-selected={active}
			tabindex={active ? 0 : -1}
			draggable="true"
			ondragstart={(e) => handleDragStart(e, workspace.id)}
			ondragover={handleDragOver}
			ondrop={(e) => handleDrop(e, workspace.id)}
			ondragend={handleDragEnd}
			class="group flex shrink-0 items-center rounded-full transition-colors {active
				? 'bg-white text-slate-900 shadow-sm'
				: 'text-slate-500 hover:text-slate-800'} {draggingId === workspace.id ? 'opacity-50' : ''}"
		>
			{#if renamingId === workspace.id}
				<input
					type="text"
					bind:value={renameDraft}
					onblur={commitRename}
					onkeydown={handleRenameKeydown}
					use:focusAndSelect
					class="w-24 rounded-full bg-transparent px-3 py-1.5 text-sm font-medium text-slate-900 outline-none"
				/>
			{:else}
				<button
					type="button"
					onclick={() => workspaceStore.setActive(workspace.id)}
					ondblclick={() => startRename(workspace)}
					class="max-w-[10rem] truncate rounded-full px-3 py-1.5 text-sm font-medium"
				>
					{workspace.name}
				</button>
			{/if}
			{#if workspaceStore.workspaces.length > 1}
				<button
					type="button"
					onclick={(e) => handleClose(e, workspace)}
					aria-label="Close {workspace.name}"
					class="mr-1 rounded-full px-1.5 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-200 hover:text-slate-700"
				>
					×
				</button>
			{/if}
		</div>
	{/each}
	<button
		type="button"
		onclick={() => workspaceStore.create()}
		aria-label="New workspace"
		class="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-800"
	>
		+
	</button>
</div>
