// Face pop layer (DOM, edge code). At most two reusable card elements, each holding one small 2D canvas that is drawn
// from a cell of the already-packed face atlas canvas that Renderer_3D hands over (no second image load). Until the
// atlas is packed, or when it fell back to the raster atlas, that canvas holds the vector faces (see face-source.ts).
// Decoration only: aria-hidden, pointer-events none, no tabindex, no text, no console call. Reads cards, never the sim.
import type { MonsterName } from "../../../planner/monster-types";
import type { CanvasSize } from "../../render/layout";
import type { FaceCard } from "./face-pop-model";
import { FACE_CARD_MARGIN, faceCardRect, faceCardSize } from "./face-pop-placement";

// Atlas geometry, mirrored from render3d/characters/faces/face-layout.ts (this module must not import render3d/, so the
// entry bundle stays free of it; a test checks the values match). Cell = 2 * actorIndex + variant, 4 x 4 grid.
export const FACE_ATLAS_CELL = 128;
export const FACE_ATLAS_GRID = 4;
export const FACE_ACTOR_ORDER: readonly string[] = ["woody", "wolfy", "drac", "mummie", "franky"];

export const FACE_LAYER_ID = "face-pop-layer";
export const FACE_CARD_CLASS = "face-card";
/** Slide and fade time in ms. Reduce_Motion keeps only a short opacity fade. */
export const FACE_SLIDE_MS = 220;
export const FACE_FADE_MS = 140;
const SLOTS = 2;

/** The packed atlas canvas (or any 2D drawable); null when there is none. */
export type FaceSource = unknown;

export type FaceLayer = {
  element: HTMLElement;
  /** The reusable card elements (always two; unused ones are hidden off screen). */
  cards: readonly HTMLDivElement[];
  /** Shows `cards` (at most two), sliding the others out. `source` is the atlas canvas or null. */
  update(cards: readonly FaceCard[], viewport: CanvasSize, source: FaceSource): void;
  /** Reduce_Motion on: opacity fade only, no movement. */
  setReduceMotion(on: boolean): void;
  dispose(): void;
};

type Slot = { el: HTMLDivElement; canvas: HTMLCanvasElement; monster: MonsterName | null; shown: boolean; drawn: string };

/** Atlas cell of a card: 2 * actorIndex + variant. */
export function faceCellOf(card: Pick<FaceCard, "monster" | "variant">): number {
  return 2 * Math.max(0, FACE_ACTOR_ORDER.indexOf(card.monster)) + (card.variant === "frightened" ? 1 : 0);
}

function drawCell(canvas: HTMLCanvasElement, cell: number, source: FaceSource): void {
  try {
    const ctx = canvas.getContext("2d");
    if (ctx === null || ctx === undefined) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (source === null || source === undefined) return;
    // The card is not an integer multiple of the 128 px cell (190 px at 864 is 1.48x), so smooth with the best filter.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const x = (cell % FACE_ATLAS_GRID) * FACE_ATLAS_CELL;
    const y = Math.floor(cell / FACE_ATLAS_GRID) * FACE_ATLAS_CELL;
    ctx.drawImage(source as CanvasImageSource, x, y, FACE_ATLAS_CELL, FACE_ATLAS_CELL, 0, 0, canvas.width, canvas.height);
  } catch {
    // a canvas that cannot draw leaves the card frame only; never throws, never logs
  }
}

