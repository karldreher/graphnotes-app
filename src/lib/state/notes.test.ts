import { beforeEach, describe, expect, it, vi } from 'vitest';

let noteStore: typeof import('./notes.svelte').noteStore;

beforeEach(async () => {
	localStorage.clear();
	vi.resetModules();
	({ noteStore } = await import('./notes.svelte'));
});

describe('NoteStore', () => {
	it('starts empty when nothing was persisted', () => {
		expect(noteStore.notes).toEqual([]);
	});

	it('creates a note with the given template and position', () => {
		const note = noteStore.create('tpl-1', 10, 20);
		expect(note).toMatchObject({ templateId: 'tpl-1', x: 10, y: 20, data: {} });
		expect(noteStore.notes).toHaveLength(1);
	});

	it('persists a created note across a fresh store instance', async () => {
		noteStore.create('tpl-1', 0, 0);
		vi.resetModules();
		const { noteStore: reloaded } = await import('./notes.svelte');
		expect(reloaded.notes).toHaveLength(1);
	});

	it('moves a note to a new position', () => {
		const note = noteStore.create('tpl-1', 0, 0);
		noteStore.move(note.id, 100, 200);
		expect(noteStore.get(note.id)).toMatchObject({ x: 100, y: 200 });
	});

	it('is a no-op when moving an unknown id', () => {
		expect(() => noteStore.move('missing', 1, 1)).not.toThrow();
	});

	it('merges a data patch into a note', () => {
		const note = noteStore.create('tpl-1', 0, 0);
		noteStore.updateData(note.id, { title: 'Hello' });
		noteStore.updateData(note.id, { age: 5 });
		expect(noteStore.get(note.id)?.data).toEqual({ title: 'Hello', age: 5 });
	});

	it('returns undefined from get for an unknown id', () => {
		expect(noteStore.get('missing')).toBeUndefined();
	});

	it('removes a note by id', () => {
		const note = noteStore.create('tpl-1', 0, 0);
		noteStore.remove(note.id);
		expect(noteStore.notes).toEqual([]);
	});
});
