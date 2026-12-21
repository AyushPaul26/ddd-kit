import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';

import type { McpToolRegistry } from './tool-registry.js';

/**
 * Registers every tool of `registry` on the MCP SDK `server`: `tools/list` advertises each tool's
 * name and description, and `tools/call` hands the request arguments to the registry, which
 * dispatches the command or query through the buses and returns the serialized result as text
 * content. Build the `server` with the `tools` capability. Errors from the registry (an unknown
 * tool, a handler failure) reach the client as request errors.
 *
 * This is the only place of the kit that imports the MCP SDK; the SDK is an optional peer, so
 * importing the package root installs nothing extra.
 */
export function registerMcpTools(registry: McpToolRegistry, server: Server): void {
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: registry.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      // The tool builds its message from the raw input, so the advertised schema accepts any object.
      inputSchema: { type: 'object' as const },
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const result = await registry.dispatch(request.params.name, request.params.arguments ?? {});
    return { content: [{ type: 'text' as const, text: result }] };
  });
}