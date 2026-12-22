---
title: Value objects — data model
owner: Javier Plaza Sisqués
sources:
  - src/domain/value-objects/**
verified: 4794b3d
status: current
---

# Data model

A library feature: no database. The data model is the options each value object accepts, the
normalization its constructor applies, and what `toPrimitives()` returns; the class diagram is in
the [README](README.md).

## Options dictionary

Every option is validated inside `validate()` on construction; a bad option throws the same
`Invalid*Exception` as a bad value.

| Value object | Option | Type | Meaning | Valid values |
|---|---|---|---|---|
| `StringValueObject` | `minLength` | `number?` | Minimum `.length` | Non-negative integer |
| `StringValueObject` | `maxLength` | `number?` | Maximum `.length` | Non-negative integer, >= `minLength` |
| `StringValueObject` | `pattern` | `RegExp?` | The value must match it (`lastIndex` reset before testing) | Any regex |
| `NumberValueObject` | `min` | `number?` | Lower bound (inclusive) | Finite number, <= `max` |
| `NumberValueObject` | `max` | `number?` | Upper bound (inclusive) | Finite number, >= `min` |
| `NumberValueObject` | `integer` | `boolean?` | When `true`, the value must be an integer | — |
| `DateValueObject` | `min` | `Date?` | Lower bound (inclusive) | Valid Date, <= `max` |
| `DateValueObject` | `max` | `Date?` | Upper bound (inclusive) | Valid Date, >= `min` |
| `EnumValueObject` | `values` | `readonly T[]` (required) | Allowed values | Non-empty, unique array |
| `UuidValueObject` | `version` | `number?` | Required RFC 9562 version | Integer 1-8 |
| `BooleanValueObject` | — | — | Takes no options | — |
| The ten nestjs-kit ports | — | — | Take no options: the constructor receives a single `string` (see the normalization dictionary below) | — |

## Normalization dictionary

Each port normalizes its input in the constructor, before `validate()` runs, so the stored value
(and the primitive) can differ from the argument (`src/domain/value-objects/<name>/*.value-object.ts`):

| Value object | Normalization (in constructor order) |
|---|---|
| `EmailValueObject` | nullish -> `''`; `toLowerCase()`; `trim()` |
| `UrlValueObject` | none (the value is stored as given) |
| `SlugValueObject` | nullish -> `''`; `trim()` |
| `LocaleValueObject` | nullish -> `''`; `trim()`; language to lowercase and region to uppercase (`en-us` -> `en-US`) |
| `TimezoneValueObject` | nullish -> `''`; `trim()` (case is kept, and aliases such as `Etc/UTC` are not resolved) |
| `IpValueObject` | nullish -> `''`; `trim()` |
| `PhoneValueObject` | nullish -> `''`; keeps only digits and `+`; prepends `+` when missing (E.164-style storage) |
| `PhoneCodeValueObject` | nullish or non-string -> `''`; `trim()`; prepends `+` when missing; keeps only digits and `+` |
| `FilenameValueObject` | nullish -> `''`; `trim()` |
| `MimeTypeValueObject` | nullish -> `''`; `trim()`; `toLowerCase()` |

## Primitives dictionary

`toPrimitives()` is what equality and `storageKey` (in the in-memory repositories) use.

| Value object | Primitive type | Notes |
|---|---|---|
| `StringValueObject` | `string` | The raw value |
| `NumberValueObject` | `number` | The raw value |
| `BooleanValueObject` | `boolean` | The raw value |
| `DateValueObject` | `string` | ISO 8601 via `toISOString()`; the stored `Date` is a copy, so external mutation cannot change it |
| `EnumValueObject<T>` | `T` (`string \| number`) | The raw value |
| `UuidValueObject` | `string` | The raw, lower/upper-case-as-given value (the pattern is case-insensitive) |
| The ten nestjs-kit ports | `string` | The normalized value (see the normalization dictionary). `FilenameValueObject.getExtension()` returns the lowercased extension without the dot (`''` when the name has none, starts with a dot, or ends with a dot); `MimeTypeValueObject.getType()`/`getSubtype()` split the value around the `/`. Neither affects the primitive |

Composite primitives: a value object may return a flat record of scalars
(`ValueObjectPrimitives = Scalar | { readonly [key: string]: Scalar }`); declare it with a `type`
alias, because an `interface` has no index signature and is rejected
(`src/domain/value-objects/value-object.ts`, root `README.md`).

## Open questions

- None for this document.