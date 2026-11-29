export type StoreListener<T> = (state: T, previous: T) => void;

/** Minimal typed observable store. Updates are synchronous and shallow. */
export class Store<T extends object> {
  private state: T;
  private readonly listeners = new Set<StoreListener<T>>();

  constructor(initial: T) {
    this.state = initial;
  }

  get(): T {
    return this.state;
  }

  set(next: T): void {
    this.commit(next);
  }

  update(patch: Partial<T>): T {
    return this.commit({ ...this.state, ...patch });
  }

  subscribe(listener: StoreListener<T>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private commit(next: T): T {
    const previous = this.state;
    if (next === previous) return this.state;
    this.state = next;
    for (const listener of this.listeners) listener(next, previous);
    return next;
  }
}
