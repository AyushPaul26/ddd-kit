---
title: Request state — components
owner: Javier Plaza Sisqués
sources:
  - src/presentation/state/request-state.constants.ts
  - src/presentation/errors/problem-details-error.ts
verified: 6408c30
status: current
---

# Request state

A framework-free type for the state of one request: nothing asked yet, waiting, answered, or failed ([ADR-0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md)). Each application connects it to React, Vue or another framework; no UI framework enters the kit.

```ts
export type RequestState<TData, TError = ProblemDetailsError> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly data: TData }
  | { readonly status: 'error'; readonly error: TError };
```

(`src/presentation/state/request-state.constants.ts`.) It ships from `@jsisques/ddd-kit/presentation` (`src/presentation/index.ts`). Narrow on `status` to read `data` or `error`; the default `TError` is `ProblemDetailsError` from `src/presentation/errors/problem-details-error.ts`. The `REQUEST_STATE` object builds frozen states (the freeze is shallow, so `data` itself is not frozen): `idle()`, `loading()`, `success(data)`, `failure(error)` (`src/presentation/state/request-state.constants.spec.ts`, "freezes each state").

The state machine, transitions and findings are in [States](states.md).

## Depends on / used by

- Uses: `ProblemDetailsError`, as the default error type ([errors](../errors/README.md)).
- Used by: the application's frontend. Nothing else in the kit imports it.

## See also

[States](states.md) · [Errors](../errors/README.md) · ADRs: [0009](../../decisions/0009-presentation-ships-errors-pagination-and-request-state.md), [0005](../../decisions/0005-errors-are-rfc-9457-problem-details.md)

No `data.md`: a request state holds no persisted data.