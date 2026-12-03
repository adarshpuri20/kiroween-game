// Entry point: the only module that touches the real browser globals.
import { createBubbleLayer } from "./agents/bubble-layer";
import { createBubbleWiring } from "./agents/bubble-wiring";
import { createMcpClient } from "./agents/mcp-client";
import { createWarmState } from "./agents/warm-up-state";
import { warmUp } from "./agents/warm-up";
import { createFaceLayer } from "./ui/face-pop/face-pop-layer";
import { createFacePopWiring } from "./ui/face-pop/face-pop-wiring";
import { createApp, type App } from "./app";
import type { DevAids } from "./dev/dev-aids";
import { createRenderer, type Renderer, type RendererOptions } from "./render/renderer";
import { chooseRenderer, createRendererFactory, detectWebgl, type Render3dModuleLike } from "./render-select";
import { load3d } from "./render3d-loader";
import { getAudioEngine } from "./audio/audio-engine";
import { bindSound } from "./audio/sound-binding";
import { createSoundAdapter } from "./audio/sound-adapter";
import { browserSpeechEnv, createAnnouncer } from "./audio/announcer";
import { bindTaglineSpeech } from "./audio/tagline-speech";
import { bindIntroPrompt } from "./ui/intro-prompt/intro-prompt-layer";
import { bindAnnouncerBanner, bindAnnouncerToggle } from "./audio/announcer-banner";
import { createAnnouncerSettings } from "./settings/announcer-settings";
import { createReduceMotion } from "./settings/reduce-motion";
import { bindSteering, createSteering } from "./settings/steering";
import { bindTurnHints, createTurnHints } from "./settings/turn-hints";
import { createSoundSettings } from "./settings/sound-settings";
import type { BuildingsFile } from "../maze/buildings-file";
import { buildingsUrlFor, STAGE_REGISTRY, type StageEntry } from "./stages";
import { bindCustomMapField } from "./ui/custom-map-field";
import { createStartPreview } from "./start-preview";
import { loadStartKeyArt } from "./ui/start-keyart";

