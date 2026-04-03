import { z } from 'zod';
import * as Magic from 'mtgsdk-ts';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { Tool, type ToolConfig } from '../tool.js';

const inputSchema = z.object({
    id: z.string().describe('The unique identifier of the Magic card'),
});

type InputSchema = typeof inputSchema;

export class GetCardTool extends Tool<InputSchema> {
    readonly name = 'get-card';

    readonly definition: ToolConfig<InputSchema> = {
        title: 'Get Magic Card by ID',
        description: 'Retrieves information about a Magic: The Gathering card by its ID',
        inputSchema,
    };

    async execute(args: z.infer<InputSchema>): Promise<CallToolResult> {
        this.log.toolStart(this.name, { id: args.id });
        const start = Date.now();

        try {
            const result = await Magic.Cards.find(args.id);
            this.log.toolEnd(this.name, Date.now() - start, `Found card: ${(result as unknown as Record<string, unknown>)?.['name'] ?? args.id}`);
            return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            };
        } catch (err) {
            this.log.toolError(this.name, Date.now() - start, String(err));
            throw err;
        }
    }
}
