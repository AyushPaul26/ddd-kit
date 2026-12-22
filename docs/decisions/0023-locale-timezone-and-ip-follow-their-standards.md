# ADR-0023: Locale, timezone and IP follow their standards, not nestjs-kit's rules

- **Status:** Accepted
- **Date:** 2026-12-22

## Decision

| Value object | Rule |
|--------------|------|
| Locale | A two-letter language with an optional region (`en`, `en-US`, `es-419`). The case is normalized: `en-us` becomes `en-US`. The runtime's `Intl` must know the language and the region |
| Timezone | Any IANA zone or alias the runtime's `Intl` knows, case-sensitive and stored as written |
| IP | IPv4 without leading zeros, or IPv6 in any of its text forms (`::`, `fe80::1`, `::ffff:192.168.1.1`), checked without the runtime |

This amends [ADR-0013](0013-the-kit-ports-the-value-objects-of-nestjs-kit.md) for these three value objects. The others keep nestjs-kit's rules.

## Context

The rules ported from nestjs-kit rejected common values, such as `en-US`, `Europe/Lisbon` and `2001:db8::1`, and accepted malformed addresses, such as `01.2.3.4` ([#163](https://github.com/JSisques/ddd-kit/issues/163)). The locale and timezone rules were fixed lists. A complete list would have to follow every release of the IANA database, so the owner chose `Intl`.

## Consequences

- The kit has no list to maintain, but the result depends on the ICU data of the runtime: a new zone can be valid on one Node.js version and unknown on another.
- `Intl` also knows a few names that are not in the IANA database, such as `PST`, and the kit accepts them.
- `Etc/UTC` and `UTC` are different values: aliases are not resolved, because the canonical name also depends on the runtime.
- Every locale and timezone that was valid is still valid. An IP address with leading zeros or too many groups is now rejected, also when it comes from stored data.
