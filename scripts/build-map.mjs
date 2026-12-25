// Rebuilds public/map.json from Natural Earth (public domain) via the world-atlas package.
// Run: npm i --no-save world-atlas topojson-client && node scripts/build-map.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(process.env.MODULES ?? import.meta.url);
const { feature } = require('topojson-client');
const topo = JSON.parse(await readFile(require.resolve('world-atlas/countries-50m.json')));
const ISO = { 'United Kingdom': 'GB', Austria: 'AT', Belgium: 'BE', Bulgaria: 'BG', Switzerland: 'CH', Czechia: 'CZ', Germany: 'DE', Denmark: 'DK',
  Estonia: 'EE', Spain: 'ES', Finland: 'FI', France: 'FR', Greece: 'GR', Croatia: 'HR', Hungary: 'HU', Ireland: 'IE', Italy: 'IT', Lithuania: 'LT',
  Luxembourg: 'LU', Latvia: 'LV', Netherlands: 'NL', Norway: 'NO', Poland: 'PL', Portugal: 'PT', Romania: 'RO', Serbia: 'RS', Sweden: 'SE',
  Slovenia: 'SI', Slovakia: 'SK' };

const [W, E, S, N] = [-11, 35, 34.5, 71.5];
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
const scale = 14;
const xy = ([lon, lat]) => `${((lon - W) * scale).toFixed(1)},${((merc(N) - merc(Math.max(-80, Math.min(84, lat)))) * scale).toFixed(1)}`;
const visible = (ring) => {
  const lon = ring.reduce((a, p) => a + p[0], 0) / ring.length, lat = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  return lon > W - 8 && lon < E + 12 && lat > S - 6 && lat < N + 2;
};

const shapes = [];
for (const f of feature(topo, topo.objects.countries).features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const d = polys.filter((p) => visible(p[0])).flatMap((p) => p.map((ring) => `M${ring.map(xy).join('L')}Z`)).join('');
  if (d) shapes.push({ code: ISO[f.properties.name] ?? null, name: f.properties.name, d });
}
await writeFile(new URL('../public/map.json', import.meta.url), JSON.stringify({ viewBox: `0 0 ${(E - W) * scale} ${((merc(N) - merc(S)) * scale).toFixed(0)}`, shapes }));
console.log(shapes.length, 'shapes', new Set(shapes.map((s) => s.code).filter(Boolean)).size, 'with codes');
