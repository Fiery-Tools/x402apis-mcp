#!/usr/bin/env node
// x402apis MCP server (stdio). Wraps the free x402apis.com read API so an agent can find a
// pay-per-call x402 API for a task, compare prices and health, and get what it needs to pay.
// The tools live in lib/tools.mjs, shared with the hosted endpoint at https://x402apis.com/api/mcp.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { getJson, VERSION } from './lib/api.mjs';
import { INSTRUCTIONS, registerTools } from './lib/tools.mjs';

const server = new McpServer({ name: 'x402apis', version: VERSION }, { instructions: INSTRUCTIONS });
registerTools(server, { getJson });
await server.connect(new StdioServerTransport());
