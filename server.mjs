#!/usr/bin/env node
// x402apis MCP server (stdio). Wraps the free x402apis.com read API so an agent can find a
// pay-per-call x402 API for a task, compare prices and health, and get what it needs to pay.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getJson, UserError, VERSION } from './lib/api.mjs';
import { categoriesText, changesText, endpointsText, endpointText, providersText, providerText } from './lib/format.mjs';

const server = new McpServer(
  { name: 'x402apis', version: VERSION },
  {
    instructions:
      'x402apis.com lists pay-per-call APIs that take x402 payments (usually USDC on Base): no accounts or API keys, ' +
      'the agent pays per request. Use find_api first to pick a provider for a task, get_endpoint for the exact price ' +
      'and payment options, get_provider to see everything one provider offers. Prices and health come from each ' +
      "endpoint's own 402 response, checked every few hours.",
  },
);

/** Runs a tool body; a UserError becomes a tool error the model can read, anything else is rethrown. */
const run = (fn) => async (args) => {
  try {
    // Text only: some clients hand structuredContent to the model as well, doubling the size.
    return { content: [{ type: 'text', text: await fn(args) }] };
  } catch (e) {
    if (e instanceof UserError) return { content: [{ type: 'text', text: e.message }], isError: true };
    throw e;
  }
};

const filters = {
  category: z.string().optional().describe('Only this category slug (see list_categories), e.g. "web-search", "finance".'),
  max_price_usd: z.number().positive().optional().describe('Highest price per call in USD, e.g. 0.01.'),
  network: z.string().optional().describe('Only endpoints paid on this CAIP-2 network, e.g. "eip155:8453" for Base.'),
  healthy_only: z.boolean().optional().describe('Only endpoints whose last check returned a valid 402. Default false.'),
  sort: z.enum(['relevance', 'popular', 'cheapest', 'newest']).optional().describe('Default relevance.'),
  page: z.number().int().min(1).max(1000).optional().describe('Results page, 30 a page. Default 1.'),
};
const limit = (n) => z.number().int().min(1).max(30).optional().describe(`How many results to show from the page, default ${n}, at most 30.`);
const filterParams = (a) => ({
  q: a.query,
  category: a.category,
  max: a.max_price_usd,
  network: a.network,
  status: a.healthy_only ? 'healthy' : undefined,
  sort: a.sort,
  page: a.page,
});

server.registerTool(
  'find_api',
  {
    title: 'Find an x402 API for a task',
    description:
      'Search the x402apis.com directory for pay-per-call APIs that do a task, e.g. "follower count for x", ' +
      '"weather forecast", "scrape a web page", "stock prices". Returns providers ranked by relevance, each with its ' +
      'price range, health and best matching endpoints (with ids for get_endpoint). Plain task words work best; ' +
      'filler words are ignored and common synonyms are matched.',
    inputSchema: { query: z.string().min(1).max(100).describe('What the API should do, in plain words.'), ...filters, limit: limit(10) },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  run(async (a) => {
    return providersText(await getJson('/api/v1/providers', filterParams(a)), a.limit ?? 10);
  }),
);

server.registerTool(
  'search_endpoints',
  {
    title: 'Search individual x402 endpoints',
    description:
      'Like find_api, but returns individual endpoints instead of providers: useful to compare one kind of call ' +
      'across providers, e.g. the cheapest healthy "geocode" endpoint.',
    inputSchema: { query: z.string().min(1).max(100).optional().describe('What the endpoint should do. Optional when filtering by category.'), ...filters, limit: limit(15) },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  run(async (a) => {
    return endpointsText(await getJson('/api/v1/endpoints', filterParams(a)), a.limit ?? 15);
  }),
);

server.registerTool(
  'get_endpoint',
  {
    title: 'Get an endpoint: price, payment options, health',
    description:
      "One endpoint's exact price, the payment options from its 402 response (network, asset, amount, pay-to " +
      'address), health and uptime over 30 days, and recent price or payout changes. Use the id from find_api or ' +
      'search_endpoints.',
    inputSchema: { id: z.number().int().positive().describe('Endpoint id, e.g. 213899.') },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  run(async ({ id }) => {
    return endpointText(await getJson(`/api/v1/endpoints/${id}`));
  }),
);

server.registerTool(
  'get_provider',
  {
    title: "Get a provider and its endpoints",
    description: "A provider's summary (price range, uptime, networks, docs link) and its endpoints, healthy first, 30 a page.",
    inputSchema: {
      host: z.string().min(3).describe('The provider host, e.g. "api.getanyapi.com".'),
      page: z.number().int().min(1).optional().describe('Endpoints page. Default 1.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  run(async ({ host, page }) => {
    const h = host.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return providerText(await getJson(`/api/v1/providers/${encodeURIComponent(h)}`, { page }));
  }),
);

server.registerTool(
  'list_categories',
  {
    title: 'List API categories',
    description: 'Every category with its endpoint count and median price. Pass a slug as category to the search tools.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  run(async () => {
    return categoriesText(await getJson('/api/v1/categories'));
  }),
);

server.registerTool(
  'recent_changes',
  {
    title: 'Recent price and payout changes',
    description: 'The newest price moves, payout-address changes and network changes across listed endpoints.',
    inputSchema: {
      kind: z.enum(['price', 'pay_to', 'networks']).optional().describe('Only this kind of change.'),
      limit: z.number().int().min(1).max(100).optional().describe('How many, default 20.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  run(async ({ kind, limit: n }) => {
    return changesText(await getJson('/api/v1/changes', { kind, limit: n ?? 20 }));
  }),
);

await server.connect(new StdioServerTransport());
