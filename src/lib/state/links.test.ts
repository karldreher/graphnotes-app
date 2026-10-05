import { beforeEach, describe, expect, it, vi } from 'vitest';

let linkStore: typeof import('./links.svelte').linkStore;

beforeEach(async () => {
	localStorage.clear();
	vi.resetModules();
	({ linkStore } = await import('./links.svelte'));
});

describe('LinkStore', () => {
	it('starts empty when nothing was persisted', () => {
		expect(linkStore.links).toEqual([]);
	});

	it('connects two notes', () => {
		const link = linkStore.connect('a', 'b');
		expect(link).toMatchObject({ sourceNoteId: 'a', targetNoteId: 'b' });
		expect(linkStore.links).toHaveLength(1);
	});

	it('persists a connection across a fresh store instance', async () => {
		linkStore.connect('a', 'b');
		vi.resetModules();
		const { linkStore: reloaded } = await import('./links.svelte');
		expect(reloaded.links).toHaveLength(1);
	});

	it('ignores a note connected to itself', () => {
		expect(linkStore.connect('a', 'a')).toBeNull();
		expect(linkStore.links).toEqual([]);
	});

	it('ignores a duplicate link in a direction that already has one', () => {
		linkStore.connect('a', 'b');
		expect(linkStore.connect('a', 'b')).toBeNull();
		expect(linkStore.links).toHaveLength(1);
	});

	it('allows the opposite direction of an existing link', () => {
		linkStore.connect('a', 'b');
		expect(linkStore.connect('b', 'a')).not.toBeNull();
		expect(linkStore.links).toHaveLength(2);
	});

	it('drops self-links persisted by earlier builds when loading', async () => {
		localStorage.setItem(
			'graphnotes:v1:links',
			JSON.stringify([
				{ id: '1', sourceNoteId: 'a', targetNoteId: 'a', createdAt: '2020-01-01T00:00:00.000Z' },
				{ id: '2', sourceNoteId: 'a', targetNoteId: 'b', createdAt: '2020-01-01T00:00:00.000Z' }
			])
		);
		vi.resetModules();
		const { linkStore: reloaded } = await import('./links.svelte');
		expect(reloaded.links).toEqual([expect.objectContaining({ id: '2' })]);
	});

	it('removes a link by id', () => {
		const link = linkStore.connect('a', 'b')!;
		linkStore.remove(link.id);
		expect(linkStore.links).toEqual([]);
	});

	it('removes every link touching a given note', () => {
		linkStore.connect('a', 'b');
		linkStore.connect('b', 'c');
		linkStore.connect('c', 'd');
		linkStore.removeForNotes(['b']);
		expect(linkStore.links).toEqual([
			expect.objectContaining({ sourceNoteId: 'c', targetNoteId: 'd' })
		]);
	});

	it('removes every link touching any note in a batch', () => {
		linkStore.connect('a', 'b');
		linkStore.connect('b', 'c');
		linkStore.connect('c', 'd');
		linkStore.removeForNotes(['a', 'c']);
		expect(linkStore.links).toEqual([]);
	});

	it('leaves unrelated links untouched by a batch removal', () => {
		linkStore.connect('a', 'b');
		linkStore.connect('c', 'd');
		linkStore.removeForNotes(['a']);
		expect(linkStore.links).toEqual([
			expect.objectContaining({ sourceNoteId: 'c', targetNoteId: 'd' })
		]);
	});

	it('is a no-op when batch-removing an empty list of notes', () => {
		linkStore.connect('a', 'b');
		linkStore.removeForNotes([]);
		expect(linkStore.links).toHaveLength(1);
	});

	it('removes links by endpoints, only in the matching direction', () => {
		linkStore.connect('a', 'b');
		linkStore.connect('b', 'a');
		linkStore.removeByEndpoints([{ source: 'a', target: 'b' }]);
		expect(linkStore.links).toEqual([
			expect.objectContaining({ sourceNoteId: 'b', targetNoteId: 'a' })
		]);
		expect(linkStore.canConnect('a', 'b')).toBe(true);
		expect(linkStore.canConnect('b', 'a')).toBe(false);
	});
});
