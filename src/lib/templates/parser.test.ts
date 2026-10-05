import { describe, expect, it } from 'vitest';
import { FIELD_TYPES, parseTemplateDefinition } from './parser';

describe('parseTemplateDefinition', () => {
	it('parses a valid multi-field definition', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  age: number\n}');
		expect(result.isValid).toBe(true);
		expect(result.errors).toEqual([]);
		expect(result.fields).toEqual([
			{ name: 'title', type: 'string' },
			{ name: 'age', type: 'number' },
			{ name: 'links', type: 'links' }
		]);
	});

	it('accepts every supported field type', () => {
		const definition = `{\n${FIELD_TYPES.map((type) => `  ${type}Field: ${type}`).join('\n')}\n}`;
		const result = parseTemplateDefinition(definition);
		expect(result.isValid).toBe(true);
		// The `links` type is already covered by `linksField`, but the auto-appended
		// `links: links` field is always present too, since it's declared by name, not type.
		expect(result.fields.map((f) => f.type)).toEqual(['string', ...FIELD_TYPES, 'links']);
	});

	it('auto-prepends a title: string field when missing', () => {
		const result = parseTemplateDefinition('{\n  age: number\n}');
		expect(result.isValid).toBe(true);
		expect(result.fields[0]).toEqual({ name: 'title', type: 'string' });
	});

	it('does not duplicate an explicitly declared title field', () => {
		const result = parseTemplateDefinition('{\n  title: string\n}');
		expect(result.fields.filter((f) => f.name === 'title')).toHaveLength(1);
	});

	it('auto-appends a links: links field when missing', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  age: number\n}');
		expect(result.isValid).toBe(true);
		expect(result.fields.at(-1)).toEqual({ name: 'links', type: 'links' });
	});

	it('does not duplicate an explicitly declared links field', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  links: links\n}');
		expect(result.fields.filter((f) => f.name === 'links')).toHaveLength(1);
	});

	it('rejects links declared as a non-links type', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  links: string\n}');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/links.*links/i);
	});

	it('rejects an empty definition', () => {
		const result = parseTemplateDefinition('');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/cannot be empty/i);
	});

	it('rejects a definition not wrapped in braces', () => {
		const result = parseTemplateDefinition('title: string');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/curly braces/i);
	});

	it('rejects an unknown type', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  weird: uuid\n}');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/invalid type/i);
	});

	it('rejects a duplicate field name', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  title: string\n}');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/duplicate field name/i);
	});

	it('rejects title declared as a non-string type', () => {
		const result = parseTemplateDefinition('{\n  title: number\n}');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/title.*string/i);
	});

	it('rejects a malformed field line', () => {
		const result = parseTemplateDefinition('{\n  title string\n}');
		expect(result.isValid).toBe(false);
		expect(result.errors[0].message).toMatch(/invalid field definition/i);
	});

	it('reports the correct line number for an error', () => {
		const result = parseTemplateDefinition('{\n  title: string\n  bad: nope\n}');
		expect(result.errors[0].line).toBe(3);
	});

	it('treats an empty-braces definition as valid with just title and links', () => {
		const result = parseTemplateDefinition('{}');
		expect(result.isValid).toBe(true);
		expect(result.fields).toEqual([
			{ name: 'title', type: 'string' },
			{ name: 'links', type: 'links' }
		]);
	});

	it('memoizes parses of the same definition', () => {
		const definition = '{\n  body: markdown\n}';
		expect(parseTemplateDefinition(definition)).toBe(parseTemplateDefinition(definition));
	});
});
