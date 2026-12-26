'use strict';

// John McKay, A Rapid Introduction to ADE Theory.
// Vertices are irreducible representations. Edges record tensoring with the defining 2D representation.
const mckay = (() => {
  const stage = $('#ade'),
    canvas = $('#symmetry'),
    notes = $('#ade-notes');
  const ctx = canvas.getContext('2d');
  const phi = (1 + Math.sqrt(5)) / 2;
  const signs = [-1, 1];
  const polygon = (n) => Array.from({ length: n }, (_, i) => [cos((tau * i) / n), sin((tau * i) / n), 0]);
  const cube = signs.flatMap((x) => signs.flatMap((y) => signs.map((z) => [x, y, z])));
  const icosahedron = signs.flatMap((a) =>
    signs.flatMap((b) => [
      [0, a, b * phi],
      [a, b * phi, 0],
      [b * phi, 0, a],
    ]),
  );
  function solid(points, cutoff) {
    const lengths = points.map((p) => hypot(...p));
    const vertices = points.map((p, i) => p.map((c) => c / lengths[i]));
    const edges = [];
    for (let i = 0; i < points.length; i++) {
      for (let j = 0; j < i; j++) {
        const distance = hypot(...vertices[i].map((c, k) => c - vertices[j][k]));
        if (distance < cutoff) edges.push([i, j]);
      }
    }
    return { vertices, edges };
  }
  // Each row lists dimensions in order. Branches start on the horizontal chain.
  function tree(row, branches) {
    const nodes = row.map((d, i) => ({ d, x: (i / (row.length - 1) - 0.5) * 1.77, y: 0.17 }));
    const edges = row.slice(1).map((_, i) => [i, i + 1]);
    for (const [root, dims, direction] of branches) {
      let last = root;
      for (const [step, d] of dims.entries()) {
        const next = nodes.length;
        nodes.push({ d, x: nodes[root].x, y: 0.17 + direction * (step + 1) * 0.39 });
        edges.push([last, next]);
        last = next;
      }
    }
    return { nodes, edges };
  }
  const ringGraph = {
    nodes: polygon(6).map(([x, y]) => ({ d: 1, x: x * 0.81, y: y * 0.52 })),
    edges: Array.from({ length: 6 }, (_, i) => [i, (i + 1) % 6]),
  };
  const dGraph = tree(
    [1, 2, 2, 2, 2, 1],
    [
      [1, [1], -1],
      [4, [1], -1],
    ],
  );
  for (const [end, top] of [
    [0, 6],
    [5, 7],
  ]) {
    dGraph.nodes[end].y = 0.36;
    dGraph.nodes[top].x = dGraph.nodes[end].x;
    dGraph.nodes[top].y = -0.36;
  }
  for (let i = 1; i <= 4; i++) dGraph.nodes[i].y = 0;
  const examples = [
    {
      type: 'A₅',
      name: ['Cyclic', 'Cyclique'],
      body: {
        vertices: polygon(3),
        edges: [
          [0, 1],
          [1, 2],
          [2, 0],
        ],
      },
      graph: ringGraph,
    },
    {
      type: 'D₇',
      name: ['Binary dihedral', 'Diédral binaire'],
      body: solid([...polygon(5), [0, 0, 1], [0, 0, -1]], 1.5),
      graph: dGraph,
    },
    {
      type: 'E₆',
      name: ['Binary tetrahedral', 'Tétraédrique binaire'],
      body: solid(
        cube.filter(([x, y, z]) => x * y * z > 0),
        1.7,
      ),
      graph: tree([1, 2, 3, 2, 1], [[2, [2, 1], -1]]),
    },
    {
      type: 'E₇',
      name: ['Binary octahedral', 'Octaédrique binaire'],
      body: solid(cube, 1.3),
      graph: tree([1, 2, 3, 4, 3, 2, 1], [[3, [2], -1]]),
    },
    {
      type: 'E₈',
      name: ['Binary icosahedral', 'Icosaédrique binaire'],
      body: solid(icosahedron, 1.25),
      graph: tree([1, 2, 3, 4, 5, 6, 4, 2], [[5, [3], -1]]),
    },
  ];
  let index = 3,
    finite = false,
    selected = -1,
    pulseAt = 0,
    born = 0,
    frame = 0,
    previous = 0;
  let yaw = 0.68,
    pitch = 0.47,
    speed = 0,
    grab = null,
    trail = [],
    layout,
    points = [];
  let audio = null;
  let release = [0, 0];
  const buttonBox = $('#ade-switch');
  const colors = [gold, blue, rose, mint, gold];
  const order = (graph) => graph.nodes.reduce((sum, node) => sum + node.d ** 2, 0);
  const links = (graph) => (finite ? graph.edges.filter((edge) => !edge.includes(0)) : graph.edges);
  const adjacent = (graph, i) =>
    links(graph)
      .filter((edge) => edge.includes(i))
      .map(([a, b]) => (i === a ? b : a));
  function diagramName() {
    const { type, graph } = examples[index];
    if (!finite) return t('Affine ' + type, type + ' affine');
    return type + '  ·  ' + (graph.nodes.length - 1) + t(' curves', ' courbes');
  }
  function identity(graph, i) {
    return (
      '2 × ' +
      graph.nodes[i].d +
      ' = ' +
      adjacent(graph, i)
        .map((j) => graph.nodes[j].d)
        .join(' + ')
    );
  }
  function project([x, y, z]) {
    const u = x * cos(yaw) + z * sin(yaw),
      v = z * cos(yaw) - x * sin(yaw);
    return [u, y * cos(pitch) - v * sin(pitch), v * cos(pitch) + y * sin(pitch)];
  }
  function model(body, radius, mini = false) {
    const coords = body.vertices.map(project);
    const accent = mini ? blue : colors[index];
    const pos = coords.map(([x, y]) => [x * radius, y * radius]);
    if (!mini) {
      faded(0.32, () => dash(() => ring(0, 0, radius + 11, white, 1.1)));
      for (const [i, path] of trail.entries()) {
        faded((0.35 * (i + 1)) / trail.length, () => {
          for (const [a, b] of body.edges) line(...path[a], ...path[b], accent, 1, 0.35);
        });
      }
    }
    for (const [a, b] of body.edges) {
      const depth = (coords[a][2] + coords[b][2]) / 2;
      faded(depth < -0.12 ? 0.54 : 0.99, () => {
        const c = depth > 0.1 ? white : accent;
        line(...pos[a], ...pos[b], c, mini ? 2.5 : depth > 0.1 ? 3.1 : 2, 0.58);
        if (!mini) faded(0.5, () => line(...pos[a], ...pos[b], c, 1.2, 1.2));
      });
    }
    for (const [x, y] of pos) dot(x, y, mini ? 3.3 : 4.1, accent);
    if (!mini && index === 0) {
      // The arrow selects an orientation, leaving the rotations of the triangular rotor.
      for (const [a, b] of body.edges) {
        const [x, y] = pos[a],
          [u, v] = pos[b];
        tip((x + u) / 2, (y + v) / 2, Math.atan2(v - y, u - x), accent, 15, 2.6);
      }
    }
    return pos;
  }
  function emblem() {
    const oldYaw = yaw,
      oldPitch = pitch;
    yaw = 0.68;
    pitch = 0.47;
    model(examples[3].body, 43, true);
    yaw = oldYaw;
    pitch = oldPitch;
  }
  // The correspondence occupies its own patch of slate. The live canvas follows the camera.
  function place() {
    const target = landmarkView('symmetry');
    const dx = (target.x - camera.x) * zoom(),
      dy = (target.y - camera.y) * zoom();
    canvas.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + camera.z / target.z + ')';
    stage.classList.toggle('travelling', !!animation);
  }
  function preview() {
    const z = landmarkView('symmetry').z;
    if (canvas.width && layout) pen.drawImage(canvas, -X / z, -Y / z, (2 * X) / z, (2 * Y) / z);
    else group(0, 7, 0, min(X / z / 53, Y / z / 70), emblem);
    lettering(label('mckay'), 0, (-Y * 0.83) / z, min(18, (X / z) * 0.165), white, -0.03);
  }
  function mark() {
    group(0, 0, -0.066, 1, () => {
      group(-68, 1, -0.08, 0.62, emblem);
      lettering('McKay', 8, -4, 34, white, 0, 520);
      underline(-32, 19, 80);
      arrow([58, 4], [77, -15], [75, 5], gold, 1.7, 9);
    });
  }
  function diagram(graph, now, progress) {
    const { cx, cy, gx, gy, span, across, r, labelY } = layout;
    const neighbours = selected < 0 ? [] : adjacent(graph, selected);
    const age = (now - pulseAt) / 1000;
    const wave = reduce.matches || age > 1.6 ? 0 : sin(19 * age) * exp(-3.2 * age);
    const target = graph.nodes.map(({ x, y }, i) => {
      let u = gx + x * across,
        v = gy + y * span;
      if (grab?.node === i) {
        u += grab.dx;
        v += grab.dy;
      } else if (i === selected || neighbours.includes(i)) {
        const amount = wave * (i === selected ? 1 : -0.48);
        const spring = reduce.matches ? 0 : cos(age * 19) * exp(-age * 4) * (i === selected ? 1 : -0.15);
        u += spring * release[0];
        v += amount * 33 + spring * release[1];
      }
      return [u, v];
    });
    points = target.map(([x, y], i) => {
      const f = clamp(progress * 1.4 - (0.4 * i) / graph.nodes.length, 0, 1);
      const ease = 1 - (1 - f) ** 3;
      const curve = (i % 2 ? 1 : -1) * sin(ease * Math.PI) * span * 0.28;
      return [cx + (x - cx) * ease, cy + (y - cy) * ease + curve];
    });
    for (const [a, b] of links(graph)) {
      const lit = a === selected || b === selected;
      const [x, y] = points[a],
        [u, v] = points[b];
      const theta = Math.atan2(v - y, u - x);
      const dx = (r + 1) * cos(theta),
        dy = (r + 1) * sin(theta);
      if (hypot(u - x, v - y) > 2 * r)
        line(x + dx, y + dy, u - dx, v - dy, lit ? gold : blue, lit ? 3.2 : 2.3, 0.68);
      if (lit && !reduce.matches && age < 0.55) {
        const k = selected === a ? age / 0.55 : 1 - age / 0.55;
        dot(x + (u - x) * k, y + (v - y) * k, 4, white);
      }
    }
    for (const [i, [x, y]] of points.entries()) {
      if (finite && i === 0) {
        faded(0.7, () => dash(() => ring(x, y, r + 2, rose, 1.8)));
        lettering('+', x, y, 1.8 * r, rose);
        continue;
      }
      const lit = neighbours.includes(i) || selected === i;
      const c = lit ? gold : i === 0 ? rose : white;
      ring(x, y, r, c, 2.4);
      if (i === selected || i === 0) ring(x, y, r + 3.5, i === 0 ? rose : c, 1.6);
      lettering(String(graph.nodes[i].d), x, y, r * 1.52, c, -0.05, 600);
    }
    if (!finite && selected >= 0) {
      lettering(identity(graph, selected), gx, labelY, clamp(span * 0.15, 21, 36), gold, -0.045, 540);
    }
  }
  function draw(now) {
    frame = 0;
    if (!stage.open) return;
    const { body, name, graph } = examples[index];
    const dt = min(45, now - previous);
    previous = now;
    const p = reduce.matches ? 1 : clamp((now - born) / 960, 0, 1);
    if (!grab && abs(speed) > 0.00004) {
      yaw += speed * dt;
      speed *= exp(-dt / 480);
    }
    const { cx, cy, gx, span, across, radius, ratio, caption, stack, labelY } = layout;
    const main = pen;
    pen = ctx;
    seed = 177;
    pen.resetTransform();
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.lineCap = pen.lineJoin = 'round';
    group(cx, cy, 0, 1, () => {
      const shape = model(body, radius);
      if (!reduce.matches && (grab?.node === -1 || abs(speed) > 0.0007)) {
        trail.push(shape);
        if (trail.length > 6) trail.shift();
      } else trail.shift();
      lettering(
        t(...name) + '  ·  ' + order(graph),
        0,
        caption,
        stack ? 24 : clamp(radius * 0.21, 21, 34),
        colors[index],
        -0.05,
        540,
      );
    });
    if (!stack)
      faded(0.68, () =>
        arrow(
          [cx + radius * 1.16, cy - 8],
          [gx - across * 1.09, layout.gy - 5],
          [(cx + gx) / 2, cy - 73],
          gold,
          2.1,
          13,
        ),
      );
    faded(p, () => {
      diagram(graph, now, p);
      lettering(
        diagramName(),
        gx,
        labelY + (selected < 0 || finite ? 0 : max(22, span * 0.23)),
        clamp(span * 0.15, 21, 35),
        white,
        0.028,
        520,
      );
    });
    $('#ade-ring').hidden = p < 1 || !!grab;
    if (mask) {
      pen.resetTransform();
      pen.globalCompositeOperation = 'destination-in';
      pen.fillStyle = pen.createPattern(dust, 'repeat');
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.globalCompositeOperation = 'source-over';
    }
    pen = main;
    if (
      p < 1 ||
      trail.length ||
      abs(speed) > 0.00004 ||
      (!reduce.matches && selected >= 0 && now - pulseAt < 1650)
    )
      repaint();
  }
  function repaint() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function fit() {
    if (!stage.open) return;
    grab = null;
    points = [];
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const ratio = min(2, devicePixelRatio || 1);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const stack = w / h < 1.02;
    const top = $('#ade-title').getBoundingClientRect().bottom;
    const free = buttonBox.getBoundingClientRect().top - top;
    const availableWidth = w * (stack ? 0.472 : 0.25);
    const span = min(availableWidth, free * (stack ? 0.265 : 0.47));
    // Keep the E₈ chain wide on short screens and leave space between every pair of rings.
    const across = min(availableWidth, max(span, 145));
    const shortest = min((1.77 * across) / 7, 0.39 * span);
    const r = min(clamp(span * 0.082, 12, 24), shortest * 0.34);
    const gy = top + free * (stack ? 0.674 : 0.427);
    const radius = stack ? min(w * 0.27, free * 0.16) : min(0.161 * w, free * 0.317);
    layout = {
      stack,
      span,
      across,
      radius,
      ratio,
      r,
      cx: w * (stack ? 0.5 : 0.232),
      cy: top + free * (stack ? 0.205 : 0.427),
      gx: w * (stack ? 0.5 : 0.706),
      gy,
      labelY: gy + max(span * 0.71, span * 0.45 + r + 13),
      caption: radius + (stack ? max(20, min(32, 0.055 * free)) : min(45, 0.122 * free)),
    };
    positionRing();
    trail = [];
    repaint();
  }
  function positionRing() {
    const { gx, gy, span, across, r } = layout;
    const { x, y } = examples[index].graph.nodes[0];
    const ring = $('#ade-ring');
    if (finite) points[0] = [gx + x * across, gy + y * span];
    const left = gx + (x + (index === 0 ? 0.14 : 0)) * across;
    ring.style.left = clamp(left, 38, canvas.clientWidth - 38) + 'px';
    ring.style.top = gy + (index === 1 ? 0 : y * span - r - 22) + 'px';
    ring.textContent = finite ? t('restore', 'remets') : t('pull', 'tire');
    ring.setAttribute(
      'aria-label',
      finite
        ? t('Restore the rose ring', 'Remettre le sommet rose')
        : t('Remove the rose ring', 'Retirer le sommet rose'),
    );
  }
  function toggleRing() {
    grab = null;
    finite = !finite;
    selected = -1;
    positionRing();
    $('#ade-live').textContent = diagramName();
    if (finite) play(1, 0);
    else pluck(0);
    repaint();
  }
  function choose(next) {
    index = next;
    finite = false;
    selected = -1;
    grab = null;
    points = [];
    positionRing();
    pitch = index === 0 ? 0.35 : 0.46;
    yaw = index === 0 ? 0 : 0.69;
    speed = reduce.matches ? 0 : 0.0026;
    trail = [];
    born = previous = performance.now();
    for (const [i, button] of [...buttonBox.children].entries())
      button.setAttribute('aria-pressed', i === index);
    const { graph, name } = examples[index];
    $('#ade-live').textContent = t(...name) + ' · ' + order(graph) + ' · ' + diagramName();
    repaint();
  }
  function play(d, delay) {
    if (!audio) return;
    const start = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const env = audio.createGain();
    tone.frequency.value = 220 * 2 ** ([0, 3, 5, 7, 10, 12][d - 1] / 12);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(0.058, start + 0.013);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 1.3);
    tone.connect(env).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 1.35);
  }
  function pluck(i) {
    selected = i;
    release = grab?.node === i ? [grab.dx, grab.dy] : [0, 0];
    pulseAt = performance.now();
    const graph = examples[index].graph;
    play(graph.nodes[i].d, 0);
    adjacent(graph, i).forEach((j, k) => play(graph.nodes[j].d, 0.185 + 0.092 * k));
    $('#ade-live').textContent = finite
      ? t('Curve ', 'Courbe ') + i + t(' meets ', ' rencontre ') + adjacent(graph, i).join(', ')
      : identity(graph, i);
    repaint();
  }
  function findNode(x, y) {
    let nearest = -1,
      best = max(22, layout.r + 8);
    for (const [i, [u, v]] of points.entries()) {
      const dist = hypot(u - x, v - y);
      if (dist < best) {
        nearest = i;
        best = dist;
      }
    }
    return nearest;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (grab) {
      // Transfer both live pointers to the board for a pinch, including one on the solid.
      const first = grab;
      grab = null;
      closeMcKay(false);
      beginPointer({
        pointerId: first.id,
        clientX: first.x + first.dx,
        clientY: first.y + first.dy,
        button: 0,
      });
      beginPointer(e);
      return;
    }
    if (!notes.hidden) {
      e.preventDefault();
      showNotes(false);
      return;
    }
    const x = e.clientX,
      y = e.clientY;
    const node = findNode(x, y);
    if (finite && node === 0) return toggleRing();
    if (node < 0 && hypot(x - layout.cx, y - layout.cy) > layout.radius + 35) {
      closeMcKay(false);
      beginPointer(e);
      if (drag) drag.moved = true;
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    grab = { node, x, y, id: e.pointerId, dx: 0, dy: 0 };
    if (node >= 0) pluck(node);
    speed = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const x = e.clientX,
      y = e.clientY;
    if (!grab) {
      canvas.style.cursor =
        findNode(x, y) >= 0
          ? 'pointer'
          : hypot(x - layout.cx, y - layout.cy) < layout.radius + 35
            ? 'grab'
            : 'default';
      return;
    }
    if (grab.id !== e.pointerId) return;
    const dx = x - grab.x - grab.dx;
    const dy = y - grab.y - grab.dy;
    grab.dx = x - grab.x;
    grab.dy = y - grab.y;
    if (grab.node < 0) {
      yaw += dx * 0.012;
      pitch += dy * 0.012;
      speed = reduce.matches ? 0 : clamp(dx * 0.00055, -0.014, 0.014);
    }
    repaint();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (grab?.id !== e.pointerId) return;
    const distance = hypot(e.clientX - grab.x, e.clientY - grab.y);
    if (grab.node === 0 && distance > max(36, layout.r * 2)) return toggleRing();
    if (grab.node < 0) {
      if (distance < 6) choose((index + 1) % examples.length);
      else {
        if (!reduce.matches) born = performance.now();
        selected = -1;
      }
    } else if (distance > 6) pluck(grab.node);
    grab = null;
    repaint();
  });
  canvas.addEventListener('lostpointercapture', (e) => {
    if (grab?.id !== e.pointerId) return;
    grab = null;
    speed = 0;
    repaint();
  });
  function showNotes(yes) {
    notes.hidden = !yes;
    $('#ade-ring').inert = yes;
    buttonBox.inert = yes;
    canvas.tabIndex = yes ? -1 : 0;
    $('#ade-info').setAttribute('aria-expanded', yes);
    if (yes) {
      notes.scrollTop = 0;
      notes.focus({ preventScroll: true });
    } else if (stage.open) $('#ade-info').focus({ preventScroll: true });
  }
  function soundLabel() {
    $('#ade-sound').setAttribute('aria-pressed', !!audio);
    $('#ade-sound').textContent = audio ? t('Sound on', 'Son activé') : t('Sound off', 'Son coupé');
  }
  function mute() {
    // Closing the context also discards neighbour notes scheduled for later.
    audio?.close();
    audio = null;
    soundLabel();
  }
  $('#ade-sound').onclick = () => {
    if (audio) return mute();
    audio = new AudioContext();
    audio.resume();
    pluck(selected < 0 ? Number(finite) : selected);
    soundLabel();
  };
  stage.addEventListener('close', mute);
  $('#ade-info').onclick = () => showNotes(notes.hidden);
  $('#ade-ring').onclick = toggleRing;
  $('#ade-back').onclick = () => closeMcKay(true);
  stage.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!notes.hidden) showNotes(false);
    else closeMcKay(true);
  });
  stage.addEventListener('keydown', (e) => {
    if (!notes.hidden) return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      choose((index + (e.key === 'ArrowRight' ? 1 : examples.length - 1)) % examples.length);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || (e.target === canvas && e.key === ' ')) {
      e.preventDefault();
      const first = Number(finite);
      const count = examples[index].graph.nodes.length - first;
      const step = e.key === 'ArrowDown' ? -1 : 1;
      const current = selected < 0 ? (step < 0 ? 0 : -1) : selected - first;
      pluck(first + ((current + step + count) % count));
    }
  });
  window.addEventListener('resize', fit);
  function open() {
    clearHover();
    $('#ade-back').innerHTML = icon('left') + t('Back', 'Retour');
    soundLabel();
    $('#ade-title').textContent = label('mckay');
    $('#ade-info').setAttribute('aria-label', t('Behind the drawing', 'Derrière le dessin'));
    canvas.setAttribute(
      'aria-label',
      t(
        'Spin the solid. Pluck a vertex. Left and right change groups, up and down play nodes.',
        'Faites tourner la figure et pincez un sommet. Gauche et droite changent de groupe, haut et bas jouent les notes.',
      ),
    );
    notes.innerHTML = `<p>${t(
      'One of my favourite correspondences. Take the rotations of the figure (the oriented triangle for A) and lift them through the double cover SU(2) → SO(3). Each rotation lifts twice.',
      'Une de mes correspondances préférées. On relève les rotations de la figure (le triangle orienté pour A) par le revêtement double SU(2) → SO(3). Chaque rotation a deux relèvements.',
    )}</p>
    <p>${t(
      'The resulting group has one node for each irreducible complex representation. The numbers are their dimensions. The rose ring marks the trivial representation. Tensor any node with the defining two-dimensional representation and its neighbours are exactly the summands.',
      'Chaque sommet représente une représentation complexe irréductible du groupe obtenu. Les nombres indiquent les dimensions. Le cercle rose désigne la représentation triviale. Le produit tensoriel d’un sommet avec la représentation naturelle de dimension deux se décompose exactement en ses voisins.',
    )}</p>
    <p>${t(
      'Pull the rose ring off. Each remaining node now stands for an exceptional curve in the minimal resolution of ℂ²/G. Two curves meet exactly when their nodes are joined. Tap + to bring the ring back.',
      'Tirez sur le cercle rose pour le détacher. Chaque sommet restant correspond à une courbe exceptionnelle de la résolution minimale de ℂ²/G. Deux courbes se rencontrent si et seulement si une arête relie leurs sommets. Touchez + pour remettre le cercle.',
    )}</p>
    <a href="https://math.ucr.edu/home/baez/ADE.html" target="_blank" rel="noopener">John McKay · A Rapid Introduction to ADE Theory ${icon('link')}</a>`;
    showNotes(false);
    buttonBox.replaceChildren();
    examples.forEach(({ type, name }, i) => {
      const button = document.createElement('button');
      button.textContent = type;
      button.title = t(...name);
      button.setAttribute('aria-label', type + ' · ' + t(...name));
      button.onclick = () => choose(i);
      buttonBox.append(button);
    });
    stage.showModal();
    place();
    fit();
    choose(index);
  }
  return { open, emblem, mark, place, preview };
})();
