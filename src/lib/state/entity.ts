/**
 * Generates a new random unique id for a store entity.
 * @returns A new UUID string.
 */
export function newId(): string {
	return crypto.randomUUID();
}

/**
 * Returns the current time as an ISO-8601 timestamp, for created/updated fields.
 * @returns The current timestamp.
 */
export function now(): string {
	return new Date().toISOString();
}
