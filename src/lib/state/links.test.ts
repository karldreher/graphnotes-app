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

	it('removes a link by id', () => {
		const link = linkStore.connect('a', 'b');
		linkStore.remove(link.id);
		expect(linkStore.links).toEqual([]);
	});

	it('removes every link touching a given note', () => {
		linkStore.connect('a', 'b');
		linkStore.connect('b', 'c');
		linkStore.connect('c', 'd');
		linkStore.removeForNote('b');
		expect(linkStore.links).toEqual([
			expect.objectContaining({ sourceNoteId: 'c', targetNoteId: 'd' })
		]);
	});
});
