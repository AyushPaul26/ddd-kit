import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { afterEach, describe, expect, it } from 'vitest';

import { Command } from '../../application/commands/command.js';
import type { ICommandBus } from '../../application/commands/command-bus.js';
import type { CommandResult } from '../../application/commands/command.js';
import type { QueryResult } from '../../application/queries/query.js';
import type { Query } from '../../application/queries/query.js';
import type { IQueryBus } from '../../application/queries/query-bus.js';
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

async function connectPair(registry: McpToolRegistry): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = new Server({ name: 'kit-test', version: '0.0.0' }, { capabilities: { tools: {} } });
  registerMcpTools(registry, server);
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

  it('fails the call when the registry does not know the tool, without touching the buses', async () => {
    const commandBus = new StubCommandBus();
    const registry = new McpToolRegistry(commandBus, new StubQueryBus());

    const client = await connectPair(registry);

    await expect(client.callTool({ name: 'ghost', arguments: {} })).rejects.toThrow(/no tool registered/);
    expect(commandBus.dispatched).toEqual([]);
  });
});