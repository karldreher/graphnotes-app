/**
 * The whole app is client-only: state lives in localStorage and the canvas
 * is a fully interactive client-side surface, so server rendering has
 * nothing useful to produce.
 */
export const ssr = false;

/**
 * adapter-static requires every route to be prerenderable (no SPA fallback
 * page is configured), and both routes here are fully static with no
 * dynamic segments, so this is safe.
 */
export const prerender = true;
