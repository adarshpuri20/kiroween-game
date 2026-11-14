# Requirements Document

## Introduction

The `maze-core` feature turns a preset real-world neighbourhood from OpenStreetMap into a connected maze graph that later specs can run a game on. The Maze_Generator works on any valid Preset_File. This feature ships one preset, Downtown San Diego (Gaslamp Quarter), which is the default stage. The feature covers a one-off fetch script that can fetch any small area, a cached attributed Gaslamp preset, a pure-function maze builder, treat and power-up placement, puppy start and den selection, deterministic JSON serialisation, and a stats script.

No step in this feature uses randomness. Every tie is broken by the smallest Junction identifier. The Seed is accepted, validated and stored in the Maze for later specs, and has no effect on any other part of the Maze.

Out of scope: rendering, input, game loop, monsters, MCP server, "type any address", hosting, and park or landmark data.

Defaults named in this document (40 m dead-end threshold, 8 m merge distance, 12 m treat spacing, 20 minimum junctions, 4 power-ups) are configurable defaults. Callers may override each one through the generator options.

## Glossary

- **Maze_Generator**: The pure-function module in `/maze` that converts an OSM_Extract into a Maze or a typed error.
- **Fetch_Script**: The one-off repository script that downloads OSM data from the Overpass API and writes the Preset_File. The Fetch_Script takes a `--name <Short_Name>` argument and a `--bbox <south,west,north,east>` argument, which default to the Gaslamp Short_Name and the Gaslamp Bbox.
- **Preset_File**: The cached, derived OSM data file stored in `/maze/presets/` that the Maze_Generator and tests read. The Preset_File holds the OSM_Extract, the Overpass query text, the Bbox, the fetch time, the attribution text, the ODbL notice and the Short_Name.
- **Short_Name**: The short text label of a preset, stored in the Preset_File, made of 1 to 32 characters from lowercase letters a to z, digits 0 to 9 and hyphen. The Short_Name of the Gaslamp preset is "gaslamp".
- **Neighbourhood_ID**: The stable text identifier of a preset neighbourhood, formatted as "{Short_Name}:{south}:{west}:{north}:{east}", where each of the four Bbox values is rounded to 5 decimal places and written in decimal notation with exactly 5 digits after the decimal point.
- **OSM_Extract**: The parsed OSM ways and nodes contained in a Preset_File.
- **Fetch_Time**: The timestamp recorded by the Fetch_Script in the Preset_File when the data was downloaded.
- **Maze**: The serialisable object holding junctions, corridors, treats, power-ups, puppy start, den, bbox, seed, Neighbourhood_ID, attribution string and generator version.
- **Kept_Way_Graph**: The graph whose nodes are the OSM nodes inside the Bbox that belong to kept ways, and whose edges are the consecutive node pairs of kept ways, cut at the Bbox edge.
- **Degree**: The number of edge ends incident to a node in the Kept_Way_Graph. An interior node of a way contributes 2, an end node of a way contributes 1, and a node used by several ways contributes the sum.
- **Junction**: A maze node created from an OSM node whose Degree is not 2.
- **Junction_ID**: The identifier of a Junction, equal to the OSM node ID of the Junction. A Junction produced by merging takes the smallest OSM node ID of the merged group.
- **Corridor**: A maze edge that connects two Junctions, collapses a chain of Degree-2 nodes, and keeps its polyline geometry and its length in metres. Every Corridor is walkable in both directions.
- **Corridor_ID**: The identifier of a Corridor, defined in Requirement 5.
- **Dead_End**: A Junction of Degree 1 together with the Corridors that lead from the Junction to the nearest Junction of Degree 3 or more.
- **Corridor_Way**: An OSM way whose `highway` tag is residential, tertiary, secondary, primary, unclassified, living_street, pedestrian, or service with a name, and whose `access` tag is neither private nor no.
- **Bbox**: The rectangular latitude/longitude area of a preset, stored as south, west, north and east values in decimal degrees. The Fetch_Script accepts a Bbox only when each side is at most 1,500 m long. The Gaslamp Bbox is roughly 600 m by 600 m near Fifth Ave and Market St.
- **Local_Plane**: The metric coordinate system in metres (x east, y north) measured from the Bbox centre.
- **Path_Length**: The distance in metres measured along Corridors between two Junctions.
- **Treat**: A collectible item placed on a Corridor.
- **Power_Up**: A special collectible item placed on a Junction.
- **Puppy_Start**: The Junction where the puppy begins.
- **Den**: The Junction where monsters begin, defined as the Junction with the greatest Path_Length from the Puppy_Start.
- **Seed**: An integer from 0 to 4,294,967,295 that the Maze_Generator accepts, validates and stores in the Maze without using the Seed in any computation.
- **Dead_End_Threshold**: The minimum length in metres of a retained Dead_End. Default 40 m.
- **Merge_Distance**: The distance in metres below which Junctions are merged. Default 8 m.
- **Treat_Spacing**: The distance in metres between consecutive Treats along a Corridor. Default 12 m.
- **Min_Junctions**: The minimum Junction count of a valid Maze. Default 20.
- **Power_Up_Count**: The number of Power-Ups per Maze. Default 4.
- **Maze_Too_Small_Error**: The only typed error returned when the generated graph has fewer than Min_Junctions Junctions, including an empty graph, a graph with no kept ways, or a degenerate graph, or fewer than Power_Up_Count plus 2 Junctions.
- **Preset_Error**: The error returned when a Preset_File is missing, unreadable, unparseable, or has an invalid Bbox.
- **Invalid_Seed_Error**: The error returned when the Seed is not an integer from 0 to 4,294,967,295.
- **Maze_Serializer**: The module that converts a Maze to JSON text and back.
- **Stats_Script**: The repository script that prints statistics for the Maze built from a Preset_File. The Stats_Script takes an optional Preset_File path argument that defaults to `maze/presets/gaslamp.json`.
- **Synthetic_Extract_Arbitrary**: The fast-check arbitrary in `/tests` that generates synthetic OSM_Extracts.
- **Test_Suite**: The Vitest and fast-check tests in `/tests`.

