import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, describe, expect, it } from 'vitest';

import { Command } from '../../application/commands/command.js';
import type { ICommandBus } from '../../application/commands/command-bus.js';
import type { CommandResult } from '../../application/commands/command.js';
import type { QueryResult } from '../../application/queries/query.js';
import type { Query } from '../../application/queries/query.js';
import type { IQueryBus } from '../../application/queries/query-bus.js';
import { ApplicationException } from '../../application/exceptions/application.exception.js';
import { InvalidEmailException } from '../../domain/value-objects/email/invalid-email.exception.js';
import { ErrorStatusRegistry } from '../errors/error-status-registry.js';
import { registerMcpTools } from './server-bridge.js';
import { McpToolRegistry } from './tool-registry.js';

class PlaceOrder extends Command<string> {
  constructor(readonly sku: string) {
    super();
  }
}

/** Command bus stub: records every dispatched command and answers with `result`. */
class StubCommandBus implements ICommandBus {
  readonly dispatched: Command<unknown>[] = [];

  constructor(private readonly result: unknown = undefined) {}

  dispatch<TCommand extends Command<unknown>>(command: TCommand): Promise<CommandResult<TCommand>> {
    this.dispatched.push(command);
    return Promise.resolve(this.result as CommandResult<TCommand>);
  }
}

/** Command bus whose handler always fails with `error`. */
class FailingCommandBus implements ICommandBus {
  constructor(private readonly error: unknown) {}

  async dispatch<TCommand extends Command<unknown>>(): Promise<CommandResult<TCommand>> {
    await Promise.resolve();
    throw this.error;
  }
}

class OutOfStockException extends ApplicationException<typeof OutOfStockException.CODE> {
  static readonly CODE = 'OUT_OF_STOCK';

  constructor() {
    super(OutOfStockException.CODE, 'Out of stock: book');
  }
}

/** Query bus stub that records every asked query; the bridge tests never ask one. */
class StubQueryBus implements IQueryBus {
  readonly asked: Query<unknown>[] = [];

  ask<TQuery extends Query<unknown>>(query: TQuery): Promise<QueryResult<TQuery>> {
    this.asked.push(query);
    return Promise.resolve(undefined as QueryResult<TQuery>);
  }
}

const openServers: Array<{ close(): Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(openServers.splice(0).map((server) => server.close()));
});

