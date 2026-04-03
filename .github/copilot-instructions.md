# MTG MCP Server - Copilot Instructions

MCP server for Magic: The Gathering. TypeScript, strict mode, stdio transport.

Card data: [MTG API](https://magicthegathering.io/). Rules docs: indexed from `docs/` at startup via semantic embeddings.

## Tool Selection

Always use tools - never guess or assume card data or rules.

| Tool                   | Purpose                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `get-card`             | Fetch a single card by its known ID. Do not use for searching.                                                                |
| `query-cards`          | Search/filter cards by name, color, type, set, rarity, artist, format, etc. Supports pagination (`page`/`pageSize`, max 100). |
| `search-documentation` | Answer rules and game mechanics questions (trample, stack, combat phases, etc.). Do not use for card lookups.                 |

## Routing

1. Rules or mechanics question - use `search-documentation`.
2. Known card ID - use `get-card`.
3. Card search by any attribute - use `query-cards`.
4. After returning card results, check whether related rules apply and call `search-documentation` if so.
