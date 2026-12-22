---
title: System context (C4 level 1)
owner: Javier Plaza Sisqués
sources:
  - package.json
  - .github/workflows/**
  - renovate.json
verified: 6408c30
status: current
---

# System context

`@jsisques/ddd-kit` is an npm library, not a running system. It gives TypeScript applications the contracts, base classes and conventions of each DDD layer, plus in-memory adapters for tests and prototypes (`README.md`, [ADR-0010](../decisions/0010-the-kit-defines-how-to-work.md)). Real adapters (databases, brokers, frameworks) belong to each consuming application.

```mermaid
flowchart LR
    dev(["Application developer<br/>Builds a bounded context with the kit"])
    app["Consuming application<br/>Backend or frontend, any framework"]
    kit["<b>@jsisques/ddd-kit</b><br/>Framework-free DDD building blocks"]
    npm["npm registry<br/>(external)"]
    gh["GitHub<br/>Repository, Actions, releases (external)"]
    uuid["uuid package<br/>(runtime dependency)"]
    peers["graphql and MCP SDK<br/>(optional peer dependencies)"]
    ren["Renovate<br/>Dependency updates (external)"]
    dev -->|"Writes code that imports the kit"| app
    app -->|"Imports subpath exports"| kit
    kit -->|"Generates UUID v7 with"| uuid
    kit -->|"Its graphql and mcp subpaths import"| peers
    app -->|"Installs only the ones it uses"| peers
    ren -->|"Opens and auto-merges update PRs in"| gh
    gh -->|"Publishes releases to"| npm
    npm -->|"Installs the package into"| app
    gh -->|"Builds and tests"| kit
```

| Actor or system | Role | Integration | Source |
|---|---|---|---|
| Consuming application | Imports the layers it needs | `pnpm add @jsisques/ddd-kit`, ESM imports by subpath | `package.json:exports`, `README.md` "Install" |
| npm registry | Distributes the package; only `dist` is shipped | `npm publish --access public` through trusted publishing | `package.json:files`, `.github/workflows/publish.yml` |
| GitHub Actions | Runs `pnpm check` on every PR and push to `main` (also against graphql 16), cuts releases, publishes | `ci.yml`, `release-please.yml`, `publish.yml` | `.github/workflows/` |
| `uuid` | The only runtime dependency | npm dependency `^14.0.3` | `package.json:dependencies`, `src/domain/value-objects/uuid/generate-uuid-v7.ts` |
| `graphql` | Needed only by `@jsisques/ddd-kit/graphql` | Optional peer dependency `^16.9.0 \|\| ^17.0.0` | `package.json:peerDependencies` |
| `@modelcontextprotocol/sdk` | Needed only by `@jsisques/ddd-kit/mcp` | Optional peer dependency `^1.32.3` | `package.json:peerDependencies` |
| Renovate | Keeps dependencies and the lock file up to date, Mondays before 6am, with auto-merge on | Update PRs in GitHub | `renovate.json` |

The package is ESM only (`"type": "module"`), declares `"sideEffects": false` and supports Node `^20.19.0 || ^22.13.0 || >=24` (`package.json`).

The inside of the kit, its five layers and two protocol subpaths, is in [containers](c4-containers.md).

> Inferred: the kit targets both backend (transport) and frontend (presentation) consumers, so a single application usually imports only some of the subpaths.
