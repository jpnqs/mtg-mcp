import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as Magic from 'mtgsdk-ts';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Logger } from './src/logger.js';
import { FileIndexer, type DocumentInput } from './src/file-indexer.js';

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

server.registerTool(
    'get-card',
    {
        title: 'Get Magic Card by ID',
        description: 'Retrieves information about a Magic: The Gathering card by its ID',
        inputSchema: z.object({
            id: z.string().describe('The unique identifier of the Magic card')
        })
    },
    async (args) => {
        const toolLog = new Logger('tool');
        toolLog.toolStart('get-card', { id: args.id });
        const start = Date.now();
        try {
            const result = await Magic.Cards.find(args.id);
            toolLog.toolEnd('get-card', Date.now() - start, `Found card: ${(result as unknown as Record<string, unknown>)?.['name'] ?? args.id}`);
            return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
            };
        } catch (err) {
            toolLog.toolError('get-card', Date.now() - start, String(err));
            throw err;
        }
    }
);

server.registerTool(
    'query-cards',
    {
        title: 'Query Magic Cards',
        description: 'Search for Magic: The Gathering cards using various filters. Returns up to 100 cards.',
        inputSchema: z.object({
            name: z.string().optional().describe('Card name (partial or exact match, wrap in quotes for exact: "Archangel Avacyn")'),
            layout: z.string().optional().describe('Card layout: normal, split, flip, double-faced, token, plane, scheme, phenomenon, leveler, vanguard, aftermath'),
            cmc: z.number().optional().describe('Converted mana cost'),
            colors: z.string().optional().describe('Card colors. Use comma for AND (red,white), pipe for OR (red|white)'),
            colorIdentity: z.string().optional().describe('Color identity by color code (R, U, G, B, W)'),
            type: z.string().optional().describe('Full card type as printed (e.g. "Legendary Creature — Angel")'),
            supertypes: z.string().optional().describe('Card supertypes: Basic, Legendary, Snow, World, Ongoing'),
            types: z.string().optional().describe('Card types: Instant, Sorcery, Artifact, Creature, Enchantment, Land, Planeswalker'),
            subtypes: z.string().optional().describe('Card subtypes (e.g. Human, Angel, Equipment)'),
            rarity: z.string().optional().describe('Card rarity: Common, Uncommon, Rare, Mythic Rare, Special, Basic Land'),
            set: z.string().optional().describe('Set code the card belongs to (e.g. SOI, KTK)'),
            setName: z.string().optional().describe('Full set name the card belongs to'),
            text: z.string().optional().describe('Oracle text of the card'),
            flavor: z.string().optional().describe('Flavor text of the card'),
            artist: z.string().optional().describe('Artist name'),
            number: z.string().optional().describe('Card number (printed at bottom-center of card)'),
            power: z.string().optional().describe('Power of the card (creatures only)'),
            toughness: z.string().optional().describe('Toughness of the card (creatures only)'),
            loyalty: z.string().optional().describe('Loyalty of the card (planeswalkers only)'),
            language: z.string().optional().describe('Language the card is printed in (use with name for foreign name search)'),
            gameFormat: z.string().optional().describe('Game format: Commander, Standard, Legacy, Modern, Vintage, etc.'),
            legality: z.string().optional().describe('Legality in a given format: Legal, Banned, Restricted'),
            page: z.number().optional().describe('Page number for pagination (default: 1)'),
            pageSize: z.number().optional().describe('Number of results per page (max: 100)'),
            orderBy: z.string().optional().describe('Field to order results by'),
            contains: z.string().optional().describe('Filter cards that have a specific field available (e.g. imageUrl)'),
        })
    },
    async (args) => {
        const toolLog = new Logger('tool');
        const activeFilters = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined));
        toolLog.toolStart('query-cards', activeFilters);
        const start = Date.now();
        try {
            const filter: Record<string, string | number> = {};
            for (const [key, value] of Object.entries(args)) {
                if (value !== undefined) {
                    filter[key] = value as string | number;
                }
            }
            const results = await Magic.Cards.where(filter);
            toolLog.toolEnd('query-cards', Date.now() - start, `${Array.isArray(results) ? results.length : 0} card(s) returned`);
            return {
                content: [{ type: 'text', text: JSON.stringify(results, null, 2) }]
            };
        } catch (err) {
            toolLog.toolError('query-cards', Date.now() - start, String(err));
            throw err;
        }
    }
);

server.registerTool(
    'search-documentation',
    {
        title: 'Search Documentation',
        description: 'Semantic similarity search over local documents indexed from the docs folder at startup.',
        inputSchema: z.object({
            query: z.string().describe('Natural language query for documentation search'),
            topK: z.number().optional().default(5).describe('Max number of matching chunks to return'),
            minScore: z.number().optional().default(0.2).describe('Minimum cosine similarity threshold between 0 and 1')
        })
    },
    async (args) => {
        const toolLog = new Logger('tool');
        toolLog.toolStart('search-documentation', { query: args.query, topK: args.topK, minScore: args.minScore });
        const start = Date.now();

        if (indexer.totalChunks === 0) {
            toolLog.toolError('search-documentation', Date.now() - start, 'No indexed content available');
            return {
                content: [{
                    type: 'text',
                    text: JSON.stringify({
                        query: args.query,
                        indexedFiles: indexer.indexedFileCount,
                        indexedChunks: indexer.totalChunks,
                        lastIndexedAt: indexer.lastIndexedAt,
                        message: 'No indexed content found. Add files to docs/ and restart the MCP server.',
                    }, null, 2),
                }],
                isError: true,
            };
        }

        try {
            const results = await indexer.search(args.query, args.topK, args.minScore);

            const topScore = results.length > 0 ? results[0]?.score ?? 0 : 0;
            toolLog.toolEnd('search-documentation', Date.now() - start, `${results.length} result(s), top score: ${topScore}`);

            return {
                content: [{
                    type: 'text',
                    text: JSON.stringify({
                        query: args.query,
                        indexedFiles: indexer.indexedFileCount,
                        indexedChunks: indexer.totalChunks,
                        lastIndexedAt: indexer.lastIndexedAt,
                        resultCount: results.length,
                        results,
                    }, null, 2),
                }]
            };
        } catch (err) {
            toolLog.toolError('search-documentation', Date.now() - start, String(err));
            throw err;
        }
    }
);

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
