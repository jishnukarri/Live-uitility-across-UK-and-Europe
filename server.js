import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createStore, createQueue } from './lib/store.js';
import { fetchElexon } from './lib/elexon.js';
import { COUNTRIES, fetchCountry } from './lib/energyCharts.js';
import { fetchEntsog } from './lib/entsog.js';
import { fetchAgsi } from './lib/agsi.js';

const NAMES = { GB: 'Great Britain', ...COUNTRIES };
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/map.json': ['map.json', 'application/json'] };

export function createServer({ store, queue, hasGasKey }) {
  const overview = () => Object.entries(NAMES).map(([code, name]) => {
    const { data, error } = store.get(code);
    const last = data?.series.at(-1);
    return { code, name, status: store.status(code), asOf: data?.asOf ?? null, error,
      generation: last?.generation ?? null, demand: last?.demand ?? null, netImport: last?.netImport ?? null };
  });
  const api = (path) => {
    if (path === '/api/overview') return { countries: overview() };
    if (path === '/api/gas') {
      const flows = store.get('gasFlows'), storage = store.get('gasStorage');
      return { flows: flows.data, flowsError: flows.error, storage: storage.data, storageError: storage.error, storageKeyMissing: !hasGasKey };
    }
    const code = path.match(/^\/api\/country\/([A-Z]{2})$/)?.[1];
    if (!code || !NAMES[code]) return null;
    const { data, error } = store.get(code);
    if (!data && code !== 'GB') queue.bump(code);
    return { code, name: NAMES[code], status: store.status(code), error, data };
  };
  return http.createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    const send = (status, type, body) => res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' }).end(body);
    try {
      if (path.startsWith('/api/')) {
        const body = api(path);
        return body ? send(200, 'application/json', JSON.stringify(body)) : send(404, 'application/json', '{"error":"not found"}');
      }
      const file = Object.hasOwn(FILES, path) && FILES[path];
      if (!file) return send(404, 'text/plain', 'Not found');
      send(200, file[1], await readFile(new URL(`./public/${file[0]}`, import.meta.url)));
    } catch (err) {
      console.error(err);
      send(500, 'text/plain', 'Server error');
    }
  });
}

async function getJson(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

function poll(store, key, everyMs, load) {
  const run = async () => {
    try { store.set(key, await load()); }
    catch (err) { store.fail(key, err.message); console.warn(`${key}: ${err.message}`); }
    setTimeout(run, everyMs);
  };
  run();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = createStore();
  const queue = createQueue(Object.keys(COUNTRIES));
  const key = process.env.AGSI_API_KEY;
  poll(store, 'GB', 5 * 60e3, () => fetchElexon(getJson));
  poll(store, 'gasFlows', 3600e3, () => fetchEntsog(getJson));
  if (key) poll(store, 'gasStorage', 3600e3, () => fetchAgsi(getJson, key));
  // Energy-Charts is rate limited: one country every 35 s.
  const europe = async () => {
    const code = queue.next();
    try { store.set(code, await fetchCountry(getJson, code)); }
    catch (err) { store.fail(code, err.message); console.warn(`${code}: ${err.message}`); }
    setTimeout(europe, 35e3);
  };
  europe();
  const port = process.env.PORT ?? 3000;
  createServer({ store, queue, hasGasKey: Boolean(key) }).listen(port, () => console.log(`http://localhost:${port}`));
}
