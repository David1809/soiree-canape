// Dé-lire — interface (télé + téléphones) et synchronisation Supabase.
(function () {
  'use strict';

  var SB_URL = 'https://qsyrrcrknxdkdsxkoooa.supabase.co';
  var SB_KEY = 'sb_publishable_whJtaOQEsL6Q1YqsxtLU5w_mLhX3Ocz';
  var COLORS = ['#F6C90E', '#E94F37', '#3F88C5', '#44BBA4', '#F28CB8', '#9B7BD4', '#F08A24', '#8BC34A'];
  var COLOR_NAMES = ['Jaune', 'Rouge', 'Bleu', 'Vert', 'Rose', 'Violet', 'Orange', 'Vert clair'];
  var LETTERS = ['A', 'B', 'C', 'D'];
  var LETTERS2 = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  var GAMES = SCEngine.GAMES;
  var STALE_MS = 12 * 3600 * 1000;

  var app = document.getElementById('app');
  var netEl = document.getElementById('net');
  var sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

  // ---------- utilitaires ----------
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  // Tirage aléatoire sûr (codes de salon imprévisibles, pas de collision entre familles)
  function randIndex(n) {
    try {
      var a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
      do { (window.crypto || window.msCrypto).getRandomValues(a); } while (a[0] >= lim);
      return a[0] % n;
    } catch (e) { return Math.floor(Math.random() * n); }
  }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { try { return Number(n).toLocaleString('fr-FR'); } catch (e) { return String(n); } }
  function ord(n) { return n === 1 ? '1ᵉʳ' : n + 'ᵉ'; }
  function $(id) { return document.getElementById(id); }
  function on(id, ev, fn) { var el = $(id); if (el) el.addEventListener(ev, fn); }

  var me = lsGet('sc_me');
  if (!me || !me.pid) { me = { pid: uid(), name: '', color: null }; lsSet('sc_me', me); }

  // Version réellement chargée sur cet appareil (celle de app.js?v=NN) : permet de vérifier que tout le monde a la même
  var APP_VERSION = (function () {
    try {
      var sc = document.getElementsByTagName('script');
      for (var i = 0; i < sc.length; i++) { var m = /app\.js\?v=(\d+)/.exec(sc[i].getAttribute('src') || ''); if (m) return 'v' + m[1]; }
    } catch (e) {}
    return 'v?';
  })();
  var C = {
    code: null, tv: false, engine: null, ch: null, ready: false, queue: [],
    S: null, endAt: 0, view: '', myRound: -1, myAns: null, gotFresh: false,
    helloTimer: null, editing: false, pick: null, lock: null
  };

  // ---------- démarrage ----------
  function init() {
    applyTheme(lsGet('sc_theme'));
    var params = new URLSearchParams(location.search);
    var r = (params.get('r') || '').toUpperCase().replace(/[^A-Z]/g, '');
    var sess = lsGet('sc_sess');
    if (params.has('tv')) {
      if (sess && sess.tv) return resume(sess, function () { createRoom(true); });
      return createRoom(true);
    }
    if (r.length === 4) {
      if (sess && sess.code === r && !sess.tv) return resume(sess, function () { openJoin(r); });
      return openJoin(r);
    }
    if (sess && !sess.tv) return resume(sess, showHome);
    showHome();
  }

  function fetchRoom(code) {
    return sb.from('rooms').select('state, updated_at').eq('code', code).maybeSingle();
  }

  function resume(sess, fallback) {
    boot('Reconnexion…');
    fetchRoom(sess.code).then(function (r) {
      var row = r.data;
      if (r.error) return netRetry(function () { resume(sess, fallback); }); // réseau coupé : on garde la session
      if (!row || Date.now() - Date.parse(row.updated_at) > STALE_MS) {
        lsDel('sc_sess');
        return fallback();
      }
      var st = row.state;
      if (st.phase === 'closed') { lsDel('sc_sess'); return fallback(); }
      if (!sess.tv && (st.phase === 'draw' || st.phase === 'question' || st.phase === 'vote' || st.phase === 'reveal')) {
        return showResumeChoice(sess, st);
      }
      start(sess, st);
    });
  }

  // Réseau absent au démarrage : nouvel essai automatique toutes les 3 s, sans perdre la partie.
  function netRetry(again) {
    var done = false;
    function go() { if (done) return; done = true; again(); }
    document.body.className = 'phone';
    C.view = 'retry';
    app.innerHTML = '<div class="ph"><h1 class="title">Pas de connexion</h1><div class="note">Impossible de joindre la partie pour l\'instant. Nouvel essai automatique…</div><div class="grow"></div>' +
      '<button class="btn" id="retry">Réessayer</button></div>';
    on('retry', 'click', go);
    setTimeout(go, 3000);
  }

  function showResumeChoice(sess, st) {
    document.body.className = 'phone';
    C.view = 'resume';
    var mine = null;
    (st.players || []).forEach(function (p) { if (p.pid === me.pid) mine = p; });
    app.innerHTML = '<div class="ph"><h1 class="title">Dé-lire</h1><div class="grow"></div>' +
      '<div class="card stack" style="text-align:center"><span class="label">Partie en cours</span>' +
      '<span class="display" style="font-size:34px;letter-spacing:.2em">' + esc(sess.code) + '</span>' +
      '<span class="muted">Épreuve ' + st.round + ' / ' + (st.deck || []).length + (mine ? ' · tu as ' + mine.score + ' pts' : '') + '</span></div>' +
      '<div class="grow"></div>' +
      '<button class="btn" id="resume">Reprendre la partie</button>' +
      '<button class="btn ghost" id="drop">' + (sess.engine ? 'Arrêter la partie pour tout le monde' : 'Quitter la partie') + '</button></div>';
    fit();
    on('resume', 'click', function () { start(sess, st); });
    on('drop', 'click', function () {
      if (sess.engine) return closeRemote(sess.code, st);
      // on prévient l'hôte qu'on part, puis retour à l'accueil
      var ch = sb.channel('sc-' + sess.code, { config: { broadcast: { self: false } } });
      ch.subscribe(function (status) {
        if (status !== 'SUBSCRIBED') return;
        ch.send({ type: 'broadcast', event: 'p', payload: { t: 'leave', pid: me.pid } });
        goHome(400);
      });
      goHome(3000); // réseau lent : on part quand même
    });
  }

  // Ferme une partie qu'on hébergeait, sans la relancer.
  function closeRemote(code, st) {
    st.phase = 'closed';
    st.closedBy = me.name || '';
    sb.from('rooms').upsert({ code: code, state: st, updated_at: new Date().toISOString() }).then(function () {});
    var ch = sb.channel('sc-' + code, { config: { broadcast: { self: false } } });
    ch.subscribe(function (status) {
      if (status === 'SUBSCRIBED') ch.send({ type: 'broadcast', event: 's', payload: { s: SCEngine.publicView(st), rem: 0 } });
    });
    goHome(800);
  }

  // ---------- télé : croix « arrêter la partie pour tout le monde » ----------
  function tvQuitInit() {
    if (document.getElementById('tvx')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'tvx';
    b.className = 'tvx';
    b.setAttribute('aria-label', 'Arrêter la partie pour tout le monde');
    b.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    b.addEventListener('click', tvQuitAsk);
    document.body.appendChild(b);
  }

  function tvQuitAsk() {
    if (document.getElementById('tvq')) return;
    var d = document.createElement('div');
    d.id = 'tvq';
    d.className = 'tvq';
    d.innerHTML = '<div class="box"><h2 class="display">Arrêter la partie ?</h2><p>Tous les joueurs seront déconnectés.</p>' +
      '<div class="row"><button type="button" id="tvq-no" class="no">Continuer</button><button type="button" id="tvq-yes" class="yes">Arrêter pour tous</button></div></div>';
    document.body.appendChild(d);
    on('tvq-no', 'click', tvQuitCancel);
    on('tvq-yes', 'click', function () {
      if (C.engine) C.engine.close('La télé');
      goHome(600);
    });
    $('tvq-no').focus();
  }

  function tvQuitCancel() {
    var d = document.getElementById('tvq');
    if (d && d.parentNode) d.parentNode.removeChild(d);
  }

  // Télécommande : Retour (Tizen 10009) ou Échap ouvre/ferme la demande ; flèches gauche/droite changent de bouton.
  document.addEventListener('keydown', function (e) {
    if (!C.tv || !C.engine) return;
    var k = e.keyCode, open = !!document.getElementById('tvq');
    if (k === 10009 || k === 27) { e.preventDefault(); if (open) tvQuitCancel(); else tvQuitAsk(); return; }
    if (open && (k === 37 || k === 39)) { e.preventDefault(); $(k === 37 ? 'tvq-no' : 'tvq-yes').focus(); }
  });

  function goHome(delay) {
    lsDel('sc_sess');
    boot('Retour à l\'accueil…');
    setTimeout(function () { location.href = location.pathname; }, delay || 0);
  }

  function openJoin(code) {
    boot('Recherche de la partie…');
    fetchRoom(code).then(function (r) {
      if (r.error) return netRetry(function () { openJoin(code); });
      if (!r.data || Date.now() - Date.parse(r.data.updated_at) > STALE_MS) return showError('Partie « ' + code + ' » introuvable. Vérifie le code.');
      start({ code: code, tv: false, engine: false }, r.data.state);
    });
  }

  function createRoom(asTv) {
    boot('Création de la partie…');
    var tries = 0;
    (function attempt() {
      var code = '';
      for (var i = 0; i < 4; i++) code += CODE_CHARS.charAt(randIndex(CODE_CHARS.length));
      var st = SCEngine.newState(code, asTv);
      st.settings.theme = theme || 'classique';
      sb.from('rooms').insert({ code: code, state: st }).then(function (r) {
        if (r.error) {
          if (++tries < 12) return attempt();
          return showError('Impossible de créer la partie (' + r.error.message + ').');
        }
        var sess = { code: code, tv: asTv, engine: true };
        lsSet('sc_sess', sess);
        start(sess, st);
      });
    })();
  }

  function start(sess, state) {
    C.code = sess.code;
    C.tv = !!sess.tv;
    document.body.className = C.tv ? 'tv' : 'phone';
    document.documentElement.classList[C.tv ? 'add' : 'remove']('tele');
    var verEl = document.getElementById('ver'); if (verEl) verEl.textContent = C.tv ? APP_VERSION : '';
    if (C.tv) { sizeTv(); window.addEventListener('resize', sizeTv); tvQuitInit(); }
    try { history.replaceState(null, '', C.tv ? '?tv' : '?r=' + sess.code); } catch (e) {}
    if (sess.engine) C.engine = makeEngine(sess.code, state, sess.tv);
    loadSeason();
    connect();
    if (C.engine) C.engine.publish(false);
    else if (state) {
      var rem = 0;
      if (state.phase === 'question' && state.cur) rem = state.cur.deadline - Date.now();
      if (state.phase === 'draw') rem = state.drawUntil - Date.now();
      onState({ s: SCEngine.publicView(state), rem: Math.max(0, rem) });
    }
  }

  // ---------- banque, signalements, saison ----------
  // Ambiance : choisie par le capitaine, la même sur la télé et tous les téléphones.
  // Mémorisée sur l'appareil pour l'accueil et la prochaine partie. Décor dessiné dans noel.js.
  var theme = '';
  var VOEUX = ['Joyeux Noël', 'Bonne année', 'Joyeuses fêtes'], voeuN = 0;
  function voeu() { return theme === 'noel' ? VOEUX[voeuN] : 'Soirée jeux'; }
  function applyTheme(t) {
    t = t === 'noel' ? 'noel' : 'classique';
    if (t === theme) return;
    theme = t;
    var noel = t === 'noel';
    document.documentElement.classList[noel ? 'add' : 'remove']('noel');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', noel ? '#0A2C2C' : '#EADBC0');
    var d = document.getElementById('deco'), h = '';
    if (noel) for (var i = 0; i < 14; i++) h += '<i style="left:' + Math.round(i * 7 + Math.random() * 5) + '%;animation-duration:' + (9 + Math.random() * 7).toFixed(1) + 's;animation-delay:-' + (Math.random() * 14).toFixed(1) + 's"></i>';
    if (d) d.innerHTML = h;
    lsSet('sc_theme', t);
    decor();
  }
  // les vœux changent toutes les 4 s, en fondu, partout où ils sont affichés
  setInterval(function () {
    if (theme !== 'noel') return;
    var els = document.querySelectorAll('.voeux, .voeux-s'), i;
    voeuN = (voeuN + 1) % VOEUX.length;
    for (i = 0; i < els.length; i++) els[i].classList.add('fond');
    setTimeout(function () {
      var e2 = document.querySelectorAll('.voeux, .voeux-s');
      for (var k = 0; k < e2.length; k++) { e2[k].textContent = voeu(); e2[k].classList.remove('fond'); }
    }, 520);
  }, 4000);

  // Scène dans le plus grand espace libre de l'écran, et neige sur certains boutons.
  var decorKey = '';
  function decor() {
    var box = document.getElementById('scene');
    if (!box) return;
    var el = app.firstElementChild, W = window.innerWidth, H = window.innerHeight, top = 0, h = 0, under = 0, wide = false, discret = false;
    if (theme === 'noel' && el && window.NOEL) {
      if (C.tv) {
        wide = true;
        h = C.view.indexOf('tdraw|') === 0 ? H * 0.34 : C.view.indexOf('tlobby|') === 0 ? H * 0.17 : H * 0.3;
        discret = C.view.indexOf('tdraw|') !== 0 && C.view.indexOf('tlobby|') !== 0;
        top = H - h;
      } else if (el.classList.contains('ph') && !el.classList.contains('geo') && !el.classList.contains('rx') && !el.style.zoom) {
        neige(el);
        var kids = el.children, best = null;
        for (var i = 0; i < kids.length; i++) if (kids[i].classList.contains('grow') && !kids[i].firstChild && (!best || kids[i].clientHeight > best.clientHeight)) best = kids[i];
        if (best) { var r = best.getBoundingClientRect(); top = r.top; h = r.height; under = Math.max(0, H - r.bottom); }
        else if (kids.length) { top = kids[kids.length - 1].getBoundingClientRect().bottom + 6; h = H - top; }
        if (h < 100) h = 0;
      }
    }
    h = Math.round(h); top = Math.round(top);
    var n = C.S ? C.S.round * 2 + (C.S.phase === 'reveal' ? 1 : 0) + me.pid.charCodeAt(me.pid.length - 1) : 1;
    var key = h ? [wide, discret, n, W, H, top, h].join() : '';
    if (key === decorKey) return;
    decorKey = key;
    if (!h) { box.innerHTML = ''; return; }
    box.style.top = top + 'px';
    box.className = discret ? 'discret' : '';
    box.innerHTML = (wide ? (discret ? NOEL.foret(W, h) : NOEL.wide(W, h)) : NOEL.scene(n, W, h, under)) +
      (!wide && h > 235 ? '<div class="voeux-s" style="top:' + (top + 8) + 'px">' + voeu() + '</div>' : '');
  }
  function neige(el) {
    if (el.getAttribute('data-neige')) return;
    el.setAttribute('data-neige', '1');
    var bs = el.querySelectorAll('.btn, .card, .note:not(.bombrej), .verdict, h2, .choice, .wordcard'), seed = C.S ? C.S.round * 7 : 3;
    for (var i = 0; i < bs.length; i++) {
      var v = (i * 5 + seed) % 7;
      if (v < 3 || (i === bs.length - 1 && v < 5)) { bs[i].classList.add('enneige'); bs[i].classList.add('n' + v % 3); }
    }
  }

  var DATA = { played: {}, reports: {}, season: null, records: {}, recordsOk: false, words: {}, wordsLoading: {} };
  var PREFIX = { culture: 'cg', estimation: 'es', bluff: 'bl', ordre: 'or', drapeaux: 'fl', pyramide: 'py', croquis: 'cq',
    imposteur: 'im', rebus: 'rb', petitbac: 'pb', reflexe: 'rx', memoire: 'me', geo: 'geo', chrono: 'ch', bombe: 'bo' };
  // jeux sans vraie banque de questions (générés à la volée) : pas listés dans « Banque de questions »
  var GENERATED = { petitbac: 1, reflexe: 1, memoire: 1, chrono: 1, bombe: 1 };
  var MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  // Supabase ne renvoie que 1000 lignes à la fois : on lit page par page.
  function fetchAll(table, cols, order) {
    var all = [];
    function page() {
      return sb.from(table).select(cols).order(order).range(all.length, all.length + 999).then(function (r) {
        if (r.error) return { data: null, error: r.error };
        var d = r.data || [];
        all = all.concat(d);
        return d.length ? page() : { data: all, error: null };
      });
    }
    return page();
  }
  function loadPlayed(cb) {
    fetchAll('played', 'qid', 'qid').then(function (r) {
      if (r.error) { if (cb) cb(); return; } // réseau : on garde ce qu'on sait déjà
      var o = {};
      (r.data || []).forEach(function (x) { o[x.qid] = true; });
      DATA.played = o;
      if (cb) cb();
    });
  }
  function loadRecords() {
    sb.from('meta').select('key, value').like('key', 'record:%').then(function (r) {
      if (r.error) return;
      DATA.recordsOk = true;
      var o = {};
      (r.data || []).forEach(function (x) { if (x.value && typeof x.value.ms === 'number') o[String(x.key).slice(7)] = x.value; });
      DATA.records = o;
      if (C.S && C.S.phase === 'lobby' && C.screen === 'settings') render();
    });
  }
  function loadReports(cb) {
    fetchAll('reports', 'qid', 'qid').then(function (r) {
      if (r.error) { if (cb) cb(); return; }
      var o = {};
      (r.data || []).forEach(function (x) { o[x.qid] = true; });
      DATA.reports = o;
      if (cb) cb();
    });
  }

  function seasonStart(cfg) {
    var d = new Date(), start;
    if (cfg.dur === 'all') start = new Date(0);
    else if (cfg.dur === '3m') start = new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
    else start = new Date(d.getFullYear(), d.getMonth(), 1);
    if (cfg.resetAt && Date.parse(cfg.resetAt) > start.getTime()) start = new Date(cfg.resetAt);
    return start;
  }
  function seasonLabel(cfg) {
    var d = new Date();
    if (cfg.dur === 'all') return 'Depuis le début';
    if (cfg.dur === '3m') return 'Trimestre de ' + MONTHS[Math.floor(d.getMonth() / 3) * 3] + ' à ' + MONTHS[Math.floor(d.getMonth() / 3) * 3 + 2];
    return 'Saison de ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function loadSeason(cb) {
    sb.from('meta').select('value').eq('key', 'season').maybeSingle().then(function (m) {
      var cfg = (m && m.data && m.data.value) || { dur: '1m' };
      fetchAll('games', 'finished_at, players', 'finished_at').then(function (r) {
        if (r.error || (m && m.error)) { if (cb) cb(); return; }
        var from = seasonStart(cfg).getTime(), rows = {};
        (r.data || []).forEach(function (g) {
          if (Date.parse(g.finished_at) < from) return;
          var ps = g.players || [], max = Math.max.apply(null, ps.map(function (p) { return p.score; }).concat([0]));
          ps.forEach(function (p) {
            var k = String(p.name || '').toLowerCase();
            var row = rows[k] || (rows[k] = { name: p.name, color: p.color, wins: 0, games: 0, pts: 0, best: 0 });
            row.games++; row.pts += p.score; row.color = p.color;
            if (p.score > row.best) row.best = p.score;
            if (p.score === max && max > 0) row.wins++;
          });
        });
        var list = Object.keys(rows).map(function (k) { return rows[k]; })
          .sort(function (a, b) { return b.wins - a.wins || b.pts - a.pts; });
        DATA.season = { cfg: cfg, rows: list, label: seasonLabel(cfg), stamp: Date.now(), games: (r.data || []).filter(function (g) { return Date.parse(g.finished_at) >= from; }).length };
        if (cb) cb();
        if (C.S && (C.tv || C.screen === 'season')) { C.view = ''; render(); }
      });
    });
  }

  function makeEngine(code, state, hasTv) {
    var persistT = null;
    loadPlayed(); loadReports(); loadRecords();
    setInterval(function () { if (C.S && C.S.phase === 'lobby') { loadPlayed(); loadReports(); loadRecords(); } }, 30000);
    // signe de vie : permet aux téléphones de voir que l'hôte a disparu
    setInterval(function () { if (C.S && C.S.phase !== 'closed') chSend('hb', {}); }, 10000);
    return new SCEngine.Engine({
      code: code, hasTv: hasTv, state: state, bank: QUESTIONS,
      broadcast: function (view, rem) {
        chSend('s', { s: view, rem: rem });
        onState({ s: view, rem: rem });
      },
      persist: function (st) {
        clearTimeout(persistT);
        persistT = setTimeout(function () {
          sb.from('rooms').upsert({ code: code, state: st, updated_at: new Date().toISOString() })
            .then(function (r) { if (r.error) console.warn('persist', r.error); });
        }, 250);
      },
      markPlayed: function (id, names) {
        DATA.played[id] = true;
        if (id.indexOf('oq') !== 0) sb.from('played').upsert({ qid: id }, { ignoreDuplicates: true }).then(function () {});
        if (names && names.length) sb.rpc('mark_seen', { p_players: names, p_qid: id }).then(function () {}, function () {});
      },
      // Lot de questions en ligne (OpenQuizzDB) tiré pour le salon : jamais vues par ses joueurs en priorité
      prepare: function (req, done) {
        sb.rpc('draw_pack', { p_players: req.players, p_culture: req.culture, p_estimation: req.estimation, p_diff: req.diff || 'mixte' })
          .then(function (r) { done(r && !r.error ? r.data : null); }, function () { done(null); });
      },
      getPlayed: function () { return DATA.played; },
      getExcluded: function () { return DATA.reports; },
      loadWords: function (l) {
        if (DATA.words[l] || DATA.wordsLoading[l] || !window.fetch) return;
        DATA.wordsLoading[l] = 1;
        fetch('words/' + l + '.txt?v=' + APP_VERSION.slice(1)).then(function (r) { if (!r.ok) throw new Error('dico'); return r.text(); }).then(function (t) {
          if (!/^[a-z]+\r?\n/.test(t)) throw new Error('dico'); // page d'erreur à la place du dictionnaire
          var set = Object.create(null);
          t.split('\n').forEach(function (w) { if (w) set[w] = 1; });
          DATA.words[l] = set;
        }).catch(function () { delete DATA.wordsLoading[l]; });
      },
      // true / false une fois le dictionnaire de la lettre chargé ; null avant (on accepte alors le mot)
      checkWord: function (l, w) { var set = DATA.words[l]; return set ? set[w] === 1 : null; },
      recordsReady: function () { return DATA.recordsOk; },
      onError: function (e) { if (window.__diag) window.__diag('moteur', (e && e.message) + ' ' + String((e && e.stack) || '').split('\n')[1]); },
      getRecord: function (g) { return DATA.records[g] || null; },
      reloadRecords: function () { delete DATA.records.reflexe; loadRecords(); },
      setRecord: function (g, rec) {
        DATA.records[g] = rec;
        sb.from('meta').upsert({ key: 'record:' + g, value: rec, updated_at: new Date().toISOString() }).then(function () {});
      },
      recordGame: function (players) {
        sb.from('games').insert({ code: code, players: players }).then(function () { loadSeason(); });
      }
    });
  }

  // ---------- temps réel ----------
  function connect() {
    var ch = sb.channel('sc-' + C.code, { config: { broadcast: { self: false } } });
    C.ch = ch;
    if (C.engine) ch.on('broadcast', { event: 'p' }, function (m) { C.engine.handle(m.payload); });
    else {
      ch.on('broadcast', { event: 's' }, function (m) { onState(m.payload); });
      ch.on('broadcast', { event: 'hb' }, function () { C.rxAt = Date.now(); });
    }
    ch.on('broadcast', { event: 'd' }, function (m) { onDraw(m.payload, false); });
    ch.on('broadcast', { event: 'dfull' }, function (m) { onDraw(m.payload, true); });
    ch.subscribe(function (status) {
      if (status === 'SUBSCRIBED') {
        C.ready = true;
        netEl.hidden = true;
        while (C.queue.length) ch.send({ type: 'broadcast', event: 'p', payload: C.queue.shift() });
        if (C.engine) C.engine.publish(false);
        else hello();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        C.ready = false;
        if (C.ch !== ch) return;
        netEl.textContent = 'Connexion perdue… reconnexion en cours';
        netEl.hidden = false;
      }
    });
  }

  function chSend(ev, payload) {
    if (!C.ch) return;
    if (!C.ready) { if (ev === 'p') C.queue.push(payload); return; }
    C.ch.send({ type: 'broadcast', event: ev, payload: payload });
  }

  function send(msg) {
    msg.pid = me.pid;
    if (C.engine) C.engine.handle(msg);
    else chSend('p', msg);
  }

  function hello() {
    C.gotFresh = false;
    send({ t: 'hello' });
    clearInterval(C.helloTimer);
    C.silent = 0;
    C.helloTimer = setInterval(function () {
      if (C.gotFresh) { clearInterval(C.helloTimer); return; }
      send({ t: 'hello' });
      if (++C.silent >= 3) {
        netEl.innerHTML = 'L\'appareil qui héberge la partie ne répond pas : rallume-le ou rouvre le jeu dessus. <button type="button" data-quit class="netbtn">Quitter</button>';
        netEl.hidden = false;
      }
    }, 3000);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !C.code) return;
    keepAwake();
    if (C.engine) C.engine.publish(false);
    else if (C.ready) hello();
  });

  setInterval(function () {
    if (C.code && C.S && !C.tv && findP(me.pid) && C.S.phase !== 'closed') send({ t: 'ping' });
    // plus rien reçu de l'hôte depuis 25 s : on l'appelle, puis on prévient le joueur
    if (C.code && C.S && !C.engine && C.ready && C.gotFresh && C.S.phase !== 'closed' && document.visibilityState === 'visible' && Date.now() - (C.rxAt || 0) > 25000) hello();
  }, 8000);

  function keepAwake() {
    if (!('wakeLock' in navigator) || (C.lock && !C.lock.released)) return;
    navigator.wakeLock.request('screen').then(function (l) { C.lock = l; }).catch(function () {});
  }
  document.addEventListener('pointerdown', keepAwake);
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-quit]') : null;
    if (b) leave();
  });

  function onState(p) {
    if (!p || !p.s) return;
    var S = p.s;
    // un plateau resté sur une ancienne version peut encore annoncer un jeu supprimé
    if (S.settings && S.settings.games) S.settings.games = S.settings.games.filter(function (g) { return GAMES[g]; });
    var prevS = C.S;
    C.S = S;
    applyTheme((S.settings && S.settings.theme) || 'classique');
    // rien ne bouge à l'écran pendant qu'on joue
    document.documentElement.classList[S.phase === 'question' || S.phase === 'vote' ? 'add' : 'remove']('calm');
    sfxState(prevS, S);
    C.endAt = Date.now() + (p.rem || 0);
    C.gotFresh = true;
    C.rxAt = Date.now();
    C.silent = 0;
    if (C.ready) netEl.hidden = true;
    if (S.round !== C.myRound) { C.myRound = S.round; C.myAns = null; C.myVote = null; C.lieSent = false; C.rejN = 0; C.ownN = 0; C.ownOpt = null; C.ordre = null; C.pick = null; C.dragging = false; }
    if (S.phase === 'closed' && !C.engine) return showClosed(S.closedBy);
    render();
  }

  // ---------- sons (synthétisés par le navigateur : aucun fichier à charger) ----------
  var SFX = { ctx: null, noise: null };
  function audio() {
    if (SFX.ctx) return SFX.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { SFX.ctx = new AC(); } catch (e) { return null; }
    return SFX.ctx;
  }
  // les téléphones n'autorisent le son qu'après un premier toucher
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () { var a = audio(); if (a && a.state === 'suspended' && a.resume) a.resume(); }, true);
  });
  function tone(f, at, dur, o) {
    o = o || {};
    var a = audio();
    if (!a) return;
    var t = a.currentTime + at, osc = a.createOscillator(), g = a.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    var v = (o.vol || 0.16) * (C.tv ? 1 : 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function hiss(at, dur, vol, from, to) {
    var a = audio();
    if (!a) return;
    if (!SFX.noise) {
      SFX.noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
      var d = SFX.noise.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t = a.currentTime + at, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = SFX.noise; src.loop = true;
    f.type = 'bandpass'; f.frequency.setValueAtTime(from || 800, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    var v = (vol || 0.12) * (C.tv ? 1 : 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start(t); src.stop(t + dur + 0.05);
  }
  var SOUNDS = {
    // tirage de l'épreuve : petit arpège montant
    draw: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.08, 0.2, { type: 'triangle', vol: 0.14 }); }); },
    // début de l'épreuve ou d'une nouvelle étape
    start: function () { tone(660, 0, 0.1, { type: 'square', vol: 0.05 }); tone(990, 0.09, 0.18, { type: 'square', vol: 0.05 }); },
    // les 5 dernières secondes
    tick: function () { tone(1250, 0, 0.05, { type: 'square', vol: 0.04 }); },
    // quelqu'un a répondu
    blip: function () { tone(700, 0, 0.09, { type: 'triangle', vol: 0.09, to: 1100 }); },
    // quelqu'un a trouvé (Croquis, Rébus)
    found: function () { [1047, 1319, 1568].forEach(function (f, i) { tone(f, i * 0.06, 0.14, { type: 'triangle', vol: 0.11 }); }); },
    good: function () { tone(784, 0, 0.14, { type: 'triangle' }); tone(1175, 0.11, 0.32, { type: 'triangle' }); },
    bad: function () { tone(230, 0, 0.32, { type: 'sawtooth', vol: 0.07, to: 120 }); },
    nope: function () { tone(330, 0, 0.12, { type: 'square', vol: 0.04, to: 240 }); },
    // révélation : roulement puis accord
    reveal: function () { hiss(0, 0.55, 0.1, 400, 2400); [523, 659, 784].forEach(function (f) { tone(f, 0.55, 0.45, { type: 'triangle', vol: 0.09 }); }); },
    go: function () { tone(1000, 0, 0.22, { type: 'square', vol: 0.1 }); },
    // la bombe explose
    boom: function () { hiss(0, 0.7, 0.22, 60, 1400); tone(120, 0, 0.6, { type: 'sawtooth', vol: 0.12, to: 35 }); },
    // classement final : fanfare
    final: function () {
      [[523, 0, 0.12], [523, 0.14, 0.12], [523, 0.28, 0.12], [698, 0.42, 0.5], [880, 0.95, 0.18], [784, 1.15, 0.18], [1047, 1.35, 0.8]].forEach(function (n) {
        tone(n[0], n[1], n[2], { type: 'triangle', vol: 0.15 });
      });
      hiss(1.35, 0.9, 0.06, 3000, 6000);
    }
  };
  // La bombe arrive sur mon téléphone : petit signal sonore et vibration
  function bombAlert(S, prev) {
    if (C.tv || !S.cur || S.cur.g !== 'bombe' || S.cur.holder !== me.pid) return;
    if (prev && prev.cur && prev.cur.holder === me.pid) return;
    sfx('start');
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
  }
  function sfx(name) {
    if (C.S && C.S.settings && C.S.settings.sound === false) return;
    if (window.__sfxLog) window.__sfxLog.push(name); // pour les tests
    try { SOUNDS[name](); } catch (e) {}
  }
  // Sons déclenchés par les changements d'état. L'écran principal (télé, ou le téléphone
  // qui sert de plateau) fait l'ambiance ; chaque téléphone joue son propre résultat.
  function sfxState(prev, S) {
    if (!prev || !S) return;
    var board = C.tv || (!S.hasTv && !!C.engine);
    if (S.phase !== prev.phase || S.round !== prev.round) {
      if (S.phase === 'draw') { if (board) sfx('draw'); }
      else if (S.phase === 'question' || S.phase === 'vote') { if (board) sfx('start'); bombAlert(S, null); }
      else if (S.phase === 'reveal') {
        if (C.tv) sfx(S.cur && S.cur.g === 'bombe' ? 'boom' : 'reveal');
        else { var r = (S.result || {})[me.pid]; if (r) sfx(r.pts > 0 ? 'good' : 'bad'); }
      } else if (S.phase === 'final') {
        if (board) sfx('final');
        else if (ranked()[0] && ranked()[0].pid === me.pid) sfx('good');
      }
      return;
    }
    if (S.phase !== 'question' && S.phase !== 'vote') return;
    if (S.cur && S.cur.g === 'bombe' && prev.cur) {
      if (S.cur.holder !== prev.cur.holder) { if (C.tv) sfx('blip'); bombAlert(S, prev); }
      return;
    }
    if (S.cur && prev.cur && S.cur.step !== prev.cur.step) { if (board) sfx('start'); return; }
    if (C.tv) {
      var f1 = prev.cur && prev.cur.found ? prev.cur.found.length : 0, f2 = S.cur && S.cur.found ? S.cur.found.length : 0;
      if (f2 > f1) sfx('found');
      else if ((S.answered || []).length > (prev.answered || []).length) sfx('blip');
    } else {
      var fb = (S.fb || {})[me.pid], pfb = (prev.fb || {})[me.pid];
      if (fb && (!pfb || fb.n !== pfb.n)) sfx(fb.res === 'ok' ? 'good' : 'nope');
    }
  }

  // ---------- chrono ----------
  setInterval(tickTimers, 200);
  function tickTimers() {
    if (!C.S) return;
    var left = Math.max(0, C.endAt - Date.now());
    var total = (C.S.cur && C.S.cur.time) || 1;
    var sec = Math.ceil(left / 1000), S = C.S, g = S.cur && S.cur.g;
    if ((C.tv || (!S.hasTv && C.engine)) && (S.phase === 'question' || S.phase === 'vote') && sec > 0 && sec <= 5 &&
      g !== 'chrono' && g !== 'reflexe' && !(g === 'memoire' && S.cur.step === 'show') && C.lastTick !== S.round + ':' + sec) {
      C.lastTick = S.round + ':' + sec;
      sfx('tick');
    }
    var i, els = document.querySelectorAll('[data-sec]');
    for (i = 0; i < els.length; i++) els[i].textContent = Math.ceil(left / 1000);
    els = document.querySelectorAll('[data-bar]');
    for (i = 0; i < els.length; i++) els[i].style.width = Math.min(100, left / total * 100) + '%';
    els = document.querySelectorAll('[data-ring]');
    for (i = 0; i < els.length; i++) els[i].style.setProperty('--p', Math.min(1, left / total));
  }

  // ---------- rendu ----------
  function boot(msg) { C.view = ''; app.innerHTML = '<div class="boot"><div style="text-align:center">Dé-lire<div class="muted" style="font-size:16px;font-family:var(--body);font-weight:500;margin-top:10px">' + esc(msg) + '</div></div></div>'; }

  function setView(key, html) {
    if (C.view === key) return false;
    if ((C.geoLocked || C.geoFs) && key.indexOf('geo|') !== 0) geoUnlock();
    C.view = key;
    document.body.classList.remove('rxon');
    app.innerHTML = html;
    window.scrollTo(0, 0);
    tickTimers();
    setTimeout(fit, 0);
    decor();
    return true;
  }

  // Ajuste l'écran téléphone à la hauteur réellement disponible (barre du navigateur
  // affichée ou non, polices chargées ou non) : jamais de défilement.
  function fit() { fitPhone(); decor(); }
  function fitPhone() {
    if (C.tv || C.dragging) return;
    var h = window.innerHeight;
    document.documentElement.style.setProperty('--app-h', h + 'px');
    var el = app.firstElementChild;
    if (!el || !el.classList || !el.classList.contains('ph')) return;
    el.style.zoom = '';
    el.style.minHeight = '';
    if (el.classList.contains('geo')) return;
    var sh = el.scrollHeight;
    if (sh > h + 1) {
      var z = Math.max(0.7, h / sh);
      el.style.zoom = z;
      el.style.minHeight = (h / z) + 'px';
    }
  }
  window.addEventListener('resize', fit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function render() {
    if (!C.S) return;
    // pendant qu'on fait glisser une carte, on ne redessine pas l'écran (sinon la carte « fige »)
    if (C.dragging) { C.renderLater = true; return; }
    if (C.tv) renderTv(); else renderPhone();
  }

  function findP(pid) {
    var ps = C.S.players;
    for (var i = 0; i < ps.length; i++) if (ps[i].pid === pid) return ps[i];
    return null;
  }
  function capName() { var p = findP(C.S.captain); return p ? p.name : 'le capitaine'; }
  function ranked() { return C.S.players.slice().sort(function (a, b) { return b.score - a.score; }); }
  function initial(p) { return esc((p.name || '?').charAt(0).toUpperCase()); }
  function av(p, px) {
    return '<span class="av" style="width:' + px + 'px;height:' + px + 'px;font-size:' + Math.round(px * 0.45) + 'px;background:' + COLORS[p.color] + '">' + initial(p) + '</span>';
  }
  function avR(p, rem, ghost) {
    return '<span class="av' + (ghost ? ' ghost' : '') + '" style="width:' + rem + 'rem;height:' + rem + 'rem;font-size:' + (rem * 0.45) + 'rem;background:' + COLORS[p.color] + '">' + initial(p) + '</span>';
  }
  // Identifiant unique d'une épreuve : le numéro de manche seul peut se répéter (nouvelle partie, hôte relancé).
  function rkey(S) { return S.round + ':' + (S.cur && S.cur.startedAt ? S.cur.startedAt : ''); }

  function answeredSet() {
    var o = {};
    (C.S.answered || []).forEach(function (pid) { o[pid] = true; });
    return o;
  }
  function gameName(g) { return GAMES[g] ? GAMES[g].name : g; }
  function joinUrl() { return location.origin + location.pathname + '?r=' + C.code; }
  function qrSvg(text) {
    var q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  // ================= TÉLÉPHONE =================
  function renderPhone() {
    var S = C.S, p = findP(me.pid);
    if (!p || C.editing) return phoneJoin();
    if (S.phase !== 'lobby') C.screen = null;
    if (S.phase === 'lobby' && C.screen) return phoneScreen();
    if (S.phase === 'lobby') return phoneLobby();
    if (S.phase === 'draw') return phoneDraw();
    if (S.phase === 'question') return phoneQuestion();
    if (S.phase === 'vote') return phoneVote();
    if (S.phase === 'reveal') return phoneReveal();
    if (S.phase === 'final') return phoneFinal();
  }

  function topbar(noQuit) {
    var p = findP(me.pid);
    if (!p) return '';
    return '<div class="topbar">' + av(p, 40) + '<span class="name">' + esc(p.name) + '</span><span class="pts">' + p.score + ' pts</span>' +
      (noQuit ? '</div>' : '<button type="button" class="qx" data-quit aria-label="Quitter la partie"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>');
  }

  function takenColors() {
    var t = {};
    C.S.players.forEach(function (p) { if (p.pid !== me.pid) t[p.color] = p.name; });
    return t;
  }

  function phoneJoin() {
    var taken = takenColors();
    if (C.pick == null || taken[C.pick] !== undefined) {
      C.pick = (me.color != null && taken[me.color] === undefined) ? me.color : null;
      for (var c = 0; C.pick == null && c < COLORS.length; c++) if (taken[c] === undefined) C.pick = c;
    }
    var idle = C.S.phase === 'lobby' || C.S.phase === 'final';
    var full = C.S.players.filter(function (p) { return !(idle && p.off); }).length >= 8 && !findP(me.pid);
    var fresh = setView('join', '<div class="ph">' +
      '<div><h1 class="title">Dé-lire</h1><div class="muted">Partie <b>' + esc(C.code) + '</b></div></div>' +
      '<div class="stack"><label class="label" for="nm">Ton prénom</label><input id="nm" class="input" maxlength="14" autocomplete="off" value="' + esc(me.name) + '"></div>' +
      '<div class="stack"><span class="label">Ta couleur</span><div class="colors" id="cols"></div></div>' +
      '<div class="grow"></div>' +
      '<div class="note" id="full"' + (full ? '' : ' hidden') + '>La partie est complète (8 joueurs).</div>' +
      '<button class="btn" id="go"' + (full ? ' disabled' : '') + '>' + (C.editing ? 'Valider' : 'Rejoindre') + '</button>' +
      '<button class="linkbtn" id="back">' + (C.editing ? 'Annuler' : 'Retour à l\'accueil') + '</button>' +
      '</div>');
    // couleurs : mises à jour sans effacer le prénom en cours de saisie
    var html = '';
    COLORS.forEach(function (hex, i) {
      var t = taken[i] !== undefined;
      html += '<button type="button" data-c="' + i + '" class="' + (C.pick === i ? 'sel' : '') + '" style="background:' + hex + '"' +
        (t ? ' disabled aria-label="' + COLOR_NAMES[i] + ', pris par ' + esc(taken[i]) + '"' : ' aria-label="' + COLOR_NAMES[i] + '"') + '></button>';
    });
    $('cols').innerHTML = html;
    $('full').hidden = !full;
    $('go').disabled = full;
    if (!fresh) return;
    $('cols').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : e.target;
      if (!b || b.disabled || b.getAttribute('data-c') == null) return;
      C.pick = Number(b.getAttribute('data-c'));
      var bs = $('cols').querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) bs[i].className = Number(bs[i].getAttribute('data-c')) === C.pick ? 'sel' : '';
    });
    on('go', 'click', function () {
      var name = $('nm').value.replace(/\s+/g, ' ').trim();
      if (!name) { $('nm').focus(); return; }
      me.name = name.slice(0, 14);
      me.color = C.pick;
      lsSet('sc_me', me);
      lsSet('sc_sess', { code: C.code, tv: false, engine: !!C.engine });
      C.editing = false;
      C.view = '';
      send({ t: 'join', name: me.name, color: me.color });
      keepAwake();
    });
    on('back', 'click', function () {
      if (C.editing) { C.editing = false; C.view = ''; render(); return; }
      leave();
    });
  }

  function leave() {
    var S = C.S, inGame = S && S.phase !== 'lobby' && S.phase !== 'final';
    if (C.engine && S && !S.hasTv) {
      if (S.players.length > 1 && !window.confirm('La partie tourne sur ton téléphone : si tu quittes, elle s\'arrête pour tout le monde. Quitter ?')) return;
      C.engine.close(me.name);
      return goHome(500);
    }
    if (inGame && !window.confirm((S.captain === me.pid && S.players.length > 1 ? 'La partie continue sans toi, un autre joueur devient capitaine. ' : '') + 'Quitter la partie en cours ? Tes points seront perdus.')) return;
    send({ t: 'leave' });
    goHome(900); // laisse le temps au message de partir avant de quitter la page
  }

  // Pyramide et Croquis se jouent à 2 minimum : on prévient au lieu de lancer autre chose.
  function startBlock(S) {
    var n = S.players.length, st = S.settings;
    var known = st.games.filter(function (g) { return !!GAMES[g]; });
    var ok = known.filter(function (g) { return !GAMES[g].min || n >= GAMES[g].min; });
    var ko = known.filter(function (g) { return GAMES[g].min && n < GAMES[g].min; });
    var note = '';
    if (ko.length) {
      note = '<div class="note warn">' + ko.map(function (g) { return esc(GAMES[g].name); }).join(' et ') +
        (ko.length > 1 ? ' se jouent' : ' se joue') + ' à 2 joueurs minimum' + (ok.length ? ' : ' + (ko.length > 1 ? 'ils seront sautés' : 'il sera sauté') + '.' : '. Attends un autre joueur.') + '</div>';
    }
    if (S.preparing) return note + '<button class="btn" id="start" disabled>Préparation des questions…</button>';
    return note + '<button class="btn" id="start"' + (ok.length ? '' : ' disabled') + '>Lancer la partie</button>';
  }

  // Bouton « retirer » du capitaine : au salon pour tous, en partie pour les absents seulement.
  function kickBtn(p) {
    var S = C.S;
    if (S.captain !== me.pid || p.pid === me.pid || (S.phase !== 'lobby' && !p.off)) return '';
    return '<button type="button" class="kick" data-kick="' + esc(p.pid) + '" aria-label="Retirer ' + esc(p.name) + '">✕</button>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-kick]') : null;
    if (!b || !C.S) return;
    var p = findP(b.getAttribute('data-kick'));
    if (p && window.confirm('Retirer ' + p.name + ' de la partie ?')) send({ t: 'cmd', cmd: 'kick', who: p.pid });
  });

  function phoneLobby() {
    var S = C.S, cap = S.captain === me.pid, st = S.settings;
    var key = 'lobby|' + JSON.stringify([S.players, S.captain, st, !!S.preparing]);
    var tf = st.teams ? SCEngine.teamsFor(S.players, st.teamOf) : null;
    var chips = S.players.map(function (p) {
      var tag = p.pid === S.captain ? 'capitaine' : (p.pid === me.pid ? 'toi' : '');
      if (p.pid === S.captain && p.pid === me.pid) tag = 'toi · capitaine';
      if (tf) tag = 'Équipe ' + 'AB'.charAt(tf[p.pid]) + (tag ? ' · ' + tag : '');
      if (p.off) tag = 'absent' + (tag ? ' · ' + tag : '');
      return '<div class="pchip' + (p.off ? ' away' : '') + '">' + av(p, 32) + '<span class="n">' + esc(p.name) + (tag ? '<span class="tag">' + tag + '</span>' : '') + '</span>' + kickBtn(p) + '</div>';
    }).join('');
    var qr = '';
    if (!S.hasTv && C.engine) {
      qr = '<div class="card qrmini"><div class="qrbox sm">' + qrSvg(joinUrl()) + '</div><div class="stack" style="gap:4px">' +
        '<span style="font-weight:700;font-size:17px">Faites scanner ce QR code</span><span class="muted" style="font-size:13px">ou tapez le code ' + esc(C.code) + ' sur l\'accueil du jeu</span></div></div>';
    }
    var settings;
    if (cap) {
      var seg = [10, 15, 25].map(function (n) { return '<button type="button" data-n="' + n + '" class="' + (st.count === n ? 'on' : '') + '">' + n + '</button>'; }).join('');
      var nG = Object.keys(GAMES).length;
      settings = '<div class="card stack" style="gap:12px">' +
        '<div class="setrow"><span class="label">Épreuves</span><div class="seg grow" id="seg">' + seg + '</div></div>' +
        '<div class="gsum"><span>' + (st.games.length === nG ? 'Les ' + nG + ' jeux' : st.games.length + ' jeu' + (st.games.length > 1 ? 'x' : '') + ' sur ' + nG) + '</span>' +
        '<button type="button" class="tog" id="pickg">Choisir les jeux</button></div>' +
        '<div class="toggles" id="games"><button type="button" class="tog' + (st.finale ? ' on' : '') + '" data-f="1" aria-pressed="' + st.finale + '">Finale ×2</button>' +
        '<button type="button" class="tog' + (st.teams ? ' on' : '') + '" data-t="1">2 équipes</button>' +
        (st.teams ? '<button type="button" class="tog" id="compo">Composer</button>' : '') + '</div></div>';
    } else {
      settings = '<div class="note">C\'est ' + esc(capName()) + ' qui lance la partie</div>';
    }
    if (!setView(key, '<div class="ph">' +
      '<div class="hd"><div><h1 class="title logo" style="font-size:28px">Dé-lire</h1><div class="muted" style="font-size:14px">' + S.players.length + ' joueur' + (S.players.length > 1 ? 's' : '') + ' dans la partie</div></div>' +
      '<span class="codepill">' + esc(C.code) + '</span></div>' +
      qr + '<div class="pgrid">' + chips + '</div>' + settings +
      '<div class="grow"></div>' +
      (cap ? startBlock(S) : '') +
      '<div class="pills">' + (cap ? '<button type="button" id="cfg">Réglages</button>' : '') + '<button type="button" id="season">Saison</button>' +
      '<button type="button" id="edit">Profil</button><button type="button" id="quit">Quitter</button></div></div>')) return;
    on('cfg', 'click', function () { C.screen = 'settings'; C.view = ''; render(); });
    on('pickg', 'click', function () { C.screen = 'games'; C.view = ''; render(); });
    on('season', 'click', function () { C.screen = 'season'; C.view = ''; loadSeason(); render(); });

    on('seg', 'click', function (e) {
      var n = e.target.getAttribute && e.target.getAttribute('data-n');
      if (!n) return;
      send({ t: 'cmd', cmd: 'settings', settings: { count: Number(n), games: st.games, finale: st.finale } });
    });
    on('games', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      var s = { count: st.count, games: st.games.slice(), finale: st.finale };
      if (b.id === 'compo') { C.screen = 'teams'; C.view = ''; render(); return; }
      if (b.getAttribute('data-t')) { var nt = JSON.parse(JSON.stringify(st)); nt.teams = !st.teams; send({ t: 'cmd', cmd: 'settings', settings: nt }); return; }
      if (b.getAttribute('data-f')) s.finale = !s.finale;
      else {
        var g = b.getAttribute('data-g'), i = s.games.indexOf(g);
        if (i >= 0) { if (s.games.length === 1) return; s.games.splice(i, 1); } else s.games.push(g);
      }
      send({ t: 'cmd', cmd: 'settings', settings: s });
    });
    on('start', 'click', function () { keepAwake(); send({ t: 'cmd', cmd: 'start', settings: st }); });
    on('edit', 'click', function () { C.editing = true; C.view = ''; render(); });
    on('quit', 'click', leave);
  }

  function seg(id, items, cur) {
    return '<div class="seg" id="' + id + '">' + items.map(function (it) {
      return '<button type="button" data-v="' + it[0] + '" class="' + (String(cur) === String(it[0]) ? 'on' : '') + '">' + it[1] + '</button>';
    }).join('') + '</div>';
  }

  function phoneScreen() {
    if (C.screen === 'settings' && C.S.captain === me.pid) return phoneSettings();
    if (C.screen === 'games' && C.S.captain === me.pid) return phoneGames();
    if (C.screen === 'teams' && C.S.captain === me.pid) return phoneTeams();
    if (C.screen === 'questions' && C.S.captain === me.pid) return phoneQuestions();
    if (C.screen === 'season') return phoneSeason();
    C.screen = null;
    return phoneLobby();
  }

  function screenHead(title) {
    return '<div class="hd"><h1 class="title" style="font-size:26px">' + esc(title) + '</h1><button type="button" class="qx" id="back" aria-label="Retour">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button></div>';
  }

  function backToLobby() { C.screen = null; C.view = ''; render(); }

  function phoneSettings() {
    var st = C.S.settings, rec = DATA.records.reflexe;
    if (!setView('settings|' + JSON.stringify([st, rec || null]), '<div class="ph">' + screenHead('Réglages de la partie') +
      '<div class="setgrid">' +
      '<span class="label">Mode</span>' + seg('s-mode', [['zapping', 'Zapping'], ['manches', 'Par manches']], st.mode || 'zapping') +
      '<span class="label">Épreuves</span>' + seg('s-count', [[10, '10'], [15, '15'], [25, '25'], [40, '40']], st.count) +
      '<span class="label">Rythme</span>' + seg('s-pace', [['calme', 'Calme'], ['normal', 'Normal'], ['rapide', 'Rapide']], st.pace || 'normal') +
      '<span class="label">Difficulté</span>' + seg('s-diff', [['facile', 'Facile'], ['mixte', 'Mixte'], ['difficile', 'Difficile']], st.diff || 'mixte') +
      '<span class="label">Ambiance</span>' + seg('s-theme', [['classique', 'Classique'], ['noel', 'Noël']], st.theme || 'classique') +
      '</div>' +
      '<div class="toggles"><button type="button" class="tog' + (st.finale ? ' on' : '') + '" id="s-fin">Finale ×2</button>' +
      '<button type="button" class="tog' + (st.teams ? ' on' : '') + '" id="s-teams">2 équipes</button>' +
      (st.teams ? '<button type="button" class="tog" id="s-compo">Composer les équipes</button>' : '') +
      '<button type="button" class="tog' + (st.sound !== false ? ' on' : '') + '" id="s-sound">Sons</button>' +
      '<button type="button" class="tog' + (st.online !== false ? ' on' : '') + '" id="s-online">Questions en ligne</button></div>' +
      '<div class="muted" style="font-size:12.5px;margin-top:-4px">Questions en ligne : Culture G et Estimation piochent aussi dans une réserve OpenQuizzDB, sans reprendre celles que vous avez déjà vues.</div>' +
      '<button class="btn ghost small" id="topick">Choisir les jeux et leur fréquence</button>' +
      '<div class="grow"></div>' +
      (rec ? '<button type="button" class="btn ghost small" id="recreset">Effacer le record Réflexe (' + esc(rec.name) + ', ' + rec.ms + ' ms)</button>' : '') +
      '<button class="btn ghost small" id="toq">Banque de questions</button><button class="btn" id="done">Valider</button></div>')) return;
    function upd(patch) {
      var n = JSON.parse(JSON.stringify(st));
      for (var k in patch) n[k] = patch[k];
      send({ t: 'cmd', cmd: 'settings', settings: n });
    }
    function bindSeg(id, fn) {
      on(id, 'click', function (e) { var v = e.target.getAttribute && e.target.getAttribute('data-v'); if (v != null) fn(v); });
    }
    bindSeg('s-mode', function (v) { upd({ mode: v }); });
    bindSeg('s-count', function (v) { upd({ count: Number(v) }); });
    bindSeg('s-pace', function (v) { upd({ pace: v }); });
    bindSeg('s-diff', function (v) { upd({ diff: v }); });
    bindSeg('s-theme', function (v) { upd({ theme: v }); });
    if (rec) on('recreset', 'click', function () {
      if (!window.confirm('Effacer le record Réflexe de ' + rec.name + ' (' + rec.ms + ' ms) ? Il est commun à tous les salons et ne pourra pas être récupéré.')) return;
      var b = $('recreset');
      b.disabled = true;
      function failed() { b.disabled = false; window.alert('Le record n\'a pas pu être effacé. Vérifie la connexion et réessaie.'); }
      // les téléphones n'ont pas le droit de supprimer une ligne : une valeur vide veut dire « pas de record »
      sb.from('meta').upsert({ key: 'record:reflexe', value: {}, updated_at: new Date().toISOString() }).then(function (r) {
        if (r.error) return failed();
        delete DATA.records.reflexe;
        send({ t: 'cmd', cmd: 'records' });
        render();
      }, failed);
    });
    on('topick', 'click', function () { C.screen = 'games'; C.view = ''; render(); });
    on('s-fin', 'click', function () { upd({ finale: !st.finale }); });
    on('s-teams', 'click', function () { upd({ teams: !st.teams }); });
    on('s-compo', 'click', function () { C.screen = 'teams'; C.view = ''; render(); });
    on('s-sound', 'click', function () { upd({ sound: st.sound === false }); });
    on('s-online', 'click', function () { upd({ online: st.online === false }); });
    on('toq', 'click', function () {
      C.screen = 'questions'; C.view = ''; loadPlayed(function () { loadReports(render); }); render();
      sb.rpc('pool_stats', { p_players: C.S.players.map(function (p) { return p.name; }) }).then(function (r) {
        if (r && r.data) { DATA.pool = r.data; if (C.screen === 'questions') render(); }
      }, function () {});
    });
    on('done', 'click', backToLobby);
    on('back', 'click', backToLobby);
  }

  // Composition des équipes : toucher un joueur le fait changer d'équipe
  function phoneTeams() {
    var S = C.S, st = S.settings, tf = SCEngine.teamsFor(S.players, st.teamOf);
    function col(t) {
      return '<div class="tcol t' + t + '"><b>Équipe ' + 'AB'.charAt(t) + '</b>' + S.players.filter(function (p) { return tf[p.pid] === t; }).map(function (p) {
        return '<button type="button" class="prow tp" data-p="' + p.pid + '">' + av(p, 30) + '<span class="n">' + esc(p.name) + '</span></button>';
      }).join('') + '</div>';
    }
    if (!setView('teams|' + JSON.stringify([tf, S.players.length]), '<div class="ph">' + screenHead('Les équipes') +
      '<div class="muted" style="font-size:13px;margin-top:-6px">Touche un joueur pour le changer d\'équipe. Les nouveaux arrivants rejoignent l\'équipe la plus petite.</div>' +
      '<div class="tcols" id="tcols">' + col(0) + col(1) + '</div><div class="grow"></div>' +
      '<div class="duo-btns"><button class="btn ghost" id="tmix">Mélanger</button><button class="btn" id="done">Valider</button></div></div>')) return;
    function save(map) {
      var nx = JSON.parse(JSON.stringify(st));
      nx.teamOf = map;
      send({ t: 'cmd', cmd: 'settings', settings: nx });
    }
    on('tcols', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      var map = {};
      S.players.forEach(function (p) { map[p.pid] = tf[p.pid]; });
      var pid = b.getAttribute('data-p');
      map[pid] = 1 - map[pid];
      save(map);
    });
    on('tmix', 'click', function () {
      var ids = S.players.map(function (p) { return p.pid; }), map = {};
      for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = ids[i]; ids[i] = ids[j]; ids[j] = x; }
      ids.forEach(function (pid, i) { map[pid] = i % 2; });
      save(map);
    });
    on('done', 'click', backToLobby);
    on('back', 'click', backToLobby);
  }

  // Choix des jeux : toucher une tuile fait défiler Normal → Beaucoup → Peu → Désactivé
  var FREQ_LABEL = ['Peu', 'Normal', 'Beaucoup'];
  function phoneGames() {
    var st = C.S.settings, freq = st.freq || {}, n = C.S.players.length;
    var tiles = Object.keys(GAMES).map(function (g) {
      var onG = st.games.indexOf(g) >= 0, f = freq[g] != null ? freq[g] : 1, min = GAMES[g].min;
      var lab = onG ? FREQ_LABEL[f] : 'Désactivé';
      if (min && n < min) lab += ' · dès ' + min;
      return '<button type="button" class="gtile ' + (onG ? 'f' + f : 'off') + '" data-g="' + g + '"><b>' + esc(GAMES[g].name) + '</b><span>' + lab + '</span></button>';
    }).join('');
    if (!setView('games|' + JSON.stringify([st.games, st.freq, n]), '<div class="ph">' + screenHead('Les jeux') +
      '<div class="muted" style="font-size:13px;margin-top:-6px">Touche un jeu : Normal → Beaucoup → Peu → Désactivé. Avec ' + st.count + ' épreuves, tous les jeux ne sortiront pas à chaque partie.</div>' +
      '<div class="gtiles" id="gtiles">' + tiles + '</div><div class="grow"></div>' +
      '<div class="duo-btns"><button class="btn ghost" id="gall">Tout activer</button><button class="btn" id="done">Valider</button></div></div>')) return;
    function upd(games, f) {
      var nx = JSON.parse(JSON.stringify(st));
      nx.games = games; nx.freq = f;
      send({ t: 'cmd', cmd: 'settings', settings: nx });
    }
    on('gtiles', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      var g = b.getAttribute('data-g'), games = st.games.slice(), f = JSON.parse(JSON.stringify(freq)), i = games.indexOf(g);
      var cur = f[g] != null ? f[g] : 1;
      if (i < 0) { games.push(g); f[g] = 1; }
      else if (cur === 1) f[g] = 2;
      else if (cur === 2) f[g] = 0;
      else { if (games.length === 1) return; games.splice(i, 1); f[g] = 1; }
      upd(games, f);
    });
    on('gall', 'click', function () {
      var f = {};
      Object.keys(GAMES).forEach(function (g) { f[g] = 1; });
      upd(Object.keys(GAMES), f);
    });
    on('done', 'click', backToLobby);
    on('back', 'click', backToLobby);
  }

  function qLabel(g, q) {
    if (g === 'pyramide' || g === 'croquis' || g === 'geo') return q.a;
    if (g === 'imposteur') return q.a.join(' / ');
    if (g === 'rebus') return q.e + ' ' + q.a;
    return q.q;
  }

  function phoneQuestions() {
    var rows = Object.keys(GAMES).filter(function (g) { return !GENERATED[g]; }).map(function (g) {
      var all = (QUESTIONS[g] || []).filter(function (q) { return !DATA.reports[q.id]; });
      var done = all.filter(function (q) { return DATA.played[q.id]; }).length;
      var pct = all.length ? Math.round(done / all.length * 100) : 0;
      return '<div class="qrow"><div class="rowx" style="font-size:15px"><b style="color:var(--strong)">' + esc(GAMES[g].name) + '</b><span>' + done + ' / ' + all.length + ' joués</span></div>' +
        '<div class="gauge"><i style="width:' + pct + '%"></i></div>' + (done ? '<button type="button" class="linkbtn small" data-reset="' + g + '">Remettre à zéro</button>' : '') + '</div>';
    }).join('');
    var reps = [];
    Object.keys(GAMES).forEach(function (g) {
      (QUESTIONS[g] || []).forEach(function (q) { if (DATA.reports[q.id]) reps.push({ id: q.id, t: qLabel(g, q), g: g }); });
    });
    var repHtml = reps.length ? reps.map(function (r) {
      return '<div class="prow"><span class="n" style="font-size:14px;white-space:normal">' + esc(r.t) + '</span><button type="button" class="tog" data-restore="' + r.id + '">Rétablir</button></div>';
    }).join('') : '<div class="muted" style="font-size:14px">Aucune question signalée.</div>';
    var po = DATA.pool, online = '<div class="qrow"><div class="rowx" style="font-size:15px"><b style="color:var(--strong)">Réserve en ligne</b><span>' +
      (po ? po.culture + ' Culture G · ' + po.estimation + ' Estimation' : 'chargement…') + '</span></div>' +
      (po ? '<div class="muted" style="font-size:13px">' + po.unseen + ' jamais vues par ce salon · ' + po.quizzes + ' quiz récupérés sur ' + po.catalog + ', la réserve se complète toute seule</div>' : '') +
      '<div class="credit">Questions <a href="https://www.openquizzdb.org" target="_blank" rel="noopener">OpenQuizzDB</a>, licence CC BY-SA 4.0</div></div>';
    if (!setView('questions|' + JSON.stringify([Object.keys(DATA.played).length, Object.keys(DATA.reports), po]), '<div class="ph">' + screenHead('Banque de questions') +
      online + '<div class="stack" id="qrows" style="gap:10px">' + rows + '</div>' +
      '<span class="label">Questions signalées</span><div class="stack" id="reps" style="gap:6px">' + repHtml + '</div>' +
      '<div class="grow"></div><button class="btn" id="done">Retour aux réglages</button></div>')) return;
    on('qrows', 'click', function (e) {
      var g = e.target.getAttribute && e.target.getAttribute('data-reset');
      if (!g || !window.confirm('Remettre à zéro les questions déjà jouées de « ' + GAMES[g].name + ' » ?')) return;
      sb.from('played').delete().like('qid', PREFIX[g] + '%').then(function () {
        Object.keys(DATA.played).forEach(function (id) { if (id.indexOf(PREFIX[g]) === 0) delete DATA.played[id]; });
        C.view = ''; render();
      });
    });
    on('reps', 'click', function (e) {
      var id = e.target.getAttribute && e.target.getAttribute('data-restore');
      if (!id) return;
      sb.from('reports').delete().eq('qid', id).then(function () { delete DATA.reports[id]; C.view = ''; render(); });
    });
    on('done', 'click', function () { C.screen = 'settings'; C.view = ''; render(); });
    on('back', 'click', function () { C.screen = 'settings'; C.view = ''; render(); });
  }

  function seasonList(se) {
    if (!se) return '<div class="muted">Chargement…</div>';
    if (!se.rows.length) return '<div class="note">Aucune partie terminée pour l\'instant. La première victoire est à prendre !</div>';
    return '<div class="muted" style="font-size:13px">' + se.games + ' partie' + (se.games > 1 ? 's' : '') + ' jouée' + (se.games > 1 ? 's' : '') + ' cette saison</div>' + se.rows.map(function (r, i) {
      return '<div class="prow"><span class="muted" style="width:22px;font-weight:700">' + (i + 1) + '</span>' +
        '<span class="av" style="width:34px;height:34px;font-size:15px;background:' + COLORS[r.color || 0] + '">' + esc(String(r.name).charAt(0).toUpperCase()) + '</span>' +
        '<span class="n">' + esc(r.name) + '<span class="tag" style="display:block;font-size:12px;color:var(--muted);font-weight:600">' + r.games + ' partie' + (r.games > 1 ? 's' : '') +
        ' · moy. ' + Math.round(r.pts / r.games) + ' pts · record ' + r.best + '</span></span>' +
        '<span class="r">' + r.wins + ' <small style="font-size:12px;color:var(--muted)">vict.</small></span></div>';
    }).join('');
  }

  function phoneSeason() {
    var se = DATA.season, cap = C.S.captain === me.pid;
    var list = seasonList(se);
    var ctrl = cap && se ? '<div class="stack" style="gap:8px"><span class="label">Durée d\'une saison</span>' + seg('s-dur', [['1m', '1 mois'], ['3m', '3 mois'], ['all', 'Sans fin']], se.cfg.dur || '1m') +
      '<button class="linkbtn small" id="sreset">Remettre la saison à zéro</button></div>' : '';
    if (!setView('season|' + (se ? se.stamp : ''), '<div class="ph">' + screenHead(se ? se.label : 'Saison') +
      '<div class="plist">' + list + '</div><div class="grow"></div>' + ctrl + '<button class="btn" id="done">Retour au salon</button></div>')) return;
    function saveCfg(cfg) {
      sb.from('meta').upsert({ key: 'season', value: cfg, updated_at: new Date().toISOString() }).then(function () { loadSeason(); });
    }
    on('s-dur', 'click', function (e) {
      var v = e.target.getAttribute && e.target.getAttribute('data-v');
      if (v) saveCfg({ dur: v, resetAt: se.cfg.resetAt || null });
    });
    on('sreset', 'click', function () {
      if (window.confirm('Remettre le classement de la saison à zéro ?')) saveCfg({ dur: se.cfg.dur || '1m', resetAt: new Date().toISOString() });
    });
    on('done', 'click', backToLobby);
    on('back', 'click', backToLobby);
  }

  function x2chip() { return C.S.mult > 1 ? ' <span class="chip x2">Finale ×2</span>' : ''; }

  function phoneDraw() {
    var S = C.S, g = S.deck[S.round - 1];
    setView('draw|' + S.round, '<div class="ph">' + topbar() +
      '<div class="drawcard"><span class="k">Épreuve ' + S.round + ' / ' + S.deck.length + '</span><span class="g">' + esc(gameName(g)) + '</span>' +
      (S.mult > 1 ? '<span><span class="chip x2">Finale : points doubles</span></span>' : '') + '</div></div>');
  }

  function phoneHead(sub) {
    var S = C.S, cur = S.cur;
    return topbar() +
      '<div class="stack" style="gap:8px"><div class="rowx"><span>' + esc(gameName(cur.g)) + (sub ? ' · ' + sub : '') + ' · ' + S.round + '/' + S.deck.length + (S.mult > 1 ? ' · ×2' : '') + '</span>' +
      '<b style="color:var(--strong)"><span data-sec></span> s</b></div><div class="bar"><i data-bar></i></div></div>' +
      '<h2>' + esc(cur.q) + '</h2>';
  }

  function phoneQuestion() {
    if (C.S.cur.g === 'pyramide') return phonePyr();
    if (C.S.cur.g === 'croquis') return phoneCroquis();
    var G = C.S.cur.g;
    if (G === 'imposteur') return phoneImp();
    if (G === 'rebus') return phoneRebus();
    if (G === 'petitbac') return phoneBac();
    if (G === 'reflexe') return phoneReflexe();
    if (G === 'memoire') return phoneMemo();
    if (G === 'geo') return phoneGeo();
    if (G === 'chrono') return phoneChrono();
    if (G === 'bombe') return phoneBombe();
    var S = C.S, cur = S.cur, ans = answeredSet();
    var rej = (S.reject || {})[me.pid];
    var writes = cur.g === 'bluff';
    if (writes && rej && rej.n !== C.rejN) { C.rejN = rej.n; C.lieSent = false; }
    var done = writes ? (C.lieSent || ans[me.pid]) : (C.myAns != null || ans[me.pid]);
    var key = 'q|' + S.round + '|' + (done ? 1 : 0) + '|' + C.rejN;
    var body = '';
    if (cur.g === 'culture') {
      body = '<div class="stack" id="opts">' + cur.c.map(function (t, i) {
        var cls = 'choice';
        if (done) cls += (C.myAns === i ? ' sel' : ' dim');
        return '<button type="button" class="' + cls + '" data-i="' + i + '"' + (done ? ' disabled' : '') + '><span class="letter">' + LETTERS[i] + '</span><span>' + esc(t) + '</span></button>';
      }).join('') + '</div>';
    } else if (cur.g === 'estimation') {
      if (!done) {
        body = '<div class="stack"><input id="num" class="input big" inputmode="decimal" autocomplete="off" placeholder="Ta réponse">' +
          (cur.u ? '<div class="muted" style="text-align:center">en ' + esc(cur.u) + '</div>' : '') +
          (/°/.test(cur.u || '') ? '<button type="button" class="btn ghost small" id="neg">Mettre ou enlever le signe −</button>' : '') +
          '<button class="btn" id="send">Valider</button></div>';
      } else {
        body = '<div class="card" style="text-align:center"><div class="label">Ta réponse</div><div class="display" style="font-size:34px;margin-top:6px">' +
          (C.myAns != null ? esc(fmt(C.myAns)) + (cur.u ? ' <span style="font-size:20px">' + esc(cur.u) + '</span>' : '') : 'envoyée') + '</div></div>';
      }
    } else if (writes) {
      if (!done) {
        body = '<div class="stack"><input id="lie" class="input" maxlength="60" autocomplete="off" placeholder="Ta fausse réponse" value="' + esc(C.myAns || '') + '">' +
          (rej ? '<div class="note warn">' + (rej.why === 'truth' ? 'Bien vu, c\'est la vraie réponse ! Invente plutôt un mensonge.' : 'Quelqu\'un a déjà écrit ça. Trouve autre chose.') + '</div>' :
            '<div class="muted" style="font-size:14px;text-align:center">Invente une fausse réponse crédible pour piéger les autres</div>') +
          '<button class="btn" id="sendlie">Envoyer mon mensonge</button></div>';
      } else {
        body = '<div class="card" style="text-align:center"><div class="label">Ton mensonge</div><div style="font-size:22px;font-weight:700;margin-top:6px">' + esc(C.myAns || 'envoyé') + '</div></div>';
      }
    } else if (cur.g === 'ordre' || cur.g === 'drapeaux') {
      if (!C.ordre) C.ordre = cur.items.map(function (_, i) { return i; });
      if (cur.g === 'drapeaux') body = '<div class="fnames">' + cur.names.map(function (n, i) {
        return '<div class="fname"><span class="letter">' + (i + 1) + '</span><span>' + esc(n) + '</span></div>';
      }).join('') + '</div>';
      body += '<div class="olist' + (done ? ' done' : '') + (cur.g === 'drapeaux' ? ' flags' : '') + '" id="olist">' + ordreItems() + '</div>' +
        (done ? '' : '<button class="btn" id="sendordre">Valider mon ordre</button>');
    }
    var fresh = setView(key, '<div class="ph">' + phoneHead() + body + '<div class="grow"></div><div class="note" id="stat"></div></div>');
    var n = (S.answered || []).length;
    $('stat').textContent = done ? 'Réponse envoyée · ' + n + '/' + S.players.length + ' ont répondu' :
      ((cur.g === 'ordre' || cur.g === 'drapeaux') ? 'Fais glisser les ' + (cur.g === 'ordre' ? 'cartes' : 'drapeaux') + ', ou touche-en deux pour les échanger' : 'Réponds avant la fin du chrono');
    fit();
    if (!fresh) return;
    on('opts', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b || b.disabled) return;
      C.myAns = Number(b.getAttribute('data-i'));
      send({ t: 'answer', round: S.round, val: C.myAns });
      render();
    });
    function submit() {
      var v = SCEngine.parseNum($('num').value);
      if (!isFinite(v)) { $('num').focus(); return; }
      C.myAns = v;
      send({ t: 'answer', round: S.round, val: v });
      render();
    }
    // le clavier numérique de l'iPhone n'a pas de touche « moins »
    on('neg', 'click', function () { var i = $('num'), t = i.value; i.value = /^\s*[-−]/.test(t) ? t.replace(/^\s*[-−]\s*/, '') : '-' + t; i.focus(); });
    on('send', 'click', submit);
    on('num', 'keydown', function (e) { if (e.key === 'Enter') submit(); });
    function sendLie() {
      var v = $('lie').value.replace(/\s+/g, ' ').trim();
      if (!v) { $('lie').focus(); return; }
      C.myAns = v.slice(0, 60);
      C.lieSent = true;
      send({ t: 'answer', round: S.round, val: C.myAns });
      render();
    }
    on('sendlie', 'click', sendLie);
    on('lie', 'keydown', function (e) { if (e.key === 'Enter') sendLie(); });
    on('sendordre', 'click', function () {
      C.myAns = C.ordre.slice();
      send({ t: 'answer', round: S.round, val: C.myAns });
      render();
    });
    if ((cur.g === 'ordre' || cur.g === 'drapeaux') && !done) bindDrag($('olist'));
  }

  function flagImg(code, cls) {
    return '<img class="' + cls + '" src="flags/' + esc(code) + '.svg?v=32" alt="" draggable="false">';
  }

  function ordreItems() {
    var items = C.S.cur.items, fl = C.S.cur.g === 'drapeaux';
    return C.ordre.map(function (k, pos) {
      if (fl) return '<div class="oitem' + (C.pick === pos ? ' picked' : '') + '" data-pos="' + pos + '"><span class="letter">' + (pos + 1) + '</span>' + flagImg(items[k].f, 'flag') +
        '<svg class="grip" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg></div>';
      return '<div class="oitem' + (C.pick === pos ? ' picked' : '') + '" data-pos="' + pos + '"><span class="letter">' + (pos + 1) + '</span><span class="t">' + esc(items[k].t) + '</span>' +
        '<svg class="grip" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg></div>';
    }).join('');
  }

  // Glisser-déposer au doigt pour réordonner les cartes, ou toucher deux cartes pour les échanger.
  function bindDrag(list) {
    if (!list) return;
    var drag = null;
    function zoom() { var z = parseFloat(app.firstElementChild && app.firstElementChild.style.zoom); return z > 0 ? z : 1; }
    function redraw() { list.innerHTML = ordreItems(); }
    function finish(commit) {
      var d = drag;
      drag = null;
      C.dragging = false;
      if (!d) return;
      try { d.el.releasePointerCapture(d.id); } catch (err) {}
      if (!d.moved) {
        // simple toucher : sélection, puis échange avec la deuxième carte touchée
        if (C.pick == null) C.pick = d.from;
        else if (C.pick === d.from) C.pick = null;
        else { var a = C.ordre[C.pick]; C.ordre[C.pick] = C.ordre[d.from]; C.ordre[d.from] = a; C.pick = null; }
      } else if (commit) {
        var moved = C.ordre.splice(d.from, 1)[0];
        C.ordre.splice(d.to, 0, moved);
        C.pick = null;
      }
      redraw();
      if (C.renderLater) { C.renderLater = false; render(); }
    }
    list.addEventListener('pointerdown', function (e) {
      if (drag) return; // un seul doigt à la fois
      var el = e.target.closest ? e.target.closest('.oitem') : null;
      if (!el) return;
      e.preventDefault();
      var els = list.querySelectorAll('.oitem');
      var step = els.length > 1 ? els[1].getBoundingClientRect().top - els[0].getBoundingClientRect().top : el.getBoundingClientRect().height;
      var pos = Number(el.getAttribute('data-pos'));
      drag = { el: el, els: els, from: pos, to: pos, y: e.clientY, step: step || 60, id: e.pointerId, moved: false, z: zoom() };
      C.dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    list.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dy = e.clientY - drag.y, n = drag.els.length;
      if (!drag.moved && Math.abs(dy) < 8) return;
      if (!drag.moved) { drag.moved = true; drag.el.classList.add('drag'); }
      drag.to = Math.max(0, Math.min(n - 1, drag.from + Math.round(dy / drag.step)));
      drag.el.style.transform = 'translateY(' + (dy / drag.z) + 'px)';
      for (var j = 0; j < n; j++) {
        if (j === drag.from) continue;
        var shift = 0;
        if (drag.from < drag.to && j > drag.from && j <= drag.to) shift = -drag.step / drag.z;
        if (drag.from > drag.to && j < drag.from && j >= drag.to) shift = drag.step / drag.z;
        drag.els[j].style.transform = shift ? 'translateY(' + shift + 'px)' : '';
      }
    });
    list.addEventListener('pointerup', function (e) { if (drag && e.pointerId === drag.id) finish(true); });
    list.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) finish(drag.moved); });
    list.addEventListener('lostpointercapture', function (e) { if (drag && e.pointerId === drag.id) finish(drag.moved); });
    // filet de sécurité : doigt relâché hors de la liste, appli mise en arrière-plan
    window.addEventListener('pointerup', function () { if (drag) finish(true); });
    window.addEventListener('blur', function () { if (drag) finish(false); });
  }

  function phoneVote() {
    var S = C.S, ans = answeredSet();
    var rej = (S.reject || {})[me.pid];
    if (rej && rej.why === 'own' && rej.n !== C.ownN) { C.ownN = rej.n; C.ownOpt = rej.opt; C.myVote = null; }
    var voted = C.myVote != null || ans[me.pid];
    var mine = C.myAns ? SCEngine.tidy(C.myAns) : null; // même présentation que la liste des réponses
    var key = 'v|' + S.round + '|' + (voted ? 1 : 0) + '|' + C.ownN;
    var opts = (S.options || []).map(function (o, i) {
      var own = C.ownOpt === o.id || (mine && o.text === mine);
      var cls = 'choice' + (voted ? (C.myVote === o.id ? ' sel' : ' dim') : '') + (own ? ' own' : '');
      return '<button type="button" class="' + cls + '" data-o="' + o.id + '"' + (voted || own ? ' disabled' : '') + '><span class="letter">' + LETTERS2[i] + '</span><span class="grow">' + esc(o.text) + '</span>' +
        (own ? '<span class="tag">ton mensonge</span>' : '') + '</button>';
    }).join('');
    var fresh = setView(key, '<div class="ph">' + phoneHead('vote') +
      '<div class="muted" style="font-size:14px;margin-top:-6px">Laquelle est la vraie réponse ?</div><div class="stack" id="vopts">' + opts + '</div>' +
      '<div class="grow"></div><div class="note" id="stat"></div></div>');
    var n = (S.answered || []).length;
    $('stat').textContent = voted ? 'Vote envoyé · ' + n + '/' + S.players.length + ' ont voté' : 'Vote avant la fin du chrono';
    fit();
    if (!fresh) return;
    on('vopts', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b || b.disabled) return;
      C.myVote = b.getAttribute('data-o');
      send({ t: 'vote', round: S.round, opt: C.myVote });
      render();
    });
  }

  function teamTotals() {
    var S = C.S, t = [{ pts: 0, names: [] }, { pts: 0, names: [] }], any = false;
    S.players.forEach(function (p) { if (p.team === 0 || p.team === 1) { any = true; t[p.team].pts += p.score; t[p.team].names.push(p.name); } });
    return any ? t : null;
  }

  function teamLine() {
    var t = teamTotals();
    if (!t) return '';
    return '<div class="teams">' + t.map(function (x, i) {
      return '<div class="team t' + i + '"><span>Équipe ' + 'AB'.charAt(i) + '</span><b>' + x.pts + '</b><small>' + esc(x.names.join(', ')) + '</small></div>';
    }).join('') + '</div>';
  }

  function rankingRows(withGain) {
    var res = C.S.result || {};
    return '<div class="plist">' + ranked().map(function (p, i) {
      var g = withGain && res[p.pid] && res[p.pid].pts ? '<span class="g">+' + res[p.pid].pts + '</span>' : '';
      return '<div class="prow"><span class="muted" style="width:22px;font-weight:700">' + (i + 1) + '</span>' + av(p, 36) +
        '<span class="n">' + esc(p.name) + (p.pid === me.pid ? ' <span class="muted" style="font-size:14px">(toi)</span>' : '') + (p.off ? ' <span class="muted" style="font-size:13px">absent</span>' : '') + '</span>' + g + '<span class="r">' + p.score + '</span>' + kickBtn(p) + '</div>';
    }).join('') + '</div>';
  }

  // Questions OpenQuizzDB : anecdote et crédit obligatoire (licence CC BY-SA 4.0)
  function infoBlock(cur, tv) {
    if (!cur.info && !cur.src) return '';
    var credit = cur.src ? '<div class="credit">Question ' + esc(cur.src.n || 'OpenQuizzDB') + (cur.src.by ? ' · ' + esc(cur.src.by) : '') +
      ' · <a href="https://www.openquizzdb.org" target="_blank" rel="noopener">openquizzdb.org</a> · CC BY-SA 4.0</div>' : '';
    return '<div class="anec' + (tv ? ' tv' : '') + '">' + (cur.info ? '<p><b>Le saviez-vous ?</b> ' + esc(cur.info) + '</p>' : '') + credit + '</div>';
  }

  function phoneReveal() {
    var S = C.S, cur = S.cur, r = (S.result || {})[me.pid] || { v: null, pts: 0 };
    var verdict = '', extra = '';
    if (cur.g === 'culture') {
      var good = cur.c[cur.a];
      if (r.ok) verdict = '<div class="verdict ok"><span>Bonne réponse !' + (r.fast ? ' Le plus rapide' : '') + '</span><span class="big">+' + r.pts + '</span><span>' + esc(good) + '</span></div>';
      else verdict = '<div class="verdict ko"><span class="big">' + (r.v == null ? 'Pas de réponse' : 'Raté') + '</span><span class="muted">La bonne réponse</span><span style="font-size:22px;font-weight:700">' + esc(good) + '</span></div>';
    } else if (cur.g === 'estimation') {
      var unit = cur.u ? ' ' + esc(cur.u) : '';
      verdict = '<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span' + (r.pts ? '' : ' class="muted"') + '>Bonne réponse</span><span class="big">' + esc(fmt(cur.a)) + unit + '</span>' +
        (r.v == null ? '<span>Pas de réponse</span>' : '<span>Toi : ' + esc(fmt(r.v)) + ' · écart ' + esc(fmt(r.diff)) + (r.pts ? ' · +' + r.pts : '') + '</span>') + '</div>';
    } else if (cur.g === 'bluff') {
      var truth = '', byOpt = {};
      (S.options || []).forEach(function (o) { byOpt[o.id] = o; if (o.by === null) truth = o.text; });
      var head;
      if (r.found) head = 'Bien vu, c\'était la vérité !';
      else if (r.voted && byOpt[r.voted] && byOpt[r.voted].by) {
        var liar = findP(byOpt[r.voted].by);
        head = 'Piégé par ' + esc(liar ? liar.name : 'un menteur') + ' !';
      } else head = 'Pas de vote';
      verdict = '<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big" style="font-size:26px">' + head + '</span>' +
        (r.fooled ? '<span>Ton mensonge a piégé ' + r.fooled + ' joueur' + (r.fooled > 1 ? 's' : '') + '</span>' : '') +
        (r.pts ? '<span style="font-weight:800;font-size:22px">+' + r.pts + '</span>' : '') +
        '<span' + (r.pts ? '' : ' class="muted"') + '>La vérité : <b>' + esc(truth) + '</b></span></div>';
    } else if (cur.g === 'ordre') {
      var n = cur.order.length;
      verdict = '<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big">' + (r.v == null ? 'Pas de réponse' : (r.good || 0) + ' / ' + n + ' bien placés') + '</span>' +
        (r.pts ? '<span>+' + r.pts + (r.good === n ? ' · sans faute !' : '') + '</span>' : '') + '</div>';
      extra = '<div class="stack" style="gap:6px">' + cur.order.map(function (k, pos) {
        var ok = r.v && r.v[pos] === k;
        return '<div class="prow"><span class="letter" style="width:30px;height:30px;border-radius:9px;font-size:15px">' + (pos + 1) + '</span><span class="n">' + esc(cur.items[k].t) +
          (cur.vals[k] ? ' <span class="muted" style="font-size:13px;font-weight:500">' + esc(cur.vals[k]) + '</span>' : '') + '</span>' +
          (r.v ? '<span class="' + (ok ? 'okmark' : 'komark') + '">' + (ok ? '✓' : '✗') + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    else if (cur.g === 'pyramide') {
      var giver = findP(cur.giver), partner = findP(cur.partner), word = wordOf(cur);
      var mine = cur.giver === me.pid || cur.partner === me.pid;
      verdict = '<div class="verdict ' + (cur.ok ? 'ok' : 'ko') + '"><span class="big">' + (cur.ok ? 'Trouvé !' : 'Raté') + '</span>' +
        '<span>' + esc(giver ? giver.name : '?') + ' → ' + esc(partner ? partner.name : '?') + (cur.n ? ' · annonce ' + cur.n + ' indice' + (cur.n > 1 ? 's' : '') : '') + '</span>' +
        (cur.ok && mine ? '<span style="font-weight:800;font-size:22px">+' + r.pts + '</span>' : '') +
        '<span' + (cur.ok ? '' : ' class="muted"') + '>Le mot : <b>' + esc(word) + '</b></span></div>';
    } else if (cur.g === 'croquis') {
      var w = wordOf(cur), drawer = findP(cur.drawer);
      if (cur.drawer === me.pid) {
        verdict = '<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big">' + (r.finders ? r.finders + ' joueur' + (r.finders > 1 ? 's ont' : ' a') + ' trouvé' : 'Personne n\'a trouvé') + '</span>' +
          (r.pts ? '<span style="font-weight:800;font-size:22px">+' + r.pts + '</span>' : '') + '<span>Le mot : <b>' + esc(w) + '</b></span></div>';
      } else {
        verdict = '<div class="verdict ' + (r.found ? 'ok' : 'ko') + '"><span class="big">' + (r.found ? 'Trouvé en ' + ord(r.rank + 1) + ' !' : 'Pas trouvé') + '</span>' +
          (r.pts ? '<span style="font-weight:800;font-size:22px">+' + r.pts + '</span>' : '') +
          '<span' + (r.found ? '' : ' class="muted"') + '>Le dessin de ' + esc(drawer ? drawer.name : '?') + ' : <b>' + esc(w) + '</b></span></div>';
      }
    }
    if (cur.g === 'drapeaux') {
      var nf = cur.order.length;
      verdict = '<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big">' + (r.v == null ? 'Pas de réponse' : (r.good || 0) + ' / ' + nf + ' bien placés') + '</span>' +
        (r.pts ? '<span>+' + r.pts + (r.good === nf ? ' · sans faute !' : '') + '</span>' : '') + '</div>';
      extra = '<div class="stack" style="gap:6px">' + cur.order.map(function (k, pos) {
        var ok = r.v && r.v[pos] === k;
        return '<div class="prow">' + flagImg(cur.items[k].f, 'flag sm') + '<span class="n">' + esc(cur.names[pos]) + '</span>' +
          (r.v ? '<span class="' + (ok ? 'okmark' : 'komark') + '">' + (ok ? '✓' : '✗') + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    var nv = newVerdict(cur, r);
    if (nv) { verdict = nv[0]; extra = nv[1] || ''; }
    var last = S.round >= S.deck.length;
    var ctrl = S.captain === me.pid ?
      '<button class="btn" id="next">' + (last ? 'Voir le classement final' : 'Épreuve suivante') + '</button>' :
      '<div class="note">' + esc(capName()) + ' passe à la suite</div>';
    var reported = DATA.reports[cur.id];
    if (!setView('rev|' + S.round + '|' + S.captain + '|' + S.players.map(function (p) { return p.pid + (p.off ? '-' : '+'); }).join(), '<div class="ph">' + topbar() + verdict + extra + infoBlock(cur, false) + teamLine() + rankingRows(true) + '<div class="grow"></div>' + ctrl +
      '<button class="linkbtn small" id="report"' + (reported ? ' disabled' : '') + '>' + (reported ? 'Question signalée ✓' : 'Signaler cette question') + '</button></div>')) return;
    on('next', 'click', function () { send({ t: 'cmd', cmd: 'next' }); });
    on('report', 'click', function () {
      DATA.reports[cur.id] = true;
      sb.from('reports').upsert({ qid: cur.id }, { ignoreDuplicates: true }).then(function () {});
      $('report').textContent = 'Question signalée ✓';
      $('report').disabled = true;
    });
  }

  function phoneFinal() {
    var S = C.S, rk = ranked(), pos = 1;
    for (var i = 0; i < rk.length; i++) if (rk[i].pid === me.pid) pos = i + 1;
    var ctrl = S.captain === me.pid ?
      '<div class="duo-btns"><button class="btn ghost" id="lobby">Salon</button><button class="btn" id="again">Revanche</button></div>' :
      '<div class="note">' + esc(capName()) + ' choisit la suite</div>';
    var mine = (S.titles || {})[me.pid] || [];
    var teams = teamTotals(), myP = findP(me.pid), head;
    if (teams) {
      var win = teams[0].pts === teams[1].pts ? -1 : (teams[0].pts > teams[1].pts ? 0 : 1);
      head = win < 0 ? 'Égalité parfaite !' : (myP && myP.team === win ? 'Ton équipe gagne !' : 'Ton équipe a perdu');
    } else head = pos === 1 ? 'Tu gagnes !' : 'Tu termines ' + ord(pos);
    var titles = mine.length ? '<div class="titles">' + mine.map(function (t) { return '<div class="ttl"><b>' + esc(t.name) + '</b><span>' + esc(t.why) + '</span></div>'; }).join('') + '</div>' : '';
    if (!setView('fin|' + S.captain + JSON.stringify(S.players), '<div class="ph"><div class="verdict ' + ((teams ? head.indexOf('gagne') > 0 : pos === 1) ? 'ok' : 'ko') + '"><span>Partie terminée</span><span class="big">' +
      head + '</span></div>' + titles + teamLine() + rankingRows(false) + '<div class="grow"></div>' + ctrl +
      '<button class="linkbtn" id="quit">Quitter la partie</button></div>')) return;
    on('again', 'click', function () { send({ t: 'cmd', cmd: 'rematch' }); });
    on('lobby', 'click', function () { send({ t: 'cmd', cmd: 'lobby' }); });
    on('quit', 'click', leave);
  }

  // ================= PYRAMIDE & CROQUIS (téléphone) =================
  function wordOf(cur) {
    var list = QUESTIONS[cur.g] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === cur.id) return list[i].a;
    return '?';
  }

  function headRow(label) {
    var S = C.S;
    return '<div class="stack" style="gap:8px"><div class="rowx"><span>' + esc(label) + ' · ' + S.round + '/' + S.deck.length + (S.mult > 1 ? ' · ×2' : '') + '</span>' +
      '<b style="color:var(--strong)"><span data-sec></span> s</b></div><div class="bar"><i data-bar></i></div></div>';
  }

  function wordCard(w, small) {
    return '<div class="wordcard' + (small ? ' small' : '') + '"><span class="k">Mot secret</span><span class="w">' + esc(w) + '</span></div>';
  }

  function phonePyr() {
    var S = C.S, cur = S.cur, giver = findP(cur.giver), partner = findP(cur.partner);
    var role = cur.giver === me.pid ? 'giver' : cur.partner === me.pid ? 'partner' : 'spec';
    var key = 'pyr|' + S.round + '|' + cur.step + '|' + role;
    var gName = esc(giver ? giver.name : '?'), pName = esc(partner ? partner.name : '?');
    var ann = cur.n ? 'Annonce : ' + cur.n + ' indice' + (cur.n > 1 ? 's' : '') + ' · ' + [0, 30, 20, 10][cur.n] + ' pts' : 'Annonce en cours…';
    var body = '';
    if (role === 'giver') {
      body = '<div class="duo">Tu fais deviner à ' + (partner ? av(partner, 30) : '') + ' <b>' + pName + '</b></div>' + wordCard(wordOf(cur));
      if (cur.step === 'announce') {
        body += '<div class="stack" style="gap:8px"><span class="label">En combien d\'indices ?</span><div class="annonce" id="ann">' +
          [1, 2, 3].map(function (n) { return '<button type="button" data-n="' + n + '"><b>' + n + ' indice' + (n > 1 ? 's' : '') + '</b><span>' + [0, 30, 20, 10][n] + ' pts</span></button>'; }).join('') +
          '</div><span class="muted" style="font-size:13px;text-align:center">Un seul mot par indice, à voix haute</span></div>';
      } else {
        body += '<div class="note">' + ann + '</div><div class="grow"></div><div class="duo-btns"><button class="btn ghost" id="ko">Raté</button><button class="btn good" id="ok">Trouvé</button></div>';
      }
    } else if (role === 'partner') {
      body = '<div class="grow"></div><div class="verdict ok" style="padding:24px 16px"><span class="big" style="font-size:30px">C\'est toi qui devines !</span>' +
        '<span>' + gName + ' te donne des indices d\'un seul mot. Réponds à voix haute.</span></div><div class="note">' + ann + '</div><div class="grow"></div>';
    } else {
      body = '<div class="duo">' + (giver ? av(giver, 30) : '') + ' <b>' + gName + '</b> fait deviner à ' + (partner ? av(partner, 30) : '') + ' <b>' + pName + '</b></div>' +
        wordCard(wordOf(cur), true) + '<div class="note">' + ann + '</div>' +
        '<span class="muted" style="font-size:14px;text-align:center">Surveillez : un seul mot par indice, et pas de mot de la même famille. Ne montrez pas votre écran !</span>';
    }
    if (!setView(key, '<div class="ph">' + topbar() + headRow('Pyramide') + body + (role === 'giver' && cur.step === 'play' ? '' : '<div class="grow"></div>') + '</div>')) return;
    on('ann', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      send({ t: 'announce', round: S.round, n: Number(b.getAttribute('data-n')) });
    });
    on('ok', 'click', function () { send({ t: 'pyr', round: S.round, ok: true }); });
    on('ko', 'click', function () { send({ t: 'pyr', round: S.round, ok: false }); });
  }

  function phoneCroquis() {
    var S = C.S, cur = S.cur, drawer = findP(cur.drawer), isDrawer = cur.drawer === me.pid;
    var found = (cur.found || []).some(function (f) { return f.pid === me.pid; });
    resetDraw(rkey(S));
    var key = 'cq|' + S.round + '|' + (isDrawer ? 'd' : found ? 'f' : 'g');
    var body;
    if (isDrawer) {
      body = '<div class="drawhead"><span class="muted">Dessine :</span> <b class="word">' + esc(wordOf(cur)) + '</b></div>' +
        '<div class="board"><canvas id="cv" class="pen"></canvas></div>' +
        '<div class="tools" id="tools">' + PEN_COLORS.map(function (c, i) { return '<button type="button" class="dot' + (C.pen.c === i ? ' on' : '') + '" data-c="' + i + '" style="background:' + c + '" aria-label="Couleur ' + (i + 1) + '"></button>'; }).join('') +
        '<button type="button" class="tool' + (C.pen.w ? ' on' : '') + '" data-w="1">Épais</button><button type="button" class="tool" data-clear="1">Effacer</button></div>' +
        '<div class="note" id="stat"></div>';
    } else {
      body = '<div class="drawhead">' + (drawer ? av(drawer, 26) : '') + ' <b>' + esc(drawer ? drawer.name : '?') + '</b> <span class="muted">dessine…</span></div>' +
        '<div class="board"><canvas id="cv"></canvas></div>' +
        (found ? '<div class="verdict ok" style="padding:12px"><span class="big" style="font-size:24px">Trouvé ! Bravo</span></div>' :
          '<form class="guessrow" id="gf" action="#"><input id="gs" class="input" enterkeyhint="send" maxlength="30" autocomplete="off" placeholder="Ta proposition"><button type="submit" class="btn" id="gsend" style="width:auto">OK</button></form>') +
        '<div class="note" id="stat"></div>';
    }
    var fresh = setView(key, '<div class="ph">' + topbar() + headRow('Croquis') + body + '</div>');
    // mises à jour sans effacer le dessin ni la saisie
    var nf = (cur.found || []).length, guessers = S.players.filter(function (p) { return p.pid !== cur.drawer && !p.off; }).length;
    var fb = (S.fb || {})[me.pid];
    var msg = nf + '/' + guessers + ' ont trouvé';
    if (!isDrawer && !found && fb && fb.n !== C.fbN) { C.fbN = fb.n; C.fbMsg = fb.res === 'near' ? 'Presque ! Essaie encore' : 'Non… essaie encore'; }
    if (!isDrawer && !found && C.fbMsg) msg = C.fbMsg + ' · ' + msg;
    $('stat').textContent = msg;
    if (!fresh) return;
    setupCanvas($('cv'), isDrawer);
    if (isDrawer) {
      on('tools', 'click', function (e) {
        var b = e.target.closest ? e.target.closest('button') : null;
        if (!b) return;
        if (b.getAttribute('data-c') != null) C.pen.c = Number(b.getAttribute('data-c'));
        if (b.getAttribute('data-w')) C.pen.w = C.pen.w ? 0 : 1;
        if (b.getAttribute('data-clear')) { C.draw.strokes = {}; C.draw.order = []; paint(); sendFull(); }
        var bs = $('tools').querySelectorAll('button');
        for (var i = 0; i < bs.length; i++) {
          var c = bs[i].getAttribute('data-c'), w = bs[i].getAttribute('data-w');
          if (c != null) bs[i].className = 'dot' + (Number(c) === C.pen.c ? ' on' : '');
          if (w) bs[i].className = 'tool' + (C.pen.w ? ' on' : '');
        }
      });
    } else {
      var go = function () {
        var v = $('gs').value.replace(/\s+/g, ' ').trim();
        if (!v) return;
        $('gs').value = '';
        $('gs').focus();
        send({ t: 'guess', round: S.round, text: v });
      };
      on('gf', 'submit', function (e) { e.preventDefault(); go(); });
    }
  }

  // Résultat personnel des nouveaux jeux : [verdict, complément]
  function plus(pts) { return pts ? '<span style="font-weight:800;font-size:22px">+' + pts + '</span>' : ''; }
  function newVerdict(cur, r) {
    var S = C.S, res = S.result || {};
    if (cur.g === 'imposteur') {
      var imp = findP(cur.imp), pair = qOf(cur).a || ['?', '?'];
      if (cur.gone) return ['<div class="verdict ko"><span class="big" style="font-size:26px">L\'imposteur a quitté la partie</span><span>Épreuve annulée</span></div>'];
      var head = r.role === 'imp' ? (cur.caught ? 'Démasqué !' : 'Pas vu, pas pris !') : (cur.caught ? 'Imposteur démasqué !' : 'L\'imposteur s\'en sort');
      return ['<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big" style="font-size:26px">' + head + '</span>' +
        '<span>' + (r.role === 'imp' ? 'C\'était toi, l\'imposteur' : 'L\'imposteur : <b>' + esc(imp ? imp.name : '?') + '</b>') + '</span>' + plus(r.pts) +
        '<span>Les autres : <b>' + esc(pair[cur.ci]) + '</b> · imposteur : <b>' + esc(pair[1 - cur.ci]) + '</b></span></div>'];
    }
    if (cur.g === 'rebus') {
      return ['<div class="verdict ' + (r.found ? 'ok' : 'ko') + '"><span class="emo" style="font-size:34px">' + esc(cur.e || '') + '</span><span class="big" style="font-size:26px">' + esc(cur.a) + '</span>' +
        '<span>' + (r.found ? 'Trouvé en ' + ord(r.rank + 1) : 'Pas trouvé') + '</span>' + plus(r.pts) + '</div>'];
    }
    if (cur.g === 'petitbac') {
      var marks = r.marks || [];
      var rows = cur.cats.map(function (c, i) {
        var m = marks[i] || { st: 'empty' };
        var lab = { unique: 'unique', shared: 'en double', rej: 'refusé', bad: 'mauvaise lettre', empty: '—' }[m.st];
        return '<div class="prow"><span class="n" style="font-size:14px"><span class="muted" style="font-weight:600">' + esc(c) + '</span><br>' + esc(m.w || '—') + '</span>' +
          '<span class="tag bac-' + m.st + '">' + lab + '</span><span class="r">' + (m.pts ? '+' + m.pts : '') + '</span></div>';
      }).join('');
      return ['<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big" style="font-size:26px">Lettre ' + esc(cur.l) + '</span>' + (r.pts ? plus(r.pts) : '<span>Aucun point</span>') + '</div>',
        '<div class="stack" style="gap:6px">' + rows + '</div>'];
    }
    if (cur.g === 'bombe') {
      var bp = findP(cur.boom), nw = r.n || 0;
      return ['<div class="verdict ' + (r.boom ? 'ko' : 'ok') + '"><span class="big" style="font-size:26px">' + (r.boom ? 'BOOM ! Elle t\'a explosé dessus' : 'Elle a explosé chez ' + esc(bp ? bp.name : '?')) + '</span>' +
        '<span>' + nw + ' mot' + (nw > 1 ? 's' : '') + ' trouvé' + (nw > 1 ? 's' : '') + '</span>' + (r.boom ? '<span>0 point pour cette manche</span>' : plus(r.pts)) + '</div>'];
    }
    if (cur.g === 'reflexe') {
      return ['<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big">' + (r.v == null ? 'Pas tapé' : r.early ? 'Faux départ' : r.v + ' ms') + '</span>' +
        (r.rank >= 0 && r.v != null && !r.early ? '<span>' + ord(r.rank + 1) + ' plus rapide</span>' : '') + plus(r.pts) + '</div>'];
    }
    if (cur.g === 'memoire') {
      return ['<div class="verdict ' + (r.ok ? 'ok' : 'ko') + '"><span class="big">' + (r.v == null ? 'Pas de réponse' : r.ok ? 'Bonne case !' : 'Raté') + '</span>' + plus(r.pts) + '</div>',
        '<div class="memo small">' + (cur.grid || []).map(function (e, i) { return '<span class="' + (i === cur.ans ? 'good' : i === r.v ? 'bad' : '') + '">' + e + '</span>'; }).join('') + '</div>'];
    }
    if (cur.g === 'geo') {
      var me2 = findP(me.pid), mk = [];
      if (r.v) mk.push({ x: r.v[0], y: r.v[1], c: COLORS[me2 ? me2.color : 0] });
      return ['<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="big" style="font-size:26px">' + esc(cur.q) + '</span>' +
        '<span>' + (r.v == null ? 'Pas de réponse' : r.inside ? 'En plein dedans !' : 'À ' + fmt(r.km) + ' km') + '</span>' + plus(r.pts) + '</div>',
        '<div class="mapbox">' + mapSvg('rmap', { hi: cur.k, marks: mk }) + '</div>'];
    }
    if (cur.g === 'chrono') {
      return ['<div class="verdict ' + (r.pts ? 'ok' : 'ko') + '"><span class="muted">Objectif : ' + cur.n + ' s</span><span class="big">' + (r.v == null ? 'Pas appuyé' : secs(r.v)) + '</span>' +
        (r.v != null ? '<span>' + (r.diff < 50 ? 'Pile-poil !' : 'écart ' + secs(r.diff)) + '</span>' : '') + plus(r.pts) + '</div>'];
    }
    return null;
  }

  // ================= NOUVEAUX JEUX (téléphone) =================
  function qOf(cur) {
    var list = QUESTIONS[cur.g] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === cur.id) return list[i];
    return {};
  }
  function myImpWord(cur) {
    var pair = qOf(cur).a || ['?', '?'];
    return cur.imp === me.pid ? pair[1 - cur.ci] : pair[cur.ci];
  }
  function statLine(done, n) {
    return done ? 'Envoyé · ' + n + '/' + C.S.players.length + ' ont répondu' : '';
  }

  // ---------- L'Imposteur ----------
  function phoneImp() {
    var S = C.S, cur = S.cur, ans = answeredSet();
    var others = S.players.filter(function (p) { return p.pid !== me.pid; });
    var order = (cur.talk || []).map(function (pid, i) { var p = findP(pid); return p ? '<span class="ordp">' + (i + 1) + '. ' + esc(p.name) + '</span>' : ''; }).join('');
    var key = 'imp|' + S.round + '|' + cur.step + '|' + (ans[me.pid] ? 1 : 0) + '|' + (C.myVote || '');
    var body;
    if (cur.step === 'talk') {
      body = wordCard(myImpWord(cur)) +
        '<div class="note small">Un joueur a un mot différent… et ne le sait peut-être pas !</div>' +
        '<div class="stack" style="gap:6px"><span class="label">Chacun dit un mot, dans l\'ordre</span><div class="ordrow">' + order + '</div></div>' +
        '<div class="grow"></div>' +
        (ans[me.pid] ? '<div class="note" id="stat"></div>' : '<button class="btn" id="rdy">On passe au vote</button><div class="note" id="stat"></div>');
    } else {
      var voted = C.myVote || ans[me.pid];
      body = '<div class="wordcard small"><span class="k">Ton mot</span><span class="w">' + esc(myImpWord(cur)) + '</span></div>' +
        '<span class="label">Qui est l\'imposteur ?</span><div class="stack" id="ivote">' + others.map(function (p) {
          var cls = 'choice' + (voted ? (C.myVote === p.pid ? ' sel' : ' dim') : '');
          return '<button type="button" class="' + cls + '" data-p="' + p.pid + '"' + (voted ? ' disabled' : '') + '>' + av(p, 34) + '<span class="grow">' + esc(p.name) + '</span></button>';
        }).join('') + '</div><div class="grow"></div><div class="note" id="stat"></div>';
    }
    var fresh = setView(key, '<div class="ph">' + topbar() + headRow('L\'Imposteur' + (cur.step === 'vote' ? ' · vote' : '')) + body + '</div>');
    var n = (S.answered || []).length;
    $('stat').textContent = cur.step === 'talk' ? n + '/' + S.players.length + ' prêts à voter' : (ans[me.pid] || C.myVote ? 'Vote envoyé · ' : '') + n + '/' + S.players.length + ' ont voté';
    fit();
    if (!fresh) return;
    on('rdy', 'click', function () { send({ t: 'ready', round: S.round }); });
    on('ivote', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b || b.disabled) return;
      C.myVote = b.getAttribute('data-p');
      send({ t: 'answer', round: S.round, val: C.myVote });
      render();
    });
  }

  // ---------- Rébus emoji ----------
  function phoneRebus() {
    var S = C.S, cur = S.cur;
    resetDraw(rkey(S)); // efface aussi « Presque ! » de la fois d'avant
    var found = (cur.found || []).some(function (f) { return f.pid === me.pid; });
    var key = 'rb|' + S.round + '|' + (found ? 1 : 0);
    var fresh = setView(key, '<div class="ph">' + topbar() + headRow('Rébus emoji') +
      '<div class="rebus"><span class="cat">' + esc(cur.cat || '') + '</span><span class="emo">' + esc(cur.e || '') + '</span></div>' +
      (found ? '<div class="verdict ok" style="padding:12px"><span class="big" style="font-size:24px">Trouvé ! Bravo</span></div>' :
        '<form class="guessrow" id="gf" action="#"><input id="gs" class="input" enterkeyhint="send" maxlength="40" autocomplete="off" placeholder="Ta réponse"><button type="submit" class="btn" id="gsend" style="width:auto">OK</button></form>') +
      '<div class="grow"></div><div class="note" id="stat"></div></div>');
    var nf = (cur.found || []).length, fb = (S.fb || {})[me.pid], msg = nf + '/' + S.players.length + ' ont trouvé';
    if (!found && fb && fb.n !== C.fbN) { C.fbN = fb.n; C.fbMsg = fb.res === 'near' ? 'Presque ! Essaie encore' : 'Non… essaie encore'; }
    if (!found && C.fbMsg) msg = C.fbMsg + ' · ' + msg;
    $('stat').textContent = msg;
    fit();
    if (!fresh || found) return;
    var go = function () {
      var v = $('gs').value.replace(/\s+/g, ' ').trim();
      if (!v) return;
      $('gs').value = '';
      $('gs').focus();
      send({ t: 'guess', round: S.round, text: v });
    };
    on('gf', 'submit', function (e) { e.preventDefault(); go(); });
  }

  // ---------- Petit Bac ----------
  function phoneBac() {
    var S = C.S, cur = S.cur, ans = answeredSet();
    if (!C.bac || C.bac.round !== rkey(S)) C.bac = { round: rkey(S), w: cur.cats.map(function () { return ''; }), done: false };
    if (cur.step === 'write') {
      var done = C.bac.done || ans[me.pid];
      var key = 'pb|' + S.round + '|w|' + (done ? 1 : 0);
      var fresh = setView(key, '<div class="ph">' + topbar() + headRow('Petit Bac') +
        '<div class="bacletter"><span>Lettre</span><b>' + esc(cur.l) + '</b></div>' +
        '<div class="stack" id="bacf" style="gap:8px">' + cur.cats.map(function (c, i) {
          return '<label class="bacrow"><span>' + esc(c) + '</span><input class="input" data-i="' + i + '" maxlength="30" autocomplete="off" autocapitalize="sentences" value="' + esc(C.bac.w[i]) + '"' + (done ? ' disabled' : '') + '></label>';
        }).join('') + '</div><div class="grow"></div>' +
        (done ? '' : '<button class="btn" id="bdone">J\'ai fini</button>') + '<div class="note" id="stat"></div></div>');
      $('stat').textContent = done ? 'Grille envoyée · ' + (S.answered || []).length + '/' + S.players.length + ' ont fini' : 'Un mot par catégorie, qui commence par ' + cur.l;
      fit();
      if (!fresh || done) return;
      var t = null, tEnd = null, rk0 = rkey(S);
      var push = function (fin) {
        if (!C.bac || C.bac.round !== rk0) return;
        send({ t: 'answer', round: S.round, val: { w: C.bac.w.slice(), done: !!fin } });
      };
      on('bacf', 'input', function (e) {
        var i = e.target.getAttribute && e.target.getAttribute('data-i');
        if (i == null) return;
        C.bac.w[Number(i)] = e.target.value;
        // un envoi toutes les 2,5 s au plus, et un dernier juste avant la fin du chrono
        if (!t) t = setTimeout(function () { t = null; push(false); }, 2500);
        if (!tEnd) tEnd = setTimeout(function () { if (!C.bac.done) push(false); }, Math.max(0, C.endAt - Date.now() - 600));
      });
      on('bacf', 'keydown', function (e) {
        if (e.key !== 'Enter') return;
        var i = Number(e.target.getAttribute('data-i')), nx = document.querySelector('#bacf input[data-i="' + (i + 1) + '"]');
        if (nx) nx.focus(); else e.target.blur();
      });
      on('bdone', 'click', function () { clearTimeout(t); clearTimeout(tEnd); C.bac.done = true; push(true); render(); });
      return;
    }
    // vérification croisée
    var sheet = cur.sheet || {}, rej = S.bacRej || {}, checked = ans[me.pid];
    var keyC = 'pb|' + S.round + '|c|' + (checked ? 1 : 0) + '|' + JSON.stringify(rej);
    var rows = cur.cats.map(function (c, i) {
      var chips = S.players.map(function (p) {
        var x = (sheet[p.pid] || [])[i];
        if (!x || !x.w) return '';
        var k = p.pid + ':' + i, mineR = rej[k] && rej[k][me.pid], nR = rej[k] ? Object.keys(rej[k]).length : 0;
        var cls = 'bchip' + (x.ok ? '' : ' bad') + (mineR ? ' rej' : '') + (p.pid === me.pid ? ' own' : '');
        return '<button type="button" class="' + cls + '" data-k="' + k + '"' + (p.pid === me.pid || !x.ok || checked ? ' disabled' : '') + '>' +
          '<i style="background:' + COLORS[p.color] + '"></i>' + esc(x.w) + (nR ? ' <small>✗' + nR + '</small>' : '') + '</button>';
      }).join('');
      return '<div class="bacchk"><span class="label">' + esc(c) + '</span><div class="bchips">' + (chips || '<span class="muted" style="font-size:13px">personne</span>') + '</div></div>';
    }).join('');
    var freshC = setView(keyC, '<div class="ph">' + topbar() + headRow('Petit Bac · vérification') +
      '<div class="muted" style="font-size:13px;margin-top:-4px">Touchez un mot qui ne compte pas (inventé, hors sujet…). Barré par la moitié des joueurs, il ne rapporte rien.</div>' +
      '<div class="stack" id="bchk" style="gap:6px">' + rows + '</div><div class="grow"></div>' +
      (checked ? '' : '<button class="btn" id="cdone">C\'est bon pour moi</button>') + '<div class="note" id="stat"></div></div>');
    $('stat').textContent = (S.answered || []).length + '/' + S.players.length + ' ont vérifié';
    fit();
    if (!freshC) return;
    on('bchk', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b || b.disabled) return;
      send({ t: 'bac', round: S.round, key: b.getAttribute('data-k') });
    });
    on('cdone', 'click', function () { send({ t: 'bac', round: S.round, done: true }); });
  }

  // ---------- Réflexe ----------
  function nowMs() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function phoneReflexe() {
    var S = C.S, cur = S.cur;
    if (!C.rx || C.rx.round !== rkey(S)) {
      C.rx = { round: rkey(S), start: nowMs(), state: 'wait', go: 0, sent: null };
      clearTimeout(C.rxT);
      C.rxT = setTimeout(function () {
        if (!C.rx || C.rx.round !== rkey(S) || C.rx.state !== 'wait') return;
        C.rx.state = 'go';
        var pad = $('rxpad');
        if (pad) { pad.className = 'rxpad go'; pad.innerHTML = '<b>TAPE !</b>'; document.body.classList.add('rxon'); }
        C.rx.go = nowMs();
        sfx('go');
      }, cur.wait);
    }
    var rx = C.rx;
    var key = 'rx|' + S.round + '|' + (rx.sent != null ? 1 : 0);
    var inner = rx.sent != null ? (rx.sent < 0 ? '<b>Trop tôt !</b><span>Faux départ</span>' : '<b>' + Math.round(rx.sent) + ' ms</b><span>Envoyé</span>') :
      rx.state === 'go' ? '<b>TAPE !</b>' : '<b>Attends…</b><span>Tape dès que l\'écran devient rouge</span>';
    var fresh = setView(key, '<div class="ph rx">' + topbar(true) + headRow('Réflexe') +
      '<button type="button" id="rxpad" class="rxpad' + (rx.sent != null ? ' sent' : rx.state === 'go' ? ' go' : '') + '">' + inner + '</button>' +
      '<div class="note" id="stat"></div></div>');
    $('stat').textContent = (S.answered || []).length + '/' + S.players.length + ' ont tapé';
    fit();
    if (rx.sent == null && rx.state === 'go') document.body.classList.add('rxon');
  }
  // Tout l'écran réagit, pas seulement le pavé (un pouce sur le bord ou en bas était ignoré).
  document.addEventListener('pointerdown', function (e) {
    var S = C.S, rx = C.rx;
    if (C.tv || C.view.indexOf('rx|') !== 0 || !S || S.phase !== 'question' || !S.cur || S.cur.g !== 'reflexe') return;
    if (!rx || rx.round !== rkey(S) || rx.sent != null) return;
    if (e.target.closest && e.target.closest('#net')) return;
    e.preventDefault();
    var v = rx.state === 'go' ? nowMs() - rx.go : -1;
    rx.sent = v;
    clearTimeout(C.rxT);
    document.body.classList.remove('rxon');
    send({ t: 'answer', round: S.round, val: v < 0 ? 0 : Math.round(v) });
    render();
  });

  // ---------- Mémoire flash ----------
  function phoneMemo() {
    var S = C.S, cur = S.cur, ans = answeredSet();
    var done = C.myAns != null || ans[me.pid];
    var key = 'me|' + S.round + '|' + cur.step + '|' + (done ? 1 : 0);
    var grid;
    if (cur.step === 'show') {
      grid = '<div class="memo">' + (cur.grid || []).map(function (e) { return '<span>' + e + '</span>'; }).join('') + '</div>';
    } else {
      grid = '<div class="memo ask" id="mgrid">' + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) {
        return '<button type="button" data-i="' + i + '" class="' + (done && C.myAns === i ? 'sel' : '') + '"' + (done ? ' disabled' : '') + '>?</button>';
      }).join('') + '</div>';
    }
    var head = cur.step === 'show' ? '<div class="memohead">Mémorise la grille !</div>' : '<div class="memohead">Où était <span class="emo">' + esc(cur.target || '') + '</span> ?</div>';
    var fresh = setView(key, '<div class="ph">' + topbar() + headRow('Mémoire flash') + head + grid + '<div class="grow"></div><div class="note" id="stat"></div></div>');
    $('stat').textContent = cur.step === 'show' ? 'La grille va disparaître…' : done ? statLine(true, (S.answered || []).length) : 'Touche la bonne case';
    fit();
    if (!fresh || cur.step !== 'ask' || done) return;
    on('mgrid', 'click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b || b.disabled) return;
      C.myAns = Number(b.getAttribute('data-i'));
      send({ t: 'answer', round: S.round, val: C.myAns });
      render();
    });
  }

  // ---------- Géo-Devine ----------
  function mapSvg(id, opts) {
    opts = opts || {};
    var hi = opts.hi;
    var paths = GEO.paths.map(function (p) {
      return '<path d="' + p[1] + '"' + (hi && p[0] === hi ? ' class="hi"' : '') + '/>';
    }).join('');
    var marks = (opts.marks || []).map(function (m) {
      return '<circle cx="' + m.x + '" cy="' + m.y + '" r="' + (m.r || 7) + '" fill="' + m.c + '" stroke="#1B1B1E" stroke-width="2"/>';
    }).join('');
    return '<svg id="' + id + '" class="map" viewBox="' + (opts.vb || ('0 0 ' + GEO.w + ' ' + GEO.h)) + '" preserveAspectRatio="xMidYMid meet"><rect x="-500" y="-500" width="2000" height="1400" class="sea"/>' +
      '<g class="land">' + paths + '</g><g id="' + id + 'm">' + marks + '</g></svg>';
  }
  // Écran téléphone : carte plein cadre, glisser pour déplacer, pincer pour zoomer, toucher pour poser
  // l'épingle, attraper l'épingle pour l'ajuster (elle se décale au-dessus du doigt). Calculs : geoview.js.
  var GEO_LIFT = 56;  // décalage de l'épingle attrapée, au-dessus du doigt (px)
  var GEO_GRAB = 40;  // distance (px) à laquelle on attrape l'épingle
  var GEO_TAP_ZOOM = 3.2; // un premier toucher de loin rapproche la vue de ce facteur
  C.geoLocked = false; C.geoFs = false; C.geoRotFail = false; C.geoMsg = '';

  function geoBox() {
    var el = $('gmap');
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { w: r.width, h: r.height, left: r.left, top: r.top } : null;
  }
  function geoHelp(g) {
    if (C.geoMsg) return C.geoMsg;
    if (g.sent || (C.S && answeredSet()[me.pid])) return 'Position envoyée';
    return g.pin ? 'Attrape l\'épingle pour l\'ajuster, puis valide' : 'Touche la carte · pince pour zoomer · plus tu es près, plus tu marques';
  }
  function geoCanRotate() {
    try {
      return !!(window.screen && screen.orientation && typeof screen.orientation.lock === 'function' &&
        window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch (e) { return false; }
  }
  // Met l'écran à jour d'après l'état C.geo : vue, épingle, boutons, aide
  function geoApply() {
    var g = C.geo, box = geoBox();
    if (!g || !box || !$('gbox')) return;
    g.v = g.v ? GeoView.clampView(g.v, GEO, box) : GeoView.fullView(GEO, box);
    $('gmap').setAttribute('viewBox', GeoView.viewBox(g.v, box));
    var pin = $('gpin');
    if (pin) {
      if (g.pin) {
        var s = GeoView.toScreen(g.v, box, g.pin[0], g.pin[1]);
        pin.style.display = 'block';
        pin.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)';
      } else {
        pin.style.display = 'none';
      }
    }
    var gb = $('gback'); if (gb) gb.disabled = GeoView.isFull(g.v, GEO, box);
    var ok = $('gok'); if (ok) ok.disabled = !g.pin;
    var hp = $('ghelp'); if (hp) hp.textContent = geoHelp(g);
    var rb = $('grot');
    if (rb) {
      var show = !C.geoRotFail && (C.geoLocked || (geoCanRotate() && window.innerHeight > window.innerWidth));
      rb.style.display = show ? '' : 'none';
      rb.textContent = C.geoLocked ? 'Portrait' : 'Paysage';
    }
  }
  function geoSay(msg) {
    C.geoMsg = msg;
    geoApply();
    setTimeout(function () { C.geoMsg = ''; geoApply(); }, 4500);
  }
  // Rotation : uniquement si le téléphone le permet (verrouillage d'orientation de Chrome Android).
  function geoRotate() {
    if (C.geoLocked) { geoUnlock(); return; }
    var de = document.documentElement;
    var standalone = false;
    try { standalone = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch (e) {}
    var reqFs = standalone ? null : (de.requestFullscreen || de.webkitRequestFullscreen);
    function fail() {
      C.geoRotFail = true;
      if (C.geoFs) { C.geoFs = false; try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
      geoSay('Rotation impossible ici : tourne ton téléphone à la main');
    }
    function lock() {
      var pr = null;
      try { pr = screen.orientation.lock('landscape'); } catch (e) { pr = null; }
      if (pr && pr.then) pr.then(function () { C.geoLocked = true; geoApply(); }, fail); else fail();
    }
    if (reqFs) {
      var r = null;
      try { r = reqFs.call(de); } catch (e) { r = null; }
      C.geoFs = true;
      if (r && r.then) r.then(lock, fail); else lock();
    } else {
      lock();
    }
  }
  function geoUnlock() {
    if (!C.geoLocked && !C.geoFs) return;
    C.geoLocked = false;
    try { screen.orientation.unlock(); } catch (e) {}
    if (C.geoFs) { C.geoFs = false; try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e2) {} }
    geoApply();
  }
  window.addEventListener('resize', function () { if (C.geo && $('gmap')) { geoApply(); setTimeout(geoApply, 150); } });
  document.addEventListener('fullscreenchange', function () {
    if (C.geoFs && !document.fullscreenElement) { C.geoFs = false; C.geoLocked = false; geoApply(); }
  });

  function geoBind(g, round) {
    var area = $('gbox'), pts = {}, st = null;
    function rect() { return geoBox(); }
    function count() { var n = 0, k; for (k in pts) if (pts.hasOwnProperty(k)) n++; return n; }
    function twoPts() { var a = [], k; for (k in pts) if (pts.hasOwnProperty(k)) a.push(pts[k]); return a.length >= 2 ? a : null; }
    function dist(a, b) { return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }
    function startPinch(b) {
      var q = twoPts();
      if (!q) return;
      st = { mode: 'pinch', moved: true, v0: g.v, d0: Math.max(dist(q[0], q[1]), 1),
        m0: { x: (q[0].x + q[1].x) / 2 - b.left, y: (q[0].y + q[1].y) / 2 - b.top } };
    }
    function tap(b, p) {
      var m = GeoView.toMap(g.v, b, p.x - b.left, p.y - b.top);
      g.pin = GeoView.clampPoint(GEO, m.x, m.y);
      // premier toucher depuis la vue d'ensemble : on rapproche la vue autour de l'épingle
      if (g.v.w > GEO.w / 2.5) g.v = GeoView.zoomOn(g.v, GEO, b, GEO_TAP_ZOOM, g.pin[0], g.pin[1]);
      geoApply();
    }
    area.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('.gb')) return; // boutons posés sur la carte
      var b = rect();
      if (!b) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { area.setPointerCapture(e.pointerId); } catch (err) {}
      var n = count();
      if (n === 1) {
        var grab = false;
        if (g.pin) {
          var ps = GeoView.toScreen(g.v, b, g.pin[0], g.pin[1]);
          grab = dist({ x: ps.x + b.left, y: ps.y + b.top }, pts[e.pointerId]) <= GEO_GRAB;
        }
        st = { mode: grab ? 'pin' : 'pan', x: e.clientX, y: e.clientY, t: Date.now(), moved: false, v0: g.v };
      } else if (n === 2) {
        startPinch(b);
      }
      e.preventDefault();
    });
    area.addEventListener('pointermove', function (e) {
      if (!st || !pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var b = rect();
      if (!b) return;
      if (st.mode === 'pinch') {
        var q = twoPts();
        if (!q) return;
        g.v = GeoView.pinch(st.v0, GEO, b, st.d0, st.m0, dist(q[0], q[1]),
          { x: (q[0].x + q[1].x) / 2 - b.left, y: (q[0].y + q[1].y) / 2 - b.top });
        geoApply();
        return;
      }
      var dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.moved && Math.abs(dx) + Math.abs(dy) < 8) return;
      st.moved = true;
      if (st.mode === 'pin') {
        var m = GeoView.toMap(g.v, b, e.clientX - b.left, e.clientY - b.top - GEO_LIFT);
        g.pin = GeoView.clampPoint(GEO, m.x, m.y);
      } else {
        g.v = GeoView.panBy(st.v0, GEO, b, dx, dy);
      }
      geoApply();
    });
    function release(e, cancelled) {
      var last = pts[e.pointerId];
      if (!last) return;
      delete pts[e.pointerId];
      var b = rect(), n = count();
      if (n === 1 && b) {
        // il reste un doigt après un pincement : on continue en glissant, sans saut
        var k, rest = null;
        for (k in pts) if (pts.hasOwnProperty(k)) rest = pts[k];
        st = { mode: 'pan', x: rest.x, y: rest.y, t: 0, moved: true, v0: g.v };
      } else if (n === 0) {
        if (st && b && !cancelled && st.mode !== 'pinch' && !st.moved && Date.now() - st.t < 700) tap(b, last);
        st = null;
      }
    }
    area.addEventListener('pointerup', function (e) { release(e, false); });
    area.addEventListener('pointercancel', function (e) { release(e, true); });
    area.addEventListener('wheel', function (e) {
      var b = rect();
      if (!b) return;
      e.preventDefault();
      g.v = GeoView.zoomAt(g.v, GEO, b, e.deltaY < 0 ? 1.3 : 1 / 1.3, e.clientX - b.left, e.clientY - b.top);
      geoApply();
    }, false);
    on('gzi', 'click', function () {
      var b = rect();
      if (!b) return;
      g.v = g.pin ? GeoView.zoomOn(g.v, GEO, b, 1.8, g.pin[0], g.pin[1]) : GeoView.zoomAt(g.v, GEO, b, 1.8, b.w / 2, b.h / 2);
      geoApply();
    });
    on('gzo', 'click', function () {
      var b = rect();
      if (!b) return;
      g.v = GeoView.zoomAt(g.v, GEO, b, 1 / 1.8, b.w / 2, b.h / 2);
      geoApply();
    });
    on('grot', 'click', geoRotate);
    on('gback', 'click', function () { var b = rect(); if (b) { g.v = GeoView.fullView(GEO, b); geoApply(); } });
    on('gok', 'click', function () {
      if (!g.pin || g.sent) return;
      g.sent = true;
      send({ t: 'answer', round: round, val: g.pin });
      render();
    });
  }

  function phoneGeo() {
    var S = C.S, cur = S.cur, ans = answeredSet();
    if (!C.geo || C.geo.round !== rkey(S)) C.geo = { round: rkey(S), v: null, pin: null, sent: false };
    var g = C.geo, done = g.sent || ans[me.pid];
    var p = findP(me.pid);
    var ctl = done ? '' : '<div class="gctl"><button type="button" class="gb" id="gzi" aria-label="Zoom avant">+</button>' +
      '<button type="button" class="gb" id="gzo" aria-label="Zoom arrière">−</button></div>' +
      '<button type="button" class="gb gb-rot" id="grot" style="display:none">Paysage</button>';
    var fresh = setView('geo|' + S.round + '|' + (done ? 1 : 0), '<div class="ph geo">' + topbar() + headRow('Géo-Devine') +
      '<div class="geoq"><span>Où se trouve</span><b>' + esc(cur.q) + '</b></div>' +
      '<div class="mapbox geomap" id="gbox">' + mapSvg('gmap', {}) +
      '<div class="gpin" id="gpin" style="--pc:' + COLORS[p ? p.color : 0] + '"><b></b></div>' + ctl + '</div>' +
      '<div class="muted ghelp" id="ghelp"></div>' +
      (done ? '' : '<div class="duo-btns"><button class="btn ghost" id="gback" disabled>Dézoomer</button><button class="btn" id="gok" disabled>Valider</button></div>') +
      (done ? '<div class="note" id="stat"></div>' : '') + '</div>');
    var st = $('stat');
    if (st) st.textContent = statLine(true, (S.answered || []).length);
    fit();
    geoApply();
    if (!fresh) return;
    // le cadre peut encore changer de taille juste après l'affichage (polices, barre du navigateur, rotation)
    setTimeout(geoApply, 60);
    if (window.ResizeObserver) {
      if (C.geoRO) C.geoRO.disconnect();
      C.geoRO = new ResizeObserver(function () { geoApply(); });
      C.geoRO.observe($('gbox'));
    }
    if (done) return;
    geoBind(g, S.round);
  }

  // ---------- La Bombe ----------
  var BOMB_SVG = '<svg class="bombsvg" viewBox="0 0 100 100"><circle cx="46" cy="60" r="30" fill="#14121F"/>' +
    '<path d="M64 36c6-8 12-10 18-8" stroke="#14121F" stroke-width="6" fill="none" stroke-linecap="round"/>' +
    '<g class="spark"><circle cx="85" cy="25" r="6" fill="#F5C518"/><path d="M85 12v8M85 30v8M72 25h8M90 25h8" stroke="#E5484D" stroke-width="3" stroke-linecap="round"/></g>' +
    '<circle cx="36" cy="48" r="7" fill="#fff" opacity=".35"/></svg>';
  function phoneBombe() {
    var S = C.S, cur = S.cur, mine = cur.holder === me.pid, rej = (S.reject || {})[me.pid];
    var key = 'bo|' + S.round + '|' + (mine ? 1 : 0) + '|' + (mine ? cur.passes || 0 : 0);
    var body = mine
      ? '<div class="bomb hot">' + BOMB_SVG + '</div><form class="stack" id="bf" action="#"><input id="bw" class="input big" enterkeyhint="send" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="' + esc(cur.letter) + '…">' +
        '<div class="note bombrej">' + '&nbsp;</div><button type="submit" class="btn" id="bsend">Valider</button></form>'
      : '<div class="bomb">' + BOMB_SVG + '</div><div class="note" style="text-align:center">La bombe circule… ne la garde pas !</div>';
    var fresh = setView(key, '<div class="ph">' + topbar() + '<div class="bombhead"><span>Un mot qui commence par</span><b>' + esc(cur.letter) + '</b></div>' + body + '<div class="grow"></div></div>');
    fit();
    // refus : on garde le champ (et donc le clavier ouvert), on prévient et on sélectionne le mot
    if (mine && fresh) C.bombN = rej ? rej.n : 0;
    else if (mine && rej && rej.n !== C.bombN) {
      C.bombN = rej.n;
      document.querySelector('.bombrej').textContent = 'Refusé';
      $('bsend').disabled = false;
      try { $('bw').select(); } catch (e) {}
    }
    if (!fresh || !mine) return;
    function go() {
      var v = $('bw').value.replace(/^\s+|\s+$/g, '');
      if (!v) { $('bw').focus(); return; }
      $('bsend').disabled = true;
      setTimeout(function () { var b = $('bsend'); if (b) b.disabled = false; }, 2500);
      send({ t: 'answer', round: S.round, val: v });
    }
    // formulaire : la touche Entrée / Envoyer de l'iPhone valide vraiment
    on('bf', 'submit', function (e) { e.preventDefault(); if (!$('bsend').disabled) go(); });
    on('bw', 'input', function () { document.querySelector('.bombrej').innerHTML = '&nbsp;'; });
    setTimeout(function () { var i = $('bw'); if (i) i.focus(); }, 60);
  }
  function tvBombe() {
    var S = C.S, cur = S.cur;
    var fresh = setView('tbo|' + S.round, '<div class="tvw">' + tvBar(false) + '<div class="bombtv"><span>Un mot qui commence par</span><b>' + esc(cur.letter) + '</b>' +
      '<div class="bomb hot">' + BOMB_SVG + '</div></div><div class="foot muted">La bombe passe de téléphone en téléphone…</div></div>');
    if (fresh) {
      clearInterval(C.bombT);
      C.bombT = setInterval(function () {
        if (!C.S || C.S.phase !== 'question' || !C.S.cur || C.S.cur.g !== 'bombe') { clearInterval(C.bombT); return; }
        sfx('tick');
      }, 800);
    }
  }

  // ---------- Pile-poil ----------
  function phoneChrono() {
    var S = C.S, cur = S.cur, ans = answeredSet();
    if (!C.cl || C.cl.round !== rkey(S)) C.cl = { round: rkey(S), start: nowMs(), sent: null };
    var cl = C.cl, done = cl.sent != null || ans[me.pid];
    var key = 'ch|' + S.round + '|' + (done ? 1 : 0);
    var fresh = setView(key, '<div class="ph">' + topbar() +
      '<div class="chronohead"><span>Compte dans ta tête</span><b>' + cur.n + ' secondes</b><span>et appuie au bon moment. Pas de triche avec une montre !</span></div>' +
      '<button type="button" id="clbtn" class="clbtn' + (done ? ' sent' : '') + '"' + (done ? ' disabled' : '') + '>' + (done ? 'Envoyé' : 'STOP') + '</button>' +
      '<div class="note" id="stat"></div></div>');
    $('stat').textContent = (S.answered || []).length + '/' + S.players.length + ' ont appuyé';
    fit();
    if (!fresh || done) return;
    $('clbtn').addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (C.cl.sent != null) return;
      C.cl.sent = nowMs() - C.cl.start;
      send({ t: 'answer', round: S.round, val: Math.round(C.cl.sent) });
      render();
    });
  }
  function secs(ms) { return (ms / 1000).toFixed(1).replace('.', ',') + ' s'; }

  // ---------- dessin partagé ----------
  var PEN_COLORS = ['#14121F', '#E5484D', '#2F7BFF', '#22A06B'];
  var PEN_MS = 150; // un envoi du dessin toutes les 150 ms au plus (limite Supabase : 100 messages/s)
  var PEN_W = [0.009, 0.024];
  C.pen = { c: 0, w: 0 };
  C.draw = { round: -1, strokes: {}, order: [] };
  C.cv = null;

  function resetDraw(round) {
    if (C.draw.round === round) return;
    C.draw = { round: round, strokes: {}, order: [] };
    C.fbN = 0; C.fbMsg = '';
  }

  function onDraw(p, full) {
    if (!p || !C.S || p.r !== C.S.round) return;
    resetDraw(rkey(C.S)); // le numéro de manche seul se répète d'une partie à l'autre
    if (C.S.cur && C.S.cur.drawer === me.pid && !C.tv) return; // c'est moi qui dessine
    if (full) {
      C.draw.strokes = {}; C.draw.order = [];
      (p.s || []).forEach(function (st) { C.draw.strokes[st.id] = { c: st.c, w: st.w, p: st.p.slice() }; C.draw.order.push(st.id); });
      paint();
      return;
    }
    (p.s || []).forEach(function (seg) {
      var st = C.draw.strokes[seg.id];
      if (!st) { st = C.draw.strokes[seg.id] = { c: seg.c, w: seg.w, p: [] }; C.draw.order.push(seg.id); }
      var from = st.p.length;
      for (var i = 0; i < seg.p.length; i++) st.p.push(seg.p[i]);
      paintStroke(st, Math.max(0, from - 2));
    });
  }

  function setupCanvas(cv, pen) {
    C.cv = cv;
    if (!cv) return;
    var size = function () {
      var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
      paint();
    };
    size();
    window.addEventListener('resize', size);
    if (pen) bindPen(cv);
  }

  function ctx2d() {
    if (!C.cv || !document.body.contains(C.cv)) return null;
    return C.cv.getContext('2d');
  }

  function paint() {
    var g = ctx2d();
    if (!g) return;
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, C.cv.width, C.cv.height);
    C.draw.order.forEach(function (id) { paintStroke(C.draw.strokes[id], 0); });
  }

  function paintStroke(st, from) {
    var g = ctx2d();
    if (!g || !st || st.p.length < 2) return;
    var W = C.cv.width, H = C.cv.height;
    g.strokeStyle = PEN_COLORS[st.c] || PEN_COLORS[0];
    g.lineWidth = Math.max(1.5, PEN_W[st.w ? 1 : 0] * W);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    var i = from - (from % 2);
    g.moveTo(st.p[i] * W, st.p[i + 1] * H);
    if (st.p.length === 2 || st.p.length - i <= 2) g.lineTo(st.p[i] * W + 0.1, st.p[i + 1] * H);
    for (i += 2; i < st.p.length; i += 2) g.lineTo(st.p[i] * W, st.p[i + 1] * H);
    g.stroke();
  }

  function sendFull() {
    var list = C.draw.order.map(function (id) { var st = C.draw.strokes[id]; return { id: id, c: st.c, w: st.w, p: st.p }; });
    chSend('dfull', { r: C.S.round, s: list });
  }

  function bindPen(cv) {
    var cur = null, pending = {}, n = 0, flushT = null;
    function pt(e) {
      var r = cv.getBoundingClientRect();
      return [Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 1000) / 1000,
              Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 1000) / 1000];
    }
    function flush() {
      flushT = null;
      var segs = Object.keys(pending).map(function (id) { return pending[id]; });
      pending = {};
      if (segs.length) chSend('d', { r: C.S.round, s: segs });
    }
    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      var id = me.pid.slice(0, 4) + '-' + C.S.round + '-' + (++n);
      var p = pt(e);
      cur = { id: id, st: { c: C.pen.c, w: C.pen.w, p: [p[0], p[1]] } };
      C.draw.strokes[id] = cur.st; C.draw.order.push(id);
      pending[id] = { id: id, c: cur.st.c, w: cur.st.w, p: [p[0], p[1]] };
      paintStroke(cur.st, 0);
      if (!flushT) flushT = setTimeout(flush, PEN_MS);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!cur) return;
      var p = pt(e), st = cur.st;
      st.p.push(p[0], p[1]);
      var seg = pending[cur.id] || (pending[cur.id] = { id: cur.id, c: st.c, w: st.w, p: [] });
      seg.p.push(p[0], p[1]);
      paintStroke(st, st.p.length - 4);
      if (!flushT) flushT = setTimeout(flush, PEN_MS);
    });
    // fin de trait : le morceau suffit ; le dessin complet part toutes les 4 s (rattrapage des messages perdus)
    function up() { if (!cur) return; cur = null; if (!flushT) flushT = setTimeout(flush, PEN_MS); }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    clearInterval(C.fullT);
    C.fullT = setInterval(function () {
      if (!C.S || C.S.phase !== 'question' || !C.S.cur || C.S.cur.drawer !== me.pid) { clearInterval(C.fullT); return; }
      sendFull();
    }, 4000);
  }

  // ================= TÉLÉ =================
  function sizeTv() {
    var fs = Math.min(window.innerWidth / 80, window.innerHeight / 45);
    document.documentElement.style.fontSize = fs + 'px';
  }

  function renderTv() {
    var S = C.S;
    if (S.phase === 'lobby') return tvLobby();
    if (S.phase === 'draw') return tvDraw();
    if (S.phase === 'question') return tvQuestion();
    if (S.phase === 'vote') return tvVote();
    if (S.phase === 'reveal') return tvReveal();
    if (S.phase === 'final') return tvFinal();
  }

  function tvLobby() {
    var S = C.S, st = S.settings;
    var key = 'tlobby|' + JSON.stringify([S.players, S.captain, st, !!S.preparing]) + '|' + (DATA.season ? DATA.season.stamp : '');
    var many = S.players.length > 3;
    var rows = S.players.map(function (p) {
      return '<div class="prow2">' + avR(p, many ? 2 : 3.4) + '<span style="flex:1">' + esc(p.name) + '</span>' +
        (p.pid === S.captain ? '<span class="chip" style="font-size:1rem">capitaine</span>' : '') + '</div>';
    }).join('');
    if (S.players.length < 3) rows += '<div class="prow2 empty"><span class="av ghost" style="width:3.4rem;height:3.4rem"></span>En attente des joueurs…</div>';
    var gamesTxt = st.games.length === Object.keys(GAMES).length ? 'Les ' + st.games.length + ' jeux' :
      st.games.length > 2 ? st.games.length + ' jeux' : st.games.map(gameName).join(' + ');
    var chips = '<span class="chip">' + st.count + ' épreuves</span><span class="chip">' + esc(gamesTxt) + '</span>' +
      (st.mode === 'manches' ? '<span class="chip">Par manches</span>' : '') +
      (st.teams ? '<span class="chip">2 équipes</span>' : '') +
      (st.finale ? '<span class="chip">Finale ×2</span>' : '');
    var who = S.captain ? esc(capName()) + ' lance la partie depuis son téléphone' : 'Le premier joueur arrivé lancera la partie';
    if (S.preparing) who = '<b>Préparation des questions…</b>';
    if (DATA.season && DATA.season.rows.length) {
      var top = DATA.season.rows[0];
      who = esc(DATA.season.label) + ' · en tête : <b>' + esc(top.name) + '</b> (' + top.wins + ' victoire' + (top.wins > 1 ? 's' : '') + ')<br>' + who;
    }
    var tiles = C.code.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('');
    setView(key, '<div class="tvw"><div class="lobby"><div class="l">' +
      '<div><p class="brand-k' + (theme === 'noel' ? ' voeux' : '') + '">' + voeu() + '</p><h1 class="brand">Dé-lire</h1></div>' +
      '<div class="qrrow"><div class="qr">' + qrSvg(joinUrl()) + '</div><div style="display:flex;flex-direction:column;gap:1rem">' +
      '<div style="font-size:1.7rem;font-weight:600">Scannez avec votre téléphone</div>' +
      '<div class="muted" style="font-size:1.25rem">ou ouvrez ' + esc(location.host + location.pathname.replace(/index\.html$/, '').replace(/\/$/, '')) + ' et entrez le code</div><div class="tiles">' + tiles + '</div></div></div></div>' +
      '<div class="players' + (many ? ' many' : '') + '"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:.4rem"><h2 class="display" style="margin:0;font-size:2.4rem">Joueurs</h2>' +
      '<span class="muted" style="font-size:1.4rem">' + S.players.length + ' / 8</span></div>' + rows +
      '<div class="bas" style="margin-top:auto;display:flex;flex-direction:column;gap:.4rem"><div style="display:flex;gap:.6rem;flex-wrap:wrap">' + chips + '</div>' +
      '<div class="muted" style="font-size:1.1rem">' + who + '</div></div></div></div></div>');
  }

  function tvBar(withRing, sub) {
    var S = C.S, cur = S.cur;
    return '<div class="tbar"><div class="l"><span class="chip accent">' + esc(gameName(cur.g)) + '</span>' + (sub ? '<span class="chip">' + esc(sub) + '</span>' : '') +
      '<span class="muted">Épreuve ' + S.round + ' / ' + S.deck.length + '</span>' + x2chip() + '</div>' +
      (withRing ? '<div class="ring" data-ring><span data-sec></span></div>' : '') + '</div>';
  }

  function tvDraw() {
    var S = C.S, g = S.deck[S.round - 1];
    setView('tdraw|' + S.round + theme, '<div class="tvw"><div class="drawc"><span class="k">Épreuve ' + S.round + ' / ' + S.deck.length + '</span>' +
      '<span class="g">' + esc(gameName(g)) + '</span>' + (S.mult > 1 ? '<span><span class="chip x2">Finale : points doubles</span></span>' : '') + '</div>' + (theme === 'noel' ? '<div class="voeux tvv">' + voeu() + '</div>' : '') + '</div>');
  }

  function tvWho(label) {
    var ans = answeredSet();
    return '<span class="muted">' + (label || 'Ont répondu') + '</span>' + C.S.players.map(function (p) {
      var ok = ans[p.pid];
      return '<span class="who-it' + (ok ? '' : ' off') + '">' + avR(p, 2.8, !ok) + esc(p.name) + '</span>';
    }).join('');
  }

  function tvQuestion() {
    if (C.S.cur.g === 'pyramide') return tvPyr();
    if (C.S.cur.g === 'croquis') return tvCroquis();
    var G = C.S.cur.g;
    if (G === 'imposteur') return tvImp();
    if (G === 'rebus') return tvRebus();
    if (G === 'petitbac') return tvBac();
    if (G === 'reflexe') return tvReflexe();
    if (G === 'memoire') return tvMemo();
    if (G === 'geo') return tvGeo();
    if (G === 'chrono') return tvChrono();
    if (G === 'bombe') return tvBombe();
    var S = C.S, cur = S.cur, body = '';
    if (cur.g === 'culture') {
      body = '<div class="grid2">' + cur.c.map(function (t, i) {
        return '<div class="opt"><span class="letter">' + LETTERS[i] + '</span><span class="t">' + esc(t) + '</span></div>';
      }).join('') + '</div>';
    } else if (cur.g === 'estimation') {
      body = '<div class="muted" style="font-size:1.8rem">Tapez un nombre sur votre téléphone' + (cur.u ? ' — réponse en ' + esc(cur.u) : '') + '</div>';
    } else if (cur.g === 'bluff') {
      body = '<div class="muted" style="font-size:1.8rem">Inventez une fausse réponse crédible sur votre téléphone</div>';
    } else if (cur.g === 'drapeaux') {
      body = '<div class="grid4 fn">' + cur.names.map(function (n, i) {
        return '<div class="ocard"><span class="num">' + (i + 1) + '</span><span class="t">' + esc(n) + '</span></div>';
      }).join('') + '</div><div class="grid4 fl">' + cur.items.map(function (it) {
        return '<div class="ocard">' + flagImg(it.f, 'flag') + '</div>';
      }).join('') + '</div><div class="muted" style="font-size:1.4rem">Classez les drapeaux sur votre téléphone</div>';
    } else if (cur.g === 'ordre') {
      body = '<div class="grid4">' + cur.items.map(function (it) {
        return '<div class="ocard"><span class="t">' + esc(it.t) + '</span></div>';
      }).join('') + '</div><div class="muted" style="font-size:1.4rem">Classez les cartes sur votre téléphone</div>';
    }
    setView('tq|' + S.round, '<div class="tvw">' + tvBar(true) + '<h1 class="q">' + esc(cur.q) + '</h1>' + body + '<div class="foot" id="who"></div></div>');
    $('who').innerHTML = tvWho();
  }

  function tvPyr() {
    var S = C.S, cur = S.cur, gv = findP(cur.giver), pt = findP(cur.partner);
    var ann = cur.n ? 'En ' + cur.n + ' indice' + (cur.n > 1 ? 's' : '') + ' · ' + [0, 30, 20, 10][cur.n] + ' pts' : esc(gv ? gv.name : '') + ' choisit son annonce…';
    setView('tpyr|' + S.round + '|' + cur.step, '<div class="tvw">' + tvBar(true) +
      '<div class="pyrduo big">' + (gv ? avR(gv, 6) + '<span>' + esc(gv.name) + '</span>' : '') + '<span class="arrow">→</span>' + (pt ? avR(pt, 6) + '<span>' + esc(pt.name) + '</span>' : '') + '</div>' +
      '<div class="bigres">' + ann + '</div>' +
      '<div class="foot muted">Le mot est secret : tout le monde sauf ' + esc(pt ? pt.name : '') + ' le voit sur son téléphone</div></div>');
  }

  function tvCroquis() {
    var S = C.S, cur = S.cur, dr = findP(cur.drawer);
    resetDraw(rkey(S));
    var fresh = setView('tcq|' + S.round, '<div class="tvw"><div class="split"><div class="board tvboard"><canvas id="cv"></canvas></div>' +
      '<div class="side" id="cqside"></div></div></div>');
    var found = {};
    (cur.found || []).forEach(function (f) { found[f.pid] = true; });
    var feed = (S.feed || []).slice(-6).map(function (f) {
      var p = findP(f.pid);
      if (!p) return '';
      return '<div class="srow" style="font-size:1.2rem">' + avR(p, 2) + '<span class="n">' + (f.ok ? '<b style="color:var(--good-ink)">a trouvé !</b>' : esc(f.text) + (f.near ? ' <span class="muted">(presque)</span>' : '')) + '</span></div>';
    }).join('');
    $('cqside').innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between"><span class="chip accent">Croquis' + (S.mult > 1 ? ' ×2' : '') + '</span><div class="ring" data-ring style="width:4.6rem;height:4.6rem;font-size:1.8rem"><span data-sec></span></div></div>' +
      '<div style="font-size:1.4rem">' + (dr ? avR(dr, 2.4) + ' <b>' + esc(dr.name) + '</b> dessine' : '') + '</div>' +
      '<div class="muted" style="font-size:1.1rem">Tapez vos propositions sur votre téléphone</div>' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' + S.players.filter(function (p) { return p.pid !== cur.drawer; }).map(function (p) { return avR(p, 2.4, !found[p.pid]); }).join('') + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:.5rem;margin-top:auto">' + feed + '</div>';
    tickTimers();
    if (fresh) setupCanvas($('cv'));
  }

  // ================= NOUVEAUX JEUX (télé) =================
  function tvImp() {
    var S = C.S, cur = S.cur, ans = answeredSet();
    var order = (cur.talk || []).map(function (pid, i) {
      var p = findP(pid);
      return p ? '<div class="talk' + (ans[pid] ? ' ok' : '') + '"><span class="n1">' + (i + 1) + '</span>' + avR(p, 3) + '<span>' + esc(p.name) + '</span>' + (ans[pid] && cur.step === 'talk' ? '<span class="chip">prêt</span>' : '') + '</div>' : '';
    }).join('');
    setView('timp|' + S.round + '|' + cur.step, '<div class="tvw">' + tvBar(true) +
      (cur.step === 'talk' ?
        '<h1 class="q">Chacun dit un mot sur son mot secret, dans l\'ordre</h1><div class="talks" id="talks"></div>' +
        '<div class="foot muted">Un joueur a un mot différent… Quand tout le monde a parlé, appuyez sur « On passe au vote »</div>' :
        '<h1 class="q">Qui est l\'imposteur ?</h1><div class="muted" style="font-size:1.8rem">Votez sur votre téléphone</div><div class="foot" id="who"></div>') + '</div>');
    if ($('talks')) $('talks').innerHTML = order;
    if ($('who')) $('who').innerHTML = tvWho('Ont voté');
  }

  function tvRebus() {
    var S = C.S, cur = S.cur, found = {};
    (cur.found || []).forEach(function (f) { found[f.pid] = true; });
    setView('trb|' + S.round, '<div class="tvw">' + tvBar(true, cur.cat) + '<div class="rebus tv"><span class="emo">' + esc(cur.e || '') + '</span></div>' +
      '<div class="feed" id="feed"></div><div class="foot" id="who"></div></div>');
    $('feed').innerHTML = (S.feed || []).slice(-4).map(function (f) {
      var p = findP(f.pid);
      return p ? '<div class="srow">' + avR(p, 2.2) + '<span class="n">' + (f.ok ? '<b style="color:var(--good-ink)">a trouvé !</b>' : esc(f.text) + (f.near ? ' <span class="muted">(presque)</span>' : '')) + '</span></div>' : '';
    }).join('');
    $('who').innerHTML = '<span class="muted">Ont trouvé</span>' + S.players.map(function (p) {
      return '<span class="who-it' + (found[p.pid] ? '' : ' off') + '">' + avR(p, 2.8, !found[p.pid]) + esc(p.name) + '</span>';
    }).join('');
  }

  function bacTable(cur, opts) {
    var S = C.S, sheet = cur.sheet || {}, rej = S.bacRej || {}, res = opts.res;
    var ps = S.players.filter(function (p) { return sheet[p.pid] || (res && res[p.pid] && res[p.pid].marks); });
    var head = '<tr><th></th>' + ps.map(function (p) { return '<th>' + avR(p, 2) + ' ' + esc(p.name) + '</th>'; }).join('') + '</tr>';
    var rows = cur.cats.map(function (c, i) {
      return '<tr><td class="cat">' + esc(c) + '</td>' + ps.map(function (p) {
        if (res) {
          var m = ((res[p.pid] || {}).marks || [])[i] || { st: 'empty' };
          return '<td class="bac-' + m.st + '">' + esc(m.w || '—') + (m.pts ? ' <b>+' + m.pts + '</b>' : '') + '</td>';
        }
        var x = (sheet[p.pid] || [])[i] || {}, n = rej[p.pid + ':' + i] ? Object.keys(rej[p.pid + ':' + i]).length : 0;
        return '<td class="' + (!x.w ? 'bac-empty' : !x.ok ? 'bac-bad' : n ? 'bac-rej' : '') + '">' + esc(x.w || '—') + (n ? ' <small>✗' + n + '</small>' : '') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var tot = res ? '<tr><td class="cat">Total</td>' + ps.map(function (p) { return '<td><b>+' + ((res[p.pid] || {}).pts || 0) + '</b></td>'; }).join('') + '</tr>' : '';
    return '<table class="bactab">' + head + rows + tot + '</table>';
  }

  function tvBac() {
    var S = C.S, cur = S.cur;
    if (cur.step === 'write') {
      setView('tpb|' + S.round + '|w', '<div class="tvw">' + tvBar(true) +
        '<div class="bacwrap"><div class="bacbig"><span>Lettre</span><b>' + esc(cur.l) + '</b></div><div class="baccats">' +
        cur.cats.map(function (c) { return '<div>' + esc(c) + '</div>'; }).join('') + '</div></div>' +
        '<div class="foot" id="who"></div></div>');
      $('who').innerHTML = tvWho('Ont fini');
      return;
    }
    setView('tpb|' + S.round + '|c|' + JSON.stringify(S.bacRej || {}) + '|' + (S.answered || []).length, '<div class="tvw">' + tvBar(true, 'Vérification · lettre ' + cur.l) +
      bacTable(cur, {}) + '<div class="foot muted">Barrez sur votre téléphone les mots qui ne comptent pas</div></div>');
  }

  function tvReflexe() {
    var S = C.S, cur = S.cur;
    var fresh = setView('trx|' + S.round, '<div class="tvw">' + tvBar(false) + '<div class="rxtv" id="rxtv"><b>Attendez le rouge…</b><span>puis tapez sur votre téléphone</span></div><div class="foot" id="who"></div></div>');
    $('who').innerHTML = tvWho('Ont tapé');
    if (fresh) {
      clearTimeout(C.rxTv);
      C.rxTv = setTimeout(function () { var el = $('rxtv'); if (el) { el.className = 'rxtv go'; el.innerHTML = '<b>TAPEZ !</b>'; sfx('go'); } }, cur.wait);
    }
  }

  function memoGrid(cells, cls) { return '<div class="memo ' + (cls || '') + '">' + cells.join('') + '</div>'; }

  function tvMemo() {
    var S = C.S, cur = S.cur;
    if (cur.step === 'show') {
      setView('tme|' + S.round + '|s', '<div class="tvw">' + tvBar(true) + '<h1 class="q" style="font-size:2.3rem">Mémorisez la grille !</h1>' +
        memoGrid((cur.grid || []).map(function (e) { return '<span>' + e + '</span>'; }), 'tv') + '</div>');
      return;
    }
    setView('tme|' + S.round + '|a', '<div class="tvw">' + tvBar(true) + '<h1 class="q" style="font-size:2.3rem">Où était <span class="emo">' + esc(cur.target || '') + '</span> ?</h1>' +
      memoGrid([0, 1, 2, 3, 4, 5, 6, 7, 8].map(function () { return '<span class="q">?</span>'; }), 'tv') + '<div class="foot" id="who"></div></div>');
    $('who').innerHTML = tvWho();
  }

  function tvGeo() {
    var S = C.S, cur = S.cur;
    setView('tgeo|' + S.round, '<div class="tvw">' + tvBar(true) + '<div class="geoq tv"><span>Où se trouve</span><b>' + esc(cur.q) + '</b></div>' +
      '<div class="mapbox tv">' + mapSvg('tmap') + '</div><div class="foot" id="who"></div></div>');
    $('who').innerHTML = tvWho();
  }

  function tvChrono() {
    var S = C.S, cur = S.cur;
    setView('tch|' + S.round, '<div class="tvw">' + tvBar(false) + '<div class="chronotv"><span>Comptez dans votre tête</span><b>' + cur.n + ' secondes</b>' +
      '<span>et appuyez sur STOP au bon moment</span></div><div class="foot" id="who"></div></div>');
    $('who').innerHTML = tvWho('Ont appuyé');
  }

  // Résultats des nouveaux jeux sur la télé (corps de l'écran)
  // Record absolu de Réflexe : coupe + nom + temps au milieu de la zone libre ; paillettes s'il est battu
  var CUP = '<svg class="cup" viewBox="0 0 64 64" width="64" height="64"><path d="M18 8h28v14c0 10-6 17-14 17S18 32 18 22z" fill="#F5C518" stroke="#14121F" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M18 12H8c0 10 4 15 12 16M46 12h10c0 10-4 15-12 16" fill="none" stroke="#14121F" stroke-width="3" stroke-linecap="round"/>' +
    '<rect x="28" y="39" width="8" height="9" fill="#F5C518" stroke="#14121F" stroke-width="3"/><rect x="19" y="48" width="26" height="9" rx="2" fill="#F5C518" stroke="#14121F" stroke-width="3"/></svg>';
  function rxRecord(cur) {
    if (!cur.record) return '';
    var b = cur.broke, conf = '';
    if (b) {
      for (var k = 0; k < 70; k++) {
        conf += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + COLORS[k % COLORS.length] + ';animation-delay:' + (Math.random() * 2).toFixed(2) + 's"></i>';
      }
    }
    return '<div class="rxfree"><div class="rxrec' + (b ? ' broke' : '') + '">' + CUP + '<div class="t"><span>' + (b ? 'Nouveau record absolu !' : 'Record absolu de vitesse') + '</span>' +
      '<div class="hold"><b>' + esc(cur.record.name) + '</b><em>' + cur.record.ms + ' ms</em></div>' +
      (b ? '<small>bat le record de ' + esc(b.prev.name) + ' (' + b.prev.ms + ' ms)</small>' : '') + '</div></div></div>' +
      (b ? '<div class="confetti once">' + conf + '</div>' : '');
  }

  function tvNewReveal(cur, res) {
    var S = C.S;
    function rows(list, cells, two) {
      return '<div class="erows' + (two || list.length > 4 ? ' two' : '') + '">' + list.map(function (p) {
        var r = res[p.pid] || {};
        return '<div class="erow">' + avR(p, 2.6) + '<span class="n">' + esc(p.name) + '</span>' + cells(r, p) + '<span class="g">' + (r.pts ? '+' + r.pts : '') + '</span></div>';
      }).join('') + '</div>';
    }
    if (cur.g === 'imposteur') {
      var imp = findP(cur.imp), pair = qOf(cur).a || ['?', '?'];
      return '<div class="imprev"><div class="impw"><span>Le mot des autres</span><b>' + esc(pair[cur.ci]) + '</b></div><div class="impw imp"><span>Le mot de l\'imposteur</span><b>' + esc(pair[1 - cur.ci]) + '</b></div></div>' +
        '<div class="bigres ' + (cur.caught ? 'good' : '') + '">' + (imp ? avR(imp, 3) + ' ' : '') + esc(imp ? imp.name : cur.gone ? 'L\'imposteur' : '?') + (cur.gone ? ' a quitté la partie : épreuve annulée' : cur.caught ? ' est démasqué !' : ' s\'en sort !') + '</div>' +
        rows(S.players, function (r) { var v = r.vote ? findP(r.vote) : null; return '<span class="d">' + (v ? 'vote ' + esc(v.name) : 'pas de vote') + '</span>'; });
    }
    if (cur.g === 'rebus') {
      var finders = (cur.found || []).map(function (f) { var p = findP(f.pid); return p ? '<div class="srow">' + avR(p, 2.4) + '<span class="n">' + esc(p.name) + '</span><span class="g">+' + ((res[f.pid] || {}).pts || 0) + '</span></div>' : ''; }).join('');
      return '<div class="rebus tv sm"><span class="emo">' + esc(cur.e || '') + '</span></div><div class="truth">' + esc(cur.a) + '</div>' +
        (finders || '<div class="muted" style="font-size:1.4rem">Personne n\'a trouvé</div>');
    }
    if (cur.g === 'bombe') {
      var bq = findP(cur.boom);
      return '<div class="bigres">' + (bq ? avR(bq, 3) + ' ' : '') + 'BOOM ! ' + esc(bq ? bq.name : '?') + ' fait exploser la bombe' + '</div>' +
        rows(S.players, function (r) { var n = r.n || 0; return '<span class="v">' + (r.boom ? '0 pt (boum)' : n + ' mot' + (n > 1 ? 's' : '')) + '</span>'; });
    }
    if (cur.g === 'petitbac') return bacTable(cur, { res: res });
    if (cur.g === 'reflexe') {
      var listR = S.players.slice().sort(function (a, b) {
        var ra = res[a.pid] || {}, rb = res[b.pid] || {};
        var va = ra.v == null || ra.early ? 1e9 : ra.v, vb = rb.v == null || rb.early ? 1e9 : rb.v;
        return va - vb;
      });
      return rows(listR, function (r) { return '<span class="v">' + (r.v == null ? '—' : r.early ? 'faux départ' : r.v + ' ms') + '</span>'; }) + rxRecord(cur);
    }
    if (cur.g === 'memoire') {
      return '<div class="memorev">' + memoGrid((cur.grid || []).map(function (e, i) {
        var pk = S.players.filter(function (p) { return res[p.pid] && res[p.pid].v === i; });
        return '<span class="' + (i === cur.ans ? 'good' : '') + '">' + e + '<i>' + pk.map(function (p) { return avR(p, 1.6); }).join('') + '</i></span>';
      }), 'tv sm') + '</div>';
    }
    if (cur.g === 'geo') {
      var mk = S.players.filter(function (p) { return res[p.pid] && res[p.pid].v; }).map(function (p) { return { x: res[p.pid].v[0], y: res[p.pid].v[1], c: COLORS[p.color] }; });
      if (cur.c2) mk.push({ x: cur.c2[0], y: cur.c2[1], c: '#FFFFFF', r: 4 });
      var listG = S.players.slice().sort(function (a, b) { return ((res[a.pid] || {}).km == null ? 1e9 : res[a.pid].km) - ((res[b.pid] || {}).km == null ? 1e9 : res[b.pid].km); });
      return '<div class="georev"><div class="mapbox tv">' + mapSvg('rmap', { hi: cur.k, marks: mk }) + '</div>' +
        rows(listG, function (r) { return '<span class="v">' + (r.v == null ? '—' : r.inside ? 'dedans !' : fmt(r.km) + ' km') + '</span>'; }, true) + '</div>';
    }
    if (cur.g === 'chrono') {
      var listC = S.players.slice().sort(function (a, b) { return ((res[a.pid] || {}).diff == null ? 1e9 : res[a.pid].diff) - ((res[b.pid] || {}).diff == null ? 1e9 : res[b.pid].diff); });
      return '<div class="truth">' + cur.n + ' s</div>' + rows(listC, function (r) { return '<span class="v">' + (r.v == null ? '—' : secs(r.v)) + '</span><span class="d">' + (r.v == null ? '' : r.diff < 50 ? 'pile-poil !' : 'écart ' + secs(r.diff)) + '</span>'; });
    }
    return null;
  }

  function tvVote() {
    var S = C.S, cur = S.cur;
    var opts = (S.options || []).map(function (o, i) {
      return '<div class="opt"><span class="letter">' + LETTERS2[i] + '</span><span class="t">' + esc(o.text) + '</span></div>';
    }).join('');
    setView('tv|' + S.round, '<div class="tvw">' + tvBar(true, 'Votez !') + '<h1 class="q" style="font-size:2.6rem">' + esc(cur.q) + '</h1>' +
      '<div class="grid2 small">' + opts + '</div><div class="foot" id="who"></div></div>');
    $('who').innerHTML = tvWho('Ont voté');
  }

  function tvSide(extra) {
    var res = C.S.result || {}, t = teamTotals();
    var teams = t ? '<div style="display:flex;gap:.6rem;margin-bottom:.4rem">' + t.map(function (x, i) {
      return '<div class="tteam t' + i + '"><span>Équipe ' + 'AB'.charAt(i) + '</span><b>' + x.pts + '</b></div>';
    }).join('') + '</div>' : '';
    var many = C.S.players.length > 5;
    return '<div class="side' + (many ? ' many' : '') + '"><h3>Classement</h3>' + teams + ranked().map(function (p, i) {
      var g = res[p.pid] && res[p.pid].pts ? '+' + res[p.pid].pts : '';
      return '<div class="srow"><span class="muted" style="width:1.6rem">' + (i + 1) + '</span>' + avR(p, many ? 1.9 : 2.6) + '<span class="n">' + esc(p.name) + '</span><span class="g">' + g + '</span><span class="p">' + p.score + '</span></div>';
    }).join('') + (extra || '') + '</div>';
  }

  function tvReveal() {
    var S = C.S, cur = S.cur, res = S.result || {}, body = '';
    if (cur.g === 'culture') {
      body = '<div class="grid2">' + cur.c.map(function (t, i) {
        var pickers = S.players.filter(function (p) { return res[p.pid] && res[p.pid].v === i; });
        return '<div class="opt ' + (i === cur.a ? 'good' : 'bad') + '"><span class="letter">' + LETTERS[i] + '</span><span class="t">' + esc(t) + '</span>' +
          '<span class="who">' + pickers.map(function (p) { return avR(p, 2.4); }).join('') + '</span></div>';
      }).join('') + '</div>';
    } else if (cur.g === 'estimation') {
      var unit = cur.u ? ' <span style="font-size:2rem">' + esc(cur.u) + '</span>' : '';
      var rows = S.players.slice().sort(function (a, b) {
        var ra = res[a.pid], rb = res[b.pid];
        var da = ra && ra.v != null ? ra.diff : Infinity, db = rb && rb.v != null ? rb.diff : Infinity;
        return da - db;
      }).map(function (p) {
        var r = res[p.pid] || {};
        return '<div class="erow">' + avR(p, 2.6) + '<span class="n">' + esc(p.name) + '</span><span class="v">' + (r.v == null ? '—' : esc(fmt(r.v))) + '</span>' +
          '<span class="d">' + (r.v == null ? 'pas de réponse' : (r.exact ? 'pile !' : 'écart ' + esc(fmt(r.diff)))) + '</span><span class="g">' + (r.pts ? '+' + r.pts : '') + '</span></div>';
      }).join('');
      body = '<div><div class="muted" style="font-size:1.4rem;margin-bottom:.6rem">Bonne réponse</div><div class="truth">' + esc(fmt(cur.a)) + unit + '</div></div>' +
        '<div style="display:flex;flex-direction:column;gap:.7rem">' + rows + '</div>';
    }
    else if (cur.g === 'bluff') {
      body = '<div class="grid2 small">' + (S.options || []).map(function (o, i) {
        var voters = S.players.filter(function (p) { return res[p.pid] && res[p.pid].voted === o.id; });
        var liar = o.by ? findP(o.by) : null;
        var tag = o.by === null ? '<span class="truthtag">La vérité</span>' :
          '<span class="liartag">' + (liar ? avR(liar, 1.8) + 'mensonge de ' + esc(liar.name) : 'mensonge') + '</span>';
        return '<div class="opt col ' + (o.by === null ? 'good' : '') + '"><div style="display:flex;align-items:center;gap:1rem"><span class="letter">' + LETTERS2[i] + '</span><span class="t">' + esc(o.text) + '</span></div>' +
          '<div class="meta">' + tag + '<span class="who">' + voters.map(function (p) { return avR(p, 2); }).join('') + '</span></div></div>';
      }).join('') + '</div>';
    } else if (cur.g === 'drapeaux') {
      var frows = S.players.map(function (p) {
        var r = res[p.pid] || {};
        var marks = cur.order.map(function (k, pos) { return '<i class="' + (r.v && r.v[pos] === k ? 'on' : '') + '"></i>'; }).join('');
        return '<div class="erow">' + avR(p, 2.6) + '<span class="n">' + esc(p.name) + '</span><span class="marks">' + marks + '</span>' +
          '<span class="d">' + (r.v ? r.good + ' / ' + cur.order.length : 'pas de réponse') + '</span><span class="g">' + (r.pts ? '+' + r.pts : '') + '</span></div>';
      }).join('');
      body = '<div class="grid4 fl">' + cur.order.map(function (k, pos) {
        return '<div class="ocard good">' + flagImg(cur.items[k].f, 'flag') + '<span class="t">' + esc(cur.names[pos]) + '</span></div>';
      }).join('') + '</div><div class="erows' + (S.players.length > 3 ? ' two' : '') + '">' + frows + '</div>';
    } else if (cur.g === 'ordre') {
      var rows = S.players.map(function (p) {
        var r = res[p.pid] || {};
        var marks = cur.order.map(function (k, pos) { return '<i class="' + (r.v && r.v[pos] === k ? 'on' : '') + '"></i>'; }).join('');
        return '<div class="erow">' + avR(p, 2.6) + '<span class="n">' + esc(p.name) + '</span><span class="marks">' + marks + '</span>' +
          '<span class="d">' + (r.v ? r.good + ' / ' + cur.order.length : 'pas de réponse') + '</span><span class="g">' + (r.pts ? '+' + r.pts : '') + '</span></div>';
      }).join('');
      body = '<div class="grid4">' + cur.order.map(function (k, pos) {
        return '<div class="ocard good"><span class="num">' + (pos + 1) + '</span><span class="t">' + esc(cur.items[k].t) + '</span>' + (cur.vals[k] ? '<span class="v">' + esc(cur.vals[k]) + '</span>' : '') + '</div>';
      }).join('') + '</div><div class="erows' + (S.players.length > 3 ? ' two' : '') + '">' + rows + '</div>';
    }
    else if (cur.g === 'pyramide') {
      var gv = findP(cur.giver), pt = findP(cur.partner);
      body = '<div class="pyrduo">' + (gv ? avR(gv, 4) + '<span>' + esc(gv.name) + '</span>' : '') + '<span class="arrow">→</span>' + (pt ? avR(pt, 4) + '<span>' + esc(pt.name) + '</span>' : '') + '</div>' +
        '<div><div class="muted" style="font-size:1.4rem;margin-bottom:.6rem">Le mot</div><div class="truth">' + esc(wordOf(cur)) + '</div></div>' +
        '<div class="bigres ' + (cur.ok ? 'good' : '') + '">' + (cur.ok ? 'Trouvé ! +' + ((res[cur.giver] || {}).pts || 0) + ' chacun' : 'Raté') +
        (cur.n ? ' <span class="muted">· annonce : ' + cur.n + ' indice' + (cur.n > 1 ? 's' : '') + '</span>' : '') + '</div>';
    } else if (cur.g === 'croquis') {
      var dr = findP(cur.drawer);
      var finders = (cur.found || []).map(function (f, i) {
        var p = findP(f.pid);
        return p ? '<div class="srow">' + avR(p, 2.4) + '<span class="n">' + esc(p.name) + '</span><span class="g">+' + ((res[f.pid] || {}).pts || 0) + '</span></div>' : '';
      }).join('');
      body = '<div class="cqrev"><div class="board"><canvas id="cv"></canvas></div><div style="flex:1;display:flex;flex-direction:column;gap:1rem">' +
        '<div class="muted" style="font-size:1.3rem">Le dessin de ' + esc(dr ? dr.name : '?') + '</div><div class="truth" style="font-size:3.4rem">' + esc(wordOf(cur)) + '</div>' +
        (finders || '<div class="muted" style="font-size:1.4rem">Personne n\'a trouvé</div>') +
        (dr && (res[cur.drawer] || {}).pts ? '<div class="srow">' + avR(dr, 2.4) + '<span class="n">' + esc(dr.name) + ' (dessin)</span><span class="g">+' + res[cur.drawer].pts + '</span></div>' : '') + '</div></div>';
    }
    var next = S.round >= S.deck.length ? 'le classement final' : 'l\'épreuve suivante';
    var nb = tvNewReveal(cur, res);
    if (nb != null) {
      body = nb;
      var head = cur.g === 'geo' ? '<div class="geoq tv"><b style="font-size:2.6rem">' + esc(cur.q) + '</b></div>' : '';
      setView('trev|' + S.round + '|' + S.captain, '<div class="tvw"><div class="split"><div style="flex:1;display:flex;flex-direction:column;gap:1.6rem;min-width:0">' + tvBar(false) + head + body +
        '<div class="foot muted">' + esc(capName()) + ' lance ' + next + ' depuis son téléphone</div></div>' + tvSide() + '</div></div>');
      return;
    }
    if (cur.g === 'pyramide' || cur.g === 'croquis') {
      setView('trev|' + S.round + '|' + S.captain, '<div class="tvw"><div class="split"><div style="flex:1;display:flex;flex-direction:column;gap:1.6rem;min-width:0">' + tvBar(false) + body +
        '<div class="foot muted">' + esc(capName()) + ' lance ' + next + ' depuis son téléphone</div></div>' + tvSide() + '</div></div>');
      if (cur.g === 'croquis') setupCanvas($('cv'));
      return;
    }
    setView('trev|' + S.round + '|' + S.captain, '<div class="tvw"><div class="split"><div style="flex:1;display:flex;flex-direction:column;gap:1.6rem;min-width:0">' + tvBar(false) +
      '<h1 class="q" style="font-size:2.4rem">' + esc(cur.q) + '</h1>' + body +
      '<div class="foot muted">' + esc(capName()) + ' lance ' + next + ' depuis son téléphone</div></div>' + tvSide(infoBlock(cur, true)) + '</div></div>');
  }

  function tvFinal() {
    var S = C.S, rk = ranked(), n = rk.length;
    var html = '';
    // révélation à l'envers : du dernier au premier
    for (var i = n - 1; i >= 0; i--) {
      var p = rk[i], delay = (n - 1 - i) * 1.6;
      var tt = ((S.titles || {})[p.pid] || []).map(function (t) { return t.name; }).join(' · ');
      html += '<div class="pod' + (i === 0 ? ' first' : '') + '" style="animation-delay:' + delay + 's"><span class="rk">' + (i + 1) + '</span>' + avR(p, n > 5 ? (i === 0 ? 3 : 2) : (i === 0 ? 4.4 : 3.2)) +
        '<span class="n">' + esc(p.name) + (tt ? '<span class="ttl">' + esc(tt) + '</span>' : '') + '</span><span class="s">' + p.score + ' pts</span></div>';
    }
    var conf = '', start = n * 1.6;
    for (var k = 0; k < 40; k++) {
      conf += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + COLORS[k % COLORS.length] + ';animation-delay:' + (start + Math.random() * 3).toFixed(2) + 's"></i>';
    }
    var t = teamTotals(), title = 'Classement final';
    if (t) title = t[0].pts === t[1].pts ? 'Égalité entre les équipes !' : 'Victoire de l\'équipe ' + (t[0].pts > t[1].pts ? 'A' : 'B') + ' !';
    var champ = DATA.season && DATA.season.rows.length ? DATA.season.label + ' · en tête : ' + DATA.season.rows[0].name + ' (' + DATA.season.rows[0].wins + ' victoire' + (DATA.season.rows[0].wins > 1 ? 's' : '') + ')' : '';
    setView('tfin|' + S.captain + JSON.stringify(S.players) + '|' + (DATA.season ? DATA.season.stamp : ''), '<div class="tvw">' + (theme === 'noel' ? '<div class="voeux tvv">' + voeu() + '</div>' : '') + '<h1 class="display" style="margin:0;font-size:' + (n > 5 ? '2.6rem' : '3.4rem') + ';text-align:center">' + esc(title) + '</h1>' +
      (t ? '<div style="display:flex;gap:1rem;justify-content:center">' + t.map(function (x, i) { return '<div class="tteam t' + i + '"><span>Équipe ' + 'AB'.charAt(i) + ' · ' + esc(x.names.join(', ')) + '</span><b>' + x.pts + '</b></div>'; }).join('') + '</div>' : '') +
      '<div class="podium' + (n > 5 ? ' many' : '') + '">' + html + '</div><div class="muted" style="text-align:center;font-size:1.3rem">' + (champ ? esc(champ) + ' — ' : '') + esc(capName()) + ' choisit : revanche ou retour au salon</div></div>' +
      '<div class="confetti">' + conf + '</div>');
  }

  // ================= MISE À JOUR FORCÉE =================
  // Appui sur le numéro de version (téléphone et télé) ; sur la télé, 3 appuis rapides sur OK de la télécommande.
  // Vide les caches, retire le service worker, puis recharge avec une adresse neuve (la partie en cours est conservée).
  var updating = false;
  function forceUpdate() {
    if (updating) return;
    updating = true;
    var els = document.querySelectorAll('.ver');
    for (var i = 0; i < els.length; i++) els[i].textContent = 'Mise à jour…';
    var jobs = [];
    try {
      if (window.caches && caches.keys) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }));
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
    } catch (e) {}
    var done = false;
    function reload() {
      if (done) return;
      done = true;
      var q = location.search.replace(/([?&])u=\d+&?/, '$1').replace(/[?&]$/, '');
      location.replace(location.pathname + (q ? q + '&' : '?') + 'u=' + Date.now());
    }
    try { Promise.all(jobs).then(reload, reload); } catch (e) { reload(); }
    setTimeout(reload, 2500);
  }
  document.addEventListener('click', function (e) {
    for (var t = e.target; t && t !== document; t = t.parentNode) {
      if (t.className && /(^|\s)ver(\s|$)/.test(String(t.className))) { forceUpdate(); return; }
    }
  });
  var okPresses = [];
  document.addEventListener('keydown', function (e) {
    if (!C.tv || (e.keyCode !== 13 && e.key !== 'Enter')) return;
    var now = Date.now();
    okPresses.push(now);
    while (okPresses.length && now - okPresses[0] > 1500) okPresses.shift();
    if (okPresses.length >= 3) { okPresses = []; forceUpdate(); }
  });

  // ================= ACCUEIL =================
  function showHome() {
    document.body.className = 'phone';
    C.view = 'home';
    app.innerHTML = '<div class="ph"><div style="margin-top:6vh"><h1 class="title logo" style="font-size:46px">Dé-lire</h1><div class="muted" style="margin-top:8px">Le jeu de soirée de la famille</div></div>' +
      '<div class="grow homedie"></div>' +
      '<div class="stack"><label class="label" for="code">Rejoindre une partie</label><input id="code" class="input code" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters">' +
      '<button class="btn" id="join">Rejoindre</button></div>' +
      '<div class="stack" style="margin-top:14px"><button class="btn ghost col" id="mk"><span>Créer une partie ici</span><span class="sub">Sans télé : ce téléphone sert de plateau</span></button>' +
      '<button class="linkbtn" id="hseason">🏆 Classement de la saison</button></div><div class="ver home">' + APP_VERSION + '</div></div>';
    fit();
    function go() {
      var c = $('code').value.toUpperCase().replace(/[^A-Z]/g, '');
      if (c.length !== 4) { $('code').focus(); return; }
      openJoin(c);
    }
    on('join', 'click', go);
    on('code', 'keydown', function (e) { if (e.key === 'Enter') go(); });
    on('mk', 'click', function () { createRoom(false); });
    on('hseason', 'click', showSeasonHome);
    fit();
  }

  // Classement de la saison, consultable sans partie en cours
  function showSeasonHome() {
    document.body.className = 'phone';
    C.view = 'hseason';
    var draw = function () {
      if (C.view !== 'hseason') return;
      var se = DATA.season;
      app.innerHTML = '<div class="ph">' + screenHead(se ? se.label : 'Saison') + '<div class="plist">' + seasonList(se) + '</div>' +
        '<div class="grow"></div><button class="btn" id="done">Retour à l\'accueil</button></div>';
      on('done', 'click', showHome);
      on('back', 'click', showHome);
      fit();
    };
    draw();
    loadSeason(draw);
  }

  function showClosed(by) {
    lsDel('sc_sess');
    var ch = C.ch;
    C.ch = null;
    if (ch) { try { sb.removeChannel(ch); } catch (e) {} }
    clearInterval(C.helloTimer);
    document.body.className = 'phone';
    C.view = 'closed';
    app.innerHTML = '<div class="ph"><h1 class="title">Partie terminée</h1><div class="note">' +
      (by ? esc(by) + ' a arrêté la partie.' : 'La partie a été arrêtée.') + '</div><div class="grow"></div>' +
      '<button class="btn" id="home">Retour à l\'accueil</button></div>';
    on('home', 'click', function () { location.href = location.pathname; });
  }

  function showError(msg) {
    document.body.className = 'phone';
    C.view = 'err';
    app.innerHTML = '<div class="ph"><h1 class="title">Oups</h1><div class="note">' + esc(msg) + '</div><div class="grow"></div><button class="btn" id="home">Retour à l\'accueil</button></div>';
    on('home', 'click', function () { location.href = location.pathname; });
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  init();
})();
