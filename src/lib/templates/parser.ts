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
 * Fields every template has, mapped to the only type each may be declared as.
 * Auto-added when the author omits them (see {@link parseTemplateDefinition}).
 */
const RESERVED_FIELD_TYPES = new Map<string, FieldType>([
	['title', 'string'],
	['links', 'links']
]);

/**
 * Builds the result for a definition rejected as a whole, before any field is parsed.
 * @param message - Human-readable description of the problem.
 * @returns An invalid result with one error at line 1, column 1, and no fields.
 */
function rejectWhole(message: string): TemplateValidationResult {
	return { isValid: false, errors: [{ line: 1, column: 1, message }], fields: [] };
}

/**
 * Checks one well-formed `name: type` line against the field rules.
 * @param name - The declared field name.
 * @param type - The declared type token.
 * @param seen - Names of the valid fields parsed so far.
 * @returns A description of the problem, or `null` when the field is valid.
 */
function fieldError(name: string, type: string, seen: Set<string>): string | null {
	if (seen.has(name)) return `Duplicate field name: "${name}".`;
	const reservedType = RESERVED_FIELD_TYPES.get(name);
	if (reservedType && type !== reservedType) {
		return `The '${name}' field must be of type '${reservedType}'.`;
	}
	if (!FIELD_TYPES.includes(type as FieldType)) {
		return `Invalid type: "${type}". Valid types are: ${FIELD_TYPES.join(', ')}.`;
	}
	return null;
}

/**
 * Does the actual work of {@link parseTemplateDefinition}, without memoization.
 * @param definition - Raw struct source from a {@link Template.definition}.
 * @returns The validation outcome: validity, errors, and parsed fields.
 */
function parseUncached(definition: string): TemplateValidationResult {
	const normalized = definition.trim();
	if (!normalized) return rejectWhole('Definition cannot be empty.');
	if (!normalized.startsWith('{') || !normalized.endsWith('}')) {
		return rejectWhole('Definition must be wrapped in curly braces { }.');
	}

	const errors: TemplateValidationError[] = [];
	const fields: TemplateField[] = [];
	/** Names of valid fields, for duplicate detection. */
	const seen = new Set<string>();
	/** Every name on a well-formed line, valid or not; decides which reserved fields to auto-add. */
	const declared = new Set<string>();

	// Split the body untrimmed so index 0 is the rest of the `{` line: line number = index + 1.
	normalized
		.slice(1, -1)
		.split('\n')
		.forEach((rawLine, index) => {
			const line = rawLine.trim();
			if (!line) return;

			const match = line.match(FIELD_LINE_PATTERN);
			if (!match) {
				errors.push({
					line: index + 1,
					column: 1,
					message:
						'Invalid field definition. Expected format: "fieldName: type" (no semicolons or commas).'
				});
				return;
			}

			const [, name, type] = match;
			declared.add(name);
			const message = fieldError(name, type, seen);
			if (message) {
				const column = seen.has(name) ? 1 : name.length + 2;
				errors.push({ line: index + 1, column, message });
				return;
			}
			seen.add(name);
			// Safe: fieldError rejected every type outside FIELD_TYPES.
			fields.push({ name, type: type as FieldType });
		});

	if (!declared.has('title')) fields.unshift({ name: 'title', type: 'string' });
	if (!declared.has('links')) fields.push({ name: 'links', type: 'links' });

	return { isValid: errors.length === 0, errors, fields };
}
