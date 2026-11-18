// Sound synthesis (characters-feel-world S.3, Requirement 10.5). One function per sound event. Each builds an
// oscillator/gain/filter graph in an OfflineAudioContext and resolves with the rendered AudioBuffer.
// No audio asset files exist: every sound is made here. Deterministic: no Math.random; noise comes from hash32.
import { hash32 } from "../hash32";
import type { SoundEvent } from "./audio-engine";

/** What a synth function needs: the playback sample rate and a way to make a mono offline context of a given length. */
export type SynthHost = {
  sampleRate: number;
  createOffline(length: number): OfflineAudioContext;
};

export type SynthFn = (host: SynthHost) => Promise<AudioBuffer>;

type ToneSpec = {
  type: OscillatorType;
  from: number; // Hz at t0
  to?: number; // Hz at t0 + dur (exponential glide); omitted: constant
  t0: number;
  dur: number;
  gain: number; // peak, 0 to 1
  attack?: number;
  /** Optional low-pass cutoff glide in Hz. */
  lowpass?: [number, number];
  /** Optional vibrato: rate in Hz and depth in Hz. */
  wobble?: [number, number];
};

const FLOOR = 0.0001;

function envelope(ctx: OfflineAudioContext, t0: number, dur: number, peak: number, attack: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(FLOOR, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(FLOOR, t0 + dur);
  return g;
}

function tone(ctx: OfflineAudioContext, s: ToneSpec): void {
  const osc = ctx.createOscillator();
  osc.type = s.type;
  osc.frequency.setValueAtTime(s.from, s.t0);
  if (s.to !== undefined) osc.frequency.exponentialRampToValueAtTime(s.to, s.t0 + s.dur);
  const amp = envelope(ctx, s.t0, s.dur, s.gain, s.attack ?? 0.005);
  let tail: AudioNode = osc;
  if (s.lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(s.lowpass[0], s.t0);
    f.frequency.exponentialRampToValueAtTime(s.lowpass[1], s.t0 + s.dur);
    tail.connect(f);
    tail = f;
  }
  tail.connect(amp);
  amp.connect(ctx.destination);
  if (s.wobble) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.setValueAtTime(s.wobble[0], s.t0);
    depth.gain.setValueAtTime(s.wobble[1], s.t0);
    lfo.connect(depth);
    depth.connect(osc.frequency);
    lfo.start(s.t0);
    lfo.stop(s.t0 + s.dur);
  }
  osc.start(s.t0);
  osc.stop(s.t0 + s.dur);
}

/** A burst of filtered noise. The samples come from hash32(seed, i), so the same seed gives the same sound. */
function noise(
  ctx: OfflineAudioContext, seed: number, t0: number, dur: number, gain: number, cutoff: number,
  filterType: BiquadFilterType = "lowpass",
): void {
  const frames = Math.max(1, Math.ceil(dur * ctx.sampleRate));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = hash32(seed, i) / 2147483648 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const f = ctx.createBiquadFilter();
  f.type = filterType;
  f.frequency.setValueAtTime(cutoff, t0);
  const amp = envelope(ctx, t0, dur, gain, 0.003);
  src.connect(f);
  f.connect(amp);
  amp.connect(ctx.destination);
  src.start(t0);
}

function render(host: SynthHost, seconds: number, build: (ctx: OfflineAudioContext) => void): Promise<AudioBuffer> {
  const ctx = host.createOffline(Math.max(1, Math.ceil(seconds * host.sampleRate)));
  build(ctx);
  return ctx.startRendering();
}

/** Short bright blip. */
export const synthTreatPickup: SynthFn = (host) =>
  render(host, 0.12, (c) => {
    tone(c, { type: "triangle", from: 660, to: 990, t0: 0, dur: 0.1, gain: 0.35 });
  });

/** Rising three-note run, brighter and longer than the treat blip. */
export const synthPowerPickup: SynthFn = (host) =>
  render(host, 0.5, (c) => {
    [440, 587, 880].forEach((f, i) => tone(c, { type: "triangle", from: f, t0: i * 0.08, dur: 0.18, gain: 0.4 }));
    tone(c, { type: "sine", from: 1320, to: 1760, t0: 0.24, dur: 0.24, gain: 0.25 });
  });

