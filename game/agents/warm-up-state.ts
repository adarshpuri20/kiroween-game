// Tiny pure store: has the MCP server answered the boot warm-up? Read by the Agents badge.

export type WarmState = {
  get(): boolean;
  set(value: boolean): void;
  subscribe(callback: () => void): () => void;
};

export function createWarmState(): WarmState {
  let warm = false;
  const subscribers = new Set<() => void>();
  return {
    get: () => warm,
    set(value) {
      if (value === warm) return;
      warm = value;
      for (const cb of [...subscribers]) cb();
    },
    subscribe(callback) {
      subscribers.add(callback);
      return () => {
        subscribers.delete(callback);
      };
    },
  };
}
