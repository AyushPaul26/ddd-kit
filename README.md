# @jsisques/ddd-kit

[![npm version](https://img.shields.io/npm/v/@jsisques/ddd-kit)](https://www.npmjs.com/package/@jsisques/ddd-kit)

Framework-free DDD building blocks for TypeScript: aggregate root with domain events, value objects, criteria and paginated results.

The kit defines how to work: the contracts, base classes and conventions of every layer, with the framework-free logic of patterns such as event sourcing and the outbox, and in-memory adapters for tests and prototypes. Real adapters (databases, brokers, frameworks) belong to each application ([ADR-0010](docs/decisions/0010-the-kit-defines-how-to-work.md)).

> Work in progress. `0.1.0` ships the `domain` layer; the other layers are on their way to `0.2.0`. What comes next is in the [roadmap](ROADMAP.md), and the decisions behind it in the [ADRs](docs/decisions/README.md).

## Domain

| Area | Exports |
| --- | --- |
| Aggregates | `AggregateRoot` (extends `Entity`; event buffer, optimistic-locking version), `Builder`, `IBuilderFactory` |
| Entities | `Entity` (identity, null-safe equality by id) |
| Events | `DomainEvent`, `IEventMetadata`, `IEventMetadataInput`, `generateEventMetadata` (the envelope: `eventId` UUID v7, aggregate id, type and version, `occurredAt` from the caller) |
| Value objects | `ValueObject`, `StringValueObject`, `NumberValueObject`, `BooleanValueObject`, `DateValueObject`, `EnumValueObject`, `UuidValueObject`, `generateUuidV7`, `EmailValueObject`, `UrlValueObject`, `SlugValueObject`, `LocaleValueObject`, `TimezoneValueObject`, `IpValueObject`, `PhoneValueObject`, `PhoneCodeValueObject`, `FilenameValueObject`, `MimeTypeValueObject`, `LengthUnitValueObject`, `NumericRangeValueObject`, `DimensionsValueObject`, `VectorValueObject`, `ColorValueObject`, `HexValueObject`, `JsonValueObject` |
| Exceptions | `DomainException`, `FieldIsRequiredException` and one `Invalid*Exception` per value object |
| Querying | `Criteria`, `IFilter`, `FilterOperator` (`FILTER_OPERATOR`), `ISort`, `SortDirection` (`SORT_DIRECTION`), `IPagination`, `PaginatedResult`, `FilterFieldRegistry` |
| Repositories | `IReadRepository` (returns read models), `IWriteRepository` (`save`, `findById`, `delete`), `VersionConflictException` (a stale save) |

Every exception declares its code once as `static readonly CODE` and passes it as the `DomainException<TCode>` type argument, so `error.code` is typed as that literal. Compare against the class constant instead of a string:

```ts
if (error instanceof DomainException && error.code === InvalidUuidException.CODE) {
  // map to a 400 response
}
```

Each bounded context defines its own exceptions the same way; there is no central list of codes.

Each event class declares its stable name once as `static readonly EVENT_NAME`, in SCREAMING_SNAKE_CASE like the exception `CODE`; serialization and routing use it, never the class name, which a minifier can change. The domain never reads the clock: `occurredAt` is required, and the application layer takes the time from an `IClock` and passes it in.

```ts
class OrderPlaced extends DomainEvent {
  static readonly EVENT_NAME = 'ORDER_PLACED';

  constructor(occurredAt: Date, aggregateId: string, aggregateType: string, aggregateVersion: number) {
    super(generateEventMetadata({ occurredAt, aggregateId, aggregateType, aggregateVersion }));
  }
}

new OrderPlaced(clock.now(), order.id.value, 'Order', order.version);
```

Composite value-object primitives must be declared with a `type` alias: an `interface` has no index signature and is rejected by `ValueObjectPrimitives`.

## Application

| Area | Exports |
| --- | --- |
| Commands | `Command<TResult>`, `CommandResult`, `ICommandHandler`, `ICommandBus` (`dispatch`) |
| Queries | `Query<TResult>`, `QueryResult`, `IQueryHandler`, `IQueryBus` (`ask`) |
| Events | `IEventHandler`, `IEventBus` (`publish`) |
| Clock | `IClock` (`now`) |
| Middleware | `IBusMiddleware` (`handle`), a cross-cutting concern that wraps every bus operation. For `publish` the middleware receives the whole batch of events as one message, and `next` may be called at most once |
| Execution context | `IExecutionContext`, `IHandledMessage`, the `IExecutionContextStore` port with `configureExecutionContextStore`, `runWithMessage`, `currentHandledMessage` and `currentExecutionContext`: the context of the message being handled travels without being passed by hand ([ADR-0014](docs/decisions/0014-buses-take-middleware-and-carry-an-execution-context.md)) |
| Persistence | `IUnitOfWork` (`run(work)`): the transaction a command runs in. The changes registered inside the work commit when it succeeds and are discarded when it throws ([ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)) |
| Projections | `IProjection` (`checkpoint`, `project`, `rebuild`): consumes events and updates a read model. Its checkpoint is a position of `readAll`, and rebuilding clears the read model and reads from position 0 ([ADR-0019](docs/decisions/0019-projections-rebuild-from-the-global-stream-sagas-wait-for-design.md)) |
| Exceptions | `ApplicationException`, with the same `static readonly CODE` pattern as `DomainException` |

A command or query declares what its handler returns, so the bus returns that type. Handlers return their value and fail by throwing ([ADR-0003](docs/decisions/0003-handlers-fail-with-typed-exceptions.md)).

```ts
class PlaceOrder extends Command<string> {
  constructor(readonly sku: string) {
    super();
  }
}

const orderId = await commandBus.dispatch(new PlaceOrder('book')); // string
```

## Infrastructure

In-memory adapters with no framework, for tests and prototypes. Nothing survives a restart.

| Area | Exports |
| --- | --- |
| Buses | `InMemoryCommandBus`, `InMemoryQueryBus` (`register`), `InMemoryEventBus` (`subscribe`), `HandlerNotFoundException`, `HandlerAlreadyRegisteredException`; each bus runs its registered middlewares in registration order (`use`), and `dispatch` / `ask` take an optional execution context |
| Execution context | `AsyncLocalStorageExecutionContextStore`: the `AsyncLocalStorage` store for Node, isolating concurrent runs; configure it once at the composition root, and events recorded while handling take its context automatically |
| Querying | `applyCriteria`: filters, sorts and paginates an array as a database would |
| Repositories | `InMemoryWriteRepository` (optimistic locking by `version`, publishes the recorded events after storing), `InMemoryReadRepository` (`put`, `remove`, `findByCriteria`) |
| Persistence | `IPersistenceMapper` (`toDomain`, `toPersistence`), maps an aggregate to and from the model that persistence stores |
| Unit of work | `InMemoryUnitOfWork` (in-memory transaction: `registerChange` adds a change to the running work, commits run in registration order, a throwing work discards them), `UnitOfWorkCommandBusMiddleware` (`bus.use` runs each command inside the unit of work), `UnitOfWorkNotActiveException` |
| Clock | `SystemClock`, `FixedClock` (a frozen instant for tests) |

The aggregate is never the stored model: `toPersistence` flattens the aggregate into the shape the database stores, and `toDomain` reconstitutes the aggregate from it ([ADR-0015](docs/decisions/0015-persistence-unit-of-work-event-store-and-snapshots.md)).

```ts
import { AggregateRoot, UuidValueObject } from '@jsisques/ddd-kit/domain';
import type { IPersistenceMapper } from '@jsisques/ddd-kit/infrastructure';

interface IAccountModel {
  id: string;
  name: string;
  version: number;
}

class Account extends AggregateRoot<UuidValueObject> {
  constructor(id: UuidValueObject, readonly name: string, version = 0) {
    super(id, version);
  }
}

class AccountMapper implements IPersistenceMapper<Account, IAccountModel> {
  toDomain(model: IAccountModel): Account {
    return new Account(new UuidValueObject(model.id), model.name, model.version);
  }

  toPersistence(aggregate: Account): IAccountModel {
    return { id: aggregate.id.value, name: aggregate.name, version: aggregate.version };
  }
}
```

## Transport

The backend side of HTTP, framework-free: it builds bodies and reads input, and the application's framework sends them.

| Area | Exports |
| --- | --- |
| Errors | `toProblemDetails` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)), `PROBLEM_JSON_MEDIA_TYPE`, `ErrorStatusRegistry`, `InvalidRequestException` |
| Auth | `IAuthenticator`, `IAuthorizer`, `IPrincipal`, `toAuthContext`, `UnauthenticatedException`, which answers 401 |
| Context | `executionContextFromHeaders`, which reads `x-correlation-id` and `traceparent` into the execution context; the user and tenant stay null until the auth ports fill them |
| Validation | `validateInput`, for any [Standard Schema](https://standardschema.dev/) (Zod, Valibot, ArkType...) |
| Querying | `parseCriteria`, which reads `filter[name][contains]=ana&sort=-createdAt&page=2&pageSize=20` |
| Idempotency | `dispatchIdempotently`, which reads the `Idempotency-Key` header and drops a repeated key through the inbox |
| Health | `toLivenessResponse`, `toReadinessResponse`, which turn a health report into a 200 or 503 response; liveness carries the status only, readiness every indicator |

Each bounded context registers the HTTP status of its own exception codes; the kit's are already registered and anything unregistered answers 500 ([ADR-0006](docs/decisions/0006-http-status-comes-from-a-per-context-registry.md)).

```ts
const statuses = new ErrorStatusRegistry({ [OrderNotFoundException.CODE]: 404 });

try {
  const input = await validateInput(placeOrderSchema, request.body);
  // ...
} catch (error) {
  const problem = toProblemDetails(error, { registry: statuses, instance: request.path });
  reply.status(problem.status).type(PROBLEM_JSON_MEDIA_TYPE).send(problem);
}
```

The pieces fit together like this: build the context from the headers, authenticate the token, and spread the principal over the context passed to the bus.

```ts
import {
  executionContextFromHeaders,
  toAuthContext,
  UnauthenticatedException,
} from '@jsisques/ddd-kit/transport';

const context = executionContextFromHeaders(request.headers);
const token = readToken(request); // the application reads its own token; the kit never parses it
if (token === undefined) throw new UnauthenticatedException(); // no token: 401, or run as anonymous if the operation allows it

const principal = await authenticator.authenticate(token); // rejects with UnauthenticatedException on an invalid token
await commandBus.dispatch(new PlaceOrder('book'), { ...context, ...toAuthContext(principal) });
reply.header('x-correlation-id', context.responseCorrelationId); // the id to echo on the response
```

## Presentation

The frontend side, with no UI framework.

| Area | Exports |
| --- | --- |
| Errors | `toProblemDetailsError`, `ProblemDetailsError` (`code`, `fieldErrors`, `formErrors`) |
| Querying | `criteriaToQueryString`, `toPageViewModel` (`totalPages`, `hasPrevious`, `hasNext`) |
| State | `RequestState` (`idle`, `loading`, `success`, `error`) |

## MCP

`@jsisques/ddd-kit/mcp` exposes a registry of MCP tools that dispatch commands and queries through the application buses. Each tool builds its command or query from the serialized MCP tool input and serializes the result the bus returns (JSON by default; a result with no value is sent as `null`); `registerMcpTools` puts the tools on an [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk) `Server`, whose `tools/call` requests reach the buses.

The MCP SDK is an optional peer dependency: importing the package root or any other subpath needs nothing extra.

```ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { McpToolRegistry, registerMcpTools } from '@jsisques/ddd-kit/mcp';
import { ErrorStatusRegistry } from '@jsisques/ddd-kit/transport';

const registry = new McpToolRegistry(commandBus, queryBus);

registry.register<string>({
  name: 'place-order',
  description: 'Places an order',
  createMessage: (input) => new PlaceOrder((input as { sku: string }).sku),
});

const server = new Server({ name: 'shop', version: '1.0.0' }, { capabilities: { tools: {} } });
const statuses = new ErrorStatusRegistry({ OUT_OF_STOCK: 409 }); // the codes of your contexts
registerMcpTools(registry, server, statuses);
```

A tool that fails answers a result with `isError: true` whose text is the JSON of `{ code, status, message }`. The status comes from the `ErrorStatusRegistry`, which is optional and defaults to the kit's own codes: below 500 the exception message is kept, from 500 on it is generic so internals do not leak. An unregistered code counts as 500. An unknown tool is a request error, `-32602`.

## GraphQL

`@jsisques/ddd-kit/graphql` turns the arguments of a GraphQL query into the kit's `Criteria`: filters with the typed shape of the `filter[<field>][<operator>]` parameters of ADR-0008, sorts and 1-based pagination. An explicit `null` argument counts as not given: `{ page: null }` is the same as `{}`. It also maps anything thrown to a `GraphQLError` whose `code` and `status` extensions come from the transport status registry, the GraphQL counterpart of `toProblemDetails`: below 500 the exception message is kept, from 500 on it is generic so internals do not leak. The `issues` of an `InvalidRequestException` travel in the `errors` extension, as `toProblemDetails` sends them, so the client knows which argument is wrong; `toProblemDetailsErrorFromGraphQL` reads them back in the front end. An error graphql-js already wrapped, as a hook such as `formatError` receives it, is mapped by its original error and keeps its path and locations. A `GraphQLError` with no original error is returned as it is: graphql-js raised it, it was already mapped, or a resolver threw it on purpose, and then its message reaches the client. The mapped error keeps what it was mapped from as the standard `cause` property, so the server can log the real cause; it is not serialized to the client, and `originalError` stays `undefined`, because GraphQL Yoga and Envelop would mask the error otherwise.

`toCriteria` checks operators, directions and filter values at runtime, and throws an `InvalidRequestException` with one issue per wrong argument: a filter without `value`, an object as a value or a `null` item in a list never reaches the `Criteria`. An explicit `null` is a valid filter value, except with `in`.

`toCriteria` and `toPagination` take the page size options of `parseCriteria` as a second argument: `defaultPageSize` paginates every query, and `maxPageSize` rejects a larger `pageSize`. Both are optional, and without `maxPageSize` any page size is accepted.

`toCriteria` does not check which fields are allowed: that stays the caller's `FilterFieldRegistry` rule, run on the result. `graphql` is an optional peer dependency: importing the package root or any other subpath needs nothing extra.

```ts
import { FilterFieldRegistry } from '@jsisques/ddd-kit';
import { toCriteria, toGraphQLError } from '@jsisques/ddd-kit/graphql';
import { ErrorStatusRegistry } from '@jsisques/ddd-kit/transport';

const criteria = toCriteria(
  {
    filters: [{ field: 'status', operator: 'eq', value: 'active' }],
    sorts: [{ field: 'createdAt', direction: 'desc' }],
    pagination: { page: 1, pageSize: 20 },
  },
  { defaultPageSize: 20, maxPageSize: 100 },
);

const fields = new FilterFieldRegistry({ status: ['eq', 'in'], createdAt: ['eq'] });
fields.assertAllowed(criteria); // throws InvalidFilterFieldException on an unknown field or operator

// toGraphQLError takes the error a resolver caught or the one a hook such as formatError receives.
const registry = new ErrorStatusRegistry();
const cause = new Error('boom'); // whatever the resolver or the hook got
const error = toGraphQLError(cause, registry); // extensions: { code, status }, plus errors for an InvalidRequestException
```

## Install

```sh
pnpm add @jsisques/ddd-kit
```

## Layers

Each layer ships as its own subpath export. The package root re-exports `domain`.

| Import | Layer | May depend on |
| --- | --- | --- |
| `@jsisques/ddd-kit/domain` | Aggregates, value objects, domain events, criteria, repository ports | nothing |
| `@jsisques/ddd-kit/application` | Commands, queries, handlers, use-case results, application ports | domain |
| `@jsisques/ddd-kit/infrastructure` | Framework-free adapters for domain and application ports | domain, application |
| `@jsisques/ddd-kit/presentation` | Frontend: view models, presenters, UI-facing mapping | domain, application |
| `@jsisques/ddd-kit/transport` | Backend: request parsing, response envelopes, error mapping | domain, application |
| `@jsisques/ddd-kit/mcp` | MCP tools that dispatch commands and queries through the buses (optional peer: `@modelcontextprotocol/sdk`) | domain, application, transport |
| `@jsisques/ddd-kit/graphql` | Criteria and pagination inputs for GraphQL resolvers, and the mapping of exceptions to GraphQL errors (optional peer: `graphql`) | domain, application, transport |

`tests/architecture/layers.spec.ts` enforces the dependency rule on every relative import.

## License

MIT
