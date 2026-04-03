# Copilot Instructions - MTG MCP Server

This workspace is an MCP (Model Context Protocol) server for Magic: The Gathering.

## Available Tools & When to Use Them

### `get-card`

Use when you need **detailed information about a single, specific card** and you already know its ID.

- ✅ "Get me the card with ID 386616"
- ❌ Don't use this to search - use `query-cards` instead.

### `query-cards`

Use when **searching or filtering** cards by any attribute (name, color, type, set, etc.).

- ✅ "Find all red dragons with CMC 5 or less"
- ✅ "What legendary creatures are in Khans of Tarkir?"
- ✅ Partial name searches, browsing by artist, rarity, format legality
- Returns up to 100 results. Use `page`/`pageSize` for pagination.

### `search-documentation`

Use when the question is about **Magic: The Gathering rules, game mechanics, or concepts** - not about specific cards.

- ✅ "How does trample work?"
- ✅ "What are the steps of the combat phase?"
- ✅ "Explain the stack and priority"
- ❌ Don't use this to look up card data - use `query-cards` instead.

## Decision Flowchart

1. **Is the question about MTG rules or game mechanics?** → `search-documentation`
2. **Do you have a specific card ID?** → `get-card`
3. **Are you searching for cards by name, color, type, etc.?** → `query-cards`
4. **After receiving results of card informations, look also for related rules/mechanics questions and use `search-documentation` for those.**

## General Notes

- Card data comes from the [MTG API](https://magicthegathering.io/).
- Rules documentation is indexed at startup from the `docs/` folder using semantic embeddings.
- The server uses TypeScript with strict mode and runs over stdio transport.

# IMPORTANT

- Don't make assumptions - use the tools to get accurate data.
- If the question is about rules or mechanics, prefer `search-documentation` over card queries
- For card data, use `query-cards` for searching and `get-card` for specific IDs.
