import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Logger } from './src/logger.js';
import { FileIndexer, type DocumentInput } from './src/file-indexer.js';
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



async function readDocument(filePath: string) {
    const extension = path.extname(filePath).toLowerCase();
    const raw = await fs.readFile(filePath, 'utf-8');

    if (extension === '.json') {
        try {
            return JSON.stringify(JSON.parse(raw), null, 2);
        } catch {
            return raw;
        }
    }

    if (extension === '.html' || extension === '.htm') {
        return raw
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ');
    }

    return raw;
}

async function listDocsFiles(rootDir: string): Promise<string[]> {
    const filePaths: string[] = [];
    const stack = [rootDir];

    while (stack.length > 0) {
        const current = stack.pop();
        if (!current) {
            continue;
        }

        const entries = await fs.readdir(current, { withFileTypes: true });
        for (const entry of entries) {
            const resolved = path.join(current, entry.name);

            if (entry.isDirectory()) {
                if (entry.name === '.indexed') {
                    continue; // skip the cache directory
                }

                stack.push(resolved);
                continue;
            }

            const extension = path.extname(entry.name).toLowerCase();
            if (ALLOWED_EXTENSIONS.has(extension)) {
                filePaths.push(resolved);
            }
        }
    }

    return filePaths;
}



async function loadDocuments(): Promise<DocumentInput[]> {
    const loadLog = new Logger('loader');

    const docsStats = await fs.stat(DOCS_DIR).catch(() => null);
    if (!docsStats || !docsStats.isDirectory()) {
        loadLog.warn(`Docs folder not found at ${DOCS_DIR}. Create it and restart to enable search.`);
        return [];
    }

    const files = await listDocsFiles(DOCS_DIR);
    loadLog.info(`Discovered ${files.length} document(s) in ${DOCS_DIR}`);

    const documents: DocumentInput[] = [];
    let skippedBySize = 0;

    for (const filePath of files) {
        const stats = await fs.stat(filePath);
        const relativePath = path.relative(DOCS_DIR, filePath).split(path.sep).join('/');

        if (stats.size > MAX_FILE_SIZE_BYTES) {
            loadLog.warn(`Skipped oversized file: ${relativePath} (${(stats.size / 1024 / 1024).toFixed(1)} MB)`);
            skippedBySize += 1;
            continue;
        }

        const text = await readDocument(filePath);
        documents.push({
            relativePath,
            text,
            sourceModifiedMs: stats.mtimeMs,
        });
    }

    if (skippedBySize > 0) {
        loadLog.stat('Skipped (oversized)', skippedBySize);
    }

    return documents;
}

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

    const documents = await loadDocuments();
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
