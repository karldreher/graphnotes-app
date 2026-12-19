import type { Note, NoteLink, Template } from '../types';
import { parseTemplateDefinition } from './parser';

const MENTION_PATTERN = /@([a-z0-9]+(?:-[a-z0-9]+)*)/g;

/**
 * Extracts `@slug-like-this` mentions from markdown text, in appearance
 * order, with the `@` prefix stripped.
 * @param text - Raw markdown source to scan.
 * @returns The mentioned slugs, in order of appearance, `@` stripped.
 */
export function extractMentions(text: string): string[] {
	const matches = text.match(MENTION_PATTERN);
	return matches ? matches.map((match) => match.slice(1)) : [];
}

/**
 * Converts a note title into the slug form `@mentions` reference it by.
 * @param title - A note's `title` field value.
 * @returns The lowercase, hyphenated slug form of `title`.
 */
export function slugifyTitle(title: string): string {
	return title
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/**
 * Reads a note's `title`. Every template has a `title: string` field (see
 * `parseTemplateDefinition`), but `note.data` is untyped JSON from storage,
 * so a missing or legacy value reads as `''` rather than being trusted.
 * @param note - The note to read.
 * @returns The note's title, or `''` when it isn't a string.
 */
export function titleOf(note: Note): string {
	return typeof note.data.title === 'string' ? note.data.title : '';
}

/**
 * Scans every markdown field of every note for `@mentions` and resolves
 * them against other notes' `title` field, producing read-only,
 * unpersisted {@link NoteLink}-shaped edges (`id` prefixed `mention:`).
 * These are recomputed on every call and must never be written to storage;
 * see {@link Note} vs manually drawn links for the persisted counterpart.
 * @param notes - All current notes.
 * @param templates - All current templates, used to find each note's markdown fields.
 * @returns Read-only, deduplicated mention edges, one per source/target note pair.
 */
export function deriveMentionLinks(notes: Note[], templates: Template[]): NoteLink[] {
	const templatesById = new Map(templates.map((template) => [template.id, template]));

	const noteIdBySlug = new Map<string, string>();
	for (const note of notes) {
		const slug = slugifyTitle(titleOf(note));
		if (slug) noteIdBySlug.set(slug, note.id);
	}

	const seenPairs = new Set<string>();
	const links: NoteLink[] = [];

	for (const note of notes) {
		const template = templatesById.get(note.templateId);
		if (!template) continue;

		const markdownFieldNames = parseTemplateDefinition(template.definition)
			.fields.filter((field) => field.type === 'markdown')
			.map((field) => field.name);

		for (const fieldName of markdownFieldNames) {
			const value = note.data[fieldName];
			if (typeof value !== 'string') continue;

			for (const slug of extractMentions(value)) {
				const targetId = noteIdBySlug.get(slug);
				if (!targetId || targetId === note.id) continue;

				const pairKey = `${note.id}->${targetId}`;
				if (seenPairs.has(pairKey)) continue;
				seenPairs.add(pairKey);

				links.push({
					id: `mention:${pairKey}`,
					sourceNoteId: note.id,
					targetNoteId: targetId,
					createdAt: note.updatedAt
				});
			}
		}
	}

	return links;
}