## Requirements

### Requirement 1: Preset area definition

**User Story:** As a game developer, I want one fixed preset neighbourhood, so that the game has a known real-world area to run on.

#### Acceptance Criteria

1. THE Maze_Generator SHALL build a Maze from any valid Preset_File and SHALL contain no Gaslamp-specific logic, with the Downtown San Diego Gaslamp Quarter being the one preset shipped in this feature and the default stage.
2. THE Preset_File of the Gaslamp preset SHALL store a Bbox whose width and height are each approximately 600 m, centred near the intersection of Fifth Ave and Market St, with exact coordinates chosen in design.
3. THE Preset_File SHALL store the Bbox as four values (south, west, north, east) in decimal degrees.
4. THE Maze SHALL store a Bbox identical to the Bbox of the Preset_File used to build the Maze.
5. IF the Preset_File is missing, is unreadable, has an incomplete Bbox, or has a Bbox with south greater than or equal to north or west greater than or equal to east, THEN THE Maze_Generator SHALL return a Preset_Error identifying the cause and SHALL return no Maze.
6. THE Preset_File SHALL store a Short_Name.
7. THE Preset_File of the Gaslamp preset SHALL store the Short_Name "gaslamp".
8. IF the Preset_File has a missing Short_Name or a Short_Name that does not match the Short_Name definition, THEN THE Maze_Generator SHALL return a Preset_Error identifying the Short_Name and SHALL return no Maze.

### Requirement 2: Cached OSM data source

**User Story:** As a game developer, I want OSM data fetched once and cached in the repository, so that the game and tests run without network access and respect OSM usage policies.

#### Acceptance Criteria

