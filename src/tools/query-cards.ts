import { z } from 'zod';
import * as Magic from 'mtgsdk-ts';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { Tool, type ToolConfig } from '../tool.js';

const inputSchema = z.object({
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
});

type InputSchema = typeof inputSchema;

export class QueryCardsTool extends Tool<InputSchema> {
    readonly name = 'query-cards';

    readonly definition: ToolConfig<InputSchema> = {
        title: 'Query Magic Cards',
        description: 'Search for Magic: The Gathering cards using various filters. Returns up to 100 cards.',
        inputSchema,
    };

    async execute(args: z.infer<InputSchema>): Promise<CallToolResult> {
        const activeFilters = Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined));
        this.log.toolStart(this.name, activeFilters);
        const start = Date.now();

        try {
            const filter: Record<string, string | number> = {};
            for (const [key, value] of Object.entries(args)) {
                if (value !== undefined) {
                    filter[key] = value as string | number;
                }
            }

            const results = await Magic.Cards.where(filter);
            this.log.toolEnd(this.name, Date.now() - start, `${Array.isArray(results) ? results.length : 0} card(s) returned`);
            return {
                content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
            };
        } catch (err) {
            this.log.toolError(this.name, Date.now() - start, String(err));
            throw err;
        }
    }
}
