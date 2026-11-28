// Minimal publish/subscribe bus used to decouple gameplay from UI, audio and achievements.
export class EventBus {
  constructor() { this.handlers = new Map(); }
  on(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name).add(fn);
    return () => this.off(name, fn);
  }
  off(name, fn) { this.handlers.get(name)?.delete(fn); }
  emit(name, payload) {
    const set = this.handlers.get(name);
    if (set) for (const fn of [...set]) fn(payload);
  }
  clear() { this.handlers.clear(); }
}