1. WHEN a developer runs the Fetch_Script with a valid Short_Name and a valid Bbox, THE Fetch_Script SHALL send exactly one request to the Overpass API for the highway ways and their nodes inside the Bbox and SHALL write the result to the Preset_File `/maze/presets/<Short_Name>.json`.
2. THE Fetch_Script SHALL send a User-Agent header that names the project.
3. THE Fetch_Script SHALL apply a configurable timeout to the Overpass API request.
4. THE Fetch_Script SHALL store in the Preset_File the Overpass query text, the Bbox and the Fetch_Time.
5. THE Maze_Generator SHALL read OSM data only from a Preset_File.
6. THE Maze_Generator SHALL operate without any network request.
7. THE Test_Suite SHALL operate without any network request.
8. THE Preset_File SHALL contain the exact text "© OpenStreetMap contributors".
9. THE Preset_File SHALL contain a notice that the data is made available under the Open Database License (ODbL).
10. IF the Overpass API request fails, THEN THE Fetch_Script SHALL exit with a non-zero status, report the failure reason, and leave any existing Preset_File byte-for-byte unchanged.
11. THE Fetch_Script SHALL be the only code in the repository that calls the Overpass API.
12. IF the Overpass API does not return a complete response within the timeout, THEN THE Fetch_Script SHALL abort the request, exit with a non-zero status, report a timeout, and leave any existing Preset_File unchanged.
13. IF the Overpass API response contains zero OSM elements, THEN THE Fetch_Script SHALL exit with a non-zero status, report that no data was returned, and leave any existing Preset_File unchanged.
14. IF the Preset_File cannot be read or parsed, THEN THE Maze_Generator SHALL return a Preset_Error identifying the invalid Preset_File and SHALL make no network request.
15. WHEN two Preset_Files differ only in the Fetch_Time, THE Maze_Generator SHALL produce identical Mazes from the two Preset_Files with the same Seed.
16. WHEN a developer runs the Fetch_Script, THE Fetch_Script SHALL read the Short_Name from the `--name` argument and the Bbox from the `--bbox` argument written as `<south,west,north,east>`, and SHALL use the Short_Name "gaslamp" and the Gaslamp Bbox for each argument that is not supplied.
17. IF the `--name` value does not match the Short_Name definition, or the `--bbox` value is not four finite numbers, or has south greater than or equal to north, or west greater than or equal to east, or has a side longer than 1,500 m, THEN THE Fetch_Script SHALL exit with a non-zero status, report which argument is invalid and why, send no request, and leave every existing file unchanged.

### Requirement 3: Corridor way selection

**User Story:** As a game developer, I want only public drivable and walkable streets used as corridors, so that the maze matches streets a person could walk.

#### Acceptance Criteria

1. WHEN the Maze_Generator reads an OSM_Extract, THE Maze_Generator SHALL keep each way whose `highway` tag is exactly one of residential, tertiary, secondary, primary, unclassified, living_street or pedestrian, unless criteria 4 to 6 exclude the way.
2. WHEN the Maze_Generator reads a way whose `highway` tag is service and whose `name` tag is non-empty, THE Maze_Generator SHALL keep the way unless criteria 5 and 6 exclude the way.
3. WHEN the Maze_Generator reads a way whose `highway` tag is service and whose `name` tag is missing or empty, THE Maze_Generator SHALL exclude the way.
4. THE Maze_Generator SHALL exclude every way whose `highway` tag is motorway.
5. THE Maze_Generator SHALL exclude every way whose `access` tag is private or no.
6. THE Maze_Generator SHALL exclude every OSM area, identified by `area=yes`.
7. THE Maze_Generator SHALL exclude every way whose `highway` tag is missing or is not listed in criteria 1 and 2.
8. WHEN the Maze_Generator finishes selecting ways, THE Maze_Generator SHALL expose the count of ways kept and the count of ways excluded.
9. IF the Maze_Generator keeps zero ways, THEN THE Maze_Generator SHALL return a Maze_Too_Small_Error as specified in Requirement 10.

### Requirement 4: Bbox clipping

**User Story:** As a game developer, I want ways cut cleanly at the preset boundary, so that the maze lies entirely inside the preset area.

#### Acceptance Criteria

1. THE Maze_Generator SHALL keep only the OSM nodes whose position lies inside the Bbox, with positions on the Bbox edge counted as inside.
2. WHEN a kept way has a node outside the Bbox, THE Maze_Generator SHALL cut the way at the Bbox edge and SHALL keep each remaining run of consecutive inside nodes as a separate way segment.
3. THE Maze_Generator SHALL treat the cut end of a way segment as an ordinary node with Degree 1 and SHALL apply the Dead_End rules of Requirement 6 to the node.
4. IF an OSM node has a missing or non-finite coordinate, or is referenced by a way but absent from the OSM_Extract, THEN THE Maze_Generator SHALL treat the node as outside the Bbox and SHALL NOT throw an exception.

