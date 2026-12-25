/* Décor de Noël : scènes dessinées en SVG (montagne, cerfs, lutins, nains, village, traîneau).
   Chaque personnage est dessiné les pieds en (0,0), vers le haut. ES5 : lu aussi par la vieille télé. */
var NOEL = (function () {
  var SNOW = '#F4FAFC', SHADE = '#C9DFE8', DARK = '#0A2620';
  function g(x, y, s, inner, flip) {
    return '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + (flip ? -s : s).toFixed(3) + ' ' + s.toFixed(3) + ')">' + inner + '</g>';
  }
  function p(d, f, extra) { return '<path d="' + d + '" fill="' + f + '"' + (extra ? ' ' + extra : '') + '/>'; }
  function l(d, c, w) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function c(x, y, r, f) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>'; }
  function e(x, y, a, b, f, rot) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="' + f + '"' + (rot ? ' transform="rotate(' + rot + ' ' + x + ' ' + y + ')"' : '') + '/>'; }

  function shadow(w) { return e(0, 0, w, w * 0.13, 'rgba(60,110,130,.32)'); }

  // ---- arbres ----
  function fir(tone) {
    var a = tone || '#1F7A58', b = '#155A41';
    return shadow(30) + p('M-5 -14h10v14h-10z', '#6B4226') +
      p('M0 -72C10 -46 24 -28 38 -14C22 -8 -22 -8 -38 -14C-24 -28 -10 -46 0 -72Z', a) + p('M0 -72C10 -46 24 -28 38 -14C26 -10 12 -9 2 -9C12 -26 8 -50 0 -72Z', b) +
      p('M0 -72C8 -52 16 -38 26 -27C18 -25 15 -31 9 -27C4 -24 -1 -31 -6 -27C-12 -23 -17 -29 -26 -26C-15 -38 -8 -52 0 -72Z', SNOW) +
      p('M0 -102C9 -80 19 -66 31 -53C18 -47 -18 -47 -31 -53C-19 -66 -9 -80 0 -102Z', a) + p('M0 -102C9 -80 19 -66 31 -53C21 -49 10 -48 2 -48C10 -64 7 -84 0 -102Z', b) +
      p('M0 -102C7 -84 13 -73 21 -64C15 -61 12 -67 7 -63C2 -60 -3 -67 -8 -63C-13 -60 -16 -65 -21 -63C-13 -73 -7 -84 0 -102Z', SNOW) +
      p('M0 -128C7 -110 14 -99 23 -88C13 -83 -13 -83 -23 -88C-14 -99 -7 -110 0 -128Z', a) + p('M0 -128C7 -110 14 -99 23 -88C16 -85 8 -84 2 -84C8 -97 5 -114 0 -128Z', b) +
      p('M0 -128C6 -113 10 -105 16 -98C11 -95 8 -101 4 -97C0 -94 -4 -101 -8 -97C-11 -95 -13 -98 -16 -97C-10 -105 -6 -113 0 -128Z', SNOW);
  }
  function xmasTree() {
    var b = '', pts = [[-20, -20, '#E0303B'], [-4, -16, '#F6C64B'], [16, -20, '#58C7E8'], [-9, -36, '#F6C64B'], [10, -40, '#E0303B'], [-16, -56, '#58C7E8'], [4, -58, '#F6C64B'], [15, -57, '#E0303B'], [-6, -76, '#E0303B'], [8, -80, '#58C7E8'], [-8, -92, '#F6C64B'], [6, -98, '#E0303B']];
    pts.forEach(function (q) { b += c(q[0], q[1], 3.6, q[2]) + c(q[0] - 1.1, q[1] - 1.2, 1.1, 'rgba(255,255,255,.8)'); });
    return shadow(34) + p('M-6 -12h12v12h-12z', '#6B4226') +
      p('M0 -78C12 -50 26 -26 42 -12C24 -5 -24 -5 -42 -12C-26 -26 -12 -50 0 -78Z', '#1F8A60') + p('M0 -102C10 -80 20 -62 33 -48C18 -42 -18 -42 -33 -48C-20 -62 -10 -80 0 -102Z', '#25996C') + p('M0 -126C8 -108 14 -96 24 -84C13 -79 -13 -79 -24 -84C-14 -96 -8 -108 0 -126Z', '#2BA878') +
      l('M-30 -27C-12 -18 12 -22 27 -33M-22 -62C-8 -54 8 -57 20 -67M-13 -93C-4 -88 5 -90 11 -97', '#F9DF8E', 1.8) + b +
      p('M0 -143L4 -132L15.5 -131.500L6.5 -124.500L9.5 -113.500L0 -120L-9.5 -113.500L-6.5 -124.500L-15.5 -131.500L-4 -132Z', '#FFD75E', 'stroke="#D99A1C" stroke-width="1.4" stroke-linejoin="round"');
  }

  // ---- cerfs ----
  function deer(o) {
    o = o || {};
    var A = o.c || '#A9683C', B = '#8A5230', L = '#EBCBA4', H = '#6B4226';
    var ant = o.young ? '' : l('M31 -103C27 -115 17 -119 15 -134M28 -112C21 -113 14 -113 10 -120M22 -120C24 -125 24 -129 23 -134M39 -103C40 -116 49 -120 51 -134M41 -112C48 -113 53 -114 57 -121M46 -120C43 -125 43 -129 44 -134', H, 3.2);
    return shadow(36) +
      l('M-19 -36L-22 -19L-19 -2', B, 6) + l('M17 -36L15 -19L17 -2', B, 6) +
      p('M-34 -56C-42 -60 -44 -52 -40 -46C-36 -44 -32 -46 -31 -50Z', L) +
      p('M-35 -48C-37 -64 -20 -68 -4 -65C6 -63 12 -64 17 -70C22 -78 23 -88 28 -95L43 -87C41 -72 38 -56 30 -44C24 -34 10 -32 -4 -32C-20 -31 -33 -34 -35 -48Z', A) +
      p('M-22 -33C-8 -38 12 -38 26 -40C20 -33 8 -31 -4 -31C-12 -31 -18 -32 -22 -33Z', L) + p('M40 -84C40 -72 37 -60 31 -50C29 -60 32 -74 36 -84Z', L) +
      l('M-27 -38L-31 -20L-28 -2', A, 6.4) + l('M26 -40L27 -20L25 -2', A, 6.4) +
      l('M-28 -3v1M25 -3v1M-19 -3v1M17 -3v1', H, 7) +
      c(-14, -56, 2.2, L) + c(-5, -59, 2, L) + c(-21, -51, 1.8, L) + c(-8, -50, 1.8, L) +
      ant +
      p('M27 -99C19 -106 13 -105 11 -101C15 -95 22 -93 28 -94Z', A) + p('M25 -99C20 -103 16 -103 14 -101C17 -97 22 -96 26 -96Z', '#E9A98C') +
      p('M26 -97C29 -106 41 -107 47 -99C53 -95 60 -93 61 -88C61 -82 53 -80 45 -81C35 -80 25 -86 26 -97Z', A) + p('M50 -89C55 -91 60 -92 61 -88C61 -82 53 -80 46 -81C46 -85 48 -88 50 -89Z', L) +
      e(60, -90, 3.6, 3, o.red ? '#E0303B' : '#3A241B') + (o.red ? c(59, -91, 1, '#FFC9C4') : '') +
      e(41, -95, 2.3, 2.9, '#2A1912') + c(41.8, -96, 0.9, '#fff') +
      p('M21 -80C29 -76 37 -75 43 -78L42 -69C34 -66 25 -68 18 -72Z', '#D42F3C') + p('M24 -72L31 -70L29 -52L21 -54Z', '#B82431') + l('M22 -58L29 -56', '#F6C64B', 2.4);
  }

  // ---- nains à longue barbe ----
  function gnome(o) {
    o = o || {};
    var H = o.hat || '#D42F3C', Hd = o.hat2 || '#A81F2C', B = o.body || '#2B6B8F', M = o.mit || '#F6C64B';
    return shadow(27) + e(-10, -4, 11, 6, '#4A2E1F') + e(10, -4, 11, 6, '#4A2E1F') +
      p('M-25 -8C-28 -34 -18 -50 0 -50C18 -50 28 -34 25 -8C14 -3 -14 -3 -25 -8Z', B) + p('M-26 -12C-14 -6 14 -6 26 -12L25 -5C12 0 -12 0 -25 -5Z', SNOW) +
      l('M-20 -36C-28 -32 -30 -26 -28 -21', B, 9) + l(o.up ? 'M20 -36C29 -40 32 -48 32 -54' : 'M20 -36C28 -32 30 -26 28 -21', B, 9) + c(-28, -19, 5.4, M) + (o.up ? c(32, -57, 5.4, M) : c(28, -19, 5.4, M)) +
      p('M-19 -47C-22 -30 -13 -18 0 -9C13 -18 22 -30 19 -47C8 -53 -8 -53 -19 -47Z', '#F7F3EC') + l('M-9 -40C-11 -32 -7 -26 -3 -21M9 -40C11 -32 7 -26 3 -21M0 -38V-24', '#D8D2C6', 1.6) +
      p('M-26 -46C-20 -74 -10 -96 ' + (o.bend || 8) + ' -110C12 -96 20 -72 26 -46C12 -53 -12 -53 -26 -46Z', H) + p('M4 -106C10 -92 19 -70 25 -47C18 -50 12 -51 8 -51C14 -70 10 -92 4 -106Z', Hd) +
      p('M-28 -44C-14 -54 14 -54 28 -44C29 -50 27 -54 24 -56C10 -63 -10 -63 -24 -56C-27 -54 -29 -50 -28 -44Z', o.brim || SNOW) +
      (o.star ? c(-8, -72, 2.4, '#FFE9B0') + c(4, -82, 2, '#FFE9B0') + c(9, -68, 2.2, '#FFE9B0') : l('M-19 -66C-8 -71 8 -71 18 -66M-12 -82C-4 -86 6 -86 13 -82', 'rgba(255,255,255,.55)', 2.4)) +
      c(o.bend || 8, -111, 5.6, SNOW) + e(0, -46, 7.4, 6.4, '#F0AE8B') + e(-2, -48, 2.4, 1.7, '#FAD3BC');
  }

  // ---- lutins ----
  function elf(o) {
    o = o || {};
    var T = o.coat || '#2C9A66', D = o.coat2 || '#1D7049', S = o.skin || '#F6C9A6', R = o.hair || '#B5562B';
    var stripes = function (x) { return l('M' + x + ' -24V-6', '#F7F3EC', 8) + l('M' + (x - 3) + ' -20h6M' + (x - 3) + ' -13h6', '#D42F3C', 3); };
    return shadow(24) + stripes(-7) + stripes(7) +
      p('M-3 -7C-4 0 -8 1 -13 1C-20 1 -23 -4 -20 -8C-18 -5 -15 -6 -12 -8Z', '#B3202F') + p('M3 -7C4 0 8 1 13 1C20 1 23 -4 20 -8C18 -5 15 -6 12 -8Z', '#B3202F') + c(-20, -9, 2, '#F6C64B') + c(20, -9, 2, '#F6C64B') +
      (o.back || '') +
      l('M-13 -50C-22 -44 -24 -38 -23 -33', D, 7.5) + (o.up ? l('M13 -50C22 -54 26 -62 26 -70', D, 7.5) : l('M13 -50C22 -44 24 -38 23 -33', D, 7.5)) +
      p('M-13 -56C-15 -40 -18 -30 -21 -23L-14 -19L-8 -23L0 -18L8 -23L14 -19L21 -23C18 -30 15 -40 13 -56Z', T) + p('M4 -56C6 -42 8 -30 8 -23L14 -19L21 -23C18 -30 15 -40 13 -56Z', D) +
      p('M-17 -38L17 -38L18 -32L-18 -32Z', '#5A3420') + '<rect x="-4.5" y="-39.5" width="9" height="9" rx="1.5" fill="none" stroke="#F6C64B" stroke-width="2.4"/>' +
      c(-23, -31, 4.4, S) + (o.up ? c(26, -73, 4.4, S) : c(23, -31, 4.4, S)) +
      p('M-15 -57L-9 -48L-4 -56L0 -47L4 -56L9 -48L15 -57C8 -61 -8 -61 -15 -57Z', '#F6C64B') +
      p('M-16 -75C-26 -83 -33 -83 -34 -80C-32 -73 -24 -67 -16 -67Z', S) + p('M16 -75C26 -83 33 -83 34 -80C32 -73 24 -67 16 -67Z', S) +
      p('M-18 -82C-20 -64 -10 -56 0 -56C10 -56 20 -64 18 -82Z', S) +
      p('M-19 -80C-19 -72 -16 -70 -14 -78C-8 -74 6 -74 13 -79C15 -70 19 -72 19 -80C12 -90 -12 -90 -19 -80Z', R) +
      p('M-21 -80C-16 -98 -4 -108 ' + (o.left ? '-20 -118C-2 -116 14 -104' : '22 -116C10 -108 18 -96') + ' 21 -80C8 -87 -8 -87 -21 -80Z', T) +
      p('M-22 -77C-10 -87 10 -87 22 -77C24 -83 22 -86 19 -88C8 -94 -8 -94 -19 -88C-22 -86 -24 -83 -22 -77Z', '#D42F3C') + c(o.left ? -21 : 23, -118, 4.4, '#F6C64B') +
      e(-7, -70, 2.1, 2.9, '#33211A') + e(7, -70, 2.1, 2.9, '#33211A') + c(-6.3, -71, 0.8, '#fff') + c(7.7, -71, 0.8, '#fff') + e(-12, -65, 3, 2, 'rgba(230,90,80,.45)') + e(12, -65, 3, 2, 'rgba(230,90,80,.45)') +
      c(0, -66.5, 2, '#E9A584') + l('M-5 -62.500C-2 -59.5 2 -59.5 5 -62.5', '#8A3B2C', 1.7) + (o.front || '');
  }

  // ---- objets ----
  function gift(a, b, w, h) {
    return '<rect x="' + (-w / 2) + '" y="' + (-h) + '" width="' + w + '" height="' + h + '" rx="2.5" fill="' + a + '"/><rect x="' + (-w / 2 - 2) + '" y="' + (-h - 1) + '" width="' + (w + 4) + '" height="' + (h * 0.24) + '" rx="2" fill="' + a + '" stroke="rgba(0,0,0,.18)" stroke-width="1"/>' +
      '<rect x="-3" y="' + (-h - 1) + '" width="6" height="' + (h + 1) + '" fill="' + b + '"/>' + l('M0 ' + (-h - 1) + 'C-12 ' + (-h - 15) + ' -16 ' + (-h - 3) + ' 0 ' + (-h - 1) + 'C12 ' + (-h - 15) + ' 16 ' + (-h - 3) + ' 0 ' + (-h - 1), b, 3.2);
  }
  function cane() { return l('M0 0V-38C0 -52 18 -52 18 -39', '#F7F3EC', 7) + '<path d="M0 0V-38C0 -52 18 -52 18 -39" fill="none" stroke="#D42F3C" stroke-width="7" stroke-dasharray="5 6"/>'; }
  function lantern() { return c(0, -13, 20, 'rgba(255,214,110,.22)') + c(0, -13, 12, 'rgba(255,214,110,.3)') + l('M-5 -23C-5 -30 5 -30 5 -23', '#4A2E1F', 2) + '<rect x="-7" y="-23" width="14" height="20" rx="2" fill="#FFE08A" stroke="#4A2E1F" stroke-width="2.2"/>' + l('M-9 -2h18M-8 -24h16', '#4A2E1F', 3) + p('M0 -18C4 -13 3 -8 0 -7C-3 -8 -4 -13 0 -18Z', '#F08A24'); }
  function snowman() {
    return shadow(28) + c(0, -20, 23, SNOW) + p('M8 -41.500A23 23 0 0 1 4 2.600A26 26 0 0 0 8 -41.500Z', SHADE) + c(0, -52, 16.5, SNOW) + p('M7 -67A16.5 16.5 0 0 1 5 -36.300A19 19 0 0 0 7 -67Z', SHADE) +
      l('M-14 -50L-32 -62M-26 -58L-28 -67M14 -50L31 -58M26 -55.500L31 -65', '#6B4226', 3) + p('M-15 -42C-6 -36 6 -36 15 -42L14 -35C5 -30 -5 -30 -14 -35Z', '#2C9A66') + p('M5 -35L13 -36L15 -18L8 -17Z', '#1D7049') +
      c(-5.5, -56, 2, '#2A1912') + c(5.5, -56, 2, '#2A1912') + p('M0 -53L15 -49.500L0 -48.500Z', '#F08A24') + l('M-6 -45C-2 -42.5 2 -42.5 5 -44.5', '#2A1912', 1.7) + c(0, -26, 2, '#2A1912') + c(0, -17, 2, '#2A1912') +
      e(0, -66, 19, 4, '#33251F') + p('M-12 -67L-11 -88C-4 -91 4 -91 11 -88L12 -67Z', '#33251F') + p('M-12 -73C-4 -70 4 -70 12 -73V-67C4 -65 -4 -65 -12 -67Z', '#D42F3C');
  }
  function cabin() {
    var win = function (x, y) { return '<rect x="' + x + '" y="' + y + '" width="17" height="17" rx="2" fill="#FFD976" stroke="#4A2E1F" stroke-width="2.6"/>' + l('M' + (x + 8.5) + ' ' + y + 'v17M' + x + ' ' + (y + 8.5) + 'h17', '#4A2E1F', 1.8) + p('M' + (x - 3) + ' ' + (y + 19) + 'c5 -5 17 -5 23 0z', SNOW); };
    return e(0, 1, 66, 7, 'rgba(60,110,130,.3)') + '<rect x="24" y="-97" width="15" height="34" fill="#8C4A35"/>' + p('M21 -97C24 -104 39 -104 42 -97Z', SNOW) +
      '<rect x="-48" y="-50" width="96" height="50" fill="#9A5B34"/>' + l('M-48 -40H48M-48 -30H48M-48 -20H48M-48 -10H48', '#7C4526', 2) + p('M-48 -50L0 -92L48 -50Z', '#8A4F2C') +
      '<rect x="-10" y="-32" width="20" height="32" rx="2" fill="#B3202F" stroke="#4A2E1F" stroke-width="2.4"/>' + c(5, -15, 1.7, '#F6C64B') + '<circle cx="0" cy="-24" r="5" fill="none" stroke="#2C9A66" stroke-width="3"/>' + win(-39, -34) + win(22, -34) + c(0, -66, 7, '#FFD976') + '<circle cx="0" cy="-66" r="7" fill="none" stroke="#4A2E1F" stroke-width="2.4"/>' +
      p('M-62 -44C-58 -50 -8 -98 0 -99C8 -98 58 -50 62 -44C58 -38 53 -44 49 -42C45 -39 42 -47 37 -49C22 -60 8 -76 0 -80C-8 -76 -22 -60 -37 -49C-42 -47 -44 -38 -49 -41C-53 -45 -58 -38 -62 -44Z', SNOW) + p('M0 -99C8 -98 58 -50 62 -44C60 -41 57 -42 54 -43C40 -60 16 -84 0 -90Z', SHADE);
  }
  function smoke() { return '<g class="smoke">' + c(0, 0, 5, 'rgba(255,255,255,.35)') + c(6, -11, 7, 'rgba(255,255,255,.26)') + c(2, -25, 9, 'rgba(255,255,255,.17)') + '</g>'; }
  // attelage du père Noël, en ombre chinoise
  function sleigh() {
    var d = function (x, y) { return g(x, y, 0.4, l('M-24 -34L-38 -14M-16 -34L-24 -12M20 -38L38 -22M14 -36L30 -14', DARK, 6) + p('M-35 -48C-37 -64 -20 -68 -4 -65C6 -63 12 -64 17 -70C22 -78 23 -88 28 -95L43 -87C41 -72 38 -56 30 -44C20 -32 -33 -28 -35 -48Z', DARK) + p('M26 -97C29 -106 41 -107 47 -99C53 -95 60 -93 61 -88C61 -82 35 -78 26 -90Z', DARK) + l('M31 -103C27 -115 17 -119 15 -134M28 -112L12 -119M39 -103C40 -116 49 -120 51 -134M41 -112L56 -120', DARK, 4)); };
    return p('M-34 -8C-40 -22 -38 -28 -34 -30C-28 -22 -16 -20 -4 -20C2 -20 4 -28 10 -28C8 -16 4 -6 -4 -5H-28Z', DARK) + l('M-40 2C-20 4 0 4 8 2C16 0 16 -8 12 -9M-26 -5V2M-6 -5V2', DARK, 2.4) + p('M-34 -28C-36 -42 -22 -46 -18 -34C-16 -28 -20 -22 -26 -22Z', DARK) + c(-7, -31, 5, DARK) + p('M-14 -20C-16 -30 0 -32 2 -20Z', DARK) + p('M-12 -33C-10 -42 -4 -42 1 -34Z', DARK) + c(-14, -36, 2, DARK) + l('M4 -20C24 -26 40 -24 70 -30L116 -40', DARK, 1.3) + d(44, 4) + d(76, -3) + d(108, -11);
  }

  // ---- paysages ----
  function mountains(w, y, h, seed) {
    var a = w * (0.22 + 0.1 * (seed % 3)), b = w * (0.72 - 0.08 * (seed % 2));
    function peak(x, top, half, f, f2) {
      var t = y - top;
      return p('M' + (x - half) + ' ' + y + 'L' + x + ' ' + t + 'L' + (x + half) + ' ' + y + 'Z', f) + p('M' + x + ' ' + t + 'L' + (x + half) + ' ' + y + 'H' + (x + half * 0.15) + 'L' + (x - half * 0.06) + ' ' + (t + top * 0.55) + 'Z', f2) +
        p('M' + x + ' ' + t + 'L' + (x + half * 0.38) + ' ' + (t + top * 0.38) + 'L' + (x + half * 0.2) + ' ' + (t + top * 0.33) + 'L' + (x + half * 0.08) + ' ' + (t + top * 0.46) + 'L' + (x - half * 0.08) + ' ' + (t + top * 0.34) + 'L' + (x - half * 0.22) + ' ' + (t + top * 0.44) + 'L' + (x - half * 0.38) + ' ' + (t + top * 0.38) + 'Z', '#DCEBF0') +
        p('M' + x + ' ' + t + 'L' + (x + half * 0.38) + ' ' + (t + top * 0.38) + 'L' + (x + half * 0.2) + ' ' + (t + top * 0.33) + 'L' + (x + half * 0.08) + ' ' + (t + top * 0.46) + 'Z', '#B4CFD9');
    }
    return peak(w * 0.48, h * 0.62, w * 0.34, '#2C6470', '#245560') + peak(a, h * 0.86, w * 0.33, '#357683', '#2A606C') + peak(b, h, w * 0.38, '#357683', '#2A606C');
  }
  function moon(x, y, r) { return c(x, y, r * 1.7, 'rgba(255,240,190,.08)') + c(x, y, r * 1.3, 'rgba(255,240,190,.12)') + c(x, y, r, '#FFF0BE') + c(x - r * 0.3, y - r * 0.2, r * 0.16, '#F3DD9C') + c(x + r * 0.32, y + r * 0.28, r * 0.12, '#F3DD9C') + c(x + r * 0.1, y - r * 0.46, r * 0.09, '#F3DD9C'); }
  function starsky(w, h) { var s = ''; for (var i = 0; i < 16; i++) s += c((i * 83 + 17) % w, (i * 47 + 9) % Math.max(20, h), i % 3 ? 1.1 : 1.8, i % 2 ? '#FFF6D8' : '#CFE9EE'); return s; }
  function ground(w, y, H, id) {
    return p('M0 ' + (y - 20) + 'C' + w * 0.2 + ' ' + (y - 38) + ' ' + w * 0.42 + ' ' + (y - 12) + ' ' + w * 0.62 + ' ' + (y - 24) + 'S' + w * 0.9 + ' ' + (y - 34) + ' ' + w + ' ' + (y - 20) + 'V' + (y + 20) + 'H0Z', '#A9CBD6') +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4FAFC"/><stop offset="1" stop-color="#C4DDE6"/></linearGradient></defs>' +
      p('M0 ' + (y - 6) + 'C' + w * 0.18 + ' ' + (y - 16) + ' ' + w * 0.36 + ' ' + (y - 2) + ' ' + w * 0.55 + ' ' + (y - 9) + 'S' + w * 0.86 + ' ' + (y - 14) + ' ' + w + ' ' + (y - 5) + 'V' + H + 'H0Z', 'url(#' + id + ')');
  }

  var N = 6, uid = 0;
  function chars(i, w, h, m, y, k) {
    var s = '';
    if (i === 0) s += g(m - 128 * k, y, k * 0.98, fir()) + g(m + 138 * k, y + 1, k * 0.82, fir()) + g(m - 32 * k, y, k * 1.02, deer({ red: true })) + g(m + 66 * k, y + 2, k * 0.66, deer({ young: true, c: '#BC7A48' }), true);
    if (i === 1) s += g(m - 142 * k, y - 1, k * 0.86, fir()) + g(m - 74 * k, y + 1, k, gnome({ body: '#2C7A5A', bend: -6 })) + g(m, y + 2, k * 1.12, gnome({ hat: '#2C9A66', hat2: '#1D7049', body: '#A8232F', star: true, up: true })) + g(m + 37 * k, y - 62 * k, k * 0.9, g(0, 30, 1, lantern())) + g(m + 78 * k, y + 1, k * 0.92, gnome({ hat: '#8D2B6B', hat2: '#6D1E52', body: '#C98A2B', mit: '#2C9A66', bend: 14 })) + g(m + 134 * k, y + 2, k, gift('#D42F3C', '#F6C64B', 30, 26));
    if (i === 2) s += g(m, y, k * 1.14, xmasTree()) + g(m - 82 * k, y + 1, k * 0.96, elf({ up: true, front: g(26, -74, 0.7, c(0, -5, 6, '#E0303B') + l('M0 -11V-14', '#F6C64B', 2)) })) + g(m + 84 * k, y + 1, k * 0.96, elf({ coat: '#D42F3C', coat2: '#A81F2C', hair: '#3B2418', skin: '#C98B62', left: true, front: g(0, -27, 0.86, gift('#2E7FB0', '#F7F3EC', 34, 26)) })) + g(m - 36 * k, y + 5, k * 0.8, gift('#2C9A66', '#F6C64B', 28, 22)) + g(m + 34 * k, y + 5, k * 0.8, gift('#F6C64B', '#D42F3C', 24, 28)) + g(m - 140 * k, y - 1, k * 0.72, fir());
    if (i === 3) s += g(m - 60 * k, y, k * 1.1, cabin()) + g(m - 25 * k, y - 118 * k, k, smoke()) + g(m + 54 * k, y + 2, k * 0.94, snowman()) + g(m + 116 * k, y + 1, k * 0.86, gnome({ bend: -4 })) + g(m - 150 * k, y, k * 0.8, fir());
    if (i === 4) s += g(w * 0.68 - 46 * k, Math.max(60, h * 0.3) + 14, k * 1.05, sleigh()) + g(m - 104 * k, y, k * 0.74, cabin()) + g(m - 80 * k, y - 80 * k, k * 0.7, smoke()) + g(m + 4 * k, y - 1, k * 0.6, cabin()) + g(m + 72 * k, y + 1, k * 0.86, elf({ up: true, hair: '#E0A93E' })) + g(m + 128 * k, y, k * 0.78, fir()) + g(m - 40 * k, y + 1, k * 0.52, fir());
    if (i === 5) s += g(m - 134 * k, y, k * 0.9, fir()) + g(m - 60 * k, y + 1, k * 0.95, deer()) + g(m + 34 * k, y + 2, k * 0.94, elf({ coat: '#D42F3C', coat2: '#A81F2C', hair: '#5A3420', front: g(-26, -4, 0.92, cane()) })) + g(m + 92 * k, y + 2, k * 0.9, gnome({ hat: '#2E7FB0', hat2: '#22618A', body: '#A8232F', star: true })) + g(m + 146 * k, y, k * 0.72, fir());
    return s;
  }
  // i : numéro de la scène ; w, h : taille en pixels de l'espace libre ; under : hauteur de sol à dessiner sous cet espace
  function scene(i, w, h, under) {
    i = ((i % N) + N) % N;
    var H = h + (under || 0), y = h - 8, k = Math.max(0.5, Math.min(1.35, h / 210, w / 330)), m = w / 2, tall = h > 190, s = '';
    if (tall) s += starsky(w, h * 0.5);
    if (i === 4) s += moon(w * 0.68, Math.max(56, h * 0.3), Math.min(46, h * 0.19)); else if (tall) s += moon(i % 2 ? w * 0.18 : w * 0.82, Math.max(40, h * 0.2), 22);
    s += mountains(w, y - 12, Math.min(h * 0.62, 190), i);
    s += g(w * 0.03, y - 14, k * 0.62, fir('#2A7F68')) + g(w * 0.15, y - 20, k * 0.5, fir('#2A7F68')) + g(w * 0.97, y - 16, k * 0.66, fir('#2A7F68')) + g(w * 0.86, y - 20, k * 0.48, fir('#2A7F68'));
    s += ground(w, y, H, 'ng' + (++uid));
    s += chars(i, w, h, m, y, k);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + H + '" viewBox="0 0 ' + w + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }
  // bandeau de bas d'écran pour la télé : trois groupes de personnages devant les montagnes
  function wide(w, h) {
    var y = h - h * 0.09, k = h / 190, s = '', i;
    s += mountains(w * 0.5, y, h * 0.8, 1) + '<g transform="translate(' + w * 0.48 + ' 0)">' + mountains(w * 0.52, y, h * 0.86, 0) + '</g>';
    for (i = 0; i < 14; i++) s += g(w * (0.02 + i * 0.075), y - h * 0.05, k * (0.45 + 0.12 * (i % 3)), fir('#2A7F68'));
    s += ground(w, y, h, 'ng' + (++uid)) + chars(0, w, h, w * 0.17, y, k) + chars(1, w, h, w * 0.5, y, k) + chars(2, w, h, w * 0.83, y, k);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + s + '</svg>';
  }
  // forêt en ombres douces, derrière les questions de la télé : du décor sans gêner la lecture
  function foret(w, h) {
    var s = '', i, x, t = 'M0 -128L23 -88H12L31 -53H16L38 -14H6V0H-6V-14H-38L-16 -53H-31L-12 -88H-23Z';
    s += p('M0 ' + h * 0.62 + 'L' + w * 0.14 + ' ' + h * 0.16 + 'L' + w * 0.27 + ' ' + h * 0.56 + 'L' + w * 0.42 + ' ' + h * 0.05 + 'L' + w * 0.6 + ' ' + h * 0.6 + 'L' + w * 0.76 + ' ' + h * 0.14 + 'L' + w * 0.9 + ' ' + h * 0.52 + 'L' + w + ' ' + h * 0.3 + 'V' + h + 'H0Z', 'rgba(70,150,135,.16)');
    for (i = 0; i < 17; i++) { x = w * (0.01 + i * 0.062); s += g(x, h * (0.9 + 0.04 * (i % 2)), h / 128 * (0.42 + 0.17 * (i * 7 % 4)), p(t, i % 2 ? 'rgba(9,46,38,.62)' : 'rgba(12,58,47,.7)')); }
    s += p('M0 ' + h * 0.9 + 'C' + w * 0.25 + ' ' + h * 0.8 + ' ' + w * 0.45 + ' ' + h * 0.95 + ' ' + w * 0.65 + ' ' + h * 0.87 + 'S' + w * 0.9 + ' ' + h * 0.84 + ' ' + w + ' ' + h * 0.9 + 'V' + h + 'H0Z', '#0B3A30');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + s + '</svg>';
  }
  return { foret: foret, scene: scene, wide: wide, count: N };
})();
if (typeof module !== 'undefined') module.exports = NOEL;
