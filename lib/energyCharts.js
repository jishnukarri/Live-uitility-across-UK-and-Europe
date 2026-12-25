// Europe, from Energy-Charts (Fraunhofer ISE). Values are MW; positive trade means import.
export const COUNTRIES = {
  AT: 'Austria', BE: 'Belgium', BG: 'Bulgaria', CH: 'Switzerland', CZ: 'Czechia', DE: 'Germany', DK: 'Denmark',
  EE: 'Estonia', ES: 'Spain', FI: 'Finland', FR: 'France', GR: 'Greece', HR: 'Croatia', HU: 'Hungary',
  IE: 'Ireland', IT: 'Italy', LT: 'Lithuania', LU: 'Luxembourg', LV: 'Latvia', NL: 'Netherlands', NO: 'Norway',
  PL: 'Poland', PT: 'Portugal', RO: 'Romania', RS: 'Serbia', SE: 'Sweden', SI: 'Slovenia', SK: 'Slovakia',
};
const FUEL = {
  'Wind onshore': 'Wind', 'Wind offshore': 'Wind', Solar: 'Solar', Nuclear: 'Nuclear', Biomass: 'Biomass',
  'Fossil gas': 'Gas', 'Fossil coal-derived gas': 'Gas', 'Fossil hard coal': 'Coal', 'Fossil brown coal / lignite': 'Coal',
  'Hydro Run-of-River': 'Hydro', 'Hydro water reservoir': 'Hydro',
  'Hydro pumped storage': 'Pumped storage', 'Hydro pumped storage consumption': 'Pumped storage',
};
const TRADE = 'Cross border electricity trading';

export function parsePublicPower(code, json) {
  const series = [];
  json.unix_seconds.forEach((s, i) => {
    const p = { t: new Date(s * 1000).toISOString(), generation: null, demand: null, netImport: null, mix: {} };
    for (const { name, data } of json.production_types) {
      const v = data[i];
      if (v == null || /share|residual/i.test(name)) continue;
      if (name === 'Load') p.demand = v;
      else if (name === TRADE) p.netImport = v;
      else {
        const fuel = FUEL[name] ?? 'Other';
        p.mix[fuel] = (p.mix[fuel] ?? 0) + v;
        p.generation = (p.generation ?? 0) + v;
      }
    }
    // Trade figures alone can run ahead of generation; an interval needs generation to count.
    if (p.generation != null) series.push(p);
  });
  const code2 = code.toUpperCase();
  return { code: code2, name: COUNTRIES[code2], source: 'Energy-Charts', asOf: series.at(-1)?.t ?? null, series };
}

export async function fetchCountry(getJson, code, now = new Date()) {
  const start = new Date(now - 24 * 3600e3).toISOString().slice(0, 16) + 'Z';
  const end = now.toISOString().slice(0, 16) + 'Z';
  return parsePublicPower(code, await getJson(`https://api.energy-charts.info/public_power?country=${code.toLowerCase()}&start=${start}&end=${end}`));
}
