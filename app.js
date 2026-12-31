(function () {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const $$ = sel => [...document.querySelectorAll(sel)];
  const KEY = 'dart-tafel';

  // Alles, was einen Neustart überleben soll
  const store = Object.assign({
    names: ['Inge', 'Alfi'],
    config: { game: '301', doubleIn: false, doubleOut: false, rounds: 10 },
    mode: 'sum',
    starter: 0,
    played: false,   // wurde im letzten Spiel schon geworfen?
    winners: {},     // Name -> Anzahl Siege
    state: null,
    history: []
  }, load());

  let typed = '';    // getippte Ziffern
  let mult = 1;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* Speicher voll oder gesperrt */ }
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- Startseite ---------- */

  function renderSetup() {
    $('#names').innerHTML = store.names.map((n, i) =>
      `<label class="name p${i}"><span></span><input maxlength="12" data-i="${i}" value="${esc(n)}" aria-label="Name Spieler ${i + 1}"></label>`).join('');
    $('#addPlayer').disabled = store.names.length >= 4;
    $('#removePlayer').disabled = store.names.length <= 2;
    $$('.choice').forEach(group => {
      const value = String(store.config[group.dataset.key]);
      group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.value === value));
    });
    const free = store.config.game === 'free';
    $$('.x01').forEach(e => e.hidden = free);
    $$('.free').forEach(e => e.hidden = !free);
    $('#resume').hidden = !(store.state && store.state.winner === null && store.played);
  }

  function show(screen) {
    $('#setup').hidden = screen !== 'setup';
    $('#game').hidden = screen !== 'game';
    if (screen === 'setup') renderSetup(); else render();
  }

  /* ---------- Selbst-Aktualisierung ---------- */

  // Vergleicht den Inhalt der Dateien mit dem beim Start. Keine Versionsnummer nötig.
  const FILES = ['index.html', 'style.css', 'logic.js', 'app.js', 'manifest.webmanifest'];
  let loaded = null;
  let outdated = false;

  async function checkUpdate() {
    try {
      const texts = await Promise.all(FILES.map(async f => {
        const res = await fetch(f, { cache: 'no-cache' });
        if (!res.ok) throw new Error(f);
        return res.text();
      }));
      const now = texts.join('\u0000');
      if (loaded === null) loaded = now;
      else if (now !== loaded) outdated = true;
    } catch (e) { return; }   // ohne Internet bleibt alles, wie es ist
    if (!outdated) return;
    // Im Menü sofort neu laden, im Spiel erst beim nächsten Spiel
    if (!$('#setup').hidden && !$('#dialog').open && document.activeElement.tagName !== 'INPUT') location.reload();
    else if (!$('#game').hidden) message('Neue Version da – sie kommt beim nächsten Spiel.');
  }

  function startGame() {
    const names = store.names.map((n, i) => n.trim() || `Spieler ${i + 1}`);
    store.names = names;
    // Anwurf wechselt, sobald im vorigen Spiel geworfen wurde
    if (store.played) store.starter = store.starter + 1;
    store.starter %= names.length;
    store.played = false;
    store.state = Dart.newGame(store.config, names, store.starter);
    store.history = [];
    typed = ''; mult = 1;
    if (outdated) {
      store.reopen = true;   // nach dem Neuladen direkt ins neue Spiel
      save();
      location.reload();
      return;
    }
    save();
    show('game');
    message(`${store.state.players[store.state.cur].name} beginnt.`);
  }

  /* ---------- Spielfeld ---------- */

  function message(text) { $('#message').textContent = text || ''; }

  function hintFor(state, p) {
    const cfg = state.config;
    if (cfg.game === 'free') return `Runde ${Math.min(p.visits + 1, cfg.rounds)} von ${cfg.rounds}`;
    if (!p.in) return 'Triff ein Doppel, um zu beginnen';
    const left = 3 - state.turn.length;
    const way = Dart.checkout(p.score, left, cfg.doubleOut);
    // Nur Wege vorschlagen, die man als Gelegenheitsspieler auch treffen kann
    if (way && p.score <= (cfg.doubleOut ? 80 : 60)) return `Ausmachen: <b>${way.join(' · ')}</b>`;
    const step = Dart.setup(p.score, cfg.doubleOut);
    if (step) return `Ziel: <b>${step.hit}</b> → Rest ${step.left}`;
    return 'Punkte sammeln';
  }

  function render() {
    const s = store.state;
    if (!s) return;
    const cfg = s.config;
    $('#info').textContent = cfg.game === 'free'
      ? `Frei · ${cfg.rounds} Runden`
      : `${cfg.game} · ${cfg.doubleIn ? 'Double In · ' : ''}${cfg.doubleOut ? 'Double Out' : 'Single Out'}`;
    $('#last').textContent = s.last;
    $('#undo').disabled = !store.history.length;

    const board = $('#board');
    board.dataset.count = s.players.length;
    board.innerHTML = s.players.map((p, i) => {
      const active = i === s.cur && s.winner === null;
      return `<article class="player p${i}${active ? ' active' : ''}">
        <header><span class="swatch"></span><h3>${esc(p.name)}</h3></header>
        <div class="score">${p.score}</div>
        <div class="hint">${active ? hintFor(s, p) : '&nbsp;'}</div>
        <footer><span>Ø ${Dart.average(p).toFixed(1).replace('.', ',')}</span><span>Beste ${p.best}</span><span>Darts ${p.darts}</span></footer>
      </article>`;
    }).join('');

    $$('.modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === store.mode));
    $('#sumPad').hidden = store.mode !== 'sum';
    $('#dartPad').hidden = store.mode !== 'darts';
    $('#legend').textContent = store.mode === 'darts'
      ? 'Zahl + Enter · D Double · T Triple · S Single · B Bull · 0 + Enter daneben · M Summe · U zurück'
      : 'Zahl + Enter · Esc löschen · M Einzeldarts · U zurück';
    renderInput();
  }

  function renderInput() {
    const s = store.state;
    $('#sumOut').textContent = typed || '–';
    $('#slots').innerHTML = [0, 1, 2].map(i => {
      const done = s.turn[i];
      const next = i === s.turn.length;
      const text = done !== undefined ? done : next && typed ? ['', '', 'D', 'T'][mult] + typed : '';
      return `<span class="slot${next ? ' next' : ''}">${text || '·'}</span>`;
    }).join('') + `<span class="slot total">${s.turnSum}</span>`;
    $$('#mults button').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.mult) === mult));
  }

  // Übernimmt das Ergebnis einer Eingabe
  function apply(result) {
    if (result.error) { message(result.error); typed = ''; renderInput(); return; }
    const before = store.state;
    store.history.push(before);
    if (store.history.length > 300) store.history.shift();
    store.state = result.state;
    store.played = true;
    typed = ''; mult = 1;
    const s = store.state;
    if (result.event === 'win' && s.winner !== 'draw') {
      const name = s.players[s.winner].name;
      store.winners[name] = (store.winners[name] || 0) + 1;
    }
    save();
    render();
    message(result.event === 'bust' ? 'Überworfen – der Rest bleibt stehen.'
      : result.event === 'turn' ? `Weiter mit ${s.players[s.cur].name}.` : '');
    if (result.event === 'win') showResult();
  }

  function undo() {
    if (typed) { typed = ''; renderInput(); return; }
    const previous = store.history.pop();
    if (!previous) return;
    const s = store.state;
    if (s.winner !== null && s.winner !== 'draw') {
      const name = s.players[s.winner].name;
      if (--store.winners[name] <= 0) delete store.winners[name];
    }
    store.state = previous;
    mult = 1;
    save();
    render();
    message('Letzte Eingabe zurückgenommen.');
  }

  function submitSum(total) {
    const value = total !== undefined ? total : typed === '' ? NaN : Number(typed);
    if (Number.isNaN(value)) { message('Erst Punkte eingeben.'); return; }
    const check = Dart.checkVisit(store.state, value);
    if (check.error) { apply(check); return; }
    if (check.dartOptions && check.dartOptions.length > 1) {
      dialog('Ausgemacht!', '<p>Mit dem wievielten Dart?</p>',
        check.dartOptions.map(k => ({ text: `${k}.`, run: () => apply(Dart.enterVisit(store.state, value, k)) }))
          .concat({ text: 'Abbrechen', run: () => { typed = ''; renderInput(); } }));
      return;
    }
    apply(Dart.enterVisit(store.state, value, check.dartOptions && check.dartOptions[0]));
  }

  function dart(n, m) {
    apply(Dart.throwDart(store.state, n, n === 0 ? 1 : m));
  }

  function digit(d) {
    const next = (typed + d).replace(/^0+(?=\d)/, '');
    if (next.length > (store.mode === 'sum' ? 3 : 2)) return;
    typed = next;
    message('');
    renderInput();
  }

  function setMode(mode) {
    if (store.state.turn.length) { message('Erst diese Aufnahme beenden oder „Zurück“ drücken.'); return; }
    store.mode = mode;
    typed = ''; mult = 1;
    save();
    render();
    message('');
  }

  function setMult(m) { mult = mult === m ? 1 : m; renderInput(); }

  function enter() {
    if (store.mode === 'sum') submitSum();
    else if (typed === '50') dart(25, 2);
    else if (typed !== '') dart(Number(typed), mult);
  }

  /* ---------- Dialoge ---------- */

  function dialog(title, html, buttons) {
    const d = $('#dialog');
    if (d.open) d.close();
    $('#dlgTitle').textContent = title;
    $('#dlgBody').innerHTML = html;
    $('#dlgButtons').replaceChildren(...buttons.map(b => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.text;
      if (b.cls) el.className = b.cls;
      el.onclick = () => { d.close(); if (b.run) b.run(); };
      return el;
    }));
    d.showModal();
  }

  function showResult() {
    const s = store.state;
    const title = s.winner === 'draw' ? 'Unentschieden!' : `${s.players[s.winner].name} gewinnt!`;
    const free = s.config.game === 'free';
    const rows = s.players.map(p => `<tr><th>${esc(p.name)}</th><td>${p.score}</td>
      <td>${Dart.average(p).toFixed(1).replace('.', ',')}</td><td>${p.best}</td><td>${p.c60}</td><td>${p.c100}</td></tr>`).join('');
    dialog(title,
      `<table><thead><tr><th></th><th>${free ? 'Punkte' : 'Rest'}</th><th>Ø</th><th>Beste</th><th>60+</th><th>100+</th></tr></thead><tbody>${rows}</tbody></table>`,
      [
        { text: 'Noch ein Spiel', cls: 'blue', run: startGame },
        { text: 'Menü', run: () => show('setup') },
        { text: '↶ Zurück', cls: 'yellow', run: undo }
      ]);
  }

  function showWinners() {
    const list = Object.entries(store.winners).sort((a, b) => b[1] - a[1]);
    const html = list.length
      ? `<table><tbody>${list.map(([n, w]) => `<tr><th>${esc(n)}</th><td>${w} ${w === 1 ? 'Sieg' : 'Siege'}</td></tr>`).join('')}</tbody></table>`
      : '<p>Noch keine Siege.</p>';
    const buttons = [{ text: 'Schließen', cls: 'blue' }];
    if (list.length) buttons.push({
      text: 'Liste löschen', run: () => dialog('Liste löschen?', '<p>Alle Siege werden gelöscht. Das lässt sich nicht rückgängig machen.</p>',
        [{ text: 'Behalten', cls: 'blue' }, { text: 'Löschen', cls: 'red', run: () => { store.winners = {}; save(); } }])
    });
    dialog('Siegerliste', html, buttons);
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => message('Vollbild ist hier nicht möglich.'));
  }

  /* ---------- Aufbau der Tasten ---------- */

  const button = (text, data, cls) =>
    `<button type="button" ${data}${cls ? ` class="${cls}"` : ''}>${text}</button>`;

  $('#quick').innerHTML = [0, 7, 12, 22, 26, 30, 41, 45, 60].slice(1).map(v => button(v, `data-quick="${v}"`)).join('');
  $('#numpad').innerHTML = [7, 8, 9, 4, 5, 6, 1, 2, 3].map(v => button(v, `data-digit="${v}"`)).join('')
    + button('⌫', 'data-back aria-label="Löschen"', 'yellow') + button(0, 'data-digit="0"') + button('OK', 'data-ok', 'blue');
  $('#numbers').innerHTML = Array.from({ length: 20 }, (_, i) => button(i + 1, `data-number="${i + 1}"`)).join('')
    + button('<span class="ring">25</span>', 'data-number="25"', 'red bull') + button('<span class="ring double">50</span>', 'data-bull', 'blue bull') + button('Daneben', 'data-number="0"', 'miss');

  /* ---------- Bedienung ---------- */

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !b.isConnected || b.closest('dialog')) return;   // Dialogtasten haben eigene Befehle
    const d = b.dataset;
    if (b.parentElement.classList.contains('choice')) {
      const key = b.parentElement.dataset.key;
      store.config[key] = key === 'game' ? d.value : key === 'rounds' ? Number(d.value) : d.value === 'true';
      save(); renderSetup();
    }
    else if (b.id === 'addPlayer') { store.names.push(`Spieler ${store.names.length + 1}`); save(); renderSetup(); }
    else if (b.id === 'removePlayer') { store.names.pop(); save(); renderSetup(); }
    else if (b.id === 'start') startGame();
    else if (b.id === 'resume') show('game');
    else if (b.id === 'quit') { show('setup'); checkUpdate(); }
    else if (b.id === 'undo') undo();
    else if (d.action === 'winners') showWinners();
    else if (d.action === 'fullscreen') fullscreen();
    else if (d.mode) setMode(d.mode);
    else if (d.quick) submitSum(Number(d.quick));
    else if (d.digit) digit(d.digit);
    else if ('back' in d) { typed = typed.slice(0, -1); renderInput(); }
    else if ('ok' in d) submitSum();
    else if (d.mult) setMult(Number(d.mult));
    else if (d.number) dart(Number(d.number), mult);
    else if ('bull' in d) dart(25, 2);
  });

  $('#names').addEventListener('input', e => {
    store.names[Number(e.target.dataset.i)] = e.target.value;
    save();
  });

  document.addEventListener('keydown', e => {
    if ($('#dialog').open) return;   // Dialoge: Tab, Enter, Esc wie gewohnt
    if (!$('#setup').hidden) {
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); startGame(); }
      return;
    }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey && k === 'z') || k === 'u' || k === 'delete') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const darts = store.mode === 'darts';
    let used = true;
    if (/^\d$/.test(k)) digit(k);
    else if (k === 'enter') enter();
    else if (k === 'backspace') { if (typed) { typed = typed.slice(0, -1); renderInput(); } else undo(); }
    else if (k === 'escape') { typed = ''; mult = 1; renderInput(); message(''); }
    else if (k === 'm') setMode(darts ? 'sum' : 'darts');
    else if (darts && k === 's') { mult = 1; renderInput(); }
    else if (darts && k === 'd') setMult(2);
    else if (darts && k === 't') setMult(3);
    else if (darts && k === 'b') dart(25, mult === 2 ? 2 : 1);
    else used = false;
    if (used) e.preventDefault();
  });

  // Damit Enter nach einem Klick nicht die zuletzt gedrückte Taste wiederholt
  $('#game').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });

  if (store.reopen && store.state) {
    delete store.reopen;
    save();
    show('game');
    message(`${store.state.players[store.state.cur].name} beginnt.`);
  } else show('setup');

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // Beim Start, beim Zurückkehren zur App, bei neuer Verbindung und alle 15 Minuten
  checkUpdate();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  window.addEventListener('online', checkUpdate);
  setInterval(checkUpdate, 15 * 60 * 1000);
})();
