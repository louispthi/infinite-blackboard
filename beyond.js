'use strict';

// Follow a second spinning arm from the tip of the first one.
const flowers = (() => {
  const edits = new Map();
  const pairs = [
    [3, 8],
    [4, 9],
    [3, 7],
    [5, 12],
    [5, 8],
    [2, 7],
    [7, 12],
    [5, 11],
  ];
  const colors = [mint, rose, gold, blue];
  let visibleFlowers = [];
  let turning = null;
  function position(spec, angle, ratio, phase) {
    const [p, q] = pairs[spec.pair];
    return [
      (cos(p * angle) + ratio * cos(phase - q * angle)) / (1 + ratio),
      (sin(p * angle) + ratio * sin(phase - q * angle)) / (1 + ratio),
    ];
  }
  function chords(spec, phase) {
    const n = round(120 * spec.ratio) + 24,
      k = spec.pair + 2;
    const circle = sample(n, (v) => [210 * cos(phase + tau * v), 210 * sin(phase + tau * v)]);
    const c = colors[spec.color];
    faded(0.75, () => trace(circle, white, 2));
    for (let i = 0; i < n; i++) {
      const b = (k * i) % n;
      faded(0.73, () => line(...circle[i], ...circle[b], c, 1.55, 0.64));
      dot(...circle[i], 2.6, white);
    }
    lettering('x ↦ ' + k + 'x   (mod ' + n + ')', 0, 251, 30, c, -0.046);
  }
  function flower(spec, phase, large) {
    const [p, q] = pairs[spec.pair];
    const c = colors[spec.color];
    const r = spec.ratio;
    const layers = large ? 15 : 4;
    for (let i = 0; i < layers; i++) {
      const v = i / (layers - 1);
      const ratio = r * (0.5 + v * 0.5);
      const col = i === 0 ? gold : i === layers - 1 ? white : c;
      const path = sample((large ? 50 : 23) * q, (t) => {
        const [x, y] = position(spec, t * tau, ratio, phase + (v - 1) * 0.77);
        return [x * 211, y * 211];
      });
      faded(i === 0 || i === layers - 1 ? 0.92 : 0.26 + 0.36 * v, () =>
        trace(path, col, large ? 1.38 : 1.9, 0.57),
      );
    }
    if (!large) return;
    faded(0.46, () => dash(() => ring(0, 0, 225, c, 1.2)));
    const arm = 0.84 + phase * 0.24;
    const radius = 211 / (1 + r);
    const x = radius * cos(p * arm),
      y = radius * sin(p * arm);
    const [u, v] = position(spec, arm, r, phase);
    faded(0.6, () => {
      dash(() => ring(x, y, r * radius, blue, 1.3));
      line(0, 0, x, y, blue, 1.6);
      line(x, y, 211 * u, 211 * v, white, 1.8);
    });
    dot(x, y, 4, blue);
    dot(0, 0, 4, white);
    dot(211 * u, 211 * v, 6, gold);
    ring(211 * u, 211 * v, 10, gold, 1.3);
    group(0, -260, -0.035, 1, () => {
      formula('z(t) = e', -74, 0, 26, 0, 0.91);
      formula('ipt', -17, -13, 17, 0, 0.91);
      formula('+ r e', 28, 0, 26, 0, 0.91);
      formula('i(φ−qt)', 95, -13, 17, 0, 0.91);
    });
    lettering('p = ' + p + '     q = ' + q + '     r = ' + number(r, 2), 0, 257, 25, c, 0.02);
  }
  function render(now) {
    visibleFlowers = [];
    // Adjacent scales cross-fade as further patterns come into view.
    const level = Math.log(camera.z) / Math.log(5);
    for (let layer = Math.floor(level); layer <= Math.ceil(level); layer++) {
      const unit = 5 ** -layer;
      const k = camera.z * unit;
      const opacity = clamp(1 - abs(level - layer) * 1.24, 0, 1);
      if (!opacity) continue;
      const step = 820 * unit;
      const left = Math.floor((camera.x - X / camera.z) / step);
      const right = Math.ceil((camera.x + X / camera.z) / step);
      const top = Math.floor((camera.y - Y / camera.z) / step);
      const bottom = Math.ceil((camera.y + Y / camera.z) / step);
      for (let col = left; col <= right; col++)
        for (let row = top; row <= bottom; row++) {
          const center = col === 0 && row === 0 && layer === 0;
          seed =
            (Math.imul(col, 73856093) ^ Math.imul(row, 19349663) ^ Math.imul(layer, 83492791) ^ 43871) >>> 0;
          const key = [underneath, layer, col, row].join('/');
          const x = center ? 0 : (col + (random() - 0.5) * 0.29) * step;
          const y = center ? 0 : (row + (random() - 0.5) * 0.29) * step;
          const size =
            unit * (center ? clamp((Y - 88 / scale) / 291, 0.62, min(1.32, X / 305)) : 0.55 + random() * 0.4);
          if (!visible(x, y, 300 * size, 300 * size)) continue;
          if (!underneath && abs(x) < X + 710 + size * 280 && abs(y) < Y + 680 + size * 280) continue;
          const spec = edits.get(key) || {
            pair: center ? 0 : Math.floor(random() * pairs.length),
            color: center ? 0 : Math.floor(random() * colors.length),
            ratio: center ? 0.69 : 0.38 + random() * 0.52,
            phase: center ? 0.21 : random() * tau,
          };
          const moving = turning?.key === key && !reduce.matches;
          let phase = spec.phase;
          if (moving) {
            const age = clamp((now - turning.start) / 1750, 0, 1);
            phase -= (1 - age) ** 3 * 4.6;
            if (age < 1) invalidate();
            else turning = null;
          }
          const large = underneath && (k * size) / unit > 0.6;
          const alpha = opacity * (underneath ? 1 : 0.54);
          if (opacity > 0.36) visibleFlowers.push({ x, y, key, size, spec });
          seed = 173;
          group(x, y, 0, size, () =>
            faded(alpha, () => {
              if (underneath) flower(spec, phase, large);
              else chords(spec, phase);
              if (center && !edits.has(key)) {
                lettering(t('spin me', 'tourne-moi'), -216, 185, 28, gold, -0.14);
                arrow([-234, 161], [-238, 93], [-269, 126], gold, 1.7, 10);
              }
            }),
          );
        }
    }
  }
  function at(x, y) {
    return visibleFlowers.find((f) => hypot(x - f.x, y - f.y) < 221 * f.size);
  }
  function twist(f, dx, dy) {
    turning = null;
    const spec = f.spec;
    spec.phase += dx * 0.036;
    spec.ratio = clamp(spec.ratio + dy * 0.003, 0.12, 1.3);
    edits.set(f.key, spec);
    invalidate();
  }
  function change(f) {
    f.spec.pair = (f.spec.pair + 1) % pairs.length;
    f.spec.color = (f.spec.color + 1) % colors.length;
    f.spec.phase += 4.6;
    edits.set(f.key, f.spec);
    turning = { key: f.key, start: performance.now() };
    invalidate();
  }
  function thumbnail() {
    flower({ pair: 0, color: 0, ratio: 0.7 }, 0.1, false);
  }
  return { render, at, twist, change, thumbnail };
})();