### Requirement 5: Junction and corridor construction

**User Story:** As a game developer, I want the street network reduced to junctions and corridors with stable identifiers, so that the maze is a simple graph with geometry preserved.

#### Acceptance Criteria

1. WHEN an OSM node has a Degree other than 2 in the Kept_Way_Graph, THE Maze_Generator SHALL create exactly one Junction for the node.
2. WHEN two kept ways join end to end at a node of Degree 2, THE Maze_Generator SHALL treat the node as an ordinary chain node and SHALL NOT create a Junction.
3. WHEN two kept ways cross without a shared OSM node, including a bridge over a tunnel or a road, THE Maze_Generator SHALL create no Junction and no Corridor connection between the two ways.
4. THE Maze_Generator SHALL ignore `oneway` tags, so that every Corridor is walkable in both directions.
5. WHEN a chain of one or more consecutive Degree-2 nodes connects two Junctions, THE Maze_Generator SHALL create exactly one Corridor for the chain with those two Junctions as endpoints.
6. WHEN a chain of Degree-2 nodes forms a closed loop containing no Junction, THE Maze_Generator SHALL create one Junction at the loop node with the smallest OSM node ID and one Corridor that starts and ends at that Junction.
7. THE Maze_Generator SHALL store in each Corridor its polyline as an ordered list of at least 2 Local_Plane points, running from the start Junction to the end Junction and including every intermediate node in order.
8. THE Maze_Generator SHALL store in each Corridor its length in metres, equal to the sum of the segment lengths of the polyline within 0.001 m.
9. WHEN two or more chains connect the same pair of Junctions, THE Maze_Generator SHALL create a separate Corridor for each chain.
10. THE Maze_Generator SHALL set each Junction_ID to the OSM node ID of the Junction, and for a merged Junction to the smallest OSM node ID in the merged group.
11. THE Maze_Generator SHALL orient each Corridor from its endpoint with the lower Junction_ID to its endpoint with the higher Junction_ID, and for a Corridor whose two endpoints are the same Junction SHALL orient the polyline so that its first interior OSM node ID is not greater than its last interior OSM node ID.
12. THE Maze_Generator SHALL set the Corridor_ID of a Corridor that has at least one interior OSM node to the text "{lowJunctionID}-{highJunctionID}-{firstInteriorOsmNodeID}", where the first interior node is the first one in the oriented polyline.
13. THE Maze_Generator SHALL set the Corridor_ID of a Corridor that has no interior OSM node to the text "{lowJunctionID}-{highJunctionID}".
14. IF two or more Corridors would receive the same Corridor_ID under criteria 12 and 13, THEN THE Maze_Generator SHALL keep the first Corridor in ascending order of length, then ascending order of polyline vertex list, with the unchanged Corridor_ID, and SHALL append "~2", "~3" and so on in that order to the Corridor_ID of each later Corridor, so that every Corridor_ID is unique.
15. THE Maze_Generator SHALL derive every Junction_ID and Corridor_ID from the OSM_Extract content only, so that the identifiers do not depend on array order in the OSM_Extract.

### Requirement 6: Maze simplification

**User Story:** As a game developer, I want short dead ends, tiny corridors and disconnected fragments removed, so that the maze is clean and fully connected.

#### Acceptance Criteria

