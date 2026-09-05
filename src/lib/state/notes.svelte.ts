import { createLocalStorageAdapter } from '../storage';
import type { Note } from '../types';

const storage = createLocalStorageAdapter();

/**
 * Reactive singleton owning the collection of notes placed on the canvas.
 * Every mutating method persists the full collection via {@link storage}
 * immediately after applying the change.
 */
class NoteStore {
	/** All notes, reactive via Svelte 5 runes. */
	notes = $state<Note[]>(storage.loadNotes());

	/** Id of the note currently in edit mode canvas-wide, or `null` if none is. Runtime UI state, not persisted. */
	editingNoteId = $state<string | null>(null);

	/**
	 * Creates a new note of `templateId` at canvas position `(x, y)` and returns it.
	 * @param templateId - The {@link Template.id} the new note is an instance of.
	 * @param x - Initial canvas x-position.
	 * @param y - Initial canvas y-position.
	 * @returns The newly created note.
	 */
	create(templateId: string, x: number, y: number): Note {
		const now = new Date().toISOString();
		const note: Note = {
			id: crypto.randomUUID(),
			templateId,
			x,
			y,
			data: {},
			createdAt: now,
			updatedAt: now
		};
		this.notes.push(note);
		this.persist();
		return note;
	}

	/**
	 * Updates a note's canvas position after a drag. No-op if the id doesn't exist.
	 * @param id - The {@link Note.id} to move.
	 * @param x - New canvas x-position.
	 * @param y - New canvas y-position.
	 * @returns Nothing.
	 */
	move(id: string, x: number, y: number): void {
		const note = this.notes.find((n) => n.id === id);
		if (!note) return;
		note.x = x;
		note.y = y;
		note.updatedAt = new Date().toISOString();
		this.persist();
	}

	/**
	 * Merges `patch` into a note's field `data`. No-op if the id doesn't exist.
	 * @param id - The {@link Note.id} to update.
	 * @param patch - Field values to merge into the note's existing `data`.
	 * @returns Nothing.
	 */
	updateData(id: string, patch: Note['data']): void {
		const note = this.notes.find((n) => n.id === id);
		if (!note) return;
		Object.assign(note.data, patch);
		note.updatedAt = new Date().toISOString();
		this.persist();
	}

	/**
	 * Attempts to put a note into edit mode. Enforces that only one note can be
	 * edited at a time: fails if a different note already holds edit mode.
	 * @param id - The {@link Note.id} to start editing.
	 * @returns `true` if edit mode was entered, `false` if another note is already being edited.
	 */
	startEditing(id: string): boolean {
		if (this.editingNoteId !== null && this.editingNoteId !== id) return false;
		this.editingNoteId = id;
		return true;
	}

	/**
	 * Exits edit mode for a note. No-op if a different note currently holds edit mode.
	 * @param id - The {@link Note.id} to stop editing.
	 * @returns Nothing.
	 */
	stopEditing(id: string): void {
		if (this.editingNoteId === id) this.editingNoteId = null;
	}

	/**
	 * Looks up a note by id.
	 * @param id - The {@link Note.id} to look up.
	 * @returns The matching note, or `undefined` if none exists.
	 */
	get(id: string): Note | undefined {
		return this.notes.find((n) => n.id === id);
	}

	/**
	 * Deletes a note by id. Also exits edit mode if the deleted note held it —
	 * otherwise `editingNoteId` would keep pointing at a note that no longer
	 * exists, permanently blocking every other note's Edit button (see
	 * `editingBlocked` in `NoteNode.svelte`) until the page is reloaded.
	 * @param id - The {@link Note.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.notes = this.notes.filter((n) => n.id !== id);
		this.stopEditing(id);
		this.persist();
	}

	private persist(): void {
		storage.saveNotes(this.notes);
	}
}

/** Singleton note store for the whole app. */
export const noteStore = new NoteStore();
