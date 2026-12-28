'use strict';

const dust = new Image();
dust.src = 'assets/dust.png';
const slate = $('#slate');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const camera = { x: 0, y: 0, z: 1 };
let width, height, X, Y, dpr, scale, narrow, places, mask;
let mcBack = null;
let hasMoved = false,
  animation = null,
  returnView = null,
  queued = false;
let tool = 'hand',
  color = 'white',
  hover = null,
  space = false;
const pointers = new Map();
let drag = null,
  pinch = null;
let strokes = settings.read('marks', []),
  redoStack = [];
const ink = document.createElement('canvas');
const inkPen = ink.getContext('2d');
const eraseCursor = toolCursor(eraserShape, 16, 16);
const penCursors = Object.fromEntries(
  Object.entries(chalks).map(([name, ink]) => [name, toolCursor((ctx) => penShape(ctx, ink), 3, 29)]),
);
const zoom = () => scale * camera.z;
const toWorld = (x, y) => [(x - width / 2) / zoom() + camera.x, (y - height / 2) / zoom() + camera.y];
function local(id, x, y) {
  const p = places[id];
  const dx = (x - p.x) / p.size,
    dy = (y - p.y) / p.size;
  return [dx * cos(p.angle) + dy * sin(p.angle), dy * cos(p.angle) - dx * sin(p.angle)];
}
// Save the offset from a landmark and the zoom relative to its fitted view.
function landmarkAnchor(view, fromBelow) {
  if (!places || !view) return;
  const { x, y } = view;
  let key;
  if (fromBelow || nearLandmark('forbidden', x, y, 125, 92)) key = 'forbidden';
  else if (nearStory(x, y)) key = 'cities';
  else if (nearLandmark('symmetry', x, y, 104, 65)) key = 'symmetry';
  else return;
  const old = landmarkView(key);
  const folded = narrow;
  return () => {
    const next = landmarkView(key);
    let dx = x - old.x,
      dy = y - old.y;
    if (key === 'cities' && folded !== narrow && view.z > old.z * 1.5) {
      // A close-up follows the same skyline when the route folds into two rows.
      const [rowX, rowY] = cityRows[Number((folded ? dy : dx) > 0)];
      const direction = folded ? -1 : 1;
      const { angle } = places.cities;
      dx += direction * (rowX * cos(angle) - rowY * sin(angle));
      dy += direction * (rowX * sin(angle) + rowY * cos(angle));
    }
    view.x = next.x + dx;
    view.y = next.y + dy;
    view.z = clamp((view.z * next.z) / old.z, 0.19, 4096);
  };
}
function resize() {
  stopChalk();
  // Reflow around the diagram under the camera, including the view saved behind a lab.
  const view = active ? returnView : animation?.target || camera;
  const reflow = landmarkAnchor(underneath ? upperBoard.view : view, underneath && upperBoard.view.z >= 1.75);
  const reflowBack = landmarkAnchor(mcBack);
  const anchor =
    !underneath &&
    !reflow &&
    places &&
    view.z > 1 &&
    stops.find((id) => {
      const [u, v] = local(id, view.x, view.y);
      const [w, h] = sizes[id];
      return abs(u) < w * 0.6 && abs(v) < h * 0.6;
    });
  const previous = anchor && places[anchor];
  width = board.clientWidth;
  height = board.clientHeight;
  dpr = min(2.25, max(devicePixelRatio, 1.5), 4300 / max(width, height));
  ink.width = board.width = round(width * dpr);
  ink.height = board.height = round(height * dpr);
  mask = dust.complete && dust.naturalWidth ? pen.createPattern(dust, 'repeat') : null;
  narrow = width / height < 1.06;
  scale = narrow ? min(width / 802, height / 1120) : min(width / 1420, height / 804);
  X = width / 2 / scale;
  Y = height / 2 / scale;
  const spread = min(X, 900);
  const place = (x, y, size = 1, angle = 0) => ({ x, y, size, angle });
  const rowY = -Y * 0.444;
  const offset = 132;
  places = {
    forbidden: place(-offset, rowY, 0.94, -0.018),
    cities: place(0, Y + (narrow ? 203 : 114), 1, -0.018),
    symmetry: place(offset, rowY),
    quiver: place(-spread * 0.716, -Y * 0.414, 0.94, -0.07),
    torus: place(spread * 0.722, -Y * 0.421, 0.94),
    flow: place(-spread * 0.704, Y * 0.46, 0.93),
    galois: place(spread * 0.728, Y * (height < 470 ? 0.35 : 0.428), min(0.91, height / 470)),
    collisions: place(width < 970 || height < 635 ? 0 : spread * 0.21, -Y * 0.69, 0.84),
    paths: place(8, min(Y * 0.66, Y - 95 / scale - 47), 0.69, -0.033),
    wukong: place(-X - 310, 80, 1.08),
    ranking: place(-X - 310, -370, 0.99),
    auction: place(X + 304, -15, 1.19),
  };
  // In compact landscape, leave the top-right of the board for navigation.
  if (width < 600 && !narrow) places.collisions = place(-X * 0.275, -Y * 0.74, 0.84);
  if (width <= 1050 || height < 690) places.paths = place(0, Y + 406, 0.9, -0.04);
  if (narrow) {
    const k = min(0.98, X / 450, Y / 755);
    const lower = Y > 785 ? 0.4 : height >= 800 ? 0.51 : 0.464;
    const upper = Y > 715 ? 0.466 : 0.438;
    const bandTop = 58 / scale - Y;
    const bandBottom = -Y * upper - 147 * k;
    const above = (bandTop + bandBottom) / 2;
    Object.assign(places, {
      forbidden: place(-offset, above, clamp((bandBottom - bandTop) / 133, 0.82, 1.35), -0.018),
      symmetry: place(offset, above),
      quiver: place(-X * 0.52, -Y * upper, k, -0.07),
      torus: place(X * 0.515, -Y * upper, k),
      flow: place(-X * 0.49, Y * lower, k * 0.96),
      galois: place(X * 0.51, Y * (height < 620 ? 0.425 : lower), k * 0.934),
      collisions: place(0, -max(153, Y * 0.259), min(0.91, k)),
      paths: place(0, Y + 648, 0.94, -0.04),
    });
    // The hexagon's outer rings span -127 to +115 in the drawing's coordinates.
    // Fit them between the signposts and the actual zoom toolbar, including the safe area.
    if (height < 710 && width <= height) {
      const top = mobileLinksY() + 28;
      const bottom = ($('#view').getBoundingClientRect().top - height / 2 - 6) / scale;
      const diagram = places.galois;
      diagram.size = min(diagram.size, max(0.45, (bottom - top) / 242));
      diagram.y = clamp(diagram.y, top + 127 * diagram.size, bottom - 115 * diagram.size);
    }
  }
  reflow?.();
  reflowBack?.();
  if (anchor) {
    const next = places[anchor];
    const ratio = next.size / previous.size;
    view.x = next.x + (view.x - previous.x) * ratio;
    view.y = next.y + (view.y - previous.y) * ratio;
    view.z = clamp(view.z / ratio, 0.19, 4096);
  }
  animation = null;
  Object.assign(camera, mcBack ? landmarkView('symmetry') : active ? labView(active) : view);
  invalidate();
}
function labView(id) {
  const { x, y, size } = places[id];
  if (lab.classList.contains('board-game')) {
    const rect = $('#playfield').getBoundingClientRect();
    const [w, h] = puzzles.has(id) ? puzzles.bounds(id, rect) : sizes[id];
    const k = max(0.1, min(rect.width / w, rect.height / h));
    return {
      x: x + (width / 2 - rect.left - rect.width / 2) / k,
      y: y + (height / 2 - rect.top - rect.height / 2) / k,
      z: k / (scale * size),
    };
  }
  const [w, h] = sizes[id];
  const below = (width <= 790 || height <= 545) && !(height <= 545 && width > height);
  const low = height <= 545 && width > height;
  const right = below ? width : lab.getBoundingClientRect().left;
  const top = low ? 8 : below ? 58 : 84;
  const bottom = below ? lab.getBoundingClientRect().top : height - (low ? 8 : 86);
  const fit = min((right - 24) / w, (bottom - top - 8) / h) * 0.89;
  const z = max(0.2, fit / (scale * size));
  return { x: x + (width - right) / 2 / (scale * z), y: y + (height - top - bottom) / 2 / (scale * z), z };
}
function fly(target) {
  stopChalk();
  clearHover();
  if (reduce.matches) {
    Object.assign(camera, target);
    animation = null;
  } else {
    animation = { start: performance.now(), from: { ...camera }, target };
  }
  invalidate();
}
function landmarkView(key) {
  const { x, y, size } = places[key];
  if (key === 'symmetry') return { x, y, z: max(X / 110, Y / 61) };
  const [w, h] = key === 'cities' ? (narrow ? [730, 765] : [1360, 500]) : [326, 244];
  return { x, y, z: min(width / w, (height * 0.74) / h) / (size * scale) };
}
function openMcKay() {
  selectTool('hand');
  mcBack = { ...camera };
  mckay.open();
  fly(landmarkView('symmetry'));
}
function closeMcKay(back) {
  const previous = mcBack;
  mcBack = null;
  $('#ade').close();
  if (back) {
    fly(active ? labView(active) : previous);
    if (active) lab.querySelector('button').focus({ preventScroll: true });
    else board.focus({ preventScroll: true });
  } else drift();
}
// Drop the focused controls without moving the camera.
function drift() {
  if (mcBack) return closeMcKay(false);
  if (!active) return;
  if (active === 'flow') flow.finish(false);
  if (drag?.kind === 'sketch' || drag?.kind === 'spin') {
    drag.kind = 'pan';
    drag.moved = true;
  }
  if (play.isGame(active)) play.leave();
  lab.classList.remove('board-game');
  active = null;
  lab.hidden = true;
  lab.replaceChildren();
  document.body.classList.remove('playing');
  selectTool('hand');
  updateCursor();
  invalidate();
}
function visit(id) {
  window.boardStats?.open(id);
  restoreBoard();
  if (id === 'wukong') wukong.open(active === 'ranking' ? play.currentChart() : null);
  if (id === 'mckay') return openMcKay();
  if (id === 'forbidden' || id === 'cities') {
    drift();
    hasMoved = true;
    selectTool(id === 'forbidden' ? 'erase' : 'hand');
    fly(landmarkView(id));
    board.focus({ preventScroll: true });
    return;
  }
  if (!active) {
    returnView = { ...camera };
    selectTool('hand');
  }
  if (active === 'flow') flow.finish(false);
  if (play.isGame(active)) play.leave(active === 'ranking' && id === 'wukong');
  active = id;
  document.body.classList.add('playing');
  buildLab();
  fly(labView(id));
  lab.querySelector('button').focus({ preventScroll: true });
  updateCursor();
}
function exitLab(home = false) {
  drift();
  if (home) {
    hasMoved = false;
    game.turn = -0.39;
    game.tilt = 0.51;
  }
  fly(home ? { x: 0, y: 0, z: 1 } : returnView);
  updateCursor();
  board.focus({ preventScroll: true });
}
function zoomTo(factor, x = width / 2, y = height / 2) {
  const model = active === 'wukong' && !mcBack ? labView(active) : null;
  if (!model) drift();
  stopChalk();
  hasMoved = true;
  clearHover();
  animation = null;
  const [pivotX, pivotY] = toWorld(x, y);
  camera.z = model ? clamp(camera.z * factor, model.z, model.z * 4) : clamp(camera.z * factor, 0.19, 4096);
  camera.x = pivotX - (x - width / 2) / zoom();
  camera.y = pivotY - (y - height / 2) / zoom();
  if (model && camera.z === model.z) Object.assign(camera, model);
  invalidate();
}
function hit(x, y) {
  if (underneath) return flowers.at(x, y) ? 'flower' : null;
  if (nearLandmark('symmetry', x, y, 102, camera.z < 2 ? 36 : 58)) return 'mckay';
  if (crossesSecret([x, y], [x, y])) return 'forbidden';
  if (nearStory(x, y)) return nearLandmark('cities', camera.x, camera.y, 140, 150) ? 'about' : 'cities';
  if (nearLandmark('collisions', x, y, 115, 53)) return 'collisions';
  const signpost = signpostAt(x, y);
  if (signpost) return signpost;
  for (const id of stops) {
    const [u, v] = local(id, x, y);
    if (id === 'torus' && abs(u + 194) < 64 && abs(v + 104) < 30) return id;
    if (id === 'quiver' && abs(u) < 148 && abs(v) < 165) return id;
    const [w, h] = sizes[id];
    if (abs(u) < w * 0.53 && abs(v) < h * 0.57) return id;
  }
  return flowers.at(x, y) ? 'flower' : null;
}
function nearLandmark(id, x, y, w, h) {
  const [u, v] = local(id, x, y);
  return abs(u) < w && abs(v) < h;
}
function nearStory(x, y) {
  return narrow ? nearLandmark('cities', x, y, 315, 326) : nearLandmark('cities', x, y, 617, 176);
}
function portalAt(x, y) {
  const { size, angle } = places.quiver;
  let [u, v] = local('quiver', x, y);
  let k = size;
  let id = 'quiver';
  for (let depth = 0; depth < 3; depth++) {
    const [vx, vy] = id === 'quiver' ? vertices[0] : [162, 0];
    const dx = u - vx,
      dy = v - vy;
    if (hypot(dx, dy) > 19) break;
    const ratio = id === 'quiver' ? 0.055 : 0.087;
    k *= ratio;
    if (camera.z * k < 0.47) {
      const focus = clamp(min(width / 449, height / 395) / scale / k, 0.19, 4096);
      if (focus > camera.z * 1.1)
        return {
          target: {
            x: x - ((dx * cos(angle) - dy * sin(angle)) * k) / ratio,
            y: y - ((dy * cos(angle) + dx * sin(angle)) * k) / ratio,
            z: focus,
          },
        };
      break;
    }
    id = id === 'quiver' ? 'paths' : 'quiver';
    u = dx / ratio;
    v = dy / ratio;
  }
  return { id };
}
function visible(x, y, w, h) {
  return abs(x - camera.x) < width / (2 * zoom()) + w && abs(y - camera.y) < height / (2 * zoom()) + h;
}
function renderBackground(now) {
  flowers.render(now);
  if (underneath) return;
  // Smaller writing becomes legible between the old marks as the camera gets closer.
  const depth = max(0, Math.log(camera.z / 2) / Math.log(6));
  for (let layer = Math.floor(depth); layer <= Math.ceil(depth); layer++) {
    const unit = 6 ** -layer;
    const magnification = camera.z * unit;
    const cx = Math.floor(camera.x / (410 * unit)),
      cy = Math.floor(camera.y / (320 * unit));
    const nx = Math.ceil(X / magnification / 410) + 1,
      ny = Math.ceil(Y / magnification / 320) + 1;
    const stride = magnification < 0.32 ? 4 : magnification < 0.64 ? 2 : 1;
    const fade = 1 - abs(depth - layer);
    const opacity = layer ? 0.36 * fade : clamp(camera.z * 1.6 - 0.16, 0, 1) * fade;
    faded(opacity, () => {
      for (let x = cx - nx; x <= cx + nx; x++) {
        if (x % stride) continue;
        for (let y = cy - ny; y <= cy + ny; y++) {
          if (y % stride) continue;
          group(x * 410 * unit, y * 320 * unit, 0, unit, () => ghostCell(x, y));
        }
      }
    });
  }
  seed = 43;
  if (visible(0, 0, X + 120, Y + 80)) {
    marginalia(X, Y);
    heading();
    signposts();
  }
  for (const key of ['cities', 'symmetry']) {
    const { x, y, size, angle } = places[key];
    if (!visible(x, y, 740, 380)) continue;
    seed = 331;
    group(x, y, angle, size, () => {
      if (key === 'cities') story(narrow);
      if (key === 'symmetry' && !mcBack) {
        if (camera.z < 2) mckay.mark();
        else mckay.preview();
      }
    });
  }
}
function renderFigures() {
  for (const id of stops) {
    const { x, y, angle, size } = places[id];
    if (!visible(x, y, 330, 240)) continue;
    seed = 449 + stops.indexOf(id);
    faded(active && active !== id ? (lab.classList.contains('board-game') ? 0.055 : 0.15) : 1, () =>
      group(x, y, angle, size, () => {
        if (active !== id) marginNotes(id);
        if (id === hover && !active) {
          pen.shadowColor = '#c7faf74f';
          pen.shadowBlur = 8;
        }
        if (id === 'quiver' && !active) nestedFigure('quiver', size);
        else artwork[id]();
        pen.shadowBlur = 0;
      }),
    );
  }
}
// Alternate two examples from the same paper inside successively smaller vertices.
function nestedFigure(id, size) {
  const detail = clamp((camera.z * size - 3) / 4, 0, 1);
  const isQuiver = id === 'quiver';
  const [x, y] = isQuiver ? vertices[0] : [162, 0];
  const ratio = isQuiver ? 0.055 : 0.087;
  artwork[id](detail);
  if (!detail) return;
  group(x, y, 0, ratio, () =>
    faded(detail, () => {
      if (isQuiver) {
        formula('xy = yx', 0, 109, 28, 0, 0.95, blue);
        lettering(label('paths'), 0, -134, 31, gold, -0.04);
      }
      nestedFigure(isQuiver ? 'paths' : 'quiver', size * ratio);
    }),
  );
}
// Keep a stroke in the frame where it started. Never rewrite its points on
// resize: undo, redo and saved marks can then share the same transformation.
function inkAnchor(x, y) {
  if (underneath) return null;
  let id;
  if (nearLandmark('symmetry', x, y, 102, 58)) id = 'symmetry';
  else if (nearLandmark('forbidden', x, y, 115, 76)) id = 'forbidden';
  else if (nearStory(x, y)) id = 'cities';
  else if (!signpostAt(x, y)) {
    id = stops.find((key) => {
      const [w, h] = sizes[key];
      return nearLandmark(key, x, y, w * 0.53, h * 0.57);
    });
  }
  if (!id) return null;
  const anchor = { id, ...places[id] };
  if (id === 'cities') {
    const [u, v] = local(id, x, y);
    anchor.row = Number((narrow ? v : u) > 0);
    anchor.folded = narrow;
  }
  return anchor;
}

