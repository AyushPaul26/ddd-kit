---
title: Local setup
owner: Javier Plaza Sisqués
sources:
  - package.json
  - pnpm-workspace.yaml
  - tsconfig.json
  - tsconfig.build.json
  - vitest.config.ts
  - eslint.config.js
verified: 4794b3d
status: current
---

# Local setup

## Prerequisites

| Tool | Version | Source |
|---|---|---|
| Node.js | `^20.19.0 \|\| ^22.13.0 \|\| >=24` (CI uses 24) | `package.json:engines`, `.github/workflows/ci.yml` |
| pnpm | `12.21.0` | `package.json:packageManager` |

## Install and check

```sh
pnpm install
pnpm check
```

`pnpm check` is what CI runs (`.github/workflows/ci.yml`). It chains the scripts below in order and stops at the first failure.

| Script | Command | Does |
|---|---|---|
| `typecheck` | `tsc -p tsconfig.json --noEmit` | Type-checks `src`, `tests` and `vitest.config.ts` |
| `lint` | `eslint . --max-warnings=0` | Lints with `@jsisques/eslint-config`; any warning fails |
| `test` | `vitest run` | Runs every test once |
| `build` | `tsc -p tsconfig.build.json` | Compiles `src` (without specs) to `dist` |
| `check` | `pnpm typecheck && pnpm lint && pnpm test && pnpm build` | All of the above |

`prepack` runs `build`, so `npm pack` and `npm publish` always ship a fresh `dist` (`package.json:scripts`).

## Tests

`vitest.config.ts` includes `src/**/*.spec.ts` and `tests/**/*.spec.ts`.

| Folder | Holds |
|---|---|
| `src/**/*.spec.ts` | Unit tests next to the code they cover |
| `tests/architecture/` | The layer dependency rule, see [layers](../architecture/c4-containers.md#dependency-rule) |
| `tests/contracts/` | Wire contracts: Problem Details and the `Criteria` query string |

## TypeScript

`tsconfig.json` targets ES2023 with `NodeNext` modules and `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax` on. Relative imports therefore end in `.js` (see any `src/*/index.ts`). `tsconfig.build.json` extends it, keeps only `src` and excludes specs.

`pnpm-workspace.yaml` exempts `@jsisques/eslint-config@0.2.0` from pnpm's `minimumReleaseAge`.

> Inferred: the exemption lets the repository use that freshly published config version before the minimum release age passes.
