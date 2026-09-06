import { beforeEach, describe, expect, it } from 'vitest';
import { createLocalStorageAdapter } from './storage';
import type { Note, NoteLink, Template, Workspace } from './types';

beforeEach(() => {
	localStorage.clear();
});

describe('createLocalStorageAdapter', () => {
	it('returns an empty array for every collection before anything is saved', () => {
		const storage = createLocalStorageAdapter();
		expect(storage.loadTemplates()).toEqual([]);
		expect(storage.loadNotes()).toEqual([]);
		expect(storage.loadLinks()).toEqual([]);
		expect(storage.loadWorkspaces()).toEqual([]);
	});

	it('round-trips templates through save/load', () => {
		const storage = createLocalStorageAdapter();
		const templates: Template[] = [
			{
				id: 't1',
				name: 'Person',
				definition: '{\n  title: string\n}',
				createdAt: '2026-01-01T00:00:00.000Z',
				updatedAt: '2026-01-01T00:00:00.000Z'
			}
		];
		storage.saveTemplates(templates);
		expect(storage.loadTemplates()).toEqual(templates);
	});

	it('round-trips notes through save/load', () => {
		const storage = createLocalStorageAdapter();
		const notes: Note[] = [
			{
				id: 'n1',
				templateId: 't1',
				workspaceId: 'w1',
				x: 10,
				y: 20,
				data: { title: 'Hi' },
				createdAt: '2026-01-01T00:00:00.000Z',
				updatedAt: '2026-01-01T00:00:00.000Z'
			}
		];
		storage.saveNotes(notes);
		expect(storage.loadNotes()).toEqual(notes);
	});

	it('round-trips links through save/load', () => {
		const storage = createLocalStorageAdapter();
		const links: NoteLink[] = [
			{ id: 'l1', sourceNoteId: 'n1', targetNoteId: 'n2', createdAt: '2026-01-01T00:00:00.000Z' }
		];
		storage.saveLinks(links);
		expect(storage.loadLinks()).toEqual(links);
	});

	it('round-trips workspaces through save/load', () => {
		const storage = createLocalStorageAdapter();
		const workspaces: Workspace[] = [{ id: 'w1', name: 'Default' }];
		storage.saveWorkspaces(workspaces);
		expect(storage.loadWorkspaces()).toEqual(workspaces);
	});

	it('returns null for the active workspace id before anything is saved, and round-trips it after', () => {
		const storage = createLocalStorageAdapter();
		expect(storage.loadActiveWorkspaceId()).toBeNull();
		storage.saveActiveWorkspaceId('w1');
		expect(storage.loadActiveWorkspaceId()).toBe('w1');
	});

	it('falls back to an empty array when a stored value is corrupt JSON', () => {
		localStorage.setItem('graphnotes:v1:templates', 'not json');
		const storage = createLocalStorageAdapter();
		expect(storage.loadTemplates()).toEqual([]);
	});

	it('keeps each collection under its own key, independent of the others', () => {
		const storage = createLocalStorageAdapter();
		storage.saveTemplates([
			{
				id: 't1',
				name: 'Person',
				definition: '{}',
				createdAt: '2026-01-01T00:00:00.000Z',
				updatedAt: '2026-01-01T00:00:00.000Z'
			}
		]);
		expect(storage.loadNotes()).toEqual([]);
		expect(storage.loadLinks()).toEqual([]);
	});
});
