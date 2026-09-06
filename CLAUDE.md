# GraphNotes

An infinite canvas of typed, linked sticky notes, built with SvelteKit 2 + Svelte 5 (runes) + TypeScript.

- **Canvas** tab (`/`): pan/zoom board of notes, built on Svelte Flow (`@xyflow/svelte`).
- **Templates** tab (`/templates`): define note types as a Go-like struct (`{ name: type }`), edited in a CodeMirror 6 editor with inline validation and type hover tooltips.
- Field types: `string`, `number`, `boolean`, `markdown`, `date`. Every note has a view mode (read-only, formatted) and an edit mode (live inputs), toggled per-note via its "Edit" button.
- Notes can be linked two ways: dragging a connection between notes (persisted `NoteLink` rows), and `@mention`s typed inside markdown fields (derived, read-only, dashed edges — never persisted, recomputed from note content).
- Storage is `localStorage` only for now, entirely behind the `GraphNotesStorage` interface in `src/lib/storage.ts` — never call `localStorage` directly anywhere else, so a future backend swap only means writing a new implementation of that interface.
- App state lives in singleton `.svelte.ts` store classes under `src/lib/state/` (Svelte 5 runes: `$state` fields, plain methods that mutate and persist). Components read these singletons directly; don't introduce another state-management layer.
- The whole app is client-only (`ssr = false` in the root `+layout.ts`) since everything depends on `localStorage` and an interactive canvas.

## TSDoc — mandatory

**Every function, type, interface, class, and component prop must have a TSDoc comment.** This applies to `.ts` files and the `<script>` block of `.svelte` files alike, including private/internal helpers, not just exported public API.

- Functions/methods: a summary line, plus `@param` for each parameter and `@returns` for anything that isn't `void`.
- Types/interfaces: a summary on the type itself, and a comment on every field/property.
- Svelte components: declare a local `interface Props` with a TSDoc comment per field, and destructure via `let { ... }: Props = $props()`. Document the `Props` interface even for single-prop components.
- Classes: a summary on the class, and on every public method (see `src/lib/state/*.svelte.ts` for the pattern).

Example:

```ts
/**
 * Renames an existing template by id. No-op if the id doesn't exist.
 * @param id - The {@link Template.id} to rename.
 * @param name - The new display name.
 * @returns Nothing.
 */
rename(id: string, name: string): void { ... }
```

### oxlint enforcement (and its limits)

`npm run lint` runs `oxlint` (with its `jsdoc` plugin, rules set to `error`) followed by `prettier --check`. The `jsdoc/require-param`, `jsdoc/require-param-description`, `jsdoc/require-returns`, and `jsdoc/require-returns-description` rules will fail the build if a documented function is missing `@param`/`@returns` tags.

Two real gaps to know about, since they're not caught by tooling:

