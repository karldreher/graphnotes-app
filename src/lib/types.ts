/**
 * The primitive value types a template field can declare. Each maps to a
 * distinct input component and validation rule set on the canvas. `links` is
 * a computed type: it renders a note's linked notes as clickable badges and
 * has no corresponding {@link FieldValue} storage.
 */
export type FieldType = 'string' | 'number' | 'markdown' | 'boolean' | 'date' | 'links';

/**
 * The visual skin of the template struct editor. Persisted independently of
 * the app's own (light-only) color scheme, so the editor can default to a
 * different look. `dark` is the default.
 */
export type EditorTheme = 'dark' | 'light' | 'beige';

/**
 * The runtime value a single field holds: the string/number/boolean shapes
 * that back the storage-backed {@link FieldType}s (`markdown` is stored as
 * `string`, same as `string`; `date` is stored as a `number` — epoch
 * milliseconds — and only formatted as a `Date` for display, see
 * `src/lib/date.ts`). `links` has no member here: it's computed at render
 * time from the note's link relationships, never stored in `note.data`.
 */
export type FieldValue = string | number | boolean;

/**
 * A single field definition parsed from a {@link Template}'s struct-like
 * `definition` source.
 */
export interface TemplateField {
	/** The field's key, used to read/write it in a {@link Note}'s `data`. */
	name: string;
	/** The field's declared value type. */
	type: FieldType;
}

/**
 * A user-defined note type: a named, validated set of fields. The
 * `definition` string is the single source of truth; `fields` are derived
 * from it by {@link parseTemplateDefinition} rather than stored separately.
 */
export interface Template {
	/** Stable unique identifier. */
	id: string;
	/** Human-readable template name shown in pickers and the sidebar. */
	name: string;
	/** Raw Go-like struct source, e.g. `"{\n  title: string\n}"`. */
	definition: string;
	/** ISO 8601 creation timestamp. */
	createdAt: string;
	/** ISO 8601 timestamp of the last edit. */
	updatedAt: string;
}

/**
 * An independent canvas workspace: its own set of notes and links. Templates
 * are NOT scoped per workspace — they remain global (see `TemplateStore`).
 * Exactly one workspace is active at a time (`WorkspaceStore.activeId`); at
 * least one workspace always exists (`WorkspaceStore` seeds "Default" on
 * first run and refuses to delete the last remaining one).
 */
export interface Workspace {
	/** Stable unique identifier. */
	id: string;
	/** Human-readable name shown in the tab bar. */
	name: string;
}

/**
 * A sticky-note instance placed on the canvas, backed by exactly one
 * {@link Template}.
 */
export interface Note {
	/** Stable unique identifier. */
	id: string;
	/** The {@link Template.id} this note's fields and validation come from. */
	templateId: string;
	/** The {@link Workspace.id} this note belongs to. Notes and their links are scoped per workspace; templates are not. */
	workspaceId: string;
	/** Canvas x-position (Svelte Flow coordinate space). */
	x: number;
	/** Canvas y-position (Svelte Flow coordinate space). */
	y: number;
	/**
	 * Field values keyed by {@link TemplateField.name}. Not pruned or migrated
	 * when the owning template's fields change, so stale keys may linger
	 * harmlessly until the note is edited again.
	 */
	data: Record<string, FieldValue | undefined>;
	/** ISO 8601 creation timestamp. */
	createdAt: string;
	/** ISO 8601 timestamp of the last edit. */
	updatedAt: string;
}

/**
 * A manually drawn, persisted connection between two notes, created by
 * dragging a connection on the canvas. Distinct from the read-only links
 * derived at render time from `@mention` text in markdown fields (see
 * `src/lib/templates/mentions.ts`), which are never persisted. Carries no
 * `workspaceId` of its own: a link's endpoints always share a workspace by
 * construction (links are only ever drawn between two notes visible on the
 * same mounted canvas), so its workspace is implied by either endpoint's
 * `Note.workspaceId`.
 */
export interface NoteLink {
	/** Stable unique identifier. */
	id: string;
	/** The {@link Note.id} the connection starts from. */
	sourceNoteId: string;
	/** The {@link Note.id} the connection points to. */
	targetNoteId: string;
	/** ISO 8601 creation timestamp. */
	createdAt: string;
}
