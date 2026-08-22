/**
 * Formats an epoch-milliseconds timestamp for read-only display. Centralized
 * so the display format can be changed (or made user-configurable) in one
 * place; the stored value is always the raw number, never this string.
 * @param epochMs - A timestamp in milliseconds since the Unix epoch.
 * @returns A locale-formatted date, e.g. `"Jan 5, 2026"`, or `"—"` for an invalid timestamp.
 */
export function formatDate(epochMs: number): string {
	if (!Number.isFinite(epochMs)) return '—';
	return new Intl.DateTimeFormat(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric'
	}).format(new Date(epochMs));
}

/**
 * Converts an epoch-milliseconds timestamp to the `yyyy-mm-dd` string an
 * `<input type="date">` expects as its `value`.
 * @param epochMs - A timestamp in milliseconds since the Unix epoch.
 * @returns The date formatted as `yyyy-mm-dd` in UTC, or `''` for an invalid timestamp.
 */
export function toDateInputValue(epochMs: number): string {
	if (!Number.isFinite(epochMs)) return '';
	return new Date(epochMs).toISOString().slice(0, 10);
}

/**
 * Converts an `<input type="date">` value back to an epoch-milliseconds timestamp.
 * @param value - A `yyyy-mm-dd` string from a date input's `value`.
 * @returns The corresponding UTC-midnight timestamp, or `0` if `value` is empty/unparseable.
 */
export function fromDateInputValue(value: string): number {
	const parsed = Date.parse(value);
	return Number.isNaN(parsed) ? 0 : parsed;
}
