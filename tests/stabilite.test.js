// Pannes trouvées à l'analyse de déc. 2026 : chacune a son test.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const E = require(__dirname + '/../engine.js'), c = {};
vm.createContext(c); vm.runInContext(fs.readFileSync(__dirname + '/../questions.js', 'utf8') + ';this.Q=QUESTIONS', c);
let t = 1e6, T = [], saved = null, errs = [];
const mk = o => { T = []; return new E.Engine(Object.assign({ noHeartbeat: true, code: 'T', bank: c.Q, broadcast: () => {}, persist: s => { saved = JSON.parse(JSON.stringify(s)); }, now: () => t,
  onError: e => errs.push(e), setTimeout: (fn, ms) => { const h = { fn, at: t + ms }; T.push(h); return h; }, clearTimeout: h => { T = T.filter(x => x !== h); } }, o)); };
const tick = ms => { t += ms; T.filter(h => h.at <= t).forEach(h => { T = T.filter(x => x !== h); h.fn(); }); };
const join = (e, ...p) => p.forEach(x => e.handle({ t: 'join', pid: x, name: x }));
const start = (e, games) => e.handle({ t: 'cmd', pid: e.s.captain, cmd: 'start', settings: { count: 5, games, finale: false } });
const loop = (e, n, alive) => { for (let i = 0; i < n; i++) { tick(4000); alive.forEach(p => e.handle({ t: 'ping', pid: p })); e.checkActive(); } };

