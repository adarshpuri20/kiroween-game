// Face card trigger model (pure). Reads sim-derived input, writes nothing to the sim, no wall clock, no randomness:
// the same input, prev and config always give the same result. Time is the sim tick passed in.
import type { MonsterName } from "../../../planner/monster-types";
import type { Rect } from "../../render/layout";
import type { FaceMonsterInput } from "./face-pop-input";
import { type FaceEdge, type PlacementContext, faceCardRect, placeCard } from "./face-pop-placement";

export type FaceVariant = "normal" | "frightened";
export type FaceReason = "near" | "catch" | "frightened";

export type FaceCard = { monster: MonsterName; variant: FaceVariant; reason: FaceReason; edge: FaceEdge };

/** All values here are proposals, Forest to confirm. */
export type FacePopConfig = {
  /** Near_Distance_N in cells: a monster enters at <= N. */
  nearCells: number;
  /** Extra cells before a shown monster exits: it stays until distance > N + exitExtraCells. */
  exitExtraCells: number;
  /** Minimum show time in sim ticks (0.8 s). */
  minShowTicks: number;
  /** Show time of a frightened card whose monster is beyond the exit distance, in ticks (1.5 s). */
  frightenedShowTicks: number;
  maxCards: number;
};

/** Proposal, Forest to confirm (Requirement 34): N = 4 cells. */
export const FACE_POP_NEAR_CELLS = 4;
export const FACE_POP_EXIT_EXTRA_CELLS = 1;
/** Proposal: 0.8 s minimum show time. */
export const FACE_POP_MIN_SHOW_SECONDS = 0.8;
/** Proposal: about 1.5 s for a frightened card that is not near. */
export const FACE_POP_FRIGHTENED_SHOW_SECONDS = 1.5;
export const FACE_POP_MAX_CARDS = 2;

export function facePopConfigFor(tickRate: number): FacePopConfig {
  return {
    nearCells: FACE_POP_NEAR_CELLS,
    exitExtraCells: FACE_POP_EXIT_EXTRA_CELLS,
    minShowTicks: Math.round(FACE_POP_MIN_SHOW_SECONDS * tickRate),
    frightenedShowTicks: Math.round(FACE_POP_FRIGHTENED_SHOW_SECONDS * tickRate),
    maxCards: FACE_POP_MAX_CARDS,
  };
}

/** The default config at the sim's 60 Hz tick rate. */
export const DEFAULT_FACE_POP_CONFIG: FacePopConfig = facePopConfigFor(60);

export type FacePopScreen = "countdown" | "playing" | "paused" | "stageCleared" | "deathBeat" | "gameOver";

export type FacePopInput = {
  tick: number; // sim tick, never wall clock
  screen: FacePopScreen;
  monsters: readonly FaceMonsterInput[];
  /** Index of the catching monster during the death beat (`catcherIndex`), else null. */
  catcher: number | null;
  layout: PlacementContext;
};

export type ShownCard = FaceCard & { index: number; since: number };

/** What the next call needs: the cards shown last beat with their start tick, and last beat's frightened flags. */
export type FacePopPrev = { shown: readonly ShownCard[]; frightened: readonly boolean[] };

export const EMPTY_FACE_POP: FacePopPrev = { shown: [], frightened: [] };

export type FacePopResult = { cards: readonly FaceCard[]; next: FacePopPrev };

type Candidate = { m: FaceMonsterInput; reason: FaceReason; variant: FaceVariant; since: number };

const RANK: Record<FaceReason, number> = { catch: 0, frightened: 1, near: 2 };

function decide(
  m: FaceMonsterInput,
  input: FacePopInput,
  prevShown: ShownCard | undefined,
  prevFrightened: boolean,
  cfg: FacePopConfig,
): Candidate | null {
  if (m.inDen) return null; // 34.1: candidates are monsters outside the den
  const variant: FaceVariant = m.frightened ? "frightened" : "normal";
  const exit = cfg.nearCells + cfg.exitExtraCells;
  const age = prevShown === undefined ? Infinity : input.tick - prevShown.since;
  const make = (reason: FaceReason): Candidate => ({
    m,
    reason,
    variant,
    since: prevShown !== undefined && prevShown.reason === reason ? prevShown.since : input.tick,
  });

  if (input.screen === "deathBeat") return input.catcher === m.index ? make("catch") : null;

  if (m.frightened) {
    const turned = !prevFrightened;
    const held = prevShown?.reason === "frightened" && (m.distCells <= exit || age < cfg.frightenedShowTicks);
    if (turned || held) return make("frightened");
  }
  const near = m.distCells <= cfg.nearCells || (prevShown !== undefined && m.distCells <= exit);
  // A shown card also stays until the minimum show time has passed, whatever the distance.
  return near || age < cfg.minShowTicks ? make("near") : null;
}

/**
 * Chooses the face cards for this beat: at most `maxCards`, by priority (catch, frightened, near), then nearest,
 * then lowest monster index. A monster enters at <= N cells and stays until > N + 1 and the minimum show time has
 * passed. A card with no free screen spot is dropped (never drawn over Woody, the score, the lives or the other card).
 */
export function selectFaceCards(input: FacePopInput, prev: FacePopPrev, cfg: FacePopConfig): FacePopResult {
  if (input.screen === "paused") return { cards: prev.shown.map(stripShown), next: prev };

  const candidates: Candidate[] = [];
  for (const m of input.monsters) {
    const c = decide(m, input, prev.shown.find((s) => s.index === m.index), prev.frightened[m.index] === true, cfg);
    if (c !== null) candidates.push(c);
  }
  candidates.sort(
    (a, b) => RANK[a.reason] - RANK[b.reason] || a.m.distCells - b.m.distCells || a.m.index - b.m.index,
  );

  const shown: ShownCard[] = [];
  const taken: Rect[] = [];
  for (const c of candidates.slice(0, cfg.maxCards)) {
    const before = prev.shown.find((s) => s.index === c.m.index);
    const edge = placeCard(input.layout, taken, before?.edge ?? null);
    if (edge === null) continue;
    taken.push(faceCardRect(edge, input.layout.viewport));
    shown.push({ index: c.m.index, monster: c.m.name, variant: c.variant, reason: c.reason, edge, since: c.since });
  }
  const frightened = input.monsters.map((m) => m.frightened);
  return { cards: shown.map(stripShown), next: { shown, frightened } };
}

function stripShown(s: ShownCard): FaceCard {
  return { monster: s.monster, variant: s.variant, reason: s.reason, edge: s.edge };
}
