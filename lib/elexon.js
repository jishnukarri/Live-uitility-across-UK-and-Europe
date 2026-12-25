// Great Britain, from Elexon BMRS. FUELINST covers transmission-connected generation only.
const FUEL = { CCGT: 'Gas', OCGT: 'Gas', WIND: 'Wind', NUCLEAR: 'Nuclear', NPSHYD: 'Hydro', PS: 'Pumped storage', BIOMASS: 'Biomass', COAL: 'Coal' };
const BASE = 'https://data.elexon.co.uk/bmrs/api/v1';

export function parseElexon(fuelRows, demandRows) {
  const demand = new Map(demandRows.map((r) => [Date.parse(r.startTime), r.initialDemandOutturn]));
  const byTime = new Map();
  for (const { startTime, fuelType, generation } of fuelRows) {
    let p = byTime.get(startTime);
    if (!p) byTime.set(startTime, (p = { t: startTime, generation: 0, demand: demand.get(Date.parse(startTime)) ?? null, netImport: 0, mix: {} }));
    if (fuelType.startsWith('INT')) p.netImport += generation;
    else {
      const fuel = FUEL[fuelType] ?? 'Other';
      p.mix[fuel] = (p.mix[fuel] ?? 0) + generation;
      p.generation += generation;
    }
  }
  const series = [...byTime.values()].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const latest = series.at(-1)?.t;
  const links = Object.fromEntries(fuelRows.filter((r) => r.startTime === latest && r.fuelType.startsWith('INT')).map((r) => [r.fuelType, r.generation]));
  return { code: 'GB', name: 'Great Britain', source: 'Elexon BMRS', asOf: latest ?? null, series, links };
}

export async function fetchElexon(getJson, now = new Date()) {
  const from = new Date(now - 24 * 3600e3).toISOString();
  const fuel = await getJson(`${BASE}/datasets/FUELINST?publishDateTimeFrom=${from}&publishDateTimeTo=${now.toISOString()}&format=json`);
  const demand = await getJson(`${BASE}/demand/outturn?settlementDateFrom=${from.slice(0, 10)}&settlementDateTo=${now.toISOString().slice(0, 10)}&format=json`);
  return parseElexon(fuel.data, demand.data);
}
