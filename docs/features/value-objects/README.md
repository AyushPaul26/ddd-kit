---
title: Value objects — components
owner: Javier Plaza Sisqués
sources:
  - src/domain/value-objects/**
verified: 4794b3d
status: current
---

# Value objects

The kit's [value object](../../glossary.md) bases, the six primitive value objects built on them,
and the ten [ADR-0013](../../decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md)
ports of nestjs-kit's value objects (email, url, slug, locale, timezone, ip, phone, phone code,
filename, mime type), plus `DomainException` and the `Invalid*Exception` codes they throw. Applications use them
to type aggregate ids and constrained fields; they validate on construction and compare by
primitives.

Main use cases:

- Extend `ValueObject<TValue, TOptions>` with a mandatory `validate()` and a `toPrimitives()`.
- Use a shipped value object (`StringValueObject`, `UuidValueObject`, `EmailValueObject`, ...) as
  an aggregate id or field type; construction failures throw a typed `DomainException` with a
  stable `CODE`.
- Compare two value objects with `equals` (same class, equal primitives); use them as
  `AggregateRoot` ids, whose equality delegates to them.

## Components (C4 level 3)

```mermaid
classDiagram
    class ValueObject~TValue,TOptions~ {
        <<abstract>>
        #TValue _value
        #TOptions options
        #validate()* void
        +toPrimitives()* ValueObjectPrimitives
        +equals(other) boolean
    }
    class StringValueObject {
        +value string
        #validate() void
        +toPrimitives() string
    }
    class NumberValueObject {
        +value number
        #validate() void
        +toPrimitives() number
    }
    class BooleanValueObject {
        +value boolean
        #validate() void
        +toPrimitives() boolean
    }
    class DateValueObject {
        +value Date (copy)
        #validate() void
        +toPrimitives() string (ISO)
    }
    class EnumValueObject~T~ {
        +value T
        #validate() void
        +toPrimitives() T
    }
    class UuidValueObject {
        +value string
        #validate() void
        +toPrimitives() string
    }
    class EmailValueObject {
        +value string (lowercased, trimmed)
        +toPrimitives() string
    }
    class UrlValueObject {
        +value string
        +toPrimitives() string
    }
    class SlugValueObject {
        +value string (trimmed)
        +toPrimitives() string
    }
    class LocaleValueObject {
        +value string (lowercased, trimmed)
        +toPrimitives() string
    }
    class TimezoneValueObject {
        +value string (trimmed)
        +toPrimitives() string
    }
    class IpValueObject {
        +value string (trimmed)
        +toPrimitives() string
    }
    class PhoneValueObject {
        +value string (E.164-style)
        +toPrimitives() string
    }
    class PhoneCodeValueObject {
        +value string (normalized)
        +toPrimitives() string
    }
    class FilenameValueObject {
        +value string (trimmed)
        +getExtension() string
        +toPrimitives() string
    }
    class MimeTypeValueObject {
        +value string (lowercased, trimmed)
        +getType() string
        +getSubtype() string
        +toPrimitives() string
    }
    ValueObject <|-- StringValueObject
    ValueObject <|-- NumberValueObject
    ValueObject <|-- BooleanValueObject
    ValueObject <|-- DateValueObject
    ValueObject <|-- EnumValueObject
    ValueObject <|-- UuidValueObject
    ValueObject <|-- EmailValueObject
    ValueObject <|-- UrlValueObject
    ValueObject <|-- SlugValueObject
    ValueObject <|-- LocaleValueObject
    ValueObject <|-- TimezoneValueObject
    ValueObject <|-- IpValueObject
    ValueObject <|-- PhoneValueObject
    ValueObject <|-- PhoneCodeValueObject
    class ColorValueObject {
        +value string (trimmed, lowercased)
        +toHex() string
        +toRgb() string
        +toHsl() string
        +toPrimitives() string
    }
    class HexValueObject {
        +value string (lowercased)
        +toNumber() number
        +toPrimitives() string
    }
    class JsonValueObject {
        +value Record<string, unknown>
        +toPrimitives() string (compact JSON)
    }
    ValueObject <|-- FilenameValueObject
    ValueObject <|-- MimeTypeValueObject
    ValueObject <|-- ColorValueObject
    ValueObject <|-- HexValueObject
    ValueObject <|-- JsonValueObject
```

The string ports take no options: each constructor receives a single string, normalizes it, and the
base constructor runs `validate()` (see the table below and the
[data model](data.md) normalization dictionary).

Helper: `generateUuidV7()` (`src/domain/value-objects/uuid/generate-uuid-v7.ts`) returns a
time-ordered UUID (RFC 9562 v7) via the `uuid` package; it is not a value object.

## Construction and validation rules

`ValueObject`'s constructor sets `_value` and `options`, then runs the mandatory `validate()`, so
validation happens on construction and can read both
(`src/domain/value-objects/value-object.ts`). Each rule below is read from the subclass's
`validate()`; every failure throws the listed exception. The nestjs-kit ports normalize the
input in their constructor (lowercase, trim, strip or prepend `+`); nullish input is coerced to
`''` so validation fails with the typed exception instead of a `TypeError`.

| Value object | Options | Rules (in `validate()` order) |
|---|---|---|
| `StringValueObject` | `minLength?`, `maxLength?`, `pattern?: RegExp` | bounds must be non-negative integers; `minLength <= maxLength`; value must be a string; length within bounds; `pattern` must match (`lastIndex` reset first) |
| `NumberValueObject` | `min?`, `max?`, `integer?` | bounds must be finite; `min <= max`; value must be a finite number; `integer: true` requires an integer; value within bounds |
| `BooleanValueObject` | none | value must be `typeof 'boolean'` |
| `DateValueObject` | `min?`, `max?` | bounds must be valid Dates; `min <= max`; value must be a valid Date; value within bounds. Immutable: copies the Date in and out (the `value` getter returns a copy) |
| `EnumValueObject<T>` | `values: readonly T[]` (required) | `values` must be a non-empty array of unique entries; value must be one of them |
| `UuidValueObject` | `version?` (1-8) | `version` option must be an integer 1-8; value must match the RFC 9562 pattern; if `version` is given, the UUID's version digit must match. Format only; generation is out of scope |
| `EmailValueObject` | none | non-empty; must match a practical RFC 5322-oriented pattern (ported from nestjs-kit); at most 254 characters; local part at most 64 characters |
| `UrlValueObject` | none | non-empty; must start with `http` (prefix check only, no full URL parse) |
| `SlugValueObject` | none | non-empty and not only hyphens; at most 100 characters; must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`; cannot start or end with a hyphen |
| `LocaleValueObject` | none | length 2-10; must match `^[a-z]{2}$`; must be in a fixed allowlist ported from the reference |
| `TimezoneValueObject` | none | length 3-50; must be in a fixed allowlist ported from the reference, case-sensitive (includes `UTC` and 51 `Region/City` entries) |
| `IpValueObject` | none | non-empty; IPv4 (four octets, each <= 255) or one of the simplified IPv6 patterns (full eight-group or `::`-compressed), verbatim from the reference |
| `PhoneValueObject` | none | after normalization, must match `^\+[1-9]\d{1,14}$` (E.164-style: leading digit 1-9, 7-15 digits); at least 7 digits |
| `PhoneCodeValueObject` | none | after normalization, length 2-5; must match `^\+[1-9]\d{0,3}$`; must be in a fixed allowlist ported from the reference |
| `FilenameValueObject` | none | non-empty; at most 255 characters; not `.` or `..`; no path separators (`/`, `\`) or control characters (`\x00`-`\x1f`) |
| `MimeTypeValueObject` | none | non-empty; at most 255 characters; must match `type/subtype` (`^[a-zA-Z0-9][\w!#$&\-^.+]*\/[a-zA-Z0-9][\w!#$&\-^.+]*$` before lowercasing) |
| `ColorValueObject` | none | non-empty; must be hex (`#fff` or `#ffffff`), `rgb(r,g,b)`, `hsl(h,s%,l%)`, or one of the 14 fixed named colors (patterns and list verbatim from the reference); `toHex`/`toRgb`/`toHsl` convert with the standard algorithms (3-digit hex is expanded before parsing) |
| `HexValueObject` | none | non-empty after lowercasing; must match `^[0-9a-fA-F]+$`; `toNumber()` parses base 16 |
| `JsonValueObject` | `allowEmpty?`, `maxDepth?`, `requiredKeys?`, `allowedKeys?`, `schema?` | strings must parse to a JSON object (not an array or primitive); empty allowed unless `allowEmpty: false`; then depth, required keys, allowed keys, and a simple type-schema check, in `validate()` order |

> The locale allowlist contains compound tags (`en-US`, ...), but the two-letter pattern runs
> first, so only two-letter codes can pass validation; the source comments mark the compound
> entries as unreachable (`src/domain/value-objects/locale/locale.value-object.ts`).

## Equality

`ValueObject.equals` (`src/domain/value-objects/value-object.ts`): false for `null`/`undefined`;
false for a different constructor; otherwise primitives compared field by field
(`Object.is` per key, same key count for composite records). Scalars use `Object.is`, so
`1` and `'1'` are never equal. `AggregateRoot` inherits `equals` from `Entity`
(`src/domain/entity/entity.ts`), which applies the same rule to the id: same class and equal id.

## Exceptions and CODEs

Every failure extends `DomainException<TCode>` (`src/domain/value-objects/domain.exception.ts`),
which carries a stable `code` and an optional `cause`; each subclass declares its code once as
`static readonly CODE`, so callers compare against `SomeException.CODE` and `error.code` is typed
as that literal. The set of codes stays open: each bounded context adds its own.

| Exception | CODE | Message prefix | Thrown by |
|---|---|---|---|
| `FieldIsRequiredException` | `FIELD_IS_REQUIRED` | `Field is required: <field>` | `Builder.validate()` (`src/domain/builders/builder.ts`), not a value object |
| `InvalidStringException` | `INVALID_STRING` | `Invalid string: <reason>` | `StringValueObject.validate` |
| `InvalidNumberException` | `INVALID_NUMBER` | `Invalid number: <reason>` | `NumberValueObject.validate` |
| `InvalidBooleanException` | `INVALID_BOOLEAN` | `Invalid boolean: <reason>` | `BooleanValueObject.validate` |
| `InvalidDateException` | `INVALID_DATE` | `Invalid date: <reason>` | `DateValueObject.validate` |
| `InvalidEnumException` | `INVALID_ENUM` | `Invalid enum: <reason>` | `EnumValueObject.validate` |
| `InvalidUuidException` | `INVALID_UUID` | `Invalid UUID: <reason>` | `UuidValueObject.validate` |
| `InvalidEmailException` | `INVALID_EMAIL` | `Invalid email: <reason>` | `EmailValueObject.validate` |
| `InvalidUrlException` | `INVALID_URL` | `Invalid URL: <reason>` | `UrlValueObject.validate` |
| `InvalidSlugException` | `INVALID_SLUG` | `Invalid slug: <reason>` | `SlugValueObject.validate` |
| `InvalidLocaleException` | `INVALID_LOCALE` | `Invalid locale: <reason>` | `LocaleValueObject.validate` |
| `InvalidTimezoneException` | `INVALID_TIMEZONE` | `Invalid timezone: <reason>` | `TimezoneValueObject.validate` |
| `InvalidIpException` | `INVALID_IP` | `Invalid IP: <reason>` | `IpValueObject.validate` |
| `InvalidPhoneException` | `INVALID_PHONE` | `Invalid phone: <reason>` | `PhoneValueObject.validate` |
| `InvalidPhoneCodeException` | `INVALID_PHONE_CODE` | `Invalid phone code: <reason>` | `PhoneCodeValueObject.validate` |
| `InvalidFilenameException` | `INVALID_FILENAME` | `Invalid filename: <reason>` | `FilenameValueObject.validate` |
| `InvalidMimeTypeException` | `INVALID_MIME_TYPE` | `Invalid MIME type: <reason>` | `MimeTypeValueObject.validate` |
| `InvalidColorException` | `INVALID_COLOR` | `Invalid color: <reason>` | `ColorValueObject.validate` |
| `InvalidHexException` | `INVALID_HEX` | `Invalid hex: <reason>` | `HexValueObject.validate` |
| `InvalidJsonException` | `INVALID_JSON` | `Invalid JSON: <reason>` | `JsonValueObject.validate` |

`src/domain/value-objects/domain.exception.spec.ts` pins the seven codes above (plus
`INVALID_FILTER_FIELD` from the querying area); each port's own spec pins its code (e.g.
`src/domain/value-objects/email/email.value-object.spec.ts`), and
`src/transport/errors/problem-details.spec.ts` pins every `KIT_STATUSES` code.

The HTTP status of each code is registered per context in `transport`
([ADR-0006](../../decisions/0006-http-status-comes-from-a-per-context-registry.md)); the kit ships
no central code list. The default `ErrorStatusRegistry` assigns 400 to every `Invalid*Exception`
code in the table, `FIELD_IS_REQUIRED` and `INVALID_REQUEST`, and 409 to `VERSION_CONFLICT`
(`src/transport/errors/error-status-registry.ts:KIT_STATUSES`); see the
[error catalog](../../operations/errors.md).

## Depends on / used by

- Uses: the `uuid` package (`generateUuidV7` only). `domain` depends on nothing else.
- Used by: [aggregates and events](../aggregates-and-events/README.md) (`AggregateRoot<TId>` is
  typed by a value object; `storageKey` in the in-memory repositories keys ids by their
  primitives).

## Planned vs shipped

Shipped: the six base value objects and the ten nestjs-kit ports above (email, url, slug, locale,
timezone, ip, phone, phone code, filename, mime type; commits e007233 and 4794b3d). Still planned
by [ADR-0013](../../decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md), **not in the
code yet**: numeric range, dimensions, length unit, vector, color, hex, json; password is
explicitly not ported.

## Findings

Compared against the root `README.md` and `docs/README.md` at the verified commit:

- The root `README.md` value-objects row lists all sixteen value objects plus `generateUuidV7`
  — accurate against `src/domain/index.ts`.
- `docs/README.md` (feature index) still describes the value-objects feature as "`ValueObject` and
  its string, number, boolean, date, enum and UUID subclasses" — stale now that the ten
  nestjs-kit ports ship. Outside this feature's edit surface; reported to the docs owner.
- No other mismatch found between the docs in scope and `src/domain/value-objects/**`.

## Open questions

- None for this document.

## See also

[Data model](data.md) ·
[Aggregates and events](../aggregates-and-events/README.md) ·
ADR: [0013](../../decisions/0013-the-kit-ports-the-value-objects-of-nestjs-kit.md) (web and files
groups shipped; numbers, measures and formats still planned)