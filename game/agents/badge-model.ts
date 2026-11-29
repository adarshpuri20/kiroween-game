// Pure badge text and style for the Agents badge. No DOM, no I/O.

/** Where one applied plan came from (same union as Source in design.md). */
export type BadgeSource = "server" | "local";

export type BadgeView = {
  text: "Agents: MCP" | "Agents: local";
  tone: "green" | "amber";
  label: string;
};

export const BADGE_LABEL_MCP = "Agents: MCP, monsters plan through the server";
export const BADGE_LABEL_LOCAL = "Agents: local, monsters plan in the browser";

/**
 * "Agents: MCP" (green) only when the URL is set and every released monster's source is
 * `server`. The released list is the non-null entries; an empty list or an all-null list
 * (no Beat applied yet) gives "Agents: local" (amber). A null entry for a released monster
 * cannot be told apart from an unreleased one here, so only non-null entries are checked
 * and at least one must exist.
 */
export function badgeView(args: {
  urlSet: boolean;
  sources: readonly (BadgeSource | null)[];
  /** The server answered the boot warm-up; counts as MCP only while no monster has been released. */
  warm?: boolean;
}): BadgeView {
  const released = args.sources.filter((s): s is BadgeSource => s !== null);
  const mcp =
    args.urlSet &&
    (released.length > 0 ? released.every((s) => s === "server") : args.warm === true);
  return mcp
    ? { text: "Agents: MCP", tone: "green", label: BADGE_LABEL_MCP }
    : { text: "Agents: local", tone: "amber", label: BADGE_LABEL_LOCAL };
}
