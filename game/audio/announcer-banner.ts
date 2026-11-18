// HUD banner for the announcer (S.4). HTML over the canvas at the top of the stage, below the HUD rows. The centre is
// left to the "Respawning in N" text and the result panel, so nothing overlaps (P3 clarity rule). The two lines the
// result panel already says (game over, stage clear) are not shown here; they also hide a banner still on screen.
import { ANNOUNCER_EVENT, ANNOUNCER_LINES } from "./announcer";
import type { AnnouncerSettings } from "../settings/announcer-settings";

export const BANNER_MS = 2200;
/** Lines the centred result panel already shows as its title. */
export const PANEL_LINES: readonly string[] = [ANNOUNCER_LINES.gameOver, ANNOUNCER_LINES.stageClear];

type BannerEl = { textContent: string | null; hidden: boolean | string };
type EventSource = { addEventListener(type: string, l: (e: Event) => void): void; removeEventListener(type: string, l: (e: Event) => void): void };
type InputLike = { checked: boolean; addEventListener(type: string, l: () => void): void };
export type BannerDeps = {
  el: BannerEl | null;
  source: EventSource | null;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
};

/** Shows each "announcer-line" briefly. Returns a stop function. */
export function bindAnnouncerBanner(deps: BannerDeps): () => void {
  const { el, source } = deps;
  if (!el || !source) return () => undefined;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let timer: unknown = null;
  const hide = (): void => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    el.hidden = true;
    el.textContent = "";
  };
  hide();
  const onLine = (e: Event): void => {
    const line = String((e as CustomEvent).detail ?? "");
    if (line === "" || PANEL_LINES.includes(line)) {
      hide();
      return;
    }
    hide();
    el.textContent = line;
    el.hidden = false;
    timer = setTimer(hide, BANNER_MS);
  };
  source.addEventListener(ANNOUNCER_EVENT, onLine);
  return () => {
    source.removeEventListener(ANNOUNCER_EVENT, onLine);
    hide();
  };
}

/** Keeps the "Announcer" checkbox (#announcer-on) in step with the saved setting. */
export function bindAnnouncerToggle(doc: { getElementById(id: string): unknown }, settings: AnnouncerSettings): () => void {
  const toggle = doc.getElementById("announcer-on") as InputLike | null;
  const apply = (): void => {
    if (toggle && toggle.checked !== settings.isOn()) toggle.checked = settings.isOn();
  };
  toggle?.addEventListener("change", () => settings.setOn(toggle.checked === true));
  apply();
  return settings.subscribe(apply);
}