function alignInk(anchor) {
  const next = places[anchor.id];
  inkPen.translate(next.x, next.y);
  inkPen.rotate(next.angle);
  inkPen.scale(next.size / anchor.size, next.size / anchor.size);
  if (anchor.id === 'cities' && anchor.folded !== narrow) {
    const [x, y] = cityRows[anchor.row];
    inkPen.translate(narrow ? x : -x, narrow ? y : -y);
  }
  inkPen.rotate(-anchor.angle);
  inkPen.translate(-anchor.x, -anchor.y);
}

function drawInk() {
  if (!strokes.length) return;
  inkPen.setTransform(1, 0, 0, 1, 0, 0);
  inkPen.clearRect(0, 0, ink.width, ink.height);
  inkPen.setTransform(pen.getTransform());
  inkPen.lineJoin = inkPen.lineCap = 'round';
  for (const mark of strokes) {
    inkPen.save();
    if (mark.anchor) alignInk(mark.anchor);
    inkPen.globalCompositeOperation = mark.erase ? 'destination-out' : 'source-over';
    inkPen.strokeStyle = mark.color;
    inkPen.lineWidth = mark.width;
    inkPen.beginPath();
    const [x, y] = mark.points[0];
    inkPen.moveTo(x - 0.005 * mark.width, y);
    for (const point of mark.points) inkPen.lineTo(...point);
    inkPen.stroke();
    inkPen.restore();
  }
  pen.save();
  pen.resetTransform();
  pen.drawImage(ink, 0, 0);
  pen.restore();
}
// A stroke can feed the curves that are already on the board.
function chalkRoutes(id, x, y) {
  const nearest = (points) => {
    let best = Infinity,
      index = 0;
    for (const [i, [u, v]] of points.entries()) {
      const distance = hypot(u - x, v - y);
      if (distance < best) {
        best = distance;
        index = i;
      }
    }
    return index;
  };
  switch (id) {
    case 'quiver': {
      const start = nearest(vertices);
      return edges
        .filter((edge, i) => edge.from === start && !game.cuts.has(i))
        .map((edge) => [vertices[start], ...edge.points, vertices[edge.to]]);
    }
    case 'paths': {
      return commutingPaths().map((route) =>
        route.flatMap((i) => {
          const { a, b, mid } = pathArrows[i];
          return arcPoints(a, b, mid);
        }),
      );
    }
    case 'torus':
      return threads().map((uv) => {
        const loop = sample(640, (t) => torusPoint(...uv(t * tau)));
        const start = nearest(loop);
        return [...loop.slice(start), ...loop.slice(1, start + 1)];
      });
    case 'flow':
      return flow.route(x, y);
    case 'galois':
    case 'collisions':
      return puzzles.route(id, x, y);
    default:
      return [];
  }
}
let chalkFrame = 0;
function stopChalk() {
  if (!chalkFrame) return;
  cancelAnimationFrame(chalkFrame);
  chalkFrame = 0;
  $('#spark').remove();
}
function sendChalk(points, tint, destination) {
  if (reduce.matches) return;
  const k = zoom();
  const tracks = [];
  function track(path, delay, minTime, maxTime) {
    const line = new Path2D();
    let length = 0;
    for (const [i, [x, y]] of path.entries()) {
      line.lineTo((x - camera.x) * k, (y - camera.y) * k);
      if (i) length += k * hypot(x - path[i - 1][0], y - path[i - 1][1]);
    }
    if (length < 12) return 0;
    const duration = clamp(length * 2.7, minTime, maxTime);
    tracks.push({ line, length, delay, duration });
    return duration;
  }
  const arrival = track(points, 0, 320, 1600);
  const end = points.at(-1);
  const id = destination || hit(...end);
  if (places[id] && camera.z < 4) {
    const { x, y, angle, size } = places[id];
    const a = size * cos(angle),
      b = size * sin(angle);
    for (const route of chalkRoutes(id, ...local(id, ...end))) {
      const world = route.map(([u, v]) => [x + a * u - b * v, y + b * u + a * v]);
      track([end, ...world], arrival, 680, 3200);
    }
  }
  if (!tracks.length) return;
  // A lightweight overlay keeps the textured board still while the sparks move.
  stopChalk();
  const layer = document.createElement('canvas');
  layer.id = 'spark';
  layer.width = board.width;
  layer.height = board.height;
  board.after(layer);
  const ctx = layer.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.translate(width / 2, height / 2);
  ctx.lineJoin = ctx.lineCap = 'round';
  const glow = tint === white ? gold : tint;
  const start = performance.now();
  function advance(now) {
    ctx.clearRect(-width / 2, -height / 2, width, height);
    let live = false;
    for (const { line, length, delay, duration } of tracks) {
      const age = now - start - delay;
      if (age > duration + 200) continue;
      live = true;
      if (age < 0) continue;
      const head = length * min(age / duration, 1);
      const fade = min(1, (duration + 200 - age) / 200);
      for (const [tail, weight, opacity, color] of [
        [56, 11, 0.2, glow],
        [30, 5, 0.82, glow],
        [3, 7, 1, white],
      ]) {
        ctx.setLineDash([tail, length + tail * 2]);
        ctx.lineDashOffset = tail - head;
        ctx.lineWidth = weight;
        ctx.strokeStyle = color;
        ctx.globalAlpha = opacity * fade;
        ctx.stroke(line);
      }
    }
    if (live && !reduce.matches) chalkFrame = requestAnimationFrame(advance);
    else stopChalk();
  }
  chalkFrame = requestAnimationFrame(advance);
}
function invalidate() {
  if (!queued) requestAnimationFrame(render);
  queued = true;
}
function render(now) {
  queued = false;
  if (animation) {
    const t = clamp((now - animation.start) / 540, 0, 1);
    const ease = t * t * (3 - 2 * t);
    const { target, from } = animation;
    // Interpolate in screen space so a nested vertex stays in view during deep zooms.
    camera.z = from.z * pow(target.z / from.z, ease);
    for (const key of ['x', 'y']) {
      camera[key] =
        target.z > from.z
          ? target[key] + ((from[key] - target[key]) * (1 - ease) * from.z) / camera.z
          : from[key] + ((target[key] - from[key]) * ease * target.z) / camera.z;
    }
    if (t === 1) {
      Object.assign(camera, target);
      animation = null;
    } else invalidate();
  }
  play.tick(now);
  if (active === 'flow') flow.tick(now);
  const k = zoom();
  const dx = width / 2 - camera.x * k,
    dy = height / 2 - camera.y * k;
  slate.style.backgroundPosition = ((dx * 0.25) % 1320) + 'px ' + ((dy * 0.25) % 1320) + 'px';
  $('#scale').textContent = camera.z < 10 ? round(camera.z * 100) + '%' : number(camera.z, 1) + '×';
  pen.resetTransform();
  pen.clearRect(0, 0, board.width, board.height);
  pen.lineCap = pen.lineJoin = 'round';
  pen.setTransform(k * dpr, 0, 0, k * dpr, dx * dpr, dy * dpr);
  const secretView =
    !underneath &&
    !active &&
    !mcBack &&
    camera.z >= 1.75 &&
    nearLandmark('forbidden', camera.x, camera.y, 130, 110);
  const context =
    mcBack || secretView ? 0.14 : lab.classList.contains('board-game') ? 0.095 : active ? 0.17 : 1;
  faded(context, () => renderBackground(now));
  if (!underneath) {
    faded(mcBack || secretView ? 0.14 : 1, renderFigures);
    const { x, y, size, angle } = places.forbidden;
    if (visible(x, y, 115 * size, 76 * size)) {
      seed = 331;
      faded(secretView ? 1 : context, () => group(x, y, angle, size, () => forbiddenMark(drag?.unlock)));
    }
  }
  faded(active || mcBack ? 0.42 : 1, drawInk);
  if (mcBack) mckay.place();
  pen.resetTransform();
  if (mask) {
    pen.globalCompositeOperation = 'destination-in';
    pen.fillStyle = mask;
    pen.fillRect(0, 0, board.width, board.height);
    pen.globalCompositeOperation = 'source-over';
  }
}
function selectTool(id) {
  tool = id;
  for (const el of all('#tray > button[aria-pressed]'))
    el.setAttribute('aria-pressed', el.dataset.action === tool);
  for (const el of all('[data-color]')) el.setAttribute('aria-pressed', el.dataset.color === color);
  updateCursor();
}
function updateHistoryButtons() {
  const drawing = drag?.kind === 'ink';
  $('[data-action="undo"]').disabled = drawing || !strokes.length;
  $('[data-action="redo"]').disabled = drawing || !redoStack.length;
}
function syncInk() {
  stopChalk();
  updateHistoryButtons();
  settings.write(underneath ? 'under-marks' : 'marks', strokes);
  invalidate();
}
function updateCursor() {
  let cursor = 'grab';
  if (active)
    cursor =
      active === 'torus' || active === 'wukong'
        ? 'grab'
        : active === 'flow'
          ? penCursors.gold
          : ['quiver', 'paths'].includes(active) || puzzles.has(active)
            ? 'pointer'
            : 'default';
  else if (!space) {
    if (tool === 'erase' || hover === 'forbidden') cursor = eraseCursor;
    else if (tool === 'draw') cursor = penCursors[color];
    else if (hover) cursor = 'pointer';
  }
  if (['pan', 'diagram', 'spin', 'twist'].includes(drag?.kind)) cursor = 'grabbing';
  board.style.cursor = cursor;
}
function clearHover() {
  $('#hint').hidden = true;
  if (hover) invalidate();
  hover = null;
  updateCursor();
}
function markHover(x, y) {
  const id = tool === 'hand' && !space && !active ? hit(...toWorld(x, y)) : null;
  if (active === 'paths' && tool === 'hand' && !space)
    inspectArrow('paths', ...local('paths', ...toWorld(x, y)), true);
  const hint = $('#hint');
  if (id !== hover) {
    hover = id;
    hint.hidden = !id || id === 'forbidden';

    updateCursor();
    invalidate();
  }
  if (id && id !== 'forbidden') {
    const portal = id === 'quiver' ? portalAt(...toWorld(x, y)) : { id };
    hint.textContent = portal.target ? t('Look inside', 'Voir à l’intérieur') : label(portal.id) + ' ↗';
    hint.style.left = min(width - hint.offsetWidth - 12, x + 15) + 'px';
    hint.style.top = min(height - 38, y + 19) + 'px';
  }
}
function tapFigure(x, y) {
  const id = active || hit(x, y);
  if (!id) return;
  if (id === 'about') return openSheet('about');
  if (id === 'flower') return flowers.change(flowers.at(x, y));
  if (id === 'forbidden') return revealBoard();
  if (id === 'mckay' || id === 'cities') return visit(id);
  const [u, v] = local(id, x, y);
  if (!active) {
    const portal = id === 'quiver' ? portalAt(x, y) : { id };
    if (portal.target) {
      window.boardStats?.milestone('portal');
      hasMoved = true;
      fly(portal.target);
    } else visit(portal.id);
    return;
  }
  if (puzzles.has(id)) return puzzles.tap(id, u, v);
  if (id === 'quiver' || id === 'paths') inspectArrow(id, u, v);
}
function inspectArrow(id, u, v, hoverOnly = false) {
  let best = id === 'paths' ? 28 : 15;
  let index = -1;
  const candidates = id === 'quiver' ? edges : pathArrows;
  candidates.forEach((edge, i) => {
    for (const [a, b] of edge.points || arcPoints(edge.a, edge.b, edge.mid)) {
      const d = hypot(a - u, b - v);
      if (d < best) {
        best = d;
        index = i;
      }
    }
  });
  if (index < 0) return;
  if (id === 'quiver') return toggleEdge(index);
  // Put the pointed arrow on the gold path, whether it starts or ends the product.
  showRelation(index < 3 ? index : (index - 1) % 3, hoverOnly);
}
function pinchInfo() {
  const [[x, y], [a, b]] = pointers.values();
  return { x: (x + a) / 2, y: (y + b) / 2, d: max(1, hypot(x - a, y - b)) };
}
function beginPointer(e) {
  if (e.button !== 0 && e.button !== 1) return;
  if (active && animation) return;
  stopChalk();
  animation = null;
  clearHover();
  const { clientX: x, clientY: y, pointerId: id } = e;
  board.setPointerCapture(id);
  pointers.set(id, [x, y]);
  if (pointers.size > 1) {
    if (drag?.kind === 'ink') strokes.pop();
    drag = null;
    updateHistoryButtons();
    if (active !== 'wukong') drift();
    pinch = pinchInfo();
    invalidate();
    return;
  }
  const point = toWorld(x, y);
  let kind = 'pan';
  const target = hit(...point);
  if (!space && e.button === 0) {
    if (active) {
      if (active === 'wukong') kind = 'diagram';
      const [w, h] = sizes[active];
      if (nearLandmark(active, ...point, w * 0.5, h * 0.5)) {
        if (active === 'torus') kind = 'spin';
        if (active === 'flow') kind = 'sketch';
      }
    } else if (tool !== 'hand') kind = 'ink';
    else if (target === 'torus') kind = 'spin';
    else if (target === 'flower') kind = 'twist';
  }
  drag = { kind, x, y, id, startX: x, startY: y, moved: false };
  if (kind === 'twist') drag.flower = flowers.at(...point);
  if (kind === 'ink') {
    updateHistoryButtons();
    drag.unlock = tool === 'erase' && crossesSecret(point, point);
    strokes.push({
      anchor: inkAnchor(...point),
      points: [point],
      color: chalks[color],
      width: (tool === 'erase' ? 32 : 3.4) / zoom(),
      erase: tool === 'erase',
    });
    invalidate();
  }
  if (kind === 'sketch') flow.begin(...local('flow', ...point));
  updateCursor();
}
board.addEventListener('pointerdown', beginPointer);
board.addEventListener('pointermove', (e) => {
  const { clientX: x, clientY: y, pointerId: id } = e;
  if (!pointers.has(id)) {
    if (e.pointerType === 'mouse') markHover(x, y);
    return;
  }
  pointers.set(id, [x, y]);
  if (pinch && pointers.size === 2) {
    const next = pinchInfo();
    zoomTo(next.d / pinch.d, pinch.x, pinch.y);
    camera.x -= (next.x - pinch.x) / zoom();
    camera.y -= (next.y - pinch.y) / zoom();
    pinch = next;
    invalidate();
    return;
  }
  if (!drag || id !== drag.id) return;
  const dx = x - drag.x,
    dy = y - drag.y;
  if (hypot(x - drag.startX, y - drag.startY) > 5) drag.moved = true;
  if (drag.kind === 'pan' || drag.kind === 'diagram') {
    if (!drag.moved) return;
    if (drag.kind === 'pan') drift();
    camera.x -= dx / zoom();
    camera.y -= dy / zoom();
    if (drag.moved) hasMoved = true;
  } else if (drag.kind === 'ink') {
    const mark = strokes.at(-1),
      next = toWorld(x, y);
    if (mark.erase) drag.unlock ||= crossesSecret(mark.points.at(-1), next);
    mark.points.push(next);
  } else if (drag.kind === 'spin') {
    game.turn += dx * 0.008;
    game.tilt += dy * 0.008;
  } else if (drag.kind === 'sketch') flow.move(...local('flow', ...toWorld(x, y)));
  else if (drag.kind === 'twist' && drag.moved) flowers.twist(drag.flower, dx, dy);
  drag.x = x;
  drag.y = y;
  invalidate();
});
function endPointer(e) {
  if (!pointers.delete(e.pointerId)) return;
  if (pinch) {
    pinch = pointers.size >= 2 ? pinchInfo() : null;
    if (pointers.size === 1) {
      const [[id, [x, y]]] = pointers;
      drag = { kind: active === 'wukong' ? 'diagram' : 'pan', id, x, y, startX: x, startY: y, moved: true };
      updateCursor();
    }
    return;
  }
  if (!drag || e.pointerId !== drag.id) return;
  const { kind, moved, unlock } = drag;
  drag = null;
  if (e.type === 'pointerup' && moved) window.boardStats?.gesture(kind);
  if (kind === 'sketch') {
    if (e.type === 'pointerup') flow.move(...local('flow', ...toWorld(e.clientX, e.clientY)));
    flow.finish(e.type === 'pointerup', moved);
  } else if (kind === 'ink') {
    if (unlock && e.type === 'pointerup') {
      strokes.pop();
      return revealBoard();
    }
    redoStack = [];
    syncInk();
    const mark = strokes.at(-1);
    if (!mark.erase && e.type === 'pointerup') sendChalk(mark.points, mark.color);
  } else if (kind === 'spin' && moved && !active && e.type === 'pointerup') {
    sendChalk([toWorld(e.clientX, e.clientY)], gold, 'torus');
  } else if (!moved && !space && kind !== 'diagram' && e.type === 'pointerup' && e.button === 0) {
    const point = toWorld(e.clientX, e.clientY);
    if (
      active &&
      !puzzles.has(active) &&
      !nearLandmark(active, ...point, ...sizes[active].map((n) => n * 0.53))
    )
      drift();
    tapFigure(...point);
  }
  updateCursor();
}
for (const ev of ['pointercancel', 'pointerup', 'lostpointercapture']) board.addEventListener(ev, endPointer);
// Navigation runs on pointer-up. Consume the touch so its click cannot hit newly mounted controls.
board.addEventListener(
  'touchend',
  (event) => {
    if (event.cancelable) event.preventDefault();
  },
  { passive: false },
);
board.addEventListener('pointerleave', clearHover);
function wheel(e) {
  e.preventDefault();
  const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
  zoomTo(exp(-clamp(dy * (e.ctrlKey ? 0.008 : 0.0015), -0.48, 0.48)), e.clientX, e.clientY);
}
board.addEventListener('wheel', wheel, { passive: false });
$('#symmetry').addEventListener('wheel', wheel, { passive: false });

