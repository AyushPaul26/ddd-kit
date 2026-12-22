import { Command } from '../../application/commands/command.js';
import type { ICommandBus } from '../../application/commands/command-bus.js';
import { Query } from '../../application/queries/query.js';
import type { IQueryBus } from '../../application/queries/query-bus.js';

/**
 * A tool the registry exposes over MCP: it builds the command or query from the serialized
 * MCP tool input (`arguments` of the `tools/call` request) and knows how to serialize its result.
 */
export interface IMcpTool<TResult = unknown> {
  /** Unique tool name, the name MCP clients list and call. */
  readonly name: string;
  /** What the tool does, shown to MCP clients when they list the tools. */
  readonly description: string;
  /** Builds the command or query from the serialized MCP tool input. */
  readonly createMessage: (input: unknown) => Command<TResult> | Query<TResult>;
  /** Wire format of the result; defaults to JSON, like `JsonMessageSerializer`. A result with no value is sent as `null`. */
  readonly serializeResult?: (result: TResult) => string;
}

/** The minimum a tool advertises to an MCP client: its name and description. */
export interface IMcpToolInfo {
  /** Unique tool name. */
  readonly name: string;
  /** What the tool does. */
  readonly description: string;
}

/** What the registry keeps per tool: the message factory and a result serializer already bound to the tool. */
interface IRegisteredTool {
  readonly description: string;
  readonly createMessage: (input: unknown) => Command<unknown> | Query<unknown>;
  readonly serializeResult: (result: unknown) => string;
}

/**
 * Registry of MCP tools that dispatch commands and queries through the application buses:
 * each tool builds its command or query from the serialized MCP tool input, `dispatch` routes it
 * through the matching bus and returns the result serialized by the tool (JSON by default, the
 * wire format the kit already uses; a result with no value is sent as `null`). `registerMcpTools`
 * puts these tools on an MCP server.
 */
export class McpToolRegistry {
  private readonly tools = new Map<string, IRegisteredTool>();

  constructor(
    private readonly commandBus: ICommandBus,
    private readonly queryBus: IQueryBus,
  ) {}

  /**
   * Adds `tool` under its name. Throws when the name is missing, blank or already registered, so every
   * tool the registry holds is reachable under exactly one name.
   */
  register<TResult>(tool: IMcpTool<TResult>): void {
    if (typeof tool.name !== 'string' || tool.name.trim() === '') {
      throw new Error('McpToolRegistry: the tool name is required');
    }
    if (this.tools.has(tool.name)) {
      throw new Error(`McpToolRegistry: a tool named "${tool.name}" is already registered`);
    }
    const serializeResult = tool.serializeResult?.bind(tool);
    this.tools.set(tool.name, {
      description: tool.description,
      createMessage: (input: unknown) => tool.createMessage(input),
      serializeResult:
        serializeResult === undefined
          ? // A void command resolves to `undefined`, which has no JSON representation:
            // `JSON.stringify` returns `undefined` there though TypeScript types it `string`.
            (result: unknown) => {
              const serialized: string | undefined = JSON.stringify(result);
              return serialized ?? 'null';
            }
          : // The registry only ever calls this with a result this same tool produced, so the
            // tool's own serializer type is the true one; `TResult` is known at registration.
            (result: unknown) => serializeResult(result as TResult),
    });
  }

  /** The registered tools, in registration order, with the name and description they advertise. */
  list(): readonly IMcpToolInfo[] {
    return [...this.tools.entries()].map(([name, tool]) => ({ name, description: tool.description }));
  }

  /** Whether a tool is registered under `name`. */
  has(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Builds the message of the tool named `name` from the serialized MCP tool input and dispatches
   * it through the command or query bus, returning the result serialized by the tool. Throws when
   * no tool is registered under `name`; errors from building the message or from the bus propagate.
   */
  async dispatch(name: string, input: unknown): Promise<string> {
    const tool = this.tools.get(name);
    if (tool === undefined) {
      throw new Error(`McpToolRegistry: no tool registered for name "${name}"`);
    }
    const message = tool.createMessage(input);
    const result =
      message instanceof Command ? await this.commandBus.dispatch(message) : await this.queryBus.ask(message);
    return tool.serializeResult(result);
  }
}