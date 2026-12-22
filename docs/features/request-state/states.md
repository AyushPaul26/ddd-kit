---
title: Request state — states
owner: Javier Plaza Sisqués
sources:
  - src/presentation/state/request-state.constants.ts
  - src/presentation/errors/problem-details-error.ts
verified: 6408c30
status: current
---

# States

## RequestState

One request held in a single value. The type is a union of four shapes, not a set of mutable fields: each builder returns a new frozen object, so a transition replaces the state (`src/presentation/state/request-state.constants.ts:RequestState`).

```mermaid
stateDiagram-v2
    [*] --> idle: REQUEST_STATE.idle()
    idle --> loading: request starts, REQUEST_STATE.loading()
    loading --> success: response parsed, REQUEST_STATE.success(data)
    loading --> error: failure, REQUEST_STATE.failure(error)
    success --> loading: refetch, REQUEST_STATE.loading()
    error --> loading: retry, REQUEST_STATE.loading()
    success --> success: replace data, REQUEST_STATE.success(next)
    error --> error: replace error, REQUEST_STATE.failure(next)
```

| From | To | Trigger | Guard | Code |
|---|---|---|---|---|
| (start) | idle | initial state | — | `REQUEST_STATE.idle()` |
| idle | loading | request starts | none | `REQUEST_STATE.loading()` |
| loading | success | a successful response | application code: no kit guard | `REQUEST_STATE.success(data)` |
| loading | error | a failed request; the error is usually a `ProblemDetailsError` | — | `REQUEST_STATE.failure(toProblemDetailsError(body, status))` (`src/presentation/errors/problem-details-error.ts`) |
| success | loading | refetch | none | `REQUEST_STATE.loading()` |
| error | loading | retry | none | `REQUEST_STATE.loading()` |
| any | any | rebuild with the same status | none | `REQUEST_STATE.success(...)` / `failure(...)` |

There is no `canceled` state and no timeout: the kit ships neither.

> Inferred: the diagram is the intended order, taken from the meaning of the four statuses. The code does not
> enforce it.

## Findings

- **Every transition is allowed.** The builders have no guard: nothing stops `REQUEST_STATE.success(data)` from `idle`, or two `loading()` in a row. The type prevents reading `data` on a non-`success` state, not illegal transitions. Whether the kit should enforce the lifecycle is left to each application.
  > Inferred: ADR-0009 asks for "a type for idle, loading, success and error, with no framework", which is a shape, not a state machine; the transitions live in the application's hook or store.
- **Builder results fit any state type.** `idle()` and `loading()` return `RequestState<never, never>`, `success` returns `RequestState<TData, never>` and `failure` returns `RequestState<never, TError>`, so each is assignable to a wider type such as `RequestState<Foo>`.
- **Unexpected responses are not a separate state.** `toProblemDetailsError` turns them into an ordinary `ProblemDetailsError`, so they land in `error` like any other failure ([errors](../errors/README.md)).

## Open questions

- Should the kit ship a reducer (`(state, action) => RequestState`) that enforces the lifecycle? `TBD (owner: Javier Plaza Sisqués)`