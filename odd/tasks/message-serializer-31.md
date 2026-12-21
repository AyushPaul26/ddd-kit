# Add the message serializer and the event name registry (issue #31)

Piece 2 of the *Reliable messaging* milestone (ADR-0016): an `IMessageSerializer` port with a JSON default implementation, and a registry from `EVENT_NAME` to class used to deserialize.
Branch: `feat/message-serializer-31`. Route: T1 one delegated writer (single unit of behavior); parent verifies, commits.

## Specs

S1 (issue JSisques/ddd-kit#31, verbatim):

> - An `IMessageSerializer` port with a JSON implementation.

S2 (issue #31, verbatim):

> - A registry from `EVENT_NAME` to class, used to deserialize.

S3 (ADR-0016 `docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md`, verbatim):

> | Serializer | An `IMessageSerializer` port with a JSON default, and a registry from `EVENT_NAME` to class to deserialize |

S4 (dependency, issue #31 verbatim — `IntegrationEvent` already exists on this branch):

> ## Depends on
>
> - #30

## Design (decided in this document)

Evidence from the current tree (explorer handoff): `IntegrationEvent` lives at `src/application/events/integration-event.ts:17-28` with fields `eventId`, `name`, `version`, `occurredAt: Date`, `payload`, exported via `src/application/index.ts:8-9`. The `EVENT_NAME` convention is a domain-event pattern: each event class declares `static readonly EVENT_NAME` (`src/domain/events/domain-event.ts:57-61`). Ports live in `domain` or `application`; implementations live in `infrastructure` (event store: `src/domain/events/event-store.ts` port + `src/infrastructure/persistence/in-memory-event-store.ts`; unit of work: `src/application/persistence/unit-of-work.ts` + `src/infrastructure/persistence/in-memory-unit-of-work.ts`). Barrels are flat alphabetical `export * from './…/file.js'` per layer. Architecture test `tests/architecture/layers.spec.ts:15-21` allows `application: ['domain']`, `infrastructure: ['domain','application']`. Vitest includes `src/**/*.spec.ts` and `tests/**/*.spec.ts`; infrastructure unit tests are colocated.

- **Port**: `IMessageSerializer` in `src/application/messages/message-serializer.ts` (new `messages` directory; the ADR's messaging pieces are "messages"):
  - `serialize(event: IntegrationEvent): string` — wire format.
  - `deserialize(name: string, payload: string): IntegrationEvent` — reconstructs from the wire format; uses the registry to know the event class behind `name`.
- **Registry**: `EventNameRegistry` in `src/application/messages/event-name-registry.ts` (pure logic, no I/O):
  - `register(eventClass)` reads the class's `static readonly EVENT_NAME` and maps name → class constructor; re-registering the same name with a different class throws (duplicate names are a programming error).
  - `resolve(name)` returns the constructor or `undefined`.
- **JSON default**: `JsonMessageSerializer` in `src/infrastructure/serialization/json-message-serializer.ts` (new `serialization` directory), `implements IMessageSerializer`, constructor receives an `EventNameRegistry`:
  - `serialize`: `JSON.stringify` of the event (`occurredAt` becomes an ISO string, as JSON does with `Date`).
  - `deserialize`: resolves `name` through the registry; **unknown name throws** (a message whose class is not registered cannot be reconstructed with type); `JSON.parse` failure throws (malformed wire data is not swallowed); the returned object conforms to `IntegrationEvent` with the parsed payload and preserved `eventId`, `name`, `version`, `occurredAt` (as `Date`).
- **Exports**: one new line in `src/application/index.ts` and one in `src/infrastructure/index.ts` (existing flat-barrel pattern). No `package.json` change: `./application` and `./infrastructure` subpaths already exist.
- **Tests**: colocated `<source>.spec.ts` in `src/application/messages/` and `src/infrastructure/serialization/`. Round-trip (serialize → deserialize restores every field), registry duplicate-name error, unknown-name error on deserialize, malformed-JSON error. Follow the TDD contract (RED before GREEN, PRESERVE differential for any touched shared file — none expected; this piece is purely additive).
- **Docs**: check `docs/features/` for a messaging/events README that lists milestone pieces; if the serializer appears there as pending, update it in the same commit. Otherwise no doc change.

Risk: none (purely additive: new port, new registry, new infrastructure implementation, additive barrel exports; no existing behavior or contract changes — `IntegrationEvent` is consumed read-only).

## Tasks

T1 (S1-S4): implement `IMessageSerializer` port, `EventNameRegistry`, `JsonMessageSerializer`, colocated specs, barrel exports; run `pnpm vitest run` and the architecture test. Route: delegated writer. Commit: _(pending)_

## Log

L1 (user request, verbatim): «Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/31»

L2 (evidence, parent verification): writer reported RED (module-not-found on both new specs) → GREEN 11/11 focused. Parent spot check: `pnpm vitest run`: 66 files / 685 tests passed; `tests/architecture/layers.spec.ts`: 15 passed; `pnpm typecheck`: exit 0; `pnpm lint` initially 1 warning (`EventClassWithName` naming-convention) → same writer renamed it to `IEventClassWithName` (conforming rename, no waiver needed since no external name pins it) → `pnpm lint` exit 0, 0 warnings. Docs untouched: `docs/features/messaging/README.md` does not list the serializer as pending. Work-unit commit hash recorded in the Engram mirror.