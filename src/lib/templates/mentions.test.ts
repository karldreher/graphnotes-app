import { describe, expect, it } from 'vitest';
import { deriveMentionLinks, extractMentions, slugifyTitle } from './mentions';
import type { Note, Template } from '../types';

describe('extractMentions', () => {
	it('extracts a single mention', () => {
		expect(extractMentions('see @my-note for details')).toEqual(['my-note']);
	});

	it('extracts multiple mentions in order', () => {
		expect(extractMentions('@first then @second-one')).toEqual(['first', 'second-one']);
	});

	it('returns an empty array when there are no mentions', () => {
		expect(extractMentions('nothing to see here')).toEqual([]);
	});

	it('does not match a bare @ or uppercase slugs', () => {
		expect(extractMentions('email me @ noon, not @Capitalized')).toEqual([]);
	});
});

describe('slugifyTitle', () => {
	it('lowercases and hyphenates', () => {
		expect(slugifyTitle('Hello World')).toBe('hello-world');
	});

	it('collapses non-alphanumeric runs into a single hyphen', () => {
		expect(slugifyTitle('  Multi   Word!! Title  ')).toBe('multi-word-title');
	});
});

const template = (id: string, definition: string): Template => ({
	id,
	name: id,
	definition,
	createdAt: '2026-01-01T00:00:00.000Z',
	updatedAt: '2026-01-01T00:00:00.000Z'
});

const note = (id: string, templateId: string, data: Note['data']): Note => ({
	id,
	templateId,
	workspaceId: 'w1',
	x: 0,
	y: 0,
	data,
	createdAt: '2026-01-01T00:00:00.000Z',
	updatedAt: '2026-01-01T00:00:00.000Z'
});

describe('deriveMentionLinks', () => {
	const templates = [template('tpl', '{\n  title: string\n  body: markdown\n}')];

	it('links a note to the note its markdown field mentions', () => {
		const notes = [
			note('a', 'tpl', { title: 'Hello World', body: '' }),
			note('b', 'tpl', { title: 'Other', body: 'see @hello-world' })
		];
		const links = deriveMentionLinks(notes, templates);
		expect(links).toHaveLength(1);
		expect(links[0].sourceNoteId).toBe('b');
		expect(links[0].targetNoteId).toBe('a');
		expect(links[0].id).toMatch(/^mention:/);
	});

	it('ignores mentions of unknown slugs', () => {
		const notes = [note('a', 'tpl', { title: 'Hello', body: 'see @nobody-here' })];
		expect(deriveMentionLinks(notes, templates)).toEqual([]);
	});

	it('ignores a self-mention', () => {
		const notes = [note('a', 'tpl', { title: 'Hello', body: 'see @hello' })];
		expect(deriveMentionLinks(notes, templates)).toEqual([]);
	});

	it('dedupes repeated mentions of the same note into one link', () => {
		const notes = [
			note('a', 'tpl', { title: 'Hello World', body: '' }),
			note('b', 'tpl', { title: 'Other', body: '@hello-world and @hello-world again' })
		];
		expect(deriveMentionLinks(notes, templates)).toHaveLength(1);
	});

	it('does not scan non-markdown fields', () => {
		const stringOnlyTemplate = [template('tpl2', '{\n  title: string\n  note: string\n}')];
		const notes = [
			note('a', 'tpl2', { title: 'Hello World', note: '' }),
			note('b', 'tpl2', { title: 'Other', note: '@hello-world' })
		];
		expect(deriveMentionLinks(notes, stringOnlyTemplate)).toEqual([]);
	});
});
