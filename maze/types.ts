// Data types for maze-core. Pure type definitions, no runtime code.

export type Bbox = { south: number; west: number; north: number; east: number };

export type OsmNode = { id: number; lat?: number; lon?: number };
export type OsmWay = { id: number; nodes: number[]; tags: Record<string, string> };
export type OsmExtract = { nodes: OsmNode[]; ways: OsmWay[] };

export type Preset = {
  shortName: string;
  bbox: Bbox;
  extract: OsmExtract;
};

export type GeneratorOptions = {
  deadEndThreshold: number; // metres, default 40
  mergeDistance: number; // metres, default 8
  treatSpacing: number; // metres, default 12
  minJunctions: number; // default 20
  powerUpCount: number; // default 4
};

export type Junction = { id: number; x: number; y: number };

export type Corridor = {
  id: string;
  from: number; // lower Junction_ID
  to: number; // higher Junction_ID (or same for a loop)
  length: number; // metres, rounded to 0.001
  polyline: [number, number][]; // Local_Plane, from -> to, at least 2 points
};

export type Treat = { corridorId: string; distance: number };
export type PowerUp = { junctionId: number };

export type PortalSide = "north" | "east" | "south" | "west";
/** A wrap link between two boundary junctions on any two sides (opposite or adjacent); `from < to`. */
export type Portal = { from: number; to: number; fromSide: PortalSide; toSide: PortalSide };
/** An Edge_End that found no partner; the renderer draws a barrier there. */
export type EndCap = { junctionId: number; side: PortalSide };

export type Maze = {
  generatorVersion: string;
  attribution: string;
  neighbourhoodId: string;
  seed: number;
  bbox: Bbox;
  origin: { lat: number; lon: number }; // Bbox centre
  junctions: Junction[];
  corridors: Corridor[];
  treats: Treat[];
  powerUps: PowerUp[];
  puppyStart: number; // Junction_ID
  den: number; // Junction_ID
  /** Wrap links; absent means none. Never an empty array. */
  portals?: Portal[];
  /** Unpaired Edge_Ends; absent means none. Never an empty array. Written after `portals`. */
  endCaps?: EndCap[];
};

export type GenerationReport = {
  waysKept: number;
  waysExcluded: number;
  /** Edge_Ends (portal candidates): 2 * portalLinks + endCaps. */
  edgeEnds?: number;
  portalLinks?: number;
  endCaps?: number;
  /** Carriageway pairs collapsed in the settle stage. */
  carriagewayPairs?: number;
  /** Junctions removed by the close-junction merge in the settle stage. */
  junctionsMerged?: number;
};
