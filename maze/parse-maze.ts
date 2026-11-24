import type { ParseError, Result } from "./errors";
import { ATTRIBUTION, validateSeed } from "./options";
import { isValidShortName } from "./preset";
import type { Bbox, Corridor, EndCap, Junction, Maze, Portal, PowerUp, Treat } from "./types";

type Obj = Record<string, unknown>;
type Fail = ParseError;

const NUM = String.raw`-?\d+\.\d{5}`;
const ID_PATTERN = new RegExp(`^([^:]*):${NUM}:${NUM}:${NUM}:${NUM}$`);

const fail = (field: string, message: string): Fail => ({ kind: "parse", field, message });
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isPoint = (v: unknown): boolean => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);

/** Checks that `v` is an object whose listed keys pass their checks; returns the first failure. */
function checkObj(v: unknown, path: string, spec: [string, (x: unknown) => boolean, string][]): Fail | null {
  if (!isObj(v)) return fail(path, "must be an object");
  for (const [key, ok, what] of spec) {
    const field = path === "" ? key : `${path}.${key}`;
    if (!(key in v)) return fail(field, "is missing");
    if (!ok(v[key])) return fail(field, `must be ${what}`);
  }
  return null;
}

function checkArray(
  v: unknown,
  path: string,
  spec: [string, (x: unknown) => boolean, string][],
): Fail | null {
  if (!Array.isArray(v)) return fail(path, "must be an array");
  for (let i = 0; i < v.length; i++) {
    const err = checkObj(v[i], `${path}[${i}]`, spec);
    if (err) return err;
  }
  return null;
}

const str = (x: unknown) => typeof x === "string";

/** Required fields and their types, in Maze key order. */
function checkShape(m: unknown): Fail | null {
  const top = checkObj(m, "", [
    ["generatorVersion", str, "a string"],
    ["attribution", str, "a string"],
    ["neighbourhoodId", str, "a string"],
    ["seed", isInt, "an integer"],
    ["bbox", isObj, "an object"],
    ["origin", isObj, "an object"],
    ["junctions", Array.isArray, "an array"],
    ["corridors", Array.isArray, "an array"],
    ["treats", Array.isArray, "an array"],
    ["powerUps", Array.isArray, "an array"],
    ["puppyStart", isInt, "an integer"],
    ["den", isInt, "an integer"],
  ]);
  if (top) return top;
  const o = m as Obj;
  const seed = validateSeed(o.seed);
  if (!seed.ok) return fail("seed", "must be an integer from 0 to 4294967295");
  return (
    checkObj(o.bbox, "bbox", ["south", "west", "north", "east"].map((k) => [k, isNum, "a number"] as [string, typeof isNum, string])) ??
    checkObj(o.origin, "origin", [["lat", isNum, "a number"], ["lon", isNum, "a number"]]) ??
    checkArray(o.junctions, "junctions", [["id", isInt, "an integer"], ["x", isNum, "a number"], ["y", isNum, "a number"]]) ??
    checkArray(o.corridors, "corridors", [
      ["id", str, "a string"],
      ["from", isInt, "an integer"],
      ["to", isInt, "an integer"],
      ["length", isNum, "a number"],
      ["polyline", (p) => Array.isArray(p) && p.every(isPoint), "an array of [x, y] number pairs"],
    ]) ??
    checkArray(o.treats, "treats", [["corridorId", str, "a string"], ["distance", isNum, "a number"]]) ??
    checkArray(o.powerUps, "powerUps", [["junctionId", isInt, "an integer"]])
  );
}

function checkNeighbourhoodId(id: string): Fail | null {
  const match = ID_PATTERN.exec(id);
  if (!match || !isValidShortName(match[1])) {
    return fail("neighbourhoodId", `"${id}" does not match {shortName}:{south}:{west}:{north}:{east} with 5 decimals`);
  }
  return null;
}

function checkReferences(m: Maze): Fail | null {
  const junctionIds = new Set(m.junctions.map((j) => j.id));
  const corridorIds = new Set(m.corridors.map((c) => c.id));
  for (const [i, c] of m.corridors.entries()) {
    if (!junctionIds.has(c.from)) return fail(`corridors[${i}].from`, `references nonexistent junction ${c.from}`);
    if (!junctionIds.has(c.to)) return fail(`corridors[${i}].to`, `references nonexistent junction ${c.to}`);
  }
  if (!junctionIds.has(m.puppyStart)) return fail("puppyStart", `references nonexistent junction ${m.puppyStart}`);
  if (!junctionIds.has(m.den)) return fail("den", `references nonexistent junction ${m.den}`);
  for (const [i, p] of m.powerUps.entries()) {
    const id = p.junctionId;
    if (!junctionIds.has(id)) return fail(`powerUps[${i}].junctionId`, `references nonexistent junction ${id}`);
  }
  for (const [i, t] of m.treats.entries()) {
    const id = t.corridorId;
    if (!corridorIds.has(id)) return fail(`treats[${i}].corridorId`, `references nonexistent corridor "${id}"`);
  }
  return null;
}

const SIDES = ["north", "east", "south", "west"];

