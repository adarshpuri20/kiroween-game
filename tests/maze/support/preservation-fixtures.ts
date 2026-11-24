// Fixed synthetic presets for the preservation tests (spec maze-dual-carriageway-and-wraps, task 2).
// Built from plain loops and the inverse projection: no randomness, no I/O.
//
// Both presets are non-bug inputs: no Carriageway_Pair (grid lines are 60 m or more apart), no junction
// pair under 12 m after the 8 m merge, and no unpaired Edge_End.
import { makeProjection } from "../../../maze/projection";
import type { Bbox, GeneratorOptions, OsmNode, OsmWay, Preset } from "../../../maze/types";
import { SYNTHETIC_BBOX } from "./synthetic-extract";

type Tags = Record<string, string>;
type Builder = {
  nodes: OsmNode[];
  ways: OsmWay[];
  node: (id: number, x: number, y: number) => number;
  way: (nodes: number[], tags?: Tags) => void;
};

function builder(bbox: Bbox): Builder {
  const proj = makeProjection(bbox);
  const nodes: OsmNode[] = [];
  const ways: OsmWay[] = [];
  let nextWay = 1000;
  return {
    nodes,
    ways,
    node(id, x, y) {
      const { lat, lon } = proj.unproject(x, y);
      nodes.push({ id, lat, lon });
      return id;
    },
    way(ns, tags = { highway: "residential" }) {
      ways.push({ id: nextWay++, nodes: ns, tags });
    },
  };
}

/** Grid of `size` x `size` nodes, ids 1.., origin `o`, spacing `s`; every `k`-th way is one-way. */
function grid(b: Builder, size: number, o: number, s: number): (r: number, c: number) => number {
  const id = (r: number, c: number) => 1 + r * size + c;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) b.node(id(r, c), o + c * s, o + r * s);
  let k = 0;
  const tags = (): Tags => {
    k++;
    if (k % 5 === 0) return { highway: "residential", oneway: "yes" };
    if (k % 7 === 0) return { highway: "residential", oneway: "-1" };
    return { highway: "residential" };
  };
  for (let r = 0; r < size; r++) for (let c = 0; c < size - 1; c++) b.way([id(r, c), id(r, c + 1)], tags());
  for (let r = 0; r < size - 1; r++) for (let c = 0; c < size; c++) b.way([id(r, c), id(r + 1, c)], tags());
  return id;
}

export type PreservationFixture = {
  name: string;
  preset: Preset;
  seed: number;
  options: Partial<GeneratorOptions>;
  /** File name of the golden text under tests/maze/fixtures/preservation/. */
  golden: string;
};

/**
 * Four by four grid, 60 m spacing. Spurs of 39, 40 and 41 m on the top row (one removed, two kept),
 * a 25 m spur on the bottom row (removed), a 60 m spur on the left (kept), and a node 5.7 m from a
 * grid node that carries a 56 m spur (the 8 m merge joins it to the grid node). Some ways are one-way.
 */
function gridSpurs(): PreservationFixture {
  const b = builder(SYNTHETIC_BBOX);
  const id = grid(b, 4, -90, 60);
  const spur = (nodeId: number, from: number, ex: number, ey: number) => {
    b.node(nodeId, ex, ey);
    b.way([from, nodeId]);
  };
  spur(100, id(3, 0), -90, 90 + 39);
  spur(101, id(3, 1), -30, 90 + 40);
  spur(102, id(3, 2), 30, 90 + 41);
  spur(103, id(0, 1), -30, -90 - 25);
  spur(104, id(1, 0), -90 - 60, -30);
  b.node(200, 94, 34); // 5.7 m from grid node (90, 30)
  b.node(201, 150, 34);
  b.way([200, 201]);
  return {
    name: "grid-spurs",
    preset: { shortName: "preservation-grid-spurs", bbox: SYNTHETIC_BBOX, extract: { nodes: b.nodes, ways: b.ways } },
    seed: 0,
    options: { minJunctions: 8, powerUpCount: 2, treatSpacing: 20 },
    golden: "grid-spurs.seed0.golden.json",
  };
}

/**
 * Five by five grid, 135 m spacing, outer ring 30 m inside the Bbox edge. A 20 m stub leaves the
 * middle node of each side towards the edge: each is under 40 m long and within 25 m of the edge,
 * so the boundary-stub exception keeps it, and the stubs pair up as wrap links.
 */
function boundaryStubs(): PreservationFixture {
  const b = builder(SYNTHETIC_BBOX);
  const id = grid(b, 5, -270, 135);
  b.node(100, -290, 0);
  b.way([id(2, 0), 100]);
  b.node(101, 290, 0);
  b.way([id(2, 4), 101]);
  b.node(102, 0, -290);
  b.way([id(0, 2), 102]);
  b.node(103, 0, 290);
  b.way([id(4, 2), 103]);
  return {
    name: "boundary-stubs",
    preset: { shortName: "preservation-boundary-stubs", bbox: SYNTHETIC_BBOX, extract: { nodes: b.nodes, ways: b.ways } },
    seed: 7,
    options: { minJunctions: 8, powerUpCount: 2, treatSpacing: 40 },
    golden: "boundary-stubs.seed7.golden.json",
  };
}

export function preservationFixtures(): PreservationFixture[] {
  return [gridSpurs(), boundaryStubs()];
}
