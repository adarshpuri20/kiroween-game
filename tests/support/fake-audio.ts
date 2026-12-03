// A small fake Web Audio environment for Vitest (which has no AudioContext). It records the graph that the synth
// builds and the voices that the engine starts, so tests check real engine and synth behaviour against it.
import type { AudioEngineEnv, GestureTarget } from "../../game/audio/audio-engine";
import type { SynthHost } from "../../game/audio/synth";

type Log = string[];

function param(log: Log, name: string) {
  return {
    value: 0,
    setValueAtTime: (v: number, t: number) => void log.push(`${name}.set ${v} ${t}`),
    linearRampToValueAtTime: (v: number, t: number) => void log.push(`${name}.lin ${v} ${t}`),
    exponentialRampToValueAtTime: (v: number, t: number) => void log.push(`${name}.exp ${v} ${t}`),
  };
}

function node(log: Log, kind: string) {
  const n = {
    type: "",
    buffer: null as { getChannelData(i: number): Float32Array } | null,
    frequency: param(log, `${kind}.freq`),
    gain: param(log, `${kind}.gain`),
    connect: (): unknown => n,
    start: (t?: number): void => {
      let sum = 0;
      if (n.buffer) for (const x of n.buffer.getChannelData(0)) sum += x;
      log.push(`${kind}.start ${t ?? 0} ${n.type} ${sum}`);
    },
    stop: (t?: number): void => void log.push(`${kind}.stop ${t ?? 0}`),
  };
  return n;
}

/** An OfflineAudioContext stand-in. Its `log` is the recorded graph; `startRendering` resolves a plain buffer object. */
export function fakeOffline(length: number, sampleRate = 44100) {
  const log: Log = [];
  const ctx = {
    log,
    sampleRate,
    destination: {},
    createOscillator: () => node(log, "osc"),
    createGain: () => node(log, "gain"),
    createBiquadFilter: () => node(log, "filter"),
    createBufferSource: () => node(log, "src"),
    createBuffer: (_channels: number, frames: number) => {
      const data = new Float32Array(frames);
      return { getChannelData: () => data, length: frames };
    },
    startRendering: async () => ({ length, sampleRate, log }),
  };
  return ctx;
}

export function fakeHost(sampleRate = 44100): SynthHost & { offlines: ReturnType<typeof fakeOffline>[] } {
  const offlines: ReturnType<typeof fakeOffline>[] = [];
  return {
    sampleRate,
    offlines,
    createOffline: (length) => {
      const o = fakeOffline(length, sampleRate);
      offlines.push(o);
      return o as unknown as OfflineAudioContext;
    },
  };
}

export type FakeAudioWorld = {
  env: AudioEngineEnv;
  /** Number of AudioContext objects created so far. */
  contexts: () => number;
  /** Number of OfflineAudioContext objects created so far. */
  offlines: () => number;
  /** Master gain of the live context, or null before it exists. */
  masterGain: () => number | null;
  started: { rate: number; gain: number }[];
  stopped: () => number;
  /** Fires a gesture event on the page. */
  fire: (type: string) => void;
  listenerCount: () => number;
  /** Lets the next `resume()` call succeed (the browser saw a real user gesture). */
  allowResume: () => void;
  /** State of the live context, or null before it exists. */
  contextState: () => string | null;
  /** The browser suspends the live context (a hidden tab, an iOS interruption). */
  suspend: () => void;
};

/**
 * `startSuspended`: the context starts "suspended" and `resume()` leaves it suspended until `allowResume()` is called,
 * as a browser does when the gesture that created it had no user activation.
 */
export function fakeAudioWorld(opts: { supported?: boolean; startSuspended?: boolean } = {}): FakeAudioWorld {
  const supported = opts.supported ?? true;
  let resumeAllowed = !(opts.startSuspended ?? false);
  let live: { state: string } | null = null;
  const listeners = new Map<string, Set<() => void>>();
  const gestureTarget: GestureTarget = {
    addEventListener: (type, l) => void (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(l),
    removeEventListener: (type, l) => void listeners.get(type)?.delete(l),
  };
  let contexts = 0;
  let offlines = 0;
  let master: { gain: { value: number } } | null = null;
  const started: { rate: number; gain: number }[] = [];
  let stopped = 0;

  class FakeContext {
    sampleRate = 44100;
    destination = {};
    state: string = resumeAllowed ? "running" : "suspended";
    private readonly stateListeners: (() => void)[] = [];
    constructor() {
      contexts++;
      live = this;
    }
    addEventListener(type: string, l: () => void): void {
      if (type === "statechange") this.stateListeners.push(l);
    }
    createGain() {
      const n = { gain: { value: 1 }, connect: (): void => undefined };
      master ??= n;
      return n;
    }
    createBufferSource() {
      const src = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        gainNode: null as { gain: { value: number } } | null,
        onended: null as (() => void) | null,
        connect: (g: { gain: { value: number } }): void => void (src.gainNode = g),
        start: (): void => void started.push({ rate: src.playbackRate.value, gain: src.gainNode?.gain.value ?? 1 }),
        stop: (): void => void stopped++,
      };
      return src;
    }
    resume(): Promise<void> {
      if (resumeAllowed && this.state !== "running") {
        this.state = "running";
        for (const l of this.stateListeners) l();
      }
      return Promise.resolve();
    }
    close(): Promise<void> {
      return Promise.resolve();
    }
  }
  class FakeOfflineCtor {
    constructor(_c: number, length: number, rate: number) {
      offlines++;
      return fakeOffline(length, rate) as unknown as FakeOfflineCtor;
    }
  }

  return {
    env: supported
      ? {
          AudioContextCtor: FakeContext as unknown as new () => AudioContext,
          OfflineContextCtor: FakeOfflineCtor as unknown as new (c: number, l: number, r: number) => OfflineAudioContext,
          gestureTarget,
        }
      : { gestureTarget },
    contexts: () => contexts,
    offlines: () => offlines,
    masterGain: () => (master ? master.gain.value : null),
    started,
    stopped: () => stopped,
    fire: (type) => {
      for (const l of [...(listeners.get(type) ?? [])]) l();
    },
    listenerCount: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
    allowResume: () => {
      resumeAllowed = true;
    },
    contextState: () => (live ? live.state : null),
    suspend: () => {
      if (live) live.state = "suspended";
    },
  };
}

/** Lets pending promise callbacks run. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}
