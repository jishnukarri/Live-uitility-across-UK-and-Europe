# Energy Dashboard Implementation Plan

> **For agentic workers:** execute task by task (superpowers:executing-plans).

**Goal:** Live UK and Europe energy dashboard. **Spec:** ../specs/2026-12-25-energy-dashboard-design.md
**Architecture:** Zero-dependency Node server polls sources into a memory cache; static page reads `/api/*`.
**Tech:** Node 22, node:test, plain HTML/CSS/SVG.

## Global constraints
- Every figure shows its data time; stale or missing is labelled, never faked.
- Keys only from env (`AGSI_API_KEY`), never sent to the browser.

## Review focus
Source down (keep last good, show error); trailing nulls; negative interconnector flow (export); missing gas key; country with no trade series.

## Shapes
`Country = {code, name, source, asOf, series: [{t, generation, demand, netImport, mix:{fuel:MW}}]}` (netImport and demand may be null)
`Gas = {day, countries: {CC: {production, lng, pipelineIn, pipelineOut, consumption}}}` (GWh/day)

## Tasks (each: failing test, implement, pass, commit)
1. Parsers: `parseElexon(fuelRows, demandRows)`, `parsePublicPower(code, json)`, `parseEntsog(rows)` in `lib/`.
2. Store and server: `createStore()`, `/api/overview`, `/api/country/:code`, `/api/gas`; rate-limited polling.
3. Page: map, country view, gas view; `scripts/build-map.mjs` writes `public/map.json`.
4. Run against live sources, screenshot, README.
