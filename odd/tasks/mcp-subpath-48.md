# Add the MCP subpath (issue #48)

Piece 6 of the *Edges: auth, headers, GraphQL and MCP* milestone (ADR-0021): `@jsisques/ddd-kit/mcp` exposes a registry of MCP tools that dispatch commands and queries through the application buses. The MCP SDK is an optional peer; the root import installs nothing extra.
Branch: `feat/mcp-subpath-48`. Route: T1–T2 delegated writer (one behavior unit); T3 parent.

## Specs

S1 (issue JSisques/ddd-kit#48, verbatim):

> Piece 6 of the *Edges: auth, headers, GraphQL and MCP* milestone ([ADR-0021](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md)).
>
> ## What
>
> - `@jsisques/ddd-kit/mcp` with a registry of MCP tools that dispatch commands and queries through the buses.
> - The MCP SDK is an optional peer dependency; the root import does not need it.

S2 (ADR-0021, design authority quoted from `docs/decisions/0021-graphql-and-mcp-ship-as-subpaths-with-optional-peers.md`):

> | MCP | `@jsisques/ddd-kit/mcp`: a registry of MCP tools that dispatch commands and queries through the buses |
> | Dependencies | `graphql` and the MCP SDK are optional `peerDependencies`. Importing the root or any other subpath installs nothing more |
>
> ## Consequences
>
> - `package.json` gains two subpath exports and two optional peers.
> - The architecture test keeps the core layers from importing either subpath.

## Tasks

- T1 (S1, S2): done — implemented by writer (see L3). Implement `src/mcp/` — a tool registry bound to the application command and query buses that dispatches commands and queries, plus a bridge to register the tools on an MCP SDK server; colocated vitest specs, test-first (RED before GREEN). Route: writer.
- T2 (S1, S2): done — implemented by writer (see L3). Package wiring — `./mcp` subpath export in `package.json`, `@modelcontextprotocol/sdk` as optional `peerDependency` (+ `peerDependenciesMeta.optional`), architecture test keeping core layers from importing the mcp subpath, README section for the subpath. Route: writer (same unit of behavior as T1).
- T3 (S1): done — writer ran the full suite green and the parent spot-checked (see L3, L4). `pnpm check` green (typecheck, lint, vitest, build) and spot check of the writer's reported commands. Route: parent.

## Log

L1 (user, verbatim): "Tenemos que hacer esta issue https://github.com/JSisques/ddd-kit/issues/48"

L2 (parent setup): branch `feat/mcp-subpath-48` created; `@modelcontextprotocol/sdk@1.32.3` added as devDependency for local typecheck/tests (`pnpm add -D @modelcontextprotocol/sdk`, install verified). GraphQL subpath is a separate piece and is NOT part of this issue: only the `./mcp` export and the mcp peer are added here.

L3 (writer evidence): RED — `pnpm vitest run src/mcp tests/architecture/mcp.spec.ts` failed on missing modules (tool-registry, server-bridge) and missing `./mcp` export/peer; GREEN — 18/18 passed; PRESERVE — `pnpm test` 85 files / 825/825 passed; `pnpm typecheck`, `pnpm lint`, `pnpm build` all exit 0 (dist/mcp/index.{js,d.ts} emitted). Deviation: the bridge uses the low-level SDK `Server` (ListTools/CallTool handlers) instead of `McpServer`, because `McpServer.registerTool` only forwards `arguments` when a zod inputSchema is registered and zod is a forbidden non-hoisted transitive dep. Peer range `^1.32.3`.
L4 (parent spot check): `pnpm vitest run src/mcp tests/architecture/mcp.spec.ts` → 18/18 passed, exit 0; `git status` confined to allowed surfaces + the parent's pnpm-lock/devDep change.

L5 (slice boundary): single commit ab709b0 holds 611 authored lines (module + specs + arch test + package wiring + README), past the ~400-line guideline; kept as one commit because the MCP subpath is a single behavior unit (registry + bridge + wiring). Delivery shape (PR) is the user's call.

L6 (verification and review outcomes): independent verifier unavailable — gentle-ai-verify failed at launch with a provider 429 rate-limit error (request req_011CiFTUz6KTQLs3i5Pq4jTw); reported unavailable, not retried. Native review: RDD assess rated the candidate high risk (escalation item 5) and review became due, but START consent was declined for this candidate (declined_this_candidate, no lineage created); the decline is candidate-scoped. Parent-side evidence stands: writer ran pnpm test 825/825, typecheck, lint, build all exit 0; parent spot check 18/18.

L7 (delivery): docs commit 4461cb1; PR JSisques/ddd-kit#84 opened against main with `Refs #48`; review tracking issue #83; CI pending at opening.

L8 (closure): PR #84 merged to main (squash 027ee3a, 2026-12-21). Issue #48 closed as completed per user decision; review issue #83 left open for the independent outside view. Native review consent was declined twice for this feature's candidates.

L9 (independent review, issue #83): native review lineage review-8d2162b8ab35b5a8 over 027ee3a (reviewers: risk, reliability), approved and acknowledged after one correction. Both reviewers and the independent verifier found the same blocking defect: a command or query resolving to `undefined` made the default serializer return `undefined`, so `tools/call` failed with -32602 after the handler had run. Fixed on `fix/mcp-void-result-83`: a result with no value is sent as `null`. RED: 3 failing tests; GREEN: `pnpm check` 96 files / 924 tests, exit 0. Non-blocking follow-ups, not fixed here: (1) handler error messages (and an error's integer `code` and `data`) reach the MCP client verbatim, unlike the HTTP and GraphQL adapters, which use a generic message from 500 on; needs a policy decision; (2) `serializeResult` is called without its receiver, so a class-based tool using `this` fails after its message ran; (3) the import regex shared by the architecture specs misses uncommon import forms (trailing comma, import attributes, comments, template literals, `require`); (4) a whitespace-only tool name is accepted.

Risk: item 5 (adds an optional peer dependency and a devDependency; install surface changes, but the peer is optional so root installs are unaffected)