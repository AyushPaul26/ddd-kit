---
title: Value objects — overview
owner: Javier Plaza Sisqués
sources:
  - src/domain/value-objects/**
verified: 6408c30
status: current
---

# Value objects

The kit's [value object](../../glossary.md) base, the value objects built on it and the exceptions they throw.
Applications use them to type entity ids and constrained fields. Each one validates on construction, and two are
equal when they have the same class and the same primitives. The primitives group came first; the web, file,
number, measure and format groups are ported from nestjs-kit
([ADR-0013](../../decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md), which leaves out the password).

[Data model](data.md) lists what each value object accepts, how it normalizes input and what it returns.

## Components (C4 level 3)

```mermaid
flowchart TB
    base["ValueObject"]
    prim["Primitives"]
    web["Web and files"]
    meas["Numbers and measures"]
    fmt["Formats"]
    exc["DomainException and subclasses"]
    uuid["generateUuidV7"]

    prim -->|extends| base
    web -->|extends| base
    meas -->|extends| base
    fmt -->|extends| base
    base -.->|validate throws| exc
```

| Component | Responsibility | Code |
|---|---|---|
| `ValueObject<TValue, TOptions>` | Base class. Runs the subclass's `validate()` after setting the value and options, and compares by primitives | `src/domain/value-objects/value-object.ts` |
| Primitives | String, number, boolean, date, enum and UUID, configured with options | `src/domain/value-objects/{string,number,boolean,date,enum,uuid}` |
| Web and files | Email, URL, slug, locale, timezone, IP, phone, phone code, file name, MIME type | `src/domain/value-objects/{email,url,slug,locale,timezone,ip,phone,phone-code,filename,mime-type}` |
| Numbers and measures | Numeric range, dimensions, length unit, vector | `src/domain/value-objects/{numeric-range,dimensions,length-unit,vector}` |
| Formats | Color (with hex, RGB and HSL conversion), hex string, JSON object | `src/domain/value-objects/{color,hex,json}` |
| `DomainException<TCode>` | Base of every domain failure: a `code` and an optional `cause`. Each subclass declares `static readonly CODE`, so callers compare against it | `src/domain/value-objects/domain.exception.ts` |
| `FieldIsRequiredException` | `FIELD_IS_REQUIRED`. Thrown by the builders, not by a value object | `src/domain/value-objects/field-is-required.exception.ts`, `src/domain/builders/builder.ts` |
| `generateUuidV7` | Time-ordered UUID (RFC 9562 v7). A function, not a value object | `src/domain/value-objects/uuid/generate-uuid-v7.ts` |

`LengthUnitValueObject` extends `EnumValueObject`. Every other value object extends `ValueObject` directly.

## Equality

`ValueObject.equals` is false for `null`, `undefined` or another class. Otherwise it compares `toPrimitives()`
with `Object.is`: directly for a scalar, element by element for an array and key by key for a flat record. So `0`
and `-0` differ. `toPrimitives()` can't return nested structures, which is why `JsonValueObject` returns a string.

## Depends on / used by

- Uses the `uuid` package (`generateUuidV7` only) and the runtime's `Intl` (locale and timezone).
- Used by entities and aggregates as their id type ([aggregates and events](../aggregates-and-events/README.md)).
  The in-memory repositories key ids by their primitives (`src/infrastructure/repositories/storage-key.ts`).
- The HTTP status of each exception code belongs to [errors](../errors/README.md).

## Open questions

- `TimezoneValueObject` accepts an alias in the wrong case, such as `ETC/UTC`, `US/PACIFIC` or `Pst`, although
  [ADR-0023](../../decisions/0023-locale-timezone-and-ip-follow-their-standards.md) says names are case-sensitive.
  Should they be rejected? `TBD (owner: Javier Plaza Sisqués)`
- `ColorValueObject` checks the shape of `rgb()` and `hsl()` but not their ranges, so `rgb(999,0,0)` is valid and
  `toHex()` returns a malformed string. Is that intended? `TBD (owner: Javier Plaza Sisqués)`
- `JsonValueObject` and `NumericRangeValueObject` keep the object passed in, so changing it later changes the value
  object without validating again. Should they copy it? `TBD (owner: Javier Plaza Sisqués)`

## See also

[Data model](data.md) ·
ADRs: [0013](../../decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md) (ported value objects),
[0023](../../decisions/0023-locale-timezone-and-ip-follow-their-standards.md) (locale, timezone and IP)
