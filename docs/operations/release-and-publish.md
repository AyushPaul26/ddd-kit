---
title: Release and publish
owner: Javier Plaza Sisqués
sources:
  - .github/workflows/**
  - release-please-config.json
  - .release-please-manifest.json
  - package.json
verified: 6408c30
status: current
---

# Release and publish

Versioning and publishing are separate steps: release-please cuts the GitHub release and `publish.yml` ships its tag to npm (comment in `.github/workflows/publish.yml`).

```mermaid
sequenceDiagram
    autonumber
    actor M as Maintainer
    participant GH as GitHub (main)
    participant RP as release-please.yml
    participant PUB as publish.yml
    participant NPM as npm registry
    M->>GH: merge PR with Conventional Commits
    GH->>RP: push to main
    RP->>GH: open or update release PR (version, CHANGELOG.md)
    M->>GH: merge release PR
    GH->>RP: push to main
    RP->>GH: create tag and GitHub release
    GH->>PUB: release published
    PUB->>PUB: pnpm install --frozen-lockfile, pnpm check
    PUB->>NPM: npm view name@version
    alt version already published
        NPM-->>PUB: found
        PUB->>PUB: skip, exit 0
    else not published
        PUB->>NPM: npm publish --access public (OIDC)
    end
```

## Release

1. Every push to `main` runs `.github/workflows/release-please.yml` (`googleapis/release-please-action@v5`). It keeps a release PR open with the next version and the `CHANGELOG.md` entry.
2. Configuration: `release-please-config.json` (`release-type: node`, `bump-minor-pre-major: false`, tags without component, e.g. `v0.1.0`) and `.release-please-manifest.json` (current version `0.1.0`).
3. The workflow uses the `RELEASE_PLEASE_TOKEN` secret instead of `GITHUB_TOKEN`, because a release created with `GITHUB_TOKEN` would not trigger `publish.yml`.
4. Merging the release PR creates the tag and the GitHub release.

## Publish

1. A published release triggers `.github/workflows/publish.yml`; it can also be run by hand (`workflow_dispatch`) with a `tag` input such as `v0.1.0`.
2. It checks out that tag, sets up Node 26, installs npm latest (trusted publishing needs npm >= 11.5.1), runs `pnpm install --frozen-lockfile` and `pnpm check`.
3. If `name@version` from `package.json` is already on npm, it skips; otherwise it runs `npm publish --access public`. Authentication is OIDC (`id-token: write`); the npm trusted publisher must point to `publish.yml` by that exact file name.
4. `concurrency: publish` without cancellation: two publish runs never overlap.

## Verify

- The `publish` workflow run is green and the version appears with `npm view @jsisques/ddd-kit version`.
- TBD (owner: Javier Plaza Sisqués): any smoke test of the published package (none exists in the repository).

## Roll back

Nothing in the repository automates a rollback.

- A failed `publish` run before `npm publish` leaves npm untouched: fix it and rerun with `workflow_dispatch` and the same tag. A rerun of an already published version skips safely.
- A broken published version: TBD (owner: Javier Plaza Sisqués), see open questions.

## Open questions

- After a bad release, is the policy `npm deprecate` plus a patch release, or `npm unpublish` within npm's window? (owner: Javier Plaza Sisqués)
- Should a smoke test install the packed tarball and import each subpath before publishing? (owner: Javier Plaza Sisqués)
