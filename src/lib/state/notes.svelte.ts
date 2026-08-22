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
	 * Looks up a note by id.
	 * @param id - The {@link Note.id} to look up.
	 * @returns The matching note, or `undefined` if none exists.
	 */
	get(id: string): Note | undefined {
		return this.notes.find((n) => n.id === id);
	}

	/**
	 * Deletes a note by id.
	 * @param id - The {@link Note.id} to delete.
	 * @returns Nothing.
	 */
	remove(id: string): void {
		this.notes = this.notes.filter((n) => n.id !== id);
		this.persist();
	}

	private persist(): void {
		storage.saveNotes(this.notes);
	}
}

/** Singleton note store for the whole app. */
export const noteStore = new NoteStore();
