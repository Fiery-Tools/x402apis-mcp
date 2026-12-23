// Types for lib/tools.mjs, the package's main export.

/** The parts of McpServer this module uses (from @modelcontextprotocol/sdk/server/mcp.js). */
export interface ToolServer {
  registerTool(name: string, config: Record<string, unknown>, cb: (args: any) => unknown): unknown;
}

/** GET an x402apis.com API path with query params; resolves to parsed JSON, throws UserError for readable failures. */
export type GetJson = (path: string, params?: Record<string, unknown>) => Promise<unknown>;

/** An error worth showing to the model as-is (bad id, unknown host, site down). */
export class UserError extends Error {}

/** Server instructions for the MCP initialize response. */
export const INSTRUCTIONS: string;

/** Registers find_api, search_endpoints, get_endpoint, get_provider, list_categories and recent_changes. */
export function registerTools(server: ToolServer, opts: { getJson: GetJson }): void;
