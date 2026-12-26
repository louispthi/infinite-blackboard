'use strict';

// The miniature and the focused drawing share one location on the board.
// Keep the complete three-panel sketch inside that area in either orientation.
const puzzles = (() => {
  const has = (id) => id === 'galois' || id === 'collisions';
  const unit = 0.28;
  const dark = '#132321';
  const ink = [mint, gold, rose];
  const { sqrt, atan2, PI } = Math;
  const orders = ['123', '132', '312', '321', '231', '213'];
  const targets = ['312', '231', '321'];
  const initial = [
    [-sqrt(3), 0],
    [0, 0],
    [sqrt(3), 0],
  ];
  const loopSteps = 160;
  const loopDuration = 1150;
  let roots = initial,
    puzzle = 0,
    moves = '',
    frames = [],
    frame = 0,
    loopTime = 0;
  let panels;
  const order = () => [1, 2, 3].sort((a, b) => roots[a - 1][0] - roots[b - 1][0]).join('');
  const solved = () => order() === targets[puzzle];
  const travelling = () => frame < frames.length - 1;
  const pathPoint = ([x, y]) => [220 + 44 * x, 148 - 44 * y];
  const rootPoint = ([x, y]) => [220 + 84 * x, 148 - 84 * y];
  const polygon = (x, y, rx, ry) =>
    orders.map((_, i) => [x - rx * sin((i * tau) / 6), y - ry * cos((i * tau) / 6)]);
  const nodes = polygon(220, 172, 159, 110);
  const thumbnailNodes = polygon(0, -6, 139, 103);

  function bounds(id, rect) {
    if (id === 'collisions') return [800 * unit, 372 * unit];
    const ratio = rect.width / rect.height;
    if (ratio > 2.05) {
      panels = [
        [-440, 0],
        [0, 0],
        [440, 0],
      ];
      return [1320 * unit, 320 * unit];
    }
    if (ratio < 0.91) {
      panels = [
        [0, -320],
        [0, 0],
        [0, 320],
      ];
      return [440 * unit, 960 * unit];
    }
    panels = [
      [-220, -160],
      [220, -160],
      [0, 160],
    ];
    return [880 * unit, 640 * unit];
  }

  // Roots of z³ - 3z = w. The substitution z = u + 1/u gives a quadratic in u³.
  function cubic(x, y) {
    const a = (x * x - y * y) / 4 - 1,
      b = (x * y) / 2;
    const rho = sqrt(hypot(a, b)),
      angle = atan2(b, a) / 2;
    const u = x / 2 + rho * cos(angle),
      v = y / 2 + rho * sin(angle);
    const r = Math.cbrt(hypot(u, v));
    return [0, 1, 2].map((k) => {
      const theta = (atan2(v, u) + k * tau) / 3;
      return [(r + 1 / r) * cos(theta), (r - 1 / r) * sin(theta)];
    });
  }
  function circuit(sign, initial) {
    const states = [];
    let last = initial;
    for (let j = 0; j <= loopSteps; j++) {
      const a = (j * tau) / loopSteps;
      const w = [sign * 2 * (1 - cos(a)), 1.95 * sin(a)];
      // Continue each coloured root from the nearest solution on the previous step.
      const choices = cubic(...w);
      const roots = last.map(([x, y]) => {
        const distances = choices.map(([a, b]) => hypot(x - a, y - b));
        return choices.splice(distances.indexOf(min(...distances)), 1)[0];
      });
      states.push({ w, roots });
      last = roots;
    }
    return states;
  }

  function startLoop(sign) {
    if (travelling() || solved()) return;
    moves += sign < 0 ? 'A' : 'B';
    frames = circuit(sign, roots);
    loopTime = frame = 0;
    play.tone(sign < 0 ? 294 : 392, 0, 0.14);
    if (reduce.matches) advanceLoop(loopDuration);
    update();
    invalidate();
  }
  function advanceLoop(dt) {
    loopTime = min(loopDuration, loopTime + dt);
    const progress = 0.5 - 0.5 * cos((PI * loopTime) / loopDuration);
    frame = loopTime === loopDuration ? loopSteps : Math.floor(loopSteps * progress);
    if (!travelling()) {
      roots = frames[frame].roots;
      if (solved()) play.tone(784, 0, 0.56);
      update();
    }
  }
  function reset() {
    if (solved()) puzzle = (puzzle + 1) % targets.length;
    roots = initial;
    moves = '';
    frames = [];
    loopTime = frame = 0;
    update();
    invalidate();
  }

  function bead(id, x, y, r) {
    const color = ink[Number(id) - 1];
    dot(x, y, r, dark);
    ring(x, y, r, color, 2.7);
    lettering(String(id), x, y, r * 1.45, color, 0, 650);
  }
  function drawLoops() {
    const state = frames[frame];
    lettering('z³ − 3z = w', 220, 22, 30, white, -0.024, 570);
    for (const side of [-1, 1]) {
      const x = 220 + side * 88,
        col = side < 0 ? blue : rose;
      dash(() => ring(x, 148, 87, col, 2.1));
      dot(x, 148, 4.5, col);
      lettering(side < 0 ? 'A' : 'B', x, 106, 33, col, 0, 650);
      lettering(side < 0 ? '−2' : '+2', x, 176, 22, col);
    }
    if (frame)
      trace(
        frames.slice(0, frame + 1).map((s) => pathPoint(s.w)),
        gold,
        3,
      );
    const [x, y] = state ? pathPoint(state.w) : [220, 148];
    dot(x, y, 10, gold);
    ring(x, y, 15, gold, 1.25);
    const [real, imag] = state?.w ?? [0, 0];
    const value = travelling()
      ? 'w = ' + number(real) + (imag < 0 ? ' − ' : ' + ') + number(abs(imag)) + 'i'
      : 'w = 0';
    lettering(value, 220, 282, 24, gold);
  }
  function drawRoots() {
    lettering(t('Your roots', 'Vos racines'), 220, 22, 28, white, 0.02, 560);
    faded(0.52, () =>
      dash(() => {
        line(12, 148, 428, 148, white, 1.3);
        line(220, 58, 220, 239, white, 1.3);
        for (const point of initial) ring(...rootPoint(point), 28, white, 1.6);
      }),
    );
    if (frame)
      for (let i = 0; i < 3; i++) {
        const points = frames.slice(0, frame + 1).map((s) => rootPoint(s.roots[i]));
        faded(0.86, () => trace(points, ink[i], 3.1, 0.35));
      }
    (frames[frame]?.roots || initial).forEach((pt, i) => bead(i + 1, ...rootPoint(pt), 21));
    lettering(t('Target', 'Cible'), 105, 284, 26);
    [...targets[puzzle]].forEach((id, i) => bead(id, 185 + i * 65, 284, 17));
  }
  function drawMap(preview) {
    const layout = preview ? thumbnailNodes : nodes;
    const at = orders.indexOf(order());
    for (let i = 0; i < 6; i++) {
      const [x, y] = layout[i],
        [u, v] = layout[(i + 1) % 6];
      const col = i % 2 ? rose : blue;
      line(x, y, u, v, col, 2.6);
      const mx = (x + u) / 2,
        my = (y + v) / 2;
      const midX = preview ? 0 : 220,
        midY = preview ? -6 : 172;
      lettering(
        i % 2 ? 'B' : 'A',
        mx + (mx < midX ? -17 : 17),
        my + Math.sign(round(my - midY)) * 10,
        preview ? 22 : 20,
        col,
      );
    }
    if (!preview && travelling()) {
      const dir = (at % 2 === 0) === (moves.at(-1) === 'A') ? 1 : -1;
      const [x, y] = nodes[at],
        [u, v] = nodes[(at + dir + 6) % 6];
      dot(x + ((u - x) * frame) / loopSteps, y + ((v - y) * frame) / loopSteps, 8, white);
    }
    orders.forEach((code, i) => {
      const [x, y] = layout[i],
        goal = code === targets[puzzle];
      pen.beginPath();
      pen.roundRect(x - 40, y - 18, 80, 36, 18);
      pen.fillStyle = at === i ? '#314a43' : dark;
      pen.fill();
      pen.lineWidth = at === i ? 3 : 1.8;
      pen.strokeStyle = at === i ? white : goal ? gold : '#95b1aa';
      pen.stroke();
      for (let j = 0; j < 3; j++)
        lettering(code[j], x + (j - 1) * 19, y, 25, ink[Number(code[j]) - 1], 0, 650);
      if (!preview && goal) lettering('★', x + (x < 220 ? -54 : 54), y, 21, gold);
    });
    if (preview) {
      lettering('Galois', 0, -19, 38, white, -0.07, 570);
      lettering('S₃', 0, 20, 31, gold, 0.06, 600);
    } else {
      lettering(t('Galois group  S₃', 'Groupe de Galois  S₃'), 220, 22, 28, white, -0.02, 560);
      if (solved()) lettering('✓', 220, 171, 50, mint);
    }
  }
  function galois() {
    if (active !== 'galois' || pen.canvas !== board) return drawMap(true);
    const draws = [drawLoops, drawRoots, () => drawMap(false)];
    panels.forEach(([x, y], i) => group((x - 220) * unit, (y - 160) * unit, 0, unit, draws[i]));
  }

  const masses = [1, 100, 10000, 1000000];
  const discoveries = masses.map(() => null);
  let pick = 0,
    run = null,
    count = 0,
    x1 = 1.2,
    x2 = 3.8,
    scale = 106,
    flash = null;
  const blockSize = (i) => 62 + i * 32;
  const formatMass = (mass) => mass.toLocaleString(lang === 'fr' ? 'fr-CA' : 'en');

  // x is the gap from the wall to the small block. y - x is the gap
  // between the blocks. Record every elastic event before stretching playback.
  function eventsFor(mass) {
    let x = 1.2,
      y = 3.8,
      u = 0,
      v = -1,
      events = [];
    events.push({ x, y });
    while (true) {
      const wall = u < 0 ? -x / u : Infinity;
      const hit = u > v ? (y - x) / (u - v) : Infinity;
      const dt = min(wall, hit);
      if (!isFinite(dt)) break;
      x += u * dt;
      y += v * dt;
      if (wall < hit) {
        x = 0;
        u = -u;
      } else {
        y = x;
        const du = (2 * (v - u)) / (mass + 1);
        u += mass * du;
        v -= du;
      }
      events.push({ x, y, wall: wall < hit });
    }
    return { events, u, v };
  }

  function launch(i) {
    pick = i;
    count = 0;
    const { events, u, v } = eventsFor(masses[i]);
    const extent = max(...events.map((event) => event.y), events.at(-1).y + 1.9 * v);
    scale = min(106, (748 - 126 - blockSize(i)) / extent);
    run = { events, u, v, duration: 2250 + 620 * i, time: 0, lastNote: -100 };
    advanceBlocks(reduce.matches ? run.duration : 0);
    update();
    invalidate();
  }
  function advanceBlocks(dt) {
    run.time = min(run.time + dt, run.duration);
    const { events, u, v, time, duration } = run;
    const t = time / duration;
    const total = events.length - 1;
    // Slow down the dense burst of collisions by interpolating between exact events.
    const progress = t < 0.2 ? t / 0.2 : t >= 0.86 ? total : 1 + ((total - 1) * (t - 0.2)) / 0.66;
    const index = Math.floor(progress),
      fraction = progress - index;
    const a = events[index],
      b = events[min(index + 1, total)];
    if (count !== index && time - run.lastNote > 48) {
      run.lastNote = time;
      play.tone(a.wall ? 750 : 440, 0, 0.07);
    }
    count = index;
    const release = max(0, (t - 0.86) / 0.14) * 1.9;
    x1 = a.x + fraction * (b.x - a.x) + release * u;
    x2 = a.y + fraction * (b.y - a.y) + release * v;
    flash = index > 0 && fraction < 0.22 && !release ? a : null;
    if (t === 1) {
      discoveries[pick] = total;
      run = null;
      update();
    }
  }
  function square(x, y, w, col, label, size) {
    faded(0.13, () => {
      pen.fillStyle = col;
      pen.fillRect(x, y - w, w, w);
    });
    trace(
      [
        [x, y],
        [x, y - w],
        [x + w, y - w],
        [x + w, y],
        [x, y],
      ],
      col,
      w < 55 ? 2.2 : 3.2,
    );
    lettering(String(label), x + w / 2, y - w / 2, size, col, -0.025, 610);
  }
  function miniature() {
    trace(
      [
        [-103, -27],
        [-103, 38],
        [102, 38],
      ],
      white,
      2.4,
    );
    for (let i = 0; i < 5; i++) line(-113, -16 + 12 * i, -103, -25 + 12 * i, white, 1.4);
    square(-72, 37, 28, blue, '1', 23);
    square(38, 37, 49, rose, '100', 22);
    arrow([22, 13], [-30, 15], [-2, 10], gold, 2, 11);
    lettering('Collisions', -9, -30, 29, white, -0.06, 560);
  }
  function collisions() {
    if (active !== 'collisions' || pen.canvas !== board) return miniature();
    group(-400 * unit, -186 * unit, 0, unit, () => {
      const ground = 294;
      trace(
        [
          [64, 75],
          [64, ground],
          [754, ground],
        ],
        white,
        3,
      );
      faded(0.55, () => {
        for (let i = 0; i < 11; i++) line(45, 105 + i * 18, 64, 87 + i * 18, white, 1.5);
        for (let i = 0; i < 34; i++) line(65 + 20 * i, 310, 84 + 20 * i, 295, white, 1.3);
      });
      square(64 + x1 * scale, ground, 62, blue, '1', 33);
      square(126 + x2 * scale, ground, blockSize(pick), rose, formatMass(masses[pick]), pick ? 28 : 33);
      lettering(String(count), 400, 66, 95, gold, 0, 650);
      lettering(t('collisions', 'chocs'), 400, 123, 28);
      if (count === 0 && x2 - x1 > 2) {
        const end = 126 + 1.95 * scale;
        arrow([end + scale, 260], [end, 260], [end + scale / 2, 256], rose, 3, 16);
      }
      if (flash) {
        const x = flash.wall ? 64 : 126 + flash.x * scale;
        for (let j = -1; j <= 1; j++) line(x + 8 * j, 221, x + 20 * j, 202 + abs(j) * 3, gold, 3);
      }
    });
  }
  function tap(id, x, y) {
    if (id === 'collisions') {
      if (abs(x) < 400 * unit && abs(y) < 186 * unit) launch(pick);
      return;
    }
    if (id !== 'galois' || travelling() || solved()) return;
    const u = x / unit,
      v = y / unit;
    const [cx, cy] = panels[0];
    const dx = u - cx;
    if (hypot(abs(dx) - 88, v - cy + 12) < 104) return startLoop(dx < 0 ? -1 : 1);
    const [mx, my] = panels[2];
    const to = nodes.findIndex(([a, b]) => abs(u - mx + 220 - a) < 48 && abs(v - my + 160 - b) < 32);
    const at = orders.indexOf(order());
    if (to === (at + 1) % 6) startLoop(at % 2 === 0 ? -1 : 1);
    if (to === (at + 5) % 6) startLoop(at % 2 === 0 ? 1 : -1);
  }
  function route(id, x, y) {
    if (id === 'collisions')
      return [
        [
          [85, 19],
          [-44, 19],
          [-103, 19],
          [-44, 19],
          [85, 19],
        ],
      ];
    const distances = thumbnailNodes.map(([a, b]) => hypot(a - x, b - y));
    const start = distances.indexOf(min(...distances));
    return [Array.from({ length: 7 }, (_, i) => thumbnailNodes[(start + i) % 6])];
  }
  function tick(dt) {
    if (active === 'galois' && travelling()) advanceLoop(dt);
    else if (active === 'collisions' && run) advanceBlocks(dt);
    else return;
    invalidate();
  }
  function update() {
    const status = $('#play-status'),
      score = $('#play-score');
    if (active === 'galois') {
      const busy = travelling();
      const done = solved();
      $('#loopL').disabled = $('#loopR').disabled = busy || done;
      $('#reset').disabled = busy;
      $('#reset').textContent = done ? t('Next target', 'Cible suivante') : t('Reset', 'Recommencer');
      $('#reset').classList.toggle('primary', done);
      const path = (moves.length > 9 ? '… ' : '') + moves.slice(-9).split('').join(' ');
      const labels = order().split('').join('  ');
      status.textContent = done
        ? t('Got it!  ', 'Bravo !  ') + path + ' → ' + labels
        : busy
          ? path
          : path
            ? path + ' → ' + labels
            : t('Pick A or B', 'Choisissez A ou B');
      score.textContent =
        t('Your roots ', 'Vos racines ') +
        labels +
        t('. Target ', '. Cible ') +
        targets[puzzle].split('').join(' ');
    } else {
      for (const button of all('[data-mass]'))
        button.setAttribute('aria-pressed', pick === Number(button.dataset.mass));
      status.textContent = discoveries.every(Boolean)
        ? '3   31   314   3141    →    π'
        : discoveries.map((n) => n || '·').join('   /   ');
      score.textContent = run ? t('Counting…', 'En cours…') : count + t(' collisions', ' chocs');
    }
  }
  function mount() {
    const isRoot = active === 'galois';
    const hint = isRoot
      ? t('Tap a loop to match the target order.', 'Touchez une boucle pour obtenir l’ordre demandé.')
      : t(
          'The little block weighs 1. Choose its opponent.',
          'Le petit bloc pèse 1. Choisissez son adversaire.',
        );
    lab.innerHTML = `<div class="play-nav">
      <button class="pill" data-action="exit">${icon('left')}${t('Board', 'Tableau')}</button>
      <button class="pill" id="play-sound"></button>
      <button class="pill" id="puzzle-why" aria-label="${label(active + 'Notes')}">?</button>
    </div>
    <h2 id="lab-name">${label(active)}</h2>
    <div class="puzzle-hint">${hint}</div>
    <div id="playfield" aria-hidden="true"></div>
    <div class="play-controls puzzle-controls">
      <div class="puzzle-actions">${
        isRoot
          ? `<button class="pill" id="loopL">${t('Loop A', 'Boucle A')}</button>
        <button class="pill" id="loopR">${t('Loop B', 'Boucle B')}</button>
        <button class="pill" id="reset"></button>`
          : masses
              .map((mass, i) => `<button class="pill" data-mass="${i}">${formatMass(mass)}</button>`)
              .join('')
      }
      </div>
      <div role="status"><span id="play-status"></span><span id="play-score" class="sr"></span></div>
    </div>`;
    $('#puzzle-why').onclick = () => openSheet(active + 'Notes');
    if (isRoot) {
      $('#loopL').onclick = () => startLoop(-1);
      $('#loopR').onclick = () => startLoop(1);
      $('#reset').onclick = reset;
    } else
      for (const button of all('[data-mass]')) button.onclick = () => launch(Number(button.dataset.mass));
  }
  function notes(key) {
    if (key === 'galoisNotes')
      return `<p>${t(
        'The gold dot is w. Each loop brings it home and swaps two roots. Try A then B, then reverse the order.',
        'Le point jaune représente w. Après un tour, il revient au départ et deux racines échangent leur place. Essayez A puis B, puis inversez l’ordre.',
      )}</p><p>${t(
        'These swaps generate all six permutations. For this cubic over ℂ(w), they form the Galois group S₃. The two pins are the zeros of its discriminant, 27(4 − w²).',
        'Ces échanges engendrent les six permutations du groupe de Galois S₃ de cette cubique sur ℂ(w). Les repères sont les zéros du discriminant, 27(4 − w²).',
      )}</p><a class="paper" href="https://ou-liu-red-sugar.github.io/en/notes/loop-around-the-hole/" target="_blank" rel="noopener">${t('Cubic monodromy', 'Monodromie de la cubique')} ${icon('link')}</a>`;
    return `<p>${t(
      'Count every elastic collision between the two blocks or with the wall. The clock stretches the rapid bounces so you can see them. Try all four masses in order.',
      'Chaque choc élastique entre les blocs ou contre le mur compte. Le temps se dilate pour rendre les rebonds visibles. Essayez les quatre masses dans l’ordre.',
    )}</p><a class="paper" href="https://doi.org/10.3390/math8040509" target="_blank" rel="noopener">${t('Galperin’s billiards', 'Le billard de Galperin')} ${icon('link')}</a>`;
  }
  return { has, bounds, galois, collisions, tap, route, tick, update, mount, notes };
})();
