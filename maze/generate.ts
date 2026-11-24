// Pipeline orchestration: Preset + Seed -> Maze (design.md, Pipeline functions).
// Pure: no throw, no randomness, no clock, no I/O. The Seed is only copied into the Maze.

import { assignCorridorIds } from './corridor-ids';
import { largestComponent } from './components';
import { clipWays } from './clip';
import type { GenerateError, Result } from './errors';
import { buildGraph } from './graph-build';
import type { Pt } from './graph-types';
import { neighbourhoodId } from './neighbourhood-id';
import { annotateDirections } from './oneway';
import { ATTRIBUTION, GENERATOR_VERSION, resolveOptions, validateSeed } from './options';
import { boundaryPredicate, findPortalsDetailed } from './portals';
import { placePowerUps } from './power-ups';
import { makeProjection, round2 } from './projection';
import { selectWays } from './select-ways';
import { shadowedCorridors } from './shadow';
import { settleGraph, type SettleStats } from './settle';
import { simplify } from './simplify';
import { chooseStartAndDen } from './start-den';
import { placeTreats } from './treats';
import type { GenerationReport, GeneratorOptions, Junction, Maze, OsmNode, Preset } from './types';

type Detailed = { result: Result<Maze, GenerateError>; report: GenerationReport };

function tooSmall(
  junctionCount: number,
  opts: GeneratorOptions,
): Result<Maze, GenerateError> {
  return {
    ok: false,
    error: {
      kind: 'maze-too-small',
      junctionCount,
      minJunctions: opts.minJunctions,
      powerUpCount: opts.powerUpCount,
    },
  };
}

/** Generates a Maze and reports how many ways were kept and excluded. */
export function generateMazeDetailed(
  preset: Preset,
  seed: unknown,
  options?: Partial<GeneratorOptions>,
): Detailed {
  const seedCheck = validateSeed(seed);
  if (!seedCheck.ok) {
    return { result: seedCheck, report: { waysKept: 0, waysExcluded: 0 } };
  }
  const opts = resolveOptions(options);
  const { bbox, extract } = preset;

  const selection = selectWays(extract.ways);
  const report: GenerationReport = {
    waysKept: selection.waysKept,
    waysExcluded: selection.waysExcluded,
  };

  const segments = clipWays(selection.kept, extract.nodes, bbox);
  const projection = makeProjection(bbox);

  // Project every node used by a segment (first occurrence of an ID wins, as in clipWays).
  const byId = new Map<number, OsmNode>();
  for (const n of extract.nodes) if (!byId.has(n.id)) byId.set(n.id, n);
  const pos = new Map<number, Pt>();
  for (const s of segments) {
    for (const id of s.nodeIds) {
      const n = byId.get(id);
      if (n !== undefined && !pos.has(id) && n.lat !== undefined && n.lon !== undefined) {
        pos.set(id, projection.project(n.lat, n.lon));
      }
    }
  }

  const annotated = annotateDirections(buildGraph(segments, pos), selection.kept);
  const keepStart = boundaryPredicate(bbox);
  const stats: SettleStats = { junctionsMerged: 0, carriagewayPairs: 0 };
  const settled = settleGraph(simplify(annotated, opts, keepStart), opts, keepStart, stats);
  report.junctionsMerged = stats.junctionsMerged;
  report.carriagewayPairs = stats.carriagewayPairs;
  const graph = largestComponent(settled);

  const junctionCount = graph.junctions.size;
  if (junctionCount < opts.minJunctions || junctionCount < opts.powerUpCount + 2) {
    return { result: tooSmall(junctionCount, opts), report };
  }

  const startDen = chooseStartAndDen(graph);
  if (startDen === null) return { result: tooSmall(junctionCount, opts), report };

  const corridors = assignCorridorIds(graph.corridors);
  // Portals are chosen first (Forest, 2026-11-18): ends exclude only Puppy_Start and Den, and
  // power-ups then avoid portal ends.
  const { portals, endCaps } = findPortalsDetailed(
    graph,
    bbox,
    new Set([startDen.puppyStart, startDen.den]),
  );
  report.portalLinks = portals.length;
  report.endCaps = endCaps.length;
  report.edgeEnds = portals.length * 2 + endCaps.length;
  const portalEnds = new Set<number>(portals.flatMap((p) => [p.from, p.to]));
  const powerUps = placePowerUps(
    graph,
    startDen.puppyStart,
    startDen.den,
    opts.powerUpCount,
    portalEnds,
  );
  // Portal ends are not candidates (Requirement 29); too few left means Maze_Too_Small.
  if (powerUps.length < opts.powerUpCount) return { result: tooSmall(junctionCount, opts), report };
  const treats = placeTreats(corridors, opts.treatSpacing, shadowedCorridors(corridors));

  const junctions: Junction[] = [...graph.junctions.values()]
    .sort((p, q) => p.id - q.id)
    .map((j) => ({ id: j.id, x: round2(j.x), y: round2(j.y) }));

  const maze: Maze = {
    generatorVersion: GENERATOR_VERSION,
    attribution: ATTRIBUTION,
    neighbourhoodId: neighbourhoodId(preset.shortName, bbox),
    seed: seedCheck.value,
    bbox: { ...bbox },
    origin: { ...projection.origin },
    junctions,
    corridors,
    treats,
    powerUps,
    puppyStart: startDen.puppyStart,
    den: startDen.den,
  };
  // The key is only set when non-empty; serialiser and parser carry it (task 8.5).
  if (portals.length > 0) maze.portals = portals;
  if (endCaps.length > 0) maze.endCaps = endCaps;
  return { result: { ok: true, value: maze }, report };
}

/** Generates a Maze from a Preset and a Seed. Errors are values; nothing is thrown. */
export function generateMaze(
  preset: Preset,
  seed: unknown,
  options?: Partial<GeneratorOptions>,
): Result<Maze, GenerateError> {
  return generateMazeDetailed(preset, seed, options).result;
}
