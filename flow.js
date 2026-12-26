'use strict';

// Lipman et al., Flow Matching for Generative Modeling, Thm. 1 and eqs. 20–21.
// Use a finite distribution on the chalk stroke so that we can evaluate the
// marginal velocity directly. All coordinates below are in the diagram's plane.
const flow = (() => {
  const count = 1440;
  const steps = 64;
  const spread = 52;
  const finalScale = 1 / 16;
  const shrink = 1 - finalScale;
  const duration = 3800;
  const colors = [blue, mint, white, gold, rose];
  const presets = {
    infinity: [sample(280, (u) => [162 * sin(tau * u), 81 * sin(2 * tau * u)])],
    heart: [
      sample(260, (u) => {
        const a = tau * u;
        return [119 * sin(a) ** 3, -7.4 * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) - 15];
      }),
    ],
    initials: [
      // Three continuous strokes and the crossbar of the T.
      [
        ...arcPoints([-157, 21], [-75, -95], [-60, -22]),
        ...arcPoints([-75, -95], [-149, 86], [-118, -114]),
        ...arcPoints([-149, 86], [-46, 73], [-109, 65]),
      ],
      arcPoints([-41, 89], [5, -86], [-16, -8]),
      [...arcPoints([-17, -74], [55, -65], [45, -120]), ...arcPoints([55, -65], [-16, 8], [83, -6])],
      arcPoints([64, -77], [175, -91], [100, -98]),
      arcPoints([123, -90], [78, 86], [99, -22]),
    ],
  };

  // Equal distances give densely sampled pointer events no extra mass.
  function resample(strokes) {
    const segments = [];
    let total = 0;
    for (const path of strokes) {
      for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i - 1],
          dx = path[i][0] - x,
          dy = path[i][1] - y;
        const length = hypot(dx, dy);
        if (!length) continue;
        segments.push({ x, y, dx, dy, length, start: total });
        total += length;
      }
    }
    if (total < 4) return null;
    let j = 0;
    return Array.from({ length: 160 }, (_, i) => {
      const distance = ((i + 0.5) * total) / 160;
      while (j + 1 < segments.length && segments[j + 1].start <= distance) j++;
      const { x, y, dx, dy, start, length } = segments[j];
      const f = (distance - start) / length;
      return [x + f * dx, y + f * dy];
    });
  }
  function makeNoise() {
    const xy = new Float32Array(2 * count);
    for (let i = 0; i < xy.length; i += 2) {
      const a = Math.random() * tau;
      const r = spread * Math.sqrt(-2 * Math.log(1 - Math.random()));
      xy[i] = r * cos(a);
      xy[i + 1] = r * sin(a);
    }
    return xy;
  }
  function field(centers) {
    const distances = new Float64Array(centers.length);
    // At time t a given endpoint a contributes a Gaussian with mean t*a
    // and stddev spread*s. Normalize at the closest center to avoid underflow.
    return function velocity(x, y, t, out) {
      const s = 1 - shrink * t;
      const rate = -0.5 / (spread * s) ** 2;
      let nearest = Infinity;
      for (let i = 0; i < centers.length; i++) {
        const dx = x - t * centers[i][0],
          dy = y - t * centers[i][1];
        const d = dx * dx + dy * dy;
        distances[i] = d;
        if (d < nearest) nearest = d;
      }
      let mass = 0,
        sx = 0,
        sy = 0;
      for (let i = 0; i < centers.length; i++) {
        const w = exp(rate * (distances[i] - nearest));
        mass += w;
        sx += w * centers[i][0];
        sy += w * centers[i][1];
      }
      out[0] = (sx / mass - shrink * x) / s;
      out[1] = (sy / mass - shrink * y) / s;
    };
  }
  let shape = 'infinity';
  let centers = resample(presets.infinity);
  let velocity = field(centers);
  let frames = [makeNoise()];
  let custom = null;
  let stroke = null;
  let miniature = centers;
  let time = 0,
    direction = 0,
    resume = 1,
    previous = 0,
    arrows = false;
  const palette = new Uint8Array(count);
  function tintNoise() {
    for (let i = 0; i < count; i++) {
      const x = frames[0][i * 2],
        y = frames[0][i * 2 + 1];
      palette[i] = i % 6 === 0 ? 2 : x < 0 ? (y < 0 ? 0 : 1) : y < 0 ? 3 : 4;
    }
  }
  tintNoise();
  function step() {
    const current = frames.at(-1);
    const next = new Float32Array(current.length);
    const t = (frames.length - 1) / steps;
    const v = [0, 0];
    // Explicit midpoint integration. Cache the path for reversible scrubbing.
    for (let i = 0; i < current.length; i += 2) {
      const x = current[i],
        y = current[i + 1];
      velocity(x, y, t, v);
      velocity(x + v[0] / (2 * steps), y + v[1] / (2 * steps), t + 0.5 / steps, v);
      next[i] = x + v[0] / steps;
      next[i + 1] = y + v[1] / steps;
    }
    frames.push(next);
  }

  function updateButtons() {
    const button = $('#flow-run');
    button.textContent = direction
      ? t('Pause', 'Pause')
      : time === 1
        ? t('Scatter', 'Disperser')
        : time === 0
          ? t('Gather', 'Rassembler')
          : t('Play', 'Lecture');
    for (const item of all('[data-shape]')) item.setAttribute('aria-pressed', shape === item.dataset.shape);
    $('#flow-field').setAttribute('aria-pressed', arrows);
    $('[data-shape="mine"]').hidden = !custom;
    $('#flow-time').value = Math.round(time * 1000);
  }
  function choose(key) {
    shape = key;
    centers = key === 'mine' ? custom : resample(presets[key]);
    // Keep a freehand sketch between the two handwritten notes in the overview.
    const xs = centers.map((point) => point[0]),
      ys = centers.map((point) => point[1]);
    const cx = (min(...xs) + max(...xs)) / 2,
      cy = (min(...ys) + max(...ys)) / 2;
    const scale = min(1.25, 324 / (max(...xs) - min(...xs)), 170 / (max(...ys) - min(...ys)));
    miniature = centers.map(([x, y]) => [(x - cx) * scale, (y - cy) * scale]);
    velocity = field(centers);
    frames = [makeNoise()];
    tintNoise();
    time = reduce.matches ? 1 : 0;
    resume = 1;
    direction = reduce.matches ? 0 : 1;
    previous = performance.now();
    updateButtons();
    invalidate();
  }
  function toggle() {
    if (direction) {
      resume = direction;
      direction = 0;
    } else direction = time === 1 ? -1 : time === 0 ? 1 : resume;
    previous = performance.now();
    updateButtons();
    invalidate();
  }
  function tick(now) {
    const dt = clamp(now - previous, 0, 70);
    previous = now;
    if (document.hidden || $('dialog[open]') || stroke) return;
    // Bound work per frame even if the slider jumps to the very end.
    const until = performance.now() + 8;
    const needed = direction ? steps : Math.ceil(time * steps);
    while (frames.length <= needed && performance.now() < until) step();
    // Keep the selected time while the solver catches up, even if Play was pressed.
    const ready = frames.length - 1 >= time * steps;
    if (direction && !animation && ready) {
      const requested = time + (direction * dt) / duration;
      time = clamp(requested, 0, (frames.length - 1) / steps);
      $('#flow-time').value = round(1000 * time);
      if ((time === 1 && direction > 0) || (time === 0 && direction < 0)) {
        direction = 0;
        updateButtons();
      }
    }
    if (direction || frames.length <= needed) invalidate();
  }
  function drawVectors(t) {
    const v = [0, 0];
    for (let x = -192; x <= 192; x += 24)
      for (let y = -120; y <= 120; y += 24) {
        velocity(x, y, t, v);
        const speed = hypot(...v);
        if (speed < 3) continue;
        const len = (16 * speed) / (speed + 32);
        const dx = (len * v[0]) / speed,
          dy = (len * v[1]) / speed;
        faded(0.52, () => {
          line(x - dx / 2, y - dy / 2, x + dx / 2, y + dy / 2, white, 1, 0.16);
          tip(x + dx / 2, y + dy / 2, Math.atan2(dy, dx), white, min(4, len * 0.45), 1);
        });
      }
  }
  function particles() {
    const position = min(time * steps, frames.length - 1);
    const index = Math.floor(position);
    const part = position - index;
    const from = frames[index],
      to = frames[index + 1] || from;
    const tail = frames[max(0, index - 3)];
    const trails = position > 1 && position < steps - 1 && !reduce.matches;
    if (arrows) {
      drawVectors(position / steps);
      // Show the actual curved paths of a few grains up to the displayed time.
      faded(0.6, () => {
        for (let i = 0; i < count; i += 37) {
          const j = i * 2;
          pen.beginPath();
          for (let k = 0; k <= index; k++) pen.lineTo(frames[k][j], frames[k][j + 1]);
          pen.lineTo(from[j] + part * (to[j] - from[j]), from[j + 1] + part * (to[j + 1] - from[j + 1]));
          pen.strokeStyle = colors[palette[i]];
          pen.lineWidth = 1;
          pen.stroke();
        }
      });
    }
    for (let i = 0; i < count; i++) {
      const j = i * 2;
      const x = from[j] + part * (to[j] - from[j]),
        y = from[j + 1] + part * (to[j + 1] - from[j + 1]);
      const color = colors[palette[i]];
      if (trails && i % 3 === 0) {
        faded(0.48, () => line(tail[j], tail[j + 1], x, y, color, 1.15, 0.2));
      }
      if (i % 8 === 0) faded(0.18, () => dot(x, y, 3.2, color));
      dot(x, y, 0.82 + (i % 7) * 0.105, color);
    }
  }
  function preview(points) {
    // A static sample of the terminal mixture on the opening board.
    seed = 735;
    for (let i = 0; i < points.length * 5; i++) {
      const [x, y] = points[i % points.length];
      const a = random() * tau;
      const r = (i % 7 === 0 ? 17 : spread * finalScale) * Math.sqrt(-2 * Math.log(1 - random()));
      const color = i % 5 === 0 ? white : x < 0 ? (y < 0 ? blue : mint) : y < 0 ? gold : rose;
      faded(0.7 + 0.3 * random(), () => dot(x + r * cos(a), y + r * sin(a), 1.25 + random() * 1.65, color));
    }
  }
  function draw() {
    if (active !== 'flow' || pen.canvas !== board) {
      preview(miniature);
      return;
    }
    faded(0.46, () => {
      for (const x of [-1, 1])
        for (const y of [-1, 1]) {
          trace(
            [
              [x * 186, y * 137],
              [x * 201, y * 137],
              [x * 201, y * 122],
            ],
            white,
            1.4,
            0.45,
          );
        }
    });
    if (stroke) {
      faded(0.24, particles);
      trace(stroke, gold, 2.8, 0.72);
    } else if (time === 1 && frames.length <= steps) {
      // Reduced motion starts on a still, fully formed drawing.
      preview(centers);
    } else {
      particles();
      if (shape === 'mine' && direction > 0 && time < 0.3) {
        faded(0.6 * (1 - time / 0.3), () => trace(custom, gold, 2.2, 0.42));
      }
    }
  }
  function point(x, y) {
    return [clamp(x, -199, 199), clamp(y, -134, 134)];
  }
  function begin(x, y) {
    stroke = [point(x, y)];
    invalidate();
  }
  function move(x, y) {
    if (!stroke) return;
    const next = point(x, y),
      last = stroke.at(-1);
    if (hypot(next[0] - last[0], next[1] - last[1]) > 1) stroke.push(next);
  }
  function finish(commit, moved) {
    if (!stroke) return;
    const path = commit && moved && resample([stroke]);
    stroke = null;
    if (path) {
      custom = path;
      choose('mine');
    } else if (commit) toggle();
    invalidate();
  }
  function route(x, y) {
    let start = 0;
    for (let i = 1; i < miniature.length; i++) {
      const p = miniature[i],
        s = miniature[start];
      if (hypot(x - p[0], y - p[1]) < hypot(x - s[0], y - s[1])) start = i;
    }
    return [miniature.slice(start), miniature.slice(0, start + 1).reverse()];
  }
  function notes() {
    return `<p>${t(
      'Imagine drawing straight paths from random specks of dust to random points near your line. Now let each grain follow the average velocity of the paths passing through its position at that instant.',
      'Imaginez des trajets en ligne droite entre des grains de poussière et des points pris au hasard près de votre tracé. Chaque grain suit la vitesse moyenne des trajets qui passent par sa position à cet instant.',
    )}</p>
    <div class="flow-equation">vₜ(x) = E[Ẋₜ | Xₜ = x]</div>
    <p>${t(
      'The grains take curved paths, yet the distribution at every instant is the same as for the straight paths. That’s the theorem. Here we calculate the arrows directly. Generative models can learn them from examples.',
      'Les grains prennent des chemins courbes et pourtant, à chaque instant, leur distribution est la même que pour les trajets en ligne droite. C’est le théorème. Ici, on calcule les flèches directement. Les modèles génératifs peuvent les apprendre à partir d’exemples.',
    )}</p>
    <a class="paper" href="https://arxiv.org/pdf/2210.02747#page=3" target="_blank" rel="noopener"><span>Flow Matching for Generative Modeling<small>Lipman et al. · ICLR 2023 · ${t('Theorem 1', 'Théorème 1')}</small></span>${icon('link')}</a>`;
  }
  function mount() {
    lab.innerHTML = `<div class="play-nav">
      <button class="pill" data-action="exit">${icon('left')}${t('Board', 'Tableau')}</button>
      <button class="pill" id="flow-field" aria-pressed="false">${t('Arrows', 'Flèches')}</button>
      <button class="pill" id="flow-why" aria-label="${label('flowNotes')}">?</button></div>
      <h2 id="lab-name">${label('flow')}</h2>
      <div id="playfield" aria-hidden="true"></div>
      <div class="play-controls" id="flow-controls">
        <div class="flow-cue">${t('Draw a shape and let go.', 'Dessinez, puis relâchez.')}</div>
        <div class="flow-timeline"><span>${t('Dust', 'Poussière')}</span>
        <input type="range" id="flow-time" min="0" max="1000" step="1" aria-label="${t('From dust to drawing', 'De la poussière au dessin')}">
        <span>${t('Drawing', 'Dessin')}</span></div>
        <div class="flow-actions">
          <button class="pill primary" id="flow-run"></button>
          <div class="glass">
            <button data-shape="infinity" aria-label="${t('Infinity', 'Infini')}">∞</button>
            <button data-shape="heart" aria-label="${t('Heart', 'Cœur')}">♥</button>
            <button data-shape="initials" aria-label="LPT">LPT</button>
            <button data-shape="mine" aria-label="${t('My drawing', 'Mon dessin')}">${icon('pen')}</button>
          </div>
        </div>
      </div>`;
    $('#flow-why').onclick = () => openSheet('flowNotes');
    $('#flow-run').onclick = toggle;
    $('#flow-field').onclick = () => {
      arrows = !arrows;
      updateButtons();
      invalidate();
    };
    $('#flow-time').oninput = (e) => {
      direction = 0;
      resume = 1;
      time = Number(e.target.value) / 1000;
      updateButtons();
      invalidate();
    };
    for (const button of all('[data-shape]')) button.onclick = () => choose(button.dataset.shape);
    lab.hidden = false;
    choose(shape);
  }
  return { tick, draw, begin, move, finish, route, notes, mount };
})();
