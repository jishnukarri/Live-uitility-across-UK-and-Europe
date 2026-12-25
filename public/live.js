const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const clock = (t) => (t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : '–');
const gw = (mw) => (mw == null ? '–' : `${(mw / 1000).toFixed(1)} GW`);
const num = (n) => n.toLocaleString('en-GB');

// Same projection as scripts/build-map.mjs.
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
const xy = (lon, lat) => [(lon + 11) * 14, (merc(71.5) - merc(lat)) * 14];

// Each interconnector: where it lands in Britain and which way it heads.
const LINKS = {
  INTNSL: ['Norway (North Sea Link)', [-1.5, 55.1], [1.9, 58.2]],
  INTVKL: ['Denmark (Viking Link)', [-0.2, 53.0], [3.0, 55.0]],
  INTNED: ['Netherlands (BritNed)', [0.7, 51.45], [3.0, 52.6]],
  INTNEM: ['Belgium (Nemo)', [1.35, 51.3], [3.0, 51.35]],
  INTFR: ['France (IFA)', [1.0, 51.08], [2.3, 50.1]],
  INTELEC: ['France (ElecLink)', [0.6, 51.0], [1.3, 49.8]],
  INTIFA2: ['France (IFA2)', [-1.2, 50.83], [-0.6, 49.5]],
  INTIRL: ['Northern Ireland (Moyle)', [-4.9, 55.1], [-6.0, 54.7]],
  INTEW: ['Ireland (East-West)', [-4.4, 53.3], [-6.2, 53.5]],
  INTGRNL: ['Ireland (Greenlink)', [-5.0, 51.7], [-6.8, 52.2]],
};

let shapes, data, gb, operator = 'All', picked = null;
const key = (c) => `${c.operator}|${c.ref}`;
const describe = (c) => `${c.area || c.ref}: ${num(c.customers)} ${c.customers === 1 ? 'customer' : 'customers'} off${c.planned ? ' (planned work)' : ''}\n${c.operator}, since ${clock(c.started)}. Estimated back: ${clock(c.eta)}`;
const shown = () => (data?.cuts ?? []).filter((c) => operator === 'All' || c.operator === operator);

function drawMap() {
  const [x0, y0] = xy(-8.8, 59.3), [x1, y1] = xy(3.6, 49.3);
  $('map').setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  const land = shapes.map((s) => `<path class="${s.code === 'GB' ? 'land' : 'other'}" d="${s.d}"/>`).join('');
  const links = Object.entries(LINKS).map(([code, [name, from, to]]) => {
    const mw = gb?.links?.[code];
    const [ax, ay] = xy(...to), [bx, by] = xy(...from); // drawn from abroad to Britain, so dashes move inwards on import
    const kind = !mw ? 'idle' : mw > 0 ? 'in' : 'out';
    const text = `${name}\n${mw == null ? 'No reading' : mw === 0 ? 'No flow' : `${mw > 0 ? 'Importing' : 'Exporting'} ${num(Math.abs(mw))} MW`}`;
    return `<path class="link ${kind}" stroke-width="${1 + Math.min(3, Math.abs(mw ?? 0) / 500)}" d="M${ax},${ay}L${bx},${by}" data-text="${esc(text)}" tabindex="0"><title>${esc(text)}</title></path>`;
  }).join('');
  const dots = shown().slice().reverse().map((c) => {
    const [x, y] = xy(c.lon, c.lat);
    return `<circle class="cut${c.planned ? ' planned' : ''}${picked === key(c) ? ' picked' : ''}" cx="${x}" cy="${y}" r="${Math.min(6, 1.4 + Math.sqrt(c.customers) / 6)}" data-key="${esc(key(c))}" tabindex="0"><title>${esc(describe(c))}</title></circle>`;
  }).join('');
  $('map').innerHTML = land + links + dots;
}

function drawCuts() {
  const names = ['All', ...data.operators.map((o) => o.operator)];
  $('filters').innerHTML = names.map((n) => `<button type="button" data-op="${n}" aria-pressed="${n === operator}">${n}</button>`).join('');
  const list = shown();
  $('cuts').innerHTML = list.length
    ? `<thead><tr><th>Area</th><th>Customers off</th><th>Network</th><th>Type</th><th>Since</th><th>Estimated back</th></tr></thead><tbody>${list.map((c) =>
      `<tr data-key="${esc(key(c))}" class="${picked === key(c) ? 'picked' : ''}"><td>${esc(c.area || c.ref)}</td><td>${num(c.customers)}</td><td>${c.operator}</td><td>${c.planned ? 'Planned' : 'Fault'}</td><td>${clock(c.started)}</td><td>${clock(c.eta)}</td></tr>`).join('')}</tbody>`
    : '<tbody><tr><td>No power cuts in the data received.</td></tr></tbody>';
  const failed = data.operators.filter((o) => o.error || !o.asOf).map((o) => `${o.operator} (${o.error ? `fetch failed: ${o.error}` : 'waiting'})`);
  $('coverage').textContent = `Covers four networks only. SP Energy Networks, Electricity North West and Northern Ireland are not included.${failed.length ? ` Missing or out of date: ${failed.join('; ')}.` : ''}`;
}

