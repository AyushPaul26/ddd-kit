# Feature: GraphQL peer range 16+17 with CI matrix

Widen the `graphql` optional peer dependency of `@jsisques/ddd-kit/graphql` from `^17.1.0` to also cover graphql 16, verified by tests against graphql 16 and a CI matrix entry.

## Specs

S1 (user decision, verbatim): «Vale hacemos eso y testealo bien y abre PR cuando acabes» — approving the recommended option "Ampliar a ^16 || ^17 con CI matrix".

S2: `package.json` peer range for `graphql` becomes `^16.9.0 || ^17.0.0` (optional peer; devDependency/lockfile stays on 17).

S3: The `src/graphql` suite passes against graphql 16 as well as 17 (observed evidence for both).

S4: CI runs the check job against both graphql 16 and 17 (matrix), keeping `pnpm install --frozen-lockfile` + `pnpm check` semantics.

## Tasks

- T1 (S2, S3, S4): Widen the peer range, verify the suite locally against graphql 16 (then restore the lockfile to 17), and add the CI matrix. Route: gentle-ai-worker. Done; commit 7b08130.

## Log

L1 (user request, verbatim): «Vale hacemos eso y testealo bien y abre PR cuando acabes» (after the recommendation of widening to `^16 || ^17` with a CI matrix; PR #86/issue #47 already merged, this is a follow-up).

L2 (routing evidence): `.github/workflows/ci.yml` is a single `check` job (checkout, pnpm setup, node 24, `pnpm install --frozen-lockfile`, `pnpm check`); the peer range lives in `package.json` (`peerDependencies.graphql` = `^17.1.0`).

L3 (implementation, writer evidence): peer widened to `^16.9.0 || ^17.0.0`; suite green on graphql 16.15.0 (32/32) and 17.1.0 (32/32); lockfile restored byte-identical to 17; CI matrix `graphql-version: ['16','17']` with a conditional `pnpm add -D graphql@^16` on the 16 entry (lockfile mutated in CI only); publish.yml/release-please.yml untouched; `pnpm check` exit 0 on 17 (857/857). Parent spot check: `pnpm vitest run src/graphql tests/architecture/graphql.spec.ts` → 32/32 passed; diff confined to package.json + ci.yml. Drift note: CI 16 resolves `^16` at run time; local verification pinned 16.15.0.

L4 (verify dispositions): RDD assess on 2741bc6..HEAD: risk high, reviewDue true (item-5 escalation applied). Native review consent was declined for this candidate in the host UI (declined-this-candidate, target sha256:cefabaee…, no lineage created) — the owner keeps deferring native reviews. The independent verifier failed again on a transient provider rate limit (429); not auto-retried per policy. Parent performed the S3 check directly: graphql 16.15.0 installed, suite 32/32 passed, restored to 17.1.0 with an empty lockfile diff.

L5 (delivery): PR JSisques/ddd-kit#87 opened against main with `Refs #47` (user-pre-authorized: «abre PR cuando acabes»); CI watched; merge remains the owner's decision.

L6 (CI fix): the matrix broke branch protection — main requires the status-check context exactly `check` (strict), and the matrix renamed it to `check (16)`/`check (17)`, leaving PR #87 BLOCKED (0 approvals required; the missing context was the only gate). Fix: `ci.yml` restructured into two explicit jobs — `check` (graphql 17, original pipeline, satisfies protection) and `check-graphql-16` (same pipeline + `pnpm add -D graphql@^16`). js-yaml parse validated; publish/release-please untouched. S4 restated as two jobs instead of a matrix.

Risk: item 5 (peer range and CI matrix change; install and delivery surface)