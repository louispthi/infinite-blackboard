'use strict';

const white = '#f7f5e9',
  blue = '#8dd8fb',
  gold = '#ffdc75',
  rose = '#ff9893',
  mint = '#90dfc2';
const chalks = { white, gold, blue, rose };
const tau = Math.PI * 2;
const { sin, cos, exp, pow, abs, hypot, min, max, round } = Math;
const clamp = (x, low, high) => max(low, min(high, x));
const stops = ['quiver', 'paths', 'torus', 'flow', 'wukong', 'ranking', 'auction', 'galois', 'collisions'];
const sizes = {
  quiver: [327, 289],
  paths: [384, 195],
  torus: [390, 301],
  flow: [444, 318],
  wukong: [408, 410],
  ranking: [478, 278],
  auction: [452, 330],
  galois: [355, 284],
  collisions: [240, 112],
};
const board = $('#board');
let pen = board.getContext('2d');
let seed = 1;
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}
function group(x, y, angle, scale, draw) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.scale(scale, scale);
  draw();
  pen.restore();
}
function faded(alpha, draw) {
  const before = pen.globalAlpha;
  pen.globalAlpha *= alpha;
  draw();
  pen.globalAlpha = before;
}
function lettering(str, x, y, size, color = white, angle = 0, weight = 470, face = 'Hand', align = 'center') {
  group(x, y, angle, 1, () => {
    pen.fillStyle = color;
    pen.font = weight + ' ' + size + 'px ' + face + ', "Times New Roman", serif';
    pen.textAlign = align;
    pen.textBaseline = 'middle';
    pen.fillText(str, 0, 0);
  });
}
// Noise belongs to a mark, never to the frame. Lines stay still while panning.
function trace(points, col = white, width = 2, jitter = 0.45) {
  pen.beginPath();
  for (const [x, y] of points) {
    pen.lineTo(x + (random() - 0.5) * jitter * 2, y + (random() - 0.5) * jitter * 2);
  }
  pen.lineWidth = width;
  pen.strokeStyle = col;
  pen.stroke();
}
function sample(n, f) {
  return Array.from({ length: n + 1 }, (_, i) => f(i / n));
}
function line(x1, y1, x2, y2, c = white, w = 1.8, rough = 0.6) {
  const n = max(2, round(hypot(x2 - x1, y2 - y1) / 6));
  const bend = (random() - 0.5) * min(4, n * 0.2);
  trace(
    sample(n, (u) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + bend * sin(Math.PI * u)]),
    c,
    w,
    rough,
  );
}
function ring(x, y, r, c = white, w = 2) {
  trace(
    sample(42, (u) => [x + r * cos(u * tau), y + r * sin(u * tau) * 1.015]),
    c,
    w,
    0.74,
  );
}
function dot(x, y, r, c = white) {
  pen.fillStyle = c;
  pen.beginPath();
  pen.arc(x, y, r, 0, tau);
  pen.fill();
}
function tip(x, y, angle, c = white, size = 11, w = 2) {
  for (const side of [-0.48, 0.48])
    line(x, y, x - size * cos(angle + side), y - size * sin(angle + side), c, w, 0.38);
}
function arcPoints(a, b, m, n = 40) {
  return sample(n, (u) => [0, 1].map((k) => a[k] * (1 - u) ** 2 + 2 * m[k] * u * (1 - u) + b[k] * u * u));
}
function arrow(a, b, m, c = white, w = 1.9, head = 11) {
  trace(arcPoints(a, b, m), c, w, 0.6);
  tip(...b, Math.atan2(b[1] - m[1], b[0] - m[0]), c, head, w);
}
function underline(x, y, width, color = gold) {
  for (let i = 0; i < 6; i++) {
    const a = [x + random() * 10, y + random() * 4],
      b = [x + width * (0.87 + random() * 0.14), y + random() * 5 - 4];
    const m = [x + width * 0.48, y - 5 - random() * 6];
    faded(0.55, () => trace(arcPoints(a, b, m, 72), color, 1.1 + random() * 1.6, 0.82));
  }
}
function formula(s, x, y, size = 24, angle = 0, opacity = 0.6, c = white) {
  faded(opacity, () => lettering(s, x, y, size, c, angle, 400, 'Chalk'));
}
function axes(x0, y0, x1, y1, c = white) {
  line(x0 - 6, y0, x1, y0, c);
  tip(x1, y0, 0, c);
  line(x0, y0 + 5, x0, y1, c);
  tip(x0, y1, -Math.PI / 2, c);
}
function dash(draw) {
  pen.setLineDash([6, 6]);
  draw();
  pen.setLineDash([]);
}