1. THE Maze_Generator SHALL remove each Dead_End whose length is strictly less than the Dead_End_Threshold, where the Dead_End length is the sum of the lengths of its Corridors from the Degree-1 end to the nearest Junction of Degree 3 or more.
2. THE Maze_Generator SHALL keep each Dead_End whose length is greater than or equal to the Dead_End_Threshold.
3. WHEN two Junctions are closer than the Merge_Distance, THE Maze_Generator SHALL merge the Junctions into one Junction.
4. WHEN the Maze_Generator merges Junctions, THE Maze_Generator SHALL reconnect the Corridors of the merged Junctions to the resulting Junction.
5. WHEN the Maze_Generator merges Junctions, THE Maze_Generator SHALL remove each Corridor whose endpoints become the same Junction and whose length is shorter than the Merge_Distance.
6. WHEN dead-end removal or Junction merging leaves a Junction with Degree 2, THE Maze_Generator SHALL dissolve the Junction and join its two Corridors into one Corridor as specified in Requirement 5.
7. THE Maze_Generator SHALL apply dead-end removal and Junction merging repeatedly until neither rule changes the graph, and only then SHALL keep the largest connected component.
8. THE Maze_Generator SHALL keep only the connected component with the most Junctions.
9. IF two or more connected components tie on Junction count, THEN THE Maze_Generator SHALL keep the component with the greatest total Corridor length.
10. IF two or more connected components tie on Junction count and total Corridor length, THEN THE Maze_Generator SHALL keep the component that contains the smallest Junction_ID.
11. WHEN the simplification fixed point of criterion 7 and the component selection of criterion 8 are complete, THE Maze_Generator SHALL produce a Maze in which no Corridor has a length shorter than the Merge_Distance.
12. WHEN the simplification fixed point of criterion 7 and the component selection of criterion 8 are complete, THE Maze_Generator SHALL produce a Maze in which no Dead_End has a length shorter than the Dead_End_Threshold.
13. WHEN the simplification fixed point of criterion 7 and the component selection of criterion 8 are complete, THE Maze_Generator SHALL produce a Maze whose graph is connected.
14. IF simplification leaves fewer than Min_Junctions Junctions, including zero Junctions, THEN THE Maze_Generator SHALL return a Maze_Too_Small_Error as specified in Requirement 10.

### Requirement 7: Local metric coordinates and precision

**User Story:** As a game developer, I want all geometry in metres with fixed precision, so that the game can work with real distances and the JSON is identical on every machine.

#### Acceptance Criteria

1. THE Maze_Generator SHALL project each latitude/longitude position to the Local_Plane as (x east, y north) in metres from the Bbox centre, with the Bbox centre at (0, 0).
2. WHILE the longest side of the Bbox is at most 5,000 m, THE Maze_Generator SHALL produce Local_Plane distances that differ from the geodesic distance by no more than 0.5 percent.
3. THE Maze SHALL store every Junction position and every Corridor polyline vertex as Local_Plane x and y values in metres only.
4. THE Maze SHALL store the Bbox centre latitude and longitude used as the Local_Plane origin.
5. THE Maze_Generator SHALL round every stored coordinate to 0.01 m before serialising.
6. THE Maze_Generator SHALL round every stored length and every stored distance along a Corridor to 0.001 m before serialising.

### Requirement 8: Treat placement

**User Story:** As a game developer, I want treats spaced along corridors, so that the puppy has items to collect along every street.

#### Acceptance Criteria

1. WHEN a Corridor has a length L greater than the Treat_Spacing S, THE Maze_Generator SHALL place n = floor(L / S) Treats on the Corridor.
2. WHEN the Maze_Generator places n Treats on a Corridor, THE Maze_Generator SHALL place the first Treat at a distance of (L - (n - 1) * S) / 2 along the Corridor and each later Treat S further along the Corridor, within 0.01 m.
3. IF a Corridor has a length shorter than or equal to the Treat_Spacing, THEN THE Maze_Generator SHALL place zero Treats on the Corridor and SHALL NOT return an error.
4. THE Maze_Generator SHALL place every Treat at a distance along its Corridor that is greater than 0 and less than the Corridor length.
5. THE Maze_Generator SHALL place no Treat on a Junction.
6. THE Maze_Generator SHALL place no Treat at the same position as a Power_Up.
7. THE Maze SHALL store each Treat with its Corridor_ID and its distance along the Corridor in metres.
8. THE Maze_Generator SHALL produce a Maze in which every Treat is reachable from the Puppy_Start.

### Requirement 9: Power-up placement

**User Story:** As a game developer, I want power-ups at widely separated junctions, so that they are spread across the maze.

#### Acceptance Criteria

