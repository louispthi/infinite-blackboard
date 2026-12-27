// The blackboard never depends on the notebook being online.
(() => {
  const foldedRow = (row) => (narrow ? cityRows[row] : [0, 0]);
  if (atlasMode) {
    // Use the real renderer for the owner's read-only map. Its camera is independent.
    document.body.classList.add('atlas');
    window.atlas = {
      move(x, y, z) {
        Object.assign(camera, { x, y, z });
        invalidate();
      },
      units() {
        return scale;
      },
      center(id) {
        return places[id] || { x: 0, y: 0 };
      },
      project(frame, u, v) {
        let x = u,
          y = v;
        if (frame !== 'board') {
          const city = frame.startsWith('cities');
          const p = places[city ? 'cities' : frame];
          const [dx, dy] = city ? foldedRow(Number(frame.endsWith('2'))) : [0, 0];
          x = p.x + p.size * ((u + dx) * cos(p.angle) - (v + dy) * sin(p.angle));
          y = p.y + p.size * ((u + dx) * sin(p.angle) + (v + dy) * cos(p.angle));
        }
        return [(x - camera.x) * zoom() + width / 2, (y - camera.y) * zoom() + height / 2];
      },
    };
    return;
  }
  if (window.parent !== window) return;
  const badge = $('#remember'),
    panel = $('#memory');
  const pref = 'analytics-v1';
  let choice = settings.read(pref, 'off');
  let enabled = false,
    queue = [],
    sending,
    timer,
    listeners,
    settle;
  let section = 'board',
    sheet = '',
    lastInput,
    clock,
    remainder = 0;
  let busy = false,
    generation = 0;
  const date = (s) => new Date(s * 1000).toLocaleString(lang === 'fr' ? 'fr-CA' : 'en-CA');
  const domains = [
    'google.com',
    'bing.com',
    'duckduckgo.com',
    'github.com',
    'linkedin.com',
    'reddit.com',
    'news.ycombinator.com',
    'x.com',
    'facebook.com',
  ];
  function context() {
    let source = 'direct';
    if (document.referrer) {
      source = 'other';
      try {
        const h = new URL(document.referrer).hostname;
        source =
          h === location.hostname
            ? 'internal'
            : domains.find((d) => h === d || h.endsWith('.' + d)) || 'other';
      } catch {}
    }
    const a = navigator.userAgent;
    const browser = /Edg/.test(a)
      ? 'Edge'
      : /Firefox|FxiOS/.test(a)
        ? 'Firefox'
        : /Chrome|CriOS/.test(a)
          ? 'Chrome'
          : /Safari/.test(a)
            ? 'Safari'
            : 'Other';
    const os = /Android/.test(a)
      ? 'Android'
      : /iP(ad|od|hone)/.test(a)
        ? 'iOS'
        : /Windows/.test(a)
          ? 'Windows'
          : /Macintosh/.test(a)
            ? 'macOS'
            : /Linux/.test(a)
              ? 'Linux'
              : 'Other';
    const device = /iPad|Tablet|Android(?!.*Mobile)/.test(a)
      ? 'Tablet'
      : /Mobi|iPhone/.test(a)
        ? 'Mobile'
        : os === 'Other'
          ? 'Other'
          : 'Desktop';
    return { source, browser, os, device };
  }
  async function request(action, data = {}) {
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch('/insights.php', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        cache: 'no-store',
        redirect: 'error',
        signal: ctl.signal,
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', 'X-Board': '1' },
        body: JSON.stringify({ action, ...data }),
      });
      if (!res.ok) throw res.status;
      return await res.json();
    } finally {
      clearTimeout(timeout);
    }
  }
  function position(key, point) {
    if (underneath || ['map', 'about', 'contact', 'papers'].includes(key)) return;
    let [x, y] = point || [camera.x, camera.y];
    let frame = key === 'mckay' ? 'symmetry' : key;
    if (!places[frame]) frame = inkAnchor(x, y)?.id || 'board';
    if (frame !== 'board') {
      [x, y] = !point && frame !== 'cities' && key !== 'board' ? [0, 0] : local(frame, x, y);
      if (frame === 'cities') {
        const row = Number((narrow ? y : x) > 0);
        const [dx, dy] = foldedRow(row);
        frame += row + 1;
        x -= dx;
        y -= dy;
      }
    }
    if (max(abs(x), abs(y)) > 1e6) return;
    return [frame, round(x / 16) * 16, round(y / 16) * 16, clamp(round(Math.log2(camera.z)), -3, 12)];
  }
  function current() {
    if ($('dialog[open]') === $('dialog') && sheet) return sheet;
    if (mcBack) return 'mckay';
    if (underneath) return 'garden';
    if (active) return active;
    if (camera.z > 1.15) {
      const id = inkAnchor(camera.x, camera.y)?.id;
      if (id) return id === 'symmetry' ? 'mckay' : id;
    }
    return 'board';
  }
  function add(kind, key, element = 'none', seconds = 0, pos) {
    if (!enabled || queue.length >= 24) return;
    const time = Date.now();
    const last = queue.at(-1);
    if (
      last &&
      kind === 'click' &&
      last.element === element &&
      last.section === key &&
      time - last.time < 800
    )
      return;
    queue.push({ kind, section: key, element, seconds, pos, time });
  }
  function accrue() {
    const now = Date.now();
    const dt = Math.max(0, Math.min(now, lastInput + 30000) - clock);
    clock = now;
    if (dt && !panel.open) {
      remainder += dt;
      const seconds = min(30, Math.floor(remainder / 1000));
      if (seconds) add('active', section, 'none', seconds, position(section));
      remainder %= 1000;
    }
  }
  function syncSection() {
    const next = current();
    if (next !== section) {
      accrue();
      section = next;
      remainder = 0;
    }
  }
  function forget() {
    choice = 'off';
    settings.write(pref, choice);
    stop();
    labelBadge();
  }
  function flush() {
    if (!enabled || !queue.length || sending) return sending;
    const now = Date.now(),
      epoch = generation;
    const events = queue
      .splice(0)
      .map(({ time, ...e }) => ({ ...e, age: clamp(round((now - time) / 1000), 0, 60) }));
    sending = request('track', { ...context(), events })
      .catch((code) => {
        if (code === 410 && epoch === generation) forget();
      })
      .finally(() => {
        sending = null;
      });
    return sending;
  }
  function control(name) {
    add('click', current(), name);
  }
  function navigation(kind) {
    clearTimeout(settle);
    settle = setTimeout(() => {
      if (!enabled || panel.open) return;
      syncSection();
      add(kind, section, 'none', 0, position(section, [camera.x, camera.y]));
    }, 650);
  }
  function onClick(event) {
    const el = event.target.closest('button,a');
    if (!el || el.closest('#remember,#memory')) return;
    const d = el.dataset;
    if (el.matches('a'))
      return control(
        el.hasAttribute('download')
          ? 'cv'
          : el.protocol === 'mailto:'
            ? 'mail'
            : el.hostname.endsWith('linkedin.com')
              ? 'network'
              : 'paper',
      );
    if (d.stop) return; // visit() captures keyboard and map navigation too
    if (d.action && ['map', 'about', 'contact', 'papers'].includes(d.action)) return;
    if (['plus', 'minus', 'reset'].includes(d.action)) navigation('zoom');
    if (d.action || d.language || d.do) return control(d.action || d.language || d.do);
    for (const key of ['color', 'shape', 'record', 'mass', 'place', 'crowd'])
      if (key in d) return control(key);
    if (
      [
        'play-sound',
        'restart',
        'encore',
        'buy',
        'flow-run',
        'flow-field',
        'flow-why',
        'puzzle-why',
        'loopL',
        'loopR',
        'ade-sound',
        'ade-info',
        'ade-ring',
        'ade-back',
      ].includes(el.id)
    )
      control(el.id);
  }
  function stop() {
    enabled = false;
    generation++;
    queue = [];
    listeners?.abort();
    clearInterval(timer);
    clearTimeout(settle);
    delete window.boardStats;
  }
  function start() {
    if (enabled) return;
    enabled = true;
    listeners = new AbortController();
    section = current();
    clock = Date.now();
    lastInput = !panel.open && document.hasFocus() ? clock : 0;
    remainder = 0;
    const on = (target, name, fn) =>
      target.addEventListener(name, fn, { capture: true, passive: true, signal: listeners.signal });
    window.boardStats = {
      open(key) {
        accrue();
        if (['map', 'about', 'contact', 'papers'].includes(key)) sheet = key;
        section = key;
        remainder = 0;
        add('open', key);
      },
      gesture(kind) {
        if (kind === 'pan' || kind === 'diagram') navigation('pan');
        else if (kind === 'ink') control(tool === 'erase' ? 'erase' : 'draw');
        else if (['spin', 'sketch', 'twist'].includes(kind)) control(kind === 'twist' ? 'flower' : kind);
      },
      control,
      milestone(name) {
        add('milestone', current(), name);
      },
    };
    const wake = (event) => {
      if (panel.open || event.target?.closest?.('#remember')) return;
      const now = Date.now();
      if (now - lastInput > 30000) {
        accrue();
        syncSection();
      }
      lastInput = now;
    };
    for (const name of ['pointerdown', 'keydown', 'wheel']) on(document, name, wake);
    on(document, 'click', onClick);
    on(board, 'wheel', () => navigation('zoom'));
    on(board, 'touchend', (e) => {
      if (e.touches.length === 1) navigation('zoom');
    });
    on(document, 'keydown', (e) => {
      if ($('dialog[open]') || e.target.matches('input') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.startsWith('Arrow')) navigation('pan');
      if (['+', '=', '-'].includes(e.key)) navigation('zoom');
    });
    on(document, 'change', (e) => {
      if (!panel.open && e.target.matches('input[type=range]')) control('parameter');
    });
    let down;
    on(board, 'pointerdown', (e) => {
      down = [e.clientX, e.clientY];
    });
    on(board, 'pointerup', (e) => {
      if (!down || hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || tool !== 'hand') return;
      const pt = toWorld(e.clientX, e.clientY);
      const id = active || hit(...pt);
      const key = id === 'flower' ? 'garden' : id || 'board';
      if (key === 'garden') return control('flower');
      // Signposts are links on the open canvas, separate from their distant exhibits.
      const frameKey = !active && signpostAt(...pt) ? 'board' : key;
      add('click', key, 'experiment', 0, position(frameKey, pt));
    });
    const pause = () => {
      accrue();
      lastInput = 0;
      flush();
    };
    on(window, 'pagehide', pause);
    on(window, 'blur', (e) => {
      if (e.target === window) pause();
    });
    on(document, 'visibilitychange', () => {
      if (document.hidden) pause();
    });
    on(window, 'focus', (e) => {
      if (e.target === window) clock = Date.now();
    });
    on(document, 'click', () => queueMicrotask(syncSection));
    on(document, 'keyup', syncSection);
    on(document, 'close', syncSection);
    timer = setInterval(() => {
      if (!document.hidden && document.hasFocus() && !panel.open) {
        syncSection();
        accrue();
      }
      flush();
    }, 15000);
    add('page', section);
    flush();
  }
  function labelBadge() {
    badge.hidden = false;
    badge.querySelector('span').textContent = t('Memory', 'Mémoire');
    badge.classList.toggle('remembering', enabled);
    badge.setAttribute('aria-label', t('What does this board remember?', 'Que retient le tableau ?'));
  }
  const policy = () =>
    t(
      'Louis-Philippe Thibault uses these optional records to understand which experiments people explore and whether browsers return. Stored on PlanetHoster for up to 90 days. The non-identifying opt-in or deletion preference stays in local storage. Only the site owner and hosting processors have access. No sale, ad tracking or geolocation. Server logs and backups are managed separately by the host and may contain IP addresses. For access, correction, deletion or complaints, contact the privacy lead at louis@louispthibault.com.',
      'Louis-Philippe Thibault utilise ces données facultatives pour comprendre les expériences explorées et les retours des navigateurs. Conservation chez PlanetHoster pendant au plus 90 jours. Votre choix de participation ou de suppression reste dans le stockage local, sans identifiant. Accès limité au propriétaire et aux prestataires d’hébergement. Aucune vente, publicité ciblée ou géolocalisation. Les journaux et sauvegardes de l’hébergeur sont distincts et peuvent contenir des adresses IP. Pour accéder à vos données, les rectifier, les supprimer ou déposer une plainte, écrivez au responsable de la protection des renseignements personnels à louis@louispthibault.com.',
    );
  function render(note = '') {
    labelBadge();
    const pending = choice === 'erase';
    const optedIn = choice === 'yes';
    panel.innerHTML = `
      <button class="close" id="memClose" aria-label="${t('Close', 'Fermer')}">${icon('close')}</button>
      <div class="memo-kicker">${t('A small experiment  ·  browser memory', 'Petite expérience  ·  mémoire du navigateur')}</div>
      <h2 id="memoryTitle">${t('What stays on the board?', 'Que retient le tableau ?')}</h2>
      <div class="memo-diagram">
        <span>∅</span><i></i><b>30 min<small>${t('session', 'session')}</small></b><i></i>
        <b>90 ${t('days', 'jours')}<small>${t('browser', 'navigateur')}</small></b>
      </div>
      <p>${t('Chalk marks and language stay in this browser. With your permission, two first-party cookies let me count visits and see how this board is explored.', 'Les traits et la langue restent dans ce navigateur. Avec votre accord, deux témoins internes me permettent de compter les visites et de comprendre votre parcours.')}</p>
      <p>${t('I record sections, actions, approximate board locations, active time, known referral sites, browser family, operating system and device category. No raw links, drawings or IPs in analytics.', 'Je mesure les rubriques, actions, positions approximatives, temps actif, sites référents connus, familles de navigateurs, systèmes et types d’appareils. Aucun lien brut, dessin ou adresse IP dans ces mesures.')}</p>
      <details><summary>${t('How it works & privacy', 'Fonctionnement et confidentialité')}</summary>
        <p>${t('A random browser ID lasts 90 days from opt-in. A second ID resets after 30 minutes of inactivity. Your browser sends these automatically. Page scripts cannot read their values. Clearing cookies breaks the link and prevents later self-service deletion.', 'Un identifiant aléatoire dure 90 jours à compter de votre accord. Le second change après 30 minutes d’inactivité. Votre navigateur les envoie automatiquement. Les scripts de la page ne peuvent pas lire leur valeur. Effacer les témoins rompt le lien et empêche une suppression ultérieure en libre-service.')}</p>
        <p>${policy()}</p>
      </details>
      <details><summary>${t('Try the cookie clock', 'Essayer l’horloge des témoins')}</summary>
        <p>${t('Imagine opting in now, then coming back after…', 'Imaginez donner votre accord et revenir après…')}</p>
        <input type="range" id="clockTest" aria-label="${t('Simulated absence', 'Absence simulée')}" min="0" max="5" value="2">
        <output id="clockAnswer" for="clockTest"></output>
      </details>
      <p role="status" id="memNote"></p>
      ${
        optedIn || pending
          ? `
        <button class="pill" id="forgetMe">${pending ? t('Retry erasure', 'Réessayer la suppression') : t('Withdraw & erase my history', 'Retirer mon accord et effacer mes données')}</button>
        <section id="myTrail"></section>`
          : `
        <p class="mem-small">${t('Optional · ages 14+. You can withdraw and erase here anytime. Everything works either way.', 'Facultatif · 14 ans et plus. Retrait et suppression ici à tout moment. Tout fonctionne sans témoins.')}</p>
        <div class="mem-actions"><button class="pill" id="optOut">${t('Stay private', 'Sans mesure')}</button>
          <button class="pill" id="optIn">${t('Allow analytics', 'Accepter la mesure')}</button></div>`
      }
    `;
    $('#clockTest').oninput = () => {
      const i = Number($('#clockTest').value);
      const wait = ['5 min', '29 min', '30 min', '24 h', t('89 days', '89 jours'), t('90 days', '90 jours')][
        i
      ];
      const result =
        i < 2
          ? t('Same browser, same session.', 'Même navigateur, même session.')
          : i < 5
            ? t('Same browser, new session.', 'Même navigateur, nouvelle session.')
            : t(
                'Both cookies expired. A fresh opt-in is needed.',
                'Les deux témoins ont expiré. Un nouvel accord est nécessaire.',
              );
      $('#clockAnswer').textContent = wait + ' → ' + result;
    };
    $('#clockTest').oninput();
    $('#memNote').textContent =
      note ||
      (optedIn && !enabled
        ? t('Memory paused. Reload to reconnect.', 'Mesure en pause. Rechargez la page pour réessayer.')
        : '');
    $('#memClose').onclick = () => panel.close();
    if (optedIn || pending) $('#forgetMe').onclick = erase;
    else {
      $('#optOut').onclick = () => {
        forget();
        panel.close();
      };
      $('#optIn').onclick = enroll;
    }
  }
  async function trail(before) {
    const target = $('#myTrail');
    if (!target || !enabled) return;
    try {
      if (sending) await sending;
      if (queue.length) await flush();
      if (!enabled) return;
      const data = await request('inspect', { before });
      if (!enabled || !target.isConnected) return;
      if (!before) {
        const v = data.visitor;
        const summary = document.createElement('p');
        summary.textContent = `#${v.alias} · ${t('Browser until', 'Navigateur jusqu’au')} ${date(v.expires)} · ${t('Session until', 'Session jusqu’au')} ${data.session_expires ? date(data.session_expires) : t('inactive', 'inactive')}`;
        target.append(summary);
      }
      for (const e of data.events) {
        const row = document.createElement('div');
        row.textContent = [
          date(e.occurred),
          e.kind,
          e.section,
          e.element === 'none' ? '' : e.element,
          e.seconds ? e.seconds + 's' : '',
          e.frame ? `${e.frame} (${e.x}, ${e.y}) · 2^${e.zoom}×` : '',
          e.browser,
          e.os,
          e.device,
          e.source,
        ]
          .filter(Boolean)
          .join(' · ');
        target.append(row);
      }
      if (data.before) {
        const more = document.createElement('button');
        more.textContent = t('Earlier events', 'Événements précédents');
        more.onclick = () => {
          more.remove();
          trail(data.before);
        };
        target.append(more);
      }
    } catch (code) {
      if (!target.isConnected) return;
      if (code === 410) {
        forget();
        render(
          t(
            'No linked cookie. Opt in again to start fresh.',
            'Aucun témoin lié. Acceptez de nouveau pour recommencer.',
          ),
        );
      } else
        target.textContent = t(
          'History unavailable. Try again later.',
          'Historique indisponible. Réessayez plus tard.',
        );
    }
  }
  async function enroll() {
    if (busy) return;
    busy = true;
    $('#optIn').disabled = $('#optOut').disabled = true;
    try {
      // Withdrawal retries require a writable preference. Check before setting a cookie.
      settings.write(pref, 'off');
      if (settings.read(pref, null) !== 'off') throw new Error('Storage unavailable');
      await request('enroll', { consent: 1 });
      choice = 'yes';
      settings.write(pref, choice);
      await request('resume');
      if (choice !== 'yes') return;
      start();
      render(
        t('Memory is on. Your trail appears below.', 'Mémoire activée. Votre parcours apparaît ci-dessous.'),
      );
      trail();
    } catch (code) {
      if (code === 410) forget();
      if (choice === 'yes') render(); // Keep the withdrawal control if verification is offline.
      else render(t('Could not start. Analytics remain off.', 'Activation impossible. La mesure reste désactivée.'));
    } finally {
      busy = false;
    }
  }
  async function erase() {
    if (busy) return;
    busy = true;
    stop();
    choice = 'erase';
    settings.write(pref, choice);
    if (panel.open) render(t('Stopping & erasing…', 'Suppression en cours…'));
    try {
      await request('erase');
      forget();
      render(
        t('History erased. Your chalk is still here.', 'Données effacées. Vos dessins sont toujours ici.'),
      );
    } catch (code) {
      if (code === 410) {
        forget();
        render(
          t(
            'Cookie missing. Earlier records cannot be linked. They expire automatically.',
            'Témoin absent. Les données antérieures ne peuvent plus être reliées et expireront automatiquement.',
          ),
        );
      } else
        render(
          t(
            'Collection stopped. Erasure pending. Retry before clearing cookies.',
            'Mesure arrêtée. Suppression en attente. Réessayez avant d’effacer les témoins.',
          ),
        );
    } finally {
      busy = false;
    }
  }
  badge.onclick = async () => {
    if (busy) return;
    if (enabled) {
      accrue();
      lastInput = 0;
      flush();
    }
    render();
    panel.showModal();
    if (enabled) trail();
    if (choice === 'erase') erase();
  };
  panel.onclose = () => {
    clock = Date.now();
    lastInput = 0;
    panel.replaceChildren();
  };
  addEventListener('board-language', labelBadge);
  addEventListener('storage', (e) => {
    if (e.key === null || e.key === 'lpt.' + pref) {
      choice = settings.read(pref, 'off');
      if (choice !== 'yes') {
        stop();
        labelBadge();
        if (panel.open) panel.close();
      }
    }
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted && settings.read(pref, 'off') !== 'yes') {
      stop();
      choice = 'off';
      labelBadge();
    }
  });
  // A local preference can outlive a deleted visitor cookie. Check it before measuring.
  if (choice === 'yes') {
    const epoch = generation;
    request('resume')
      .then(() => {
        if (epoch === generation && choice === 'yes') {
          start();
          labelBadge();
          if (panel.open) {
            render();
            trail();
          }
        }
      })
      .catch((code) => {
        if (epoch === generation && code === 410) {
          forget();
          if (panel.open) render(t('Cookie expired or missing.', 'Témoin expiré ou absent.'));
        }
      });
  }
  if (choice === 'erase') erase();
  labelBadge();
})();