const vertices = Array.from({ length: 5 }, (_, i) => {
  const a = (-0.045 - i / 5) * tau;
  return [118 * cos(a), 116 * sin(a)];
});
const edges = vertices.flatMap(([x, y], i) =>
  [1, 1, 3].map((step, index) => {
    const to = (i + step) % 5;
    const [tx, ty] = vertices[to];
    const d = hypot(tx - x, ty - y),
      ux = (tx - x) / d,
      uy = (ty - y) / d;
    const offset = [37, -13, 4][index];
    const mid = [(tx + x) / 2 - uy * offset, (ty + y) / 2 + ux * offset];
    const shorten = ([px, py]) => {
      const ratio = 19 / hypot(mid[0] - px, mid[1] - py);
      return [px + (mid[0] - px) * ratio, py + (mid[1] - py) * ratio];
    };
    const a = shorten([x, y]),
      b = shorten([tx, ty]);
    return { from: i, to, index, a, b, mid, points: arcPoints(a, b, mid) };
  }),
);
function quiver(detail = 0) {
  for (const [idx, edge] of edges.entries()) {
    const { index, a, b, mid, points } = edge;
    const cut = game.cuts.has(idx);
    const color = cut ? rose : [white, white, blue][index];
    faded(cut ? 0.5 : 0.94, () => {
      const draw = () => arrow(a, b, mid, color, cut ? 1.6 : 2.1, 11);
      if (cut) dash(draw);
      else draw();
    });
    if (cut) {
      const [x, y] = points[20];
      line(x - 5, y - 6, x + 5, y + 6, rose, 2.4);
      line(x - 6, y + 6, x + 6, y - 6, rose, 2.4);
    }
  }
  vertices.forEach(([x, y], i) => {
    ring(x, y, 17, white, 2.3);
    faded(0.54, () => ring(x + 1, y - 1, 17.3, white, 1));
    faded(i === 0 ? 1 - detail : 1, () => lettering(String(i), x, y, 27, gold, -0.05, 600));
  });
  if (active !== 'quiver') {
    formula('x₁', -104, -78, 20, -0.16, 0.93);
    formula('x₂', -69, -46, 19, -0.16, 0.86);
    formula('x₃', 39, -68, 21, 0.08, 0.96, blue);
  }
}
const pathArrows = [];
for (let side = 0; side < 2; side++) {
  for (let row = -1; row <= 1; row++) {
    const x = 162 * (side - 1);
    pathArrows.push({
      a: [x + 17, 10 * row],
      b: [x + 144, 10 * row],
      mid: [x + 80, 99 * row],
      x: x + 80,
      y: row * 54,
    });
  }
}
function paths(detail = 0) {
  const routes = active === 'paths' ? commutingPaths() : null;
  for (const [i, { a, b, mid, x, y }] of pathArrows.entries()) {
    const route = routes?.findIndex((pair) => pair.includes(i));
    const color = routes ? [gold, blue][route] || white : [blue, white, rose][i % 3];
    faded(route === -1 ? 0.38 : 1, () => {
      arrow(a, b, mid, color, route >= 0 ? 3.5 : 2, 12);
      lettering('xyz'[i % 3], x, y - 15, 25, color, 0.04);
    });
  }
  for (let i = 0; i < 3; i++) {
    ring((i - 1) * 162, 0, 18);
    if (i !== 1) faded(i === 2 ? 1 - detail : 1, () => lettering(String(i + 1), (i - 1) * 162, 0, 28, gold));
  }
  lettering('2', 0, 0, 28, gold);
}
function torusPoint(u, v) {
  const { tilt, turn } = game;
  const r = 118 + 49 * cos(v);
  const x = r * cos(u),
    y = r * sin(u) * sin(tilt) + 49 * sin(v) * cos(tilt);
  return [x * cos(turn) - y * sin(turn), x * sin(turn) + y * cos(turn)];
}
function threads() {
  const { p, q } = game;
  const d = gcd(p, q);
  return Array.from({ length: d }, (_, k) => (a) => [(p * a) / d, (q * a) / d + (tau * k) / p]);
}
function torus() {
  const { tilt } = game;
  // Orthographic projection. Surface normals separate the front and back of the mesh.
  function front(u, v) {
    return sin(v) * sin(tilt) - cos(v) * sin(u) * cos(tilt) > 0;
  }
  function strand(steps, uv, color, weight, back, thread = false) {
    let chunk = [];
    for (let i = 0; i <= steps; i++) {
      const [u, v] = uv((i * tau) / steps);
      const point = torusPoint(u, v);
      chunk.push(point);
      if (i === steps || front(u, v) === back) {
        if (chunk.length > 1) trace(chunk, color, weight, 0.49);
        chunk = [];
        if (thread && i % 4 === 0 && back) dot(...point, 0.88, color);
      }
    }
  }
  for (const back of [true, false]) {
    faded(back ? 0.26 : 0.87, () => {
      for (let i = 0; i < 44; i++) strand(58, (v) => [(tau * i) / 44, v], blue, 1.5, back);
      for (let i = 0; i < 21; i++) strand(148, (u) => [u, (tau * i) / 21], blue, 1.36, back);
    });
  }
  for (const [k, uv] of threads().entries()) {
    const color = [gold, rose, white, mint, blue][k % 5];
    faded(0.35, () => strand(640, uv, color, 1.9, true, true));
    strand(640, uv, color, 3.4, false);
  }
}
const artwork = {
  quiver,
  paths,
  flow: () => flow.draw(),
  wukong: () => wukong.draw(),
  ranking: () => play.ranking(),
  auction: () => play.auction(),
  torus,
  galois: () => puzzles.galois(),
  collisions: () => puzzles.collisions(),
};
function thumbnail(canvas, id) {
  const mainPen = pen;
  pen = canvas.getContext('2d');
  pen.lineJoin = pen.lineCap = 'round';
  if (id === 'mckay') group(84, 55, -0.05, 1.16, mckay.emblem);
  else if (id === 'cities') group(84, 65, 0, 0.133, story);
  else if (id === 'forbidden') group(84, 55, 0, 0.83, () => forbiddenMark());
  else group(84, 55, 0, min(160 / sizes[id][0], 104 / sizes[id][1]), artwork[id]);
  pen = mainPen;
}
function heading() {
  group(0, -25, -0.026, 1, () => {
    lettering('Louis-Philippe Thibault', 0, -43, 86, white, 0, 575);
    underline(-333, 17, 674);
    faded(0.81, () => trace(arcPoints([-260, 24], [277, 15], [-125, 12]), gold, 1.65));
    const role = t('Engineering Manager, Applied ML at ', 'Gestionnaire en ingénierie chez ');
    const roleY = lang === 'fr' ? 53 : 64;
    pen.font = '480 37px Hand';
    const left = pen.measureText(role).width;
    const right = pen.measureText('Shopify').width;
    lettering(role, -right / 2, roleY, 37, white, 0.004, 480);
    lettering('Shopify', left / 2 + 1, roleY, 37, gold, -0.01, 530);
    if (lang === 'fr') {
      lettering('Apprentissage automatique appliqué', 0, 91, 33, white, 0.008, 450);
      lettering('Doctorat en mathématiques', 0, 128, 33, white, 0.008, 450);
    } else lettering('PhD in Mathematics', 0, 110, 33, white, 0.008, 450);
    // The quick strokes beside the signature.
    line(-351, -59, -378, -66, gold, 3);
    line(-341, -76, -360, -96, gold, 3.3);
    line(-323, -92, -327, -112, gold, 3);
  });
  if (!hasMoved && (!narrow || mobileLinksY() > 195)) {
    faded(0.88, () => {
      lettering(t('drag to explore', 'glissez pour explorer'), -11, 164, narrow ? 31 : 26, gold, -0.038);
      const dx = (lang === 'fr' ? 19 : 0) + (narrow ? 19 : 0);
      arrow([82 + dx, 155], [138 + dx, 129], [123 + dx, 165], gold, 1.9, 12);
    });
  }
}
function marginNotes(id) {
  switch (id) {
    case 'quiver':
      lettering('G = ⅕ (1, 1, 3)', -30, 155, 29, white, -0.06);
      arrow([72, 157], [96, 101], [108, 147], gold, 1.85);
      break;
    case 'torus':
      lettering(t('spin me', 'tourne-moi'), -194, -104, 28, gold, -0.13);
      arrow([-170, -76], [-126, -37], [-124, -78], gold, 2.1);
      formula('T² = S¹ × S¹', 28, 144, 24, -0.06, 0.86);
      break;
    case 'flow':
      lettering(label('flow'), -26, -125, 32, gold, -0.09, 540);
      arrow([66, -119], [136, -83], [115, -126], gold, 1.8, 11);
      formula('vₜ(x) = E[Ẋₜ | Xₜ = x]', -3, 132, 23, 0.04, 0.87);
      break;
    case 'galois':
      if (height >= (narrow ? 710 : 646)) formula('z³ − 3z = w', 8, 145, 26, 0.03, 0.9);
      break;
    case 'paths':
      if (camera.z < 0.87 || hasMoved) formula('xy = yx     yz = zy     zx = xz', 0, 97, 22, -0.025, 0.88);
      break;
    case 'wukong':
      lettering('Wukong', 0, -228, 41, gold, -0.038, 580);
      break;
    case 'ranking':
    case 'auction':
      lettering(label(id), 0, -128, 35, id === 'ranking' ? blue : rose, -0.05, 570);
      break;
  }
}
function commutative() {
  for (const [i, str] of ['A', 'B', 'C', 'D'].entries())
    lettering(str, (i % 2) * 116 - 58, i > 1 ? 45 : -45, 26);
  for (const sign of [-1, 1]) {
    arrow([-40, sign * 45], [40, sign * 45], [2, sign * 48], white, 1.7);
    arrow([sign * 58, -27], [sign * 58, 24], [sign * 56, -5], white, 1.7);
  }
  dash(() => arrow([-40, -33], [39, 32], [0, -2], blue, 1.6));
  lettering('f', 0, -64, 21);
  lettering('g', -76, 0, 22);
}
function mobileLinksY() {
  if (Y > 785 && height >= 800) return Y * 0.635;
  const topOfCurve = places.flow.y - 140 * places.flow.size;
  return min(165, (105 + topOfCurve) / 2);
}
const wideSignpostArrows = {
  wukong: [
    [-300, 236],
    [-348, 261],
    [-337, 232],
  ],
  auction: [
    [298, 227],
    [347, 252],
    [344, 226],
  ],
};
const wideSignpostCurves = Object.entries(wideSignpostArrows).map(([id, points]) => [
  id,
  arcPoints(...points),
]);
function signpostAt(x, y) {
  if (narrow) {
    if (abs(abs(x) - 162) < 130 && abs(y - mobileLinksY()) < 28) return x < 0 ? 'wukong' : 'auction';
    return null;
  }
  if (abs(abs(x) - 258) < 95 && abs(y - 222) < 27) return x < 0 ? 'wukong' : 'auction';
  if (y < 216 || y > 274) return null;
  return wideSignpostCurves.find(([, path]) => path.some(([u, v]) => hypot(u - x, v - y) < 12))?.[0];
}
function signposts() {
  const inset = narrow ? 66 : 188;
  const y = narrow ? mobileLinksY() : 222;
  group(-inset, y, -0.05, narrow ? 1.28 : 1, () => {
    for (const sign of [-1, 1]) {
      const x = sign * 10;
      const c = sign < 0 ? mint : blue;
      trace(
        [
          [0, -16],
          [x, -10],
          [x, 10],
          [0, 16],
        ],
        c,
        1.7,
      );
      dot(x, 0, 4.2, c);
    }
    dot(0, -16, 3, gold);
    dot(0, 16, 3, gold);
  });
  group(inset, y, 0.17, narrow ? 1.22 : 1, () => {
    trace(
      [
        [-9, -2],
        [0, 19],
        [9, -2],
        [-9, -2],
      ],
      gold,
      1.9,
    );
    trace(
      sample(20, (t) => [-11 * cos(t * Math.PI), -3 - 13 * sin(t * Math.PI)]),
      rose,
      2.6,
    );
    line(-7, 1, 3, 9, gold, 1.4);
    line(-4, 9, 6, 1, gold, 1.4);
  });
  if (narrow) {
    const textSize = Y > 715 ? 34 : 28;
    lettering(t('← ranking', '← classement'), -186, y, textSize, blue, -0.05);
    lettering(t('auctions →', 'enchères →'), 186, y, textSize, rose, 0.03);
    return;
  }
  faded(0.88, () => {
    lettering(t('ranking', 'classement'), -263, y, 26, blue, 0.045);
    arrow(...wideSignpostArrows.wukong, blue, 1.8, 11);
    lettering(t('auctions', 'enchères'), 256, y, 26, rose, -0.075);
    arrow(...wideSignpostArrows.auction, rose, 1.8, 11);
  });
}
const cityRows = [
  [312, -150],
  [-312, 158],
];
function story(compact = false) {
  // Fold the route onto two lines on narrow boards.
  function row(second, draw) {
    if (compact) group(...cityRows[Number(second)], 0, 1, draw);
    else draw();
  }
  // A line from the mountain, past the CN Tower and the wharves, back home.
  const mountain = (x, y) => {
    trace(
      sample(68, (t) => [
        x + t * 238,
        y - 7 - 42 * exp(-((t - 0.4) ** 2) / 0.046) - 18 * exp(-((t - 0.7) ** 2) / 0.022),
      ]),
      mint,
      2,
      0.95,
    );
    line(x + 95, y - 46, x + 95, y - 77);
    line(x + 87, y - 68, x + 103, y - 68);
    for (let i = 0; i < 12; i++) {
      const pos = x + 119 + i * 9,
        h = 10 + random() * 25;
      trace(
        [
          [pos, y],
          [pos, y - h],
          [pos + 9, y - h],
          [pos + 9, y],
        ],
        white,
        1.3,
        0.3,
      );
    }
  };
  row(false, () => mountain(-590, -38));
  row(true, () => mountain(339, -38));
  const skyline = [
    [-256, -38],
    [-237, -38],
    [-237, -66],
    [-207, -66],
    [-207, -88],
    [-177, -88],
    [-177, -38],
    [-153, -38],
    [-146, -116],
    [-154, -125],
    [-140, -131],
    [-138, -173],
    [-135, -131],
    [-121, -125],
    [-129, -116],
    [-122, -38],
    [-92, -38],
    [-92, -78],
    [-64, -78],
    [-64, -38],
  ];
  row(false, () => trace(skyline, blue, 2.2, 0.72));
  row(true, () => {
    for (let i = 0; i < 5; i++) {
      const x = 74 + i * 39,
        y = -36,
        h = 45 + random() * 36;
      const c = [rose, white, blue, gold, white][i];
      trace(
        [
          [x, y],
          [x, y - h],
          [x + 19, y - h - 19],
          [x + 38, y - h],
          [x + 38, y],
          [x, y],
        ],
        c,
        2,
      );
      for (let j = 1; j <= 3; j++)
        for (let k = 1; k <= 3; k++) line(x + j * 9, y - 12 * k, x + j * 9, y - 12 * k - 5, c, 3);
      line(x + 6, y, x + 6, y + 11);
      line(x + 32, y, x + 32, y + 11);
    }
  });
  for (const [x, city, affiliation] of [
    [-470, 'Montréal', 'Université de Montréal'],
    [-155, 'Toronto', 'University of Toronto'],
    [163, 'Trondheim', 'NTNU'],
    [462, 'Montréal', 'Bell → Shopify'],
  ]) {
    row(x > 0, () => {
      lettering(city, x, 12, 43, white, -0.045, 560);
      lettering(affiliation, x, 65, 26, blue);
      if (x < 455 && !(compact && x === -155))
        arrow([x + 91, 12], [x + 207, 9], [x + 126, -6], gold, 2.1, 14);
    });
  }
  if (compact) dash(() => arrow([266, -104], [-48, 78], [256, 3], gold, 2.4, 16));
  row(true, () => {
    underline(389, 31, 155);
    lettering(t('my start in ML engineering', 'mes débuts en ingénierie ML'), 462, 101, 22, white, -0.025);
    lettering(t('you are here', 'vous êtes ici'), 480, 143, 27, gold, -0.07);
  });
}
function eraserShape(ctx) {
  ctx.save();
  ctx.rotate(-0.63);
  ctx.beginPath();
  ctx.roundRect(-13, -7, 26, 14, 3);
  ctx.fillStyle = white;
  ctx.fill();
  ctx.strokeStyle = '#102220';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = rose;
  ctx.fillRect(-4, -7, 17, 14);
  ctx.fillStyle = '#48181659';
  ctx.fillRect(-13, 3, 26, 4);
  ctx.fillStyle = '#ffffff99';
  ctx.fillRect(-3, -5.5, 13, 1.3);
  ctx.restore();
}
function penShape(ctx, ink) {
  ctx.save();
  ctx.rotate(-Math.PI / 4);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0c191b';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-9, -4);
  ctx.lineTo(13, -4);
  ctx.quadraticCurveTo(20, 0, 13, 4);
  ctx.lineTo(-9, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#263938';
  ctx.fillRect(-9, -4, 2, 8);
  ctx.fillRect(10, -4, 2, 8);
  ctx.fillRect(-4, -1, 12, 3);
  ctx.fillStyle = white;
  ctx.fillRect(-4, -3, 12, 1);
  ctx.fillRect(-18, -0.8, 4, 1.6);
  ctx.restore();
}
function toolCursor(shape, x, y) {
  const icon = document.createElement('canvas');
  icon.width = icon.height = 32;
  const ctx = icon.getContext('2d');
  ctx.translate(16, 16);
  shape(ctx);
  return 'url("' + icon.toDataURL() + '") ' + x + ' ' + y + ', default';
}
function marginalia(X, Y) {
  if (narrow) {
    return;
  }
  if (places.collisions.x > 0)
    group(-X * 0.18, -Y * 0.727, -0.055, 0.88, () => {
      formula('Π(Λ) ≅ TΛ ExtⁿΛ (DΛ, Λ)', 0, 0, 30, 0, 0.66);
    });
  formula('⋯  →  P₂   →  P₁   →  P₀   →  M  →  0', -X * 0.55, -Y * 0.891, 22, -0.047, 0.42);
  formula('R # G  ≅  kQ / I', -X * 0.97, Y * 0.035, 24, -0.085, 0.47);
  formula('∫  f(x) dx  =  1', -X * 0.44, Y * 0.88, 25, -0.07, 0.54);
  formula('∞', -X * 0.44 - 72, Y * 0.88 - 16, 18, -0.07, 0.6);
  formula('−∞', -X * 0.44 - 76, Y * 0.88 + 16, 18, -0.07, 0.6);
  formula('Δ = 27 (4 − w²)', X * 0.945, Y * 0.044, 21, 0.045, 0.39);
  formula('d² = 0', -X * 0.972, -Y * 0.7, 25, 0.075, 0.41);
  formula('θ ∈ [ 0, 2π )', X * 1.045, -Y * 0.72, 21, 0.041, 0.44);
}
// Repeat at the edges of the known board. Every cell has its own old, half-erased work.
function ghostCell(x, y) {
  seed = (x * 2023 + y * 127 + 1193) >>> 0;
  const notes = [
    'HomΛ(P, M) → M',
    '0  →  L  →  M  →  N  →  0',
    'E [ X | Y ]',
    'x³ + y³ = 1',
    '∂² = 0',
    'P(A ∩ B)',
    'f ∘ g',
    'τ⁻¹Pᵢ',
    'aᵢ + bᵢ = n',
    'K₀ (A)',
    'ker π = Im f',
    'lim  fₙ(x)',
    'n ≥ 2',
    'V ⊗ W',
    'Dᵇ(mod Λ)',
    'Σ  λᵢ xᵢ',
    'F(t) = P(X ≤ t)',
    'x ↦ Ax + b',
    'G ⊂ SLₙ(k)',
    'ℤ / 5ℤ',
  ];
  const near = abs(x) < 3 && abs(y) < 3;
  for (let k = 0; k < 8; k++) {
    formula(
      notes[Math.floor(random() * notes.length)],
      random() * 410,
      random() * 320,
      17 + random() * 16,
      (random() - 0.5) * 0.25,
      near ? 0.02 + random() * 0.052 : 0.07 + random() * 0.17,
    );
  }
  if (random() < 0.48)
    group(70 + 230 * random(), 150, random() * 0.28, 0.8, () => faded(near ? 0.056 : 0.25, commutative));
}
