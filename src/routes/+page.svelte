<script lang="ts">
	import { SvelteFlowProvider } from '@xyflow/svelte';
	import CanvasBoard from '$lib/components/canvas/CanvasBoard.svelte';
</script>

<SvelteFlowProvider>
	<CanvasBoard />
</SvelteFlowProvider>
