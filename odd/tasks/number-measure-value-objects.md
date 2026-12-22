# Number and measure value objects (issue #21)

Objective: port numeric range, dimensions, length unit and vector value objects from nestjs-kit (ADR-0013).
Branch: feat/number-measure-value-objects (worktree ddd-kit-worktrees/number-measure-value-objects, base origin/main 4794b3d). Runner: vitest (`pnpm test`, `pnpm typecheck`, `pnpm lint`).

## Specs

- S1: "Numeric range, dimensions, length unit and vector value objects." — one value object each, under `src/domain/value-objects/<name>/`, exported from `src/domain/index.ts`, listed in `README.md`.
- S2: "Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status." — `InvalidNumericRangeException`, `InvalidDimensionsException`, `InvalidLengthUnitException`, `InvalidVectorException`; each registered as 400 in `src/transport/errors/error-status-registry.ts` and listed in `src/transport/errors/problem-details.spec.ts`.
- S3 (ADR-0013:24-25): rules come from nestjs-kit (`sisques-labs/nestjs-kit`, `src/shared/domain/value-objects/`), with no NestJS/class-validator dependency.
- Assumptions (kit decisions, not in the issue):
  - A1: every exception takes `(reason: string)` like all existing kit exceptions (upstream `InvalidNumericRangeException(min, max)` is adapted).
  - A2: numeric range also rejects non-finite `min`/`max` (kit `NumberValueObject` rejects them too).
  - A3: dimensions accepts numbers only (upstream also parsed strings for form input) and drops `fromNullable` (no kit value object has it).
  - A4: `ValueObjectPrimitives` gains `readonly Scalar[]` so vector can return its components; `equals` compares arrays element by element. Additive change to a public type.

## Tasks

T1 | S1-S3 | length-unit/* + registration | Risk: none | done | cbe2cd0
T2 | S1-S3 | numeric-range/* + registration | Risk: none | done | 7616bc2
T3 | S1-S3 | dimensions/* + registration (depends T1) | Risk: none | done | 51ffcd4
T4 | S1, A4 | value-object.ts + spec (array primitives) | Risk: none (additive type widening) | done | d32bc72
T5 | S1-S3 | vector/* + registration (depends T4) | Risk: none | done | b316755

## Log

- L1 (input): "Input: https://github.com/JSisques/ddd-kit/issues/21" — issue body: "Piece 6 of the *Foundations* milestone ([ADR-0013](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md)).\n\n## What\n\n- Numeric range, dimensions, length unit and vector value objects.\n- Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status."
- L2: local main was stale (87c36d1); worktree branch reset to origin/main 4794b3d before any work. Explorer mapped template = commit 4794b3d (mime-type/filename).
- L3: T1 blocked on missing node_modules; parent authorized `pnpm install --frozen-lockfile` (lockfile unchanged). T1 RED (missing module) → GREEN 13 tests; gate: vitest 50/50, typecheck 0, lint 0. README exceptions line is generic, so only the VO list line changes. Exports `LENGTH_UNITS`/`LengthUnit` for T3.
- L4: T2 RED (missing module) → GREEN; gate: vitest 47/47, typecheck 0, lint 0. Composite primitives use a type alias + eslint-disable for consistent-type-definitions (pattern from value-object.spec.ts).
- L5: T3 RED (missing module) → GREEN; gate: vitest 62/62, typecheck 0, lint 0. Unit checked against LENGTH_UNITS (no InvalidLengthUnitException leak); `unit` getter returns the string. Upstream quirks kept: equals ignores options; precision uses toString (1e-7 counts as 0 decimals). Scratch %TEMP%\opencode\dims-probe removed by parent.
- L6: T4 RED (array vs record compared equal; TS2316 on array primitives) → GREEN; gate: domain 324/324, typecheck 0, lint 0. Only external toPrimitives consumer (src/infrastructure/repositories/storage-key.ts:8) treats it as unknown.
- L7: T5 found implemented but uncommitted; gate: vitest 499/499 (50 files), typecheck 0, lint 0; committed b316755. Branch: 780 authored lines in 5 commits (over the ~400 slice); slice boundaries are the per-VO commits. Delivery shape (one PR or chained PRs) is the owner's decision at publish time.
