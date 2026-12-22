import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';

import { ErrorStatusRegistry } from '../errors/error-status-registry.js';
import { toMcpErrorResult } from './mcp-error.js';
import type { McpToolRegistry } from './tool-registry.js';

/**
 * Registers every tool of `registry` on the MCP SDK `server`: `tools/list` advertises each tool's
 * name and description, and `tools/call` hands the request arguments to the registry, which
 * dispatches the command or query through the buses and returns the serialized result as text
 * content. Build the `server` with the `tools` capability.
 *
 * A tool that fails answers a result with `isError: true`, built by `toMcpErrorResult`: `statuses` maps
 * the exception codes, and only exceptions below 500 show their message, so register the codes of your
 * contexts there. An unknown tool is a request error, `-32602` (invalid params).
 *
 * The SDK is an optional peer that only this subpath of the kit imports, so importing the package
 * root installs nothing extra.
 */
export function registerMcpTools(
  registry: McpToolRegistry,
  server: Server,
  statuses: ErrorStatusRegistry = new ErrorStatusRegistry(),
): void {
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: registry.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      // The tool builds its message from the raw input, so the advertised schema accepts any object.
      inputSchema: { type: 'object' as const },
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: input = {} } = request.params;
    if (!registry.has(name)) throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
    try {
      return { content: [{ type: 'text' as const, text: await registry.dispatch(name, input) }] };
    } catch (error) {
      return toMcpErrorResult(error, statuses);
    }
  });
}
