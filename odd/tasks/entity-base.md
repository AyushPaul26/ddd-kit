# Entity base (issue #16)

Objective: add `Entity<TId>` and make `AggregateRoot` extend it. Branch: `feat/entity-base` (worktree `ddd-kit-worktrees/entity-base`, base `ea37476`). Runner: `pnpm test` (vitest), plus `pnpm typecheck` and `pnpm lint`.

## Specs

- S1: "`Entity<TId>` holds the id and a null-safe `equals` (same class, equal id)."
- S2: "`AggregateRoot` extends `Entity` and keeps its event buffer and version."
- S3: "The existing `AggregateRoot` behaviour and tests stay as they are."
- Assumptions (ADR-0012:24 says names are assumptions until the PR): file `src/domain/entity/entity.ts`, exported from `src/domain/index.ts`; `TId extends ValueObject<unknown, unknown>` like `AggregateRoot`; README Domain table mentions Entity.

## Tasks

| ID | Specs | Files | Risk | Route | Status | Commit |
|----|-------|-------|------|-------|--------|--------|
| T1 | S1 | src/domain/entity/entity.ts, src/domain/entity/entity.spec.ts, src/domain/index.ts, README.md | none | delegated (worker) | done | a8d8501 |
| T2 | S2, S3 | src/domain/aggregate-root/aggregate-root.ts | none | delegated (worker) | done | e44b61d |

## Log

- L1 (2026-12-14): Input: https://github.com/JSisques/ddd-kit/issues/16 — "Add the Entity base and make AggregateRoot extend it". Body: "Piece 1 of the *Foundations* milestone ([ADR-0012](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0012-entities-event-envelope-and-an-injected-clock.md)). ## What - `Entity<TId>` holds the id and a null-safe `equals` (same class, equal id). - `AggregateRoot` extends `Entity` and keeps its event buffer and version. - The existing `AggregateRoot` behaviour and tests stay as they are." No comments.
- L2: Explorer map: AggregateRoot at src/domain/aggregate-root/aggregate-root.ts:10-36 (id, version ctor; equals null-safe, constructor check, id.equals). Spec unchanged in T2. CHANGELOG is release-please managed (no manual edit). node_modules absent; T1 runs `pnpm install`.
- L3: T1 RED (missing module) → GREEN 6/6; gate: entity spec 6 passed, typecheck 0, lint 0, diff inside surfaces. Commit a8d8501.
- L4: T2 RED exception (S3 freezes aggregate-root.spec.ts; the 10 existing tests pin behaviour; removing `extends` breaks typecheck because `id` would no longer exist). Gate: 248/248 tests, typecheck 0, lint 0, diff inside surfaces. Commit e44b61d. Worker scratch removed.
- L5: Final verify (ea37476..e44b61d): S1 pass, S2 pass, S3 pass (spec diff empty), public surface pass (equals param widened, non-breaking). test 248/248, typecheck/lint/build exit 0. No blockers. Optional probe: `instanceof Entity` test (needs approval since S3 freezes the spec). Feature closed; push/PR left to the user.