1. THE Maze_Generator SHALL place exactly Power_Up_Count Power-Ups in the Maze, with a default of 4.
2. THE Maze_Generator SHALL place each Power_Up on a distinct Junction other than the Puppy_Start and the Den.
3. THE Maze_Generator SHALL choose Power_Up Junctions by greedy farthest-point selection, which repeatedly picks the Junction, excluding the Puppy_Start, the Den and the Junctions already chosen, that maximises the minimum Path_Length to the Puppy_Start, the Den and the Power_Up Junctions already chosen, until Power_Up_Count Power-Ups are placed.
4. WHEN two or more Junctions tie in a greedy selection step, THE Maze_Generator SHALL choose the Junction with the smallest Junction_ID.
5. THE Maze_Generator SHALL produce a Maze in which every Power_Up is reachable from the Puppy_Start.
6. IF the Maze has fewer Junctions than Power_Up_Count plus 2, THEN THE Maze_Generator SHALL return a Maze_Too_Small_Error.

### Requirement 10: Puppy start, den, and typed error for a too-small maze

**User Story:** As a game developer, I want fixed start positions stored in the maze and a clear typed error for a too-small maze, so that later specs know where the puppy and monsters begin and callers can handle failure without exceptions.

#### Acceptance Criteria

1. THE Maze_Generator SHALL set the Puppy_Start to the Junction nearest the Bbox centre, measured as Euclidean distance in the Local_Plane.
2. THE Maze_Generator SHALL set the Den to the Junction with the greatest Path_Length from the Puppy_Start.
3. WHEN two or more Junctions tie for nearest to the Bbox centre or for greatest Path_Length, THE Maze_Generator SHALL choose the Junction with the smallest Junction_ID.
4. THE Maze SHALL store the Puppy_Start and the Den as two distinct Junctions.
5. IF the Maze has fewer than Min_Junctions Junctions after simplification, THEN THE Maze_Generator SHALL return a Maze_Too_Small_Error that includes the Junction count and the Min_Junctions value, and SHALL return no Maze.
6. WHEN the Maze_Generator receives a valid OSM_Extract, THE Maze_Generator SHALL return either a Maze or a typed error and SHALL NOT throw an exception.
7. IF the OSM_Extract contains no kept ways, THEN THE Maze_Generator SHALL return a Maze_Too_Small_Error with a Junction count of 0.
8. WHEN the Maze has exactly Min_Junctions Junctions after simplification and at least Power_Up_Count plus 2 Junctions, THE Maze_Generator SHALL return a Maze.
9. THE Maze_Generator SHALL leave the input OSM_Extract unmodified.

### Requirement 11: Determinism and seed handling

**User Story:** As a game developer, I want identical output for identical input, so that the maze is reproducible and testable.

#### Acceptance Criteria

1. THE Maze_Generator SHALL take a Seed, an integer from 0 to 4,294,967,295, as an input.
2. THE Maze_Generator SHALL store the Seed in the Maze and SHALL use the Seed in no other computation.
3. THE Maze_Generator SHALL use no randomness in any step.
4. THE Maze_Generator SHALL contain no call to `Math.random`, `Date.now`, `new Date` or `performance.now`.
5. WHEN the Maze_Generator receives the same Preset_File content and the same Seed twice, THE Maze_Serializer SHALL produce byte-identical JSON for the two Mazes.
6. WHEN the Maze_Generator receives the same Preset_File content and different Seeds, THE Maze_Generator SHALL produce Mazes that are identical in every field except the seed field.
7. THE Maze_Generator SHALL be implemented as pure functions that perform no I/O and hold no state outside their arguments and return values.
8. IF the Seed is not an integer from 0 to 4,294,967,295, THEN THE Maze_Generator SHALL return an Invalid_Seed_Error and SHALL return no Maze.

### Requirement 12: Maze output and serialisation

**User Story:** As a game developer, I want the maze as a JSON-serialisable object, so that later specs can store and load it.

#### Acceptance Criteria