async function connectPair(registry: McpToolRegistry, statuses?: ErrorStatusRegistry): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = new Server({ name: 'kit-test', version: '0.0.0' }, { capabilities: { tools: {} } });
  registerMcpTools(registry, server, statuses);
  openServers.push(server);
  const client = new Client({ name: 'kit-test-client', version: '0.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
}

describe('registerMcpTools', () => {
  it('advertises the registered tools with their name and description', async () => {
    const registry = new McpToolRegistry(new StubCommandBus(), new StubQueryBus());
    registry.register<string>({
      name: 'place-order',
      description: 'Places an order',
      createMessage: (input) => new PlaceOrder((input as { sku: string }).sku),
    });

    const client = await connectPair(registry);

    const tools = await client.listTools();
    expect(tools.tools.map((tool) => ({ name: tool.name, description: tool.description }))).toEqual([
      { name: 'place-order', description: 'Places an order' },
    ]);
  });

  it('routes a tools/call through the registry to the command bus and returns the serialized result', async () => {
    const commandBus = new StubCommandBus('order-1');
    const registry = new McpToolRegistry(commandBus, new StubQueryBus());
    registry.register<string>({
      name: 'place-order',
      description: 'Places an order',
      createMessage: (input) => new PlaceOrder((input as { sku: string }).sku),
    });

    const client = await connectPair(registry);

    const result = await client.callTool({ name: 'place-order', arguments: { sku: 'book' } });

    expect(result.content).toEqual([expect.objectContaining({ type: 'text', text: JSON.stringify('order-1') })]);
    expect(commandBus.dispatched).toHaveLength(1);
    expect(commandBus.dispatched[0]).toBeInstanceOf(PlaceOrder);
    expect(commandBus.dispatched[0]).toMatchObject({ sku: 'book' });
  });

  it('answers a void command with null text content and dispatches it exactly once', async () => {
    class DoNothing extends Command {}
    const commandBus = new StubCommandBus();
    const registry = new McpToolRegistry(commandBus, new StubQueryBus());
    registry.register({
      name: 'do-nothing',
      description: 'Does nothing',
      createMessage: () => new DoNothing(),
    });

    const client = await connectPair(registry);

    const result = await client.callTool({ name: 'do-nothing', arguments: {} });

    expect(result.content).toEqual([{ type: 'text', text: 'null' }]);
    expect(commandBus.dispatched).toHaveLength(1);
  });

  it('passes an empty input to the tool when the call carries no arguments', async () => {
    let seenInput: unknown;
    const registry = new McpToolRegistry(new StubCommandBus('order-1'), new StubQueryBus());
    registry.register<string>({
      name: 'place-order',
      description: 'Places an order',
      createMessage: (input) => {
        seenInput = input;
        return new PlaceOrder('book');
      },
    });

    const client = await connectPair(registry);

    await client.callTool({ name: 'place-order' });

    expect(seenInput).toEqual({});
  });

  it('answers -32602 when the registry does not know the tool, without touching the buses', async () => {
    const commandBus = new StubCommandBus();
    const queryBus = new StubQueryBus();
    const client = await connectPair(new McpToolRegistry(commandBus, queryBus));

    const error = await client.callTool({ name: 'ghost', arguments: {} }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(McpError);
    expect(error).toMatchObject({ code: ErrorCode.InvalidParams, data: undefined });
    expect((error as McpError).message).toContain('Unknown tool: ghost');
    expect(commandBus.dispatched).toEqual([]);
    expect(queryBus.asked).toEqual([]);
  });
});

describe('registerMcpTools when a tool fails', () => {
  const SECRET = 'connect ECONNREFUSED postgres://admin:s3cret@10.0.0.4:5432';
  const HIDDEN = errorResult('INTERNAL_ERROR', 500, 'An unexpected error occurred.');

  /** The whole result the client must see, so nothing else of the error can slip through. */
  function errorResult(code: string, status: number, message: string): unknown {
    return { isError: true, content: [{ type: 'text', text: JSON.stringify({ code, status, message }) }] };
  }

  async function callFailingWith(error: unknown, statuses?: ErrorStatusRegistry): Promise<unknown> {
    const registry = new McpToolRegistry(new FailingCommandBus(error), new StubQueryBus());
    registry.register<string>({
      name: 'place-order',
      description: 'Places an order',
      createMessage: () => new PlaceOrder('book'),
    });
    const client = await connectPair(registry, statuses);
    return client.callTool({ name: 'place-order', arguments: {} });
  }

  it.each([
    ['a plain error', new Error(SECRET)],
    ['an error with an integer code and data', Object.assign(new Error(SECRET), { code: 1234, data: { dsn: SECRET } })],
    ['an MCP SDK error', new McpError(ErrorCode.InvalidParams, SECRET, { dsn: SECRET })],
    ['something that is not an error', SECRET],
  ])('hides everything about %s', async (_case, error) => {
    expect(await callFailingWith(error)).toEqual(HIDDEN);
  });

  it('keeps the message of a kit exception that maps below 500', async () => {
    const error = new InvalidEmailException('missing @');
    expect(await callFailingWith(error)).toEqual(errorResult('INVALID_EMAIL', 400, error.message));
  });

  it('hides the message of a context exception until its code is registered', async () => {
    expect(await callFailingWith(new OutOfStockException())).toEqual(
      errorResult('OUT_OF_STOCK', 500, 'An unexpected error occurred.'),
    );
    expect(await callFailingWith(new OutOfStockException(), new ErrorStatusRegistry({ OUT_OF_STOCK: 409 }))).toEqual(
      errorResult('OUT_OF_STOCK', 409, 'Out of stock: book'),
    );
  });

  it('hides an error thrown while building the message or serializing the result', async () => {
    const fail = (): never => {
      throw new Error(SECRET);
    };
    const registry = new McpToolRegistry(new StubCommandBus('order-1'), new StubQueryBus());
    registry.register<string>({ name: 'bad-input', description: 'Fails to build', createMessage: fail });
    registry.register<string>({
      name: 'bad-output',
      description: 'Fails to serialize',
      createMessage: () => new PlaceOrder('book'),
      serializeResult: fail,
    });
    const client = await connectPair(registry);

    expect(await client.callTool({ name: 'bad-input', arguments: {} })).toEqual(HIDDEN);
    expect(await client.callTool({ name: 'bad-output', arguments: {} })).toEqual(HIDDEN);
  });
});
