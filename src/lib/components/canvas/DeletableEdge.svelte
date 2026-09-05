<script lang="ts">
	import { BaseEdge, getBezierPath, useSvelteFlow, type EdgeProps } from '@xyflow/svelte';

	/**
	 * How long a press-and-hold on an edge must be sustained before it's
	 * deleted. The only way to remove a manually drawn link on a touchscreen —
	 * `deleteKey`-based deletion (Backspace/Delete after clicking to select)
	 * needs a keyboard, which a touch-only device doesn't have. Mouse users
	 * get the identical gesture (a long click), via the same pointer events.
	 */
	const HOLD_TO_DELETE_MS = 4000;
	/** How quickly the edge snaps back to fully visible when a hold is let go before completing. */
	const CANCEL_FADE_MS = 150;

	let {
		id,
		sourceX,
		sourceY,
		targetX,
		targetY,
		sourcePosition,
		targetPosition,
		style,
		markerStart,
		markerEnd,
		interactionWidth,
		deletable
	}: EdgeProps = $props();

	let [path] = $derived(
		getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
	);

	const { deleteElements } = useSvelteFlow();

	/** Whether this edge is currently mid press-and-hold toward deletion. */
	let holding = $state(false);
	/** The pending {@link deleteElements} call for the current hold, if any. */
	let deleteTimeout: ReturnType<typeof setTimeout> | undefined;

	/**
	 * Starts the press-and-hold-to-delete gesture. Read-only `@mention`-derived
	 * edges set `deletable: false` and are excluded here, the same as they
	 * already are from click-to-select and `deleteKey`. Captures the pointer so
	 * the small finger movement natural to a touch hold doesn't prematurely
	 * cancel the gesture the moment the pointer strays off this edge's (thin)
	 * path.
	 * @param event - The pointerdown event on this edge's hit area.
	 * @returns Nothing.
	 */
	function startHold(event: PointerEvent & { currentTarget: SVGPathElement }): void {
		if (deletable === false) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		holding = true;
		deleteTimeout = setTimeout(() => deleteElements({ edges: [{ id }] }), HOLD_TO_DELETE_MS);
	}

	/**
	 * Cancels an in-progress hold before its delete timeout fires, whether
	 * because the pointer was released or the gesture was interrupted.
	 * @returns Nothing.
	 */
	function cancelHold(): void {
		clearTimeout(deleteTimeout);
		holding = false;
	}

	/**
	 * This edge's rendered style: the caller's own `style` (mention edges use
	 * it for their dashed stroke) plus a live opacity driving the hold-to-delete
	 * fade — full duration fading out while held, a quick snap back on cancel.
	 * Only the base line fades; the pulse overlay below stays fully dark
	 * throughout the hold, independent of this.
	 */
	let holdStyle = $derived(
		`${style ?? ''}; opacity: ${holding ? 0 : 1}; transition: opacity ${holding ? HOLD_TO_DELETE_MS : CANCEL_FADE_MS}ms ${holding ? 'linear' : 'ease-out'};`
	);
</script>

<BaseEdge
	{id}
	{path}
	{markerStart}
	{markerEnd}
	{interactionWidth}
	style={holdStyle}
	onpointerdown={startHold}
	onpointerup={cancelHold}
	onpointercancel={cancelHold}
/>

{#if holding}
	<!--
		A separate overlay, not the class on BaseEdge's own path above: that path's
		opacity is fading throughout the hold, but this pulse must stay fully dark
		regardless. `pointer-events: none` keeps it purely decorative — BaseEdge's
		own (invisible, wide) interaction path underneath still owns pointerup/
		pointercancel.
	-->
	<path d={path} fill="none" class="hold-pulse" />
{/if}

<style>
	.hold-pulse {
		stroke: #1e293b;
		pointer-events: none;
		animation: hold-pulse 500ms linear infinite;
	}

	/* Snap up to 3x width fast, then ease back down before the next pulse — a sharp attack reads as more urgent than an even rise/fall. */
	@keyframes hold-pulse {
		0% {
			stroke-width: 1;
		}
		15% {
			stroke-width: 3;
		}
		100% {
			stroke-width: 1;
		}
	}
</style>
