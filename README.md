# Woody's Haunted Run (Kiroween 2026)

Four monster AI agents (Wolfy, Drac, Mummie, Franky) plan their moves through an MCP server to hunt Woody the puppy through a maze built from real city streets.

**Category: Frankenstein.** Team: Adarsh Puri and Yanmiao Du. Play it: https://adarshpuri20.github.io/kiroween-game/

![Woody running through the Gaslamp maze at night](docs/images/landscape-play.png)

## The stitch

- Four monster AI agents plan through an MCP server, inside a 60 Hz game loop. A local copy of the same planner runs when the server is down.
- Real OpenStreetMap streets are stitched into an arcade maze. Seven neighbourhoods ship (Gaslamp, Midtown Manhattan, Le Marais, Soho, Shibuya, Eixample, San Marco), and any other spot loads in the browser from a pasted coordinate.
- Three.js draws the maze as a tilted 3D night diorama.
- All sound is synthesised with WebAudio, and the announcer uses speech synthesis.
- Kiro is wired to the same MCP server the game calls.

## How to play

Arrow keys (or W, A, S, D) move Woody; on a phone or tablet, swipe. Eat every treat, and use the power-up to chase the monsters. P (or Esc) pauses. Enter or Space starts a game from the start screen.

Steering: each arrow always means that direction on your screen, whichever way Woody is running. On maps with a street grid, the camera turns so the main streets run straight across and up the screen (Shibuya has no clear grid and stays north-up; Venice's winding lanes line up less), and as Woody nears a junction, small arrow-key caps show which key takes which street (the key you've pressed lights up; untick "Show turn hints" to hide them). If you prefer, tick "Steer from Woody's view": then Up keeps him going, Down turns him round, and Left and Right are his own. At the rare junction with five or more streets, four keys cannot reach every street from every side; come at it from another street. Press P or Esc for Resume or Main menu.

## Your own neighbourhood

In the game: paste a coordinate into "Your own neighbourhood" on the start panel (most map apps show a spot's latitude and longitude when you press and hold, or right-click, it) and press Fetch map. The game downloads a 600 m square from the OpenStreetMap API (1,100 m if 600 m has fewer than 20 junctions), builds the maze, street names and buildings in the browser, and selects it. Monsters on a custom map plan in the browser; the MCP server knows the built-in maps.

To bundle a map with the game instead, run each line on its own, then add one line to `STAGE_LIST` in `game/stages.ts`:

```
npm run fetch:preset -- --name mytown --bbox 40.7522,-73.98756,40.7576,-73.98044
npm run names:export -- mytown
```

If the public Overpass server is busy, add `--endpoint <another Overpass mirror>`. An area that is too small is refused with a clear message.

## Run it

Use the Node version in `.nvmrc` (24.11.1). Run each command on its own line; they work on Windows, macOS and Linux.

```
npm ci
npm run dev
npm test
npm run test:prop
npm run build
npm run mcp:http
```

`npm run dev` prints a local address. `npm run mcp:http` starts the MCP server over HTTP (`npm run mcp` is the stdio entry for Kiro). Docker runs the same checks:

```
docker build -t woodys-haunted-run .
docker run --rm woodys-haunted-run
```

A dev container is in `.devcontainer/`.

## Hosting

The game is a static build on GitHub Pages. The MCP server runs as a free Render web service, built from this repo ([`render.yaml`](render.yaml)). It has a `/health` route and the game wakes it on the start screen. An UptimeRobot monitor checks `/health` every 5 minutes, which keeps the free instance awake (Render sleeps it after 15 idle minutes); a scheduled GitHub workflow pings it too, as a backup. If it is asleep or down, the badge shows "Agents: local" and the monsters plan in the browser until it answers. `deploy/mcp-space/` holds the same server as a Docker image for any Docker host. Both are free to test until 2027-01-29, with no per-player billing and no AWS credits.

## Built with Kiro

Specs, steering, hooks and a custom agent drove the build. See [docs/KIRO.md](docs/KIRO.md) and `/.kiro`.

## Attribution

Map data © OpenStreetMap contributors, available under the Open Database License (ODbL). The cached street presets and the building and park outlines in `maze/presets/` (for example `gaslamp.buildings.json`) are derived from that data (ODbL). The game makes a map request only when the player fetches their own neighbourhood.

## Original art and audio

All characters are original designs. The game uses no names, art, sprites or audio from other games or studio films, and no copyrighted music. The monster face images are AI-generated outside the repository with the Apache-2.0 FLUX.1-schnell model from original prompts (`docs/face-assets.md`). All audio is synthesised in code (`game/audio/synth.ts`); no audio files ship, and sound is off by default.

## Pre-existing code

None beyond frameworks, libraries and starter templates. The project started on 2026-11-13, during the Kiroween 2026 submission period.

## License

MIT, © 2026 Adarsh Puri and Yanmiao Du. See `LICENSE`.
