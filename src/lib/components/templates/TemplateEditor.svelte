<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { basicSetup, EditorView } from 'codemirror';
	import {
		Compartment,
		EditorSelection,
		EditorState,
		Prec,
		type Range,
		StateField
	} from '@codemirror/state';
	import {
		autocompletion,
		type CompletionContext,
		type CompletionResult
	} from '@codemirror/autocomplete';
	import { linter, type Diagnostic } from '@codemirror/lint';
	import {
		Decoration,
		type DecorationSet,
		hoverTooltip,
		keymap,
		ViewPlugin,
		type ViewUpdate,
		WidgetType
	} from '@codemirror/view';
	import {
		FIELD_TYPES,
		FIELD_TYPE_DESCRIPTIONS,
		parseTemplateDefinition,
		type TemplateValidationResult
	} from '$lib/templates/parser';
	import { editorThemeStore } from '$lib/state/editorTheme.svelte';
	import type { EditorTheme, FieldType } from '$lib/types';

	/** Color palette for one {@link EditorTheme} skin, applied to both the CodeMirror instance and its surrounding legend/switcher row. */
	interface ThemePalette {
		/** Background of the editor, legend row, and switcher panel. */
		panelBg: string;
		/** Border color around the editor and legend/switcher chrome. */
		border: string;
		/** Editor body text color. */
		editorText: string;
		/** Caret/cursor color. */
		cursor: string;
		/** Selection highlight background. */
		selectionBg: string;
		/** Active-line highlight background. */
		activeLineBg: string;
		/** Gutter background. */
		gutterBg: string;
		/** Gutter (line number) text color. */
		gutterText: string;
		/** Color of highlighted type tokens (the `.cm-type-keyword` decoration). */
		typeKeyword: string;
		/** "Valid types:" label text color. */
		legendLabel: string;
		/** Legend chip background. */
		chipBg: string;
		/** Legend chip text color. */
		chipText: string;
		/** Background of the custom hover tooltip shown above a legend chip. */
		tooltipBg: string;
		/** Text color of the custom hover tooltip shown above a legend chip. */
		tooltipText: string;
		/** Theme-switcher track background. */
		switcherBg: string;
		/** Theme-switcher inactive option text color. */
		switcherText: string;
		/** Theme-switcher selected option's background. */
		switcherActiveBg: string;
		/** Theme-switcher selected option's text color. */
		switcherActiveText: string;
		/** Whether this skin is dark; passed to CodeMirror so built-in widgets (autocomplete, search) adapt their own contrast. */
		dark: boolean;
	}

	/** The three editor skins and their colors. `dark` is the default persisted skin. */
	const THEME_PALETTES: Record<EditorTheme, ThemePalette> = {
		dark: {
			panelBg: '#0f172a',
			border: '#1e293b',
			editorText: '#e2e8f0',
			cursor: '#38bdf8',
			selectionBg: '#334155',
			activeLineBg: 'rgba(148, 163, 184, 0.08)',
			gutterBg: '#0f172a',
			gutterText: '#475569',
			typeKeyword: '#60a5fa',
			legendLabel: '#64748b',
			chipBg: '#1e293b',
			chipText: '#cbd5e1',
			tooltipBg: '#334155',
			tooltipText: '#f1f5f9',
			switcherBg: '#1e293b',
			switcherText: '#94a3b8',
			switcherActiveBg: '#334155',
			switcherActiveText: '#f1f5f9',
			dark: true
		},
		light: {
			panelBg: '#ffffff',
			border: '#e2e8f0',
			editorText: '#0f172a',
			cursor: '#0f172a',
			selectionBg: '#dbeafe',
			activeLineBg: 'rgba(15, 23, 42, 0.03)',
			gutterBg: '#ffffff',
			gutterText: '#94a3b8',
			typeKeyword: '#2563eb',
			legendLabel: '#94a3b8',
			chipBg: '#f1f5f9',
			chipText: '#475569',
			tooltipBg: '#1e293b',
			tooltipText: '#ffffff',
			switcherBg: '#f1f5f9',
			switcherText: '#64748b',
			switcherActiveBg: '#ffffff',
			switcherActiveText: '#0f172a',
			dark: false
		},
		beige: {
			panelBg: '#f6efdf',
			border: '#ddc9a0',
			editorText: '#4b3c28',
			cursor: '#8a5a2b',
			selectionBg: '#e3d3a8',
			activeLineBg: 'rgba(139, 111, 71, 0.08)',
			gutterBg: '#f0e6cd',
			gutterText: '#a8916d',
			typeKeyword: '#a15c1f',
			legendLabel: '#a8916d',
			chipBg: '#ecdfc3',
			chipText: '#6b5638',
			tooltipBg: '#4b3c28',
			tooltipText: '#f6efdf',
			switcherBg: '#ecdfc3',
			switcherText: '#8a7355',
			switcherActiveBg: '#f6efdf',
			switcherActiveText: '#4b3c28',
			dark: false
		}
	};

	/** Ordered options rendered by the theme switcher. */
	const THEME_OPTIONS: { value: EditorTheme; label: string }[] = [
		{ value: 'dark', label: 'Dark' },
		{ value: 'light', label: 'Light' },
		{ value: 'beige', label: 'Beige' }
	];

	/** The active palette, reactive to {@link editorThemeStore}; drives both the CodeMirror theme and the surrounding markup below. */
	const palette = $derived(THEME_PALETTES[editorThemeStore.theme]);

	/** Props for {@link TemplateEditor}. */
	interface Props {
		/** Initial struct definition source shown in the editor. */
		value: string;
		/** Called with the current text and its live validation result on every edit. */
		onChange: (value: string, result: TemplateValidationResult) => void;
		/** When true, the editor is non-editable (used for the pinned default template). Defaults to false. */
		readOnly?: boolean;
	}

	let { value, onChange, readOnly = false }: Props = $props();

	// `container` has no initializer because Svelte's `bind:this={container}` directive (on the
	// wrapper <div> below) assigns it as soon as that element mounts, which — for a top-level
	// element in this component's own markup — always happens before `onMount` runs and reads it.
	// oxlint's static analysis can't see the `bind:this` assignment in the markup, so its
	// `no-unassigned-vars` rule treats this as "always undefined" and flags it; that's a false
	// positive for this specific Svelte idiom, not a real bug, hence the targeted suppression below.
	// oxlint-disable-next-line no-unassigned-vars -- assigned via bind:this before onMount reads it
	let container: HTMLDivElement;

	// `view` is genuinely absent (not just "trust me, it's fine") until `onMount` constructs the
	// CodeMirror instance, and becomes absent again after `onDestroy` tears it down — so its type
	// honestly includes `| undefined` rather than lying with a non-null assertion. `onDestroy` below
	// reads it with `?.` for exactly that reason.
	let view: EditorView | undefined;

	/**
	 * Maps {@link parseTemplateDefinition} errors onto CodeMirror diagnostics for inline squiggles.
	 * @param editorView - The live CodeMirror view to lint the current document of.
	 * @returns One diagnostic per validation error, positioned at its line/column.
	 */
	function templateLinter(editorView: EditorView): Diagnostic[] {
		const text = editorView.state.doc.toString();
		return parseTemplateDefinition(text).errors.map((error) => {
			const lineNumber = Math.min(Math.max(error.line, 1), editorView.state.doc.lines);
			const docLine = editorView.state.doc.line(lineNumber);
			const from = docLine.from + Math.min(Math.max(error.column - 1, 0), docLine.length);
			return { from, to: docLine.to, severity: 'error', message: error.message };
		});
	}

	/** Matches a well-formed "name: type" field line; the `d` flag exposes per-group character offsets. */
	const FIELD_LINE_WITH_OFFSETS = /^(\s*)(\w+)\s*:\s*(\w+)\s*$/d;

	/**
	 * Finds the type token's character range within a single document line,
	 * if the line is a well-formed "name: type" field declaration. Only the
	 * type position (right of the colon, capture group 3) is ever returned —
	 * a field literally named e.g. "string" never matches, since group 2
	 * (the name) is ignored. Shared by the highlighter, hover tooltip, and
	 * autocomplete below so all three agree on what counts as "type position".
	 * @param lineText - Raw text of a single document line, indentation included.
	 * @returns The type token's start/end offsets within `lineText` and its text, or `null` if the line isn't a field declaration.
	 */
	function findTypeToken(lineText: string): { start: number; end: number; text: string } | null {
		const match = FIELD_LINE_WITH_OFFSETS.exec(lineText);
		const typeRange = match?.indices?.[3];
		if (!typeRange) return null;
		const [start, end] = typeRange;
		return { start, end, text: lineText.slice(start, end) };
	}

	/** Decoration applied to a highlighted type token; see {@link computeTypeDecorations}. */
	const typeTokenMark = Decoration.mark({ class: 'cm-type-keyword' });

	/**
	 * Scans every document line for a valid type token (see {@link findTypeToken})
	 * and marks it for syntax highlighting. Field names are never marked,
	 * even when they collide with a type keyword.
	 * @param editorView - The live CodeMirror view to scan.
	 * @returns One mark decoration per valid type token in the document, in document order.
	 */
	function computeTypeDecorations(editorView: EditorView): DecorationSet {
		const marks: Range<Decoration>[] = [];
		for (let lineNumber = 1; lineNumber <= editorView.state.doc.lines; lineNumber++) {
			const line = editorView.state.doc.line(lineNumber);
			const token = findTypeToken(line.text);
			if (token && FIELD_TYPES.includes(token.text as FieldType)) {
				marks.push(typeTokenMark.range(line.from + token.start, line.from + token.end));
			}
		}
		return Decoration.set(marks);
	}

	// Recomputes type-token decorations whenever the document changes; this is the only
	// syntax-highlighting extension in the editor (there's no full language grammar).
	const typeHighlightPlugin = ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(editorView: EditorView) {
				this.decorations = computeTypeDecorations(editorView);
			}
			update(update: ViewUpdate): void {
				if (update.docChanged) this.decorations = computeTypeDecorations(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations }
	);

	/** Matches a field line's name only, ignoring its type; used to detect an explicit `links` field. */
	const FIELD_LINE_NAME = /^(\w+)\s*:/;

	/**
	 * Whether the document already declares a field literally named `links`.
	 * {@link parseTemplateDefinition} auto-appends one regardless, so this
	 * only exists to avoid also rendering the always-on hint line below when
	 * the author typed their own — otherwise the two would look duplicated.
	 * @param doc - The current document text.
	 * @returns `true` if any line's field name is `links`.
	 */
	function hasExplicitLinksField(doc: string): boolean {
		return doc.split('\n').some((line) => FIELD_LINE_NAME.exec(line.trim())?.[1] === 'links');
	}

	/**
	 * Renders the fixed, non-editable "links: links" hint line shown just
	 * above the closing brace. It's a CodeMirror widget, not real document
	 * text, so it can never be selected, edited, or deleted like a normal
	 * line — that's what makes every template always show a `links` field
	 * without the author having to type or being able to remove it.
	 */
	class LinksFieldHintWidget extends WidgetType {
		toDOM(): HTMLElement {
			const line = document.createElement('div');
			line.className = 'cm-line cm-links-field-hint';
			line.textContent = '  links: links';
			line.title = FIELD_TYPE_DESCRIPTIONS.links;
			return line;
		}
		eq(other: WidgetType): boolean {
			return other instanceof LinksFieldHintWidget;
		}
		ignoreEvent(): boolean {
			return true;
		}
	}

	/**
	 * Computes the block decoration for the always-present `links` field
	 * hint, positioned just before the document's closing `}` line. Skipped
	 * when the author already declared their own `links` field (see
	 * {@link hasExplicitLinksField}) or the document doesn't currently end in
	 * a bare `}` (mid-edit, or not yet wrapped in braces at all).
	 * @param state - The current CodeMirror editor state to compute the hint for.
	 * @returns A single-widget decoration set, or an empty set when the hint shouldn't show.
	 */
	function computeLinksHintDecoration(state: EditorState): DecorationSet {
		const doc = state.doc;
		if (hasExplicitLinksField(doc.toString())) return Decoration.none;
		const lastLine = doc.line(doc.lines);
		if (lastLine.text.trim() !== '}') return Decoration.none;
		return Decoration.set([
			Decoration.widget({ widget: new LinksFieldHintWidget(), side: -1, block: true }).range(
				lastLine.from
			)
		]);
	}

	// A block-level decoration (needed so the hint renders as its own line, not inline text)
	// must come from a StateField, not a ViewPlugin — CodeMirror throws a RangeError otherwise.
	const linksFieldHintField = StateField.define<DecorationSet>({
		create: (state) => computeLinksHintDecoration(state),
		update: (decorations, tr) =>
			tr.docChanged ? computeLinksHintDecoration(tr.state) : decorations,
		provide: (field) => EditorView.decorations.from(field)
	});

	/**
	 * Suggests valid {@link FieldType} names once the cursor sits right after
	 * a field name's colon (e.g. "title: str|"). Returns no completions
	 * anywhere else, so field names are never autocompleted with type keywords.
	 * @param context - The current autocomplete context.
	 * @returns Completion options for the type position, or `null` outside it.
	 */
	function typeCompletionSource(context: CompletionContext): CompletionResult | null {
		const line = context.state.doc.lineAt(context.pos);
		const textBeforeCursor = line.text.slice(0, context.pos - line.from);
		const match = /^(\s*\w+\s*:\s*)(\w*)$/.exec(textBeforeCursor);
		if (!match) return null;
		return {
			from: line.from + match[1].length,
			options: FIELD_TYPES.map((type) => ({
				label: type,
				type: 'keyword',
				detail: FIELD_TYPE_DESCRIPTIONS[type]
			})),
			validFor: /^\w*$/
		};
	}

	/**
	 * Shows a description tooltip when hovering the type token of a field
	 * line (right of the colon). Never fires over a field name, even one
	 * that happens to equal a type keyword like "string" — see {@link findTypeToken}.
	 */
	const typeHoverTooltip = hoverTooltip((editorView, pos) => {
		const line = editorView.state.doc.lineAt(pos);
		const token = findTypeToken(line.text);
		if (!token) return null;

		const from = line.from + token.start;
		const to = line.from + token.end;
		if (pos < from || pos > to) return null;
		if (!FIELD_TYPES.includes(token.text as FieldType)) return null;

		return {
			pos: from,
			end: to,
			above: true,
			create() {
				const dom = document.createElement('div');
				dom.className = 'rounded-md bg-slate-800 px-2 py-1 text-xs text-white shadow-lg';
				dom.textContent = FIELD_TYPE_DESCRIPTIONS[token.text as FieldType];
				return { dom };
			}
		};
	});

	/**
	 * Builds the CodeMirror theme extension for one {@link EditorTheme} skin:
	 * fixed layout (font, padding — unchanged across skins) plus that skin's
	 * palette colors. The `dark` flag lets CodeMirror's own built-in widgets
	 * (autocomplete panel, search) pick contrasting colors too.
	 * @param theme - The skin to build a theme extension for.
	 * @returns A CodeMirror `theme()` extension for `theme`.
	 */
	function buildThemeExtension(theme: EditorTheme) {
		const themePalette = THEME_PALETTES[theme];
		return EditorView.theme(
			{
				'&': {
					fontSize: '13px',
					height: '100%',
					backgroundColor: themePalette.panelBg,
					color: themePalette.editorText
				},
				'.cm-content': {
					fontFamily: 'ui-monospace, SFMono-Regular, monospace',
					padding: '12px 0',
					caretColor: themePalette.cursor
				},
				'.cm-scroller': { overflow: 'auto' },
				'.cm-gutters': {
					backgroundColor: themePalette.gutterBg,
					color: themePalette.gutterText,
					border: 'none'
				},
				'.cm-activeLine': { backgroundColor: themePalette.activeLineBg },
				'.cm-activeLineGutter': { backgroundColor: themePalette.activeLineBg },
				'.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
					backgroundColor: themePalette.selectionBg
				},
				'.cm-cursor': { borderLeftColor: themePalette.cursor },
				'.cm-type-keyword': { color: themePalette.typeKeyword, fontWeight: '600' },
				'.cm-links-field-hint': {
					color: themePalette.legendLabel,
					fontStyle: 'italic',
					userSelect: 'none',
					cursor: 'default'
				},
				'.cm-tooltip': {
					backgroundColor: themePalette.tooltipBg,
					color: themePalette.tooltipText,
					border: 'none'
				}
			},
			{ dark: themePalette.dark }
		);
	}

	/** Holds the live theme extension so it can be swapped without recreating the editor; see the `$effect` below. */
	const themeCompartment = new Compartment();

	/**
	 * Inserts a newline indented 2 spaces when the cursor is inside the
	 * definition's outer braces, or a plain unindented newline otherwise.
	 * The grammar is flat (one brace pair, no nesting), so brace depth is
	 * always 0 or 1 and existing lines — including an already-correct,
	 * unindented closing `}` — are never touched or reformatted.
	 * @param target - The CodeMirror view to insert the newline into.
	 * @returns `true`, indicating the key event was handled.
	 */
	function insertIndentedNewline(target: EditorView): boolean {
		target.dispatch(
			target.state.changeByRange((range) => {
				const before = target.state.sliceDoc(0, range.from);
				const depth = (before.match(/\{/g)?.length ?? 0) - (before.match(/\}/g)?.length ?? 0);
				const insert = depth > 0 ? '\n  ' : '\n';
				return {
					changes: { from: range.from, to: range.to, insert },
					range: EditorSelection.cursor(range.from + insert.length)
				};
			})
		);
		return true;
	}

	onMount(() => {
		view = new EditorView({
			state: EditorState.create({
				doc: value,
				extensions: [
					basicSetup,
					// basicSetup's default Enter binding (insertNewlineAndIndent) copies the previous
					// line's leading whitespace onto the new line, which only compounds indentation
					// deeper with every line typed since there's no real language/indent service here.
					// insertIndentedNewline instead computes a flat 2-space indent from brace depth.
					// Prec.highest ensures this overrides basicSetup's own keymap rather than losing to it.
					Prec.highest(keymap.of([{ key: 'Enter', run: insertIndentedNewline }])),
					linter(templateLinter),
					typeHoverTooltip,
					typeHighlightPlugin,
					linksFieldHintField,
					autocompletion({ override: [typeCompletionSource] }),
					EditorView.editable.of(!readOnly),
					EditorState.readOnly.of(readOnly),
					themeCompartment.of(buildThemeExtension(editorThemeStore.theme)),
					EditorView.updateListener.of((update) => {
						if (!update.docChanged) return;
						const text = update.state.doc.toString();
						onChange(text, parseTemplateDefinition(text));
					})
				]
			}),
			parent: container
		});
	});

	onDestroy(() => view?.destroy());

	// Live-swaps the CodeMirror theme extension when the user picks a different skin, without
	// recreating the editor. Guarded on `view` since this can fire before `onMount` runs it once.
	$effect(() => {
		const theme = editorThemeStore.theme;
		view?.dispatch({ effects: themeCompartment.reconfigure(buildThemeExtension(theme)) });
	});
