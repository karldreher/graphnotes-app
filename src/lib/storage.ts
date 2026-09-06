import type { EditorTheme, Note, NoteLink, Template, Workspace } from './types';

/**
 * Persistence contract for the app's three collections. Callers must never
 * touch `localStorage` (or any future backend) directly outside of an
 * implementation of this interface, so the storage backend can be swapped
 * later without changing any store or component code.
 */
export interface GraphNotesStorage {
	/** Load all saved templates, or an empty array if none exist yet. */
	loadTemplates(): Template[];
	/** Persist the full set of templates, replacing whatever was saved before. */
	saveTemplates(templates: Template[]): void;
	/** Load all saved notes, or an empty array if none exist yet. */
	loadNotes(): Note[];
	/** Persist the full set of notes, replacing whatever was saved before. */
	saveNotes(notes: Note[]): void;
	/** Load all saved manual note links, or an empty array if none exist yet. */
	loadLinks(): NoteLink[];
	/** Persist the full set of manual note links, replacing whatever was saved before. */
	saveLinks(links: NoteLink[]): void;
	/** Load the user's chosen template-editor skin, or `'dark'` (the default) if none was saved. */
	loadEditorTheme(): EditorTheme;
	/** Persist the user's chosen template-editor skin. */
	saveEditorTheme(theme: EditorTheme): void;
	/** Load all saved workspaces, or an empty array if none exist yet. */
	loadWorkspaces(): Workspace[];
	/** Persist the full set of workspaces, replacing whatever was saved before. */
	saveWorkspaces(workspaces: Workspace[]): void;
	/** Load the id of the workspace that was active when the app was last used, or `null` if none was saved. */
	loadActiveWorkspaceId(): string | null;
	/** Persist the id of the currently active workspace. */
	saveActiveWorkspaceId(id: string): void;
}

const STORAGE_PREFIX = 'graphnotes:v1';

const KEYS = {
	templates: `${STORAGE_PREFIX}:templates`,
	notes: `${STORAGE_PREFIX}:notes`,
	links: `${STORAGE_PREFIX}:links`,
	editorTheme: `${STORAGE_PREFIX}:editorTheme`,
	workspaces: `${STORAGE_PREFIX}:workspaces`,
	activeWorkspaceId: `${STORAGE_PREFIX}:activeWorkspaceId`
} as const;

/**
 * Reads and JSON-parses a key from `localStorage`, falling back to
 * `fallback` when the key is missing or the stored value is corrupt.
 * @param key - The `localStorage` key to read.
 * @param fallback - The value to return when the key is missing, corrupt, or `localStorage` is unavailable.
 * @returns The parsed value, or `fallback`.
 */
function readJson<T>(key: string, fallback: T): T {
	// `typeof localStorage === 'undefined'` is a real runtime feature-detection check, not an
	// assumption: the root layout sets `ssr = false` so this module should only ever run in the
	// browser, but that's a routing-level guarantee, not something the type system or this module
	// can see. This guard is defense-in-depth against `createLocalStorageAdapter()` ever being
	// called before that guarantee holds (e.g. a future change to `ssr`, or a test environment
	// without `localStorage`), so a real absence is handled explicitly instead of throwing.
	if (typeof localStorage === 'undefined') return fallback;
	const raw = localStorage.getItem(key);
	if (!raw) return fallback;
	try {
		return JSON.parse(raw) as T;
	} catch (error) {
		console.error(`graphnotes: failed to parse localStorage key "${key}"`, error);
		return fallback;
	}
}

/**
 * JSON-stringifies and writes a value to `localStorage` under `key`.
 * @param key - The `localStorage` key to write.
 * @param value - The value to serialize and store.
 * @returns Nothing; failures are logged and swallowed.
 */
function writeJson<T>(key: string, value: T): void {
	// See the matching guard in readJson above: a real, defensive feature-detection check for the
	// same reason, not a guess.
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch (error) {
		console.error(`graphnotes: failed to write localStorage key "${key}"`, error);
	}
}

/**
 * Creates a {@link GraphNotesStorage} backed by the browser's `localStorage`.
 * Must only be called client-side (the app disables SSR, so this is safe at
 * module init time in stores).
 * @returns A {@link GraphNotesStorage} implementation backed by `localStorage`.
 */
export function createLocalStorageAdapter(): GraphNotesStorage {
	return {
		loadTemplates: () => readJson<Template[]>(KEYS.templates, []),
		saveTemplates: (templates) => writeJson(KEYS.templates, templates),
		loadNotes: () => readJson<Note[]>(KEYS.notes, []),
		saveNotes: (notes) => writeJson(KEYS.notes, notes),
		loadLinks: () => readJson<NoteLink[]>(KEYS.links, []),
		saveLinks: (links) => writeJson(KEYS.links, links),
		loadEditorTheme: () => readJson<EditorTheme>(KEYS.editorTheme, 'dark'),
		saveEditorTheme: (theme) => writeJson(KEYS.editorTheme, theme),
		loadWorkspaces: () => readJson<Workspace[]>(KEYS.workspaces, []),
		saveWorkspaces: (workspaces) => writeJson(KEYS.workspaces, workspaces),
		loadActiveWorkspaceId: () => readJson<string | null>(KEYS.activeWorkspaceId, null),
		saveActiveWorkspaceId: (id) => writeJson(KEYS.activeWorkspaceId, id)
	};
}
