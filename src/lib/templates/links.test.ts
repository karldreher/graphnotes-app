import { describe, expect, it } from 'vitest';
import { buildLinkedNotesIndex } from './links';
import { deriveMentionLinks } from './mentions';
import type { Note, NoteLink, Template } from '../types';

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

const manualLink = (id: string, sourceNoteId: string, targetNoteId: string): NoteLink => ({
	id,
	sourceNoteId,
	targetNoteId,
	createdAt: '2026-01-01T00:00:00.000Z'
});

const templates = [template('tpl', '{\n  title: string\n  body: markdown\n}')];

/** Mirrors CanvasBoard: index manual and derived mention links together, then read one note. */
const getLinkedNotes = (opts: { noteId: string; notes: Note[]; manualLinks: NoteLink[] }) =>
	buildLinkedNotesIndex(opts.notes, [
		...opts.manualLinks,
		...deriveMentionLinks(opts.notes, templates)
	]).get(opts.noteId) ?? [];

describe('linked notes for one note', () => {
	it('resolves a manual link when the note is the source', () => {
		const notes = [
			note('a', 'tpl', { title: 'A', body: '' }),
			note('b', 'tpl', { title: 'B', body: '' })
		];
		const links = [manualLink('link1', 'a', 'b')];
		const result = getLinkedNotes({ noteId: 'a', notes, manualLinks: links });
		expect(result.map((n) => n.id)).toEqual(['b']);
	});

	it('resolves a manual link when the note is the target', () => {
		const notes = [
			note('a', 'tpl', { title: 'A', body: '' }),
			note('b', 'tpl', { title: 'B', body: '' })
		];
		const links = [manualLink('link1', 'a', 'b')];
		const result = getLinkedNotes({ noteId: 'b', notes, manualLinks: links });
		expect(result.map((n) => n.id)).toEqual(['a']);
	});

	it('resolves a mention link', () => {
		const notes = [
			note('a', 'tpl', { title: 'Hello World', body: '' }),
			note('b', 'tpl', { title: 'Other', body: 'see @hello-world' })
		];
		const result = getLinkedNotes({ noteId: 'b', notes, manualLinks: [] });
		expect(result.map((n) => n.id)).toEqual(['a']);
	});

	it('dedupes a note linked both manually and by mention', () => {
		const notes = [
			note('a', 'tpl', { title: 'Hello World', body: '' }),
			note('b', 'tpl', { title: 'Other', body: 'see @hello-world' })
		];
		const links = [manualLink('link1', 'b', 'a')];
		const result = getLinkedNotes({ noteId: 'b', notes, manualLinks: links });
		expect(result).toHaveLength(1);
		expect(result[0].id).toBe('a');
	});

	it('excludes unrelated notes', () => {
		const notes = [
			note('a', 'tpl', { title: 'A', body: '' }),
			note('b', 'tpl', { title: 'B', body: '' }),
			note('c', 'tpl', { title: 'C', body: '' })
		];
		const links = [manualLink('link1', 'a', 'b')];
		const result = getLinkedNotes({ noteId: 'c', notes, manualLinks: links });
		expect(result).toEqual([]);
	});

	it('drops a manual link pointing at a note that no longer exists', () => {
		const notes = [note('a', 'tpl', { title: 'A', body: '' })];
		const links = [manualLink('link1', 'a', 'deleted-note')];
		const result = getLinkedNotes({ noteId: 'a', notes, manualLinks: links });
		expect(result).toEqual([]);
	});

	it('sorts linked notes alphabetically by title regardless of link order', () => {
		const notes = [
			note('a', 'tpl', { title: 'Center', body: '' }),
			note('b', 'tpl', { title: 'Zebra', body: '' }),
			note('c', 'tpl', { title: 'Apple', body: '' })
		];
		const links = [manualLink('link1', 'a', 'b'), manualLink('link2', 'a', 'c')];
		const result = getLinkedNotes({ noteId: 'a', notes, manualLinks: links });
		expect(result.map((n) => n.data.title)).toEqual(['Apple', 'Zebra']);
	});

	it('shows a link on both notes when exactly two notes are linked to each other', () => {
		const notes = [
			note('a', 'tpl', { title: 'A', body: '' }),
			note('b', 'tpl', { title: 'B', body: '' })
		];
		const links = [manualLink('link1', 'a', 'b')];
		const resultA = getLinkedNotes({ noteId: 'a', notes, manualLinks: links });
		const resultB = getLinkedNotes({ noteId: 'b', notes, manualLinks: links });
		expect(resultA.map((n) => n.id)).toEqual(['b']);
		expect(resultB.map((n) => n.id)).toEqual(['a']);
	});
});

describe('buildLinkedNotesIndex', () => {
	it('indexes every note in one pass, matching per-note lookups', () => {
		const notes = [
			note('a', 'tpl', { title: 'Alpha', body: 'see @charlie' }),
			note('b', 'tpl', { title: 'Bravo', body: '' }),
			note('c', 'tpl', { title: 'Charlie', body: '' })
		];
		const manualLinks = [manualLink('l1', 'b', 'a')];
		const index = buildLinkedNotesIndex(notes, [
			...manualLinks,
			...deriveMentionLinks(notes, templates)
		]);
		for (const n of notes) {
			const expected = getLinkedNotes({ noteId: n.id, notes, manualLinks });
			expect(index.get(n.id) ?? []).toEqual(expected);
		}
		expect(index.get('a')?.map((n) => n.id)).toEqual(['b', 'c']);
	});

	it('omits notes with no links', () => {
		const notes = [note('a', 'tpl', { title: 'A', body: '' })];
		expect(buildLinkedNotesIndex(notes, []).has('a')).toBe(false);
	});
});
