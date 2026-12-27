'use strict';

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}
const game = {
  cuts: new Set(),
  route: [],
  found: new Set(),
  matches: new Set(),
  turn: -0.39,
  tilt: 0.51,
  p: 2,
  q: 3,
};
let active = null;
const lab = $('#lab');
function range(name, title, minValue, maxValue, step = 1) {
  return `<label>${title}<input aria-label="${title}" type="range" data-input="${name}" min="${minValue}" max="${maxValue}" step="${step}" value="${game[name]}"><output>${number(game[name])}</output></label>`;
}
const number = (n, digits = 2) => n.toLocaleString(lang, { maximumFractionDigits: digits });
const action = (name, text) => `<button class="pill" data-do="${name}">${text}</button>`;
const source = (index, page, text) =>
  `<cite><a href="${papers[index][2].replace('/abs/', '/pdf/')}#page=${page}" target="_blank" rel="noopener">${text}${icon('link')}</a></cite>`;
function problem() {
  switch (active) {
    case 'wukong':
      return wukong.panel();
    case 'quiver':
      return `
      <p>${t(
        'Tap an arrow to snip it. Tap again to mend it.',
        'Touchez une flèche pour la couper. Touchez-la de nouveau pour la recoller.',
      )}</p>
      ${source(1, 27, t('My paper · Example 5.11', 'Mon article · Exemple 5.11'))}
      <div class="actions"><button class="pill" data-stop="mckay">${label('mckay')} ${icon('right')}</button></div>
      <details><summary>${t('Select by number', 'Choisir par numéro')}</summary>
      <div class="edge-choices">${edges.map(({ from, to, index }, i) => `<button data-edge="${i}">${from} → ${to} · x${index + 1}</button>`).join('')}</div></details>
      <div class="actions">${action('reveal', t('Show the cut', 'Voir la coupe'))}${action('clear', t('Start over', 'Reprendre'))}</div>`;
    case 'paths':
      return `
      <p id="paths-note" aria-live="polite"></p>
      ${source(1, 11, t('My paper · Example 3.4', 'Mon article · Exemple 3.4'))}
      <div class="actions">${[0, 3].map((k) => `<div class="bar">${[0, 1, 2].map((i) => `<button data-path="${i + k}">${'abcdef'[i + k]}</button>`).join('')}</div>`).join('')}</div>
      <div class="actions">${action('clear', t('Start over', 'Reprendre'))}</div>`;
    case 'torus':
      return `
      ${range('p', t('Turns p', 'Tours p'), 1, 6)}${range('q', t('Twists q', 'Tours q'), 1, 7)}
      <div class="actions">${action('trefoil', t('Trefoil', 'Nœud de trèfle'))}${action('hopf', t('Hopf link', 'Entrelacs de Hopf'))}</div>`;
  }
}
function buildLab() {
  lab.classList.toggle('board-game', play.isGame(active) || active === 'flow');
  if (active === 'flow') return flow.mount();
  if (play.isGame(active)) return play.mount();
  const model = active === 'wukong';
  lab.innerHTML = `<button class="close" data-action="exit" aria-label="${label('close')}">${icon('close')}</button>
    <h2 id="lab-name">${label(active)}</h2>${problem()}
    ${model ? '' : '<div id="result" aria-live="polite"></div>'}
    <div class="lab-foot"><button data-action="exit">${icon('left')}${t('Back to board', 'Au tableau')}</button>
    <button data-action="map">${icon('map')}${label('map')}</button>
    ${model ? '' : `<button data-action="next">${t('Next', 'Suite')}${icon('right')}</button>`}</div>`;
  lab.hidden = false;
  lab.scrollTop = 0;
  if (model) return wukong.bind();
  refreshLab();
}
function pathsNote() {
  if (game.matches.size === 3)
    return t(
      'You found all three pairs! Since x, y and z commute, the nine paths give just six quadratic monomials (x², xy, xz, y², yz, z²). This quiver encodes part of the geometry of the projective plane ℙ².',
      'Vous avez trouvé les trois paires ! Comme x, y et z commutent, les neuf chemins donnent seulement six monômes de degré deux (x², xy, xz, y², yz, z²). Ce carquois décrit une partie de la géométrie du plan projectif ℙ².',
    );
  return t(
    'In representation theory, a directed graph and relations between its paths can describe an algebra. Here, nine paths lead from 1 to 3. Each group of arrows represents x, y and z. Pick one arrow per group. Can you find the three pairs that give the same product?',
    'En théorie des représentations, un graphe orienté et des relations entre ses chemins peuvent décrire une algèbre. Ici, neuf chemins vont de 1 à 3. Chaque groupe de flèches représente x, y et z. Choisissez une flèche par groupe. Quelles paires donnent le même produit ?',
  );
}
function feedback() {
  switch (active) {
    case 'quiver': {
      let right = 0;
      for (const i of game.cuts) if (edges[i].to < edges[i].from) right++;
      const extra = game.cuts.size - right;
      if (right === 5 && !extra)
        return t(
          'Every arrow points to a higher number. That’s the degree-zero quiver from my paper.',
          'Toutes les flèches pointent vers un numéro plus grand. C’est le carquois de degré zéro de mon article.',
        );
      return t(
        `To a higher number · ${10 - extra}   /   To a lower one · ${5 - right}`,
        `Vers un numéro plus grand · ${10 - extra}   /   Plus petit · ${5 - right}`,
      );
    }
    case 'paths': {
      const [a, b] = game.route;
      const count = game.matches.size;
      if (a == null || b == null) return ('abc'[a] || '…') + ' → ' + ('abcdef'[b] || '…');
      const pair = 'abcdef'[b] + 'abc'[a];
      const alt = 'def'[a] + 'abc'[b - 3];
      let result = pair + ' = ' + alt;
      if (pair === alt) result = pair + ' · ' + t('unique', 'unique');
      else if (!game.found.has((b - 3) * 3 + a)) result = pair + ' = ' + alt[0] + ' ?';
      // Both sets of arrows represent x, y, z in the same order.
      const product = 'xyz'[a] + ' × ' + 'xyz'[b - 3];
      return 'abc'[a] + ' → ' + 'abcdef'[b] + '    ·    ' + product + '    ·    ' + result + '    ·    ' + count + ' / 3';
    }
    case 'torus': {
      const d = gcd(game.p, game.q);
      if (d === 1)
        return min(game.p, game.q) === 1
          ? t('One loop · an unknot', 'Une composante · nœud trivial')
          : t('One loop · a torus knot', 'Une composante · nœud torique');
      return t(
        `${d} loops · gcd(${game.p}, ${game.q}) = ${d}`,
        `${d} composantes · pgcd(${game.p}, ${game.q}) = ${d}`,
      );
    }
  }
}
function refreshLab() {
  for (const field of all('[data-input]')) {
    const key = field.dataset.input;
    field.value = game[key];
    field.nextElementSibling.value = number(game[key]);
  }
  for (const button of all('[data-edge]'))
    button.setAttribute('aria-pressed', game.cuts.has(+button.dataset.edge));
  for (const button of all('[data-path]'))
    button.setAttribute('aria-pressed', game.route.includes(+button.dataset.path));
  if (active === 'paths') {
    const note = $('#paths-note');
    const text = pathsNote();
    if (note.textContent !== text) note.textContent = text;
  }
  $('#result').textContent = feedback();
  invalidate();
}
function toggleEdge(i) {
  window.boardStats?.control('edge');
  if (game.cuts.has(i)) game.cuts.delete(i);
  else game.cuts.add(i);
  refreshLab();
}
function chooseArrow(i) {
  window.boardStats?.control('path');
  const previousMatches = game.matches.size;
  const side = i < 3 ? 0 : 1;
  game.route[side] = i;
  const [a, b] = game.route;
  if (a != null && b != null) {
    const col = b - 3;
    game.found.add(a * 3 + col);
    if (a !== col && game.found.has(col * 3 + a)) game.matches.add(min(a, col) * 3 + max(a, col));
  }
  if (previousMatches < 3 && game.matches.size === 3) window.boardStats?.milestone('solved');
  refreshLab();
}
function experimentAction(action) {
  switch (action) {
    case 'clear':
      if (active === 'quiver') game.cuts.clear();
      else {
        game.route = [];
        game.found.clear();
        game.matches.clear();
      }
      break;
    case 'reveal':
      game.cuts = new Set(edges.flatMap((e, i) => (e.to < e.from ? [i] : [])));
      break;
    case 'trefoil':
      game.p = 2;
      game.q = 3;
      game.tilt = 0.51;
      game.turn = -0.39;
      break;
    case 'hopf':
      game.p = game.q = 2;
      break;
  }
  refreshLab();
}
lab.addEventListener('input', (event) => {
  const key = event.target.dataset.input;
  if (!key) return;
  game[key] = Number(event.target.value);
  refreshLab();
});
