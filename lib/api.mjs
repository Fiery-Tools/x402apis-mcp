// Thin client for the free x402apis.com read API (https://x402apis.com/openapi.json).

import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
export const VERSION = pkg.version;

/** Override for testing against a local build: X402APIS_URL=http://localhost:3071 */
export const BASE_URL = (process.env.X402APIS_URL || 'https://x402apis.com').replace(/\/$/, '');

const TIMEOUT_MS = 45_000;

/** An error worth showing to the model as-is (bad id, unknown host, site down). */
export class UserError extends Error {}

/**
 * GET a JSON path with query params (undefined and empty values are left out).
 * 404 and 400 become a UserError with the API's own message.
 */
export async function getJson(path, params = {}, fetchImpl = fetch) {
  const url = new URL(BASE_URL + path);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    url.searchParams.set(k, String(v));
  }
  let res;
  try {
    res = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': `x402apis-mcp/${VERSION} (+https://github.com/Fiery-Tools/x402apis-mcp)` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    throw new UserError(`Could not reach ${BASE_URL} (${e.name === 'TimeoutError' ? 'timed out' : e.message}). Try again shortly.`);
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if (res.status === 404 || res.status === 400) throw new UserError(body?.error ? `${body.error}.` : `Not found: ${path}`);
  if (!res.ok) throw new UserError(`${BASE_URL} answered ${res.status}. Try again shortly.`);
  return body;
}
