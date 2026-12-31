// Regeltests: node test.js
const assert = require('assert');
const D = require('./logic.js');

const cfg = (o = {}) => ({ game: '501', doubleIn: false, doubleOut: true, rounds: 10, ...o });
const game = (o, names = ['Inge', 'Alfi']) => D.newGame(cfg(o), names, 0);
const rest = (s, score) => { s.players[s.cur].score = score; return s; };
const darts = (s, list) => list.reduce((acc, [n, m]) => D.throwDart(acc.state, n, m), { state: s });

// Normale Aufnahme, Spielerwechsel
let r = D.enterVisit(game(), 60);
assert.strictEqual(r.state.players[0].score, 441);
assert.strictEqual(r.state.cur, 1);

// Unmögliche Summen
for (const t of [181, 179, 163, -1]) assert.ok(D.enterVisit(game(), t).error, String(t));

// Überworfen: unter 0, Rest 1, ohne Doppel auf 0
assert.strictEqual(D.enterVisit(rest(game(), 40), 41).event, 'bust');
assert.strictEqual(D.enterVisit(rest(game(), 40), 39).event, 'bust');
r = darts(rest(game(), 40), [[20, 1], [20, 1]]);
assert.strictEqual(r.event, 'bust');
assert.strictEqual(r.state.players[0].score, 40);
assert.strictEqual(r.state.cur, 1);
assert.strictEqual(r.state.players[0].darts, 3);

// Ausmachen
r = darts(rest(game(), 40), [[20, 2]]);
assert.strictEqual(r.event, 'win');
assert.strictEqual(r.state.winner, 0);
assert.strictEqual(r.state.players[0].darts, 1);
assert.strictEqual(darts(rest(game({ doubleOut: false }), 40), [[20, 1], [20, 1]]).event, 'win');
assert.deepStrictEqual(D.checkVisit(rest(game(), 170), 170).dartOptions, [3]);
assert.deepStrictEqual(D.checkVisit(rest(game(), 40), 40).dartOptions, [1, 2, 3]);
assert.ok(D.checkVisit(rest(game(), 159), 159).error);

// Double In
let s = game({ doubleIn: true, game: '301' });
r = darts(s, [[20, 3], [20, 1], [5, 2]]);
assert.strictEqual(r.state.players[0].score, 291);
s = game({ doubleIn: true, game: '301' });
assert.strictEqual(D.enterVisit(s, 0).state.players[0].in, false);
assert.ok(D.enterVisit(s, 180).error);
assert.strictEqual(D.enterVisit(s, 170).state.players[0].score, 131);

// Freies Zählen: Ende nach den Runden, Unentschieden möglich
s = game({ game: 'free', rounds: 2 });
for (const t of [60, 45, 26, 100]) s = D.enterVisit(s, t).state;
assert.strictEqual(s.winner, 1);
s = game({ game: 'free', rounds: 1 });
for (const t of [60, 60]) s = D.enterVisit(s, t).state;
assert.strictEqual(s.winner, 'draw');

// Ungültige Darts
assert.ok(D.throwDart(game(), 25, 3).error);
assert.ok(D.throwDart(game(), 21, 1).error);

// Checkout-Vorschläge stimmen für jeden Rest
const value = l => l[0] === 'T' ? 3 * l.slice(1) : l[0] === 'D' ? 2 * l.slice(1) : +l;
const impossible = [];
for (let n = 2; n <= 170; n++) {
  const way = D.checkout(n, 3, true);
  if (!way) { impossible.push(n); continue; }
  assert.strictEqual(way.reduce((a, l) => a + value(l), 0), n);
  assert.ok(way[way.length - 1][0] === 'D' || way[way.length - 1] === '50');
}
assert.deepStrictEqual(impossible, [159, 162, 163, 165, 166, 168, 169]);
assert.deepStrictEqual(D.checkout(170, 3, true), ['T20', 'T20', '50']);
assert.deepStrictEqual(D.checkout(60, 3, false), ['20', '20', '20']);
assert.deepStrictEqual(D.checkout(40, 3, false), ['20', '20']);
assert.deepStrictEqual(D.setup(45, true), { hit: '13', left: 32 });
assert.deepStrictEqual(D.setup(90, false), { hit: '20', left: 70 });
for (const n of [32, 40, 60, 81, 100, 121, 141, 167]) console.log(n, D.checkout(n, 3, true).join(' '));
console.log('Alle Tests bestanden.');
