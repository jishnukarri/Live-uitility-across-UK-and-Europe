// Fuel order matches the palette slot order, so neighbouring stack colours stay distinguishable.
const FUELS = ['Wind', 'Solar', 'Gas', 'Nuclear', 'Hydro', 'Biomass', 'Coal', 'Other'];
const main = document.getElementById('main');
const tip = document.getElementById('tip');
let map;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const gw = (mw) => (mw == null ? '–' : `${(mw / 1000).toFixed(1)} GW`);
const num = (v) => (v == null ? '–' : Math.round(v).toLocaleString('en-GB'));
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const LABEL = { live: 'Up to date', stale: 'Out of date', waiting: 'Waiting for first fetch', unavailable: 'Source unavailable' };
const trade = (netImport) => (netImport == null ? '–' : `${netImport > 0 ? 'Importing' : 'Exporting'} ${gw(Math.abs(netImport))}`);
// Positive = produces more than it uses.
const balance = (c) => (c.netImport != null ? -c.netImport : c.generation != null && c.demand != null ? c.generation - c.demand : null);
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const tile = (label, value, note = '') => `<div class="card">${label}<b>${value}</b><span class="note">${note}</span></div>`;

function fill(c) {
  const b = c && c.status === 'live' ? balance(c) : null;
  if (b == null) return 'var(--none)';
  const share = Math.min(1, Math.abs(b) / Math.max(c.demand ?? c.generation ?? 1, 1) / 0.4);
  return `color-mix(in oklab, var(${b >= 0 ? '--surplus' : '--shortfall'}) ${Math.round(15 + share * 85)}%, var(--mid))`;
}

async function overview() {
  const [{ countries }, geo] = await Promise.all([get('/api/overview'), map ?? get('/map.json')]);
  map = geo;
  const by = Object.fromEntries(countries.map((c) => [c.code, c]));
  const live = countries.filter((c) => c.status === 'live');
  const total = (key) => {
    const have = live.filter((c) => c[key] != null);
    return tile(key === 'generation' ? 'Generating now' : 'Using now', have.length ? gw(have.reduce((a, c) => a + c[key], 0)) : '–',
      `${have.length} of ${countries.length} areas reporting. Times differ by area.`);
  };
  const paths = geo.shapes.map((s) => {
    const c = by[s.code];
    const path = `<path d="${s.d}" style="fill:${fill(c)}" data-tip="${esc(c ? `${c.name}\n${c.status === 'live' ? `${trade(c.netImport)}\n${when(c.asOf)}` : LABEL[c.status]}` : `${s.name}\nNot covered`)}"/>`;
    return c ? `<a href="#/c/${c.code}" aria-label="${esc(c.name)}">${path}</a>` : path;
  }).join('');
  const rows = [...countries].sort((a, b) => a.name.localeCompare(b.name)).map((c) =>
    `<tr><td><a href="#/c/${c.code}">${esc(c.name)}</a>${c.status === 'live' ? '' : ` <span class="badge">${LABEL[c.status]}</span>`}</td>
     <td>${gw(c.generation)}</td><td>${gw(c.demand)}</td><td>${trade(c.netImport)}</td><td>${c.asOf ? when(c.asOf) : '–'}</td></tr>`).join('');
  return `<div class="tiles">${total('generation')}${total('demand')}</div>
    <div class="card"><h2>Who has power to spare?</h2>
      <div class="legend"><span><i style="background:var(--surplus)"></i>Producing more than it uses</span><span><i style="background:var(--shortfall)"></i>Using more than it produces</span><span><i style="background:var(--none)"></i>No current data</span></div>
      <svg class="map" viewBox="${geo.viewBox}" style="max-width:640px;margin:auto">${paths}</svg></div>
    <div class="card"><h2>All areas</h2><div class="scroll"><table><tr><th>Area</th><th>Generation</th><th>Demand</th><th>Trade</th><th>Data from</th></tr>${rows}</table></div></div>`;
}

