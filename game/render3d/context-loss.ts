// Watches a WebGL canvas for context loss and restore. No Three.js import: this stays pure DOM.

/**
 * Subscribes to `webglcontextlost` and `webglcontextrestored` on the canvas.
 * The lost handler calls `preventDefault` so the browser keeps the context handling,
 * then calls `onLost`. Returns a function that removes both listeners.
 */
export function watchContext(
  canvas: HTMLCanvasElement,
  onLost: () => void,
  onRestored: () => void,
): () => void {
  const handleLost = (event: Event): void => {
    event.preventDefault();
    onLost();
  };
  const handleRestored = (): void => {
    onRestored();
  };
  canvas.addEventListener("webglcontextlost", handleLost);
  canvas.addEventListener("webglcontextrestored", handleRestored);
  return () => {
    canvas.removeEventListener("webglcontextlost", handleLost);
    canvas.removeEventListener("webglcontextrestored", handleRestored);
  };
}
