import { describe, expect, it } from 'vitest';
import { renderMarkdownToHtml } from './markdown';

describe('renderMarkdownToHtml', () => {
	it('returns an empty string for blank input', () => {
		expect(renderMarkdownToHtml('   ')).toBe('');
	});

	it('escapes raw HTML in the input', () => {
		expect(renderMarkdownToHtml('<script>alert(1)</script>')).not.toContain('<script>');
	});

	it('renders bold and italic', () => {
		const html = renderMarkdownToHtml('**bold** and *italic*');
		expect(html).toContain('<strong>bold</strong>');
		expect(html).toContain('<em>italic</em>');
	});

	it('renders inline code', () => {
		expect(renderMarkdownToHtml('`code`')).toContain('<code');
	});

	it('renders a link', () => {
		const html = renderMarkdownToHtml('[text](https://example.com)');
		expect(html).toContain('href="https://example.com"');
		expect(html).toContain('>text</a>');
	});

	it('highlights an @mention', () => {
		const html = renderMarkdownToHtml('see @some-note');
		expect(html).toContain('@some-note');
		expect(html).toContain('class="rounded bg-sky-50');
	});

	it('renders a heading', () => {
		expect(renderMarkdownToHtml('# Title')).toContain('<h1');
	});

	it('renders an unordered list', () => {
		const html = renderMarkdownToHtml('- one\n- two');
		expect(html).toContain('<ul');
		expect(html).toContain('<li>one</li>');
		expect(html).toContain('<li>two</li>');
	});
});
