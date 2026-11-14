// Entry point: the only module that touches the real browser globals.
import { createApp } from "./app";

function boot(): void {
  const canvas = document.getElementById("game");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) return;

  createApp({
    doc: document as unknown as Parameters<typeof createApp>[0]["doc"],
    eventTarget: window as unknown as Parameters<typeof createApp>[0]["eventTarget"],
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
    search: window.location.search,
    onFrameStats: (stats) => {
      document.title = `avg ${stats.averageMs.toFixed(1)} ms, worst ${stats.worstMs.toFixed(1)} ms`;
    },
  });
}

boot();
