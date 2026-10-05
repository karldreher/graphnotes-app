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
		const note = noteStore.create('tpl-1', 'ws-1', 10, 20);
		expect(note).toMatchObject({ templateId: 'tpl-1', x: 10, y: 20, data: {} });
		expect(noteStore.notes).toHaveLength(1);
	});

	it('persists a created note across a fresh store instance', async () => {
		noteStore.create('tpl-1', 'ws-1', 0, 0);
		vi.resetModules();
		const { noteStore: reloaded } = await import('./notes.svelte');
		expect(reloaded.notes).toHaveLength(1);
	});

	it('moves a note to a new position', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.move(note.id, 100, 200);
		expect(noteStore.get(note.id)).toMatchObject({ x: 100, y: 200 });
	});

	it('is a no-op when moving an unknown id', () => {
		expect(() => noteStore.move('missing', 1, 1)).not.toThrow();
	});

	it('merges a data patch into a note', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.updateData(note.id, { title: 'Hello' });
		noteStore.updateData(note.id, { age: 5 });
		expect(noteStore.get(note.id)?.data).toEqual({ title: 'Hello', age: 5 });
	});

	it('returns undefined from get for an unknown id', () => {
		expect(noteStore.get('missing')).toBeUndefined();
	});

	it('removes a note by id', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.remove(note.id);
		expect(noteStore.notes).toEqual([]);
	});

	it('exits edit mode when the note being edited is removed', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(note.id);
		noteStore.remove(note.id);
		expect(noteStore.editingNoteId).toBeNull();
	});

	it('leaves an unrelated note editing when removing a different note', () => {
		const a = noteStore.create('tpl-1', 'ws-1', 0, 0);
		const b = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(a.id);
		noteStore.remove(b.id);
		expect(noteStore.editingNoteId).toBe(a.id);
	});

	it('starts editing when no note is being edited', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		expect(noteStore.startEditing(note.id)).toBe(true);
		expect(noteStore.editingNoteId).toBe(note.id);
	});

	it('refuses to start editing a different note while one is already being edited', () => {
		const a = noteStore.create('tpl-1', 'ws-1', 0, 0);
		const b = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(a.id);
		expect(noteStore.startEditing(b.id)).toBe(false);
		expect(noteStore.editingNoteId).toBe(a.id);
	});

	it('allows re-entering edit mode for the note already being edited', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(note.id);
		expect(noteStore.startEditing(note.id)).toBe(true);
		expect(noteStore.editingNoteId).toBe(note.id);
	});

	it('stops editing the note that currently holds edit mode', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(note.id);
		noteStore.stopEditing(note.id);
		expect(noteStore.editingNoteId).toBeNull();
	});

	it('is a no-op to stop editing a note that does not hold edit mode', () => {
		const a = noteStore.create('tpl-1', 'ws-1', 0, 0);
		const b = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(a.id);
		noteStore.stopEditing(b.id);
		expect(noteStore.editingNoteId).toBe(a.id);
	});

	it('removes every note belonging to a workspace', () => {
		noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.create('tpl-1', 'ws-1', 0, 0);
		const other = noteStore.create('tpl-1', 'ws-2', 0, 0);
		noteStore.removeForWorkspace('ws-1');
		expect(noteStore.notes).toEqual([expect.objectContaining({ id: other.id })]);
	});

	it('exits edit mode when the edited note is removed via removeForWorkspace', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(note.id);
		noteStore.removeForWorkspace('ws-1');
		expect(noteStore.editingNoteId).toBeNull();
	});

	it('backfills a missing workspaceId on legacy notes', async () => {
		localStorage.setItem(
			'graphnotes:v1:notes',
			JSON.stringify([
				{
					id: 'n1',
					templateId: 'tpl-1',
					x: 0,
					y: 0,
					data: {},
					createdAt: '2020-01-01T00:00:00.000Z',
					updatedAt: '2020-01-01T00:00:00.000Z'
				}
			])
		);
		vi.resetModules();
		const { noteStore: reloaded } = await import('./notes.svelte');
		reloaded.backfillMissingWorkspaceId('ws-default');
		expect(reloaded.notes).toEqual([expect.objectContaining({ workspaceId: 'ws-default' })]);
	});

	it('leaves notes that already have a workspaceId untouched by backfill', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.backfillMissingWorkspaceId('ws-default');
		expect(noteStore.get(note.id)?.workspaceId).toBe('ws-1');
	});

	it('removes several notes at once and exits edit mode if one held it', () => {
		const a = noteStore.create('tpl-1', 'ws-1', 0, 0);
		const b = noteStore.create('tpl-1', 'ws-1', 0, 0);
		const c = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.startEditing(b.id);
		noteStore.removeMany([a.id, b.id]);
		expect(noteStore.notes.map((n) => n.id)).toEqual([c.id]);
		expect(noteStore.editingNoteId).toBeNull();
		expect(noteStore.get(a.id)).toBeUndefined();
	});

	it('returns the ids removed with a workspace', () => {
		const a = noteStore.create('tpl-1', 'ws-1', 0, 0);
		noteStore.create('tpl-1', 'ws-2', 0, 0);
		expect(noteStore.removeForWorkspace('ws-1')).toEqual([a.id]);
		expect(noteStore.notes).toHaveLength(1);
	});

	it('tracks which templates are in use', () => {
		const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
		expect(noteStore.usedTemplateIds.has('tpl-1')).toBe(true);
		noteStore.remove(note.id);
		expect(noteStore.usedTemplateIds.has('tpl-1')).toBe(false);
	});

	it('coalesces rapid field edits into one trailing save', () => {
		vi.useFakeTimers();
		try {
			const note = noteStore.create('tpl-1', 'ws-1', 0, 0);
			const setItem = vi.spyOn(localStorage, 'setItem');
			noteStore.updateData(note.id, { title: 'a' });
			noteStore.updateData(note.id, { title: 'ab' });
			noteStore.updateData(note.id, { title: 'abc' });
			expect(setItem).not.toHaveBeenCalled();
			vi.advanceTimersByTime(300);
			expect(setItem).toHaveBeenCalledTimes(1);
			expect(JSON.parse(localStorage.getItem('graphnotes:v1:notes') ?? '[]')[0].data.title).toBe(
				'abc'
			);
		} finally {
			vi.useRealTimers();
		}
	});
});
