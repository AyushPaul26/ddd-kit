# Feature: file value objects (issue #20)

Objective: port the Filename and MimeType value objects from nestjs-kit. Branch: `feat/file-value-objects` (base `origin/main` e007233).
Test runner: vitest (`pnpm vitest run <spec>`, `pnpm check` = test + typecheck + lint + build).

## Specs

- S1: "Filename and mime type value objects." (issue #20)
- S2: "Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status." (issue #20)
- S3: ADR-0013: "Each value object comes from nestjs-kit's rules, with no NestJS or class-validator dependency". Rules source: `sisques-labs/nestjs-kit` `src/shared/domain/value-objects/filename/filename.vo.ts` and `mime-type/mime-type.vo.ts`.
- Assumption A1: HTTP status is 400, as for the web value objects in `src/transport/errors/error-status-registry.ts`.
- Assumption A2: follow the web port pattern (folder per VO, barrel `src/domain/index.ts`, README value-object row).

## Tasks

T1 | S1,S2,S3 | src/domain/value-objects/filename/*, src/domain/index.ts, src/transport/errors/error-status-registry.ts, README.md | Risk: none | done (delegated) | 86df080
T2 | S1,S2,S3 | src/domain/value-objects/mime-type/*, src/domain/index.ts, src/transport/errors/error-status-registry.ts, README.md | Risk: none | done (delegated) | 31163bd
T3 | S2 | src/transport/errors/problem-details.spec.ts (verifier probe) | Risk: none | done (delegated) | 0fa9ceb

## Log

- L1 (2026-12-14): Full delegation input: https://github.com/JSisques/ddd-kit/issues/20 — "Port the file value objects from nestjs-kit". Body: "Piece 5 of the *Foundations* milestone (ADR-0013). ## What - Filename and mime type value objects. - Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status."
- L2: Explorer mapped precedent e007233 (web VOs): VO folder `src/domain/value-objects/<name>/` with `<name>.value-object.ts`, `invalid-<name>.exception.ts`, `<name>.value-object.spec.ts`; base `ValueObject<TValue>` in `src/domain/value-objects/value-object.ts`; registry `KIT_STATUSES`; README VO row. nestjs-kit rules fetched from GitHub.
- L3: T1 86df080: RED->GREEN 19 tests; dropped nestjs-kit `eslint-disable no-control-regex` (unused directive fails --max-warnings=0).
- L4: T2 31163bd: RED->GREEN 17 tests; pnpm check 423/423.
- L5: Final verify (e007233..31163bd): S1 pass, S2 pass, S3 pass (rules identical to nestjs-kit), no blockers. Probe: new codes missing from the registry 400 test -> T3 0fa9ceb (RED by disabling the registry entry, GREEN 36/36; pnpm check 425/425).
- Next: push and PR are the user's call.
- L6 (2026-12-14): user: "Crea PR". Branch pushed; PR https://github.com/JSisques/ddd-kit/pull/56 (OPEN, base main, head feat/file-value-objects, label domain, Closes #20). Merge is the user's call.
