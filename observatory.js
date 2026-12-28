'use strict';
const $ = (s) => document.querySelector(s);
const fmt = (n) => Number(n).toLocaleString('en-CA');
const day = 86400,
  today = Math.floor(Date.now() / 1000 / day);
const iso = (d) => new Date(d * day * 1000).toISOString().slice(0, 10);
const short = (d) =>
  new Date(d * day * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const instant = (t) => new Date(t * 1000).toISOString().slice(0, 19).replace('T', ' ');
const duration = (s) =>
  s >= 3600
    ? (s / 3600).toFixed(1) + 'h'
    : s >= 60
      ? Math.floor(s / 60) + 'm ' + Math.floor(s % 60) + 's'
      : Math.round(s) + 's';
const ratio = (n, d) => (d ? Math.round((n * 100) / d) + '%' : '—');
const escapeText = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const names = {
  board: 'Open board',
  quiver: 'McKay quiver',
  torus: 'Knots on a torus',
  flow: 'Flow matching',
  galois: 'Galois in motion',
  paths: 'Beilinson quiver',
  wukong: 'Wukong',
  auction: 'Auction',
  ranking: 'Ranking',
  collisions: 'Collisions',
  mckay: 'Symmetry',
  forbidden: 'Forbidden eraser',
  cities: 'City skyline',
  garden: 'Hidden garden',
  about: 'About',
  papers: 'Publications',
  map: 'Board map',
  contact: 'Contact',
};
let lockTimer,
  tab = 'overview',
  data,
  start,
  end,
  daily,
  visitors,
  series,
  resize,
  actions = [],
  requestId = 0;
const sum = (a, key) => a.reduce((v, r) => v + Number(r[key]), 0);
const unique = (a, key) => new Set(a.map((r) => r[key])).size;
function group(list, key) {
  const groups = new Map();
  for (const r of list) {
    const k = typeof key === 'function' ? key(r) : r[key];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return groups;
}
function act(fn) {
  actions.push(fn);
  return 'data-call="' + (actions.length - 1) + '"';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-call]');
  if (b) actions[b.dataset.call]?.();
});
function lock() {
  clearTimeout(lockTimer);
  requestId++;
  data = daily = visitors = series = null;
  resize?.disconnect();
  actions = [];
  $('#detail').close();
  $('article').replaceChildren();
  $('#report').replaceChildren();
  $('main').hidden = true;
  $('#lock').hidden = false;
}
async function api(action, params = {}) {
  const r = await fetch('/insights.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Board': '1' },
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    body: JSON.stringify({ action, ...params }),
  });
  if (r.status === 401) lock();
  if (!r.ok)
    throw new Error(
      r.status === 401
        ? 'Sign in with your owner key.'
        : r.status === 429
          ? 'Please wait a minute.'
          : 'Report unavailable. Check the connection and database.',
    );
  return r.json();
}
$('#login').onsubmit = async (e) => {
  e.preventDefault();
  const key = $('#key').value;
  $('#key').value = '';
  try {
    await api('login', { key });
    await load();
  } catch (err) {
    $('#error').textContent = err.message;
  }
};
const ownerChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('board-signout') : null;
if (ownerChannel) ownerChannel.onmessage = lock;
$('#logout').onclick = async () => {
  lock();
  ownerChannel?.postMessage('lock');
  $('#error').textContent = 'Signing out…';
  try {
    await api('logout');
    $('#error').textContent = 'Signed out.';
  } catch {
    lock();
    $('#error').textContent = 'Could not confirm sign out. Clear the owner cookie.';
  }
};
addEventListener('pagehide', lock);
addEventListener('pageshow', (e) => {
  if (e.persisted) load();
});
function preset() {
  const n = Number($('#days').value);
  if (n) {
    $('#from').value = iso(today - n + 1);
    $('#to').value = iso(today);
  }
}
for (const input of [$('#from'), $('#to')]) {
  input.max = iso(today);
  input.min = iso(today - 89);
  input.oninput = () => ($('#days').value = '0');
}
$('#days').onchange = () => {
  preset();
  if ($('#days').value !== '0') load();
};
$('#range').onsubmit = (e) => {
  e.preventDefault();
  load();
};
for (const b of document.querySelectorAll('nav button'))
  b.onclick = () => {
    tab = b.dataset.tab;
    render();
  };
