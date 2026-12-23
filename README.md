# x402apis-mcp

An MCP server for [x402apis.com](https://x402apis.com), the independent directory of
[x402](https://x402.org) pay-per-call APIs. It lets an agent find an API for a task, compare
prices and health across providers, and get the exact payment details for a call, with no
accounts or API keys.

x402 APIs charge per request, usually in USDC on Base: the endpoint answers `402 Payment
Required` with its price, the agent signs a payment and resends. x402apis.com checks every
listed endpoint every few hours, so prices and health come from the endpoints themselves.

## Tools

| Tool | What it does |
| --- | --- |
| `find_api` | Search by task ("follower count for x", "weather forecast", "scrape a page"). Returns providers ranked by relevance, with price range, health and their best matching endpoints. |
| `search_endpoints` | The same search, one row per endpoint: compare one kind of call across providers. |
| `get_endpoint` | One endpoint's price, payment options from its 402 (network, asset, amount, pay-to), uptime over 30 days and recent changes. |
| `get_provider` | A provider's summary and all its endpoints, healthy first. |
| `list_categories` | Categories with endpoint counts and median prices. |
| `recent_changes` | Recent price, payout-address and network changes. |

Search ignores filler words and matches common synonyms ("x" finds Twitter, "follower" finds
profile and channel lookups). Filters: `category`, `max_price_usd`, `network` (CAIP-2, e.g.
`eip155:8453`), `healthy_only`, `sort` (`relevance`, `popular`, `cheapest`, `newest`), `page`.

This server only reads the directory. It does not make or pay for calls to the listed APIs;
use an x402 client for that.

## Connect

**Hosted, nothing to install.** Add this URL to any client that supports remote MCP servers
(streamable HTTP): `https://x402apis.com/api/mcp`. Setup for each client:
[x402apis.com/mcp](https://x402apis.com/mcp).

```bash
claude mcp add --transport http x402apis https://x402apis.com/api/mcp
```

## Install locally

For clients that only run local (stdio) servers. Needs Node.js 20 or newer.

**Claude Code**

```bash
claude mcp add x402apis -- npx -y x402apis-mcp
```

**Claude Desktop, Cursor, Windsurf and other clients** (`claude_desktop_config.json`,
`.cursor/mcp.json`, ...):

```json
{
  "mcpServers": {
    "x402apis": {
      "command": "npx",
      "args": ["-y", "x402apis-mcp"]
    }
  }
}
```

## Example

> Find me an API that returns follower counts for X accounts, under a cent a call.

The agent calls `find_api` with `{"query": "follower count for x", "max_price_usd": 0.01,
"healthy_only": true}`, picks an endpoint from the results, then calls `get_endpoint` for its
payment options before paying with its x402 client.

## Without MCP

The same data is available as a free JSON API, described at
[x402apis.com/openapi.json](https://x402apis.com/openapi.json), and every page of the site is
available as markdown (add `.md` to the URL, or see
[x402apis.com/llms.txt](https://x402apis.com/llms.txt)).

## Using the tools in your own server

The package's main export registers the same tools on any `McpServer`, with your own way of
fetching the API. This is how the hosted endpoint at x402apis.com/api/mcp is built:

```js
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { INSTRUCTIONS, registerTools } from 'x402apis-mcp';

const server = new McpServer({ name: 'x402apis', version: '1.0.0' }, { instructions: INSTRUCTIONS });
registerTools(server, { getJson: async (path, params) => /* GET https://x402apis.com + path */ ({}) });
```

## Development

```bash
npm install
npm test
# Try it in the MCP Inspector
npm run inspect
# Point it at a local build of the site
X402APIS_URL=http://localhost:3071 node server.mjs
```

## License

MIT for this code. Directory data from x402apis.com is CC BY 4.0: credit x402apis.com with a link.
