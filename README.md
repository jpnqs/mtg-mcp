# mtg-mcp

This MCP server indexes local files from the `docs/` directory at startup and exposes one tool:

- `search-documentation`

## How it works

- On startup, the server scans `docs/` recursively.
- It reads supported file types: `.md`, `.txt`, `.json`, `.html`, `.htm`, `.csv`.
- It chunks text and creates embeddings with `Xenova/all-MiniLM-L6-v2`.
- It keeps the vectors in memory and runs cosine-similarity search.

## Setup

```powershell
cd e:\mtg-mcp
npm install
```

## Add documents

Put your documentation files in:

```text
e:\mtg-mcp\docs\
```

Then restart the MCP server so it re-indexes on startup.

## Run

```powershell
npm run start
```

## MCP tool

### `search-documentation`

Inputs:

- `query` (string, required)
- `topK` (number, optional, default `5`)
- `minScore` (number, optional, default `0.2`)

Returns top matching chunks with score and source file path.
