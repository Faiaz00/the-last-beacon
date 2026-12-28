type Handler = (payload: never) => void;

/** Small typed event bus. */
export class Events<T extends Record<string, unknown>> {
  private handlers = new Map<keyof T, Set<Handler>>();

  on<K extends keyof T>(type: K, fn: (payload: T[K]) => void): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn as Handler);
    return () => set.delete(fn as Handler);
  }

  emit<K extends keyof T>(type: K, payload: T[K]): void {
    this.handlers.get(type)?.forEach((fn) => (fn as (p: T[K]) => void)(payload));
  }
}
