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

	/** The pulse overlay's color once a hold completes, ramping from black (Tailwind's `red-600`, the app's destructive-action color). */
	const RAMP_TO = '#dc2626';
	/**
	 * Exponent applied to a hold's elapsed-time ratio before it's used to blend
	 * black to {@link RAMP_TO}, so the ramp starts slow and
	 * accelerates toward red as deletion nears, instead of a linear ramp's even
	 * pace: `0.5 ** 1.32 ≈ 0.4`, i.e. only 40% red at the 2s halfway point of
	 * the 4s hold.
	 */
	const COLOR_RAMP_EXPONENT = 1.32;

	/** Wall-clock time {@link startHold} began the current hold, or `null` when idle. */
	let holdStartedAt = $state<number | null>(null);
	/** Whether this edge is currently mid press-and-hold toward deletion. */
	const holding = $derived(holdStartedAt !== null);
	/** The pulse overlay's current color; only rendered while {@link holding}, and set by the first {@link tickHold}. */
	let pulseColor = $state('black');
	/** The in-flight {@link requestAnimationFrame} handle driving the current hold's ramp, if any. */
	let holdFrame: number | undefined;

	/**
	 * Advances the hold-to-delete ramp on every frame: updates {@link pulseColor}
	 * from the elapsed fraction of {@link HOLD_TO_DELETE_MS}, and deletes the
	 * edge once that fraction reaches 1.
	 * @returns Nothing.
	 */
	function tickHold(): void {
		if (holdStartedAt == null) return;
		const ratio = Math.min((performance.now() - holdStartedAt) / HOLD_TO_DELETE_MS, 1);
		const percent = 100 * ratio ** COLOR_RAMP_EXPONENT;
		pulseColor = `color-mix(in srgb, ${RAMP_TO} ${percent}%, black)`;

		if (ratio >= 1) {
			deleteElements({ edges: [{ id }] });
			return;
		}
		holdFrame = requestAnimationFrame(tickHold);
	}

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
		holdStartedAt = performance.now();
		tickHold();
	}

	/**
	 * Cancels an in-progress hold before it completes, whether because the
	 * pointer was released or the gesture was interrupted.
	 * @returns Nothing.
	 */
	function cancelHold(): void {
		if (holdFrame != null) cancelAnimationFrame(holdFrame);
		holdFrame = undefined;
		holdStartedAt = null;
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
		opacity is fading throughout the hold, but this pulse must stay fully opaque
		regardless (only its color ramps, black to red). `pointer-events: none` keeps
		it purely decorative — BaseEdge's own (invisible, wide) interaction path
		underneath still owns pointerup/pointercancel.
	-->
	<path d={path} fill="none" style="stroke: {pulseColor};" class="hold-pulse" />
{/if}

<style>
	.hold-pulse {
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
