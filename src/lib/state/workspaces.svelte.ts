import { createLocalStorageAdapter } from '../storage';
import type { Workspace } from '../types';
import { noteStore } from './notes.svelte';
import { linkStore } from './links.svelte';
import { newId } from './entity';

const storage = createLocalStorageAdapter();

/**
 * Stable id of the workspace seeded on first run — see
 * {@link WorkspaceStore.ensureDefaultWorkspace}. Unlike `DEFAULT_TEMPLATE_ID`,
 * this workspace is not pinned: it can be renamed or deleted like any other
 * once a second workspace exists. The id is fixed only so the legacy-notes
 * backfill and the stale-`activeId` fallback have a deterministic target.
 */
export const DEFAULT_WORKSPACE_ID = 'workspace-default';

/** Display name given to the workspace seeded on first run. */
const DEFAULT_WORKSPACE_NAME = 'Default';

/**
 * Reactive singleton owning the collection of workspaces (independent
 * canvases, each with its own notes and links) and which one is currently
 * active. Every mutating method persists immediately via {@link storage}.
 * Templates are NOT owned here — they stay global, see `TemplateStore`.
 */
class WorkspaceStore {
	/** All workspaces, reactive via Svelte 5 runes, in tab display order. */
	workspaces = $state<Workspace[]>(storage.loadWorkspaces());

	/**
	 * The id of the currently active (visible) workspace. Always a valid id
	 * into {@link workspaces} once construction completes; the empty-string
	 * field initializer below is overwritten in the constructor before it is
	 * ever read.
	 */
	activeId = $state<string>('');

	/**
	 * Seeds the "Default" workspace if none exist, resolves the initial active
	 * id, and backfills legacy notes that predate the `workspaceId` field.
	 */
	constructor() {
		this.ensureDefaultWorkspace();
		this.activeId = this.resolveInitialActiveId();
		noteStore.backfillMissingWorkspaceId(DEFAULT_WORKSPACE_ID);
	}

	/**
	 * Seeds a single {@link DEFAULT_WORKSPACE_ID} workspace if the persisted
	 * collection is empty. Only ever relevant on a fresh install or for data
	 * saved before workspaces existed — this store never lets the list become
	 * empty again afterward.
	 * @returns Nothing.
	 */
	private ensureDefaultWorkspace(): void {
		if (this.workspaces.length > 0) return;
		this.workspaces.push({ id: DEFAULT_WORKSPACE_ID, name: DEFAULT_WORKSPACE_NAME });
		this.persistWorkspaces();
	}

	/**
	 * Resolves which workspace should be active on load: the persisted active
	 * id if it still refers to an existing workspace, otherwise the first
	 * workspace (covering a stale id left over from a deleted workspace).
	 * @returns The {@link Workspace.id} to activate.
	 */
	private resolveInitialActiveId(): string {
		const saved = storage.loadActiveWorkspaceId();
		if (saved && this.workspaces.some((w) => w.id === saved)) return saved;
		return this.workspaces[0].id;
	}

	/**
	 * Creates a new, empty workspace named "Workspace N" (N = current count +
	 * 1) and immediately switches to it, mirroring a browser's "new tab"
	 * behavior.
	 * @returns The newly created workspace.
	 */
	create(): Workspace {
		const workspace: Workspace = {
			id: newId(),
			name: `Workspace ${this.workspaces.length + 1}`
		};
		this.workspaces.push(workspace);
		this.persistWorkspaces();
		this.setActive(workspace.id);
		return workspace;
	}

	/**
	 * Renames a workspace by id. No-op if the id doesn't exist, or if `name`
	 * is blank/whitespace-only.
	 * @param id - The {@link Workspace.id} to rename.
	 * @param name - The new display name.
	 * @returns Nothing.
	 */
	rename(id: string, name: string): void {
		const trimmed = name.trim();
		if (!trimmed) return;
		const workspace = this.workspaces.find((w) => w.id === id);
		if (!workspace) return;
		workspace.name = trimmed;
		this.persistWorkspaces();
	}

	/**
	 * Deletes a workspace by id, cascading to all of its notes and links. A
	 * no-op if `id` doesn't exist or it's the only workspace left — at least
	 * one workspace must always exist. If the removed workspace was active,
	 * activates the workspace immediately before it in the list (or the
	 * first, if it was already first). Callers are responsible for any
	 * confirm-before-delete prompt.
	 * @param id - The {@link Workspace.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		if (this.workspaces.length <= 1) return;
		const index = this.workspaces.findIndex((w) => w.id === id);
		if (index === -1) return;

		// Captured before removeForWorkspace mutates noteStore.notes out from under this.
		const removedNoteIds = noteStore.notes.filter((n) => n.workspaceId === id).map((n) => n.id);

		this.workspaces = this.workspaces.filter((w) => w.id !== id);
		noteStore.removeForWorkspace(id);
		linkStore.removeForNotes(removedNoteIds);
		this.persistWorkspaces();

		if (this.activeId === id) {
			this.setActive(this.workspaces[Math.max(index - 1, 0)].id);
		}
	}

	/**
	 * Moves a workspace to `toIndex` in the tab order. Looked up by id rather
	 * than a caller-supplied "from" index, so a drag gesture stays correct
	 * even if the array shifted since the drag started. No-op if `id` doesn't
	 * exist.
	 * @param id - The {@link Workspace.id} to move.
	 * @param toIndex - The destination index in {@link workspaces}.
	 * @returns Nothing.
	 */
	reorder(id: string, toIndex: number): void {
		const fromIndex = this.workspaces.findIndex((w) => w.id === id);
		if (fromIndex === -1 || fromIndex === toIndex) return;
		const updated = [...this.workspaces];
		const [moved] = updated.splice(fromIndex, 1);
		updated.splice(toIndex, 0, moved);
		this.workspaces = updated;
		this.persistWorkspaces();
	}

	/**
	 * Switches the active workspace by id. No-op if `id` doesn't exist.
	 * @param id - The {@link Workspace.id} to activate.
	 * @returns Nothing.
	 */
	setActive(id: string): void {
		if (!this.workspaces.some((w) => w.id === id)) return;
		this.activeId = id;
		storage.saveActiveWorkspaceId(id);
	}

	private persistWorkspaces(): void {
		storage.saveWorkspaces(this.workspaces);
	}
}

/** Singleton workspace store for the whole app. */
export const workspaceStore = new WorkspaceStore();
