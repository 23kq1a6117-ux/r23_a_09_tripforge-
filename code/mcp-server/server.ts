// Optional MCP server: exposes the SAME tool definitions the mobile app uses (geocode_place, get_weather_forecast, search_places,
// search_flights, search_hotels, get_exchange_rates) over the Model Context Protocol, so the report's MCP architecture is real and demo-able.
// NOT tested in the environment where this was written (the MCP SDK could not be installed there). If the SDK API changed, adjust the
// two `server.tool` / `connect` calls; the tool handlers themselves are the tested ones.
//   cd mcp-server && npm install && SERPAPI_KEY=your_key npm start
//   or inspect it:   npm run inspect
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { TOOLS } from '../app-files/src/core/tools';
import { Http } from '../app-files/src/core/net';

const http = new Http();
const settings = { serpApiKey: process.env.SERPAPI_KEY };
const server = new McpServer({ name: 'tripforge', version: '1.0.0' });

// Convert the flat JSON-Schema each tool declares into a zod shape.
function shape(schema: any): Record<string, z.ZodTypeAny> {
  const out: Record<string, z.ZodTypeAny> = {};
  for (const [k, v] of Object.entries<any>(schema.properties || {})) {
    let t: z.ZodTypeAny = v.type === 'number' || v.type === 'integer' ? z.number() : z.string();
    if (!(schema.required || []).includes(k)) t = t.optional();
    out[k] = t.describe(k);
  }
  return out;
}

for (const tool of TOOLS) {
  server.tool(tool.name, tool.description, shape(tool.inputSchema), async (args: any) => {
    try {
      const result = await tool.handler(args, { http, settings });
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
    } catch (e: any) {
      return { isError: true, content: [{ type: 'text' as const, text: String(e?.message || e) }] };
    }
  });
}

await server.connect(new StdioServerTransport()); // never print to stdout here: it carries the protocol
console.error('TripForge MCP server running on stdio');