function chart(series) {
  const W = 700, H = 300, L = 40, B = 22, T = 8;
  const times = series.map((p) => Date.parse(p.t));
  const t0 = times[0], span = times.at(-1) - t0 || 1;
  const stackTop = (p) => FUELS.reduce((a, f) => a + Math.max(0, p.mix[f] ?? 0) + (f === 'Other' ? Math.max(0, p.mix['Pumped storage'] ?? 0) : 0), 0);
  const max = Math.max(1, ...series.map((p) => Math.max(stackTop(p), p.demand ?? 0)));
  const step = [1, 2, 5, 10, 20, 50].map((v) => v * 1000).find((v) => max / v <= 5) ?? 1e5;
  const x = (i) => L + ((times[i] - t0) / span) * (W - L - 4);
  const y = (v) => T + (1 - v / (Math.ceil(max / step) * step)) * (H - T - B);
  let base = series.map(() => 0);
  const areas = FUELS.map((fuel, n) => {
    const top = base.map((b, i) => b + Math.max(0, series[i].mix[fuel] ?? 0) + (fuel === 'Other' ? Math.max(0, series[i].mix['Pumped storage'] ?? 0) : 0));
    const d = `M${top.map((v, i) => `${x(i)},${y(v)}`).join('L')}L${base.map((v, i) => `${x(i)},${y(v)}`).reverse().join('L')}Z`;
    base = top;
    return `<path d="${d}" style="fill:var(--s${n + 1});stroke:var(--surface);stroke-width:1"/>`;
  }).join('');
  const demand = series.map((p, i) => (p.demand == null ? null : `${x(i)},${y(p.demand)}`)).filter(Boolean);
  let grid = '';
  for (let v = 0; v <= Math.ceil(max / step) * step; v += step) grid += `<line class="gridline" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="0" y="${y(v) + 4}">${v / 1000} GW</text>`;
  const ticks = [0, Math.floor(series.length / 2), series.length - 1].map((i, n) =>
    `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="${['start', 'middle', 'end'][n]}">${new Date(times[i]).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</text>`).join('');
  return `<svg id="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Generation by source and demand over the last 24 hours">${grid}${areas}
    <polyline points="${demand.join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2"/>${ticks}<line id="cross" y1="${T}" y2="${H - B}" stroke="var(--ink2)" visibility="hidden"/></svg>`;
}

function hover(series) {
  const svg = document.getElementById('chart');
  const times = series.map((p) => Date.parse(p.t));
  const cross = svg.querySelector('#cross');
  svg.addEventListener('pointermove', (e) => {
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * 700;
    const t = times[0] + ((px - 40) / 656) * (times.at(-1) - times[0]);
    const i = times.reduce((best, v, n) => (Math.abs(v - t) < Math.abs(times[best] - t) ? n : best), 0);
    const p = series[i];
    const x = 40 + ((times[i] - times[0]) / (times.at(-1) - times[0] || 1)) * 656;
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    show(e, [when(p.t), `Demand: ${gw(p.demand)}`, ...Object.entries(p.mix).map(([f, v]) => `${f}: ${gw(v)}`)].join('\n'));
  });
  svg.addEventListener('pointerleave', () => cross.setAttribute('visibility', 'hidden'));
}

async function country(code) {
  const c = await get(`/api/country/${code}`);
  const head = `<p><a href="#/">← All areas</a></p><h2>${esc(c.name)} <span class="badge">${LABEL[c.status]}</span></h2>`;
  const problem = c.error ? `<p class="note">Latest fetch failed: ${esc(c.error)}.${c.data ? ' Showing the last data received.' : ''}</p>` : '';
  const series = c.data?.series ?? [];
  if (!series.length) return `${head}${problem}<div class="card">No data to show yet.</div>`;
  const last = series.at(-1);
  const demandPoint = series.findLast((p) => p.demand != null);
  const gbNote = code === 'GB' ? '<p class="note">Great Britain only (Northern Ireland is not included). Generation covers the transmission grid, so most solar and some wind are missing. Demand is Elexon national demand, which arrives later than generation.</p>' : '';
  const mix = Object.entries(last.mix).sort((a, b) => b[1] - a[1]).map(([f, v]) =>
    `<tr><td>${f}</td><td>${gw(v)}</td><td>${last.generation > 0 ? `${Math.round((v / last.generation) * 100)}%` : '–'}</td></tr>`).join('');
  return `${head}${problem}
    <div class="tiles">${tile('Generating', gw(last.generation), when(last.t))}${tile('Using', gw(demandPoint?.demand), demandPoint ? when(demandPoint.t) : '')}
      ${tile(last.netImport > 0 ? 'Net imports' : 'Net exports', gw(last.netImport == null ? null : Math.abs(last.netImport)), when(last.t))}</div>
    <div class="cols"><div class="card"><h2>Last 24 hours</h2>
      <div class="legend">${FUELS.map((f, n) => `<span><i style="background:var(--s${n + 1})"></i>${f === 'Other' ? 'Other and storage' : f}</span>`).join('')}<span><i style="background:var(--ink);height:2px;vertical-align:middle"></i>Demand</span></div>
      ${chart(series)}</div>
    <div class="card"><h2>Sources now</h2><table><tr><th>Source</th><th>Output</th><th>Share</th></tr>${mix}</table>${gbNote}<p class="note">Data: ${esc(c.data.source)}</p></div></div>`;
}