/** Rising sting for a nearby monster. The engine scales its gain and pitch with the proximity tension. */
export const synthMonsterNear: SynthFn = (host) =>
  render(host, 0.5, (c) => {
    tone(c, { type: "sawtooth", from: 90, to: 260, t0: 0, dur: 0.45, gain: 0.3, attack: 0.15, lowpass: [300, 1400] });
    tone(c, { type: "square", from: 135, to: 390, t0: 0, dur: 0.45, gain: 0.08, attack: 0.2, lowpass: [400, 1800] });
  });

/** Woody is caught: a heavy falling drone with a dull thump. */
export const synthCatch: SynthFn = (host) =>
  render(host, 0.85, (c) => {
    tone(c, { type: "sawtooth", from: 320, to: 55, t0: 0, dur: 0.8, gain: 0.45, lowpass: [1800, 120] });
    tone(c, { type: "sine", from: 90, to: 40, t0: 0, dur: 0.4, gain: 0.5 });
    noise(c, 0x0ca7c4, 0, 0.18, 0.3, 900);
  });

/** Monsters turn frightened: a wobbling, sinking tone. */
export const synthFrightened: SynthFn = (host) =>
  render(host, 0.65, (c) => {
    tone(c, { type: "triangle", from: 360, to: 220, t0: 0, dur: 0.6, gain: 0.35, wobble: [11, 24] });
    tone(c, { type: "sine", from: 540, to: 330, t0: 0.04, dur: 0.5, gain: 0.12, wobble: [9, 18] });
  });

/** Woody eats a monster: a quick upward zap and a ping. */
export const synthEatMonster: SynthFn = (host) =>
  render(host, 0.4, (c) => {
    tone(c, { type: "square", from: 180, to: 900, t0: 0, dur: 0.16, gain: 0.22, lowpass: [900, 3000] });
    tone(c, { type: "sine", from: 1320, t0: 0.12, dur: 0.25, gain: 0.3 });
  });

/** Stage clear: a major arpeggio that ends on a held top note. */
export const synthStageClear: SynthFn = (host) =>
  render(host, 1.0, (c) => {
    [523.25, 659.25, 783.99].forEach((f, i) => tone(c, { type: "triangle", from: f, t0: i * 0.13, dur: 0.22, gain: 0.35 }));
    tone(c, { type: "triangle", from: 1046.5, t0: 0.39, dur: 0.6, gain: 0.4 });
    tone(c, { type: "sine", from: 523.25, t0: 0.39, dur: 0.6, gain: 0.2 });
  });

/** Game over: a slow minor descent into a low, held note. */
export const synthGameOver: SynthFn = (host) =>
  render(host, 1.6, (c) => {
    [392, 311.13, 261.63].forEach((f, i) =>
      tone(c, { type: "sawtooth", from: f, t0: i * 0.3, dur: 0.34, gain: 0.3, lowpass: [1400, 500] }),
    );
    tone(c, { type: "sawtooth", from: 196, to: 160, t0: 0.9, dur: 0.7, gain: 0.35, lowpass: [900, 200] });
    tone(c, { type: "sine", from: 98, to: 80, t0: 0.9, dur: 0.7, gain: 0.35 });
  });

/** Announcer crackle: a 100 ms noise burst through a band-pass at about 3 kHz, mixed under the voice. */
export const synthAnnouncerCrackle: SynthFn = (host) =>
  render(host, 0.1, (c) => {
    noise(c, 0xa11c0de, 0, 0.1, 0.6, 3000, "bandpass");
  });

/** One synth function per sound event. */
export const SYNTHS: Readonly<Record<SoundEvent, SynthFn>> = {
  treatPickup: synthTreatPickup,
  powerPickup: synthPowerPickup,
  monsterNear: synthMonsterNear,
  catch: synthCatch,
  frightened: synthFrightened,
  eatMonster: synthEatMonster,
  stageClear: synthStageClear,
  gameOver: synthGameOver,
  announcerCrackle: synthAnnouncerCrackle,
};
