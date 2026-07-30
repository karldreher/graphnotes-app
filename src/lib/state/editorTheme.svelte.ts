import { createLocalStorageAdapter } from '../storage';
import type { EditorTheme } from '../types';

const storage = createLocalStorageAdapter();

/**
 * Reactive singleton owning the user's chosen {@link EditorTheme} for the
 * template struct editor. Persisted via {@link storage} on every change, so
 * the choice survives reloads independently of the app's own color scheme.
 */
class EditorThemeStore {
	/** The currently selected editor skin, reactive via Svelte 5 runes. */
	theme = $state<EditorTheme>(storage.loadEditorTheme());

	/**
	 * Switches the editor's skin and persists the choice.
	 * @param theme - The skin to switch to.
	 * @returns Nothing.
	 */
	setTheme(theme: EditorTheme): void {
		this.theme = theme;
		storage.saveEditorTheme(theme);
	}
}

/** Singleton editor-theme store for the whole app. */
export const editorThemeStore = new EditorThemeStore();
