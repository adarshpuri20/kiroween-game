import fc from "fast-check";
import { makeProjection } from "../../../maze/projection";
import type { Bbox, OsmExtract, OsmNode, OsmWay, Preset } from "../../../maze/types";
import { tagsArb } from "./synthetic-tags";

/** The Gaslamp Bbox (same values as maze/presets/gaslamp.json). */
export const SYNTHETIC_BBOX: Bbox = { south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 };

type Tags = Record<string, string>;
export type SpurGroup = "under" | "at" | "over";

/** What a sample contains, so tests can check feature coverage (Requirement 14). */
export type SyntheticMeta = {
  gridWidth: number;
  gridHeight: number;
  spurs: { wayId: number; lengthM: number; group: SpurGroup }[];
  /** Way IDs of short ways that join a near-duplicate node (1 to 7 m from a grid node). */
  nearDuplicateWayIds: number[];
  /** Way IDs of ways that cross a grid segment without a shared node. */
  crossingWayIds: number[];
  /** IDs of nodes whose lat or lon was removed or set to NaN. */
  defectiveNodeIds: number[];
  /** Number of node references that have no matching node. */
  danglingRefs: number;
};

export type SyntheticSample = { extract: OsmExtract; meta: SyntheticMeta };

const MAX_SIDE = 8;
const SEGMENTS_PER_DIRECTION = MAX_SIDE * (MAX_SIDE - 1); // 56
const DIRS = 8;

const keepArb = fc.oneof(
  { weight: 9, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constant(false) },
);

const sideArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 5, max: MAX_SIDE }) },
  { weight: 1, arbitrary: fc.integer({ min: 2, max: MAX_SIDE }) },
);

const spacingArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 30, max: 65 }) },
  { weight: 1, arbitrary: fc.integer({ min: 25, max: 120 }) },
);

const spurArb = fc.record({
  from: fc.nat(MAX_SIDE * MAX_SIDE),
  dir: fc.nat(DIRS - 1),
  tags: tagsArb,
  len: fc.oneof(
    fc.record({ group: fc.constant<SpurGroup>("under"), m: fc.integer({ min: 10, max: 39 }) }),
    fc.record({ group: fc.constant<SpurGroup>("at"), m: fc.constant(40) }),
    fc.record({ group: fc.constant<SpurGroup>("over"), m: fc.integer({ min: 41, max: 100 }) }),
  ),
});

const dupArb = fc.record({
  base: fc.nat(MAX_SIDE * MAX_SIDE),
  dir: fc.nat(DIRS - 1),
  distMm: fc.integer({ min: 1000, max: 7000 }),
  tags: tagsArb,
  tie: fc.boolean(),
  tieTags: tagsArb,
});

const crossArb = fc.record({
  seg: fc.nat(SEGMENTS_PER_DIRECTION),
  half: fc.integer({ min: 15, max: 40 }),
  tags: tagsArb,
});

const defectArb = fc.record({
  target: fc.nat(1000),
  kind: fc.constantFrom("noLat", "noLon", "nanLat", "nanLon", "noBoth"),
});

const danglingArb = fc.record({
  way: fc.nat(1000),
  pos: fc.nat(10),
  id: fc.integer({ min: 2_000_000_000, max: 2_100_000_000 }),
});

const planArb = fc.record({
  w: sideArb,
  h: sideArb,
  spacing: spacingArb,
  ox: fc.integer({ min: -330, max: 100 }), // some rows and columns end past a Bbox edge
  oy: fc.integer({ min: -330, max: 100 }),
  idBase: fc.integer({ min: 1, max: 1_000_000 }),
  idStride: fc.integer({ min: 1, max: 3 }),
  segs: fc.array(fc.record({ keep: keepArb, tags: tagsArb }), {
    minLength: 2 * SEGMENTS_PER_DIRECTION,
    maxLength: 2 * SEGMENTS_PER_DIRECTION,
  }),
  spurs: fc.array(spurArb, { maxLength: 6 }),
  dups: fc.array(dupArb, { maxLength: 5 }),
  crossings: fc.array(crossArb, { maxLength: 3 }),
  defects: fc.array(defectArb, { maxLength: 4 }),
  dangling: fc.array(danglingArb, { maxLength: 3 }),
});

type Plan = typeof planArb extends fc.Arbitrary<infer P> ? P : never;