export function createFaceLayer(doc: Document, existing?: HTMLElement | null): FaceLayer {
  const element = existing ?? doc.createElement("div");
  element.id = FACE_LAYER_ID;
  element.setAttribute("aria-hidden", "true");
  let still = false;

  const slots: Slot[] = Array.from({ length: SLOTS }, () => {
    const el = doc.createElement("div");
    el.className = FACE_CARD_CLASS;
    el.setAttribute("aria-hidden", "true");
    el.dataset.state = "hidden";
    const canvas = doc.createElement("canvas");
    canvas.width = FACE_ATLAS_CELL;
    canvas.height = FACE_ATLAS_CELL;
    el.appendChild(canvas);
    element.appendChild(el);
    return { el, canvas, monster: null, shown: false, drawn: "" };
  });

  const transition = (): string =>
    still ? `opacity ${FACE_FADE_MS}ms linear` : `transform ${FACE_SLIDE_MS}ms ease-out, opacity ${FACE_SLIDE_MS}ms ease-out`;

  /** Off-screen transform for the card's side; none under Reduce_Motion (fade only). */
  function awayTransform(slot: Slot, width: number): string {
    if (still) return "none";
    const left = slot.el.dataset.edge?.includes("left") === true || slot.el.dataset.edge === "left";
    return `translateX(${(left ? -1 : 1) * (width + FACE_CARD_MARGIN + 8)}px)`;
  }

  function show(slot: Slot, card: FaceCard, viewport: CanvasSize, source: FaceSource): void {
    const rect = faceCardRect(card.edge, viewport);
    const wasShown = slot.shown;
    const el = slot.el;
    el.dataset.edge = card.edge;
    el.dataset.monster = card.monster;
    el.dataset.reason = card.reason;
    el.dataset.variant = card.variant;
    el.dataset.cell = String(faceCellOf(card));
    el.style.left = `${rect.x}px`;
    el.style.top = `${rect.y}px`;
    el.style.width = `${rect.width}px`;
    el.style.height = `${rect.height}px`;
    // Backing store at device pixels, so the browser does not resample the canvas a second time (a blurry CSS stretch).
    const dpr = Math.max(1, doc.defaultView?.devicePixelRatio ?? 1);
    const px = Math.max(1, Math.round(rect.width * dpr));
    const sized = slot.canvas.width !== px || slot.canvas.height !== px;
    if (sized) {
      slot.canvas.width = px;
      slot.canvas.height = px;
    }
    const key = `${faceCellOf(card)}:${source === null || source === undefined ? "v" : "a"}`;
    if (sized || slot.drawn !== key || slot.monster !== card.monster) {
      drawCell(slot.canvas, faceCellOf(card), source);
      slot.drawn = key;
    }
    slot.monster = card.monster;
    if (!wasShown) {
      // Start from the off-screen (or transparent) state without a transition, then let the transition run.
      el.style.transition = "none";
      el.style.transform = awayTransform(slot, rect.width);
      el.style.opacity = "0";
      void el.offsetWidth;
    }
    el.style.transition = transition();
    el.style.transform = "none";
    el.style.opacity = "1";
    el.dataset.state = "shown";
    slot.shown = true;
  }

  function hide(slot: Slot, viewport: CanvasSize): void {
    if (!slot.shown) return;
    slot.shown = false;
    slot.el.style.transition = transition();
    slot.el.style.transform = awayTransform(slot, faceCardSize(viewport).width);
    slot.el.style.opacity = "0";
    slot.el.dataset.state = "hidden";
  }

  return {
    element,
    cards: slots.map((s) => s.el),
    update(cards, viewport, source) {
      const wanted = cards.slice(0, SLOTS);
      const used = new Set<Slot>();
      const assigned: Array<{ card: FaceCard; slot: Slot }> = [];
      // A monster keeps its slot (shown, or still sliding out); the rest take a free slot.
      for (const card of wanted) {
        const same = slots.find((s) => !used.has(s) && s.monster === card.monster);
        if (same !== undefined) {
          used.add(same);
          assigned.push({ card, slot: same });
        }
      }
      for (const card of wanted) {
        if (assigned.some((a) => a.card === card)) continue;
        const free = slots.find((s) => !used.has(s) && !s.shown) ?? slots.find((s) => !used.has(s));
        if (free === undefined) continue;
        used.add(free);
        assigned.push({ card, slot: free });
      }
      for (const s of slots) if (!used.has(s)) hide(s, viewport);
      for (const a of assigned) show(a.slot, a.card, viewport, source);
    },
    setReduceMotion(on) {
      still = on;
      element.classList.toggle("reduce-motion", on);
      for (const s of slots) {
        s.el.style.transition = transition();
        if (on && !s.shown) s.el.style.transform = "none";
      }
    },
    dispose() {
      for (const s of slots) s.el.remove();
      if (existing === undefined || existing === null) element.remove();
    },
  };
}
