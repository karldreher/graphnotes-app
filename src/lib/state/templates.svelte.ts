import { createLocalStorageAdapter } from '../storage';
import type { Template } from '../types';

const storage = createLocalStorageAdapter();

/** Default struct source given to every newly created template. */
const DEFAULT_DEFINITION = '{\n  title: string\n}';

/**
 * Reactive singleton owning the collection of user-defined templates.
 * Every mutating method persists the full collection via {@link storage}
 * immediately after applying the change.
 */
class TemplateStore {
	/** All templates, reactive via Svelte 5 runes. */
	templates = $state<Template[]>(storage.loadTemplates());

	/**
	 * Creates a new template with a default single-field definition and returns it.
	 * @param name - The new template's display name.
	 * @returns The newly created template.
	 */
	create(name: string): Template {
		const now = new Date().toISOString();
		const template: Template = {
			id: crypto.randomUUID(),
			name,
			definition: DEFAULT_DEFINITION,
			createdAt: now,
			updatedAt: now
		};
		this.templates.push(template);
		this.persist();
		return template;
	}

	/**
	 * Renames an existing template by id. No-op if the id doesn't exist.
	 * @param id - The {@link Template.id} to rename.
	 * @param name - The new display name.
	 * @returns Nothing.
	 */
	rename(id: string, name: string): void {
		const template = this.templates.find((t) => t.id === id);
		if (!template) return;
		template.name = name;
		template.updatedAt = new Date().toISOString();
		this.persist();
	}

	/**
	 * Replaces a template's raw struct `definition` source. No-op if the id doesn't exist.
	 * @param id - The {@link Template.id} to update.
	 * @param definition - The new raw struct source.
	 * @returns Nothing.
	 */
	updateDefinition(id: string, definition: string): void {
		const template = this.templates.find((t) => t.id === id);
		if (!template) return;
		template.definition = definition;
		template.updatedAt = new Date().toISOString();
		this.persist();
	}

	/**
	 * Looks up a template by id.
	 * @param id - The {@link Template.id} to look up.
	 * @returns The matching template, or `undefined` if none exists.
	 */
	get(id: string): Template | undefined {
		return this.templates.find((t) => t.id === id);
	}

	/**
	 * Deletes a template by id. Existing notes referencing it are left untouched.
	 * @param id - The {@link Template.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.templates = this.templates.filter((t) => t.id !== id);
		this.persist();
	}

	private persist(): void {
		storage.saveTemplates(this.templates);
	}
}

/** Singleton template store for the whole app. */
export const templateStore = new TemplateStore();
