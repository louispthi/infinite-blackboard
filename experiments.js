'use strict';

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}
const game = {
  cuts: new Set(),
  relation: 0,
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
      <p>${t('How much geometry fits in three dots and six arrows?', 'Quelle géométrie se cache derrière trois points et six flèches ?')}</p>
      <p>${t('In representation theory, I studied algebras using diagrams called quivers. Here the arrows stand for the three coordinates of the projective plane.', 'En théorie des représentations, j’ai étudié des algèbres à l’aide de carquois. Ici, les flèches représentent les trois coordonnées du plan projectif.')}</p>
      <p id="result" aria-live="polite"></p>
      ${source(1, 11, t('My paper · Example 3.4', 'Mon article · Exemple 3.4'))}
      <div class="actions">${relations.map(([a, b], i) => `<button class="pill" data-relation="${i}">${a}${b} = ${b}${a}</button>`).join('')}</div>`;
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
    ${model || active === 'paths' ? '' : '<div id="result" aria-live="polite"></div>'}
    <div class="lab-foot"><button data-action="exit">${icon('left')}${t('Back to board', 'Au tableau')}</button>
    <button data-action="map">${icon('map')}${label('map')}</button>
    ${model ? '' : `<button data-action="next">${t('Next', 'Suite')}${icon('right')}</button>`}</div>`;
  lab.hidden = false;
  lab.scrollTop = 0;
  if (model) return wukong.bind();
  refreshLab();
}
// Each pair describes the two orders of multiplication from vertex 1 to 3.
const relations = ['xy', 'yz', 'zx'];
function commutingPaths() {
  const a = game.relation;
  const b = (a + 1) % 3;
  return [[a, b + 3], [b, a + 3]];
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
      const [a, b] = relations[game.relation];
      return t(
        `The gold path reads ${a} then ${b}, the blue one ${b} then ${a}. Both give the same product.`,
        `Le chemin doré se lit ${a} puis ${b}, le bleu ${b} puis ${a}. Les deux donnent le même produit.`,
      );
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
  for (const button of all('[data-relation]'))
    button.setAttribute('aria-pressed', game.relation === +button.dataset.relation);
  const result = $('#result');
  const text = feedback();
  if (result.textContent !== text) result.textContent = text;
  invalidate();
}
function toggleEdge(i) {
  window.boardStats?.control('edge');
  if (game.cuts.has(i)) game.cuts.delete(i);
  else game.cuts.add(i);
  refreshLab();
}
function showRelation(index, hoverOnly = false) {
  if (game.relation === index) return;
  if (!hoverOnly) window.boardStats?.control('path');
  game.relation = index;
  refreshLab();
}
function experimentAction(action) {
  switch (action) {
    case 'clear':
      game.cuts.clear();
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
