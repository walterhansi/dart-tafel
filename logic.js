// Spielregeln ohne Oberfläche, damit sie sich mit Node testen lassen.
(function (root) {
  'use strict';

  const label = (n, m) => n === 0 ? '0' : n === 25 && m === 2 ? '50' : (m === 2 ? 'D' : m === 3 ? 'T' : '') + n;
  const DARTS = [];
  for (let n = 1; n <= 20; n++) for (let m = 1; m <= 3; m++) DARTS.push({ n, m, v: n * m });
  DARTS.push({ n: 25, m: 1, v: 25 }, { n: 25, m: 2, v: 50 });

  // Alle Summen, die mit drei Darts möglich sind
  const values = [0, ...new Set(DARTS.map(d => d.v))];
  const VISITS = new Set();
  for (const a of values) for (const b of values) for (const c of values) VISITS.add(a + b + c);
  // Summen, deren erster zählender Dart ein Doppel ist (Double In)
  const OPENINGS = new Set();
  for (const a of DARTS) if (a.m === 2)
    for (const b of values) for (const c of values) OPENINGS.add(a.v + b + c);

  // Bevorzugte Schlussdoppel, je früher desto lieber
  const FINALS = [20, 16, 18, 12, 10, 8, 14, 6, 4, 2, 25, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1];
  // Wie schwer ein Feld für Gelegenheitsspieler ist: große Felder klar bevorzugt
  const cost = d => (d.n === 25 ? (d.m === 1 ? 3 : 10) : d.m === 1 ? 1 : d.m === 2 ? 5 : 9) + (60 - d.v) / 1000;
  const finalCost = (d, doubleOut) => cost(d) + (doubleOut ? FINALS.indexOf(d.n) / 20 : 0);

  // Einfachster Weg auf genau 0 (nicht unbedingt der mit den wenigsten Darts), sonst null
  function checkout(rest, dartsLeft, doubleOut) {
    if (rest < 1 || rest > 180) return null;
    const lasts = DARTS.filter(d => !doubleOut || d.m === 2);
    let best = null, bestCost = Infinity;
    const walk = (left, path, sum) => {
      if (sum >= bestCost) return;
      for (const d of lasts) {
        if (d.v !== left) continue;
        const c = sum + finalCost(d, doubleOut);
        if (c < bestCost) { bestCost = c; best = [...path, d]; }
      }
      if (path.length < dartsLeft - 1)
        for (const d of DARTS) if (d.v < left) walk(left - d.v, [...path, d], sum + cost(d));
    };
    walk(rest, [], 0);
    if (!best) return null;
    const finish = best.pop();
    best.sort((a, b) => b.v - a.v);
    return [...best, finish].map(d => label(d.n, d.m));
  }

  // Wenn Ausmachen noch nicht geht: ein großes Feld, das einen guten Rest lässt
  function setup(rest, doubleOut) {
    const leaves = doubleOut ? [32, 40, 16, 24, 36, 20, 8, 12, 28, 4] : [20, 18, 16, 12, 10];
    for (const left of leaves) {
      const n = rest - left;
      if (n >= 1 && n <= 20) return { hit: String(n), left };
    }
    // noch weit weg: mit der großen 20 herunterarbeiten
    if (rest > 20 && rest <= 100) return { hit: '20', left: rest - 20 };
    return null;
  }

  // Wenigste Darts, mit denen sich der Rest ausmachen lässt (0 = gar nicht)
  function minDarts(rest, doubleOut) {
    for (let k = 1; k <= 3; k++) if (checkout(rest, k, doubleOut)) return k;
    return 0;
  }

  function newGame(config, names, starter) {
    const free = config.game === 'free';
    return {
      config: { ...config },
      players: names.map(name => ({
        name, score: free ? 0 : Number(config.game), in: free || !config.doubleIn,
        visits: 0, darts: 0, points: 0, best: 0, c60: 0, c100: 0
      })),
      cur: starter % names.length,
      turn: [],          // geworfene Darts der laufenden Aufnahme
      turnSum: 0,        // davon gezählt
      turnStart: null,   // Stand vor der Aufnahme
      winner: null,      // Index oder 'draw'
      last: ''
    };
  }

  const clone = s => JSON.parse(JSON.stringify(s));

  function endTurn(s, { total, darts, bust, won }) {
    const p = s.players[s.cur];
    p.darts += darts;
    p.visits++;
    if (!bust) {
      p.points += total;
      p.best = Math.max(p.best, total);
      if (total >= 100) p.c100++;
      else if (total >= 60) p.c60++;
    }
    s.last = bust ? `${p.name}: Überworfen` : `${p.name}: ${total}`;
    s.turn = []; s.turnSum = 0; s.turnStart = null;
    if (won) { s.winner = s.cur; return; }
    if (s.config.game === 'free' && s.players.every(q => q.visits >= s.config.rounds)) {
      const max = Math.max(...s.players.map(q => q.score));
      const top = s.players.map((q, i) => i).filter(i => s.players[i].score === max);
      s.winner = top.length === 1 ? top[0] : 'draw';
      return;
    }
    s.cur = (s.cur + 1) % s.players.length;
  }

  function throwDart(state, n, m) {
    if (state.winner !== null) return { error: 'Das Spiel ist beendet.' };
    const ok = Number.isInteger(n) && (n === 0 || (n >= 1 && n <= 20 && m >= 1 && m <= 3) || (n === 25 && m >= 1 && m <= 2));
    if (!ok) return { error: n === 25 ? 'Triple 25 gibt es nicht.' : 'Diese Zahl gibt es nicht.' };
    const s = clone(state), p = s.players[s.cur], cfg = s.config;
    if (s.turn.length === 0) s.turnStart = { score: p.score, in: p.in };
    const v = n * (n === 0 ? 1 : m);
    s.turn.push(label(n, m));

    if (cfg.game === 'free') {
      p.score += v; s.turnSum += v;
    } else {
      if (!p.in && m === 2 && n > 0) p.in = true;
      if (p.in) {
        const rest = p.score - v;
        const bust = rest < 0 || (cfg.doubleOut && (rest === 1 || (rest === 0 && m !== 2)));
        if (bust) {
          p.score = s.turnStart.score; p.in = s.turnStart.in;
          endTurn(s, { total: 0, darts: 3, bust: true });
          return { state: s, event: 'bust' };
        }
        p.score = rest; s.turnSum += v;
        if (rest === 0) {
          endTurn(s, { total: s.turnSum, darts: s.turn.length, won: true });
          return { state: s, event: 'win' };
        }
      }
    }
    if (s.turn.length === 3) {
      endTurn(s, { total: s.turnSum, darts: 3 });
      return { state: s, event: s.winner !== null ? 'win' : 'turn' };
    }
    return { state: s, event: 'dart' };
  }

  // Prüft eine eingegebene Summe. Bei einem Finish steht in dartOptions, womit es ging.
  function checkVisit(state, total) {
    if (state.winner !== null) return { error: 'Das Spiel ist beendet.' };
    if (state.turn.length) return { error: 'Erst die Aufnahme mit Einzeldarts beenden.' };
    if (!Number.isInteger(total) || !VISITS.has(total)) return { error: `${total} ist mit 3 Darts nicht möglich.` };
    const p = state.players[state.cur], cfg = state.config;
    if (cfg.game === 'free') return {};
    if (!p.in && total > 0 && !OPENINGS.has(total)) return { error: `${total} geht nicht mit einem Doppel als Beginn.` };
    const rest = p.score - total;
    if (rest === 0) {
      const min = minDarts(p.score, cfg.doubleOut);
      if (!min) return { error: `${total} kann man nicht mit Doppel ausmachen.` };
      const dartOptions = [1, 2, 3].filter(k => k >= min);
      return { dartOptions };
    }
    return {};
  }

  function enterVisit(state, total, darts) {
    const check = checkVisit(state, total);
    if (check.error) return check;
    const s = clone(state), p = s.players[s.cur], cfg = s.config;
    if (cfg.game === 'free') {
      p.score += total;
      endTurn(s, { total, darts: 3 });
      return { state: s, event: s.winner !== null ? 'win' : 'turn' };
    }
    const rest = p.score - total;
    if (rest < 0 || (cfg.doubleOut && rest === 1)) {
      endTurn(s, { total: 0, darts: 3, bust: true });
      return { state: s, event: 'bust' };
    }
    if (total > 0) p.in = true;
    p.score = rest;
    const won = rest === 0;
    endTurn(s, { total, darts: won ? (darts || 3) : 3, won });
    return { state: s, event: won ? 'win' : 'turn' };
  }

  const average = p => p.darts ? (p.points / p.darts * 3) : 0;

  const api = { newGame, throwDart, checkVisit, enterVisit, checkout, setup, average, label };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Dart = api;
})(this);
