// Pure configuration parsing for the MCP server. No node: imports, no I/O.

export const DEFAULT_PORT = 8787;
export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_ORIGIN = "http://localhost:5173";
export const PORT_ERROR_MESSAGE = "MCP_PORT must be an integer from 1 to 65535";

export type PortResult =
  | { readonly ok: true; readonly port: number }
  | { readonly ok: false; readonly error: string };

/** Unset gives the default; otherwise the text must be decimal digits for 1..65535. */
export function parsePort(value: string | undefined): PortResult {
  if (value === undefined) return { ok: true, port: DEFAULT_PORT };
  if (!/^[0-9]+$/.test(value)) return { ok: false, error: PORT_ERROR_MESSAGE };
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: PORT_ERROR_MESSAGE };
  }
  return { ok: true, port };
}

/** Unset, empty or blank gives loopback; otherwise the trimmed value. */
export function parseHost(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? DEFAULT_HOST : trimmed;
}

/** Unset, empty or blank gives the Vite dev origin; otherwise the trimmed value with any trailing slash removed. */
export function parseOrigin(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  const origin = trimmed === "" ? DEFAULT_ORIGIN : trimmed;
  return origin.endsWith("/") ? origin.slice(0, -1) : origin;
}

export type ServerConfig =
  | {
      readonly ok: true;
      readonly port: number;
      readonly host: string;
      readonly origin: string;
    }
  | { readonly ok: false; readonly error: string };

export function readConfig(
  env: Readonly<Record<string, string | undefined>>,
): ServerConfig {
  const port = parsePort(env["MCP_PORT"]);
  if (!port.ok) return { ok: false, error: port.error };
  return {
    ok: true,
    port: port.port,
    host: parseHost(env["MCP_HOST"]),
    origin: parseOrigin(env["MCP_CORS_ORIGIN"]),
  };
}
