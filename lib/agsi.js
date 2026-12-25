// Gas storage from GIE AGSI+. Needs a free API key.
export function parseAgsi(json) {
  const r = json.data?.[0];
  return r ? { day: r.gasDayStart, fullPct: Number(r.full), storedTWh: Number(r.gasInStorage) } : null;
}

const CODES = ['AT', 'BE', 'BG', 'CZ', 'DE', 'DK', 'ES', 'FR', 'HR', 'HU', 'IT', 'LV', 'NL', 'PL', 'PT', 'RO', 'SE', 'SK'];

export async function fetchAgsi(getJson, key) {
  const headers = { 'x-key': key };
  const eu = parseAgsi(await getJson('https://agsi.gie.eu/api?type=eu', headers));
  if (!eu) throw new Error('AGSI returned no data (check AGSI_API_KEY)');
  const countries = {};
  for (const code of CODES) {
    const row = parseAgsi(await getJson(`https://agsi.gie.eu/api?country=${code}`, headers));
    if (row) countries[code] = row;
  }
  return { eu, countries };
}
