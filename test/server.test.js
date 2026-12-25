import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, createQueue } from '../lib/store.js';
import { parseAgsi } from '../lib/agsi.js';
import { createServer } from '../server.js';

const now = () => Date.parse('2026-12-25T12:00:00Z');
const country = (asOf) => ({ code: 'DE', name: 'Germany', source: 'x', asOf, series: [{ t: asOf, generation: 5, demand: 4, netImport: -1, mix: {} }] });

test('status: waiting, then live, then stale by age', () => {
  const s = createStore(now);
  assert.equal(s.status('DE'), 'waiting');
  s.set('DE', country('2026-12-25T11:00:00Z'));
  assert.equal(s.status('DE'), 'live');
  s.set('DE', country('2026-12-25T06:00:00Z'));
  assert.equal(s.status('DE'), 'stale');
});

test('source down: keeps last good data and records the error; never fetched is unavailable', () => {
  const s = createStore(now);
  s.set('DE', country('2026-12-25T11:00:00Z'));
  s.fail('DE', 'HTTP 503');
  assert.equal(s.get('DE').data.series[0].generation, 5);
  assert.equal(s.get('DE').error, 'HTTP 503');
  s.fail('FR', 'HTTP 503');
  assert.equal(s.status('FR'), 'unavailable');
});

test('an answer with no intervals counts as unavailable', () => {
  const s = createStore(now);
  s.set('LU', { code: 'LU', asOf: null, series: [] });
  assert.equal(s.status('LU'), 'unavailable');
});

test('queue rotates and can bring one country to the front', () => {
  const q = createQueue(['A', 'B', 'C']);
  q.bump('C');
  assert.deepEqual([q.next(), q.next(), q.next(), q.next()], ['C', 'A', 'B', 'C']);
});

test('gas storage rows are numbers', () => {
  assert.deepEqual(parseAgsi({ data: [{ gasDayStart: '2026-12-23', full: '61.5', gasInStorage: '700.1' }] }),
    { day: '2026-12-23', fullPct: 61.5, storedTWh: 700.1 });
  assert.equal(parseAgsi({ data: [], error: 'access denied' }), null);
});

test('API serves data, 404s unknown paths, blocks traversal, never leaks keys', async (t) => {
  const s = createStore(now);
  s.set('DE', country('2026-12-25T11:00:00Z'));
  const server = createServer({ store: s, queue: createQueue(['FR']), hasGasKey: false });
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const get = (p) => fetch(`http://localhost:${server.address().port}${p}`);
  const overview = await (await get('/api/overview')).json();
  assert.equal(overview.countries.find((c) => c.code === 'DE').netImport, -1);
  assert.equal(overview.countries.find((c) => c.code === 'FR').status, 'waiting');
  assert.equal((await (await get('/api/gas')).json()).storageKeyMissing, true);
  assert.equal((await get('/api/country/ZZ')).status, 404);
  assert.equal((await get('/..%2Fpackage.json')).status, 404);
});