/** Builds an unshuffled extract and its metadata from a plan. Pure; no randomness. */
function build(p: Plan): SyntheticSample {
  const proj = makeProjection(SYNTHETIC_BBOX);
  const nodes: OsmNode[] = [];
  const ways: OsmWay[] = [];
  const addNode = (id: number, x: number, y: number): number => {
    const { lat, lon } = proj.unproject(x, y);
    nodes.push({ id, lat, lon });
    return id;
  };
  let nextWay = p.idBase + 10_000;
  const addWay = (ns: number[], tags: Tags): number => {
    const id = nextWay++;
    ways.push({ id, nodes: ns, tags });
    return id;
  };
  const dir = (k: number): [number, number] => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
  const { w, h } = p;
  const gx = (c: number) => p.ox + c * p.spacing;
  const gy = (r: number) => p.oy + r * p.spacing;
  const gid = (k: number) => p.idBase + k * p.idStride;
  const cells = w * h;

  // 1. Grid nodes and segments (one way per segment, some removed).
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) addNode(gid(r * w + c), gx(c), gy(r));
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w - 1; c++) {
      const s = p.segs[r * (w - 1) + c];
      if (s?.keep) addWay([gid(r * w + c), gid(r * w + c + 1)], s.tags);
    }
  }
  for (let r = 0; r < h - 1; r++) {
    for (let c = 0; c < w; c++) {
      const s = p.segs[SEGMENTS_PER_DIRECTION + r * w + c];
      if (s?.keep) addWay([gid(r * w + c), gid((r + 1) * w + c)], s.tags);
    }
  }

  // 2. Dead-end spurs: under, at and over the 40 m default threshold.
  const spurs: SyntheticMeta["spurs"] = [];
  p.spurs.forEach((s, i) => {
    const k = s.from % cells;
    const [dx, dy] = dir(s.dir);
    const id = addNode(p.idBase + 1000 + i, gx(k % w) + dx * s.len.m, gy(Math.floor(k / w)) + dy * s.len.m);
    const wayId = addWay([gid(k), id], s.tags);
    spurs.push({ wayId, lengthM: s.len.m, group: s.len.group });
  });

  // 3. Near-duplicate nodes 1 to 7 m from a grid node, joined to a neighbour (and sometimes to the original).
  const nearDuplicateWayIds: number[] = [];
  p.dups.forEach((d, i) => {
    const k = d.base % cells;
    const c = k % w;
    const [dx, dy] = dir(d.dir);
    const m = d.distMm / 1000;
    const id = addNode(p.idBase + 2000 + i, gx(c) + dx * m, gy(Math.floor(k / w)) + dy * m);
    const neighbour = c < w - 1 ? k + 1 : k - 1;
    nearDuplicateWayIds.push(addWay([id, gid(neighbour)], d.tags));
    if (d.tie) nearDuplicateWayIds.push(addWay([id, gid(k)], d.tieTags));
  });

  // 4. Ways that cross a horizontal grid segment without a shared node.
  const crossingWayIds: number[] = [];
  const hCount = h * (w - 1);
  p.crossings.forEach((x, i) => {
    const k = x.seg % hCount;
    const mx = gx((k % (w - 1)) + 0.5);
    const my = gy(Math.floor(k / (w - 1)));
    const a = addNode(p.idBase + 3000 + 2 * i, mx, my - x.half);
    const b = addNode(p.idBase + 3001 + 2 * i, mx, my + x.half);
    crossingWayIds.push(addWay([a, b], x.tags));
  });

  // 5. Defects: missing or NaN coordinates, and dangling node references.
  const defectiveNodeIds: number[] = [];
  for (const d of p.defects) {
    const idx = d.target % nodes.length;
    const n = nodes[idx];
    if (!n) continue;
    const next: OsmNode = { id: n.id };
    if (d.kind === "noLon") next.lat = n.lat;
    else if (d.kind === "noLat") next.lon = n.lon;
    else if (d.kind === "nanLat") Object.assign(next, { lat: Number.NaN, lon: n.lon });
    else if (d.kind === "nanLon") Object.assign(next, { lat: n.lat, lon: Number.NaN });
    nodes[idx] = next;
    defectiveNodeIds.push(n.id);
  }
  let danglingRefs = 0;
  for (const d of p.dangling) {
    const way = ways[d.way % Math.max(ways.length, 1)];
    if (!way) continue;
    way.nodes.splice(d.pos % (way.nodes.length + 1), 0, d.id + danglingRefs);
    danglingRefs++;
  }

  return {
    extract: { nodes, ways },
    meta: { gridWidth: w, gridHeight: h, spurs, nearDuplicateWayIds, crossingWayIds, defectiveNodeIds, danglingRefs },
  };
}

/**
 * Synthetic extract with metadata. Built only from fast-check arbitraries and the inverse projection,
 * over the Gaslamp Bbox. `nodes` and `ways` are shuffled. No network, no Math.random.
 */
export const syntheticSampleArb: fc.Arbitrary<SyntheticSample> = planArb.map(build).chain((s) =>
  fc
    .tuple(
      fc.shuffledSubarray(s.extract.nodes, { minLength: s.extract.nodes.length, maxLength: s.extract.nodes.length }),
      fc.shuffledSubarray(s.extract.ways, { minLength: s.extract.ways.length, maxLength: s.extract.ways.length }),
    )
    .map(([nodes, ways]): SyntheticSample => ({ extract: { nodes, ways }, meta: s.meta })),
);

/** Synthetic_Extract_Arbitrary: just the OSM_Extract. */
export const syntheticExtractArb: fc.Arbitrary<OsmExtract> = syntheticSampleArb.map((s) => s.extract);

/** A Preset wrapping a synthetic extract (Short_Name `synthetic`, Gaslamp Bbox). */
export const syntheticPresetArb: fc.Arbitrary<Preset> = syntheticExtractArb.map((extract) => ({
  shortName: "synthetic",
  bbox: SYNTHETIC_BBOX,
  extract,
}));
