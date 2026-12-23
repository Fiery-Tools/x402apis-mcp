import { test } from 'node:test';
import assert from 'node:assert/strict';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { registerTools, UserError } from '../lib/tools.mjs';

async function connect(getJson) {
  const server = new McpServer({ name: 'x402apis', version: 'test' });
  registerTools(server, { getJson });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

test('registers the six tools, all read-only', async () => {
  const client = await connect(async () => ({}));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name), ['find_api', 'search_endpoints', 'get_endpoint', 'get_provider', 'list_categories', 'recent_changes']);
  assert.ok(tools.every((t) => t.annotations.readOnlyHint));
});

test('find_api maps filters to API params; get_provider strips scheme and path', async () => {
  const calls = [];
  const client = await connect(async (path, params) => {
    calls.push([path, params]);
    if (path.startsWith('/api/v1/providers/')) return { provider: { host: 'api.example.com', name: 'Example' }, endpoints: [], page: 1, pages: 1 };
    return { providers: [], total_providers: 0, page: 1, pages: 1, filters: {} };
  });
  await client.callTool({ name: 'find_api', arguments: { query: 'weather', healthy_only: true, max_price_usd: 0.01 } });
  assert.deepEqual(calls[0], ['/api/v1/providers', { q: 'weather', category: undefined, max: 0.01, network: undefined, status: 'healthy', sort: undefined, page: undefined }]);
  await client.callTool({ name: 'get_provider', arguments: { host: 'https://API.example.com/v1/x' } });
  assert.equal(calls[1][0], '/api/v1/providers/api.example.com');
});

test('a UserError comes back as a tool error the model can read', async () => {
  const client = await connect(async () => { throw new UserError('Endpoint not found.'); });
  const r = await client.callTool({ name: 'get_endpoint', arguments: { id: 1 } });
  assert.equal(r.isError, true);
  assert.equal(r.content[0].text, 'Endpoint not found.');
});
