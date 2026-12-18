# Release 0.2.0 definition

Objective: record the decisions of release 0.2.0 (every layer: application, infrastructure, transport, presentation) as ADRs, add `ROADMAP.md`, then open one issue per piece after the owner confirms a summary. Branch `docs/release-0.2.0-definition` (base `87c36d1`). Delivery: one pull request, documentation only. Runner: none (passive documentation; structural readback).

## Specs

- S1: "vamos a definir lo que tenemos que hacer antes de continuar con las siguientes funcionalidades, igual que hacemos con homelab" (as in homelab: decisions with the owner, ADRs, `ROADMAP.md`, then issues after the owner confirms a summary)
- S2: "Todos estos adrs tienen que estar por escrito"
- S3: The ADRs record the decisions the owner took on 2026-12-14, one by one, without adding requirements the owner did not take. Names of new types (`ApplicationException`, `ErrorStatusRegistry`) and the `pageSize` query parameter are assumptions, marked as such.

## Tasks

| ID | S# | Files | Route | Status | Commit |
|----|----|-------|-------|--------|--------|
| T1 | S2, S3 | `docs/decisions/0001`-`0009`, `docs/decisions/README.md` | inline (no writer trigger: one unit of documentation) | done | `c9eada2` |
| T2 | S1 | `ROADMAP.md`, `README.md` | inline | done | `a04446a` |
| T3 | S1 | GitHub issues, label and milestone | inline, only after the owner confirms the summary | pending | |

## Log

- L1 (2026-12-14, owner, verbatim): "Mergeado, vamos a definir lo que tenemos que hacer antes de continuar con las siguientes funcionalidades, igual que hacemos con homelab"
- L2 (2026-12-14, owner answers): scope "Todas las capas"; buses "Ports + bus en memoria"; results "Excepciones tipadas"; infrastructure "Repositorios en memoria", "Evaluador de Criteria en memoria" (outbox: "Fuera, a Later"); error format "RFC 9457 Problem Details"; status "Registro por contexto"; input "Standard Schema"; presentation "Cliente de Problem Details", "Tipos de PaginatedResult en cliente", "Estado de petición"; Criteria in URL "Corchetes".
- L3 (2026-12-14, owner, verbatim): "Todos estos adrs tienen que estar por escrito"
- L4: v0.1.0 published by `publish.yml` through trusted publishing with provenance (run 49307325738); the registry still answered 404 right after.
- L5: Standard Schema spec checked at standardschema.dev: libraries may copy the types, so no runtime dependency.
