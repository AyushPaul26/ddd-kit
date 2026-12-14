# Roadmap

What the kit builds next, in order. The decisions behind each step are in its [ADRs](docs/decisions/README.md).

When a release is planned, add it here with its ADRs and issues. When it is published to npm, remove it from here.

## Release 0.2.0: every layer

Decided by [ADR-0001](docs/decisions/0001-release-0-2-0-builds-every-layer.md). Built in this order, because each layer may depend only on the ones before it:

| Order | Piece | ADR | Issues |
|-------|-------|-----|--------|
| 1 | `application`: command, query and event bus ports, handler contracts, `ApplicationException` | [ADR-0002](docs/decisions/0002-buses-are-application-ports-with-in-memory-adapters.md), [ADR-0003](docs/decisions/0003-handlers-fail-with-typed-exceptions.md) |[#4](https://github.com/JSisques/ddd-kit/issues/4) |
| 2 | `infrastructure`: in-memory buses | [ADR-0002](docs/decisions/0002-buses-are-application-ports-with-in-memory-adapters.md) |[#5](https://github.com/JSisques/ddd-kit/issues/5) |
| 3 | `infrastructure`: in-memory `Criteria` evaluator and in-memory repositories | [ADR-0004](docs/decisions/0004-in-memory-repositories-and-criteria-evaluator.md) |[#6](https://github.com/JSisques/ddd-kit/issues/6) |
| 4 | `transport`: Problem Details errors and the status registry | [ADR-0005](docs/decisions/0005-errors-are-rfc-9457-problem-details.md), [ADR-0006](docs/decisions/0006-http-status-comes-from-a-per-context-registry.md) |[#7](https://github.com/JSisques/ddd-kit/issues/7) |
| 5 | `transport`: input validation through Standard Schema | [ADR-0007](docs/decisions/0007-input-is-validated-through-standard-schema.md) |[#8](https://github.com/JSisques/ddd-kit/issues/8) |
| 6 | `transport` and `presentation`: `Criteria` in the query string | [ADR-0008](docs/decisions/0008-criteria-in-the-query-string-uses-brackets.md) |[#9](https://github.com/JSisques/ddd-kit/issues/9) |
| 7 | `presentation`: Problem Details client, pagination view model, request state | [ADR-0009](docs/decisions/0009-presentation-ships-errors-pagination-and-request-state.md) |[#10](https://github.com/JSisques/ddd-kit/issues/10) |

## Later

Ideas left for after 0.2.0, none of them decided:

| Idea | Why it waits |
|------|--------------|
| An event outbox | Its value comes from a database transaction; in memory it proves nothing ([ADR-0004](docs/decisions/0004-in-memory-repositories-and-criteria-evaluator.md)) |
| A base presenter | One layer too many for small applications ([ADR-0009](docs/decisions/0009-presentation-ships-errors-pagination-and-request-state.md)) |
