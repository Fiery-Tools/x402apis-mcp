// Formatter and client tests with canned API responses. No network.
// Run: npm test

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getJson, UserError } from '../lib/api.mjs';
import { endpointsText, endpointText, providersText } from '../lib/format.mjs';

const provider = (n) => ({
  host: `api${n}.example.com`,
  name: `Provider ${n}`,
  description: 'Profile lookups for X, Instagram and TikTok.',
  hosts: 1,
  endpoints: 40,
  matching: 3,
  healthy: 38,
  min_usd: 0.001,
  max_usd: 0.05,
  categories: [{ slug: 'social-media', label: 'Social Media' }],
  networks: ['eip155:8453'],
  calls_30d: 0,
  real_payers_7d: 12,
  claimed: n === 1,
  top_endpoints: [{ id: 100 + n, method: 'POST', url: `https://api${n}.example.com/x/user`, name: 'X user profile', price_usd: 0.002, price: '$0.002', health: 'ok' }],
});

test('providersText lists each provider with ids to follow up and a paging hint', () => {
  const text = providersText({
    filters: { q: 'x followers', healthy_only: true, sort: 'relevance' },
    page: 1,
    pages: 2,
    page_size: 30,
    total_providers: 31,
    total_endpoints: 90,
    providers: [provider(1), provider(2)],
  });
  assert.match(text, /^31 providers \(90 matching endpoints\) for "x followers", healthy only:/);
  assert.match(text, /1\. Provider 1 \(api1\.example\.com\) \[claimed by provider\]/);
  assert.match(text, /\$0\.001 to \$0\.05 a call, 12 real paying wallets/);
  assert.match(text, /\[id 101\] POST https:\/\/api1\.example\.com\/x\/user - X user profile - \$0\.002 - healthy/);
  assert.match(text, /Pass page: 2 for the next 30 providers/);
});

test('providersText shows only the top few by default, and says how to see more', () => {
  const r = { filters: { q: 'a' }, page: 1, pages: 1, page_size: 30, total_providers: 12, total_endpoints: 30, providers: Array.from({ length: 12 }, (_, i) => provider(i + 1)) };
  const text = providersText(r, 10);
  assert.match(text, /^10\. Provider 10/m);
  assert.doesNotMatch(text, /^11\. /m);
  assert.match(text, /Showing the top 10 of 12 on this page; raise limit/);
});

test('an empty search suggests what to do next', () => {
  const text = providersText({ filters: { q: 'zzz' }, page: 1, pages: 1, page_size: 30, total_providers: 0, total_endpoints: 0, providers: [] });
  assert.match(text, /No providers match "zzz"/);
});

test('endpointsText numbers rows across pages', () => {
  const e = { id: 7, method: 'GET', url: 'https://a.example/w', name: 'Weather', price: '$0.01', health: 'timeout', provider: { host: 'a.example' }, categories: [] };
  const text = endpointsText({ filters: { q: 'weather' }, page: 2, pages: 3, page_size: 30, total_endpoints: 61, endpoints: [e] });
  assert.match(text, /^31\. \[id 7\] GET https:\/\/a\.example\/w/m);
  assert.match(text, /down \(timeout\)/);
});

test('endpointText shows payment options and how to pay', () => {
  const text = endpointText({
    endpoint: {
      id: 9,
      method: 'POST',
      url: 'https://a.example/x',
      name: 'Thing',
      price: '$0.002',
      scheme: 'exact',
      health: 'ok',
      uptime_30d: 0.998,
      checks_30d: 120,
      provider: { host: 'a.example' },
      categories: [],
      networks: ['eip155:8453'],
      x402_version: 2,
      accepts: [{ scheme: 'exact', network: 'eip155:8453', amount: '2000', asset: '0x8335', payTo: '0xabc' }],
      page: 'https://x402apis.com/endpoints/9',
      recent_changes: [],
    },
  });
  assert.match(text, /Health: healthy, 99\.8% up over 120 checks/);
  assert.match(text, /- exact, eip155:8453, amount 2000 \(atomic units\), asset 0x8335, pay to 0xabc/);
  assert.match(text, /PAYMENT-SIGNATURE/);
});

test('getJson leaves out empty params and turns 404 into a readable error', async () => {
  let seen;
  const ok = async (url) => {
    seen = String(url);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  await getJson('/api/v1/providers', { q: 'a b', category: undefined, status: false, page: 2 }, ok);
  assert.equal(new URL(seen).search, '?q=a+b&page=2');

  const missing = async () => new Response(JSON.stringify({ error: 'no listed endpoint with that id' }), { status: 404 });
  await assert.rejects(getJson('/api/v1/endpoints/1', {}, missing), (e) => e instanceof UserError && e.message === 'no listed endpoint with that id.');
});
