'use strict';

const $ = (selector) => document.querySelector(selector);
const all = (selector) => document.querySelectorAll(selector);
const atlasMode = window.parent !== window && location.hash === '#atlas';
const settings = {
  read(key, fallback) {
    if (atlasMode) return fallback;
    try {
      return JSON.parse(localStorage.getItem('lpt.' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    if (atlasMode) return;
    try {
      localStorage.setItem('lpt.' + key, JSON.stringify(value));
    } catch {
      /* The board also works in memory when storage is unavailable. */
    }
  },
};
let lang = settings.read('language', 'en');
const t = (en, fr) => (lang === 'fr' ? fr : en);
const icons = {
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  resetGame: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  hand: 'M7.5 12V5a1.6 1.6 0 0 1 3.2 0v5-6.7a1.6 1.6 0 0 1 3.2 0V10 4.9a1.6 1.6 0 0 1 3.2 0v6.3-4a1.6 1.6 0 0 1 3.2 0v7c0 4.6-2.5 7.8-7.2 7.8-3 0-4.5-1.2-6.3-3.4l-4.1-5.4c-1.5-2.1.9-3.8 2.6-2.2l2.2 2.2Z',
  pen: 'M3 21l1.1-5.1L16.6 3.4a2.8 2.8 0 0 1 4 4L8.1 19.9 3 21Zm11.6-15.6 4 4M4.1 15.9l4 4',
  eraser:
    'm3 13 9.8-10a2 2 0 0 1 3 0L21 8.2a2 2 0 0 1 0 2.8l-9.2 9.2H8L3 15.5A2 2 0 0 1 3 13ZM7 9l8 8m-4 3.2h10',
  undo: 'M9 5 3 11l6 6M4 11h10q7 0 7 7v1',
  redo: 'm15 5 6 6-6 6m5-6H10q-7 0-7 7v1',
  map: 'M2 5.5 8.5 3l7 2.5L22 3v15.5L15.5 21l-7-2.5L2 21ZM8.5 3v15.5m7-13V21',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  focus:
    'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  close: 'M5 5l14 14M5 19 19 5',
  link: 'M5 19 19 5M6 5h13v13',
  right: 'M3 12h17m-6-6 6 6-6 6',
  left: 'M21 12H4m6-6-6 6 6 6',
  copy: 'M8 8h12v13H8zM15 5V3H3v13h2',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;

const labels = {
  home: ['Back to the centre (Home)', 'Retour au centre (Début)'],
  map: ['Board map', 'Plan du tableau'],
  about: ['About', 'À propos'],
  contact: ['Contact', 'Contact'],
  papers: ['Publications', 'Publications'],
  undo: ['Undo', 'Annuler'],
  redo: ['Redo', 'Rétablir'],
  plus: ['Zoom in', 'Agrandir'],
  minus: ['Zoom out', 'Réduire'],
  reset: ['Reset zoom', 'Zoom initial'],
  hand: ['Move the board (H)', 'Déplacer le tableau (H)'],
  draw: ['Draw (D)', 'Dessiner (D)'],
  erase: ['Eraser (E)', 'Efface (E)'],
  restore: ['Restore ba = 0', 'Rétablir ba = 0'],
  forbidden: ['The forbidden eraser', 'L’efface interdite'],
  cities: ['Four stops, three cities', 'Quatre étapes, trois villes'],
  flower: ['Spin the drawing', 'Faire tourner le dessin'],
  close: ['Close', 'Fermer'],
  mckay: ['The McKay correspondence', 'La correspondance de McKay'],
  quiver: ['The McKay quiver', 'Le carquois de McKay'],
  torus: ['Knots on a torus', 'Nœuds sur un tore'],
  flow: ['Flow matching', 'Flow matching'],
  flowNotes: ['How can dust draw?', 'Comment la poussière dessine-t-elle ?'],
  galois: ['Galois in motion', 'Galois en mouvement'],
  galoisNotes: ['Why Galois?', 'Pourquoi Galois ?'],
  collisions: ['Collisions', 'Collisions'],
  collisionsNotes: ['What counts as a knock?', 'Que compte-t-on ?'],
  paths: ['Nine paths, six answers', 'Neuf chemins, six réponses'],
  ranking: ['Beat DJ Auto', 'Battez DJ Auto'],
  wukong: ['Wukong · Ranking', 'Wukong · Classement'],
  auction: ['Three Scoops', 'Trois boules'],
  white: ['White', 'Blanc'],
  gold: ['Yellow', 'Jaune'],
  blue: ['Blue', 'Bleu'],
  rose: ['Pink', 'Rose'],
};
const label = (key) => t(...labels[key]);
const pdf = () => 'Louis-Philippe-Thibault-' + lang.toUpperCase() + '.pdf';
const linkedin = 'https://www.linkedin.com/in/lpthibault/';
const email = 'louis@louispthibault.com';
const papers = [
  [
    'Classification results for n-hereditary monomial algebras',
    'Mads Hustad Sandøy & L.-P. Thibault · Journal of Pure and Applied Algebra 228 (2024)',
    'https://arxiv.org/abs/2101.12746',
  ],
  [
    'Preprojective algebra structure on skew-group algebras',
    'Advances in Mathematics 365 (2020)',
    'https://arxiv.org/abs/1603.04324',
  ],
  [
    'Tilting objects in singularity categories and levelled mutations',
    'arXiv:2004.02655 (2020)',
    'https://arxiv.org/abs/2004.02655',
  ],
  [
    'Tensor product of preprojective algebras and preprojective structure on skew-group algebras',
    'University of Toronto · 2016',
    'https://hdl.handle.net/1807/79504',
  ],
  [
    'A universal Cauchy–Riemann function on subsets of ℂⁿ × ℝᵐ',
    'Analysis 31 (2011)',
    'https://doi.org/10.1524/anly.2011.1120',
  ],
];
function translate() {
  document.documentElement.lang = lang;
  document.title = 'Louis-Philippe Thibault — ' + t('Blackboard', 'Tableau noir');
  for (const el of all('[data-i18n]')) el.textContent = label(el.dataset.i18n);
  for (const el of all('[data-action]')) {
    if (!labels[el.dataset.action]) continue;
    el.setAttribute('aria-label', label(el.dataset.action));
    if (!el.textContent.trim() || el.closest('.tools')) el.title = label(el.dataset.action);
  }
  for (const el of all('[data-language]')) el.setAttribute('aria-pressed', el.dataset.language === lang);
  for (const el of all('[data-cv]')) {
    el.href = pdf();
    el.setAttribute('aria-label', t('Download CV (PDF)', 'Télécharger le CV (PDF)'));
  }
  $('#role').textContent = t(
    'Engineering Manager, Applied ML at Shopify. PhD in Mathematics.',
    'Gestionnaire en ingénierie, apprentissage automatique appliqué chez Shopify. Doctorat en mathématiques.',
  );
  $('#board').setAttribute(
    'aria-label',
    t(
      'Blackboard. Arrow keys to pan. Use the board map to visit each experiment.',
      'Tableau noir. Utilisez les flèches pour vous déplacer et le plan pour découvrir les expériences.',
    ),
  );
  $('#tray').setAttribute('aria-label', t('Chalk tools', 'Outils de dessin'));
  for (const el of all('[data-color]')) {
    el.title = label(el.dataset.color);
    el.setAttribute('aria-label', el.title);
  }
}
function biography() {
  const history = [
    [
      t('2026 – now', 'Depuis 2026'),
      t(
        'Shopify · Engineering Manager, Applied ML',
        'Shopify · Gestionnaire en ingénierie, apprentissage automatique appliqué',
      ),
      t(
        'I lead 10 ML engineers and coach them from the first experiment to launch. My recent work includes bringing an ad auction and personalized merchant offers into production.',
        'Je dirige une équipe de 10 ingénieurs en apprentissage automatique et les accompagne de la première expérience à la mise en production. J’ai récemment piloté le lancement d’un système d’enchères et d’offres personnalisées pour les marchands.',
      ),
    ],
    [
      '2024 – 2026',
      t(
        'Shopify · Staff Machine Learning Engineer, Ads',
        'Shopify · Ingénieur staff en apprentissage automatique, publicité',
      ),
      t(
        'I worked on ad auctions and on ranking sponsored recommendations alongside organic results.',
        'J’ai travaillé sur les enchères publicitaires et le classement des recommandations commanditées parmi les résultats organiques.',
      ),
    ],
    [
      '2023 – 2024',
      t(
        'Shopify · Senior Machine Learning Engineer, Ads',
        'Shopify · Ingénieur senior en apprentissage automatique, publicité',
      ),
      t(
        'I built forecasting tools to help merchants plan campaigns and estimate their results.',
        'J’ai développé des outils de prévision pour aider les marchands à planifier leurs campagnes et à en estimer les résultats.',
      ),
    ],
    [
      '2022 – 2023',
      t('Shopify · Senior Data Scientist, Finance', 'Shopify · Scientifique des données senior, finances'),
      t(
        'I helped build models to forecast sales across Shopify stores and presented our forecasts to the CFO.',
        'J’ai contribué au développement de modèles de prévision des ventes des marchands sur Shopify et présenté nos prévisions à la direction financière.',
      ),
    ],
    [
      '2020 – 2022',
      t(
        'Bell Canada · Senior Developer, Data Science',
        'Bell Canada · Développeur principal, science des données',
      ),
      t(
        'I led a team of 10 that built a task-assignment system. It cut handle time by up to 15% and cycle time by 10%.',
        'J’ai dirigé une équipe de 10 personnes qui a créé un système d’attribution des tâches. Il a réduit le temps de traitement de 15 % au maximum et la durée du cycle de 10 %.',
      ),
    ],
    [
      '2016 – 2020',
      'NTNU · Trondheim',
      t(
        'Postdoctoral research in representation theory and homological algebra.',
        'Recherche postdoctorale en théorie des représentations et en algèbre homologique.',
      ),
    ],
    [
      '2016',
      t('University of Toronto', 'Université de Toronto'),
      t(
        'PhD in mathematics with Ragnar-Olaf Buchweitz. Vanier Scholar, 2013–2016.',
        'Doctorat en mathématiques sous la direction de Ragnar-Olaf Buchweitz. Boursier Vanier de 2013 à 2016.',
      ),
    ],
    [
      '2011',
      'Université de Montréal',
      t('B.Sc. in mathematics. Maurice L’Abbé Prize.', 'Baccalauréat en mathématiques. Prix Maurice-L’Abbé.'),
    ],
  ];
  return `<h2 id="sheet-name">Louis-Philippe Thibault</h2>
    <p>${t(
      'I live in Montréal and lead an applied machine learning team at Shopify. We work on ad auctions, automated bidding and recommendations. One question I keep coming back to is how to learn from clicks when the model itself decides what people get to see.',
      'J’habite à Montréal et je dirige une équipe d’apprentissage automatique appliqué chez Shopify. Nous travaillons sur les enchères publicitaires, les mises automatisées et les recommandations. Une question me revient souvent. Comment apprendre des clics quand le modèle lui-même choisit ce que les gens voient ?',
    )}</p>
    <p>${t(
      'I studied mathematics in Montréal and Toronto, then moved to Trondheim to do research in representation theory. The quivers on this board come from that work. When I came back to Montréal, I got my start in machine learning engineering at Bell before joining Shopify.',
      'J’ai étudié les mathématiques à Montréal et à Toronto avant de poursuivre mes recherches en théorie des représentations à Trondheim. Les carquois du tableau viennent de ces travaux. À mon retour à Montréal, j’ai fait mes débuts en ingénierie de l’apprentissage automatique chez Bell avant de rejoindre Shopify.',
    )}</p>
    <div class="actions"><a class="pill primary" href="${pdf()}" download>${icon('download')}${t('Download CV', 'Télécharger le CV')}</a>
    <button class="pill" data-action="contact">Contact</button>
    <button class="pill" data-action="papers">Publications</button></div>
    ${history.map(([date, title, text]) => `<div class="row"><small>${date}</small><span>${title}<small>${text}</small></span></div>`).join('')}`;
}
function openSheet(key) {
  if (['contact','papers','about','map'].includes(key)) window.boardStats?.open(key);
  const dialog = $('dialog');
  const sheet = $('#sheet');
  const heading = `<h2 id="sheet-name">${label(key)}</h2>`;
  if (key === 'about') sheet.innerHTML = biography();
  if (key === 'flowNotes') sheet.innerHTML = heading + flow.notes();
  if (key === 'galoisNotes' || key === 'collisionsNotes') sheet.innerHTML = heading + puzzles.notes(key);
  if (key === 'contact')
    sheet.innerHTML =
      heading +
      `
    <p>Louis-Philippe Thibault · Montréal, Canada</p>
    <a class="paper" href="mailto:${email}"><span id="contact-email">${email}</span>${icon('mail')}</a>
    <a class="paper" href="${linkedin}" target="_blank" rel="noopener"><span id="contact-profile">${t('Message me on LinkedIn', 'M’écrire sur LinkedIn')}</span>${icon('link')}</a>
    <div class="actions">
    <button class="pill" data-action="copy" data-copy="email">${icon('copy')}${t('Copy email', 'Copier l’adresse')}</button>
    <button class="pill" data-action="copy" data-copy="profile">${icon('copy')}${t('Copy profile link', 'Copier le lien du profil')}</button>
    <a class="pill" href="${pdf()}" download>${icon('download')} CV</a></div>`;
  if (key === 'papers')
    sheet.innerHTML =
      heading +
      papers
        .map(
          ([title, source, url], idx) =>
            `<a class="paper" target="_blank" rel="noopener" href="${url}"><span>${title}<small>${idx === 3 ? t('PhD thesis', 'Thèse de doctorat') + ' · ' : ''}${source}</small></span>${icon('link')}</a>`,
        )
        .join('') +
      `<div class="actions"><button class="pill" data-stop="quiver">${t('Try an example', 'Essayer un exemple')} ${icon('right')}</button></div>`;
  if (key === 'map') {
    sheet.innerHTML =
      heading +
      ['cities', 'forbidden', 'mckay', ...stops]
        .map(
          (id) =>
            `<button class="place" data-stop="${id}"><canvas width="168" height="110" aria-hidden="true"></canvas><span>${label(id)}${id === 'auction' ? t(' · Auction', ' · Enchères') : ''}</span>${icon('right')}</button>`,
        )
        .join('') +
      `<div class="actions"><button class="pill" data-action="home">${icon('focus')} ${t('Centre', 'Centre')}</button>
      <button class="pill" data-action="papers">Publications</button></div>`;
    for (const button of all('.place')) thumbnail(button.querySelector('canvas'), button.dataset.stop);
  }
  sheet.scrollTop = 0;
  dialog.showModal();
  dialog.querySelector('.close').focus({ preventScroll: true });
}
async function copyAddress(el) {
  const isEmail = el.dataset.copy === 'email';
  const value = isEmail ? email : linkedin;
  const target = $('#contact-' + el.dataset.copy);
  try {
    await navigator.clipboard.writeText(value);
    el.textContent = isEmail ? t('Email copied', 'Adresse copiée') : t('Link copied', 'Lien copié');
  } catch {
    if (!target.isConnected) return;
    target.textContent = value;
    const range = document.createRange();
    range.selectNodeContents(target);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    el.textContent = isEmail
      ? t('Email selected', 'Adresse sélectionnée')
      : t('Link selected', 'Lien sélectionné');
  }
}