1. THE Maze SHALL contain the Junctions, the Corridors (each with a Corridor_ID, a polyline of at least 2 points and a length greater than 0), the Treats, the Power-Ups, the Puppy_Start, the Den, the Bbox, the Seed, the Neighbourhood_ID, an attribution string and a generator version.
2. THE Maze SHALL contain the attribution string "© OpenStreetMap contributors".
3. THE Maze_Serializer SHALL serialise a Maze to JSON with a fixed key order independent of insertion order and with arrays ordered by ascending identifier, where Junction_IDs are compared numerically and Corridor_IDs are compared as strings by UTF-16 code unit order.
4. WHEN the Maze_Serializer parses JSON that the Maze_Serializer produced, THE Maze_Serializer SHALL return a Maze equal in every field to the original Maze.
5. FOR ALL valid Mazes, serialising, parsing, then serialising SHALL produce byte-identical JSON (round-trip property).
6. IF the Maze_Serializer receives input that is not syntactically valid JSON, THEN THE Maze_Serializer SHALL return a parse error and SHALL return no Maze.
7. IF the Maze_Serializer receives JSON with a missing required field, a wrong-typed field, or a wrong attribution string, THEN THE Maze_Serializer SHALL return a parse error naming the field.
8. IF a Corridor, the Puppy_Start, the Den, a Treat or a Power_Up references a nonexistent Junction or Corridor, THEN THE Maze_Serializer SHALL return a parse error naming the unresolved reference.
9. THE Maze_Generator SHALL derive the Neighbourhood_ID of a Maze from the Short_Name and the Bbox of the Preset_File used to build the Maze, as defined in the Glossary.
10. THE Maze SHALL store the Neighbourhood_ID.
11. WHEN the Maze_Generator builds Mazes from Preset_Files with the same Short_Name and the same Bbox, THE Maze_Generator SHALL produce the same Neighbourhood_ID regardless of the Fetch_Time and the Seed.
12. WHEN the Maze_Serializer parses JSON that the Maze_Serializer produced, THE Maze_Serializer SHALL return a Maze whose Neighbourhood_ID equals the Neighbourhood_ID of the original Maze.
13. IF the Maze_Serializer receives JSON whose Neighbourhood_ID is missing, is not text, or does not match the format defined in the Glossary, THEN THE Maze_Serializer SHALL return a parse error naming the Neighbourhood_ID field.

### Requirement 13: Property-based verification

**User Story:** As a game developer, I want the maze guarantees covered by property tests, so that regressions are caught automatically.

#### Acceptance Criteria

1. THE Test_Suite SHALL contain a fast-check property that, for every OSM_Extract from the Synthetic_Extract_Arbitrary and every Seed that yields a Maze, the Maze graph is connected.
2. THE Test_Suite SHALL contain a fast-check property that every Treat and every Power_Up is reachable from the Puppy_Start.
3. THE Test_Suite SHALL contain a fast-check property that no Corridor is shorter than the Merge_Distance and no Dead_End is shorter than the Dead_End_Threshold.
4. THE Test_Suite SHALL contain a fast-check property that the same input and the same Seed produce byte-identical serialised output.
5. THE Test_Suite SHALL contain a fast-check property that two different Seeds on the same input produce Mazes that are identical in every field except the seed field.
6. THE Test_Suite SHALL contain a fast-check property that serialising, parsing, then serialising a Maze produces identical JSON.
7. THE Test_Suite SHALL contain a fast-check property that the Maze_Generator does not throw on any OSM_Extract from the Synthetic_Extract_Arbitrary.
8. THE Test_Suite SHALL contain a fast-check property that an OSM_Extract yielding fewer than Min_Junctions Junctions produces a Maze_Too_Small_Error.
9. THE Test_Suite SHALL contain a test that no Corridor has zero length.
10. THE Test_Suite SHALL run every property in criteria 1 to 8 on OSM_Extracts from the Synthetic_Extract_Arbitrary and on the real Gaslamp Preset_File.
11. THE Test_Suite SHALL run each fast-check property for at least 100 cases.
12. IF a fast-check property fails, THEN THE Test_Suite SHALL report the test name, the shrunk counterexample and the fast-check seed.
13. WHEN a developer runs `npm test`, THE Test_Suite SHALL run all unit tests and property tests and exit with status zero only if all pass.
14. WHEN a developer runs `npm run test:prop`, THE Test_Suite SHALL run only the property tests.
15. THE Test_Suite SHALL be located in `/tests` mirroring the `/maze` folder structure.

