// Pure CORS header builder. No node: imports.

export function corsHeaders(
  requestOrigin: string | undefined,
  allowed: string,
): Record<string, string> {
  if (requestOrigin === undefined || requestOrigin !== allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, accept, mcp-protocol-version",
  };
}
