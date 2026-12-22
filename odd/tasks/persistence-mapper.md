# persistence-mapper

Objective: add the `IPersistenceMapper<TAggregate, TModel>` contract (issue #18, ADR-0015).
Branch: `feat/persistence-mapper` (base `origin/main` 7d91a4e). Runner: `npm test` (vitest); gate `npm run check`.

## Specs

- S1: "`IPersistenceMapper<TAggregate, TModel>` with `toDomain(model)` and `toPersistence(aggregate)`."
- S2: "The README shows a mapper for a state-stored aggregate."
- S3 (assumption): the contract lives in the infrastructure layer (issue label `infrastructure`), file `src/infrastructure/persistence/persistence-mapper.ts`, exported from `src/infrastructure/index.ts`. The existing `toSnapshot`/`fromSnapshot` options of `InMemoryWriteRepository` are not changed.

## Tasks

T1 | S1,S3 | src/infrastructure/persistence/persistence-mapper.ts, src/infrastructure/persistence/persistence-mapper.spec.ts, src/infrastructure/index.ts | Risk: none (additive export) | done (delegated) | 03e104d
T2 | S2 | README.md | Risk: none (docs) | done (delegated) | b285cdb

## Log

- L1 (2026-12-14): "Add the IPersistenceMapper contract — Piece 3 of the *Foundations* milestone (ADR-0015). ## What - `IPersistenceMapper<TAggregate, TModel>` with `toDomain(model)` and `toPersistence(aggregate)`. - The README shows a mapper for a state-stored aggregate."
- L2: Explorer: no infrastructure ports exist yet; ADR-0015:10 defines the contract; ADR-0015:26 "state-stored with `AggregateRoot` and a mapper". Placement chosen from the issue label (S3).
- L3: Final verify (Opus) 7d91a4e..b285cdb: S1 pass, S2 pass, S3 pass, no blockers. npm run check exit 0 (257 tests). README snippet type-checked standalone by parent: tsc exit 0. Scratch removed.
- L4: PR opened: https://github.com/JSisques/ddd-kit/pull/54 (feat/persistence-mapper -> main, Closes #18).
