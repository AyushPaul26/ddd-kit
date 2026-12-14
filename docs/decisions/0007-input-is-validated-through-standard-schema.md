# ADR-0007: Request input is validated through Standard Schema

- **Status:** Accepted
- **Date:** 2026-12-14

## Decision

| What | Decision |
|------|----------|
| Validator | Any schema that implements [Standard Schema](https://standardschema.dev/) v1, such as Zod, Valibot or ArkType |
| Dependency | None at runtime. The kit copies the spec's types, as the spec allows |
| Failure | A Problem Details response with status 400 and the failing fields, each with its path and message, as an extension member ([ADR-0005](0005-errors-are-rfc-9457-problem-details.md)) |
| Domain rules | Still checked by the value objects when the command is built |

## Context

The kit is framework-free, so depending on Zod would tie every user to it. Validating only through value objects needs no library but reports one error at a time, not every failing field. Standard Schema lets each application keep the validator it already uses.

## Consequences

- An application passes its own schema; the kit never imports a validator.
- Validation can be synchronous or asynchronous, because the spec allows both.
