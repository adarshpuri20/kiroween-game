# Woody's maze-chase (Kiroween 2026)

Woody the puppy runs through a maze built from real streets, chased by four monsters. Each monster is an AI agent that plans its moves through an MCP server.

Built spec-first with [Kiro](https://kiro.dev): see `/.kiro` for steering, specs, hooks and agents, and `docs/kiro-usage-log.md` for how each part was made.

**Status:** in development. The game loop is playable in the browser on the built-in Gaslamp (Downtown San Diego) maze. The monster agents and the MCP server come with later specs.

## Run it

Pick one path. Both use only commands that run unchanged on Windows, macOS and Linux, and neither installs anything globally.

### Native

1. Install the Node version named in `.nvmrc` (24.11.1), for example with [nvm](https://github.com/nvm-sh/nvm), [nvm-windows](https://github.com/coreybutler/nvm-windows) or the installer from [nodejs.org](https://nodejs.org).
2. From the repository root, install the exact locked dependencies:

   ```
   npm ci
   ```

3. Start the game on the Vite development server (it prints a localhost address to open in your browser):

   ```
   npm run dev
   ```

4. Build the game for hosting:

   ```
   npm run build
   ```

5. Run all tests, then only the property tests:

   ```
   npm test
   npm run test:prop
   ```

Run each command on its own line. The examples are written for Windows PowerShell, which rejects `&&`. The same commands work unchanged on macOS and Linux.

The game makes no network request during play. The Gaslamp maze comes from the cached preset in `maze/presets/`.
### Docker

From the repository root:

```
docker build -t woodys-maze-chase .
docker run --rm woodys-maze-chase
```

The build installs dependencies with `npm ci`. The container runs `npm test` as a non-root user and ends with all tests passing.

## Attribution
Map data © OpenStreetMap contributors, available under the Open Database License (ODbL). The cached Gaslamp preset in `maze/presets/` is derived from that data, and the game shows the same attribution on screen.

The building and park outlines that shape the 3D city are also ODbL-derived from OpenStreetMap. They are cached as derived data in `maze/presets/gaslamp.buildings.json`, which carries the same attribution and licence notice, so the game makes no map request at run time.

## Original art and audio
Woody the puppy and Wolfy the werewolf are original designs drawn for this project. The game uses no names, art, sprites or audio taken from other games or studio films, and no copyrighted music.

Face art: the monster face images are AI-generated outside the repository with the open-licence FLUX.1-schnell model (black-forest-labs, Apache-2.0) from original prompts. `docs/face-assets.md` records the provenance of each image.

All audio is synthesised in code with the Web Audio API (`game/audio/synth.ts`). The repository ships no audio asset files. Sound is off by default and starts only after the player turns it on and makes a first click or key press.

## Pre-existing code
None beyond frameworks, libraries and starter templates. This project was started on 2026-11-13, during the Kiroween 2026 submission period.

## License
MIT. See `LICENSE`.
