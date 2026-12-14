# @jsisques/ddd-kit

Framework-free DDD building blocks for TypeScript: aggregate root with domain events, value objects, criteria and paginated results.

> Work in progress. Only the `domain` layer has building blocks so far; they ship in `0.1.0`. What comes next is in the [roadmap](ROADMAP.md), and the decisions behind it in the [ADRs](docs/decisions/README.md).

## Domain

| Area | Exports |
| --- | --- |
| Aggregates | `AggregateRoot` (event buffer, optimistic-locking version), `Builder`, `IBuilderFactory` |
| Events | `DomainEvent`, `IEventMetadata`, `generateEventMetadata` |
| Value objects | `ValueObject`, `StringValueObject`, `NumberValueObject`, `BooleanValueObject`, `DateValueObject`, `EnumValueObject`, `UuidValueObject`, `generateUuidV7` |
| Exceptions | `DomainException`, `FieldIsRequiredException` and one `Invalid*Exception` per value object |
| Querying | `Criteria`, `IFilter`, `FilterOperator` (`FILTER_OPERATORS`), `ISort`, `SortDirection` (`SORT_DIRECTIONS`), `IPagination`, `PaginatedResult`, `FilterFieldRegistry` |
| Repositories | `IReadRepository` (returns read models), `IWriteRepository` (`save`, `findById`, `delete`) |

Every exception declares its code once as `static readonly CODE` and passes it as the `DomainException<TCode>` type argument, so `error.code` is typed as that literal. Compare against the class constant instead of a string:

```ts
if (error instanceof DomainException && error.code === InvalidUuidException.CODE) {
  // map to a 400 response
}
```

Each bounded context defines its own exceptions the same way; there is no central list of codes.

Composite value-object primitives must be declared with a `type` alias: an `interface` has no index signature and is rejected by `ValueObjectPrimitives`.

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

`tests/architecture/layers.spec.ts` enforces the dependency rule on every relative import.

## License

MIT
