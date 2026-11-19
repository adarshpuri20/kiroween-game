// Starts and stops the Vite dev server the junction scan loads (task 13.3, design.md F5.3).
//
// Deviation from the design text, which said "Vite preview of dist/": the frame-check hook (`window.__frameCheck`)
// is installed only under `import.meta.env.DEV` and a production build contains none of it, so the scan serves the
// game through the project-local `vite` dev server on a free port (never 5173, so the user's dev server is untouched).
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

/** Asks the OS for a free TCP port on loopback. */
export function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const s = createServer();
    s.once("error", rej);
    s.listen(0, "127.0.0.1", () => {
      const addr = s.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      s.close(() => (port > 0 ? res(port) : rej(new Error("no free port"))));
    });
  });
}

export type GameServer = { url: string; stop: () => void };

/** Runs `node node_modules/vite/bin/vite.js` (project-local, no shell) and waits until it answers on its port. */
export async function startGameServer(): Promise<GameServer> {
  const port = await freePort();
  const viteBin = fileURLToPath(new URL("../../node_modules/vite/bin/vite.js", import.meta.url));
  const child: ChildProcess = spawn(
    process.execPath,
    [viteBin, "--config", "game/vite.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    { cwd: repoRoot, stdio: "ignore" },
  );
  let exited = false;
  child.once("exit", () => { exited = true; });
  const url = `http://127.0.0.1:${port}`;
  const stop = () => { if (!exited) child.kill(); };
  for (let i = 0; i < 120; i++) {
    if (exited) throw new Error("the Vite server exited before it was ready");
    try {
      if ((await fetch(`${url}/`)).ok) return { url, stop };
    } catch { /* not listening yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  stop();
  throw new Error("the Vite server did not answer within 30 s");
}