function boot(): void {
  const canvas = document.getElementById("game");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) return;

  // Dev-only gait viewer (task 15.8.1): `/?debug=gait&actor=woody` shows one actor instead of the round.
  // Gated like the dev hook below: the dead branch and its dynamic import are dropped from a production build.
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("debug") === "gait") {
    void import("./render3d/gait-viewer/viewer").then((m) => m.startGaitViewer(window.location.search));
    return;
  }

  const reduceMotion = createReduceMotion({
    getStorage: () => window.localStorage,
    prefersReduced: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });

  const steering = createSteering({ getStorage: () => window.localStorage });
  bindSteering(document as unknown as Parameters<typeof bindSteering>[0], steering);
  const turnHintsSetting = createTurnHints({ getStorage: () => window.localStorage });
  bindTurnHints(document as unknown as Parameters<typeof bindTurnHints>[0], turnHintsSetting);

  // Sound is off until the player turns it on; the AudioContext waits for the first gesture.
  const audioEngine = getAudioEngine();
  bindSound(document, createSoundSettings({ getStorage: () => window.localStorage }), audioEngine);
  // Announcer (S.4): on by default; a voice when sound is on, else the HUD banner.
  const announcerSettings = createAnnouncerSettings({ getStorage: () => window.localStorage });
  bindAnnouncerToggle(document, announcerSettings);
  bindAnnouncerBanner({ el: document.getElementById("announcer-banner"), source: window });
  const audio = createSoundAdapter({
    output: audioEngine,
    announce: createAnnouncer({ settings: announcerSettings, engine: audioEngine }),
  });
  // Introduction prompts (2.7): the HUD box shows name and tagline; the announcer (same on/off toggle and mute) may speak
  // the tagline. No voice means no banner line, because the prompt box already shows the text.
  bindIntroPrompt({
    box: document.getElementById("intro-prompt"),
    nameEl: document.getElementById("intro-name"),
    taglineEl: document.getElementById("intro-tagline"),
    source: window,
    reduceMotion: reduceMotion.get,
  });
  bindTaglineSpeech(window, createAnnouncer({
    settings: announcerSettings, engine: audioEngine, env: { ...browserSpeechEnv(), target: null },
  }));

  // Start-screen key art (5.8): a CSS background on the panel once the image has loaded; no art, no change.
  loadStartKeyArt(document.getElementById("panel"), () => new Image());

  const search = window.location.search;
  const stage = canvas.parentElement;
  const webglAvailable = detectWebgl(() => document.createElement("canvas"));
  const choice = chooseRenderer(webglAvailable, search);
  // Start fetching the lazy 3D chunk while the player reads the start screen.
  if (choice === "3d") load3d().catch(() => undefined);

  let glCanvas: HTMLCanvasElement | null = null;
  const mountGlCanvas = (): HTMLCanvasElement => {
    if (glCanvas) return glCanvas;
    const el = document.createElement("canvas");
    el.id = "gl3d";
    el.setAttribute("aria-hidden", "true");
    stage?.insertBefore(el, canvas);
    stage?.classList.add("is-3d");
    glCanvas = el;
    return el;
  };
  const unmountGlCanvas = (): void => {
    glCanvas?.remove();
    glCanvas = null;
    stage?.classList.remove("is-3d");
  };

  if (import.meta.env.DEV) {
    void import("./render3d/frame-check/hook");
  }
  // Dev-only play-test aids (task 6.4): the sim probe and the den-hold switch (see game/dev/dev-aids.ts). Same gate as the hook above.
  let devAids: DevAids | null = null;
  if (import.meta.env.DEV) {
    void import("./dev/dev-aids").then((m) => {
      devAids = m.createDevAids(window.location.search, window as unknown as Parameters<typeof m.createDevAids>[1]);
    });
  }

  const mcpUrl = import.meta.env.VITE_MCP_URL;
  // Wake the MCP server once at boot; only an "ok" answer flips the badge. Empty URL: no request.
  const mcpWarm = createWarmState();
  void warmUp({ mcpUrl }).then((result) => {
    if (result === "ok") mcpWarm.set(true);
  });
  const { DEV: isDevBuild } = import.meta.env; // Vite's built-in flag, not a user variable
  let app: App | null = null;
  // The built-in Stages plus at most one "Your own neighbourhood" Stage added from the start panel.
  const registry: StageEntry[] = [...STAGE_REGISTRY];
  const customCities = new Map<string, BuildingsFile>();
  const make2d = (options: RendererOptions): Renderer => createRenderer({ ...options, turnHints: turnHintsSetting.get });
  const makeRendererBase = createRendererFactory({
    search,
    webglAvailable,
    load3d: load3d as () => Promise<Render3dModuleLike>,
    make2d,
    mountGlCanvas,
    unmountGlCanvas,
    reduceMotion: reduceMotion.get,
    onContextLost: () => app?.onContextLost(),
    nowMs: () => performance.now(),
    // Pipeline fallback warning (one call at most per failed build).
    warn: (message, error) => console.warn(message, error),
  });
  // play-feel 4.6: every round's renderer reads the "Show turn hints" setting.
  const makeRenderer: typeof makeRendererBase = (options, seed, city) => makeRendererBase({ ...options, turnHints: turnHintsSetting.get }, seed, city);

  // Start-screen camera drift (4.8) exists only in 3D; in 2D no idle loop is wired.
  const preview =
    choice === "3d"
      ? createStartPreview({
          registry,
          getSelectedStageId: () => app?.getAppState().selectedStageId ?? "",
          makeRenderer,
          ctx2d,
          measure: () => {
            const rect = canvas.getBoundingClientRect();
            return { cssWidth: rect.width, cssHeight: rect.height, dpr: window.devicePixelRatio || 1 };
          },
          reduceMotion: reduceMotion.get,
        })
      : null;

  app = createApp({
    registry,
    devAids: () => devAids,
    ...(preview
      ? {
          idleScheduler: {
            request: (callback: FrameRequestCallback) => window.requestAnimationFrame(callback),
            cancel: (handle: number) => window.cancelAnimationFrame(handle),
          },
          drawStartFrame: preview.drawFrame,
          releasePreview: preview.release,
          visibility: {
            isHidden: () => document.hidden,
            subscribe: (onChange: () => void) => {
              document.addEventListener("visibilitychange", onChange);
              return () => document.removeEventListener("visibilitychange", onChange);
            },
          },
        }
      : {}),
    reduceMotion,
    steering: steering.get,
    audio,
    bubbles: createBubbleWiring(
      createBubbleLayer(document, document.getElementById("bubble-layer") as HTMLDivElement | null),
      reduceMotion.get,
    ),
    facePop: createFacePopWiring(
      createFaceLayer(document, document.getElementById("face-pop-layer")),
      reduceMotion.get,
    ),
    mcpUrlSet: Boolean(mcpUrl),
    mcpWarm,
    agents: {
      // Unset URL: no client, so no request is ever sent.
      client: mcpUrl ? createMcpClient({ url: mcpUrl }) : null,
      now: () => performance.now(),
      isDev: isDevBuild,
      // The only console call in the game client: the Dev_Build plan-mismatch warning.
      warn: (line) => console.warn(line),
    },
    makeRenderer,
    // Only the 3D renderer uses building data; the 2D path makes no request.
    // Reached through the lazy chunk, so the entry bundle gains no render3d import.
    ...(choice === "3d"
      ? {
          loadCity: (shortName: string) =>
            customCities.has(shortName) ? Promise.resolve(customCities.get(shortName) ?? null) : load3d().then(
              (mod) => mod.loadCityFile(shortName, { urlFor: buildingsUrlFor }),
              () => null,
            ),
        }
      : {}),
    make2d,
    unmountGlCanvas,
    doc: document as unknown as Parameters<typeof createApp>[0]["doc"],
    eventTarget: window as unknown as Parameters<typeof createApp>[0]["eventTarget"],
    ...(stage ? { touchTarget: stage as unknown as NonNullable<Parameters<typeof createApp>[0]["touchTarget"]> } : {}),
    getStorage: () => window.localStorage,
    scheduler: {
      request: (callback) => window.requestAnimationFrame(callback),
      cancel: (handle) => window.cancelAnimationFrame(handle),
    },
    ctx2d,
    measure: () => {
      const rect = canvas.getBoundingClientRect();
      return { cssWidth: rect.width, cssHeight: rect.height, dpr: window.devicePixelRatio || 1 };
    },
    search,
    onFrameStats: (stats) => {
      const base = `p95 ${stats.p95Ms.toFixed(1)} ms, avg ${stats.averageMs.toFixed(1)} ms, worst ${stats.worstMs.toFixed(1)} ms`;
      document.title = stats.renderer
        ? `${base}, ${stats.renderer.drawCalls} calls, ${stats.renderer.triangles} tris` +
          (stats.renderer.tier ? `, ${stats.renderer.tier}` : "")
        : base;
    },
  });

  const fetchFn = globalThis.fetch.bind(globalThis);
  bindCustomMapField({
    doc: document,
    registry,
    cities: customCities,
    select: (stageId) => app?.selectStage(stageId),
    // The one map download the game makes, and only when the player asks for it.
    fetchText: async (url) => {
      const res = await fetchFn(url, { headers: { Accept: "application/json" } });
      return { ok: res.ok, status: res.status, text: res.ok ? await res.text() : "" };
    },
  });
}

boot();
