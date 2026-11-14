// Fixed Intent templates, at most 40 characters including the label.
import { NO_LABEL } from "./labels";
import type { IntentKind } from "./monster-types";

export const MAX_INTENT_LENGTH = 40;

const PREFIX: Record<"following" | "cutting" | "blocking", string> = {
  following: "tracking scent to ",
  cutting: "cutting you off at ",
  blocking: "blocking the way at ",
};

const FIXED: Record<"wandering" | "charging" | "fleeing", string> = {
  wandering: "wandering the streets",
  charging: "charging at you",
  fleeing: "running away!",
};

/** Shortens a label to at most `max` characters: abbreviate, then truncate with an ellipsis. */
export function shortenLabel(label: string, max: number): string {
  if (label.length <= max) return label;
  const abbreviated = label.replace(/\bStreet\b/g, "St").replace(/\bAvenue\b/g, "Ave");
  if (abbreviated.length <= max) return abbreviated;
  if (max <= 0) return "";
  return abbreviated.slice(0, max - 1).trimEnd() + "\u2026";
}

/** Renders the Intent text for a kind. `label` is used by following, cutting and blocking only. */
export function renderIntent(kind: IntentKind, label?: string | null): string {
  if (kind === "wandering" || kind === "charging" || kind === "fleeing") return FIXED[kind];
  const prefix = PREFIX[kind];
  const text = label === undefined || label === null || label.trim() === "" ? NO_LABEL : label;
  return prefix + shortenLabel(text, MAX_INTENT_LENGTH - prefix.length);
}
