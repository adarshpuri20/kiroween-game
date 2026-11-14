import fc from "fast-check";

/** Highway values the generator keeps (Requirement 3). */
export const KEPT_HIGHWAYS = [
  "residential",
  "tertiary",
  "secondary",
  "primary",
  "unclassified",
  "living_street",
  "pedestrian",
] as const;

type Tags = Record<string, string>;

const highwayPart: fc.Arbitrary<Tags> = fc.oneof(
  // Mostly kept highways, so many extracts keep enough of the grid.
  { weight: 60, arbitrary: fc.constantFrom(...KEPT_HIGHWAYS).map((h): Tags => ({ highway: h })) },
  // service with a name (kept)
  {
    weight: 4,
    arbitrary: fc.constantFrom("Alley", "Court", "Mews").map((n): Tags => ({ highway: "service", name: n })),
  },
  // service without a name, or with an empty name (excluded)
  { weight: 3, arbitrary: fc.constantFrom<Tags>({ highway: "service" }, { highway: "service", name: "" }) },
  { weight: 1, arbitrary: fc.constant<Tags>({ highway: "motorway" }) },
  { weight: 1, arbitrary: fc.constantFrom<Tags>({}, { name: "No highway tag" }) },
  {
    weight: 2,
    arbitrary: fc.constantFrom("footway", "path", "cycleway", "steps", "track", "").map((h): Tags => ({ highway: h })),
  },
);

const accessPart: fc.Arbitrary<Tags> = fc.oneof(
  { weight: 24, arbitrary: fc.constant<Tags>({}) },
  { weight: 1, arbitrary: fc.constant<Tags>({ access: "private" }) },
  { weight: 1, arbitrary: fc.constant<Tags>({ access: "no" }) },
  { weight: 2, arbitrary: fc.constantFrom("yes", "permissive", "customers").map((a): Tags => ({ access: a })) },
);

const areaPart: fc.Arbitrary<Tags> = fc.oneof(
  { weight: 28, arbitrary: fc.constant<Tags>({}) },
  { weight: 1, arbitrary: fc.constant<Tags>({ area: "yes" }) },
  { weight: 1, arbitrary: fc.constant<Tags>({ area: "no" }) },
);

const onewayPart: fc.Arbitrary<Tags> = fc.oneof(
  { weight: 4, arbitrary: fc.constant<Tags>({}) },
  { weight: 1, arbitrary: fc.constantFrom("yes", "-1", "no").map((o): Tags => ({ oneway: o })) },
);

/** Tag sets for one way: kept and excluded highways, access, area and oneway variety. */
export const tagsArb: fc.Arbitrary<Tags> = fc
  .tuple(highwayPart, accessPart, areaPart, onewayPart)
  .map(([h, a, ar, o]) => ({ ...h, ...a, ...ar, ...o }));
