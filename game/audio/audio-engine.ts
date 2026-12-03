// WebAudio engine (characters-feel-world S.3, Requirement 10). Sound is generated in code (see synth.ts) and is OFF by
// default. No AudioContext exists before the first user gesture. Without Web Audio support every call is a silent no-op.
// Never throws and never logs. Renderer-side only: it reads events from the adapter and never touches the sim.
import { SYNTHS, type SynthHost } from "./synth";

export type SoundEvent =
  | "treatPickup"
  | "powerPickup"
  | "monsterNear"
  | "catch"
  | "frightened"
  | "eatMonster"
  | "stageClear"
  | "gameOver"
  | "announcerCrackle";

export const SOUND_EVENTS: readonly SoundEvent[] = [
  "treatPickup", "powerPickup", "monsterNear", "catch", "frightened", "eatMonster", "stageClear", "gameOver",
  "announcerCrackle",
];

/** What the adapter and the settings UI need from the engine. */
export type SoundOutput = {
  /** `intensity` in [0, 1] scales the voice (the monster-near sting passes the proximity tension). */
  play(event: SoundEvent, intensity?: number): void;
  setMute(on: boolean): void;
  setVolume(volume: number): void;
  isMuted(): boolean;
  getVolume(): number;
  /** True once the first user gesture has created the AudioContext. Absent on outputs that cannot tell. */
  isUnlocked?(): boolean;
};

type Listener = () => void;
export type GestureTarget = {
  addEventListener(type: string, listener: Listener, options?: { capture?: boolean }): void;
  removeEventListener(type: string, listener: Listener, options?: { capture?: boolean }): void;
};

export type AudioEngineEnv = {
  /** Undefined when the browser has no Web Audio API. */
  AudioContextCtor?: (new () => AudioContext) | undefined;
  OfflineContextCtor?: (new (channels: number, length: number, sampleRate: number) => OfflineAudioContext) | undefined;
  /** The page; the first `pointerdown` or `keydown` on it unlocks audio. Null: never unlocks. */
  gestureTarget: GestureTarget | null;
};

