---
title: Value objects — data model
owner: Javier Plaza Sisqués
sources:
  - src/domain/value-objects/**
verified: 6408c30
status: current
---

# Data model

A library feature with no database. The code for each row is in `src/domain/value-objects/<name>/`; the
[overview](README.md) describes the base class. A rejected value or option throws the exception whose code is in
the table.

## Primitive value objects

Input is stored as given.

| Value object | Options | Accepts | `toPrimitives()` | Code |
|---|---|---|---|---|
| `StringValueObject` | `minLength?`, `maxLength?`, `pattern?` | A string within the lengths (non-negative integers, min not above max) that matches `pattern` | the string | `INVALID_STRING` |
| `NumberValueObject` | `min?`, `max?`, `integer?` | A finite number within the finite, inclusive bounds; an integer if `integer` is `true` | the number | `INVALID_NUMBER` |
| `BooleanValueObject` | none | A boolean | the boolean | `INVALID_BOOLEAN` |
| `DateValueObject` | `min?`, `max?` | A valid `Date` within the inclusive bounds. Copied on the way in and out | ISO 8601 string | `INVALID_DATE` |
| `EnumValueObject<T>` | `values` (required, non-empty, unique) | One of `values` | the value | `INVALID_ENUM` |
| `UuidValueObject` | `version?` (1 to 8) | RFC 9562 text form with version 1 to 8 and variant `8`-`b`, in either case; the given version if set. The nil UUID is rejected | the string as given | `INVALID_UUID` |

## Web and file value objects

Each takes one string and returns the normalized string. `null` and `undefined` fail with the typed exception.

| Value object | Normalization | Accepts | Code |
|---|---|---|---|
| `EmailValueObject` | lowercase, trim | A practical RFC 5322 pattern; at most 254 characters, local part at most 64 | `INVALID_EMAIL` |
| `UrlValueObject` | none | Any non-empty string starting with `http` (prefix check only, case-sensitive) | `INVALID_URL` |
| `SlugValueObject` | trim | Lowercase letters and digits joined by single hyphens; at most 100 characters | `INVALID_SLUG` |
| `LocaleValueObject` | trim, language lowercase, region uppercase | Two-letter language with an optional two-letter or three-digit region (`en`, `en-US`, `es-419`), both named by the runtime's `Intl`. This includes `ZZ` ("Unknown Region") | `INVALID_LOCALE` |
| `TimezoneValueObject` | trim | 2 to 50 characters, segments starting with a capital, a zone or alias the runtime's `Intl` knows. Offsets such as `+01:00` are rejected. See the [open question on case](README.md) | `INVALID_TIMEZONE` |
| `IpValueObject` | trim | IPv4 without leading zeros, or IPv6 with at most one `::` and an optional IPv4 tail. No zone id (`%eth0`) | `INVALID_IP` |
| `PhoneValueObject` | remove all but digits and `+`, prepend `+` if missing | `+`, then 7 to 15 digits, the first not `0` | `INVALID_PHONE` |
| `PhoneCodeValueObject` | trim, prepend `+` if missing, remove all but digits and `+` | A dialing code from the fixed list in the class | `INVALID_PHONE_CODE` |
| `FilenameValueObject` | trim | 1 to 255 characters, not `.` or `..`, no `/`, `\` or characters `\x00` to `\x1f` | `INVALID_FILENAME` |
| `MimeTypeValueObject` | trim, lowercase | `type/subtype`, at most 255 characters, no parameters | `INVALID_MIME_TYPE` |

`FilenameValueObject.getExtension()` returns the lowercased extension without the dot, or `''`.
`MimeTypeValueObject` has `getType()` and `getSubtype()`.

Locale and timezone results depend on the ICU data of the runtime, and IP addresses are kept as written, so two
spellings of one address or zone are not equal
([ADR-0023](../../decisions/0023-locale-timezone-and-ip-follow-their-standards.md)).

## Numbers and measures

Length units are `MILLIMETER`, `CENTIMETER`, `METER`, `INCH` and `FOOT`, case-sensitive
(`length-unit/length-units.constants.ts:LENGTH_UNITS`). The kit does not convert between them.

| Value object | Input and options | Accepts | `toPrimitives()` | Code |
|---|---|---|---|---|
| `NumericRangeValueObject` | `{ min, max }` | Finite numbers, `min <= max` | `{ min, max }` | `INVALID_NUMERIC_RANGE` |
| `DimensionsValueObject` | `{ length, width, height, unit }`; `min?`, `max?`, `allowDecimals?`, `precision?` | A length unit and three finite numbers above 0, within `min`/`max`; integers if `allowDecimals` is `false`; at most `precision` decimals. The options themselves are not validated | `{ length, width, height, unit }` | `INVALID_DIMENSIONS` |
| `LengthUnitValueObject` | a string | A length unit | the unit | `INVALID_LENGTH_UNIT` |
| `VectorValueObject` | `number[]`; `dimensions?` | A non-empty array of finite numbers, of length `dimensions` if set. Copied on the way in and out | array of numbers | `INVALID_VECTOR` |

`precision` counts the digits after the dot in the number's string form, so a value written in exponent notation
such as `1e-7` passes.

`DimensionsValueObject` computes volume, base, surface and lateral areas, longest and shortest side and `isCube()`.
`VectorValueObject` computes magnitude, normalization, dot product, Euclidean distance and cosine similarity.
Mixed dimensions, or a zero vector where it cannot be used, throw `INVALID_VECTOR`. `normalize()` returns a vector
without options.

## Formats

| Value object | Normalization | Accepts | `toPrimitives()` | Code |
|---|---|---|---|---|
| `ColorValueObject` | trim, lowercase | `#rgb`, `#rrggbb`, `rgb(r,g,b)`, `hsl(h,s%,l%)` with unsigned integers, or one of 14 named colors | the string | `INVALID_COLOR` |
| `HexValueObject` | lowercase (no trim) | One or more hex digits, without `#` or `0x` | the string | `INVALID_HEX` |
| `JsonValueObject` | parses a string; `undefined` or `null` becomes `{}` | A JSON object, not an array or primitive, that passes the options below | compact JSON string | `INVALID_JSON` |

`ColorValueObject.toHex()`, `toRgb()` and `toHsl()` return named colors unchanged.
`HexValueObject.toNumber()` parses base 16.

`JsonValueObject` options:

| Option | Rule |
|---|---|
| `allowEmpty` | `{}` is accepted unless this is `false` |
| `maxDepth` | Maximum nesting; `{}` is 0, `{ "a": 1 }` is 1, arrays count as a level |
| `requiredKeys` | Top-level keys that must exist (checked with `in`, so inherited names count) |
| `allowedKeys` | No other top-level key may exist |
| `schema` | Each key must exist and match its type: `'array'`, or a `typeof` name (`'object'` also matches `null` and arrays) |

Its methods that derive a new object (`merge`, `pick`, `omit`, `transform`, `filter`, `setNested`, `clone`) keep
the options and validate again, so they can throw. Equality compares the JSON string, so key order matters.

## Open questions

None beyond those in the [overview](README.md).
