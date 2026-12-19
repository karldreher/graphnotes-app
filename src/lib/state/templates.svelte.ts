import { createLocalStorageAdapter } from '../storage';
import type { Template } from '../types';
import { noteStore } from './notes.svelte';

const storage = createLocalStorageAdapter();

/** Default struct source given to every newly created template. */
const DEFAULT_DEFINITION = '{\n  title: string\n}';

/** Stable id of the built-in, pinned "default" template — see {@link TemplateStore.ensureDefaultTemplate}. */
export const DEFAULT_TEMPLATE_ID = 'default';

/** Struct source of the built-in "default" template: a plain title + description. */
const DEFAULT_TEMPLATE_DEFINITION = '{\n  title: string\n  description: string\n}';

/**
 * Reactive singleton owning the collection of user-defined templates.
 * Every mutating method persists the full collection via {@link storage}
 * immediately after applying the change. The built-in {@link DEFAULT_TEMPLATE_ID}
 * template is pinned: it always exists and can never be renamed, redefined, or deleted.
 */
class TemplateStore {
	/** All templates, reactive via Svelte 5 runes. */
	templates = $state<Template[]>(storage.loadTemplates());

	/** Templates indexed by id, rebuilt only when the collection's membership changes. */
	private byId = $derived(new Map(this.templates.map((t) => [t.id, t])));

	/** Seeds the built-in default template on construction if it's missing. */
	constructor() {
		this.ensureDefaultTemplate();
	}

	/**
	 * Guarantees the pinned {@link DEFAULT_TEMPLATE_ID} template exists, seeding
	 * it (title + description, both string) if absent. Runs on every store
	 * construction, so it also backfills the template for users who already
	 * had other templates saved before this template was introduced.
	 * @returns Nothing.
	 */
	private ensureDefaultTemplate(): void {
		if (this.templates.some((t) => t.id === DEFAULT_TEMPLATE_ID)) return;
		const now = new Date().toISOString();
		this.templates.unshift({
			id: DEFAULT_TEMPLATE_ID,
			name: 'default',
			definition: DEFAULT_TEMPLATE_DEFINITION,
			createdAt: now,
			updatedAt: now
		});
		this.persist();
	}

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
	 * Renames an existing template by id. No-op if the id doesn't exist, or
	 * for the pinned {@link DEFAULT_TEMPLATE_ID} template, which can never be modified.
	 * @param id - The {@link Template.id} to rename.
	 * @param name - The new display name.
	 * @returns Nothing.
	 */
	rename(id: string, name: string): void {
		this.update(id, { name });
	}

	/**
	 * Replaces a template's raw struct `definition` source. No-op if the id
	 * doesn't exist, or for the pinned {@link DEFAULT_TEMPLATE_ID} template,
	 * which can never be modified.
	 * @param id - The {@link Template.id} to update.
	 * @param definition - The new raw struct source.
	 * @returns Nothing.
	 */
	updateDefinition(id: string, definition: string): void {
		this.update(id, { definition });
	}

	/**
	 * Applies an edit to a template and stamps `updatedAt`. Shared guard for
	 * {@link rename} and {@link updateDefinition}: no-op for an unknown id or the
	 * pinned {@link DEFAULT_TEMPLATE_ID} template.
	 * @param id - The {@link Template.id} to edit.
	 * @param patch - The editable fields to overwrite.
	 * @returns Nothing.
	 */
	private update(id: string, patch: Partial<Pick<Template, 'name' | 'definition'>>): void {
		const template = this.byId.get(id);
		if (!template || id === DEFAULT_TEMPLATE_ID) return;
		Object.assign(template, patch, { updatedAt: new Date().toISOString() });
		this.persist();
	}

	/**
	 * Looks up a template by id.
	 * @param id - The {@link Template.id} to look up.
	 * @returns The matching template, or `undefined` if none exists.
	 */
	get(id: string): Template | undefined {
		return this.byId.get(id);
	}

	/**
	 * Deletes a template by id. No-op if the id doesn't exist, if it's the
	 * pinned {@link DEFAULT_TEMPLATE_ID} template, or if any note still
	 * references it — a template in use can't be removed out from under its notes.
	 * @param id - The {@link Template.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		if (id === DEFAULT_TEMPLATE_ID) return;
		if (noteStore.usedTemplateIds.has(id)) return;
		this.templates = this.templates.filter((t) => t.id !== id);
		this.persist();
	}

	private persist(): void {
		storage.saveTemplates(this.templates);
	}
}

/** Singleton template store for the whole app. */
export const templateStore = new TemplateStore();
