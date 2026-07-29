import { beforeEach, describe, expect, it, vi } from 'vitest';

let templateStore: typeof import('./templates.svelte').templateStore;

beforeEach(async () => {
	localStorage.clear();
	vi.resetModules();
	({ templateStore } = await import('./templates.svelte'));
});

describe('TemplateStore', () => {
	it('starts empty when nothing was persisted', () => {
		expect(templateStore.templates).toEqual([]);
	});

	it('creates a template with a default definition', () => {
		const template = templateStore.create('Person');
		expect(template.name).toBe('Person');
		expect(template.definition).toContain('title: string');
		expect(templateStore.templates).toHaveLength(1);
	});

	it('persists a created template across a fresh store instance', async () => {
		templateStore.create('Person');
		vi.resetModules();
		const { templateStore: reloaded } = await import('./templates.svelte');
		expect(reloaded.templates).toHaveLength(1);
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
		expect(templateStore.templates).toEqual([]);
	});
});