</script>

<div
	class="flex h-full flex-col gap-2 rounded-lg border p-2 transition-colors"
	style="background-color: {palette.panelBg}; border-color: {palette.border};"
>
	<div class="flex items-center justify-between gap-2">
		<div class="flex flex-wrap items-center gap-1.5 text-xs">
			<span class="font-medium" style="color: {palette.legendLabel};">Valid types:</span>
			{#each FIELD_TYPES as type (type)}
				<div class="group relative">
					<span
						class="rounded px-1.5 py-0.5 font-mono"
						style="background-color: {palette.chipBg}; color: {palette.chipText};"
					>
						{type}
					</span>
					<div
						aria-hidden="true"
						class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 rounded-md px-2 py-1 text-xs whitespace-nowrap shadow-lg group-hover:block"
						style="background-color: {palette.tooltipBg}; color: {palette.tooltipText};"
					>
						{FIELD_TYPE_DESCRIPTIONS[type]}
					</div>
				</div>
			{/each}
		</div>
		<div
			class="flex shrink-0 items-center gap-1 rounded-full p-1"
			style="background-color: {palette.switcherBg};"
		>
			{#each THEME_OPTIONS as option (option.value)}
				<button
					type="button"
					onclick={() => editorThemeStore.setTheme(option.value)}
					aria-label={`Switch to ${option.label} editor theme`}
					aria-pressed={editorThemeStore.theme === option.value}
					class="rounded-full px-2 py-1 text-xs font-medium transition-colors"
					style="background-color: {editorThemeStore.theme === option.value
						? palette.switcherActiveBg
						: 'transparent'}; color: {editorThemeStore.theme === option.value
						? palette.switcherActiveText
						: palette.switcherText};"
				>
					{option.label}
				</button>
			{/each}
		</div>
	</div>
	<div
		bind:this={container}
		class="min-h-0 flex-1 overflow-hidden rounded-lg border"
		style="border-color: {palette.border};"
	></div>
</div>
