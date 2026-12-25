import test from 'node:test';
import assert from 'node:assert/strict';
import { parseElexon } from '../lib/elexon.js';
import { parsePublicPower } from '../lib/energyCharts.js';
import { parseEntsog } from '../lib/entsog.js';

const f = (startTime, fuelType, generation) => ({ startTime, fuelType, generation });

test('GB: interconnectors become net imports, exports negative, pumping reduces generation', () => {
  const t = '2026-12-25T09:00:00Z';
  const c = parseElexon(
    [f(t, 'WIND', 100), f(t, 'PS', -20), f(t, 'INTFR', 30), f(t, 'INTIRL', -10)],
    [{ startTime: t, initialDemandOutturn: 90 }]);
  assert.deepEqual(c.series[0], { t, generation: 80, demand: 90, netImport: 20, mix: { Wind: 100, 'Pumped storage': -20 } });
  assert.equal(c.asOf, t);
});

test('GB: demand not yet published is null, not zero', () => {
  const c = parseElexon([f('2026-12-25T09:05:00Z', 'WIND', 1)], []);
  assert.equal(c.series[0].demand, null);
});

test('Europe: splits load, trade and fuels; drops trailing empty intervals', () => {
  const c = parsePublicPower('de', { unix_seconds: [1000, 1900], production_types: [
    { name: 'Solar', data: [5, null] }, { name: 'Wind onshore', data: [10, null] },
    { name: 'Wind offshore', data: [2, null] }, { name: 'Load', data: [20, null] },
    { name: 'Residual load', data: [3, null] }, { name: 'Renewable share of load', data: [85, null] },
    { name: 'Cross border electricity trading', data: [-4, null] }] });
  assert.equal(c.series.length, 1);
  assert.deepEqual(c.series[0], { t: '1970-01-01T00:16:40.000Z', generation: 17, demand: 20, netImport: -4, mix: { Solar: 5, Wind: 12 } });
});

test('Europe: country with no trade or load series reports null', () => {
  const c = parsePublicPower('ro', { unix_seconds: [1000], production_types: [{ name: 'Nuclear', data: [7] }] });
  assert.equal(c.series[0].netImport, null);
  assert.equal(c.series[0].demand, null);
});

test('Gas: sums GWh per country by point type, skips blanks', () => {
  const r = (operatorKey, pointType, directionKey, value) => ({ operatorKey, pointType, directionKey, value, unit: 'kWh/d' });
  const g = parseEntsog([
    r('FI-TSO-0003', 'LNG Entry point', 'entry', 10e6),
    r('AT-TSO-0003', 'Cross-Border Transmission IP within EU', 'entry', 5e6),
    r('AT-TSO-0003', 'Cross-Border Transmission IP within EU', 'exit', 2e6),
    r('AT-TSO-0003', 'Aggregated Point - Final Consumers', 'exit', 3e6),
    r('AT-TSO-0003', 'Aggregated production point - TP', 'entry', 1e6),
    r('AT-TSO-0003', 'Distribution Point', 'exit', ''),
  ]);
  assert.deepEqual(g.FI, { production: 0, lng: 10, pipelineIn: 0, pipelineOut: 0, consumption: 0 });
  assert.deepEqual(g.AT, { production: 1, lng: 0, pipelineIn: 5, pipelineOut: 2, consumption: 3 });
});

test('Gas: a shared pipeline reported by several operators is counted once', () => {
  const r = (operatorKey, value) => ({ operatorKey, pointType: 'Cross-Border Transmission IP between EU and Non-EU (import)', directionKey: 'entry', value });
  const g = parseEntsog([r('DE-TSO-0009', 752e6), r('DE-TSO-0005', 751.93e6), r('DE-TSO-0009', 369e6), r('NL-TSO-0001', 752e6)]);
  assert.equal(g.DE.pipelineIn, 1121);
  assert.equal(g.NL.pipelineIn, 752);
});
