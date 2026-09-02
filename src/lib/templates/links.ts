import type { Note, NoteLink, Template } from '../types';
import { deriveMentionLinks } from './mentions';

/** Parameters for {@link getLinkedNotes}. */
export interface GetLinkedNotesOptions {
	/** The note whose linked notes to compute. */
	noteId: string;
	/** All current notes. */
	notes: Note[];
	/** All current templates, used to derive `@mention` links. */
	templates: Template[];
	/** All current manually drawn links. */
	manualLinks: NoteLink[];
}

/**
 * Computes every note linked to `noteId`, in either direction, via a
 * manually drawn connection or a derived `@mention` link — the data backing
 * a template's `links` field (see {@link FieldType}). A note linked both
 * manually and by mention is included once. A link pointing at a note that
 * no longer exists is silently skipped.
 * @param options - The note and link data to compute against.
 * @returns The distinct linked notes, in the order first found (manual
 * links before mention links).
 */
export function getLinkedNotes(options: GetLinkedNotesOptions): Note[] {
	const { noteId, notes, templates, manualLinks } = options;
	const notesById = new Map(notes.map((n) => [n.id, n]));
	const allLinks = [...manualLinks, ...deriveMentionLinks(notes, templates)];

	const linkedIds = new Set<string>();
	for (const link of allLinks) {
		if (link.sourceNoteId === noteId) linkedIds.add(link.targetNoteId);
		else if (link.targetNoteId === noteId) linkedIds.add(link.sourceNoteId);
	}

	const linked: Note[] = [];
	for (const id of linkedIds) {
		const linkedNote = notesById.get(id);
		if (linkedNote) linked.push(linkedNote);
	}
	return linked;
}
