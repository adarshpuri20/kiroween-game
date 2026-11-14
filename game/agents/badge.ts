// The Agents badge element. A plain span: no role="status", so it stays out of the live region.
import type { BadgeView } from "./badge-model";

export const BADGE_ID = "agents-badge";
export const BADGE_CLASS = "agents-badge";

export type Badge = { element: HTMLSpanElement; update(view: BadgeView): void };

export function createBadge(doc: Document): Badge {
  const element = doc.createElement("span");
  element.id = BADGE_ID;
  element.className = BADGE_CLASS;
  const badge: Badge = {
    element,
    update(view) {
      element.textContent = view.text;
      element.className = `${BADGE_CLASS} ${BADGE_CLASS}--${view.tone}`;
      element.setAttribute("aria-label", view.label);
    },
  };
  badge.update({ text: "Agents: local", tone: "amber", label: "Agents: local, monsters plan in the browser" });
  return badge;
}