1. **oxlint has no `require-jsdoc`-equivalent rule** (verified against `oxlint --help` / the shipped config schema — the `jsdoc` plugin only validates the _content_ of a JSDoc comment that already exists, e.g. `require-param`, `require-returns`; there is no rule that mandates a comment be present at all). So a function with **zero** doc comment passes lint silently. The "every function needs TSDoc" rule above is enforced by code review, not the linter — treat a missing comment as a review blocker even though `npm run lint` won't catch it.
2. **Destructured parameters and TSDoc**: `jsdoc/require-param` does not accept documenting an inline-destructured parameter by its individual property names (e.g. `function f({ a, b }: {...})` couldn't be satisfied with `@param a` / `@param b`, even though those are the actual bound names). The established pattern in this codebase is to name the whole parameter instead and access properties off it (see `handleNodeDragStop`/`handleConnect`/`handleDelete` in `src/lib/components/canvas/CanvasBoard.svelte`) — this also happens to document more cleanly. Prefer that pattern over inline destructuring in function signatures.

Beyond jsdoc, the `.oxlintrc.json` only enables the `correctness` (error) and `suspicious` (warn) rule categories, plus the jsdoc content rules above — deliberately not the `style`/`pedantic`/`restriction` categories, which pull in very opinionated rules (alphabetical object-key sorting, banning `continue`/ternaries/magic numbers, etc.) that don't match this codebase's conventions and would mostly generate noise rather than catching bugs.

## Type escapes — always explain, don't just suppress

Non-null assertions (`!`), `undefined` used as a real return/state value, and `// oxlint-disable` comments are all allowed, but never silently. Each one needs a comment explaining _why_ it's safe, not just _that_ it's suppressed. See `src/lib/components/templates/TemplateEditor.svelte` (the `container`/`view` fields) and `src/lib/components/canvas/NoteNode.svelte` (the field-value `as string`/`as number`/`as boolean` casts) for the expected level of detail — each explains the specific invariant that makes the escape safe (a Svelte `bind:this` timing guarantee, a component lifecycle, a runtime-validated union narrowing) rather than just asserting it away.

Prefer an honest `T | undefined` type over a non-null assertion when a value is genuinely absent for part of a component's lifecycle (see `view` in `TemplateEditor.svelte`) — only reach for `!` when the surrounding code truly cannot express the invariant any other way, and always comment why.

## Testing

`npm run test` (`vitest run`) is the default verification step after a logic change — it runs in a plain Node environment (no jsdom, no browser, no Playwright) in well under a second, and should be run after touching anything in `src/lib/`.

- **Pure logic** (`src/lib/templates/parser.ts`, `src/lib/templates/mentions.ts`, `src/lib/date.ts`, `src/lib/markdown.ts`) gets a `*.test.ts` next to the source file. This is where most coverage should live — it's cheap and catches the most.
- **`localStorage`** is tested against a hand-rolled in-memory `Storage` stub in `src/test-setup.ts` (assigned to `globalThis.localStorage`), not jsdom/happy-dom — only two methods are ever used, so a real DOM implementation isn't worth the dependency.
- **Rune-based stores** (`src/lib/state/*.svelte.ts`) are tested directly as plain classes in the same Node project — `$state`/`$derived` don't need a browser to run, only Vite's Svelte plugin to compile the file, which the existing `vite.config.ts` already provides. Because each store is an app-wide singleton, isolate every test with `vi.resetModules()` + a dynamic `import()` in `beforeEach` (see `src/lib/state/notes.test.ts` for the pattern) rather than relying on `beforeEach` alone to reset in-memory state.
- **No component-rendering tests, no E2E, no Playwright, no browser automation of any kind.** This is a deliberate scope decision, not an oversight: `CanvasBoard.svelte`/`NoteNode.svelte`/`TemplateEditor.svelte` are thin wrappers around Svelte Flow and CodeMirror, and mocking those convincingly costs more than it protects. That integration surface has **no automated coverage**.
- **Don't install or invoke Playwright, chromium-cli, or any other headless-browser driver to verify this integration surface yourself** — not even for a one-off manual check, and regardless of what a generic "run/verify the app" skill or workflow suggests doing by default. When you touch `CanvasBoard.svelte`/`NoteNode.svelte`/`TemplateEditor.svelte` (or anything else only reachable through Svelte Flow/CodeMirror), the right move is: start the dev server (`npm run dev`) and tell the user what to click through to verify it, or ask them to confirm it works. Defer the actual browser-driving to the user.
- Test files are exempt from the TSDoc mandate below and from oxlint's jsdoc rules (`**/*.test.ts` is in `.oxlintrc.json`'s `ignorePatterns`) — test intent lives in `describe`/`it` names.

## Commands

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run check` — `svelte-check` (TypeScript + Svelte type checking)
- `npm run test` — `vitest run`, the default check after any logic change
- `npm run test:watch` — `vitest` in watch mode
- `npm run lint` — `oxlint` + `prettier --check`
- `npm run lint:fix` — `oxlint --fix` + `prettier --write`
- `npm run format` — `prettier --write`
