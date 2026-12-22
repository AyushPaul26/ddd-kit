# Web value objects (issue #19)

Objective: port the web value objects from nestjs-kit (Foundations piece 4, ADR-0013). Branch: `feat/web-value-objects` (base `origin/main` 8df920e). Runner: vitest (`pnpm test`); full gate `pnpm check` (lint, typecheck, test, build). Delivery: ask-on-risk.

## Specs

- S1: "Email, url, slug, locale, timezone, ip, phone and phone code value objects." (issue #19)
- S2: "Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status." (issue #19)
- S3: "Each one follows the existing pattern: it extends the matching base value object and throws its own `Invalid*Exception` with a `static readonly CODE`." (ADR-0013:16)
- S4: "Each value object comes from nestjs-kit's rules, with **no NestJS or class-validator dependency**." (ADR-0013:24)
- S5: "The kit registers the HTTP status of each new exception code, as it does for the existing ones (ADR-0006)." (ADR-0013:25) — existing kit VO codes map to 400 in `src/transport/errors/error-status-registry.ts`.
- Assumption A1: slug and phone code throw their own `InvalidSlugException` / `InvalidPhoneCodeException` (nestjs-kit used `InvalidStringException`), per S2.
- Assumption A2: every new code maps to HTTP 400, like the existing value object codes.
- Assumption A3: new VOs and exceptions are exported from `src/domain/index.ts` and listed in `README.md`, like the existing ones.
- Assumption A4: no new runtime dependency (only `uuid` today); rules are ported as plain TypeScript.

## Tasks

T# | S# | files | risk | status | commit
--- | --- | --- | --- | --- | ---
T1 | S1-S5 | `src/domain/value-objects/email/*`, domain index, status registry + spec | none | done | ba9193d
T2 | S1-S5 | `src/domain/value-objects/url/*`, same shared files | none | done | f80b884
T3 | S1-S5, A1 | `src/domain/value-objects/slug/*`, same shared files | none | done | c13ddb3
T4 | S1-S5 | `src/domain/value-objects/locale/*`, same shared files | none | done | 3af50c4
T5 | S1-S5 | `src/domain/value-objects/timezone/*`, same shared files | none | done | f8c1697
T6 | S1-S5 | `src/domain/value-objects/ip/*`, same shared files | none | done | 4455c00
T7 | S1-S5 | `src/domain/value-objects/phone/*`, same shared files | none | done | 78bcada
T8 | S1-S5, A1 | `src/domain/value-objects/phone-code/*`, same shared files | none | done | ee835dd
T9 | S1-S2, A3 | `README.md` | none | done | 112db18

Route: every task delegated to `gentle-ai-worker` (full delegation mode, sequential). Shared files edited by each task: `src/domain/index.ts`, `src/transport/errors/error-status-registry.ts`, `src/transport/errors/problem-details.spec.ts`.

## Log

- L1 (2026-12-14) original input: "Input: https://github.com/JSisques/ddd-kit/issues/19" — issue #19 "Port the web value objects from nestjs-kit": "Piece 4 of the *Foundations* milestone ([ADR-0013](https://github.com/JSisques/ddd-kit/blob/main/docs/decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md)). ## What - Email, url, slug, locale, timezone, ip, phone and phone code value objects. - Each throws its own `Invalid*Exception` with a `static readonly CODE`, registered with its HTTP status." (no comments)
- L2: exploration map: base `src/domain/value-objects/value-object.ts:22`; pattern `date/date.value-object.ts`, `date/invalid-date.exception.ts`; registry `KIT_STATUSES` in `src/transport/errors/error-status-registry.ts:15-26`; registry test `src/transport/errors/problem-details.spec.ts:35-47`; barrel `src/domain/index.ts:21-35`; README `:16-17`. Local nestjs-kit clone is empty; reference sources fetched from github.com/sisques-labs/nestjs-kit into `.scratch/nestjs-kit-ref/` (git-excluded; `.ts` renamed to `.ts.txt` so ESLint skips them; remove at close).
- L3: T1 done (ba9193d). Decision: web VOs extend `ValueObject<string>` directly when `StringValueObject` would force `InvalidStringException` (S2) or cannot express the rules; nestjs-kit helper accessors (e.g. `getLocalPart()`) are not ported, only validation rules and messages. Gate: `pnpm check` exit 0, 271 tests.
- L4: T2 done (f80b884). Convention: exception message is `Invalid <thing>: <reference reason>` (kit wrapper), reference reasons kept verbatim. Gate: `pnpm check` exit 0, 281 tests.
- L5: T3 done (c13ddb3). Fixed defaults only (no reference option overrides); slug generation factory not ported. Note for verify: edge-hyphen branch is unreachable (pattern already rejects it). Gate: `pnpm check` exit 0, 301 tests.
- L6: T4 done (3af50c4). Faithful port surfaced a reference quirk: input is lowercased before the pattern check, so only 2-letter codes (`en`, `es`) are accepted; `en-US` is rejected and the 66 compound allowlist entries are unreachable (kept verbatim, commented). Open question for the user: keep nestjs-kit behavior or accept `xx-YY`. Gate: `pnpm check` exit 0, 318 tests.
- L7: T5 done (f8c1697). Reference quirk: fixed 54-zone case-sensitive allowlist, so valid IANA zones like `Europe/Lisbon` are rejected (kept, pinned by a test; same open question as L6, alternative is an `Intl` check). Gate: `pnpm check` exit 0, 335 tests.
- L8: T6 done (4455c00). Reference quirk (worst so far): the compressed IPv6 pattern rejects valid addresses (`::`, `fe80::1`, `2001:db8::1`, `::ffff:192.168.1.1`) and over-accepts `1:2:3:4:5:6:7:8::9` and `01.2.3.4`. Kept per S4, pinned by tests, added to the open question. Gate: `pnpm check` exit 0, 354 tests.
- L9: T7 done (78bcada). E.164 after normalization (strip non-digits, prepend `+`); unreachable empty/length branches dropped; national numbers with a leading 0 are rejected (reference). Gate: `pnpm check` exit 0, 370 tests.
- L10: T8 done (ee835dd). 206-entry calling-code allowlist verified byte-identical to the reference; the reference's normalization order leaves embedded `+` (`3+4` rejected, unlike phone). Gate: `pnpm check` exit 0, 387 tests.
- L11: T9 done (112db18). Final verify (gentle-ai-verify) over 8df920e..112db18: S1-S5 and A1-A4 pass, no blockers, `pnpm check` exit 0 (387 tests). Log corrections: timezone allowlist has 52 entries (not 54); ip rejects `1:2:3:4:5:6:7:8::9` (no over-accept); phone also rejects an embedded `+` (`3+4567890`), so L10's "unlike phone" is wrong. Advisory: slug error texts come from the reference's `validateSlug()` messages, while the reference actually raised StringValueObject messages; accept/reject set is identical. Scratch removed: `.scratch/` and verifier temp dir.
- L12 (2026-12-14) user: "crea la pr". Branch pushed; PR https://github.com/JSisques/ddd-kit/pull/55 (open, base main, label `domain`, Closes #19).