async function gas() {
  const g = await get('/api/gas');
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const name = (cc) => { try { return names.of(cc === 'UK' ? 'GB' : cc); } catch { return cc; } };
  const flows = g.flows
    ? `<p class="note">Gas day ${esc(g.flows.day)}, GWh per day, estimated from grid operator reports. Many countries report only part of their flows, especially consumption, so do not treat these as national totals.</p>
       <div class="scroll"><table><tr><th>Country</th><th>Production</th><th>LNG</th><th>Pipeline in</th><th>Pipeline out</th><th>Consumption (partial)</th></tr>
       ${Object.entries(g.flows.countries).sort().map(([cc, v]) => `<tr><td>${esc(name(cc))}</td>${[v.production, v.lng, v.pipelineIn, v.pipelineOut, v.consumption].map((n) => `<td>${num(n)}</td>`).join('')}</tr>`).join('')}</table></div>`
    : `<p class="note">${g.flowsError ? `Unavailable: ${esc(g.flowsError)}` : 'Waiting for first fetch.'}</p>`;
  const bar = (label, s) => `<tr><td>${esc(label)}</td><td style="width:50%"><div style="background:var(--grid);border-radius:4px"><div style="width:${Math.min(100, s.fullPct)}%;height:10px;background:var(--s1);border-radius:4px"></div></div></td><td>${s.fullPct.toFixed(1)}%</td><td>${num(s.storedTWh)} TWh</td><td>${esc(s.day)}</td></tr>`;
  const storage = g.storage
    ? `<div class="scroll"><table><tr><th>Area</th><th></th><th>Full</th><th>Stored</th><th>Gas day</th></tr>${bar('EU', g.storage.eu)}${Object.entries(g.storage.countries).map(([cc, s]) => bar(name(cc), s)).join('')}</table></div>`
    : `<p class="note">${g.storageKeyMissing ? 'Not set up: add a free GIE AGSI+ key as AGSI_API_KEY to show storage levels.' : g.storageError ? `Unavailable: ${esc(g.storageError)}` : 'Waiting for first fetch.'}</p>`;
  return `<div class="card"><h2>Gas storage</h2>${storage}</div><div class="card"><h2>Gas supply and use</h2>${flows}</div>`;
}

function show(e, text) {
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${Math.min(e.clientY + 12, innerHeight - tip.offsetHeight - 8)}px`;
}
addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('[data-tip]');
  if (el) show(e, el.dataset.tip);
  else if (!e.target.closest?.('#chart')) tip.hidden = true;
});

let turn = 0;
async function render() {
  const mine = ++turn;
  const code = location.hash.match(/^#\/c\/([A-Z]{2})$/)?.[1];
  let html;
  try { html = await (code ? country(code) : location.hash === '#/gas' ? gas() : overview()); }
  catch (err) { html = `<p class="note">Could not load: ${esc(err.message)}. Retrying shortly.</p>`; }
  if (mine !== turn) return; // a newer navigation won
  tip.hidden = true;
  main.innerHTML = html;
  if (code && document.getElementById('chart')) hover((await get(`/api/country/${code}`)).data.series);
}
addEventListener('hashchange', render);
setInterval(render, 60e3);
render();
