// Add more pictures: put the file in images/ and add one line here.
const IMAGES = [
  ['images/fire-map-2025.png', 'Earth Engine view of fire locations, 2025 (Terra + Aqua)'],
];
const $ = id => document.getElementById(id);
const load = name => new Promise((ok, fail) => Papa.parse(`data/${name}.csv`, {
  download: true, header: true, dynamicTyping: true, skipEmptyLines: true,
  complete: r => ok(r.data), error: fail }));
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const charts = {};
let data, layer, map;

for (const [src, text] of IMAGES) {
  $('gallery').insertAdjacentHTML('beforeend',
    `<figure><a href="${src}"><img src="${src}" alt="${text}"></a><figcaption>${text}</figcaption></figure>`);
}

function chart(id, type, labels, datasets, extra = {}) {
  charts[id]?.destroy();
  Chart.defaults.color = css('--ink');
  Chart.defaults.borderColor = 'rgba(128,128,128,.25)';
  charts[id] = new Chart($(id), { type, data: { labels, datasets },
    options: { maintainAspectRatio: false, ...extra } });
}

function drawPA() {
  const key = $('metric').value, areas = {};
  for (const r of data.pa) {           // combine split polygons (SNNP)
    const a = areas[r.NAME] ??= { total: 0, area: 0 };
    a.total += r.total; a.area += r.area_km2;
  }
  const rows = Object.entries(areas)
    .map(([n, a]) => [n, key === 'total' ? a.total : a.total / a.area * 1000 / 14])
    .sort((x, y) => y[1] - x[1]);
  chart('pa', 'bar', rows.map(r => r[0]),
    [{ label: $('metric').selectedOptions[0].text, data: rows.map(r => +r[1].toFixed(1)), backgroundColor: css('--a') }],
    { indexAxis: 'y' });
}

function drawEnv() {
  const key = $('var').value + ($('anom').checked ? '_anom' : '');
  chart('env', 'line', data.env.map(r => r.date),
    [{ label: $('var').selectedOptions[0].text + ($('anom').checked ? ' anomaly' : ''),
       data: data.env.map(r => r[key]), borderColor: css('--c'), borderWidth: 1.5, pointRadius: 0 }],
    { interaction: { mode: 'index', intersect: false } });
}

function drawCharts() {
  const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  chart('monthly', 'bar', months,
    [{ label: 'Mean pixel-days per year (Nepal)', data: data.monthly.map(r => Math.round(r.Nepal)), backgroundColor: css('--b') }]);
  chart('annual', 'bar', data.annual.map(r => r.year), [
    { label: 'Inside protected areas', data: data.annual.map(r => Math.round(r.Inside_PA)), backgroundColor: css('--c') },
    { label: 'Outside', data: data.annual.map(r => Math.round(r.Outside_PA)), backgroundColor: css('--a') }
  ], { scales: { x: { stacked: true }, y: { stacked: true } } });
  drawPA(); drawEnv();
}

function drawMap() {
  const min = +$('min').value;
  $('minv').textContent = min;
  layer.clearLayers();
  const rows = data.loc.filter(r => r.fire_days >= min);
  for (const r of rows) {
    L.circleMarker([r.lat, r.lon], { radius: 2.5, stroke: false, fillOpacity: .8,
      fillColor: r.fire_days >= 10 ? '#67000d' : r.fire_days >= 5 ? '#de2d26' : '#fd8d3c' })
      .bindPopup(`${r.fire_days} fire days<br>${r.lat.toFixed(4)}, ${r.lon.toFixed(4)}`)
      .addTo(layer);
  }
  $('shown').textContent = `${rows.length.toLocaleString()} locations shown. Orange: under 5 days; red: 5–9; dark red: 10 or more.`;
}

function theme(t) {
  document.documentElement.dataset.theme = t;
  if (data) drawCharts();
}
document.querySelectorAll('#themes button').forEach(b => b.onclick = () => theme(b.dataset.t));

Promise.all(['annual', 'monthly', 'protected_areas', 'environment', 'locations'].map(load))
  .then(([annual, monthly, pa, env, loc]) => {
    data = { annual, monthly, pa, env, loc };
    const sum = k => annual.reduce((s, r) => s + r[k], 0);
    const april = monthly[3].Nepal / monthly.reduce((s, r) => s + r.Nepal, 0);
    const top = annual.reduce((a, b) => b.Nepal > a.Nepal ? b : a);
    $('stats').innerHTML = [
      [Math.round(sum('Nepal')).toLocaleString(), 'fire pixel-days'],
      [Math.round(april * 100) + '%', 'fall in April'],
      [top.year, 'highest year'],
      [Math.round(sum('Inside_PA') / sum('Nepal') * 100) + '%', 'inside protected areas']
    ].map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('');
    drawCharts();
    map = L.map('leaflet', { preferCanvas: true }).setView([28.3, 84.1], 7);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(map);
    layer = L.layerGroup().addTo(map);
    drawMap();
    $('min').onchange = drawMap;
    $('metric').onchange = drawPA;
    $('var').onchange = $('anom').onchange = drawEnv;
  })
  .catch(() => $('stats').textContent = 'The data did not load. Serve the folder with "python -m http.server" or use GitHub Pages.');
