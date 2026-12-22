# GraphQL response errors → ProblemDetailsError (#50)

Piece 8 of the *Edges: auth, headers, GraphQL and MCP* milestone (ADR-0020). A presentation-side mapper turning the errors of a GraphQL response into `ProblemDetailsError`, as REST already does.

## Specs

S1 (issue #50): "Turns the errors of a GraphQL response into `ProblemDetailsError`, as for REST."
- Issue https://github.com/JSisques/ddd-kit/issues/50, label `presentation`, depends on #47 (closed, shipped in 2741bc6).
- ADR-0020 (docs/decisions/0020-transport-and-presentation-edges.md:15): "presentation | GraphQL errors | Maps the errors of a GraphQL response to ProblemDetailsError, so the front end treats them as REST errors".

S2 (repository constraint): presentation depends on domain and application; never on infrastructure or transport (src/presentation/index.ts header). The `graphql` peer belongs to the graphql subpath only. The mapper operates on parsed JSON so any GraphQL client works.

## Tasks

- T1 (S1, S2): new `toProblemDetailsErrorFromGraphQL` in `src/presentation/errors/graphql-response-error.ts` (+ `.spec.ts`), test-first; covers the server shape from `toGraphQLError` (`extensions.code`/`extensions.status`, hidden message for ≥500), multi-error responses, and the `UNKNOWN_ERROR` fallback policy mirroring `toProblemDetailsError` (src/presentation/errors/problem-details-error.ts:90). Route: writer. Commit: da89c7b.
- T2 (S1): export the mapper from `src/presentation/index.ts`; green `pnpm check` (typecheck, lint, test, build). Route: writer. Commit: da89c7b.

## Log

L1 (user): "Necesitamos hacer esta issue https://github.com/JSisques/ddd-kit/issues/50"
L2 (evidence): RED observed (module not found); GREEN 17/17; PRESERVE src/presentation 41/41; `pnpm check` exit 0 (921 tests). Spot check re-run by parent: 17/17. Multi-error → `issues` (message → detail, `path` → JSON pointer); type/title `about:blank`/`Error` mirroring the REST conforming-path defaults. Commit da89c7b.