/** Validates the optional `portals` field. Sides may be opposite or adjacent. Returns the first failure. */
function checkPortals(v: unknown, junctionIds: Set<number>): Fail | null {
  if (v === undefined) return null;
  if (!Array.isArray(v)) return fail("portals", "must be an array");
  const used = new Set<number>();
  for (const [i, p] of v.entries()) {
    const path = `portals[${i}]`;
    const shape = checkObj(p, path, [
      ["from", isInt, "an integer"],
      ["to", isInt, "an integer"],
      ["fromSide", (s) => SIDES.includes(s as string), "one of north, east, south, west"],
      ["toSide", (s) => SIDES.includes(s as string), "one of north, east, south, west"],
    ]);
    if (shape) return shape;
    const q = p as { from: number; to: number; fromSide: string; toSide: string };
    if (q.from >= q.to) return fail(`${path}.to`, "must be greater than from");
    if (!junctionIds.has(q.from)) return fail(`${path}.from`, `references nonexistent junction ${q.from}`);
    if (!junctionIds.has(q.to)) return fail(`${path}.to`, `references nonexistent junction ${q.to}`);
    if (used.has(q.from)) return fail(`${path}.from`, `junction ${q.from} is already in another portal`);
    if (used.has(q.to)) return fail(`${path}.to`, `junction ${q.to} is already in another portal`);
    used.add(q.from);
    used.add(q.to);
  }
  return null;
}

/** Validates the optional `endCaps` field: junction exists, valid side, not a portal end, no repeats. */
function checkEndCaps(v: unknown, junctionIds: Set<number>, portals: Portal[]): Fail | null {
  if (v === undefined) return null;
  if (!Array.isArray(v)) return fail("endCaps", "must be an array");
  const portalEnds = new Set<number>(portals.flatMap((p) => [p.from, p.to]));
  const seen = new Set<number>();
  for (const [i, c] of v.entries()) {
    const path = `endCaps[${i}]`;
    const shape = checkObj(c, path, [
      ["junctionId", isInt, "an integer"],
      ["side", (s) => SIDES.includes(s as string), "one of north, east, south, west"],
    ]);
    if (shape) return shape;
    const id = (c as { junctionId: number }).junctionId;
    if (!junctionIds.has(id)) return fail(`${path}.junctionId`, `references nonexistent junction ${id}`);
    if (portalEnds.has(id)) return fail(`${path}.junctionId`, `junction ${id} is already a portal end`);
    if (seen.has(id)) return fail(`${path}.junctionId`, `junction ${id} is already an end cap`);
    seen.add(id);
  }
  return null;
}

/** Rebuilds the Maze with the canonical key order, copying every nested value. */
function build(o: Obj): Maze {
  const b = o.bbox as Bbox;
  const org = o.origin as Maze["origin"];
  const maze: Maze = {
    generatorVersion: o.generatorVersion as string,
    attribution: o.attribution as string,
    neighbourhoodId: o.neighbourhoodId as string,
    seed: o.seed as number,
    bbox: { south: b.south, west: b.west, north: b.north, east: b.east },
    origin: { lat: org.lat, lon: org.lon },
    junctions: (o.junctions as Junction[]).map((j) => ({ id: j.id, x: j.x, y: j.y })),
    corridors: (o.corridors as Corridor[]).map((c) => ({
      id: c.id,
      from: c.from,
      to: c.to,
      length: c.length,
      polyline: c.polyline.map((p): [number, number] => [p[0], p[1]]),
    })),
    treats: (o.treats as Treat[]).map((t) => ({ corridorId: t.corridorId, distance: t.distance })),
    powerUps: (o.powerUps as PowerUp[]).map((p) => ({ junctionId: p.junctionId })),
    puppyStart: o.puppyStart as number,
    den: o.den as number,
  };
  return maze;
}

/** Copies already-validated portals onto the maze (absent when empty). */
function withPortals(maze: Maze, portals: Portal[]): Maze {
  if (portals.length > 0) {
    maze.portals = portals.map((p) => ({ from: p.from, to: p.to, fromSide: p.fromSide, toSide: p.toSide }));
  }
  return maze;
}

/** Parses Maze JSON text. Never throws; validation order follows Requirement 12. */
export function parseMaze(text: string): Result<Maze, ParseError> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: fail("(json)", e instanceof Error ? e.message : "invalid JSON") };
  }
  const shapeErr = checkShape(raw);
  if (shapeErr) return { ok: false, error: shapeErr };
  const o = raw as Obj;
  if (o.attribution !== ATTRIBUTION) {
    return { ok: false, error: fail("attribution", `must be "${ATTRIBUTION}"`) };
  }
  const idErr = checkNeighbourhoodId(o.neighbourhoodId as string);
  if (idErr) return { ok: false, error: idErr };
  const corridors = o.corridors as Corridor[];
  for (const [i, c] of corridors.entries()) {
    if (c.polyline.length < 2) {
      return { ok: false, error: fail(`corridors[${i}].polyline`, "must have at least 2 points") };
    }
  }
  const maze = build(o);
  const refErr = checkReferences(maze);
  if (refErr) return { ok: false, error: refErr };
  const portalErr = checkPortals(o.portals, new Set(maze.junctions.map((j) => j.id)));
  if (portalErr) return { ok: false, error: portalErr };
  const portals = (o.portals ?? []) as Portal[];
  const capErr = checkEndCaps(o.endCaps, new Set(maze.junctions.map((j) => j.id)), portals);
  if (capErr) return { ok: false, error: capErr };
  withPortals(maze, portals);
  const caps = (o.endCaps ?? []) as EndCap[];
  if (caps.length > 0) maze.endCaps = caps.map((c) => ({ junctionId: c.junctionId, side: c.side }));
  return { ok: true, value: maze };
}