async function load() {
  const seq = ++requestId;
  const a = Date.parse($('#from').value) / 86400000,
    b = Date.parse($('#to').value) / 86400000;
  if (a > b) {
    $('#status').textContent = 'Pick a start date on or before the end.';
    return;
  }
  $('#status').textContent = 'Updating…';
  try {
    const next = await api('report', { start: a * day, end: (b + 1) * day });
    if (seq !== requestId) return;
    clearTimeout(lockTimer);
    lockTimer = setTimeout(lock, next.owner_seconds * 1000);
    data = next;
    start = a;
    end = b;
    $('#report').dataset.period = b - a + 1;
    $('#lock').hidden = true;
    $('main').hidden = false;
    $('#demo').hidden = !data.demo;
    daily = data.daily.filter((r) => r.day >= start);
    visitors = group(daily, 'alias');
    series = Array.from({ length: end - start + 1 }, (_, i) => {
      const d = start + i;
      return [
        d,
        ...[1, 7, 30].map((n) =>
          unique(
            data.daily.filter((r) => r.day <= d && r.day > d - n),
            'alias',
          ),
        ),
      ];
    });
    $('#status').textContent = data.limited
      ? 'High volume. Report is truncated. Narrow the dates or use SQL.'
      : !daily.length
        ? 'No observed activity for these dates.'
        : '';
    render();
  } catch (e) {
    $('#status').textContent = e.message;
    $('#error').textContent = e.message;
  }
}
const card = (title, sub, body, wide = false) =>
  `<section class="card ${wide ? 'wide' : ''}"><h2>${title}</h2><p>${sub}</p>${body}</section>`;
const metric = (label, value, note) =>
  `<div class="metric"><span>${label}</span><b>${value}</b><p>${note}</p></div>`;
