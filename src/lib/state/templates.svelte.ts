import { createLocalStorageAdapter } from '../storage';
import type { Template } from '../types';
import { noteStore } from './notes.svelte';
import { newId, now } from './entity';
import { EntityStore } from './entityStore.svelte';

const storage = createLocalStorageAdapter();

/** Default struct source given to every newly created template. */
const DEFAULT_DEFINITION = '{\n  title: string\n}';

/** Stable id of the built-in, pinned "default" template — see {@link TemplateStore.ensureDefaultTemplate}. */
export const DEFAULT_TEMPLATE_ID = 'default';

/** Struct source of the built-in "default" template: a plain title + description. */
const DEFAULT_TEMPLATE_DEFINITION = '{\n  title: string\n  description: string\n}';

/**
 * Reactive singleton owning the collection of user-defined templates.
 * Every mutating method persists the full collection immediately after
 * applying the change. The built-in {@link DEFAULT_TEMPLATE_ID} template is
 * pinned: it always exists and can never be renamed, redefined, or deleted.
 */
class TemplateStore extends EntityStore<Template> {
	/**
	 * All templates, reactive via Svelte 5 runes.
	 * @returns The current collection of templates.
	 */
	get templates(): Template[] {
		return this.items;
	}

	/** Seeds the built-in default template on construction if it's missing. */
	constructor() {
		super(storage.loadTemplates(), storage.saveTemplates);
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
		const timestamp = now();
		this.templates.unshift({
			id: DEFAULT_TEMPLATE_ID,
			name: 'default',
			definition: DEFAULT_TEMPLATE_DEFINITION,
			createdAt: timestamp,
			updatedAt: timestamp
		});
		this.persist();
	}

	/**
	 * Creates a new template with a default single-field definition and returns it.
	 * @param name - The new template's display name.
	 * @returns The newly created template.
	 */
	create(name: string): Template {
		const timestamp = now();
		const template: Template = {
			id: newId(),
			name,
			definition: DEFAULT_DEFINITION,
			createdAt: timestamp,
			updatedAt: timestamp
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
		if (id === DEFAULT_TEMPLATE_ID) return;
		this.updateById(id, (template) => {
			template.name = name;
			template.updatedAt = now();
		});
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
		if (id === DEFAULT_TEMPLATE_ID) return;
		this.updateById(id, (template) => {
			template.definition = definition;
			template.updatedAt = now();
		});
	}

	/**
	 * Looks up a template by id.
	 * @param id - The {@link Template.id} to look up.
	 * @returns The matching template, or `undefined` if none exists.
	 */
	get(id: string): Template | undefined {
		return this.find(id);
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
		if (noteStore.notes.some((n) => n.templateId === id)) return;
		this.removeById(id);
	}
}

/** Singleton template store for the whole app. */
export const templateStore = new TemplateStore();
