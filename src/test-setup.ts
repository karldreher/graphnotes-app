/**
 * Minimal in-memory implementation of the `Storage` interface, sufficient
 * for `src/lib/storage.ts` (`getItem`/`setItem`) under Vitest's plain Node
 * environment, which has no `localStorage` global of its own. Deliberately
 * not jsdom/happy-dom — the only thing under test is two Storage methods.
 */
class MemoryStorage implements Storage {
	private readonly store = new Map<string, string>();

	/** @returns The number of stored keys. */
	get length(): number {
		return this.store.size;
	}

	/**
	 * Reads a stored value by key.
	 * @param key - The key to read.
	 * @returns The stored string, or `null` if unset.
	 */
	getItem(key: string): string | null {
		return this.store.has(key) ? (this.store.get(key) ?? null) : null;
	}

	/**
	 * Writes a value under a key.
	 * @param key - The key to write.
	 * @param value - The string to store.
	 * @returns Nothing.
	 */
	setItem(key: string, value: string): void {
		this.store.set(key, value);
	}

	/**
	 * Removes a stored key.
	 * @param key - The key to remove.
	 * @returns Nothing.
	 */
	removeItem(key: string): void {
		this.store.delete(key);
	}

	/**
	 * Removes every stored key.
	 * @returns Nothing.
	 */
	clear(): void {
		this.store.clear();
	}

	/**
	 * Returns the key at a given insertion index, per the `Storage` interface.
	 * @param index - The zero-based index to look up.
	 * @returns The key at that index, or `null` if out of range.
	 */
	key(index: number): string | null {
		return Array.from(this.store.keys())[index] ?? null;
	}
}

globalThis.localStorage = new MemoryStorage();
