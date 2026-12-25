// Great Britain "live grid" extras: power cuts from four distribution networks, frequency, price, carbon.
const utc = (t) => (!t ? null : /Z|[+-]\d\d:\d\d$/.test(t) ? t : `${t}Z`); // feeds omit the zone; they are UTC in winter
const local = (t) => {
  if (!t || /Z|[+-]\d\d:\d\d$/.test(t)) return t || null;
  // UK local time: take off the summer-time hour when it applies.
  const guess = new Date(`${t}Z`);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(guess));
  const offset = (hour - guess.getUTCHours() + 24) % 24;
  return offset ? new Date(guess - offset * 3600e3).toISOString().replace('.000', '') : utc(t);
};
const cut = (operator, ref, lat, lon, customers, planned, area, started, eta) =>
  ({ operator, ref, lat: lat == null || lat === '' ? NaN : Number(lat), lon: lon == null || lon === '' ? NaN : Number(lon), customers: Number(customers) || 0, planned, area: area ?? '', started: local(started), eta: local(eta) });
const usable = (c) => c.customers > 0 && Number.isFinite(c.lat) && Number.isFinite(c.lon) && c.lat !== 0;

export const parseUkpn = (rows) => rows.filter((r) => r.powercuttype !== 'Restored').map((r) =>
  cut('UK Power Networks', r.incidentreference, r.geopoint?.lat, r.geopoint?.lon, r.nocustomeraffected, r.powercuttype === 'Planned',
    r.postcodesaffected, r.receiveddate ?? r.creationdatetime, r.estimatedrestorationdate)).filter(usable);

// The feed repeats an incident (with its full customer total) for every postcode in it.
export const parseNpg = (rows) => [...new Map(rows.map((r) => [r.reference, r])).values()].map((r) =>
  cut('Northern Powergrid', r.reference, r.lat, r.lng, (r.totalconfirmedpowercut ?? 0) + (r.totalpredictedpowercut ?? 0),
    /planned/i.test(r.natureofoutage ?? ''), r.postcode?.[0], r.loggedtime, r.estimatedtimetillresolution)).filter(usable);

export const parseSsen = (faults) => faults.map((f) =>
  cut('SSEN', f.reference, f.location?.latitude, f.location?.longitude, f.customerCount, f.type === 'PSI',
    f.title, f.loggedAtUtc, f.estimatedRestorationTimeUtc)).filter(usable);

function parseCsv(text) {
  const rows = [[]];
  for (const [, quoted, bare, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1).push(quoted?.replaceAll('""', '"') ?? bare);
    if (end !== ',') rows.push([]);
  }
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

export const parseNged = (csv) => parseCsv(csv).filter((r) => r.Status !== 'Restored').map((r) =>
  cut('National Grid', r['Incident ID'], r['Location Latitude'], r['Location Longitude'],
    Number(r['Confirmed Off']) + Number(r['Predicted Off']), r.Planned === 'true', r.Postcodes?.split(',')[0], r['Start Time'], r.ETR)).filter(usable);

export const parsePrice = (rows) => rows.filter((r) => r.volume > 0).map((r) => ({ t: r.startTime, v: r.price }))
  .sort((a, b) => Date.parse(a.t) - Date.parse(b.t));

async function opendatasoft(getJson, base) {
  const rows = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await getJson(`${base}/records?limit=100&offset=${offset}`);
    rows.push(...page.results);
    if (rows.length >= page.total_count || !page.results.length) break;
  }
  return rows;
}

export const CUT_FEEDS = {
  'UK Power Networks': async ({ getJson }) => parseUkpn(await opendatasoft(getJson, 'https://ukpowernetworks.opendatasoft.com/api/explore/v2.1/catalog/datasets/ukpn-live-faults')),
  'Northern Powergrid': async ({ getJson }) => parseNpg(await opendatasoft(getJson, 'https://northernpowergrid.opendatasoft.com/api/explore/v2.1/catalog/datasets/live-power-cuts-data')),
  SSEN: async ({ getJson }) => parseSsen((await getJson('https://external.distribution.prd.ssen.co.uk/opendataportal-prd/v4/api/getallfaults')).faults),
  'National Grid': async ({ getText }) => parseNged(await getText('https://connecteddata.nationalgrid.co.uk/dataset/d6672e1e-c684-4cea-bb78-c7e5248b62a2/resource/292f788f-4339-455b-8cc0-153e14509d4d/download/power_outage_ext.csv')),
};

const ELEXON = 'https://data.elexon.co.uk/bmrs/api/v1';
export const PULSE_FEEDS = {
  frequency: async ({ getJson }, now = new Date()) => {
    const json = await getJson(`${ELEXON}/system/frequency?from=${new Date(now - 3600e3).toISOString()}&to=${now.toISOString()}&format=json`);
    return json.data.map((r) => ({ t: r.measurementTime, v: r.frequency })).sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  },
  price: async ({ getJson }, now = new Date()) =>
    parsePrice((await getJson(`${ELEXON}/datasets/MID?from=${new Date(now - 24 * 3600e3).toISOString()}&to=${now.toISOString()}&format=json`)).data),
  carbon: async ({ getJson }) => {
    const [r] = (await getJson('https://api.carbonintensity.org.uk/intensity')).data;
    return { t: r.from, v: r.intensity.actual ?? r.intensity.forecast, index: r.intensity.index };
  },
};
