<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { basicSetup, EditorView } from 'codemirror';
	import { EditorState, Prec } from '@codemirror/state';
	import { insertNewline } from '@codemirror/commands';
	import { linter, type Diagnostic } from '@codemirror/lint';
	import { hoverTooltip, keymap } from '@codemirror/view';
	import {
		FIELD_TYPES,
		FIELD_TYPE_DESCRIPTIONS,
		parseTemplateDefinition,
		type TemplateValidationResult
	} from '$lib/templates/parser';
	import type { FieldType } from '$lib/types';

	/** Props for {@link TemplateEditor}. */
	interface Props {
		/** Initial struct definition source shown in the editor. */
		value: string;
		/** Called with the current text and its live validation result on every edit. */
		onChange: (value: string, result: TemplateValidationResult) => void;
	}

	let { value, onChange }: Props = $props();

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

	const typeHoverTooltip = hoverTooltip((editorView, pos) => {
		const { from, to, text } = editorView.state.doc.lineAt(pos);
		let start = pos;
		let end = pos;
		while (start > from && /\w/.test(text[start - from - 1])) start--;
		while (end < to && /\w/.test(text[end - from])) end++;
		if (start === end) return null;

		const word = text.slice(start - from, end - from);
		if (!FIELD_TYPES.includes(word as FieldType)) return null;

		return {
			pos: start,
			end,
			above: true,
			create() {
				const dom = document.createElement('div');
				dom.className = 'rounded-md bg-slate-800 px-2 py-1 text-xs text-white shadow-lg';
				dom.textContent = FIELD_TYPE_DESCRIPTIONS[word as FieldType];
				return { dom };
			}
		};
	});

	onMount(() => {
		view = new EditorView({
			state: EditorState.create({
				doc: value,
				extensions: [
					basicSetup,
					// basicSetup's default Enter binding (insertNewlineAndIndent) copies the previous
					// line's leading whitespace onto the new line. This template syntax is flat — one
					// "name: type" per line, never nested — so that copying only compounds indentation
					// deeper with every line typed. Prec.highest ensures this overrides basicSetup's
					// own keymap rather than losing to it.
					Prec.highest(keymap.of([{ key: 'Enter', run: insertNewline }])),
					linter(templateLinter),
					typeHoverTooltip,
					EditorView.theme({
						'&': { fontSize: '13px', height: '100%' },
						'.cm-content': {
							fontFamily: 'ui-monospace, SFMono-Regular, monospace',
							padding: '12px 0'
						},
						'.cm-scroller': { overflow: 'auto' }
					}),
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
</script>

<div
	bind:this={container}
	class="h-full overflow-hidden rounded-lg border border-slate-200 bg-white"
></div>