// 1. capitaine silencieux sur la révélation : relais, enregistré en base, et le nouveau peut continuer
let e = mk(); join(e, 'a', 'b'); start(e, ['culture']); tick(3500); tick(20000); assert.equal(e.s.phase, 'reveal');
loop(e, 8, ['b']); assert.equal(e.s.captain, 'b'); assert.equal(saved.captain, 'b', 'relais enregistré');
e.handle({ t: 'cmd', pid: 'b', cmd: 'next' }); assert.equal(e.s.phase, 'draw');
// 2. hôte en veille 40 s : le capitaine garde son rôle, un vrai absent finit quand même par être vu
e = mk(); join(e, 'a', 'b', 'x'); loop(e, 2, ['a', 'b', 'x']); t += 40000; e.checkActive(); e.handle({ t: 'ping', pid: 'b' }); e.checkActive();
assert.equal(e.s.captain, 'a'); loop(e, 4, ['a', 'b']); assert.ok(e.player('x').off); assert.ok(!e.player('a').off); assert.equal(e.s.captain, 'a');
// 3. question disparue : remplacée ; plus aucune question : épreuve sautée
e = mk(); join(e, 'a', 'b'); start(e, ['culture']); e.s.deck[0].id = 'disparue'; tick(3500);
assert.equal(e.s.phase, 'question'); assert.ok(e.s.cur.q); assert.notEqual(e.s.cur.id, 'disparue');
e = mk(); join(e, 'a', 'b'); start(e, ['culture']); e.o.bank = {}; for (let i = 0; i < 6; i++) tick(3500); assert.equal(e.s.phase, 'final');
// 4. erreur inattendue dans une épreuve : on passe à la suivante
e = mk(); join(e, 'a', 'b'); start(e, ['culture']); let once = true; e.o.markPlayed = () => { if (once) { once = false; throw new Error('boum'); } };
tick(3500); assert.equal(e.s.phase, 'draw'); assert.equal(e.s.round, 2); assert.equal(errs.length, 1);
// 5. salon plein de fantômes : un nouveau prend la place d'un absent, pas en pleine partie, pas s'ils sont tous là
e = mk(); join(e, '1', '2', '3', '4', '5', '6', '7', '8'); join(e, '9'); assert.ok(!e.player('9'));
loop(e, 8, ['1', '2', '3', '4', '5', '6', '7']); join(e, '9'); assert.ok(e.player('9')); assert.ok(!e.player('8')); assert.equal(e.s.players.length, 8);
// 6. bluff : voter pour son propre mensonge est refusé et signalé, puis on peut revoter
e = mk(); join(e, 'a', 'b'); start(e, ['bluff']); tick(3500);
e.handle({ t: 'answer', pid: 'a', round: 1, val: 'un vieux chameau volant' }); e.handle({ t: 'answer', pid: 'b', round: 1, val: 'trois kangourous' });
assert.equal(e.s.phase, 'vote'); const own = e.s.options.find(o => o.by === 'a'), vrai = e.s.options.find(o => o.by === null);
assert.equal(own.text, E.tidy('un vieux chameau volant'));
e.handle({ t: 'vote', pid: 'a', round: 1, opt: own.id }); assert.ok(!e.s.votes.a); assert.equal(e.s.reject.a.why, 'own');
e.handle({ t: 'vote', pid: 'a', round: 1, opt: vrai.id }); assert.equal(e.s.votes.a, vrai.id); assert.ok(!e.s.reject.a);
// 7. record inconnu (réseau) : jamais écrasé
let wrote = 0; const rx = ready => { e = mk({ recordsReady: () => ready, getRecord: () => null, setRecord: () => wrote++ }); join(e, 'a'); start(e, ['reflexe']); tick(3500); e.handle({ t: 'answer', pid: 'a', round: 1, val: 900 }); };
rx(false); assert.equal(e.s.phase, 'reveal'); assert.equal(wrote, 0); rx(true); assert.equal(wrote, 1);
// 8. le capitaine retire un joueur : au salon tout le monde, en partie seulement un absent
e = mk(); join(e, 'a', 'b', 'x', 'y'); const kick = (by, who) => e.handle({ t: 'cmd', pid: by, cmd: 'kick', who });
kick('b', 'x'); assert.ok(e.player('x'), 'réservé au capitaine'); kick('a', 'a'); assert.ok(e.player('a')); kick('a', 'y'); assert.ok(!e.player('y'));
start(e, ['culture']); tick(3500); kick('a', 'x'); assert.ok(e.player('x')); e.player('x').off = true; kick('a', 'x'); assert.ok(!e.player('x')); assert.equal(e.s.phase, 'question');
// 9. l'hôte recharge en pleine épreuve : les réponses déjà données sont retrouvées
e = mk(); join(e, 'a', 'b'); start(e, ['culture']); tick(3500); e.handle({ t: 'answer', pid: 'b', round: 1, val: 2 }); assert.equal(saved.answers.b.v, 2);
// 10. retardataire en équipes, imposteur parti
e = mk(); join(e, 'a', 'b', 'c'); e.handle({ t: 'cmd', pid: 'a', cmd: 'start', settings: { count: 5, games: ['culture'], teams: true } }); join(e, 'd'); assert.equal([0, 1].includes(e.player('d').team), true);
assert.equal(e.s.players.filter(p => p.team === 0).length, 2);
e = mk(); join(e, 'a', 'b', 'c', 'd'); start(e, ['imposteur']); tick(3500); e.handle({ t: 'leave', pid: e.s.cur.imp }); assert.equal(e.s.phase, 'reveal'); assert.ok(e.s.cur.gone);
// 11. Petit Bac : taper ne diffuse rien, mais enregistre
let sent = 0; e = mk({ broadcast: () => sent++ }); join(e, 'a', 'b'); start(e, ['petitbac']); tick(3500); sent = 0;
e.handle({ t: 'answer', pid: 'a', round: 1, val: { w: ['x', 'y', '', '', ''], done: false } }); assert.equal(sent, 0); assert.equal(saved.answers.a.w[0], 'x');
// 12. nombres
[['1.500.000', 1500000], ['1 500', 1500], ['1,500', 1500], ['2,72', 2.72], ['-273,15', -273.15], ['−40', -40], ['0.125', 0.125], ['1969', 1969], ['12.5', 12.5]].forEach(x => assert.equal(E.parseNum(x[0]), x[1], x[0]));
// 13. ambiance : conservée par les réglages partiels, valeur inconnue refusée
let st = E.sanitizeSettings({ theme: 'noel' }, {}); assert.equal(st.theme, 'noel'); assert.equal(E.sanitizeSettings({ count: 10 }, st).theme, 'noel');
assert.equal(E.sanitizeSettings({ theme: 'x' }, {}).theme, 'classique');
console.log('OK stabilité');
