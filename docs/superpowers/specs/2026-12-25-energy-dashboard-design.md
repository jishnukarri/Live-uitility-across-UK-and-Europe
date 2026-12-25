# UK and Europe live energy dashboard: design

Approved by the user on 2026-12-25.

## Intent
One site for curious members of the public to see what the UK and Europe are producing and using, without checking several official sites.

## Scope
- Overview: map of UK and European countries coloured by surplus or shortfall (generation minus demand), with headline totals.
- Country page: demand, generation by source, imports and exports, last 24 hours as charts.
- Gas: supply flows and storage fill level.
- Every figure shows when its data is from. Stale or missing data is labelled, never faked.

Non-goals: water and broadband; accounts; forecasting; long-term history.
Anti-goal: presenting delayed or sample data as live.

## Approaches
1. Static page, browser calls the sources. No server, but keys are exposed and each visitor hits rate limits.
2. Small Node server that fetches, caches and serves the page. Keys stay private and sources are called at a steady rate. Needs a Node host.
3. Database plus scheduled jobs. Keeps history, but much more to run.

Chosen: 2 (builder's call; the user approved the product design and left the how open).

## Data sources
| Data | Source | Key | Checked 2026-12-25 |
|---|---|---|---|
| GB generation, demand, interconnectors | Elexon BMRS | none | responds |
| Europe generation, load, cross-border flows | Energy-Charts | none | returns 503 (outage) |
| Gas flows | ENTSOG Transparency | none | responds |
| Gas storage | GIE AGSI+ | free, user signs up | responds, needs key |

Energy-Charts allows about 2 requests a minute per endpoint (third-party listing), so the server rotates through countries in the background.

## Left to the builder
Layout, styling, chart drawing, map rendering, cache timings.
