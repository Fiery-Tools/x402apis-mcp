// Turns API responses into compact text for the model: the facts needed to pick an API and
// call it (URL, method, price, health, id for follow-up), without the full JSON.

const usd = (v) => {
  if (v === null || v === undefined) return null;
  if (v === 0) return 'free';
  return `$${v >= 1 ? v.toFixed(2) : String(Number(v.toPrecision(3)))}`;
};

const range = (min, max) => {
  const a = usd(min);
  const b = usd(max);
  if (!a && !b) return 'price unknown';
  if (!a || a === b) return b ?? a;
  return `${a} to ${b}`;
};

const HEALTH = {
  ok: 'healthy',
  not_found: 'down (404)',
  server_error: 'down (5xx)',
  timeout: 'down (timeout)',
  network: 'down (unreachable)',
  client_error: 'needs valid input to answer',
  invalid_402: '402 malformed',
};
const health = (h) => (h ? HEALTH[h] ?? h : 'not checked yet');

/** One line of text, at most n characters. */
const clip = (t, n) => {
  const s = (t ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};

const cats = (c) => (c?.length ? c.map((x) => x.label).join(', ') : null);

const pct = (v) => (v === null || v === undefined ? null : `${(v * 100).toFixed(v >= 0.9995 ? 0 : 1)}%`);

function filterLine(f) {
  const parts = [];
  if (f.q) parts.push(`"${f.q}"`);
  if (f.category) parts.push(`category ${f.category}`);
  if (f.network) parts.push(`network ${f.network}`);
  if (f.max_usd) parts.push(`max ${usd(f.max_usd)}`);
  if (f.healthy_only) parts.push('healthy only');
  if (f.sort && f.sort !== 'relevance') parts.push(`sorted by ${f.sort}`);
  return parts.join(', ') || 'everything';
}

/** Paging hint. `shown` may be fewer than the API's page (the limit option). */
function pageLine(r, noun, shown, total) {
  const hints = [];
  if (shown < total) hints.push(`Showing the top ${shown} of ${total} on this page; raise limit (up to ${r.page_size}) to see more.`);
  if (r.page < r.pages) hints.push(`Pass page: ${r.page + 1} for the next ${r.page_size} ${noun}.`);
  return hints.length ? `\n${hints.join(' ')}` : '';
}

export function providersText(r, limit = 10) {
  if (!r.providers.length) {
    return `No providers match ${filterLine(r.filters)}. Try fewer or broader words, drop filters, or browse list_categories.`;
  }
  const head = `${r.total_providers} providers (${r.total_endpoints} matching endpoints) for ${filterLine(r.filters)}:`;
  const blocks = r.providers.slice(0, limit).map((p, i) => {
    const lines = [
      `${(r.page - 1) * r.page_size + i + 1}. ${p.name} (${p.host})${p.claimed ? ' [claimed by provider]' : ''}`,
      `   ${p.matching} of ${p.endpoints} endpoints match, ${p.healthy} healthy, ${range(p.min_usd, p.max_usd)} a call` +
        (p.real_payers_7d ? `, ${p.real_payers_7d} real paying wallets in 7 days` : ''),
    ];
    if (p.description) lines.push(`   ${clip(p.description, 200)}`);
    for (const t of p.top_endpoints) {
      lines.push(`   - [id ${t.id}] ${t.method} ${t.url} - ${clip(t.name ?? 'unnamed', 80)} - ${t.price ?? 'price unknown'} - ${health(t.health)}`);
    }
    return lines.join('\n');
  });
  return `${head}\n\n${blocks.join('\n\n')}${pageLine(r, 'providers', blocks.length, r.providers.length)}\n\nUse get_endpoint with an id for payment details, or get_provider with a host for all its endpoints.`;
}

export function endpointLine(e, n, withDescription = true) {
  const name = clip(e.name ?? 'unnamed', 80);
  const desc = withDescription && e.description && clip(e.description, 160) !== name ? clip(e.description, 160) : '';
  return (
    `${n ? `${n}. ` : ''}[id ${e.id}] ${e.method} ${e.url}\n` +
    `   ${name} - ${e.price ?? 'price unknown'} - ${health(e.health)} - ${e.provider.host}` +
    (e.categories?.length ? ` - ${cats(e.categories)}` : '') +
    (desc ? `\n   ${desc}` : '')
  );
}

export function endpointsText(r, limit = 15) {
  if (!r.endpoints.length) {
    return `No endpoints match ${filterLine(r.filters)}. Try fewer or broader words, or drop filters.`;
  }
  const head = `${r.total_endpoints} endpoints for ${filterLine(r.filters)}:`;
  const rows = r.endpoints.slice(0, limit).map((e, i) => endpointLine(e, (r.page - 1) * r.page_size + i + 1));
  return `${head}\n\n${rows.join('\n')}${pageLine(r, 'endpoints', rows.length, r.endpoints.length)}\n\nUse get_endpoint with an id for payment details.`;
}

function acceptLine(a) {
  const amount = a.maxAmountRequired ?? a.amount;
  const parts = [a.scheme, a.network, amount !== undefined ? `amount ${amount} (atomic units)` : null, a.asset ? `asset ${a.asset}` : null, a.payTo ? `pay to ${a.payTo}` : null];
  return `   - ${parts.filter(Boolean).join(', ')}`;
}

export function endpointText(r) {
  const e = r.endpoint;
  const lines = [
    `${e.name ?? 'Unnamed endpoint'} [id ${e.id}]`,
    `${e.method} ${e.url}`,
    '',
    `Provider: ${e.provider.host}${e.claimed ? ' (claimed by provider)' : ''}`,
    `Price: ${e.price ?? 'unknown'}${e.scheme === 'upto' ? ' at most (pay for what you use)' : ''}`,
    `Health: ${health(e.health)}${e.last_checked_at ? `, last checked ${e.last_checked_at}` : ''}` +
      (pct(e.uptime_30d) ? `, ${pct(e.uptime_30d)} up over ${e.checks_30d} checks in 30 days` : ''),
  ];
  if (e.down_since) lines.push(`Down since: ${e.down_since}`);
  if (e.categories?.length) lines.push(`Categories: ${cats(e.categories)}`);
  if (e.networks?.length) lines.push(`Networks: ${e.networks.join(', ')}`);
  if (e.onchain_7d?.real_payers) lines.push(`On-chain: ${e.onchain_7d.real_payers} real paying wallets to its payout wallet in 7 days`);
  if (e.resold_from) lines.push(`Resells: ${e.resold_from}`);
  if (e.issues?.length) lines.push(`Issues: ${e.issues.join(', ')}`);
  if (e.description) lines.push('', e.description.trim());
  if (e.accepts?.length) {
    lines.push('', `Payment options (from its 402 response, x402 v${e.x402_version ?? '?'}):`, ...e.accepts.map(acceptLine));
  }
  lines.push(
    '',
    'To call it: send the request without payment, read the 402 payment requirements (PAYMENT-REQUIRED header in x402 v2, JSON body in v1), sign one option with an x402 client, and resend with PAYMENT-SIGNATURE (v2) or X-PAYMENT (v1).',
    `Page: ${e.page}`,
  );
  if (e.recent_changes?.length) {
    lines.push('', 'Recent changes:', ...e.recent_changes.slice(0, 5).map((c) => `   - ${c.at}: ${c.kind} ${JSON.stringify(c.before)} -> ${JSON.stringify(c.after)}`));
  }
  return lines.join('\n');
}

export function providerText(r) {
  const p = r.provider;
  const lines = [
    `${p.name} (${p.host})${p.claimed ? ' [claimed by provider]' : ''}${p.reseller ? ' [reseller gateway]' : ''}`,
    `${p.endpoints} endpoints, ${p.healthy} healthy, ${p.down} down, ${range(p.min_usd, p.max_usd)} a call` + (pct(p.uptime_30d) ? `, ${pct(p.uptime_30d)} up over 30 days` : ''),
  ];
  if (p.hosts.length > 1) lines.push(`Hosts: ${p.hosts.join(', ')}`);
  if (p.categories?.length) lines.push(`Categories: ${cats(p.categories)}`);
  if (p.networks?.length) lines.push(`Networks: ${p.networks.join(', ')}`);
  if (p.docs_url) lines.push(`Docs: ${p.docs_url}`);
  if (p.onchain_7d?.real_payers) lines.push(`On-chain: ${p.onchain_7d.real_payers} real paying wallets in 7 days`);
  lines.push(`Page: ${p.page}`, '', `Endpoints (healthy first), page ${r.page} of ${r.pages}:`);
  lines.push(...r.endpoints.map((e) => endpointLine(e, null, false)));
  if (r.page < r.pages) lines.push('', `Pass page: ${r.page + 1} for more.`);
  return lines.join('\n');
}

export function categoriesText(r) {
  return [
    'Categories (pass the slug as category to find_api or search_endpoints):',
    ...r.categories.map((c) => `- ${c.slug}: ${c.label}, ${c.endpoints} endpoints (${c.healthy} healthy), median ${usd(c.median_usd) ?? 'n/a'}`),
  ].join('\n');
}

export function changesText(r) {
  if (!r.changes.length) return 'No recent changes.';
  return ['Recent changes, newest first:', ...r.changes.map((c) => `- ${c.at}: ${c.text} [id ${c.endpoint.id}] ${c.endpoint.method} ${c.endpoint.url}`)].join('\n');
}
