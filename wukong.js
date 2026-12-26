'use strict';

// A small instance of the basic full-Gram architecture in sections 3.3–3.5
// of Wukong (https://arxiv.org/abs/2403.02545). Parameters stay local.
const wukong = (() => {
  const records = ['Rock', 'Disco', 'Jazz'];
  const colors = [rose, gold, blue];
  const dotProduct = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
  const sum = (row) => row.reduce((a, b) => a + b, 0);
  function normalize(row) {
    const mean = sum(row) / row.length;
    const centered = row.map((x) => x - mean);
    const scale = Math.sqrt(dotProduct(centered, centered) / row.length + 1e-5);
    return centered.map((x) => x / scale);
  }
  function dense(row, weights, bias) {
    return bias.map((offset, j) => row.reduce((total, x, i) => total + x * weights[i][j], offset));
  }
  function interaction(input, weights) {
    const gram = input.map((row) => input.map((other) => dotProduct(row, other)));
    const hidden = dense(normalize(gram.flat()), weights.hidden, weights.hiddenBias).map(Math.tanh);
    const fmb = dense(hidden, weights.features, weights.featuresBias);
    const lcb = input[0].map((x, j) => x * weights.compress[0] + input[1][j] * weights.compress[1]);
    const output = [fmb, lcb].map((row, i) => normalize(row.map((x, j) => x + input[i][j])));
    return { fmb, lcb, output };
  }
  function predict(input) {
    const first = interaction(input, wukongWeights.layers[0]);
    const second = interaction(first.output, wukongWeights.layers[1]);
    const head = dense(second.output.flat(), wukongWeights.head, wukongWeights.headBias).map(Math.tanh);
    const logit = dotProduct(head, wukongWeights.output) + wukongWeights.bias;
    return { input, first, second, probability: 1 / (1 + exp(-logit)) };
  }
  function rank(counts, affinities, tiebreak = 0) {
    const total = sum(counts);
    const crowd = [...counts.map((n) => n / total), 0, 1, 0];
    const tracks = affinities.map((affinity, id) => {
      const result = predict([crowd, [...affinity, 1, 0, 0]]);
      return { id, ...result, hearts: total * result.probability };
    });
    const priority = (id) => (id + records.length - tiebreak) % records.length;
    tracks.sort((a, b) => b.hearts - a.hearts || priority(a.id) - priority(b.id));
    return { counts, affinities, tracks };
  }
  function sampleSet() {
    return rank(
      [5, 2, 1],
      [
        [0.92, 0.18, 0.12],
        [0.14, 0.89, 0.22],
        [0.26, 0.1, 0.94],
      ],
    );
  }
  let chart = sampleSet(),
    live = false,
    selected = 0,
    pulse = 0;
  function open(snapshot) {
    live = !!snapshot;
    chart = snapshot || sampleSet();
    selected = chart.tracks[0].id;
    pulse = 0;
  }

  // A fan button makes that group the majority. The record features stay fixed.
  function setCrowd(kind) {
    const counts = [1, 1, 1];
    counts[kind] = 6;
    chart = rank(counts, chart.affinities);
    selected = chart.tracks[0].id;
    refresh();
  }
  function panel() {
    const tied = chart.tracks[0].hearts === chart.tracks[2].hearts;
    const cue = live
      ? tied
        ? t('No plays yet. DJ Auto breaks the tie at random.', 'Premier tour. DJ Auto tranche au hasard.')
        : t('DJ Auto plays the top pick.', 'DJ Auto joue le premier choix.')
      : t('Change the crowd. DJ Auto plays #1.', 'Changez le public. DJ Auto joue le nº 1.');
    return `
      <p class="wk-cue">${cue}</p>
      <div class="wk-crowd">
        ${t(['Cats', 'Rabbits', 'Bears'], ['Chats', 'Lapins', 'Ours'])
          .map(
            (name, i) =>
              `<button data-crowd="${i}"><canvas width="116" height="104" aria-hidden="true"></canvas><span>${name} <b></b></span></button>`,
          )
          .join('')}
      </div>
      <div class="wk-caption">${live ? t('DJ Auto’s picks', 'Choix de DJ Auto') : t('Ranking', 'Classement')}<span>${t('Predicted hearts', 'Cœurs prévus')}</span></div>
      <div class="wk-results" aria-live="polite">${records.map((_, i) => `<button data-place="${i}"><span>${i + 1}</span><strong></strong><i></i><b></b></button>`).join('')}</div>
      <div class="actions">
        <button class="pill primary" data-stop="ranking">${live ? t('Back to DJ Auto', 'Retour au jeu') : label('ranking')} ${icon('right')}</button>
        ${live ? `<button class="pill" data-sample>${t('Try a demo', 'Démo')}</button>` : ''}
      </div>
      <details><summary>${t('Inside Wukong', 'Dans Wukong')}</summary>
        <p>${t('Each song gets a score based on who’s here and who liked it before. Only records the DJ plays get new feedback. Tap a song to follow its score.', 'Chaque disque reçoit une note selon le public actuel et ses réactions passées. Seuls les choix du DJ reçoivent de nouvelles réactions. Touchez un disque pour suivre son calcul.')}</p>
        <p>${t('This small model was trained on synthetic crowds. Each layer computes pairwise interactions (FMB) and mixes its inputs linearly in parallel (LCB). It stacks the two outputs, adds the input and normalizes the result.', 'Ce petit modèle a été entraîné sur des publics simulés. Chaque couche calcule des interactions par paires (FMB) et combine ses entrées linéairement en parallèle (LCB). Elle empile les deux sorties, ajoute l’entrée et normalise le résultat.')}</p>
        <cite><a href="https://arxiv.org/pdf/2403.02545#page=4" target="_blank" rel="noopener">Wukong · §3 ${icon('link')}</a></cite>
      </details>`;
  }
  function bind() {
    for (const button of all('[data-crowd]')) {
      const i = Number(button.dataset.crowd);
      play.fanIcon(button.querySelector('canvas'), i);
      button.disabled = live;
      button.onclick = () => setCrowd(i);
    }
    for (const button of all('[data-place]')) {
      button.onclick = () => {
        selected = chart.tracks[Number(button.dataset.place)].id;
        refresh();
      };
    }
    const sampleButton = $('[data-sample]');
    if (sampleButton)
      sampleButton.onclick = () => {
        open();
        buildLab();
        $('[data-crowd]').focus({ preventScroll: true });
      };
    refresh();
  }
  function refresh() {
    for (const button of all('[data-crowd]')) {
      const count = chart.counts[Number(button.dataset.crowd)];
      button.querySelector('b').textContent = count;
      button.setAttribute('aria-pressed', count === max(...chart.counts));
    }
    for (const button of all('[data-place]')) {
      const track = chart.tracks[Number(button.dataset.place)];
      button.style.setProperty('--track', colors[track.id]);
      button.setAttribute('aria-pressed', track.id === selected);
      button.querySelector('strong').textContent = records[track.id];
      button.querySelector('i').style.setProperty('--chance', 100 * track.probability + '%');
      button.querySelector('b').textContent = number(track.hearts, 2) + ' ♥';
    }
    pulse = performance.now();
    invalidate();
  }
  function vector(row, x, y, color) {
    for (const [i, value] of row.entries()) {
      const u = x + (i - 2.5) * 10;
      const h = clamp(value * 7, -10, 10);
      faded(0.28, () => line(u, y - 10, u, y + 10, color, 6, 0.1));
      line(u, y, u, y - h, value < 0 ? rose : color, 5.5, 0.12);
    }
  }
  function layer(data, y, step) {
    const left = -88,
      right = 88;
    const activeColor = step ? gold : white;
    for (const [x, tag, caption, tint, values] of [
      [left, 'FMB', 'XXᵀ → LN → MLP', mint, data.fmb],
      [right, 'LCB', 'W X', blue, data.lcb],
    ]) {
      arrow([0, y - 52], [x, y - 32], [x, y - 52], tint, 1.6, 8);
      trace(
        [
          [x - 79, y - 29],
          [x + 79, y - 29],
          [x + 79, y + 25],
          [x - 79, y + 25],
          [x - 79, y - 29],
        ],
        tint,
        1.8,
      );
      lettering(tag, x - 38, y - 12, 22, tint, -0.05, 600);
      vector(values, x + 30, y - 10, tint);
      lettering(caption, x, y + 13, 18, white, 0, 500);
      arrow([x, y + 27], [x * 0.57, y + 42], [x, y + 42], tint, 1.7, 8);
    }
    faded(0.8, () =>
      dash(() =>
        trace(
          [
            [0, y - 52],
            [182, y - 52],
            [182, y + 44],
            [121, y + 44],
          ],
          gold,
          1.5,
        ),
      ),
    );
    tip(121, y + 44, Math.PI, gold, 8, 1.7);
    lettering('concat', 0, y + 41, 19, activeColor, -0.04);
    lettering('+ X', 100, y + 42, 19, gold, -0.03, 560);
    arrow([0, y + 51], [0, y + 70], [0, y + 58], activeColor, 1.7, 7);
    lettering('LN', 21, y + 60, 16, activeColor);
    if (step) for (const x of [left, right]) dot(x, y - 32, 4.6, gold);
  }
  function draw() {
    const track = chart.tracks.find((d) => d.id === selected);
    const c = colors[selected];
    const progress = active === 'wukong' && !reduce.matches ? (performance.now() - pulse) / 1050 : 2;
    lettering(t('Crowd', 'Public'), -122, -183, 23, white, -0.03, 540);
    lettering(records[selected], 104, -183, 23, c, 0.035, 540);
    vector(track.input[0], -55, -183, mint);
    vector(track.input[1], 41, -183, c);
    trace(
      [
        [-62, -169],
        [0, -161],
        [49, -169],
      ],
      white,
      1.6,
    );
    layer(track.first, -109, progress < 0.4);
    layer(track.second, 14, progress >= 0.4 && progress < 0.8);
    lettering('MLP → σ', 0, 98, 23, white, -0.03, 550);
    arrow([0, 112], [0, 132], [0, 120], c, 2, 8);
    lettering(records[selected] + '   ' + number(track.hearts, 2) + ' ♥', 0, 157, 31, c, -0.035, 600);
    if (progress < 1) {
      dot(0, -162 + progress * 300, 4.8, gold);
      invalidate();
    }
  }
  return { records, colors, predict, rank, open, draw, panel, bind };
})();