function bars(items) {
  const top = Math.max(1, ...items.map((i) => i[1]));
  return (
    '<div class="bars">' +
    items
      .map(
        ([name, n, fn]) =>
          `<button class="bar" ${act(fn)}><span>${escapeText(name)}</span><i><em style="width:${(n / top) * 100}%"></em></i><b>${fmt(n)}</b></button>`,
      )
      .join('') +
    '</div>'
  );
}
function table(titles, body) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    titles.map((t) => '<th>' + t + '</th>').join('') +
    '</tr></thead><tbody>' +
    body +
    '</tbody></table></div>'
  );
}
let modalVersion = 0;
function modal(html) {
  modalVersion++;
  $('article').innerHTML = html;
  if (!$('#detail').open) $('#detail').showModal();
  $('#detail').scrollTop = 0;
}
function visitRows(rows) {
  return table(
    ['Browser', 'First seen', 'Sessions', 'Active ≈', 'Events'],
    [...group(rows, 'alias')]
      .map(
        ([alias, list]) =>
          `<tr><td><button ${act(() => journey(alias))}>#${alias.slice(0, 8)} ↗</button></td><td>${short(list[0].created / day)}</td><td>${unique(list, 'id')}</td><td>${duration(sum(list, 'duration'))}</td><td>${sum(list, 'n')}</td></tr>`,
      )
      .join(''),
  );
}
function drill(title, rows) {
  modal(
    '<h2>' +
      escapeText(title) +
      '</h2><p>Matching browsers · select one to see its full retained timeline.</p>' +
      visitRows(rows),
  );
}
async function journey(alias, before) {
  const seq = requestId;
  if (!before) modal('<h2>Loading timeline…</h2>');
  const version = ++modalVersion;
  const current = () => seq === requestId && version === modalVersion && $('#detail').open;
  try {
    const result = await api('journey', { alias, before });
    if (!current() || result.visitor.alias !== alias) return;
    const v = result.visitor;
    if (!before)
      modal(
        `<small>RETAINED JOURNEY · UTC</small><h2>#${v.alias}</h2><p>Consent v${v.consent_version} · ${instant(v.created)}<br>Fixed expiry · ${instant(v.expires)}</p>`,
      );
    $('#more')?.remove();
    let previous;
    for (const e of result.events) {
      if (previous !== e.started) {
        $('article').insertAdjacentHTML(
          'beforeend',
          `<p><b>${instant(e.started)}</b> · ${escapeText([e.source, e.browser, e.os, e.device].join(' / '))}</p>`,
        );
        previous = e.started;
      }
      const label = [
        names[e.section],
        e.kind,
        e.element === 'none' ? '' : e.element,
        e.seconds ? e.seconds + 's' : '',
        e.frame ? `${e.frame} (${e.x}, ${e.y}) · 2^${e.zoom}×` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      $('article').insertAdjacentHTML(
        'beforeend',
        `<div class="event"><b>${instant(e.occurred).slice(11)}</b> &nbsp; ${escapeText(label)}</div>`,
      );
    }
    if (result.before)
      $('article').insertAdjacentHTML(
        'beforeend',
        `<button id="more" ${act(() => journey(alias, result.before))}>Earlier events</button>`,
      );
  } catch (e) {
    if (data && current()) modal('<p>Timeline unavailable. Refresh the report.</p>');
  }
}
function breakdown(key) {
  return bars(
    [...group(daily, key)]
      .map(([k, rows]) => [k === 'direct' ? 'Direct / unknown' : k, unique(rows, 'id'), () => drill(k, rows)])
      .sort((a, b) => b[1] - a[1]),
  );
}
const colors = ['#b25935', '#29866d', '#184960'];
function overview() {
  const count = visitors.size,
    n = unique(daily, 'id'),
    first = Array.from(visitors.values()).filter((list) => list[0].created >= start * day).length;
  return `<div class="metrics">
    ${metric('Active browsers', fmt(count), fmt(sum(daily, 'pages')) + ' page visits')}
    ${metric('New browsers', fmt(first), fmt(count - first) + ' seen earlier')}
    ${metric('Sessions', fmt(n), (count ? (n / count).toFixed(2) : '—') + ' per browser')}
    ${metric('Active / session', n ? duration(sum(daily, 'duration') / n) : '—', 'Estimated · focused time')}
    </div><div class="grid">
    <section class="card wide"><div class="split"><h2>Active browsers over time</h2><div class="legend">${['Daily', '7 days', '30 days'].map((t, i) => `<span><i style="background:${colors[i]}"></i>${t}</span>`).join('')}</div></div>
    <svg class="chart" role="img" aria-label="Rolling active browser counts"></svg><p id="readout"></p></section>
    ${['source', 'browser', 'device', 'os'].map((k, i) => card(['Acquisition', 'Browser family', 'Device', 'Operating system'][i], i === 0 ? 'Sessions by first known referrer · select a row' : 'Estimated from browser family strings · sessions', breakdown(k))).join('')}</div>`;
}
function chart() {
  const svg = $('.chart');
  const draw = () => {
    const w = svg.clientWidth,
      h = svg.clientHeight,
      top = Math.max(4, Math.ceil(Math.max(...series.map((r) => r[3])) / 4) * 4);
    const x = (i) => 38 + (w - 58) * (series.length === 1 ? 0.5 : i / (series.length - 1)),
      y = (n) => h - 32 - ((h - 55) * n) / top;
    let html = '';
    for (let i = 0; i <= 4; i++) {
      const v = (top * i) / 4;
      html += `<path d="M38 ${y(v)}H${w - 16}" stroke="#dbe3dd"/><text x="1" y="${y(v) + 4}">${v}</text>`;
    }
    const num = Math.min(series.length, Math.max(2, Math.floor(w / 95)));
    for (let j = 0; j < num; j++) {
      const i = Math.round((j * (series.length - 1)) / Math.max(1, num - 1));
      html += `<text text-anchor="middle" x="${x(i)}" y="${h - 7}">${short(series[i][0])}</text>`;
    }
    colors.forEach((c, k) => {
      const pts = series.map((r, i) => x(i) + ',' + y(r[k + 1])).join(' ');
      html += `<polyline fill="none" stroke="${c}" stroke-width="2.7" stroke-linejoin="round" points="${pts}"/>`;
    });
    svg.innerHTML = html + '<g id="cursor"></g>';
    const select = (i) => {
      const r = series[i];
      $('#cursor').innerHTML =
        `<path d="M${x(i)} 15V${h - 32}" stroke="#789188" stroke-dasharray="4"/>` +
        colors.map((c, k) => `<circle cx="${x(i)}" cy="${y(r[k + 1])}" r="4.5" fill="${c}"/>`).join('');
      $('#readout').textContent =
        short(r[0]) + '  ·  ' + r[1] + ' daily  /  ' + r[2] + ' weekly  /  ' + r[3] + ' monthly';
    };
    select(series.length - 1);
    svg.onpointermove = (e) =>
      select(
        Math.max(
          0,
          Math.min(
            series.length - 1,
            Math.round(
              ((e.clientX - svg.getBoundingClientRect().left - 38) / (w - 58)) * (series.length - 1),
            ),
          ),
        ),
      );
  };
  resize = new ResizeObserver(draw);
  resize.observe(svg);
}
function exploration() {
  const sections = Object.keys(names)
    .map(
      (k) => data.regions.find((r) => r.section === k) || { section: k, visitors: 0, duration: 0, opens: 0 },
    )
    .sort((a, b) => b.visitors - a.visitors);
  const controls = data.groups.filter((r) => ['click', 'milestone'].includes(r.kind));
  function details(list) {
    return table(
      ['Section', 'Control', 'Interactions', 'Browsers'],
      list
        .map(
          (r) =>
            `<tr><td>${names[r.section]}</td><td>${escapeText(r.element)}</td><td>${r.n}</td><td>${r.visitors}</td></tr>`,
        )
        .join(''),
    );
  }
  return `<div class="grid"><section class="card wide"><div class="split"><h2>Spatial atlas</h2><div class="controls">
    <select id="layer" aria-label="Layer"><option value="duration">Active seconds</option><option value="clicks">Board taps</option><option value="moves">Pan & zoom stops</option></select>
    <select id="jump" aria-label="Jump to diagram"><option value="board">Home view</option>${['quiver', 'torus', 'paths', 'wukong', 'flow', 'galois', 'collisions', 'ranking', 'auction', 'cities', 'symmetry', 'forbidden'].map((k) => `<option value="${k}">${names[k] || 'Symmetry'}</option>`).join('')}</select>
    <button id="less" aria-label="Zoom out">−</button><button id="moreZoom" aria-label="Zoom in">+</button>
    <button id="fit">Fit all</button></div></div>
    <div id="atlas"><iframe title="Reference board" tabindex="-1" src="/index.html#atlas" width="1440" height="900"></iframe><canvas width="1440" height="900"></canvas></div>
    <div class="split"><div class="legend">Less <span class="key"></span> More · relative density</div><div class="controls"><label for="zoomBand">Visitor zoom</label><select id="zoomBand"><option value="all">All levels</option><option value="far">Below 1×</option><option value="home">Around 1×</option><option value="near">Above 1×</option></select></div></div>
    <p id="mapInfo"></p><p>Drag to move. Diagram samples follow their local coordinates. Active time estimates focus at the view or exhibit center, never eye position. Points on the open canvas use world coordinates. Nonspatial events are excluded.</p></section>
    ${card('Sections', 'Distinct browsers · includes sections with zero observations', table(['Section', 'Browsers', 'Opens', 'Active ≈'], sections.map((r) => `<tr><td><button ${act(() => modal('<h2>' + names[r.section] + '</h2>' + details(controls.filter((g) => g.section === r.section))))}>${names[r.section]}</button></td><td>${r.visitors}</td><td>${r.opens}</td><td>${duration(r.duration)}</td></tr>`).join('')))}
    ${card('Interactions', 'Recorded actions and milestones · repeated inputs are sampled', details(controls))}
    </div>`;
}
function atlas() {
  const box = $('#atlas'),
    iframe = $('#atlas iframe'),
    canvas = $('#atlas canvas'),
    ctx = canvas.getContext('2d');
  let board,
    x = 0,
    y = 0,
    z = 1,
    drag;
  function points() {
    const band = $('#zoomBand').value,
      layer = $('#layer').value;
    return data.points
      .filter(
        (p) => +p[layer] && (band === 'all' || (p.zoom < 0 ? 'far' : p.zoom > 0 ? 'near' : 'home') === band),
      )
      .map((p) => [...board.project(p.frame, p.x, p.y), Number(p[layer])]);
  }
  function draw() {
    if (!board) return;
    board.move(x, y, z);
    const pts = points();
    ctx.clearRect(0, 0, 1440, 900);
    ctx.fillStyle = 'rgba(5,16,17,.25)';
    ctx.fillRect(0, 0, 1440, 900);
    // Accumulate before coloring, so point order cannot change the density.
    const grid = new Float32Array(360 * 225);
    let shown = 0,
      total = 0,
      peak = 0;
    for (const [a, b, n] of pts) {
      total += n;
      if (a < 0 || b < 0 || a > 1440 || b > 900) continue;
      shown += n;
      const cx = Math.round(a / 4),
        cy = Math.round(b / 4);
      for (let j = Math.max(0, cy - 16); j <= Math.min(224, cy + 16); j++) {
        for (let i = Math.max(0, cx - 16); i <= Math.min(359, cx + 16); i++) {
          const weight = 1 - ((j - cy) ** 2 + (i - cx) ** 2) / 256;
          if (weight > 0) peak = Math.max(peak, (grid[j * 360 + i] += weight * weight * n));
        }
      }
    }
    const layer = document.createElement('canvas');
    layer.width = 360;
    layer.height = 225;
    const pen = layer.getContext('2d'),
      img = pen.createImageData(360, 225);
    for (let i = 0; i < grid.length; i++)
      if (grid[i]) {
        const value = Math.sqrt(grid[i] / peak);
        const low = [50, 230, 215],
          mid = [255, 221, 92],
          high = [255, 76, 33];
        const [from, to, t] = value < 0.55 ? [low, mid, value / 0.55] : [mid, high, (value - 0.55) / 0.45];
        for (let j = 0; j < 3; j++) img.data[4 * i + j] = from[j] + (to[j] - from[j]) * t;
        img.data[4 * i + 3] = Math.min(216, 290 * value);
      }
    pen.putImageData(img, 0, 0);
    ctx.drawImage(layer, 0, 0, 1440, 900);
    $('#mapInfo').textContent =
      fmt(shown) +
      ' of ' +
      fmt(total) +
      ' ' +
      ($('#layer').value === 'duration' ? 'seconds' : 'observations') +
      ' in view · ' +
      Number(z.toPrecision(3)) +
      '× atlas zoom';
  }
  const init = () => {
    board = iframe.contentWindow.atlas;
    draw();
  };
  iframe.onload = init;
  if (iframe.contentWindow.atlas) init();
  resize = new ResizeObserver(() => {
    iframe.style.transform = 'scale(' + box.clientWidth / 1440 + ')';
  });
  resize.observe(box);
  $('#layer').onchange = $('#zoomBand').onchange = draw;
  $('#jump').onchange = (e) => {
    if (!board) return;
    ({ x, y } = board.center(e.target.value));
    z = e.target.value === 'board' ? 1 : 1.8;
    draw();
  };
  $('#less').onclick = () => {
    z = Math.max(0.0001, z / 1.6);
    draw();
  };
  $('#moreZoom').onclick = () => {
    z = Math.min(64, z * 1.6);
    draw();
  };
  $('#fit').onclick = () => {
    if (!board) return;
    x = y = 0;
    z = 1;
    board.move(x, y, z);
    const pts = points();
    if (pts.length) {
      const xs = pts.map((p) => p[0]),
        ys = pts.map((p) => p[1]);
      const k = board.units();
      x = ((Math.max(...xs) + Math.min(...xs)) / 2 - 720) / k;
      y = ((Math.max(...ys) + Math.min(...ys)) / 2 - 450) / k;
      z = Math.min(
        2,
        1260 / (Math.max(...xs) - Math.min(...xs) + 1),
        740 / (Math.max(...ys) - Math.min(...ys) + 1),
      );
    }
    draw();
  };
  box.onpointerdown = (e) => {
    box.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, x, y];
  };
  box.onlostpointercapture = () => {
    drag = null;
  };
  box.onpointermove = (e) => {
    if (!drag || !board) return;
    const k = (box.clientWidth / 1440) * board.units() * z;
    x = drag[2] - (e.clientX - drag[0]) / k;
    y = drag[3] - (e.clientY - drag[1]) / k;
    draw();
  };
}
function retention() {
  const newRows = daily.filter((r) => r.created >= start * day);
  const people = [...group(newRows, 'alias').values()];
  const cohorts = group(people, (list) => Math.floor((Math.floor(list[0].created / day) + 3) / 7) * 7 - 3);
  const cells = [...cohorts]
    .sort((a, b) => b[0] - a[0])
    .map(([week, lists]) => {
      const columns = Array.from({ length: 8 }, (_, i) => {
        const eligible = lists.filter(
          (list) => Math.floor(list[0].created / day) + (i + 1) * 7 <= Math.min(end + 1, today),
        );
        const returned = eligible.filter((list) =>
          list.some((r) => Math.floor((r.day - Math.floor(r.created / day)) / 7) === i),
        );
        const a = returned.length,
          b = eligible.length;
        return b
          ? `<td class="heat" style="background:rgba(58,166,132,${0.07 + (0.55 * a) / b})"><button title="${a} of ${b} eligible" ${act(() => drill(short(week) + ' · week ' + i + ' · ' + a + ' / ' + b, returned.flat()))}>${ratio(a, b)}</button></td>`
          : '<td class="heat">—</td>';
      });
      return `<tr><td>${short(week)}</td><td>${lists.length}</td>${columns.join('')}</tr>`;
    });
  const repeat = [...visitors.values()].filter((list) => unique(list, 'id') > 1);
  const span = [...visitors.values()].filter((list) => unique(list, 'day') > 1);
  return `<div class="metrics">
    ${metric('Multiple sessions', fmt(repeat.length), ratio(repeat.length, visitors.size) + ' of browsers')}
    ${metric('Multiple dates', fmt(span.length), 'Same visitor token')}
    ${metric('First observed', fmt(people.length), 'Consented in range')}
    ${metric('Known earlier', fmt(visitors.size - people.length), 'Consented before range')}</div>
    <div class="grid">${card('Weekly retention', 'Grouped by Monday of first consent. W0 covers days 0–6 from each browser’s first UTC date. Each cell uses only browsers with a complete seven-day window. A dash means none are eligible. Select a percentage to see the returning browsers.', table(['Week of', 'New', ...Array.from({ length: 8 }, (_, i) => 'W' + i)], cells.join('')), true)}
    ${card(
      'Observed cookie reuse',
      'Longest time from consent to activity in range · browsers',
      bars(
        ['Same day', '1–6 days', '7–29 days', '30+ days'].map((name, i) => {
          const lists = [...visitors.values()].filter((list) => {
            const age = Math.max(...list.map((r) => r.day)) - Math.floor(list[0].created / day);
            return (age < 1 ? 0 : age < 7 ? 1 : age < 30 ? 2 : 3) === i;
          });
          return [name, lists.length, () => drill(name, lists.flat())];
        }),
      ),
    )}
    ${card('What the server can see', 'A repeat is positive evidence of a cookie being sent again.', '<p>An unobserved return can look like no return at all. A browser may clear the local consent preference while keeping the cookie. Measurement then pauses until the visitor opts in again. Clearing the visitor cookie ends recognition. The next consent creates a new identity.</p><p>The 90-day lifetime is a ceiling. Browser policies may shorten it. Expired and erased records leave the sample, so this is not a survival estimate.</p>')}</div>`;
}
function render() {
  if (!data) return;
  resize?.disconnect();
  actions = [];
  for (const b of document.querySelectorAll('nav button')) {
    b.classList.toggle('on', b.dataset.tab === tab);
    if (b.dataset.tab === tab) $('#title').textContent = b.textContent;
  }
  $('#report').innerHTML =
    tab === 'overview'
      ? overview()
      : tab === 'retention'
        ? retention()
        : tab === 'exploration'
          ? exploration()
          : card(
              'Browser journeys',
              'Select a pseudonym to see its retained timeline, newest first. Counts below cover only the selected dates.',
              '<input id="filter" type="search" placeholder="Filter by browser ID" aria-label="Filter by browser ID"><div id="people">' +
                visitRows(daily) +
                '</div>',
            );
  if (tab === 'overview') chart();
  if (tab === 'exploration') atlas();
  if (tab === 'journeys')
    $('#filter').oninput = (e) => {
      $('#people').innerHTML = visitRows(
        daily.filter((r) => r.alias.includes(e.target.value.toLowerCase().replace('#', ''))),
      );
    };
}
if (window.parent === window) {
  preset();
  load();
} else document.body.replaceChildren();
