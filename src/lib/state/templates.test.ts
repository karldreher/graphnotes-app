import { beforeEach, describe, expect, it, vi } from 'vitest';

let templateStore: typeof import('./templates.svelte').templateStore;
let DEFAULT_TEMPLATE_ID: typeof import('./templates.svelte').DEFAULT_TEMPLATE_ID;

beforeEach(async () => {
	localStorage.clear();
	vi.resetModules();
	({ templateStore, DEFAULT_TEMPLATE_ID } = await import('./templates.svelte'));
});

describe('TemplateStore', () => {
	it('seeds the pinned default template when nothing was persisted', () => {
		expect(templateStore.templates).toHaveLength(1);
		const [defaultTemplate] = templateStore.templates;
		expect(defaultTemplate.id).toBe(DEFAULT_TEMPLATE_ID);
		expect(defaultTemplate.name).toBe('default');
		expect(defaultTemplate.definition).toContain('title: string');
		expect(defaultTemplate.definition).toContain('description: string');
	});

	it('creates a template with a default definition', () => {
		const template = templateStore.create('Person');
		expect(template.name).toBe('Person');
		expect(template.definition).toContain('title: string');
		expect(templateStore.templates).toHaveLength(2);
	});

	it('persists a created template across a fresh store instance', async () => {
		templateStore.create('Person');
		vi.resetModules();
		const { templateStore: reloaded } = await import('./templates.svelte');
		expect(reloaded.templates).toHaveLength(2);
	});

	it('renames a template', () => {
		const template = templateStore.create('Person');
		templateStore.rename(template.id, 'Contact');
		expect(templateStore.get(template.id)?.name).toBe('Contact');
	});

	it('updates a template definition', () => {
		const template = templateStore.create('Person');
		templateStore.updateDefinition(template.id, '{\n  title: string\n  age: number\n}');
		expect(templateStore.get(template.id)?.definition).toContain('age: number');
	});

	it('is a no-op when renaming or updating an unknown id', () => {
		expect(() => templateStore.rename('missing', 'X')).not.toThrow();
		expect(() => templateStore.updateDefinition('missing', '{}')).not.toThrow();
	});

	it('removes a template by id', () => {
		const template = templateStore.create('Person');
		templateStore.remove(template.id);
		expect(templateStore.templates.some((t) => t.id === template.id)).toBe(false);
	});

	it('does not remove the pinned default template', () => {
		templateStore.remove(DEFAULT_TEMPLATE_ID);
		expect(templateStore.templates.some((t) => t.id === DEFAULT_TEMPLATE_ID)).toBe(true);
	});

	it('does not rename the pinned default template', () => {
		templateStore.rename(DEFAULT_TEMPLATE_ID, 'Renamed');
		expect(templateStore.get(DEFAULT_TEMPLATE_ID)?.name).toBe('default');
	});

	it('does not redefine the pinned default template', () => {
		const original = templateStore.get(DEFAULT_TEMPLATE_ID)?.definition;
		templateStore.updateDefinition(DEFAULT_TEMPLATE_ID, '{\n  title: string\n}');
		expect(templateStore.get(DEFAULT_TEMPLATE_ID)?.definition).toBe(original);
	});

	it('does not remove a template referenced by a note', async () => {
		const { noteStore } = await import('./notes.svelte');
		const template = templateStore.create('Person');
		noteStore.create(template.id, 'ws-1', 0, 0);
		templateStore.remove(template.id);
		expect(templateStore.templates.some((t) => t.id === template.id)).toBe(true);
	});
});
