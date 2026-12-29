import type { GameEvents } from './contracts';

type Handler<T> = (payload: T) => void;

/** Minimal typed publish/subscribe bus. Handlers run synchronously in subscription order. */
export class EventBus {
  private readonly handlers = new Map<keyof GameEvents, Set<Handler<never>>>();

  /** Subscribe; returns an unsubscribe function. */
  on<K extends keyof GameEvents>(type: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(handler as Handler<never>);
    return () => set.delete(handler as Handler<never>);
  }

  /** Publish an event to every current subscriber. */
  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const h of [...set]) (h as Handler<GameEvents[K]>)(payload);
  }

  /** Remove every subscription (used on teardown). */
  clear(): void { this.handlers.clear(); }
}
