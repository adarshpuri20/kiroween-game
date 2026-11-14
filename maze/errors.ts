// Error types and the Result type. Errors are values, never thrown.

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type PresetError = {
  kind: "preset";
  cause: "missing" | "unreadable" | "unparseable" | "invalid-bbox" | "invalid-short-name";
  detail: string; // names the field or the path
};

export type InvalidSeedError = { kind: "invalid-seed"; received: unknown };

export type MazeTooSmallError = {
  kind: "maze-too-small";
  junctionCount: number;
  minJunctions: number;
  powerUpCount: number; // the count needs powerUpCount + 2 Junctions
};

export type ParseError = {
  kind: "parse";
  field: string; // e.g. "neighbourhoodId", "corridors[3].from", "(json)"
  message: string;
};

export type GenerateError = InvalidSeedError | MazeTooSmallError;
