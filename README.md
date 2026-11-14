# Woody's maze-chase (Kiroween 2026)

Woody the puppy runs through a maze built from real streets, chased by four monsters. Each monster is an AI agent that plans its moves through an MCP server.

Built spec-first with [Kiro](https://kiro.dev): see `/.kiro` for steering, specs, hooks and agents, and `docs/kiro-usage-log.md` for how each part was made.

**Status:** in development. Right now you can run the tests; the playable game comes with later specs.

## Run it

Pick one path. Both use only commands that run unchanged on Windows, macOS and Linux, and neither installs anything globally.

### Native

1. Install the Node version named in `.nvmrc` (24.11.1), for example with [nvm](https://github.com/nvm-sh/nvm), [nvm-windows](https://github.com/coreybutler/nvm-windows) or the installer from [nodejs.org](https://nodejs.org).
2. From the repository root, install the exact locked dependencies:

   ```
   npm ci
   ```

3. Run the tests:

   ```
   npm test
   ```

### Docker

From the repository root:

```
docker build -t woodys-maze-chase .
docker run --rm woodys-maze-chase
```

The build installs dependencies with `npm ci`. The container runs `npm test` as a non-root user and ends with all tests passing.

## Attribution
Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).

## Pre-existing code
None. This project was started on 2026-11-13, during the Kiroween 2026 submission period.

## License
MIT. See `LICENSE`.
