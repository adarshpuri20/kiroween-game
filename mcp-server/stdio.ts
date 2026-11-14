// Stdio entry: `npm run mcp`. Standard output carries only JSON-RPC; logs go to standard error (8.4).
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server";

async function main(): Promise<void> {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  console.error(`${SERVER_NAME} ${SERVER_VERSION} listening on stdio`);
}

main().catch((err: unknown) => {
  console.error("stdio server failed:", err);
  process.exit(1);
});