function spark(series, unit, digits) {
  if (!series?.length) return '<p class="note">Waiting for data.</p>';
  const v = series.map((p) => p.v), t = series.map((p) => Date.parse(p.t));
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
  const points = series.map((p, i) => `${((t[i] - t[0]) / (t.at(-1) - t[0] || 1)) * 396 + 2},${62 - ((p.v - min) / span) * 56}`).join(' ');
  return `<svg viewBox="0 0 400 66"><polyline points="${points}" fill="none" stroke="var(--glow)" stroke-width="2"/></svg>
    <p class="note">${clock(series[0].t)} to ${clock(series.at(-1).t)}. Low ${min.toFixed(digits)}, high ${max.toFixed(digits)} ${unit}.</p>`;
}

function draw() {
  const now = gb?.series?.at(-1), demand = gb?.series?.findLast((p) => p.demand != null);
  const hz = data.frequency?.at(-1), price = data.price?.at(-1), co2 = data.carbon;
  const off = data.cuts.reduce((a, c) => a + c.customers, 0);
  const anyCuts = data.operators.some((o) => o.asOf);
  const stat = (label, value, note) => `<div class="stat">${label}<b>${value}</b><small>${note}</small></div>`;
  $('stats').innerHTML = stat('Demand', gw(demand?.demand), `National demand at ${clock(demand?.t)}`)
    + stat('Generation', gw(now?.generation), `Transmission grid at ${clock(now?.t)}`)
    + stat('Frequency', hz ? `${hz.v.toFixed(2)} Hz` : '–', hz ? `Target 50.00. At ${clock(hz.t)}` : 'Waiting')
    + stat('Price', price ? `£${price.v.toFixed(0)}` : '–', price ? `per MWh, wholesale, ${clock(price.t)}` : 'Waiting')
    + stat('Carbon', co2 ? `${co2.v} g` : '–', co2 ? `CO₂ per kWh, ${esc(co2.index)}` : 'Waiting')
    + stat('Customers off', anyCuts ? num(off) : '–', anyCuts ? `${data.cuts.length} incidents, four networks` : 'Waiting');
  const mix = now ? Object.entries(now.mix).concat(now.netImport > 0 ? [['Imports', now.netImport]] : []).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]) : [];
  const total = mix.reduce((a, [, v]) => a + v, 0);
  $('mix').innerHTML = mix.length
    ? mix.map(([f, v]) => `<div class="bar"><span>${f}</span><span><div style="width:${(v / mix[0][1]) * 100}%"></div></span><span>${gw(v)} · ${Math.round((v / total) * 100)}%</span></div>`).join('') + '<p class="note">Most solar and some wind are not metered on the transmission grid.</p>'
    : '<p class="note">Waiting for data.</p>';
  $('freq').innerHTML = spark(data.frequency, 'Hz', 2);
  $('price').innerHTML = spark(data.price, '£/MWh', 0);
  drawCuts();
  drawMap();
}

function select(k) {
  const c = data.cuts.find((x) => key(x) === k);
  if (!c) return;
  picked = k;
  $('detail').textContent = describe(c);
  drawCuts();
  drawMap();
}

const onPick = (e) => {
  const el = e.target.closest('[data-key],[data-text],[data-op]');
  if (!el) return;
  if (el.dataset.op) { operator = el.dataset.op; drawCuts(); drawMap(); }
  else if (el.dataset.text) $('detail').textContent = el.dataset.text;
  else select(el.dataset.key);
};
for (const id of ['map', 'cuts', 'filters']) $(id).addEventListener('click', onPick);
$('map').addEventListener('keydown', (e) => { if (e.key === 'Enter') onPick(e); });
$('full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
setInterval(() => { $('clock').textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/London' }); }, 500);

async function refresh() {
  try {
    shapes ??= (await get('/map.json')).shapes;
    const [live, country] = await Promise.all([get('/api/live'), get('/api/country/GB')]);
    data = live;
    gb = country.data;
    draw();
  } catch (err) {
    $('detail').textContent = `Could not refresh: ${err.message}. The figures shown may be out of date.`;
  }
  setTimeout(refresh, data?.cuts && gb ? 30e3 : 3e3);
}
refresh();
