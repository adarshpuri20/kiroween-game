// Frame_Check_Sample phase (characters-feel-world task 14.1, design.md F6.3, Requirements 37.1, 37.8, 37.9, 37.17).
// Pure: names the Game_Phase and sim tick a sample was taken in, and says whether the FC5 pass test counts it.
// Development-only: imported by the frame-check hook, the scan and tests.
import type { GameState, Screen } from "../../sim/state";

/** The sim screen of the sample, or "unknown" when the page had no drawn state to read. */
export type GamePhase = Screen | "unknown";

export type PhaseInfo = {
  phase: GamePhase;
  /** Human label: `deathBeat` is "catch", `gameOver` is "game over", other screens keep their name. */
  label: string;
  tick: number;
  /** True when the FC5 pass test counts this sample. */
  counted: boolean;
  /** Why an uncounted sample is left out of the pass test. Absent when `counted`. */
  reason?: string;
};

/**
 * The phases the FC5 pass test counts: Requirement 3 criterion 1 covers "the playing state with all monsters out of
 * the den" (decided in Requirement 37.17). One constant, so a later change is one line. A sample with a monster in its
 * den stays inconclusive in the FC5 check itself, as before.
 */
export const FC5_COUNTED_PHASES: readonly Screen[] = ["playing"];

export const NOT_COUNTED_REASON = "outside Requirement 3 criterion 1 (playing state)";

const LABELS: Partial<Record<Screen, string>> = { deathBeat: "catch", gameOver: "game over", stageCleared: "stage cleared" };

/** Phase, label, tick and counting rule of one sample. Reads only `screen` and `tick`. */
export function phaseInfo(state: Pick<GameState, "screen" | "tick">): PhaseInfo {
  const counted = FC5_COUNTED_PHASES.includes(state.screen);
  return {
    phase: state.screen,
    label: LABELS[state.screen] ?? state.screen,
    tick: state.tick,
    counted,
    ...(counted ? {} : { reason: NOT_COUNTED_REASON }),
  };
}

/** How one actor's FC5 reads in the pass test: counted (pass or fail), inconclusive, or excluded by phase. */
export type Fc5Status = "pass" | "fail" | "inconclusive" | "excluded";

export type Fc5Scope = {
  counted: boolean;
  reason?: string;
  /** Per actor, in ACTOR_CLASSES order. `excluded` for every actor outside the counted phases, however the ratio measured. */
  status: Fc5Status[];
  /** The pass test: false when a counted actor fails, true when all counted actors pass, null when the sample is excluded. */
  pass: boolean | null;
};

/**
 * Applies the phase rule to the measured FC5 actors (Requirement 37.8, 37.17). `fc5.pass` itself is reported as measured;
 * this is the verdict the hook, the console table and the scan use. A dip in a counted phase is never excluded, and an
 * inconclusive actor (monster in its den, too few pixels) stays inconclusive as before.
 */
export function fc5Scope(phase: PhaseInfo, actors: readonly { pass: boolean; inconclusive: boolean }[]): Fc5Scope {
  if (!phase.counted) {
    return { counted: false, ...(phase.reason ? { reason: phase.reason } : {}), status: actors.map(() => "excluded"), pass: null };
  }
  const status = actors.map((a): Fc5Status => (a.inconclusive ? "inconclusive" : a.pass ? "pass" : "fail"));
  return { counted: true, status, pass: !status.includes("fail") };
}

/** Phase of a sample taken before any frame was drawn: never counted, so it cannot pass or fail a gate by accident. */
export function unknownPhase(): PhaseInfo {
  return { phase: "unknown", label: "unknown", tick: 0, counted: false, reason: `${NOT_COUNTED_REASON}: no drawn state` };
}