export const DEFAULT_VOLUME = 0.6;
export const GESTURE_EVENTS: readonly string[] = ["pointerdown", "keydown"];
const MAX_VOICES = 12; // headroom for the announcer crackle on top of the event sounds

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export class AudioEngine implements SoundOutput {
  private muted = true; // off by default
  private volume = DEFAULT_VOLUME;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly voices = new Set<AudioBufferSourceNode>();
  private readonly buffers = new Map<SoundEvent, Promise<AudioBuffer>>();
  private readonly onGesture: Listener = () => this.unlock();
  private listening = false;

  constructor(private readonly platform: AudioEngineEnv) {
    const supported = typeof platform.AudioContextCtor === "function" && typeof platform.OfflineContextCtor === "function";
    if (supported && platform.gestureTarget) {
      for (const type of GESTURE_EVENTS) platform.gestureTarget.addEventListener(type, this.onGesture, { capture: true });
      this.listening = true;
    }
  }

  /** True once the AudioContext exists (after the first gesture, and only where Web Audio is supported). */
  isUnlocked(): boolean {
    return this.ctx !== null;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  play(event: SoundEvent, intensity = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const level = clamp01(intensity);
    if (level <= 0 || this.voices.size >= MAX_VOICES) return;
    this.render(event).then(
      (buffer) => this.start(event, buffer, level),
      () => undefined,
    );
  }

  setMute(on: boolean): void {
    this.muted = on;
    if (this.master) this.master.gain.value = on ? 0 : this.volume;
    if (on) this.stopAll();
    else this.prewarm();
  }

  setVolume(volume: number): void {
    this.volume = clamp01(volume);
    if (this.master && !this.muted) this.master.gain.value = this.volume;
  }

  dispose(): void {
    this.stopListening();
    this.stopAll();
    try {
      void this.ctx?.close();
    } catch {
      // Closing is best effort.
    }
    this.ctx = null;
    this.master = null;
  }

  private stopListening(): void {
    if (!this.listening || !this.platform.gestureTarget) return;
    for (const type of GESTURE_EVENTS) this.platform.gestureTarget.removeEventListener(type, this.onGesture, { capture: true });
    this.listening = false;
  }

  /**
   * Runs on every gesture until the AudioContext is running (play-feel Requirement 1). The first gesture creates the
   * context; every gesture asks it to resume. A gesture without user activation (a synthetic event) can leave the
   * context suspended, so the listeners stay until the context reports "running". Any failure leaves the engine silent.
   */
  private unlock(): void {
    if (!this.ctx) {
      const Ctor = this.platform.AudioContextCtor;
      if (!Ctor) return;
      try {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : this.volume;
        master.connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
        try {
          ctx.addEventListener?.("statechange", () => {
            if (ctx.state === "running") this.stopListening();
          });
        } catch {
          // Without statechange the resume promise below still stops the listeners.
        }
      } catch {
        this.ctx = null;
        this.master = null;
        return;
      }
      if (!this.muted) this.prewarm();
    }
    const ctx = this.ctx;
    if (ctx.state === "running") {
      this.stopListening();
      return;
    }
    try {
      void ctx
        .resume?.()
        ?.then?.(() => {
          if (ctx.state === "running") this.stopListening();
        })
        ?.catch?.(() => undefined);
    } catch {
      // Resume is best effort; the next gesture tries again.
    }
  }

  private host(): SynthHost | null {
    const ctx = this.ctx;
    const Offline = this.platform.OfflineContextCtor;
    if (!ctx || !Offline) return null;
    return { sampleRate: ctx.sampleRate, createOffline: (length) => new Offline(1, length, ctx.sampleRate) };
  }

  private render(event: SoundEvent): Promise<AudioBuffer> {
    const cached = this.buffers.get(event);
    if (cached) return cached;
    const host = this.host();
    if (!host) return Promise.reject(new Error("no audio host"));
    let made: Promise<AudioBuffer>;
    try {
      made = SYNTHS[event](host);
    } catch (e) {
      return Promise.reject(e);
    }
    this.buffers.set(event, made);
    made.catch(() => this.buffers.delete(event));
    return made;
  }

  private prewarm(): void {
    if (!this.ctx) return;
    for (const event of SOUND_EVENTS) this.render(event).catch(() => undefined);
  }

  private start(event: SoundEvent, buffer: AudioBuffer, level: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.muted || this.voices.size >= MAX_VOICES) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      // The sting climbs in pitch as the tension rises.
      if (event === "monsterNear") src.playbackRate.value = 0.85 + 0.5 * level;
      const gain = ctx.createGain();
      gain.gain.value = level;
      src.connect(gain);
      gain.connect(master);
      src.onended = () => this.voices.delete(src);
      this.voices.add(src);
      src.start();
    } catch {
      // A failed voice is dropped.
    }
  }

  private stopAll(): void {
    for (const src of [...this.voices]) {
      try {
        src.stop();
      } catch {
        // Already stopped.
      }
    }
    this.voices.clear();
  }
}

type BrowserGlobals = {
  AudioContext?: new () => AudioContext;
  webkitAudioContext?: new () => AudioContext;
  OfflineAudioContext?: new (channels: number, length: number, sampleRate: number) => OfflineAudioContext;
  addEventListener?: GestureTarget["addEventListener"];
  removeEventListener?: GestureTarget["removeEventListener"];
};

/** The real browser environment. Under Node (no `AudioContext`) the engine it makes is a silent no-op. */
export function browserAudioEnv(g: BrowserGlobals = globalThis as BrowserGlobals): AudioEngineEnv {
  const canListen = typeof g.addEventListener === "function" && typeof g.removeEventListener === "function";
  return {
    AudioContextCtor: g.AudioContext ?? g.webkitAudioContext,
    OfflineContextCtor: g.OfflineAudioContext,
    gestureTarget: canListen ? (g as unknown as GestureTarget) : null,
  };
}

let singleton: AudioEngine | null = null;

/** The page's one engine. Created on first call; muted until the player turns sound on. */
export function getAudioEngine(): AudioEngine {
  singleton ??= new AudioEngine(browserAudioEnv());
  return singleton;
}

/** Disposes and forgets the singleton (tests). */
export function resetAudioEngine(): void {
  singleton?.dispose();
  singleton = null;
}
