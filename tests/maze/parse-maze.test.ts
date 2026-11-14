import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { parseMaze } from "../../maze/parse-maze";
import { serializeMaze } from "../../maze/serialize";
import { GASLAMP_PRESET } from "./support/gaslamp";

const built = generateMaze(GASLAMP_PRESET, 0);
if (!built.ok) throw new Error("Gaslamp build failed");
const text = serializeMaze(built.value);

/** Parses the valid text, applies `edit`, and returns the parse result of the edited JSON. */
function parseEdited(edit: (o: Record<string, any>) => void) {
  const o = JSON.parse(text) as Record<string, any>;
  edit(o);
  return parseMaze(JSON.stringify(o));
}

function expectFail(r: ReturnType<typeof parseMaze>, field: string) {
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error.field).toBe(field);
}

describe("parseMaze", () => {
  it("accepts a serialised Maze", () => {
    expect(parseMaze(text).ok).toBe(true);
  });

  it("rejects invalid JSON with field (json)", () => {
    expectFail(parseMaze("{not json"), "(json)");
  });

  it("rejects a missing field and names it", () => {
    expectFail(parseEdited((o) => delete o.den), "den");
  });

  it("rejects a wrong attribution", () => {
    expectFail(parseEdited((o) => (o.attribution = "someone else")), "attribution");
  });

  it("rejects a bad Neighbourhood_ID", () => {
    expectFail(parseEdited((o) => (o.neighbourhoodId = "gaslamp:1:2:3:4")), "neighbourhoodId");
  });

  it("rejects a dangling Treat corridor reference with the field path", () => {
    expectFail(parseEdited((o) => (o.treats[4].corridorId = "no-such-corridor")), "treats[4].corridorId");
  });

  it("rejects a dangling Corridor junction reference", () => {
    expectFail(parseEdited((o) => (o.corridors[2].to = -999)), "corridors[2].to");
  });

  it("rejects a dangling puppyStart", () => {
    expectFail(parseEdited((o) => (o.puppyStart = -999)), "puppyStart");
  });

  it("rejects an out-of-range seed", () => {
    expectFail(parseEdited((o) => (o.seed = -1)), "seed");
  });
});