let underneath = false;
let upperBoard;
let lowerInk = null;
const relationY = 44;
function forbiddenMark(erased = false) {
  lettering(t('Do not erase', 'Ne pas effacer'), 0, -45, 31, gold, -0.052, 550);
  for (const [i, x] of [-82, 0, 82].entries()) {
    ring(x, 6, 13, white, 1.9);
    lettering(String(i + 1), x, 6, 24, white, -0.06, 600);
    if (i === 2) break;
    arrow([x + 16, 6], [x + 66, 6], [x + 40, 4], white, 2, 10);
    lettering(i === 0 ? 'a' : 'b', x + 41, -10, 25, blue, 0.06, 560);
  }
  if (!erased) {
    lettering('ba = 0', 0, relationY, 30, rose, -0.055, 600);
    dash(() => {
      trace(arcPoints([-78, 22], [-41, 46], [-70, 42]), rose, 1.6);
      trace(arcPoints([41, 46], [78, 22], [70, 42]), rose, 1.6);
    });
  } else {
    faded(0.75, () => ring(0, relationY, 20, mint));
    group(0, relationY, 0, 0.095, flowers.thumbnail);
  }
}
function crossesSecret(a, b) {
  if (underneath) return false;
  const [x, y] = local('forbidden', ...a);
  const [u, v] = local('forbidden', ...b);
  // Include the brush radius even when the whole graph fits under a finger.
  const pad = min(20, 16 / (zoom() * places.forbidden.size));
  const radius = 37 + pad,
    vertical = radius / (13 + pad);
  const dx = u - x,
    dy = (v - y) * vertical;
  const t = clamp(-(x * dx + (y - relationY) * vertical * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return hypot(x + t * dx, (y - relationY) * vertical + t * dy) < radius;
}
function revealBoard() {
  window.boardStats?.milestone('secret');
  stopChalk();
  const { x, y, size, angle } = places.forbidden;
  const cx = width / 2 + (x - relationY * size * sin(angle) - camera.x) * zoom();
  const cy = height / 2 + (y + relationY * size * cos(angle) - camera.y) * zoom();
  upperBoard = { strokes, redoStack, view: { ...camera } };
  lowerInk ??= { strokes: settings.read('under-marks', []), redoStack: [] };
  ({ strokes, redoStack } = lowerInk);
  underneath = true;
  animation = null;
  document.body.classList.add('beneath');
  $('#restore').hidden = false;
  selectTool('hand');
  Object.assign(camera, { x: 0, y: 0, z: 1 });
  if (!reduce.matches) {
    const old = document.createElement('canvas');
    old.width = board.width;
    old.height = board.height;
    old.id = 'peel';
    old.getContext('2d').drawImage(board, 0, 0);
    old.style.backgroundPosition = slate.style.backgroundPosition;
    board.after(old);
    const start = performance.now();
    const stop = hypot(width, height);
    function wipe(now) {
      if (!old.isConnected) return;
      const time = clamp((now - start) / 950, 0, 1);
      const radius = stop * time * time;
      const mask =
        'radial-gradient(circle at ' +
        cx +
        'px ' +
        cy +
        'px,transparent ' +
        radius +
        'px,black ' +
        (radius + 34) +
        'px)';
      old.style.maskImage = mask;
      old.style.webkitMaskImage = mask;
      if (time < 1) requestAnimationFrame(wipe);
      else old.remove();
    }
    requestAnimationFrame(wipe);
  }
  syncInk();
  board.focus({ preventScroll: true });
}
function restoreBoard() {
  if (!underneath) return;
  stopChalk();
  $('#peel')?.remove();
  lowerInk = { strokes, redoStack };
  ({ strokes, redoStack } = upperBoard);
  underneath = false;
  document.body.classList.remove('beneath');
  $('#restore').hidden = true;
  Object.assign(camera, upperBoard.view);
  upperBoard = null;
  selectTool('hand');
  clearHover();
  syncInk();
  board.focus({ preventScroll: true });
}
