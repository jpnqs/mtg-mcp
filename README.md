# mtg-mcp

An [MCP](https://modelcontextprotocol.io/) (Model Context Protocol) server for **Magic: The Gathering**. It provides card lookup, card search, and semantic search over local rules/documentation - all accessible as MCP tools.

## Features

- **`get-card`** - Retrieve detailed information about a single card by its ID.
- **`query-cards`** - Search and filter cards by name, color, type, set, rarity, format legality, and more (up to 100 results).
- **`search-documentation`** - Semantic similarity search over local documents in the `docs/` folder (MTG rules, glossaries, etc.).

Card data is sourced from the [MTG API](https://magicthegathering.io/). Documentation search uses local embeddings via [`@xenova/transformers`](https://github.com/xenova/transformers.js) - no external API calls required.

## Installation

```bash
git clone <repo-url> mtg-mcp
cd mtg-mcp
npm install
```

## Configuration

All settings have sensible defaults and work out of the box. To customise, copy the example file and edit as needed:

```bash
cp .env.example .env
```

Every variable uses the `MTG_MCP_` prefix to avoid collisions:

| Variable                      | Default                          | Description                                |
| ----------------------------- | -------------------------------- | ------------------------------------------ |
| `MTG_MCP_DOCS_DIR`            | `./docs`                         | Directory containing documents to index    |
| `MTG_MCP_INDEXED_DIR`         | `./docs/.cache`                  | Cache directory for computed embeddings    |
| `MTG_MCP_EMBEDDING_MODEL`     | `Xenova/all-MiniLM-L6-v2`        | Sentence-transformer model (ONNX)          |
| `MTG_MCP_ALLOWED_EXTENSIONS`  | `.md,.txt,.json,.html,.htm,.csv` | Comma-separated file extensions to include |
| `MTG_MCP_MAX_FILE_SIZE_BYTES` | `20971520` (20 MB)               | Files larger than this are skipped         |
| `MTG_MCP_CHUNK_SIZE_WORDS`    | `220`                            | Number of words per text chunk             |
| `MTG_MCP_CHUNK_OVERLAP_WORDS` | `40`                             | Word overlap between consecutive chunks    |

## Adding documents

Place your documentation files (rules, glossaries, guides, etc.) in the `docs/` directory:

```
docs/
  MTG_Rules.md
  terms_for_new_players.md
```

The server indexes all documents at startup. Embeddings are cached in `docs/.cache/` and only recomputed when the source file changes. Restart the server after adding or updating documents.

## Running

```bash
npm run start
```

### MCP Inspector

To test tools interactively with the [MCP Inspector](https://github.com/modelcontextprotocol/inspector):

```bash
npm run inspect
```

## MCP Tools

### `get-card`

Retrieve a single card by its unique ID.

| Parameter | Type   | Required | Description                             |
| --------- | ------ | -------- | --------------------------------------- |
| `id`      | string | ✅       | The unique identifier of the Magic card |

### `query-cards`

Search for cards using any combination of filters. Returns up to 100 results.

| Parameter       | Type   | Required | Description                                                                  |
| --------------- | ------ | -------- | ---------------------------------------------------------------------------- |
| `name`          | string | -        | Card name (partial match; wrap in quotes for exact)                          |
| `colors`        | string | -        | Card colors (comma = AND, pipe = OR)                                         |
| `colorIdentity` | string | -        | Color identity codes (`R`, `U`, `G`, `B`, `W`)                               |
| `type`          | string | -        | Full type line (e.g. `"Legendary Creature - Angel"`)                         |
| `supertypes`    | string | -        | Supertypes: Basic, Legendary, Snow, World, Ongoing                           |
| `types`         | string | -        | Types: Instant, Sorcery, Artifact, Creature, Enchantment, Land, Planeswalker |
| `subtypes`      | string | -        | Subtypes (e.g. Human, Angel, Equipment)                                      |
| `cmc`           | number | -        | Converted mana cost                                                          |
| `rarity`        | string | -        | Common, Uncommon, Rare, Mythic Rare, Special, Basic Land                     |
| `set`           | string | -        | Set code (e.g. `SOI`, `KTK`)                                                 |
| `setName`       | string | -        | Full set name                                                                |
| `text`          | string | -        | Oracle text                                                                  |
| `flavor`        | string | -        | Flavor text                                                                  |
| `artist`        | string | -        | Artist name                                                                  |
| `power`         | string | -        | Power (creatures only)                                                       |
| `toughness`     | string | -        | Toughness (creatures only)                                                   |
| `loyalty`       | string | -        | Loyalty (planeswalkers only)                                                 |
| `gameFormat`    | string | -        | Format: Commander, Standard, Legacy, Modern, Vintage, etc.                   |
| `legality`      | string | -        | Legality: Legal, Banned, Restricted                                          |
| `language`      | string | -        | Language the card is printed in                                              |
| `layout`        | string | -        | Layout: normal, split, flip, double-faced, token, etc.                       |
| `number`        | string | -        | Card number                                                                  |
| `contains`      | string | -        | Filter by available field (e.g. `imageUrl`)                                  |
| `page`          | number | -        | Page number (default `1`)                                                    |
| `pageSize`      | number | -        | Results per page (max `100`)                                                 |
| `orderBy`       | string | -        | Field to sort results by                                                     |

### `search-documentation`

Semantic similarity search over indexed documents from the `docs/` folder.

| Parameter  | Type   | Required | Default | Description                               |
| ---------- | ------ | -------- | ------- | ----------------------------------------- |
| `query`    | string | ✅       | -       | Natural language search query             |
| `topK`     | number | -        | `5`     | Maximum number of results to return       |
| `minScore` | number | -        | `0.2`   | Minimum cosine similarity threshold (0–1) |

## Project structure

```
server.ts                        # Entry point - wiring & startup
src/
  config.ts                      # Centralised configuration (env overrides)
  tool.ts                        # Abstract Tool<TInput> base class
  file-indexer.ts                # Chunking, embedding, caching & search
  document-loader.ts             # File discovery & reading
  logger.ts                      # Logging utility
  tools/
    get-card.ts                  # GetCardTool
    query-cards.ts               # QueryCardsTool
    search-documentation.ts      # SearchDocumentationTool
docs/                            # Documents indexed for semantic search
  .cache/                      # Cached embeddings (auto-generated)
```

## How search works

1. On startup, `DocumentLoader` scans `docs/` for supported files.
2. `FileIndexer` splits each document into overlapping word chunks.
3. Each chunk is embedded using the configured sentence-transformer model (runs locally via ONNX).
4. Embeddings are cached to `docs/.cache/` - subsequent startups skip unchanged files.
5. When `search-documentation` is called, the query is embedded with the same model and ranked against all chunks by cosine similarity.

## Sample Instructions for Copilot

To get the best results when using this MCP server with Copilot create a instructions file like the following (adjust as needed):

`.github/copilot-instructions.md`

```md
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
```

## License

MIT
