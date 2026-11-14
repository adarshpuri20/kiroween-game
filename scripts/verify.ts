import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export type Step = { name: string; args: string[] };
export type Runner = (step: Step) => number;

export const STEPS: Step[] = [
  { name: "typecheck", args: ["run", "typecheck"] },
  { name: "test", args: ["test"] },
  { name: "build", args: ["run", "build"] },
  { name: "check:bundle", args: ["run", "check:bundle"] },
];

export function runSteps(steps: Step[], run: Runner): number {
  for (const step of steps) {
    const code = run(step);
    if (code !== 0) return code;
  }
  return 0;
}

function npmRunner(step: Step): number {
  const npmCli = process.env["npm_execpath"];
  if (npmCli === undefined) {
    console.error("Run this through npm: npm run verify");
    return 1;
  }
  const result = spawnSync(process.execPath, [npmCli, ...step.args], { stdio: "inherit" });
  return result.status ?? 1;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  process.exit(runSteps(STEPS, npmRunner));
}
