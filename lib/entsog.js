// Gas physical flows from ENTSOG, summed per country (the operator's) for one gas day, in GWh.
export function parseEntsog(rows) {
  const out = {};
  for (const { operatorKey, pointType = '', directionKey, value } of rows) {
    if (value === '' || value == null) continue;
    let key;
    if (pointType.startsWith('Aggregated production point') && directionKey === 'entry') key = 'production';
    else if (pointType.startsWith('LNG Entry point') && directionKey === 'entry') key = 'lng';
    else if (pointType.startsWith('Cross-Border Transmission IP')) key = directionKey === 'entry' ? 'pipelineIn' : 'pipelineOut';
    else if (/^(Aggregated Point - Final Consumers|Distribution Point)/.test(pointType) && directionKey === 'exit') key = 'consumption';
    else continue;
    const c = (out[operatorKey.slice(0, 2)] ??= { production: 0, lng: 0, pipelineIn: 0, pipelineOut: 0, consumption: 0 });
    c[key] += Number(value) / 1e6;
  }
  return out;
}

// Operators publish late, so walk back until a day has real values.
export async function fetchEntsog(getJson, now = new Date()) {
  for (let back = 2; back <= 7; back++) {
    const day = new Date(now - back * 864e5).toISOString().slice(0, 10);
    const json = await getJson(`https://transparency.entsog.eu/api/v1/operationaldatas?indicator=Physical%20Flow&periodType=day&from=${day}&to=${day}&limit=-1&timeZone=UCT`);
    const countries = parseEntsog(json.operationaldatas ?? []);
    if (Object.keys(countries).length) return { day, countries };
  }
  throw new Error('No ENTSOG flows in the last 7 days');
}
