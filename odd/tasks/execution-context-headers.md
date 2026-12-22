# Feature: execution context from request headers (issue #44)

GitHub issue #44, piece 2 of the *Edges: auth, headers, GraphQL and MCP* milestone ([ADR-0020](../../docs/decisions/0020-transport-and-presentation-edges.md)). Transport subpath; framework-free functions. Depends on #24 (done). Branch: `feat/context-from-headers-44`.

## Specs

- **S1** (issue, verbatim): "Reads `x-correlation-id` and `traceparent` to build the execution context."
- **S2** (issue, verbatim): "Returns the correlation id to set on the response."

## Tasks

- **T1** (S1, S2, writer): new `src/transport/context/` module with a framework-free function that builds the request execution context from headers and returns the correlation id for the response; W3C `traceparent` parsing; colocated spec; barrel export in `src/transport/index.ts`; docs touch-up. Done (writer, GREEN 9/9). Commit: the piece's single work-unit commit on `feat/context-from-headers-44` (hash recorded in the Engram mirror)
- **T2** (parent): spot-check, commit as work unit. Done: spot check `pnpm vitest run src/transport/context` re-run 9/9 GREEN; `typecheck`, `lint` and `tests/architecture` (25/25) reported GREEN by the writer.

## Log

- **L1** (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/44" — issue body: "Piece 2 of the *Edges: auth, headers, GraphQL and MCP* milestone (ADR-0020). What: Reads `x-correlation-id` and `traceparent` to build the execution context. Returns the correlation id to set on the response. Depends on: #24".
- **L2** (orchestrator design decisions):
  - Precedence for `correlationId`: `x-correlation-id` (trimmed, case-insensitive, empty = missing) first; else the trace-id of a valid W3C `traceparent`; else a fresh `generateUuidV7()` (precedent: `src/infrastructure/buses/resolve-context.ts:22`).
  - W3C `traceparent` parsed strictly: 55 chars, `version-traceId-spanId-flags` (corrected in L3), lowercase hex, `version` `00`, non all-zero trace-id. An absent or malformed `traceparent` degrades (never throws), matching the transport precedent (`src/transport/idempotency/`, `src/transport/health/`).
  - Reuse the exported `RequestHeaders` type from `src/transport/idempotency/idempotent-dispatch.ts`; do not reinvent it.
  - Result carries the `IExecutionContext` (`src/application/execution-context/execution-context.ts:6-15`: `correlationId`, `causationId: null`, `userId: null`, `tenantId: null`) plus the correlation id explicitly, so the application's framework sets it on the response header (ADR-0020 Consequences: the kit does not send responses).
  - Transport may only import `domain` and `application` (`tests/architecture/layers.spec.ts:19`).
  - Risk: none — purely additive public API; no change to existing shared behavior.
- **L3** (writer, evidence): L2 had the traceparent field order wrong; the writer implemented the real W3C order `version-traceId-spanId-flags` (L2 corrected above). RED captured before implementation (module missing, then 4 traceparent failures with the wrong order), GREEN 9/9; `pnpm typecheck`, `pnpm lint` exit 0; `tests/architecture` 25/25. Public API: `IRequestContext` (extends `IExecutionContext` + `responseCorrelationId`), `executionContextFromHeaders(headers)`.