### Requirement 14: Synthetic OSM extract generation

**User Story:** As a maintainer, I want a fast-check arbitrary that generates varied synthetic street data, so that the property tests exercise the edge cases that the simplification and selection rules cover.

#### Acceptance Criteria

1. THE Synthetic_Extract_Arbitrary SHALL generate OSM_Extracts that contain street grids with randomly removed segments.
2. THE Synthetic_Extract_Arbitrary SHALL generate dead ends of mixed lengths, including lengths shorter than, equal to and longer than the Dead_End_Threshold.
3. THE Synthetic_Extract_Arbitrary SHALL generate near-duplicate nodes whose distance is shorter than the Merge_Distance.
4. THE Synthetic_Extract_Arbitrary SHALL generate service ways with a name and service ways without a name.
5. THE Synthetic_Extract_Arbitrary SHALL generate ways with `access` set to private and to no.
6. THE Synthetic_Extract_Arbitrary SHALL generate area ways with `area=yes`.
7. THE Synthetic_Extract_Arbitrary SHALL generate ways that cross the Bbox edge.
8. THE Synthetic_Extract_Arbitrary SHALL generate OSM_Extracts that use no network access and no randomness other than fast-check.

### Requirement 15: Gaslamp preset build and stats

**User Story:** As a product owner, I want to see statistics for the built Gaslamp maze, so that I can confirm the maze is real and sized sensibly.

#### Acceptance Criteria

1. WHEN the Maze_Generator builds the Gaslamp Preset_File with default options and a Seed, THE Maze_Generator SHALL return a Maze, not an error, with at least Min_Junctions Junctions, at least 1 Corridor and at least 1 Treat.
2. WHEN the Maze_Generator builds the Gaslamp Preset_File twice with the same Seed, THE Maze_Generator SHALL produce two Mazes with identical Junction count, Corridor count, total Corridor length and Treat count.
3. WHEN a developer runs the Stats_Script, THE Stats_Script SHALL print the Junction count, the Corridor count, the total Corridor length in metres to 1 decimal place, and the Treat count, each with a label, and exit with status zero.
4. THE Stats_Script SHALL build the Maze from the Preset_File without any network request.
5. IF the Maze_Generator returns an error, THEN THE Stats_Script SHALL print the cause, print no statistics, and exit with a non-zero status.
6. IF the Stats_Script cannot read the Preset_File, THEN THE Stats_Script SHALL print that the file could not be read and exit with a non-zero status.
7. WHEN a developer runs the Stats_Script with a Preset_File path argument, THE Stats_Script SHALL build the Maze from the Preset_File at that path.
8. WHEN a developer runs the Stats_Script without a Preset_File path argument, THE Stats_Script SHALL build the Maze from `maze/presets/gaslamp.json`.

### Requirement 16: Project conventions

**User Story:** As a maintainer, I want the code to follow project conventions, so that the repository stays consistent and compliant.

#### Acceptance Criteria

1. THE Maze_Generator SHALL be located in `/maze` with one module per concern.
2. THE Preset_File SHALL be located in `/maze/presets/`.
3. THE Maze_Generator SHALL contain no source file longer than approximately 300 lines.
4. THE maze-core feature SHALL pin every dependency to an exact version, without `^`, `~` or version ranges, and SHALL commit the lock file.
5. THE maze-core feature SHALL use project-local tools through `npx` or npm scripts and SHALL require no global install.
6. THE maze-core feature SHALL contain no rendering, input, game loop, monster, MCP server, address lookup or hosting code.
7. THE maze-core feature SHALL contain no names or art protected by the project IP rules in code, data, tests or documentation.

## Decisions from Forest

1. The puppy is named Woody.
2. Neighbourhoods are player-chosen stages. The player picks a neighbourhood when starting a new game, each neighbourhood is its own map stage with its own high score, and Gaslamp stays the built-in default stage.
3. Picking stages and high scores are later specs and are out of scope here. The maze-core feature only needs to build a Maze from any valid Preset_File and expose the Neighbourhood_ID.
