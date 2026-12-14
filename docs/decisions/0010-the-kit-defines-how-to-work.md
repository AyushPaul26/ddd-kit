# ADR-0010: The kit defines how to work, not the infrastructure

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Purpose | The kit defines how an application is built with DDD: the contracts, interfaces, base classes and conventions of every layer |
| Audience | The owner's own projects first. It is published for others too, so public exports are documented and breaking changes go to the `CHANGELOG` |
| Infrastructure | The kit ships the ports, the framework-free logic behind them and an in-memory implementation of each. This covers event sourcing, the outbox, the circuit breaker and similar patterns. Real adapters (databases, brokers, frameworks) live in each application |
| Origin | The kit rebuilds [`sisques-labs/nestjs-kit`](https://github.com/sisques-labs/nestjs-kit) without NestJS, and does not repeat its known flaws: events lost on purpose when publishing fails, metrics that patch the buses, and the `ocurredAt` typo |
| Lint rules | Out of the kit. Layer boundaries and style are enforced by [`JSisques/eslint-config`](https://github.com/JSisques/eslint-config) |
| Scaffolding | A CLI that generates code with the kit's structure. It ships as a `bin` of this same package, with no release planned. Listed under *Later* in the [roadmap](../../ROADMAP.md) |
| Version 1.0 | No criterion. The kit stays on `0.x` until the owner decides otherwise |
| Not in the kit | An architecture guide, a published example bounded context and testing helpers. The owner did not choose them (2026-12-14) |

## Context

The owner wanted the scope of the kit written down before its next features (2026-12-14). In the owner's words, the idea is to "define" how to work: interfaces and the pieces around them.

The CLI ships in the same package so its templates and the kit share one version: generated code always matches the published API.

## Consequences

- A request for a real adapter (Postgres, Kafka, KurrentDB, NestJS...) is out of scope; the kit offers the port it implements and the logic that drives it.
- The event outbox, listed under *Later* by [ADR-0004](0004-in-memory-repositories-and-criteria-evaluator.md), is in scope: it waits for a release, not for a decision on whether it belongs.
- Every public export needs documentation, even though the main user is the owner.
- On `0.x`, any minor release may break the API, as long as the `CHANGELOG` says so.
- When the CLI is planned, its templates need their own decisions.
