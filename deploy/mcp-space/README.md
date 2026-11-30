---
title: Woody MCP
emoji: 🐺
sdk: docker
app_port: 7860
pinned: false
---

# Woody MCP

> The live server for the game runs on a free Render web service (see `render.yaml` at the repository root). Hugging Face now requires a paid plan for Docker Spaces, so these files are kept as a Docker image recipe that also runs on any Docker host.

This Space runs the monster planner MCP server for Woody's maze-chase game. The game (hosted on GitHub Pages) calls `POST /mcp` for the four monster agents' plans and `GET /health` to wake the Space. The server code is not in this Space. The `Dockerfile` downloads the public GitHub repository `adarshpuri20/kiroween-game` at build time (`REPO_REF`, default `main`; edit the `ARG` line to pin a tag or commit).

Hosting is free to test until 2027-01-29, does not bill per player, and uses no AWS credits.

## Steps for Forest: create the Space and push

The GitHub repository must be public, or at least the ref named in `REPO_REF` must be downloadable without a login. Otherwise the build cannot fetch the source.

1. On huggingface.co create a new Space: SDK Docker, blank template, public, free CPU basic.
2. `git clone https://huggingface.co/spaces/<user>/<space>`
3. Copy `deploy/mcp-space/Dockerfile` and `deploy/mcp-space/README.md` into the root of that clone.
4. In the clone run `git add Dockerfile README.md`, then `git commit -m "mcp server"`, then `git push`.
5. Wait for the build, then open `https://<user>-<space>.hf.space/health`. Expect `{"status":"ok"}`.
6. In the GitHub repository open Settings, Secrets and variables, Actions, Variables. Set `MCP_SPACE_URL` to `https://<user>-<space>.hf.space/mcp`, then re-run the Pages workflow.

The server only accepts browser requests from `https://adarshpuri20.github.io` (`MCP_CORS_ORIGIN`).
