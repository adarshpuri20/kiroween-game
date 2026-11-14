// A fake CanvasRenderingContext2D that records every call and property assignment.
// Property assignments are recorded as calls named `set:<property>`.

export type RecordedCall = { name: string; args: unknown[] };

export type RecordingCtx = CanvasRenderingContext2D & {
  readonly calls: RecordedCall[];
  /** Names of the recorded calls, in order. */
  names(): string[];
  /** Calls with the given name. */
  named(name: string): RecordedCall[];
  /** Every string passed to `fillText` or `strokeText`. */
  texts(): string[];
  /** Latest value assigned to a property, or undefined. */
  last(property: string): unknown;
  clear(): void;
};

const OWN = new Set(['calls', 'names', 'named', 'texts', 'last', 'clear', 'canvas']);

export function createRecordingCtx(canvas: { width: number; height: number } = { width: 800, height: 600 }): RecordingCtx {
  const calls: RecordedCall[] = [];
  const values = new Map<string, unknown>();

  const own: Record<string, unknown> = {
    calls,
    canvas,
    names: () => calls.map((c) => c.name),
    named: (name: string) => calls.filter((c) => c.name === name),
    texts: () =>
      calls.filter((c) => c.name === 'fillText' || c.name === 'strokeText').map((c) => String(c.args[0])),
    last: (property: string) => values.get(property),
    clear: () => {
      calls.length = 0;
      values.clear();
    },
  };

  const methods = new Map<string, (...args: unknown[]) => unknown>();
  const methodFor = (name: string): ((...args: unknown[]) => unknown) => {
    let fn = methods.get(name);
    if (!fn) {
      fn = (...args: unknown[]) => {
        calls.push({ name, args });
        if (name === 'measureText') return { width: String(args[0]).length * 8 };
        if (name === 'createLinearGradient' || name === 'createRadialGradient') {
          return { addColorStop: (...a: unknown[]) => calls.push({ name: 'addColorStop', args: a }) };
        }
        if (name === 'getLineDash') return (values.get('lineDash') as number[] | undefined) ?? [];
        return undefined;
      };
      methods.set(name, fn);
    }
    return fn;
  };

  const proxy = new Proxy(own, {
    get(target, prop) {
      if (typeof prop !== 'string') return undefined;
      if (OWN.has(prop)) return target[prop];
      if (values.has(prop)) return values.get(prop);
      return methodFor(prop);
    },
    set(_target, prop, value) {
      if (typeof prop !== 'string') return false;
      values.set(prop, value);
      calls.push({ name: `set:${prop}`, args: [value] });
      return true;
    },
  });

  // setLineDash also remembers the pattern for getLineDash and `last('lineDash')`.
  const setLineDash = methodFor('setLineDash');
  methods.set('setLineDash', (...args: unknown[]) => {
    values.set('lineDash', args[0]);
    return setLineDash(...args);
  });

  return proxy as unknown as RecordingCtx;
}
