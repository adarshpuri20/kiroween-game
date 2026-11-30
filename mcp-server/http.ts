// Streamable HTTP transport entry: POST /mcp, stateless, JSON responses.
import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { pathToFileURL } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { readConfig } from "./config";
import { corsHeaders } from "./cors";
import { createPresetSource } from "./presets";
import { createServer } from "./server";
import type { ToolDeps } from "./tools";

export const MCP_PATH = "/mcp";
export const HEALTH_PATH = "/health";

export interface RunningHttpServer {
  readonly server: Server;
  readonly port: number;
  /** The address the socket is bound to, as reported by the server. */
  readonly address: string;
  close(): Promise<void>;
}

export type StartResult =
  | { readonly ok: true; readonly running: RunningHttpServer }
  | { readonly ok: false; readonly error: string };

type Env = Readonly<Record<string, string | undefined>>;

function reply(res: ServerResponse, status: number, headers: Record<string, string>): void {
  res.writeHead(status, headers);
  res.end();
}

// One McpServer per request (stateless transport), but one ToolDeps per HTTP server: the preset cache must outlive
// a request, or every plan_move rebuilds the maze from its JSON file (100-700 ms on a small free host).
async function handleMcp(req: IncomingMessage, res: ServerResponse, deps: ToolDeps): Promise<void> {
  const server = createServer(deps);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res);
  } catch (error) {
    process.stderr.write(`mcp-server: request failed: ${String(error)}\n`);
    if (!res.headersSent) reply(res, 500, {});
  }
}

function makeHandler(allowedOrigin: string, deps: ToolDeps) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    const origin = req.headers.origin;
    const cors = corsHeaders(origin, allowedOrigin);
    for (const [name, value] of Object.entries(cors)) res.setHeader(name, value);
    const path = (req.url ?? "").split("?")[0];
    if (path === HEALTH_PATH) {
      if (req.method === "OPTIONS") {
        if (Object.keys(cors).length > 0) return reply(res, 204, {});
        return reply(res, 405, { Allow: "GET, OPTIONS" });
      }
      if (req.method !== "GET") return reply(res, 405, { Allow: "GET, OPTIONS" });
      res.writeHead(200, { "Content-Type": "application/json" });
      return void res.end('{"status":"ok"}');
    }
    if (path !== MCP_PATH) return reply(res, 404, {});
    if (req.method === "OPTIONS") {
      if (Object.keys(cors).length > 0) return reply(res, 204, {});
      return reply(res, 405, { Allow: "POST, OPTIONS" });
    }
    if (req.method !== "POST") return reply(res, 405, { Allow: "POST, OPTIONS" });
    void handleMcp(req, res, deps);
  };
}

/**
 * Starts the server. Never exits the process; failures come back as `{ ok: false }`.
 * `deps` is shared by every request; the default builds one cached preset source for this server.
 */
export function startHttpServer(env: Env, deps: ToolDeps = { presets: createPresetSource() }): Promise<StartResult> {
  const config = readConfig(env);
  if (!config.ok) return Promise.resolve({ ok: false, error: config.error });
  const http = createHttpServer(makeHandler(config.origin, deps));
  return new Promise((resolve) => {
    http.once("error", (error: NodeJS.ErrnoException) => {
      const error_ =
        error.code === "EADDRINUSE"
          ? `MCP_PORT ${config.port} is already in use`
          : `MCP_PORT ${config.port} / MCP_HOST ${config.host} cannot be bound: ${error.message}`;
      resolve({ ok: false, error: error_ });
    });
    http.listen(config.port, config.host, () => {
      const info = http.address() as AddressInfo;
      resolve({
        ok: true,
        running: {
          server: http,
          port: info.port,
          address: info.address,
          close: () =>
            new Promise<void>((done) => {
              http.close(() => done());
              http.closeAllConnections();
            }),
        },
      });
    });
  });
}

export interface MainIo {
  readonly stderr: (text: string) => void;
  readonly exit: (code: number) => void;
}

/** Entry logic with injectable I/O. Returns the running server, or undefined after calling exit(1). */
export async function runHttpServer(
  env: Env,
  io: MainIo = {
    stderr: (text) => void process.stderr.write(text),
    exit: (code) => process.exit(code),
  },
): Promise<RunningHttpServer | undefined> {
  const result = await startHttpServer(env);
  if (!result.ok) {
    io.stderr(`mcp-server: ${result.error}\n`);
    io.exit(1);
    return undefined;
  }
  io.stderr(
    `mcp-server: listening on http://${result.running.address}:${result.running.port}${MCP_PATH}\n`,
  );
  return result.running;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  void runHttpServer(process.env);
}
