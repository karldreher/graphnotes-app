import type { Note, NoteLink, Template } from '../types';
import { deriveMentionLinks } from './mentions';

/** Parameters for {@link buildLinkedNotesIndex}. */
export interface LinkedNotesIndexOptions {
	/** All current notes. */
	notes: Note[];
	/** All current templates, used to derive `@mention` links when `mentionLinks` isn't supplied. */
	templates: Template[];
	/** All current manually drawn links. */
	manualLinks: NoteLink[];
	/** Pre-derived `@mention` links for `notes`; derived from `notes`/`templates` when omitted. */
	mentionLinks?: NoteLink[];
}

/** Parameters for {@link getLinkedNotes}. */
export interface GetLinkedNotesOptions extends LinkedNotesIndexOptions {
	/** The note whose linked notes to compute. */
	noteId: string;
}

/** Orders linked notes by title; one shared collator instead of a fresh locale lookup per comparison. */
const titleCollator = new Intl.Collator();

/**
 * Reads a note's `title` for sorting. `title` is guaranteed a string on every
 * well-formed note (parseTemplateDefinition always includes a `title: string`
 * field), but the fallback matches the narrowing pattern used elsewhere (see
 * `mentions.ts`) for notes with missing/legacy data.
 * @param note - The note to read.
 * @returns The note's title, or `''` when it isn't a string.
 */
function titleOf(note: Note): string {
	return typeof note.data.title === 'string' ? note.data.title : '';
}

/**
 * Computes, for every note, the notes linked to it in either direction via a
 * manually drawn connection or a derived `@mention` link — the data backing a
 * template's `links` field (see {@link FieldType}). One pass over the links
 * serves every note, so callers rendering many notes avoid re-deriving per note.
 * A note linked both manually and by mention is included once. A link pointing
 * at a note that no longer exists is silently skipped.
 * @param options - The note and link data to index.
 * @returns A map from note id to its distinct linked notes, sorted
 * alphabetically by title. Notes with no links have no entry.
 */
export function buildLinkedNotesIndex(options: LinkedNotesIndexOptions): Map<string, Note[]> {
	const { notes, templates, manualLinks } = options;
	const mentionLinks = options.mentionLinks ?? deriveMentionLinks(notes, templates);
	const notesById = new Map(notes.map((n) => [n.id, n]));

	const neighborIds = new Map<string, Set<string>>();
	/**
	 * Records `to` as a neighbor of `from`.
	 * @param from - The {@link Note.id} gaining a neighbor.
	 * @param to - The {@link Note.id} being linked to it.
	 * @returns Nothing.
	 */
	const addNeighbor = (from: string, to: string): void => {
		const ids = neighborIds.get(from) ?? new Set<string>();
		ids.add(to);
		neighborIds.set(from, ids);
	};
	for (const link of [...manualLinks, ...mentionLinks]) {
		addNeighbor(link.sourceNoteId, link.targetNoteId);
		addNeighbor(link.targetNoteId, link.sourceNoteId);
	}

	const index = new Map<string, Note[]>();
	for (const [noteId, ids] of neighborIds) {
		const linked = [...ids].flatMap((id) => notesById.get(id) ?? []);
		if (linked.length > 0) {
			index.set(
				noteId,
				linked.toSorted((a, b) => titleCollator.compare(titleOf(a), titleOf(b)))
			);
		}
	}
	return index;
}

/**
 * Computes every note linked to `noteId`; see {@link buildLinkedNotesIndex}.
 * Prefer the index when computing for more than one note.
 * @param options - The note and link data to compute against.
 * @returns The distinct linked notes, sorted alphabetically by title.
 */
export function getLinkedNotes(options: GetLinkedNotesOptions): Note[] {
	return buildLinkedNotesIndex(options).get(options.noteId) ?? [];
}
