import type { Note, NoteLink } from '../types';
import { titleOf } from './mentions';

/** Orders linked notes by title; one shared collator instead of a fresh locale lookup per comparison. */
const titleCollator = new Intl.Collator();

/**
 * Computes, for every note, the notes linked to it in either direction — the
 * data backing a template's `links` field (see {@link FieldType}). Callers pass
 * manual and `@mention` links together; direction and origin don't matter here.
 * One pass over the links serves every note, O(L + N log N). A note linked
 * several times is included once, and a link pointing at a note not in `notes`
 * is skipped.
 * @param notes - The notes to resolve link endpoints against.
 * @param links - Every link to index, manual and derived alike.
 * @returns A map from note id to its distinct linked notes, sorted
 * alphabetically by title. Notes with no links have no entry.
 */
export function buildLinkedNotesIndex(notes: Note[], links: NoteLink[]): Map<string, Note[]> {
	const notesById = new Map(notes.map((n) => [n.id, n]));
	const neighbors = new Map<string, Set<Note>>();
	for (const link of links) {
		const source = notesById.get(link.sourceNoteId);
		const target = notesById.get(link.targetNoteId);
		if (!source || !target) continue;
		neighbors.set(source.id, (neighbors.get(source.id) ?? new Set()).add(target));
		neighbors.set(target.id, (neighbors.get(target.id) ?? new Set()).add(source));
	}

	const index = new Map<string, Note[]>();
	for (const [noteId, linked] of neighbors) {
		index.set(
			noteId,
			[...linked].toSorted((a, b) => titleCollator.compare(titleOf(a), titleOf(b)))
		);
	}
	return index;
}
