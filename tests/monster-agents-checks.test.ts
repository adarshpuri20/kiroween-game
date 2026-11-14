import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Requirements 17.1, 17.2, 17.3, 18.19: project-level checks for the monster-agents feature.
const root = resolve(__dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

describe('monster-agents project checks', () => {
  it('defines the five verification npm scripts', () => {
    for (const name of ['test', 'test:prop', 'typecheck', 'build', 'check:bundle']) {
      expect(pkg.scripts[name], name).toBeTruthy();
    }
  });

  it('defines the mcp and mcp:http scripts', () => {
    expect(pkg.scripts.mcp).toBeTruthy();
    expect(pkg.scripts['mcp:http']).toBeTruthy();
  });

  it('pins every dependency to an exact version (no ^ or ~)', () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const [name, version] of Object.entries(all)) {
      expect(version, name).not.toMatch(/[\^~]/);
    }
  });

  it('commits the Kiro MCP config and the env example', () => {
    expect(existsSync(resolve(root, '.kiro/settings/mcp.json'))).toBe(true);
    expect(existsSync(resolve(root, '.env.example'))).toBe(true);
  });
});
