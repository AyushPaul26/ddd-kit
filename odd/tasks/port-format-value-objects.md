# Port the format value objects from nestjs-kit (issue #22)

Piece 7 of the *Foundations* milestone (ADR-0013): Color, Hex and Json value objects, each throwing its own `Invalid*Exception` with a `static readonly CODE` registered with its HTTP status.
Branch: `feat/port-format-value-objects-22`. Route: T1–T3 delegated writers (disjoint surfaces); T4–T5 parent inline (shared exports, registry, docs, suite, commits).

## Specs

S1 (issue JSisques/ddd-kit#22, verbatim):

> Piece 7 of the *Foundations* milestone ([ADR-0013](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md)).
>
> ## What
>
> - Color, hex and json value objects.
> - Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status.

S2 (user decision, verbatim option label): "Port + conversión real HSL" — the Color value object ships correct hex↔rgb↔hsl and rgb↔hsl conversions instead of nestjs-kit's stubs (which returned the original value unchanged).

S3 (user decision, verbatim option label): "Omitir toBuffer()" — the Hex value object does not expose the Node `Buffer`-based `toBuffer()`; the domain layer stays free of Node APIs.

## Tasks

- T1 (S1, S3): Port `HexValueObject` + `InvalidHexException` (CODE `INVALID_HEX`) + colocated vitest spec — route: writer (background), RED→GREEN 8/8, commit: this commit.
- T2 (S1, S2): Port `ColorValueObject` with real HSL conversions + `InvalidColorException` (CODE `INVALID_COLOR`) + colocated vitest spec — route: writer (background), RED→GREEN 31/31, commit: this commit.
- T3 (S1): Port `JsonValueObject` + `InvalidJsonException` (CODE `INVALID_JSON`) + colocated vitest spec — route: parent inline (worker agent's model unavailable), 21/21, commit: this commit.
- T4 (S1): Flat re-exports in `src/domain/index.ts`, the three codes registered as 400 in `KIT_STATUSES` (`src/transport/errors/error-status-registry.ts`), code tables updated in `docs/operations/errors.md` and `docs/features/value-objects/README.md` — route: parent inline, done, commit: this commit.
- T5 (S1): `pnpm check` green (typecheck, eslint --max-warnings=0, vitest 559/559, build) — route: parent inline, done.

## Log

L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/22"

L2 (user decisions via question UI): HSL stubs → "Port + conversión real HSL"; `toBuffer()` → "Omitir toBuffer()".

L3 (evidence): The json worker subagent failed at launch (configured model `llama.cpp/qwen4-35b-a3b` not found); T3 was implemented inline by the parent instead of retrying the agent.
L5 (slice boundary): single commit 59fe77c holds 856 authored lines (hex+color+json+registry+docs), past the ~400-line guideline; kept as one commit following the repo's one-commit-per-piece convention for ADR-0013 ports (#55–#57). Delivery shape (PR) is the user's call.

L4 (verification): `pnpm check` — typecheck OK, eslint OK, vitest 53 files / 559 tests passed, build OK. Deviations from upstream (all deliberate): real HSL conversions (S2), no `toBuffer()` (S3), 3-digit hex expansion before parsing, `processValue` restructured so both distinct rejection messages survive, `setNested` copies each path level so the original is not mutated, `unknown` instead of `any` (repo lint), `toPrimitives()` returns compact JSON string for Json.