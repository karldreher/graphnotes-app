/**
 * Shared base for the app's array-backed, localStorage-persisted collection
 * stores (notes, links, templates, workspaces). Centralizes the find/update/
 * remove-by-id + persist pattern every one of them repeats.
 */
export abstract class EntityStore<T extends { id: string }> {
	/**
	 * The full collection, reactive via Svelte 5 runes. Subclasses expose this
	 * under their own public name via a getter.
	 */
	items: T[];

	/**
	 * @param initial - The collection loaded from storage at construction time.
	 * @param save - Persists the full collection; called after every mutation.
	 */
	constructor(
		initial: T[],
		private readonly save: (items: T[]) => void
	) {
		this.items = $state(initial);
	}

	/**
	 * Looks up an item by id.
	 * @param id - The item's id to look up.
	 * @returns The matching item, or `undefined` if none exists.
	 */
	find(id: string): T | undefined {
		return this.items.find((item) => item.id === id);
	}

	/**
	 * Finds an item by id and applies `mutate` to it in place, then persists.
	 * No-op if the id doesn't exist.
	 * @param id - The item's id to update.
	 * @param mutate - Applied to the found item; responsible for any timestamp bump.
	 * @returns Nothing.
	 */
	protected updateById(id: string, mutate: (item: T) => void): void {
		const item = this.find(id);
		if (!item) return;
		mutate(item);
		this.persist();
	}

	/**
	 * Removes an item by id and persists.
	 * @param id - The item's id to remove.
	 * @returns Nothing.
	 */
	protected removeById(id: string): void {
		this.items = this.items.filter((item) => item.id !== id);
		this.persist();
	}

	/**
	 * Persists the full collection via the `save` function passed at construction.
	 * @returns Nothing.
	 */
	protected persist(): void {
		this.save(this.items);
	}
}
