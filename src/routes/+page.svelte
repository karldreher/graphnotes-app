<script lang="ts">
	import { SvelteFlowProvider } from '@xyflow/svelte';
	import CanvasBoard from '$lib/components/canvas/CanvasBoard.svelte';
	import { workspaceStore } from '$lib/state/workspaces.svelte';
</script>

<SvelteFlowProvider>
	{#key workspaceStore.activeId}
		<CanvasBoard workspaceId={workspaceStore.activeId} />
	{/key}
</SvelteFlowProvider>
