import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import path from 'node:path';
import { Logger } from './src/logger.js';
import { FileIndexer } from './src/file-indexer.js';
import { DocumentLoader } from './src/document-loader.js';
import { GetCardTool } from './src/tools/get-card.js';
import { QueryCardsTool } from './src/tools/query-cards.js';
import { SearchDocumentationTool } from './src/tools/search-documentation.js';

const DOCS_DIR = path.resolve(process.cwd(), 'docs');
const INDEXED_DIR = path.join(DOCS_DIR, '.indexed');
const EMBEDDING_MODEL = 'Xenova/all-MiniLM-L6-v2';
const ALLOWED_EXTENSIONS = new Set(['.md', '.txt', '.json', '.html', '.htm', '.csv']);
const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

const indexer = new FileIndexer({
    embeddingModel: EMBEDDING_MODEL,
    cacheDir: INDEXED_DIR,
});

const loader = new DocumentLoader({
    docsDir: DOCS_DIR,
    allowedExtensions: ALLOWED_EXTENSIONS,
    maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
});

const server = new McpServer({
    name: 'mtg-mcp',
    version: '1.0.0',
    description: 'MCP Server for Magic: The Gathering cards and semantic documentation search from docs/ folder.'
});

const tools = [
    new GetCardTool(),
    new QueryCardsTool(),
    new SearchDocumentationTool(indexer),
];

for (const tool of tools) {
    tool.register(server);
}

async function main() {
    const mainLog = new Logger('server');
    mainLog.header('MTG MCP Server v1.0.0');
    mainLog.info('Starting up...');

    const documents = await loader.loadDocuments();
    await indexer.indexDocuments(documents);

    const transport = new StdioServerTransport();
    await server.connect(transport);
    mainLog.success('Server connected and ready for requests');
}

main().catch((error) => {
    const errorLog = new Logger('server');
    errorLog.error('Fatal error in main()', { error: String(error) });
    process.exit(1);
});
