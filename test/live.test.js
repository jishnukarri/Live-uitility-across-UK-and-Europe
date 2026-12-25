import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUkpn, parseNpg, parseSsen, parseNged, parsePrice } from '../lib/live.js';
import { parseElexon } from '../lib/elexon.js';

test('UKPN: restored and zero-customer incidents are dropped', () => {
  const row = { incidentreference: 'A', powercuttype: 'Unplanned', nocustomeraffected: 2, geopoint: { lat: 51, lon: 0 }, postcodesaffected: 'E8 3', receiveddate: '2026-12-25T07:00:00', estimatedrestorationdate: null };
  const out = parseUkpn([row, { ...row, powercuttype: 'Restored' }, { ...row, nocustomeraffected: 0 }]);
  assert.deepEqual(out, [{ operator: 'UK Power Networks', ref: 'A', lat: 51, lon: 0, customers: 2, planned: false, area: 'E8 3', started: '2026-12-25T07:00:00Z', eta: null }]);
});

test('Northern Powergrid: adds confirmed and predicted', () => {
  const [c] = parseNpg([{ reference: 'B', lat: 53, lng: -1, totalconfirmedpowercut: 2, totalpredictedpowercut: 3, natureofoutage: 'Localised Fault', postcode: ['DN35 7XA'] }]);
  assert.equal(c.customers, 5);
  assert.equal(c.area, 'DN35 7XA');
});

test('SSEN: incidents without a location or customers are dropped', () => {
  const f = { reference: 'C', type: 'LV', customerCount: 32, location: { latitude: 51, longitude: -1 }, title: 'GU11 Area' };
  assert.equal(parseSsen([f, { ...f, customerCount: 0 }, { ...f, location: null }]).length, 1);
});

test('National Grid: reads quoted CSV with commas inside a field', () => {
  const csv = '"Incident ID","Confirmed Off","Predicted Off","Planned","Start Time","ETR","Location Latitude","Location Longitude","Postcodes"\n"D","0","65","true","2026-12-25T08:36:00","","51.1","-2.9","TA6 4ER, TA6 4UT"\n';
  const [c] = parseNged(csv);
  assert.deepEqual([c.customers, c.planned, c.area, c.eta], [65, true, 'TA6 4ER', null]);
});

test('price: ignores the provider that reports no volume, oldest first', () => {
  const r = (startTime, price, volume) => ({ startTime, price, volume });
  assert.deepEqual(parsePrice([r('2026-12-25T10:00:00Z', 111, 2400), r('2026-12-25T10:00:00Z', 0, 0), r('2026-12-25T09:30:00Z', 108, 10)]),
    [{ t: '2026-12-25T09:30:00Z', v: 108 }, { t: '2026-12-25T10:00:00Z', v: 111 }]);
});

test('GB: latest interconnector flows are kept by link', () => {
  const f = (startTime, fuelType, generation) => ({ startTime, fuelType, generation });
  const c = parseElexon([f('2026-12-25T09:00:00Z', 'INTFR', 1), f('2026-12-25T09:05:00Z', 'INTFR', 30), f('2026-12-25T09:05:00Z', 'INTIRL', -10)], []);
  assert.deepEqual(c.links, { INTFR: 30, INTIRL: -10 });
});

test('Northern Powergrid: one incident listed per postcode is counted once', () => {
  const row = { reference: 'E', lat: 54, lng: -1, totalconfirmedpowercut: 100, natureofoutage: 'Localised Fault', postcode: ['NE34 9SS'] };
  assert.equal(parseNpg([row, { ...row, postcode: ['NE34 9TA'] }]).length, 1);
});
