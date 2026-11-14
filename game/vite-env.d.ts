/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL of the MCP server's POST /mcp endpoint. Unset means local planner only. */
  readonly VITE_MCP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