function invoke(key, el) {
  if (drag?.kind === 'ink') return;
  if (['about', 'contact', 'papers', 'map'].includes(key)) return openSheet(key);
  if (key === 'close') return $('dialog').close();
  if (key === 'copy') return copyAddress(el);
  if (key === 'home') {
    $('dialog').close();
    restoreBoard();
    selectTool('hand');
    exitLab(true);
  }
  if (key === 'restore') restoreBoard();
  if (key === 'exit') exitLab();
  if (key === 'next') visit(stops[(stops.indexOf(active) + 1) % stops.length]);
  if (['hand', 'draw', 'erase'].includes(key)) selectTool(key);
  if (key === 'undo' && strokes.length) {
    redoStack.push(strokes.pop());
    syncInk();
  }
  if (key === 'redo' && redoStack.length) {
    strokes.push(redoStack.pop());
    syncInk();
  }
  if (key === 'plus') zoomTo(1.32);
  if (key === 'minus') zoomTo(1 / 1.32);
  if (key === 'reset') zoomTo(1 / camera.z);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  const data = el.dataset;
  if (data.action) invoke(data.action, el);
  if (data.stop) {
    $('dialog').close();
    visit(data.stop);
  }
  if (data.language) {
    lang = data.language;
    settings.write('language', lang);
    translate();
    window.dispatchEvent(new Event('board-language'));
    if (active) {
      animation = null;
      buildLab();
      Object.assign(camera, labView(active));
    }
    invalidate();
  }
  if (data.color) {
    color = data.color;
    selectTool('draw');
  }
  if (data.do) experimentAction(data.do);
  if (data.relation != null) showRelation(+data.relation);
  if (data.edge != null) toggleEdge(+data.edge);
});
$('dialog').addEventListener('close', () => {
  if (active === 'flow') invalidate();
});
$('dialog').addEventListener('click', (e) => {
  if (e.target === $('dialog')) $('dialog').close();
});
window.addEventListener('keydown', (e) => {
  if ($('dialog[open]') || drag || e.altKey) return;
  const key = e.key.toLowerCase();
  if (e.metaKey || e.ctrlKey) {
    if (key === 'z' && !active) {
      e.preventDefault();
      invoke(e.shiftKey ? 'redo' : 'undo');
    }
    return;
  }
  if (key === 'escape') return active ? exitLab() : underneath ? restoreBoard() : selectTool('hand');
  if (
    key === 'enter' &&
    e.target === board &&
    tool === 'erase' &&
    !underneath &&
    nearLandmark('forbidden', camera.x, camera.y, 120, 120)
  ) {
    e.preventDefault();
    return revealBoard();
  }
  if (active === 'wukong' && ['+', '=', '-', '0'].includes(key)) {
    e.preventDefault();
    zoomTo(key === '0' ? 0 : key === '-' ? 1 / 1.32 : 1.32);
    return;
  }
  if (active && e.target.closest('#lab') && (key !== 'home' || e.target.matches('input'))) return;
  if (active && ['h', 'd', 'e'].includes(key)) drift();
  const keys = {
    m: 'map',
    d: 'draw',
    h: 'hand',
    e: 'erase',
    home: 'home',
    0: 'home',
    '+': 'plus',
    '=': 'plus',
    '-': 'minus',
  };
  if (keys[key]) {
    e.preventDefault();
    invoke(keys[key]);
  }
  if (key === ' ' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    space = true;
    clearHover();
  }
  if (key.startsWith('arrow')) {
    e.preventDefault();
    if (active !== 'wukong') drift();
    stopChalk();
    animation = null;
    hasMoved = true;
    camera.x += (((key === 'arrowright') - (key === 'arrowleft')) * 64) / zoom();
    camera.y += (((key === 'arrowdown') - (key === 'arrowup')) * 64) / zoom();
    invalidate();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') {
    space = false;
    updateCursor();
  }
});
window.addEventListener('blur', () => {
  space = false;
  clearHover();
});
for (const el of all('[data-icon]')) el.outerHTML = icon(el.dataset.icon);
for (const [key, value] of Object.entries(chalks)) {
  const swatch = document.createElement('button');
  swatch.dataset.color = key;
  swatch.style.setProperty('--color', value);
  $('#colors').append(swatch);
}
selectTool(tool);
translate();
resize();
// Old saves contain only world coordinates. Infer their frame once, using
// the first layout available. Explicit null anchors stay on the free board.
for (const mark of strokes) {
  if (mark.anchor === undefined) mark.anchor = inkAnchor(...mark.points[0]);
}
syncInk();
window.addEventListener('resize', resize);
new ResizeObserver(() => {
  if (!active || mcBack) return;
  const view = labView(active);
  if (animation) animation.target = view;
  else Object.assign(camera, view);
  invalidate();
}).observe(lab);
dust.onload = () => {
  mask = pen.createPattern(dust, 'repeat');
  invalidate();
};
Promise.all(['575 86px Hand', '400 25px Chalk', '500 15px Sans'].map((font) => document.fonts.load(font)))
  .then(invalidate)
  .catch(invalidate);
