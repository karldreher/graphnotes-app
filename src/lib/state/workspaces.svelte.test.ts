import { beforeEach, describe, expect, it, vi } from 'vitest';

let workspaceStore: typeof import('./workspaces.svelte').workspaceStore;
let DEFAULT_WORKSPACE_ID: typeof import('./workspaces.svelte').DEFAULT_WORKSPACE_ID;

beforeEach(async () => {
	localStorage.clear();
	vi.resetModules();
	({ workspaceStore, DEFAULT_WORKSPACE_ID } = await import('./workspaces.svelte'));
});

describe('WorkspaceStore', () => {
	it('seeds a single "Default" workspace when nothing was persisted', () => {
		expect(workspaceStore.workspaces).toEqual([{ id: DEFAULT_WORKSPACE_ID, name: 'Default' }]);
	});

	it('activates the seeded default workspace', () => {
		expect(workspaceStore.activeId).toBe(DEFAULT_WORKSPACE_ID);
	});

	it('falls back to the first workspace when the persisted active id no longer exists', async () => {
		localStorage.setItem('graphnotes:v1:workspaces', JSON.stringify([{ id: 'w1', name: 'One' }]));
		localStorage.setItem('graphnotes:v1:activeWorkspaceId', JSON.stringify('gone'));
		vi.resetModules();
		const { workspaceStore: reloaded } = await import('./workspaces.svelte');
		expect(reloaded.activeId).toBe('w1');
	});

	it('resolves the persisted active id when it still exists', async () => {
		localStorage.setItem(
			'graphnotes:v1:workspaces',
			JSON.stringify([
				{ id: 'w1', name: 'One' },
				{ id: 'w2', name: 'Two' }
			])
		);
		localStorage.setItem('graphnotes:v1:activeWorkspaceId', JSON.stringify('w2'));
		vi.resetModules();
		const { workspaceStore: reloaded } = await import('./workspaces.svelte');
		expect(reloaded.activeId).toBe('w2');
	});

	it('creates a new workspace with an incrementing default name and activates it', () => {
		const workspace = workspaceStore.create();
		expect(workspace.name).toBe('Workspace 2');
		expect(workspaceStore.workspaces).toHaveLength(2);
		expect(workspaceStore.activeId).toBe(workspace.id);
	});

	it('persists a created workspace across a fresh store instance', async () => {
		workspaceStore.create();
		vi.resetModules();
		const { workspaceStore: reloaded } = await import('./workspaces.svelte');
		expect(reloaded.workspaces).toHaveLength(2);
	});

	it('renames a workspace', () => {
		const workspace = workspaceStore.create();
		workspaceStore.rename(workspace.id, 'Renamed');
		expect(workspaceStore.workspaces.find((w) => w.id === workspace.id)?.name).toBe('Renamed');
	});

	it('is a no-op to rename an unknown workspace', () => {
		workspaceStore.rename('missing', 'Renamed');
		expect(workspaceStore.workspaces).toEqual([{ id: DEFAULT_WORKSPACE_ID, name: 'Default' }]);
	});

	it('is a no-op to rename a workspace to a blank or whitespace-only name', () => {
		workspaceStore.rename(DEFAULT_WORKSPACE_ID, '   ');
		expect(workspaceStore.workspaces[0].name).toBe('Default');
	});

	it('switches the active workspace', () => {
		const workspace = workspaceStore.create();
		workspaceStore.setActive(DEFAULT_WORKSPACE_ID);
		expect(workspaceStore.activeId).toBe(DEFAULT_WORKSPACE_ID);
		workspaceStore.setActive(workspace.id);
		expect(workspaceStore.activeId).toBe(workspace.id);
	});

	it('is a no-op to switch to an unknown workspace', () => {
		workspaceStore.setActive('missing');
		expect(workspaceStore.activeId).toBe(DEFAULT_WORKSPACE_ID);
	});

	it('refuses to remove the only remaining workspace', () => {
		workspaceStore.remove(DEFAULT_WORKSPACE_ID);
		expect(workspaceStore.workspaces).toHaveLength(1);
	});

	it('is a no-op to remove an unknown workspace', () => {
		workspaceStore.create();
		workspaceStore.remove('missing');
		expect(workspaceStore.workspaces).toHaveLength(2);
	});

	it('removes a workspace and cascades to its notes and links', async () => {
		const { noteStore } = await import('./notes.svelte');
		const { linkStore } = await import('./links.svelte');
		const second = workspaceStore.create();
		const a = noteStore.create('tpl-1', second.id, 0, 0);
		const b = noteStore.create('tpl-1', second.id, 0, 0);
		linkStore.connect(a.id, b.id);
		const survivor = noteStore.create('tpl-1', DEFAULT_WORKSPACE_ID, 0, 0);

		workspaceStore.remove(second.id);

		expect(workspaceStore.workspaces).toEqual([{ id: DEFAULT_WORKSPACE_ID, name: 'Default' }]);
		expect(noteStore.notes).toEqual([expect.objectContaining({ id: survivor.id })]);
		expect(linkStore.links).toEqual([]);
	});

	it('reassigns the active workspace to the previous tab when the active one is removed', () => {
		const second = workspaceStore.create();
		const third = workspaceStore.create();
		workspaceStore.setActive(third.id);
		workspaceStore.remove(third.id);
		expect(workspaceStore.activeId).toBe(second.id);
	});

	it('leaves the active workspace untouched when a non-active workspace is removed', () => {
		const second = workspaceStore.create();
		workspaceStore.setActive(DEFAULT_WORKSPACE_ID);
		workspaceStore.remove(second.id);
		expect(workspaceStore.activeId).toBe(DEFAULT_WORKSPACE_ID);
	});

	it('reorders a workspace to a new index', () => {
		const second = workspaceStore.create();
		const third = workspaceStore.create();
		workspaceStore.reorder(DEFAULT_WORKSPACE_ID, 2);
		expect(workspaceStore.workspaces.map((w) => w.id)).toEqual([
			second.id,
			third.id,
			DEFAULT_WORKSPACE_ID
		]);
	});

	it('is a no-op to reorder an unknown workspace', () => {
		workspaceStore.reorder('missing', 0);
		expect(workspaceStore.workspaces).toEqual([{ id: DEFAULT_WORKSPACE_ID, name: 'Default' }]);
	});

	it('persists a new tab order across a fresh store instance', async () => {
		const second = workspaceStore.create();
		workspaceStore.reorder(DEFAULT_WORKSPACE_ID, 1);
		vi.resetModules();
		const { workspaceStore: reloaded } = await import('./workspaces.svelte');
		expect(reloaded.workspaces.map((w) => w.id)).toEqual([second.id, DEFAULT_WORKSPACE_ID]);
	});

	it('backfills notes missing a workspaceId to the default workspace on construction', async () => {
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
		const { workspaceStore: reloadedWorkspaces, DEFAULT_WORKSPACE_ID: id } =
			await import('./workspaces.svelte');
		const { noteStore } = await import('./notes.svelte');
		expect(reloadedWorkspaces.workspaces).toHaveLength(1);
		expect(noteStore.notes).toEqual([expect.objectContaining({ workspaceId: id })]);
	});
});
