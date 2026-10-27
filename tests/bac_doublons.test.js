// Petit Bac : table / tablier / tableau ne sont pas des doublons ; pluriel et accent le restent
const fs = require('fs'), assert = require('assert');
global.window = global;
eval(fs.readFileSync(__dirname + '/../questions.js', 'utf8').replace(/^var QUESTIONS/m, 'global.QUESTIONS'));
const E = require(__dirname + '/../engine.js');
let t = 0, timers = [], out = [];
const cache = {};
const load = l => { cache[l] = cache[l] || new Set(fs.readFileSync(__dirname + '/../words/' + l + '.txt', 'utf8').split('\n')); };
const mk = () => new E.Engine({ noHeartbeat: true, code: 'T', hasTv: true, bank: QUESTIONS, geo: {}, broadcast: v => out.push(v), now: () => t,
  loadWords: load, checkWord: (l, w) => cache[l] ? cache[l].has(w) : null,
  setTimeout: (fn, ms) => { const h = { fn, at: t + ms }; timers.push(h); return h; }, clearTimeout: h => { timers = timers.filter(x => x !== h); } });
const tick = ms => { t += ms; timers.filter(h => h.at <= t).forEach(h => { timers = timers.filter(x => x !== h); h.fn(); }); };
const P = ['a', 'b', 'c', 'd'];
const e = mk(); P.forEach(p => e.handle({ t: 'join', pid: p, name: p.toUpperCase() }));
e.handle({ t: 'cmd', pid: 'a', cmd: 'start', settings: { count: 3, games: ['petitbac'], finale: false } }); tick(3600);
assert.equal(e.s.cur.g, 'petitbac');
e.s.cur.l = 'T'; load('t');
const mots = { a: 'Table', b: 'Tablier', c: 'Tableau', d: 'Tables' };
P.forEach(p => e.handle({ t: 'answer', pid: p, round: e.s.round, val: { w: [mots[p], '', '', '', ''], done: true } }));
assert.equal(e.s.cur.step, 'check');
P.forEach(p => e.handle({ t: 'bac', pid: p, round: e.s.round, done: true }));
assert.equal(e.s.phase, 'reveal');
const st = p => e.s.result[p].marks[0].st;
assert.equal(st('a'), 'shared', 'Table / Tables : même mot');
assert.equal(st('d'), 'shared');
assert.equal(st('b'), 'unique', 'Tablier est différent');
assert.equal(st('c'), 'unique', 'Tableau est différent');
console.log('ok');
