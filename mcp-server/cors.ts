// Pure CORS header builder. No node: imports.

function trimOrigin(origin: string): string {
  return origin.endsWith("/") ? origin.slice(0, -1) : origin;
}

export function corsHeaders(
  requestOrigin: string | undefined,
  allowed: string,
): Record<string, string> {
  if (requestOrigin === undefined || trimOrigin(requestOrigin) !== allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, accept, mcp-protocol-version",
    "Access-Control-Max-Age": "86400",
  };
}
