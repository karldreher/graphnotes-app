/**
 * Escapes HTML-significant characters so raw markdown text is safe to inject.
 * @param text - Raw, untrusted text.
 * @returns The text with `& < > "` replaced by their HTML entities.
 */
function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Renders a constrained subset of markdown (headings, bold, italic, inline
 * code, links, unordered lists, paragraphs) plus `@mention` highlighting to
 * an HTML string, for read-only note display. Not a full CommonMark
 * implementation — intentionally small since notes are short, personal
 * content rather than arbitrary documents.
 * @param text - Raw markdown source from a note's markdown field.
 * @returns Sanitized HTML ready for `{@html ...}`, or an empty string for blank input.
 */
export function renderMarkdownToHtml(text: string): string {
	if (!text.trim()) return '';

	const blocks = escapeHtml(text).split(/\n{2,}/);

	return blocks
		.map((block) => {
			const lines = block.split('\n');

			if (lines.every((line) => /^[-*]\s+/.test(line))) {
				const items = lines
					.map((line) => `<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`)
					.join('');
				return `<ul class="list-disc pl-5">${items}</ul>`;
			}

			const heading = block.match(/^(#{1,3})\s+(.*)$/);
			if (heading) {
				const level = heading[1].length;
				return `<h${level} class="font-semibold">${inline(heading[2])}</h${level}>`;
			}

			return `<p>${lines.map(inline).join('<br />')}</p>`;
		})
		.join('');
}

/**
 * Applies inline markdown formatting (bold/italic/code/links) and `@mention` highlighting.
 * @param text - Already HTML-escaped text for one block.
 * @returns The text with inline formatting converted to HTML tags.
 */
function inline(text: string): string {
	return text
		.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
		.replace(/\*([^*]+)\*/g, '<em>$1</em>')
		.replace(/`([^`]+)`/g, '<code class="rounded bg-slate-100 px-1 py-0.5 text-[0.85em]">$1</code>')
		.replace(
			/\[([^\]]+)\]\(([^)]+)\)/g,
			'<a href="$2" target="_blank" rel="noopener noreferrer" class="text-sky-600 underline">$1</a>'
		)
		.replace(
			/@([a-z0-9]+(?:-[a-z0-9]+)*)/g,
			'<span class="rounded bg-sky-50 px-1 text-sky-700">@$1</span>'
		);
}
