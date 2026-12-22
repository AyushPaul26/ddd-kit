# Feature: GraphQL subpath (#47)

Piece 5 of the *Edges: auth, headers, GraphQL and MCP* milestone (ADR-0021). Ship `@jsisques/ddd-kit/graphql` with Criteria and pagination inputs and a mapping from the kit's exceptions to GraphQL errors, with `graphql` as an optional peer dependency.

## Specs

S1: "`@jsisques/ddd-kit/graphql` with `Criteria` and pagination inputs."

S2: "Maps the kit's exceptions to GraphQL errors, using the status registry."

S3: "`graphql` is an optional peer dependency; the root import does not need it."

## Tasks

- T1 (S1, S2): Implement `src/graphql/` — pagination inputs over the kit's `Criteria`, and a mapper from the kit's exceptions to GraphQL errors driven by the transport status registry (`src/transport/errors/error-status-registry.ts`), with colocated vitest specs. Route: gentle-ai-worker. Done; commit 7e80b5e.
- T2 (S1, S3): Packaging — `./graphql` export in `package.json`, `graphql` as optional peer dependency plus devDependency, architecture test keeping core layers from importing the subpath (ADR-0021), README subpath documentation. Route: gentle-ai-worker. Done; commits 1beaf51 (packaging, own commit for the Risk line) + 7e80b5e (arch test + README).

## Log

L1 (user request, verbatim): «Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/47»

L2 (issue body, verbatim):
"Pieces 5 of the *Edges: auth, headers, GraphQL and MCP* milestone (ADR-0021).

## What
- `@jsisques/ddd-kit/graphql` with `Criteria` and pagination inputs.
- Maps the kit's exceptions to GraphQL errors, using the status registry.
- `graphql` is an optional peer dependency; the root import does not need it."

L3 (routing evidence): precedent `src/mcp/` (PR #84, tool-registry + server-bridge with colocated specs); `src/domain/querying/criteria/criteria.ts`; `src/transport/errors/error-status-registry.ts`; `tests/architecture/`; ADR-0021 requires an architecture test keeping core layers from importing either subpath.

L4 (implementation, writer evidence): RED observed (4 spec files failed on missing modules/export keys), GREEN after implementation (32 tests), full `pnpm check` exit 0 (typecheck, lint, 89 files/857 tests, build). graphql 17.1.0 as optional peer + devDep. Root barrel proven graphql-free at artifact level (grep 0 in dist/index.js, dist/domain/index.js). Writer judgment calls recorded: (a) `InvalidRequestException.issues` intentionally not carried into GraphQLError extensions (minimal `{ code, status }`, unlike problem-details `errors`); (b) filter-field whitelisting stays the caller's rule via FilterFieldRegistry, as in parseCriteria usage; (c) `HIDDEN_DETAIL` string duplicated locally in graphql-error.ts because transport is outside the writer's surfaces — export-from-transport is a one-line follow-up if a single source is wanted; (d) graphql 16 support would need a peer-range/CI decision (owner).

L5 (slice boundary): 569 authored lines across 3 commits since origin/main — 7af4108 (docs), 1beaf51 (packaging, isolated for the item-5 Risk line), 7e80b5e (implementation + arch test + README). Parent spot check: `pnpm vitest run src/graphql tests/architecture/graphql.spec.ts` → 4 files/32 tests passed.

L6 (verify and review dispositions): RDD assess on 027ee3a..HEAD: risk high, reviewDue true (item-5 escalation applied), plan writer self-verification + independent verifier. Native review consent was declined for this candidate in the host UI (declined-this-candidate, target sha256:562fe6f2…, no lineage created). The independent verifier run failed on a transient provider rate limit (429); per policy it is not auto-retried — a new attempt needs an explicit user request. The outside view is deferred: tracking issue JSisques/ddd-kit#85 opened at the user's request.

L7 (delivery): branch pushed; PR JSisques/ddd-kit#86 opened against main with `Refs #47` and review tracking #85 (user-authorized); CI pending at opening.

L8 (independent review, issue #85): native review lineage review-f06a7defa69b2d83 over 027ee3a..2741bc6 (reviewers: risk, reliability), approved and acknowledged after one correction. Blocking finding: the peer range accepted only graphql ^17.1.0; already fixed on main by #87, so the correction replayed that change. The null pagination finding was refuted in the native review, but the independent verifier reproduced it with real graphql-js execution on 17.1.0 and 16.15.0, and it was fixed on `fix/graphql-null-pagination-85`: an explicit `null` on any nullable input field counts as not given in `toPagination`/`toCriteria`, the input types accept `T | null | undefined` including explicit `undefined` under exactOptionalPropertyTypes (proven by a scratch tsc check), the `toCriteria` allowed-fields comment was corrected (unlike `parseCriteria`, `toCriteria` does not check fields; the caller must run `FilterFieldRegistry.assertAllowed`), and the README documents null handling, the registry call, and passing `originalError` to `toGraphQLError`. RED: `pnpm vitest run src/transport/graphql tests/architecture/graphql.spec.ts` 5 failed / 33 passed, plus the tsc check rejecting explicit `undefined` (exit 2); GREEN: 4 files / 38 tests, tsc check exit 0; `pnpm check` 96 files / 930 tests, exit 0. Non-blocking follow-ups, not fixed here: (1) `toGraphQLError` does not unwrap `originalError` nor pass an existing `GraphQLError` through, so a wrapped or already mapped error becomes INTERNAL_ERROR 500; (2) `InvalidRequestException` issues never reach the client, unlike `toProblemDetails`; (3) filter values are not checked at runtime (missing value, objects, nulls inside `in`); null list items throw TypeError; (4) no default or maximum page size, unlike `parseCriteria`; (5) the mapped error drops the original cause; (6) the architecture test misses deep imports such as `graphql/language/index.js`; (7) the lowest supported version, 16.9.0, is not tested.

Risk: item 5 (adds `graphql` as an optional peer dependency and a devDependency; install surface changes, but the peer is optional so root installs are unaffected)