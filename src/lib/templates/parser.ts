import type { FieldType, TemplateField } from '../types';

/** The only field types the MVP supports, in the order shown to users. */
export const FIELD_TYPES: readonly FieldType[] = [
	'string',
	'number',
	'markdown',
	'boolean',
	'date',
	'links'
];

/** Human-readable descriptions shown in the template editor's hover tooltips. */
export const FIELD_TYPE_DESCRIPTIONS: Record<FieldType, string> = {
	string: 'A single line of plain text. Renders as a text input.',
	number: 'A numeric value. Renders as a number input.',
	markdown:
		'Multi-line formatted text, supports @mentions of other notes. Renders as a markdown editor.',
	boolean: 'A true/false value. Renders as a checkbox/toggle.',
	date: 'A calendar date. Stored as a timestamp, rendered as a date picker and formatted date.',
	links:
		"Always present on every template, auto-added at the end if not declared. Computed automatically from this note's connections (dragged links and @mentions) and shown as clickable @badges when there's more than one. Nothing to type — not stored."
};

/** A single validation problem found in a template `definition` string. */
export interface TemplateValidationError {
	/** 1-indexed line number the problem was found on. */
	line: number;
	/** 1-indexed column number the problem starts at. */
	column: number;
	/** Human-readable description of the problem. */
	message: string;
}

/** Result of validating and parsing a template `definition` string. */
export interface TemplateValidationResult {
	/** Whether `definition` parsed with zero errors. */
	isValid: boolean;
	/** All problems found, empty when `isValid` is true. */
	errors: TemplateValidationError[];
	/**
	 * Parsed fields, always includes an auto-prepended `title: string` and an
	 * auto-appended `links: links` if the author didn't declare one.
	 */
	fields: TemplateField[];
}

const FIELD_LINE_PATTERN = /^(\w+)\s*:\s*(\w+)(\s*)$/;

/** Max memoized definitions before the cache is cleared, so editing a definition keystroke-by-keystroke can't grow it without bound. */
const PARSE_CACHE_LIMIT = 256;

/** Memoized {@link parseTemplateDefinition} results, keyed by the raw definition source. */
const parseCache = new Map<string, TemplateValidationResult>();

/**
 * Validates and parses a Go-like struct `definition` string into
 * {@link TemplateField}s. The definition must be wrapped in `{ }` with one
 * `name: type` pair per line, no trailing `;`/`,`, no duplicate names, and
 * only {@link FIELD_TYPES} as types. A `title: string` field is always
 * present in the result, auto-prepended if the author didn't declare one; a
 * `links: links` field is likewise always present, auto-appended at the end
 * if missing, so every note gets a links summary regardless of template.
 * Results are memoized by `definition`, so every note of a template shares one
 * parse; callers must treat the returned object as read-only.
 * @param definition - Raw struct source from a {@link Template.definition}.
 * @returns The validation outcome: validity, errors, and parsed fields.
 */
export function parseTemplateDefinition(definition: string): TemplateValidationResult {
	let result = parseCache.get(definition);
	if (!result) {
		if (parseCache.size >= PARSE_CACHE_LIMIT) parseCache.clear();
		result = parseUncached(definition);
		parseCache.set(definition, result);
	}
	return result;
}

/**
 * Does the actual work of {@link parseTemplateDefinition}, without memoization.
 * @param definition - Raw struct source from a {@link Template.definition}.
 * @returns The validation outcome: validity, errors, and parsed fields.
 */
function parseUncached(definition: string): TemplateValidationResult {
	const errors: TemplateValidationError[] = [];
	const fields: TemplateField[] = [];

	const normalized = definition.trim();
	if (!normalized) {
		return {
			isValid: false,
			errors: [{ line: 1, column: 1, message: 'Definition cannot be empty.' }],
			fields: []
		};
	}

	if (!normalized.startsWith('{') || !normalized.endsWith('}')) {
		return {
			isValid: false,
			errors: [{ line: 1, column: 1, message: 'Definition must be wrapped in curly braces { }.' }],
			fields: []
		};
	}

	const content = normalized.slice(1, -1).trim();
	if (!content) {
		return {
			isValid: true,
			errors: [],
			fields: [
				{ name: 'title', type: 'string' },
				{ name: 'links', type: 'links' }
			]
		};
	}

	const lines = content.split('\n').map((line) => line.trim());
	const seenNames = new Set<string>();
	let hasTitleField = false;
	let hasLinksField = false;

	lines.forEach((line, index) => {
		if (!line) return;
		const lineNumber = index + 2; // +2: line 1 is the opening brace

		const match = line.match(FIELD_LINE_PATTERN);
		if (!match) {
			errors.push({
				line: lineNumber,
				column: 1,
				message:
					'Invalid field definition. Expected format: "fieldName: type" (no semicolons or commas).'
			});
			return;
		}

		const [, fieldName, fieldType] = match;

		if (seenNames.has(fieldName)) {
			errors.push({
				line: lineNumber,
				column: 1,
				message: `Duplicate field name: "${fieldName}".`
			});
			return;
		}

		if (fieldName === 'title') {
			hasTitleField = true;
			if (fieldType !== 'string') {
				errors.push({
					line: lineNumber,
					column: fieldName.length + 2,
					message: "The 'title' field must be of type 'string'."
				});
				return;
			}
		}

		if (fieldName === 'links') {
			hasLinksField = true;
			if (fieldType !== 'links') {
				errors.push({
					line: lineNumber,
					column: fieldName.length + 2,
					message: "The 'links' field must be of type 'links'."
				});
				return;
			}
		}

		if (!FIELD_TYPES.includes(fieldType as FieldType)) {
			errors.push({
				line: lineNumber,
				column: fieldName.length + 2,
				message: `Invalid type: "${fieldType}". Valid types are: ${FIELD_TYPES.join(', ')}.`
			});
			return;
		}

		seenNames.add(fieldName);
		fields.push({ name: fieldName, type: fieldType as FieldType });
	});

	if (!hasTitleField) {
		fields.unshift({ name: 'title', type: 'string' });
	}
	if (!hasLinksField) {
		fields.push({ name: 'links', type: 'links' });
	}

	return { isValid: errors.length === 0, errors, fields };
}
