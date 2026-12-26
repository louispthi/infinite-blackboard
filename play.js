'use strict';

const play = (() => {
  const isGame = (id) => id === 'ranking' || id === 'auction' || puzzles.has(id);
  const { records, colors: vinyl } = wukong;
  const fans = [mint, rose, blue];
  const flavors = [rose, mint, gold, blue, white];
  const rounds = 8;
  const playerNames = () => [t('You', 'Vous'), 'Pip', 'Milo'];
  const roll = (n) => Math.floor(Math.random() * n);
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = roll(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // Each audience has a different mix of three kinds of fans. Their tastes
  // stay fixed for the match, so the player can learn who likes each record.
  function newShow() {
    const leads = shuffle([0, 1, 2, 0, 1, 2, roll(3), roll(3)]);
    const crowds = leads.map((lead) => {
      const second = (lead + 1 + roll(2)) % 3;
      const third = 3 - lead - second;
      const total = 4 + roll(3);
      return shuffle([...Array(total).fill(lead), ...Array(7 - total).fill(second), third]);
    });
    const match = {
      crowds,
      tastes: shuffle([0, 1, 2]),
      round: 0,
      elapsed: 0,
      scores: [0, 0],
      picked: null,
      tieStart: roll(3),
      reactions: records.map(() => fans.map(() => ({ hearts: 0, heard: 0 }))),
      finished: false,
    };
    rankRound(match);
    return match;
  }
  // Build a record profile from DJ Auto's observations before this round.
  // The model sees the mix of fans but never their hidden favourite track.
  function rankRound(match) {
    const counts = fans.map((_, i) => match.crowds[match.round].filter((fan) => fan === i).length);
    const profiles = match.reactions.map((stats) => {
      const hearts = stats.reduce((sum, s) => sum + s.hearts, 0);
      const heard = stats.reduce((sum, s) => sum + s.heard, 0);
      const popularity = (hearts + 1) / (heard + 3);
      return stats.map((s) => (s.hearts + 4 * popularity) / (s.heard + 4));
    });
    match.chart = wukong.rank(counts, profiles, match.tieStart);
    match.auto = match.chart.tracks[0].id;
  }
  let show = newShow();
  const likes = (fan, track) => show.tastes[fan] === track;
  function playRecord(track) {
    if (show.picked !== null || show.finished) return;
    const crowd = show.crowds[show.round];
    const votes = (index) => crowd.filter((fan) => likes(fan, index)).length;
    show.picked = track;
    show.points = [votes(track), votes(show.auto)];
    show.scores[0] += show.points[0];
    show.scores[1] += show.points[1];
    // Auto only gets feedback on its own top recommendation.
    for (const fan of crowd) {
      const stats = show.reactions[show.auto][fan];
      stats.heard++;
      if (likes(fan, show.auto)) stats.hearts++;
    }
    riff(track);
    startMotion();
  }
  function nextRecord() {
    if (show.round === rounds - 1) {
      show.finished = true;
      return;
    }
    show.picked = null;
    show.round++;
    rankRound(show);
  }

  function newAuction() {
    return {
      cash: [15, 15, 15],
      cones: [[], [], []],
      phase: 'ready',
      elapsed: 0,
      lot: 0,
      doubleAt: 1 + roll(3),
      price: 9,
      owner: -1,
      finished: false,
    };
  }
  let sale = newAuction();
  const tickLength = 650;
  const scoopsFor = (lot) => (lot === sale.doubleAt ? 2 : 1);
  const flavor = (lot, j) => flavors[(lot + j) % flavors.length];
  function startSale() {
    sale.phase = 'falling';
    sale.owner = -1;
    const count = scoopsFor(sale.lot);
    sale.start = min(count === 2 ? 12 : 9, max(...sale.cash));
    sale.price = sale.start;
    // The rivals commit before the descent. Each keeps enough for one coin
    // per missing scoop and has a reaction delay within its chosen price step.
    sale.offers = [1, 2].map((i) => {
      const have = sale.cones[i].length;
      const missing = max(0, 3 - have - count);
      const ceiling = sale.cash[i] - missing;
      const appetite = (count === 2 ? 6 : 2) + roll(4) + (i === 1 ? 1 : 0) + (missing === 0 ? 2 : 0);
      const price = min(sale.start, ceiling, appetite);
      return { i, price, time: (sale.start - price + 0.25 + 0.6 * Math.random()) * tickLength };
    });
    startMotion();
  }
  function takeScoop(i, price) {
    sale.owner = i;
    sale.price = price;
    sale.cash[i] -= price;
    const count = scoopsFor(sale.lot);
    for (let j = 0; j < count; j++) sale.cones[i].push(flavor(sale.lot, j));
    sale.lot++;
    sale.phase = 'landing';
    const stillNeeded = 3 - sale.cones[0].length;
    const doubleAvailable = sale.lot <= sale.doubleAt;
    const minimumCost = stillNeeded - Number(doubleAvailable && stillNeeded >= 2);
    sale.finished = sale.cones[i].length >= 3 || sale.cash[0] < minimumCost;
    tone(i === 0 ? 660 : 247, 0, 0.22);
    tone(i === 0 ? 880 : 196, 0.12, 0.3);
    startMotion();
  }
  function buy() {
    if (sale.phase === 'landing') return;
    if (sale.finished) reset();
    else if (sale.phase === 'ready') startSale();
    else if (sale.price <= sale.cash[0]) takeScoop(0, sale.price);
  }

  let sound = null;
  function tone(hz, delay, length, wave = 'sine') {
    if (!sound) return;
    const osc = sound.createOscillator(),
      gain = sound.createGain();
    const start = sound.currentTime + delay;
    osc.type = wave;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.075, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(sound.destination);
    osc.start(start);
    osc.stop(start + length + 0.01);
  }
  function riff(track) {
    const melodies = [
      [147, 147, 220, 294, 262, 220, 147],
      [196, 392, 247, 392, 294, 440, 392, 294],
      [262, 311, 392, 466, 440, 349],
    ];
    const swing = [0.16, 0.145, 0.19][track];
    melodies[track].forEach((note, i) => {
      const delay = swing * i + (track === 2 && i % 2 ? 0.055 : 0);
      tone(note, delay, 0.23, track === 0 ? 'triangle' : 'sine');
      if (i % 2 === 0) tone(note / 2, delay, 0.31, 'triangle');
    });
  }
  function toggleAudio() {
    if (sound) {
      sound.close();
      sound = null;
    } else {
      sound = new AudioContext();
      sound.resume();
      tone(523, 0, 0.22);
    }
    controls();
  }
  // Time only advances while this patch of the board is in play.
  let previous = 0;
  lab.addEventListener('keydown', (event) => {
    if (isGame(active) && event.key === 'Enter' && event.repeat) event.preventDefault();
  });
  lab.addEventListener(
    'touchstart',
    (event) => {
      if (!isGame(active)) return;
      // Mobile browsers can redirect a tap in the gap to the nearest record.
      const button = event.target.closest('button');
      const { clientX, clientY } = event.changedTouches[0];
      if (button && !button.contains(document.elementFromPoint(clientX, clientY))) event.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isGame(active)) {
      previous = performance.now();
      invalidate();
    }
  });
  $('dialog').addEventListener('close', () => {
    if (isGame(active)) invalidate();
  });
  function startMotion() {
    const match = active === 'ranking' ? show : sale;
    match.elapsed = 0;
    previous = performance.now();
    controls();
    invalidate();
  }
  function tick(now) {
    if (!isGame(active) || animation || mcBack) return;
    const dt = clamp(now - previous, 0, 90);
    previous = now;
    if (document.hidden || $('dialog[open]')) return;
    if (puzzles.has(active)) return puzzles.tick(dt);
    if (active === 'ranking') {
      if (show.picked === null || show.finished) return;
      show.elapsed += dt;
      if (show.elapsed >= 1490) {
        nextRecord();
        controls();
      }
    } else if (sale.phase === 'falling') {
      sale.elapsed += dt;
      const first = sale.offers[0].time < sale.offers[1].time ? sale.offers[0] : sale.offers[1];
      if (sale.elapsed >= first.time) takeScoop(first.i, first.price);
      else {
        const price = sale.start - Math.floor(sale.elapsed / tickLength);
        if (price !== sale.price) {
          sale.price = price;
          tone(220 + price * 24, 0, 0.1);
          controls();
        }
      }
    } else if (sale.phase === 'landing') {
      sale.elapsed += dt;
      if (sale.elapsed >= 800) {
        sale.phase = 'ready';
        controls();
      }
    } else return;
    invalidate();
  }
  let djSoundBeforeModel = false;
  function leave(inspectingModel = false) {
    djSoundBeforeModel = inspectingModel && !!sound;
    sound?.close();
    sound = null;
    previous = 0;
  }
  function reset() {
    if (active === 'ranking') show = newShow();
    else sale = newAuction();
    startMotion();
  }

  function controls() {
    const dj = active === 'ranking';
    const status = $('#play-status'),
      soundButton = $('#play-sound');
    const again = t('Play again', 'Rejouer');
    soundButton.setAttribute('aria-pressed', !!sound);
    soundButton.textContent = sound ? t('Sound on', 'Son activé') : t('Sound off', 'Son coupé');
    if (puzzles.has(active)) return puzzles.update();
    if (dj) {
      const [you, auto] = show.scores;
      const playing = show.picked !== null;
      const result =
        you === auto
          ? t('A tie!', 'Égalité !')
          : you > auto
            ? t('You win!', 'Gagné !')
            : t('DJ Auto wins', 'DJ Auto gagne');
      status.textContent = show.finished
        ? result
        : playing
          ? t('You +', 'Vous +') + show.points[0] + '   ·   DJ Auto +' + show.points[1]
          : t('Pick a record. Win hearts.', 'Choisissez un disque. Gagnez des cœurs.');
      const tracks = show.chart.tracks;
      const tied = tracks[0].hearts === tracks[2].hearts;
      const order = tied
        ? t('First pick at random', 'Premier choix au hasard')
        : tracks.map((track, i) => i + 1 + ' ' + records[track.id]).join('   ');
      $('#dj-order span').textContent = order;
      $('#dj-order').setAttribute(
        'aria-label',
        t('See Wukong’s ranking', 'Voir le classement de Wukong') + ' · ' + order,
      );
      for (const el of all('[data-record]')) {
        el.setAttribute('aria-disabled', playing);
        el.classList.toggle('on-air', playing && +el.dataset.record === show.picked);
      }
      $('#records').style.visibility = show.finished ? 'hidden' : 'visible';
      $('#encore').hidden = !show.finished;
      $('#encore').textContent = again;
      if (show.finished && document.activeElement !== $('#play-sound'))
        $('#encore').focus({ preventScroll: true });
      const crowd = show.crowds[show.round];
      const kinds = t(['Cats', 'Rabbits', 'Bears'], ['Chats', 'Lapins', 'Ours']);
      const audience = kinds.map((name, i) => name + ' ' + crowd.filter((f) => f === i).length).join(', ');
      $('#play-score').textContent = [
        t('You ', 'Vous ') + you,
        'DJ Auto ' + auto + ' · ' + records[show.auto],
        audience,
      ].join('. ');
    } else {
      const button = $('#buy');
      const falling = sale.phase === 'falling';
      const outbid = falling && sale.price > sale.cash[0];
      const waiting = sale.phase === 'landing';
      const names = playerNames();
      const winner = sale.cones.findIndex((cone) => cone.length >= 3);
      let message = t('First to three scoops', 'Trois boules pour gagner');
      if (falling)
        message =
          scoopsFor(sale.lot) === 2
            ? t('Double scoop!', 'Boule double !')
            : t('The price is falling…', 'Le prix baisse…');
      else if (winner >= 0)
        message = winner === 0 ? t('You win!', 'Gagné !') : names[winner] + t(' wins!', ' gagne !');
      else if (sale.finished) message = t('Too few coins!', 'Plus assez de pièces !');
      else if (sale.owner >= 0)
        message =
          names[sale.owner] + t(' paid ', ' ' + (sale.owner === 0 ? 'avez payé ' : 'a payé ')) + sale.price;
      status.textContent = message;
      button.setAttribute('aria-disabled', waiting || outbid);
      button.textContent = waiting
        ? t('Sold!', 'Vendu !')
        : sale.finished
          ? again
          : falling
            ? outbid
              ? t('Wait', 'Attendez')
              : t('Buy for ', 'Acheter pour ') + sale.price
            : sale.lot
              ? t('Next scoop', 'Boule suivante')
              : t('Start auction', 'Lancer l’enchère');
      $('#play-score').textContent = names
        .map((name, i) => {
          const count = sale.cones[i].length;
          const scoops = count === 1 ? t('scoop', 'boule') : t('scoops', 'boules');
          const coins = sale.cash[i] === 1 ? t('coin', 'pièce') : t('coins', 'pièces');
          return `${name} · ${count} ${scoops}, ${sale.cash[i]} ${coins}`;
        })
        .join('. ');
    }
  }
  function mount() {
    const dj = active === 'ranking';
    if (dj && djSoundBeforeModel) {
      sound = new AudioContext();
      sound.resume();
    }
    djSoundBeforeModel = false;
    if (puzzles.has(active)) {
      puzzles.mount();
      $('#play-sound').onclick = toggleAudio;
      previous = performance.now();
      lab.hidden = false;
      controls();
      invalidate();
      return;
    }
    lab.innerHTML = `<div class="play-nav">
      <button data-action="exit" class="pill">${icon('left')}${t('Board', 'Tableau')}</button>
      <button id="play-sound" class="pill"></button>
      <button id="restart" class="pill" aria-label="${t('Restart', 'Recommencer')}">${icon('resetGame')}</button></div>
      <h2 id="lab-name">${label(active)}</h2>
      ${dj ? `<button id="dj-order" data-stop="wukong">Wukong <span></span>${icon('right')}</button>` : ''}
      <div id="playfield" aria-hidden="true"></div>
      <div class="play-controls">
        <div role="status"><span id="play-status"></span><span id="play-score" class="sr"></span></div>
        ${
          dj
            ? `<div id="records">${records.map((name, i) => `<button data-record="${i}"><canvas width="256" height="256" aria-hidden="true"></canvas>${name}</button>`).join('')}</div><button class="play-button" id="encore" hidden></button>`
            : '<button class="play-button" id="buy"></button>'
        }
      </div>`;
    $('#play-sound').onclick = toggleAudio;
    $('#restart').onclick = reset;
    if (dj) {
      for (const button of all('[data-record]')) {
        const i = Number(button.dataset.record);
        drawRecord(button.querySelector('canvas'), i);
        button.onclick = () => playRecord(i);
      }
      $('#encore').onclick = () => {
        reset();
        $('[data-record]').focus({ preventScroll: true });
      };
    } else $('#buy').onclick = buy;
    previous = performance.now();
    lab.hidden = false;
    controls();
    invalidate();
  }

  // All the characters and prizes are drawn with the board's chalk strokes.
  function heart(x, y, r, color) {
    const path = sample(46, (u) => {
      const a = u * tau;
      return [
        x + r * sin(a) ** 3,
        y - (r * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a))) / 16,
      ];
    });
    trace(path, color, 1.2, 0.2);
    pen.fillStyle = color;
    pen.fill();
  }
  function note(x, y, tilt, color) {
    group(x, y, tilt, 1, () => {
      dot(0, 0, 4, color);
      trace(
        [
          [3, 0],
          [3, -15],
          [9, -11],
        ],
        color,
        2,
        0.2,
      );
    });
  }
  function drawRecord(canvas, i) {
    const main = pen;
    pen = canvas.getContext('2d');
    pen.setTransform(2.3, 0, 0, 2.3, 128, 128);
    pen.lineCap = pen.lineJoin = 'round';
    seed = 100 + i;
    const c = vinyl[i];
    dot(0, 0, 49, '#0b1515');
    ring(0, 0, 50, c, 1.6);
    for (let r = 25; r <= 48; r += 3) {
      faded(0.28, () => ring(0, 0, r, c, 0.65));
      for (const a of [0, Math.PI]) {
        faded(0.68, () =>
          trace(
            sample(16, (u) => [r * cos(a + u * 0.53 - 1.1), r * sin(a + u * 0.53 - 1.1)]),
            white,
            0.84,
            0.16,
          ),
        );
      }
    }
    dot(0, 0, 21, c);
    ring(0, 0, 21, c, 1.6);
    const charcoal = '#182422';
    if (i === 0) {
      trace(
        [
          [6, -14],
          [-10, 2],
          [0, 1],
          [-5, 14],
          [10, -4],
          [1, -3],
          [6, -14],
        ],
        charcoal,
        1.2,
        0.28,
      );
      pen.fillStyle = charcoal;
      pen.fill();
    } else if (i === 1) {
      trace(
        sample(56, (u) => [14 * cos(tau * u) ** 3, 14 * sin(tau * u) ** 3]),
        charcoal,
        2,
        0.18,
      );
      dot(9, -9, 2, charcoal);
    } else {
      trace(
        [
          [-7, 8],
          [-7, -7],
          [7, -11],
          [7, 5],
        ],
        charcoal,
        2.3,
        0.23,
      );
      dot(-10, 8, 4, charcoal);
      dot(4, 5, 4, charcoal);
    }
    pen = main;
  }
  function face(happy, color) {
    for (const x of [-9, 9]) {
      if (happy) trace(arcPoints([x - 3, 1], [x + 3, 1], [x, -6], 10), color, 2, 0.18);
      else dot(x, -1, 2.5, color);
    }
    if (happy) {
      trace(arcPoints([-6, 6], [6, 6], [0, 25], 16), color, 1.7, 0.2);
      line(-6, 6, 6, 6, color, 1.6, 0.12);
    } else trace(arcPoints([-4, 6], [4, 6], [0, 10], 12), color, 1.7, 0.19);
  }
  function listener(kind, happy, beat) {
    const c = fans[kind];
    const slate = '#152422';
    // Ears, paws, headphones.
    for (const side of [-1, 1]) {
      group(side * 13, -17, side * 0.2, 1, () => {
        if (kind === 0) {
          const path = [
            [-10, 1],
            [side * 6, -18],
            [10, 5],
          ];
          trace(path, c, 2.2, 0.45);
          pen.fillStyle = slate;
          pen.fill();
          line(0, -3, side * 4, -10, c, 2);
        } else {
          const h = kind === 1 ? 16 : 8;
          const ear = sample(26, (t) => [8 * cos(t * tau), -h * 0.6 + h * sin(t * tau)]);
          trace(ear, c, 2.2, 0.4);
          faded(0.18, () => {
            pen.fillStyle = c;
            pen.fill();
          });
          if (kind === 1) line(0, -18, 0, -6, c, 2);
        }
      });
      const handY = happy ? -21 + beat * 4 : 20;
      line(15 * side, 23, 34 * side, handY, c, 2.5);
      dot(34 * side, handY, 3.3, c);
    }
    trace(arcPoints([-26, 0], [26, 0], [0, -56], 30), white, 2.2, 0.48);
    const head = sample(52, (t) => [24 * cos(t * tau), 21 * sin(t * tau)]);
    trace(head, c, 2.45, 0.38);
    pen.fillStyle = slate;
    pen.fill();
    faded(0.13, () => {
      pen.fillStyle = c;
      pen.fill();
    });
    for (const side of [-1, 1]) {
      line(26 * side, -5, 26 * side, 5, white, 5, 0.42);
      line(15 * side, 6, 18 * side, 5, rose, 1.8, 0.4);
    }
    face(happy, white);
  }
  function audience() {
    const playing = show.picked !== null;
    const motion = playing && !reduce.matches && !show.finished;
    const beat = motion ? show.elapsed / 102 : 0;
    const you = t('You', 'Vous');
    for (let side = 0; side < 2; side++) {
      const c = side ? blue : gold;
      const x = side ? 148 : -148;
      const score = show.scores[side];
      const song = side ? show.auto : show.picked;
      lettering(side ? 'DJ Auto' : you, x - 31, -113, 24, c, -0.03, 600);
      heart(x + 31, -114, 8, c);
      lettering(String(score), x + 59, -113, 27, white, 0.03, 600);
      if (song !== null) lettering(records[song], x, -86, 19, vinyl[song], -0.04, 560);
    }
    lettering(show.round + 1 + ' / ' + rounds, 0, -110, 22, white, 0.03);
    for (const [i, kind] of show.crowds[show.round].entries()) {
      const yes = playing && likes(kind, show.picked);
      const phase = beat + i * 0.95;
      const jump = motion && yes ? abs(sin(phase)) * 11 : 0;
      const x = ((i % 4) - 1.5) * 104 + (i < 4 ? -15 : 15);
      const y = (i < 4 ? 4 : 98) - jump;
      group(x, y, yes ? 0.16 * sin(phase) : 0.075 * cos(i * 4), 1, () => listener(kind, yes, sin(phase)));
      if (yes) heart(x + 27, y - 37 - jump * 0.33, 9, rose);
      if (yes && motion) note(x - 34, y - 35 - jump, 0.3, vinyl[show.picked]);
    }
    for (const side of [-1, 1]) {
      note(side * 213, 42, -side * 0.42, gold);
      note(side * 202, 64, side * 0.24, white);
    }
  }
  function scoop(x, y, col, r = 25) {
    group(x, y, 0, r / 25, () => {
      const path = sample(34, (t) => [-25 * cos(t * Math.PI), -25 * sin(t * Math.PI)]);
      for (let j = 0; j < 5; j++) {
        path.push(...sample(10, (t) => [25 - 10 * j - 10 * t, 6 * sin(Math.PI * t)]));
      }
      trace(path, col, 2.2, 0.35);
      pen.fillStyle = '#1c2a2a';
      pen.fill();
      faded(0.32, () => {
        pen.fillStyle = col;
        pen.fill();
      });
      for (let j = 0; j < 11; j++) {
        const u = -17 + ((j * 13) % 32),
          v = -3 - ((j * 7) % 15);
        line(u, v, u + 3, v + (j % 2 ? 2 : -2), j % 3 ? white : col, 1.9, 0.35);
      }
    });
  }
  function cone(happy, color) {
    const edge = [
      [-31, 0],
      [0, 67],
      [31, 0],
      [-31, 0],
    ];
    trace(edge, gold, 2.8, 0.47);
    faded(0.18, () => {
      pen.fillStyle = gold;
      pen.fill();
    });
    for (let i = 1; i < 6; i++) {
      const x = 31 * (1 - i / 6),
        y = (i * 67) / 6;
      for (const side of [-1, 1])
        faded(0.4, () => line(x * side, y, side * (x - i * 8), y - i * 9, gold, 1.25));
    }
    dot(0, 17, 14, '#433e2a');
    group(0, 16, 0, 0.87, () => face(happy, white));
    for (const side of [-1, 1]) {
      const v = happy ? -8 : 34;
      line(side * 22, 18, side * 44, v, color, 2.45);
      dot(side * 44, v, 3, color);
    }
  }
  function auctionScene() {
    const { elapsed } = sale;
    const positions = [0, -148, 148];
    const moving = sale.phase === 'landing' && !reduce.matches;
    const flying = moving && elapsed < 480;
    const flight = clamp(elapsed / 480, 0, 1);
    const count = scoopsFor(sale.owner < 0 ? sale.lot : sale.lot - 1);
    const owners = playerNames();
    const colors = [gold, blue, rose];
    for (let i = 0; i < 3; i++) {
      const x = positions[i];
      const tower = sale.cones[i];
      const happy = sale.owner === i && !flying;
      const bounce = happy && moving ? 9 * sin((flight * 480 - elapsed) * 0.02) : 0;
      group(x, 30 + bounce, 0, 1, () => {
        cone(happy, colors[i]);
        for (let j = 0; j < max(3, tower.length); j++) {
          const y = -5 - 28 * j;
          if (j < tower.length) {
            if (!(flying && i === sale.owner && j >= tower.length - count)) scoop(0, y, tower[j], 30 - j * 2);
          } else if (!sale.finished)
            faded(0.28, () =>
              dash(() =>
                trace(
                  sample(28, (u) => [-26 * cos(Math.PI * u), y - 25 * sin(Math.PI * u)]),
                  white,
                  1.55,
                  0.44,
                ),
              ),
            );
        }
      });
      lettering(owners[i], x - 20, 126, 24, colors[i], -0.03, 600);
      dot(x + 18, 124, 8, gold);
      ring(x + 18, 124, 5, '#765634', 1);
      lettering(String(sale.cash[i]), x + 43, 126, 24, white, 0.03, 590);
    }
    if (sale.owner < 0) {
      for (let j = 0; j < count; j++) scoop(0, -100 - 26 * j, flavor(sale.lot, j), count === 2 ? 27 : 32);
      if (count === 2) lettering('×2', -76, -111, 30, gold, -0.14, 620);
      if (sale.phase === 'falling') {
        const progress = 1 - (elapsed % tickLength) / tickLength;
        if (!reduce.matches)
          trace(
            sample(55, (t) => [49 * sin(tau * t * progress), -112 - 49 * cos(tau * t * progress)]),
            gold,
            2.4,
            0.36,
          );
        lettering(String(sale.price), 88, -110, 45, gold, -0.06, 600);
        dot(114, -111, 9, gold);
        ring(114, -111, 6, '#765634', 1.2);
      } else {
        for (const dir of [-1, 1])
          dash(() => arrow([dir * 46, -119], [dir * 141, -74], [dir * 125, -139], white, 1.8, 10));
      }
    } else if (flying) {
      const i = sale.owner;
      for (let j = 0; j < count; j++) {
        const layer = sale.cones[i].length - count + j;
        const y = (-100 - 26 * j) * (1 - flight) + (25 - 28 * layer) * flight - 20 * sin(flight * Math.PI);
        scoop(positions[i] * flight, y, sale.cones[i][layer], 30 - layer * 2);
      }
    } else {
      const i = sale.owner;
      const top = 1 - 28 * sale.cones[i].length;
      const x = positions[i];
      for (let j = -2; j <= 2; j++) {
        const a = j * 0.47;
        line(x + 36 * sin(a), top - 20 * cos(a), x + 51 * sin(a), top - 33 * cos(a), colors[i], 2.3);
      }
    }
  }
  function fanIcon(canvas, kind) {
    const main = pen,
      saved = seed;
    pen = canvas.getContext('2d');
    pen.lineJoin = pen.lineCap = 'round';
    pen.setTransform(1.4, 0, 0, 1.4, 58, 62);
    seed = 78;
    listener(kind, false, 0);
    seed = saved;
    pen = main;
  }
  function ranking() {
    if (active === 'ranking' && pen.canvas === board) return audience();
    for (let i = 0; i < 3; i++) group((i - 1) * 132, 0, (i - 1) * 0.13, 1.7, () => listener(i, i === 1, 0));
    heart(54, -70, 12, rose);
    note(-119, -69, 0.2, gold);
    note(98, -43, -0.25, white);
  }
  function auction() {
    if (active === 'auction' && pen.canvas === board) return auctionScene();
    for (let i = 0; i < 3; i++) {
      group((i - 1) * 128, 0, (i - 1) * 0.13, 1.2, () => {
        cone(i === 1, flavors[i]);
        for (let j = 0; j <= i; j++) scoop(0, -5 - j * 28, flavors[i + j]);
      });
    }
  }
  return { isGame, mount, tick, leave, tone, ranking, auction, fanIcon, currentChart: () => show.chart };
})();
