// Locate and launch headless Chrome for the junction scan (task 13.3, design.md F5.3).
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type ChromeEnv = Readonly<Record<string, string | undefined>>;

/** Install paths to try, in order, after `CHROME_PATH`. Pure: only reads the environment it is given. */
export function chromeCandidates(platform: string, env: ChromeEnv): string[] {
  const list: string[] = [];
  if (env.CHROME_PATH && env.CHROME_PATH.trim() !== "") list.push(env.CHROME_PATH.trim());
  if (platform === "win32") {
    // Windows folder variables are set by the OS, not user configuration, so they are read by name and are not listed in the example environment file.
    const os = (name: string) => env[name];
    const roots = [os("PROGRAMFILES"), os("PROGRAMFILES(X86)"), os("LOCALAPPDATA")].filter((r): r is string => !!r);
    for (const r of roots) list.push(join(r, "Google", "Chrome", "Application", "chrome.exe"));
    for (const r of roots) list.push(join(r, "Microsoft", "Edge", "Application", "msedge.exe"));
  } else if (platform === "darwin") {
    list.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium");
  } else {
    list.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium");
  }
  return list;
}

/** First candidate that exists, or null (the scan then reports "skipped: Chrome not found"). `exists` is injectable. */
export function findChrome(env: ChromeEnv, platform: string, exists: (p: string) => boolean = existsSync): string | null {
  return chromeCandidates(platform, env).find((p) => exists(p)) ?? null;
}

export type LaunchedChrome = { process: ChildProcess; profileDir: string; stop: () => void };

/** Chrome flags. Software rendering by default so a run does not depend on the machine GPU; `gpu` keeps the real one. */
export function chromeArgs(port: number, profileDir: string, width: number, height: number, gpu: boolean): string[] {
  const args = [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`,
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", `--window-size=${width},${height}`,
  ];
  if (!gpu) args.push("--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist");
  args.push("about:blank");
  return args;
}

/** Starts Chrome with a throwaway profile in the OS temp folder; `stop` kills it and removes only that folder. */
export function launchChrome(path: string, port: number, width: number, height: number, gpu: boolean): LaunchedChrome {
  const profileDir = mkdtempSync(join(tmpdir(), "scan-fc5-chrome-"));
  const child = spawn(path, chromeArgs(port, profileDir, width, height, gpu), { stdio: "ignore" });
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    child.kill();
    // Chrome may hold files for a moment after it exits; a leftover temp folder is harmless.
    setTimeout(() => { try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ } }, 500).unref();
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* retried above */ }
  };
  return { process: child, profileDir, stop };
}
