import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq, rad, N, rect } from './art-kit.js';

export function iss() {
  const ink = '#070f2c',
    navy = '#192b59',
    black = '#070d22',
    haze = '#708ee2',
    silver = '#a7c7f5',
    gold = '#ffd276',
    ivory = '#fffae7',
    sky = '#a2e8ff',
    red = '#ff765f',
    blue = '#498bdd',
    ochre = '#a96042',
    steel = '#456397',
    white = '#eafaff';
  const { art, finish, prev, rnd, pick, dust } = create({
    id: '06',
    title: 'Was hält die ISS zusammen?',
    name: 'Von einer Schraube zur Internationalen Raumstation',
    deep: ink,
    gold,
    ivory,
    body: '#dfedf8',
    place: [
      [23, 104],
      [545, 220],
      [13, 153],
      [495, 144],
      [20, 167],
      [531, 177],
      [472, 120],
    ],
  });
  const bg = [-300, -230, 2200, 1360],
    hot = '#fc8b42';
  const shine = (id, x, y, r, s, col) =>
    defs(id, [col + ':0.55', col + ':0.12', col + ':0'], 'r') + el(x, y, r, s, grad(id));
  const edge = (d, s = white, w = 2, a = 0.64) => l(d, s, w, a);
  const metal =
    defs('alloy', ['#638aca', '#a4d6ff', '#f4f9ff', '#a3c4ef', '#7797cc', '#415f99', '#182546', '#304d85']) +
    defs('brass', ['#e8853b', '#ffe4a3', '#ffcc5e', '#f59643', '#983f3c', '#562b42']) +
    defs('tube', ['#192a52', '#718fbe', '#abbcea', '#5678af', '#19284a', '#304972']) +
    defs('foil', ['#5569a7', '#a1baf1', '#f3ffff', '#bbdffc', '#6683b0', '#1b2850', '#355785'], 'h');
  const alloy = grad('alloy'),
    tube = grad('tube'),
    brass = grad('brass'),
    foil = grad('foil');
  function diamond(x, y, r = 8) {
    return star(x, y, r * 2, white) + g(star(0, 0, r, white), tr(x, y, 90)) + c(x, y, r * 0.36, white);
  }
  function halo(i, x, y, r) {
    const v =
      shine('glow', x, y, r * 1.65, r * 1.4, '#3458bc') +
      g(
        c(0, 0, r, 'none', haze, 1.3, 0.52) +
          c(0, 0, r + 18, 'none', silver, 0.85, 0.82) +
          seq(100, (j) =>
            g(
              l('M0 ' + (-r - 18) + 'v' + (j % 5 === 0 ? 11 : 4), j % 5 === 0 ? gold : sky, j % 5 === 0 ? 2 : 1, 0.7),
              tr(0, 0, 3.6 * j),
            ),
          ) +
          el(0, 0, r * 1.32, r * 0.72, 'none', silver, 1.2, 0.55, 'rotate(-32)') +
          c(r * 0.7, -r * 0.78, 6, gold),
        tr(x, y),
      );
    art(i, -70, 'Lichtkranz', bg, v, { end: i });
  }
  for (let i = 1; i <= 8; i++) {
    const stars =
      dust(i === 8 ? 360 : 164, -176, -142, 1952, 1184, [silver, white, ivory, sky], 0.6, 2.4) +
      seq(12, () => diamond(rnd(12, 1550), rnd(35, 846), rnd(2, 7)));
    art(i, -65, 'Sternenlicht', bg, stars, { end: i });
  }
  // A single bolt, layers cut through the material on the next view.
  halo(1, 1110, 424, 317);
  {
    const shaft =
      rect(-62, -144, 124, 358, foil, navy, 3, 12) +
      el(0, 212, 59, 23, tube, navy, 3) +
      seq(10, (i) =>
        g(
          p('M-65 -3 Q-45 19 67 -12 L68 1 Q-35 33 -67 8Z', alloy, navy, 1.8) +
            edge('M-65 -3 Q-45 19 66 -12', ivory, 3, 0.9),
          tr(0, 184 - i * 26),
        ),
      ) +
      edge('M-26 -115V189', white, 8, 0.35);
    const head =
      p('M-122 -176L-88 -217 H80 L120 -176V-104L67 -65H-69L-122 -104Z', foil, navy, 3) +
      p('M-122 -176L-67 -136V-65L-122 -104Z', '#6794ce', silver, 2) +
      p('M120 -176L67 -136V-65L120 -104Z', '#274581', blue, 2) +
      p('M-122 -176L-67 -217H67L120 -176L67 -136H-67Z', '#deefff', ivory, 3) +
      p('M-63 -176L-35 -195H35L62 -176L33 -156H-35Z', black, '#759ac7', 3) +
      p('M-63 -176L-35 -195V-171L-44 -163Z', steel) +
      p('M35 -195L62 -176L44 -163L35 -171Z', '#739acf') +
      p('M-35 -171H35L44 -163L33 -156H-35L-44 -163Z', '#3c5a96') +
      edge('M-68 -132H66M-70 -131V-72', white, 4, 1) +
      edge('M67 -128V-72', silver, 2) +
      seq(10, (i) => edge('M' + (-120 + i * 4) + ' ' + (-111 + i * 2.9) + 'v-40', navy, 1, 0.4));
    const washer =
      el(0, -62, 142, 58, brass, black, 4) +
      el(0, -77, 142, 58, '#fac067', ivory, 3.2) +
      el(0, -79, 107, 38, ochre, gold, 3) +
      edge('M-139 -75 Q-136 -17 0 -18 Q108 -16 140 -69', ivory, 4);
    art(
      1,
      80,
      'Gewinde, Scheibe und Sechskantkopf',
      [804, 36, 628, 790],
      metal + g(shaft + washer + head + diamond(-63, -137, 14) + diamond(45, 99, 5), tr(1110, 424, 22, 1.18)),
    );
  }
  {
    halo(2, 546, 383, 330);
    let base = '';
    for (let i = 0; i < 2; i++) {
      const y = i === 0 ? 52 : -21,
        fill = i === 0 ? tube : alloy;
      base += g(
        p('M-395 -37H85L159 32V96H-329L-395 32Z', fill, navy, 3) +
          p('M-395 -37L-329 33V96L-395 32Z', steel, navy, 2) +
          p('M-395 -37H85L159 32H-329Z', i === 0 ? steel : silver, sky, 2) +
          edge('M-326 34H158', white, 3) +
          seq(14, (j) => edge('M' + (-300 + j * 19) + ' 93l27 -50', i ? steel : silver, 2, 0.56)) +
          edge('M96 53h44M96 67h44', navy, 3),
        tr(0, y),
      );
    }
    base +=
      el(-271, -25, 38, 14, navy, white, 2) +
      el(-271, -28, 28, 8, ink, silver, 1.5) +
      p('M-65 148H65V195L39 212H-38L-65 193Z', brass, ink, 2) +
      edge('M-39 155V206M39 155V206', white, 2) +
      edge('M-106 144H105', gold, 7);
    art(
      2,
      69,
      'Zwei Bleche mit Schnitt durch die Verschraubung',
      [98, 63, 835, 612],
      metal + g(base, tr(...prev(2, 1110, 424), 22)),
    );
    let forces = seq(2, (j) =>
      g(
        p('M-132 -123v43h-10l20 29 20-29h-10v-43Z', gold) + edge('M-122 -154v23', gold, 4),
        j ? 'translate(0 110) scale(1 -1)' : 'translate(0 -5)',
      ),
    );
    art(2, 84, 'Anpresskräfte', [164, 24, 757, 772], g(forces, tr(...prev(2, 1110, 424), 22)), { end: 2 });
  }
  function pad(x, y, r = 12) {
    return c(x, y, r, ink, silver, 2) + c(x - 1, y - 2, r * 0.66, silver) + c(x - 1, y - 2, r * 0.28, navy);
  }
  {
    let plate =
      rect(641, 307, 374, 297, alloy, navy, 6, 36) +
      rect(661, 329, 334, 250, tube, white, 2, 24) +
      rect(682, 343, 291, 222, '#173668', ink, 2, 19);
    for (let x of [663, 991]) for (let y of [327, 582]) plate += pad(x, y, 9);
    plate +=
      seq(7, (i) => rect(719 + i * 14, 535, 7, 18, sky, navy, 1, 1.5)) +
      rect(911, 348, 58, 15, hot, navy, 2, 4) +
      edge('M668 368V513M936 582H701', gold, 6);
    art(3, 60, 'Montageplatte mit Griffleiste', [602, 271, 480, 396], metal + plate);
    const tubeArm = (x, y, r, s = 1) =>
      g(
        rect(-37, -28, 75, 137, alloy, ink, 3, 32) +
          seq(6, (i) => rect(-37, i * 14 - 3, 76, 15, '#afcbef', '#47628b', 2, 7)) +
          rect(-40, 54, 80, 20, red, navy, 2, 5) +
          rect(-34, 88, 68, 22, tube, ink, 2, 8),
        tr(x, y, r, s),
      );
    let suit =
      rect(1270, 350, 126, 259, alloy, ink, 5, 20) +
      rect(1367, 380, 31, 162, navy, black, 3, 8) +
      edge('M1365 435h24M1365 494h24', silver, 4) +
      rect(1339, 363, 20, 195, silver, navy, 1, 4);
    let leg = g(
      tubeArm(0, 20, -15, 1.34) +
        tubeArm(41, 160, 29, 1.02) +
        p('M-39 228L22 256L10 304L-80 270L-71 248Z', alloy, navy, 4) +
        edge('M-77 270L10 303', ink, 8),
      tr(1240, 543, -30, 0.94),
    );
    suit += leg;
    suit += g(
      tubeArm(0, 20, 8, 1.33) +
        tubeArm(-14, 144, 48, 1.04) +
        p('M-112 187L-71 239L-100 265L-181 217L-158 194Z', alloy, navy, 3) +
        edge('M-180 217L-101 264', ink, 8),
      tr(1203, 530, -17),
    );
    suit +=
      p('M1160 385Q1114 450 1157 555L1236 604L1315 563L1321 423Q1304 375 1248 355Z', foil, navy, 4) +
      rect(1156, 465, 170, 49, alloy, ink, 2, 9) +
      rect(1156, 427, 107, 72, '#e1efff', navy, 4, 11) +
      rect(1174, 440, 64, 28, navy, ink, 2, 3) +
      edge('M1182 453h35', sky, 3) +
      seq(4, (i) => c(1178 + 19 * i, 482, 4, i ? steel : red)) +
      tubeArm(1323, 425, -16, 1.07) +
      g(tubeArm(0, 0, 61, 0.96), tr(1352, 520));
    suit += g(tubeArm(0, 0, 79, 1.09) + tubeArm(-100, 14, 109, 0.71), tr(1152, 412));
    suit +=
      el(1203, 387, 94, 34, tube, black, 3) +
      c(1205, 294, 110, alloy, black, 4) +
      c(1175, 293, 94, navy, white, 4) +
      c(1175, 293, 83, grad('visor'), gold, 4) +
      p('M1094 286Q1168 234 1256 292C1249 382 1116 404 1094 286Z', grad('dark')) +
      edge('M1095 284Q1171 235 1254 290', ivory, 5, 1) +
      edge('M1104 265Q1120 230 1170 220', ivory, 9) +
      rect(1260, 271, 42, 62, foil, navy, 3, 12) +
      c(1283, 296, 10, navy, white, 2) +
      g(diamond(1235, 276, 12));
    const cord =
      pad(933, 581, 12) +
      l('M1183 536C1116 750 850 717 933 581', ink, 16) +
      l('M1183 536C1116 750 850 717 933 581', gold, 8);
    art(
      3,
      72,
      'Raumanzug und Sicherungsleine',
      [786, 126, 771, 794],
      metal +
        defs('visor', ['#ffe99a', '#ffaa47', '#af4136', '#592544']) +
        defs('dark', ['#8d503d', '#301739', '#101331']) +
        cord +
        suit +
        g(
          p('M-3 -19Q-20 -32 -37 -15L-43 6Q-39 44 -15 30L15 25L14 -15Z', alloy, navy, 3) +
            el(-10, -19, 20, 11, silver, navy, 2) +
            edge('M-36 8L-11 5M-31 16L-13 13', steel, 3),
          tr(1239, 584, -32),
        ) +
        g(
          c(0, 0, 20, navy, silver, 2) + g(el(0, 0, 15, 7, 'none', gold, 1.4), tr(0, 0, -38)) + star(4, -3, 10, white),
          tr(1325, 433),
        ),
    );
    const ratchet = g(
      rect(-3, -8, 118, 16, alloy, navy, 3, 7) +
        rect(46, -8, 69, 16, hot, navy, 2, 6) +
        rect(-27, -9, 54, 30, foil, navy, 2, 5) +
        el(0, -8, 27, 11, alloy, navy, 2) +
        el(0, -10, 16, 6, navy, ink, 1),
      tr(961, 345, 20),
    );
    const hand = g(
      el(0, 4, 30, 27, alloy, navy, 2) +
        seq(4, (i) => rect(-22 + i * 11, -17, 13, 27, foil, navy, 1.4, 6)) +
        el(-19, 13, 14, 9, alloy, navy, 2),
      tr(1012, 368, 21),
    );
    art(3, 88, 'Handschuh mit Schraubwerkzeug', [904, 279, 215, 154], metal + ratchet + hand);
  }
  function cylinder(x, y, w, h, r = 0, { cap = true, n = 3, rail = true } = {}) {
    let v = rect(0, -h / 2, w, h, alloy, navy, 3, h * 0.17) + el(h * 0.11, 0, h * 0.12, h * 0.496, tube, navy, 2);
    for (let j = 0; j < n; j++) {
      const t = h * 0.19 + ((w - h * 0.33) * j) / (n - 1);
      v +=
        rect(t, -h * 0.5, Math.min(w / 14, 26), h, tube, navy, 2, 6) +
        edge('M' + (t + 3) + ' ' + -h * 0.42 + 'v' + h * 0.62, white, 2);
    }
    if (cap)
      v +=
        rect(w - 11, -h * 0.36, h * 0.16, h * 0.72, tube, ink, 3, 7) +
        rect(w + h * 0.088, -h * 0.33, h * 0.093, h * 0.66, alloy, ink, 2, 3);
    v += seq(4, (j) => edge('M' + h * 0.21 + ' ' + (-h * 0.4 + j * h * 0.25) + 'h' + (w - h * 0.31), navy, 1.3, 0.51));
    if (rail)
      v += seq(
        2,
        (j) =>
          edge('M' + (w * 0.22 + j * w * 0.38) + ' ' + -h * 0.46 + 'v-10h' + w * 0.32 + 'v10', gold, 4, 1) +
          edge('M' + (w * 0.25 + j * w * 0.34) + ' ' + h * 0.42 + 'v9h' + w * 0.23 + 'v-9', hot, 4, 1),
      );
    v +=
      rect(w * 0.32, -h * 0.36, w * 0.18, h * 0.16, steel, navy, 1, 2) +
      edge('M' + w * 0.33 + ' ' + -h * 0.28 + 'h' + w * 0.11, white, 2);
    return g(v, tr(x, y, r));
  }
  function window(x, y, r) {
    return g(
      c(0, 0, r, tube, navy, 2) +
        c(0, 0, r * 0.8, '#122344', sky, 3) +
        p(
          'M-' +
            r * 0.55 +
            ' -' +
            r * 0.28 +
            'q' +
            r * 0.2 +
            ' -' +
            r * 0.48 +
            ' ' +
            r * 0.86 +
            ' -' +
            r * 0.24 +
            'L-' +
            r * 0.32 +
            ' ' +
            r * 0.33 +
            'Z',
          blue,
        ) +
        seq(12, (i) => g(c(0, r * 0.9, r * 0.038, ivory), tr(0, 0, i * 30))),
      tr(x, y),
    );
  }
  {
    halo(4, 444, 417, 354);
    let local = cylinder(51, 426, 541, 344, 0, { n: 3 }) + window(225, 390, 68) + window(119, 393, 30);
    local +=
      rect(108, 485, 170, 61, tube, navy, 2, 11) +
      seq(15, (j) => edge('M' + (122 + j * 10) + ' 494v41', silver, 4, 0.85)) +
      p('M142 262L184 187H270L306 252Z', alloy, navy, 4) +
      rect(178, 169, 96, 23, tube, navy, 3, 6) +
      rect(166, 154, 121, 22, foil, navy, 3, 5);
    local +=
      p('M130 562L58 642H232L273 561Z', alloy, navy, 3) +
      edge('M123 577L87 623H206', navy, 5, 1) +
      rect(64, 642, 172, 26, tube, ink, 3, 7) +
      seq(8, (i) => pad(298 + i * 40, 551, 6));
    local += edge('M60 282H46V524H58', gold, 6, 1) + edge('M45 338L18 287V186', silver, 6) + diamond(18, 185, 10);
    art(4, 50, 'Ein zylindrisches Forschungsmodul', [-36, 95, 793, 628], metal + local);
  }
  {
    let junction =
      cylinder(902, 410, 343, 186, 0, { cap: true, n: 3 }) +
      cylinder(1108, 235, 358, 142, 90, { n: 4 }) +
      cylinder(1110, 81, 151, 108, 90, { cap: false, n: 2 }) +
      cylinder(1108, 592, 146, 122, 90, { n: 2 });
    junction +=
      c(1108, 413, 102, alloy, navy, 3) +
      window(1108, 413, 84) +
      cylinder(1257, 410, 265, 151, 0, { n: 3, cap: false }) +
      window(1460, 402, 30);
    junction += g(
      cylinder(0, 0, 184, 80, 0, { n: 2 }) +
        p('M178 -38L238 -22V22L178 38Z', alloy, ink, 3) +
        el(238, 0, 11, 24, tube, navy, 3),
      tr(1194, 474, 39),
    );
    const elbow =
      edge('M939 377L921 258L1025 171L1039 115', navy, 26, 1) +
      edge('M939 377L921 258L1025 171L1039 115', ivory, 14, 1) +
      pad(921, 258, 17) +
      pad(1025, 171, 17) +
      pad(1039, 115, 13);
    art(5, 42, 'Knoten, Roboterarm und angedockte Module', [858, 20, 755, 791], metal + junction + elbow);
    art(
      5,
      -57,
      'Bogen um den Verbindungsknoten',
      bg,
      shine('gg', 1158, 386, 685, 535, '#2c62ba') +
        g(
          el(0, 0, 492, 312, 'none', haze, 0.8, 0.71) +
            el(0, 0, 524, 329, 'none', silver, 0.8, 0.52) +
            diamond(0, 329, 10),
          tr(1108, 410, 30),
        ),
      { end: 5 },
    );
  }
  function truss(x, y, n, b) {
    let v = seq(n, (i) =>
      g(
        rect(0, 0, b, b, '#09183c', steel, 3) +
          edge('M0 0L' + b + ' ' + b + 'M0 ' + b + 'L' + b + ' 0', silver, 3) +
          edge('M0 4H' + b, navy, 7) +
          edge('M2 4V' + b, ivory, 2) +
          c(0, 2, 3, gold),
        tr(i * b, 0),
      ),
    );
    v += rect(-4, -9, n * b + 8, 12, alloy, black, 1.6, 2) + rect(-3, b - 3, n * b + 6, 10, alloy, black, 2, 2);
    for (let j = 1; j < n; j += 3) v += rect(j * b - 7, -11, 15, b + 21, brass, navy, 2, 3);
    return g(v, tr(x, y));
  }
  {
    let v =
      truss(83, 275, 17, 50) +
      cylinder(31, 299, 69, 76, 0, { n: 2, cap: false, rail: false }) +
      cylinder(927, 299, 68, 76, 0, { n: 2, cap: false, rail: false });
    v +=
      edge('M56 324V485L148 537L193 472L302 438L373 387', black, 20, 1) +
      edge('M56 324V485L148 537L193 472L302 438L373 387', silver, 13, 1) +
      pad(56, 485, 17) +
      pad(148, 537, 17) +
      pad(193, 472, 17) +
      pad(302, 438, 17);
    v +=
      cylinder(249, 194, 68, 106, 90, { n: 2, rail: false }) +
      p('M151 98Q131 205 247 195Q300 190 326 130Z', tube, navy, 3) +
      el(240, 110, 89, 29, alloy, navy, 3, 1, 'rotate(11 240 110)') +
      edge('M191 98L255 46L280 118', navy, 4, 1) +
      pad(255, 46, 10);
    art(6, 23, 'Ein Gitterträger, Greifarm und Antenne', [-50, -42, 1160, 731], metal + v);
    const fins = seq(3, (i) =>
      g(
        rect(-37, -6, 74, 182, foil, navy, 2, 3) +
          seq(8, (j) => edge('M-34 ' + (12 + j * 20) + 'H34', steel, 2)) +
          edge('M0 0V174', navy, 2),
        tr(i * 80, 0),
      ),
    );
    const panels = g(fins, tr(456, 258, 180, 0.82)) + g(fins, tr(369, 486, 8, 1.26)) + g(fins, tr(770, 532, -12, 0.87));
    art(
      6,
      19,
      'Helle Kühlflächen',
      [190, 50, 868, 729],
      metal + panels + edge('M350 270V250H450M437 451L420 510M864 478L838 551', silver, 6, 0.86),
    );
    const waves = seq(4, (i) =>
      g(edge('M-44 0 Q0 -42 44 0', gold, 2.4, 0.85), tr(144 - i * 29, 99 + i * 6, -97, 0.62 + i * 0.17)),
    );
    art(6, -54, 'Funkwellen', bg, waves + shine('g', 543, 432, 618, 395, steel), { end: 6 });
  }
  function wing(x, y, rot, alt = false, s = 1) {
    const sun = alt ? grad('coral') : grad('amethyst');
    let panel =
      rect(-59, -294, 118, 289, sun, gold, 2.3, 1) +
      seq(16, (i) => edge('M-57 ' + (-292 + i * 18) + 'h114', gold, i % 4 === 0 ? 2 : 1.2, i % 4 === 0 ? 0.85 : 0.57)) +
      seq(10, (i) => edge('M' + (-56 + i * 12.3) + ' -292v284', gold, 0.8, 0.55));
    panel +=
      rect(-6, -304, 12, 315, brass, black, 1, 2) +
      edge('M-57 -288V-6H57', gold, 2.2, 1) +
      rect(-12, -13, 24, 46, alloy, navy, 2, 5);
    return g(panel, tr(x, y, rot, s));
  }
  {
    const surf =
      defs('amethyst', ['#fcaa62', '#a1557c', '#2c276f', '#374eaa', '#4a72b8'], 'd') +
      defs('coral', ['#ffd097', '#e97c4b', '#b34950', '#6a386d', '#482e69'], 'd');
    let join = truss(552, 347, 2, 31) + truss(1126, 347, 11, 31);
    let wings = '';
    for (let [x, a] of [
      [611, 0],
      [743, 1],
      [1242, 1],
      [1374, 0],
    ]) {
      join += rect(x - 25, 331, 50, 65, tube, navy, 2, 6) + pad(x, 364, 19);
      wings += wing(x, 330, 3, !!a, 0.95) + wing(x, 398, 183, !!a, 1.1);
    }
    art(7, 16, 'Acht große Solarflügel', [363, -75, 1202, 914], metal + surf + join + wings);
    art(
      7,
      -55,
      'Reflexe auf den Solarzellen',
      bg,
      shine('za', 1146, 327, 661, 575, '#5e3d86') + shine('zb', 1408, 84, 310, 210, hot) + diamond(1452, 100, 12),
      { end: 7 },
    );
  }
  {
    const edgePath = 'M-324 1210Q492 370 1960 584';
    let sunrise = defs('rim', ['#f98b46', '#fe877d', '#9e67a1', '#6460a6', '#252e72', '#101b4d']);
    sunrise +=
      shine('v', 1250, 484, 660, 390, '#bf5baa') +
      shine('u', 1345, 480, 358, 205, '#ff815e') +
      shine('t', 1419, 514, 216, 190, gold) +
      c(1419, 514, 97, '#ffe8a5');
    sunrise += seq(7, (i) => c(1419, 514, 106 + 15 * i, 'none', ivory, 0.82, 0.59 - i * 0.069));
    sunrise += edge('M845 512H1860', ivory, 1) + edge('M1160 479H1499', gold, 1.4);
    art(8, -31, 'Sonnenaufgang am Erdrand', bg, sunrise);
    let sea = defs('ocean', ['#efffff', '#43b5f7', '#1b649f', '#284895', '#222660', '#141642', '#101432', '#0e1934']);
    const cut = edgePath + 'V1290H-324Z';
    sea += p(cut, grad('ocean'));
    let clouds = p(
      'M-152 1005L43 886L136 869L175 861L199 834L248 836L272 804L409 751L628 786L691 811L795 803L849 825L1031 812L1180 854L1244 917L1391 947L1410 998L1280 1056L1286 1245H-256Z',
      '#131848',
      '',
      1,
      0.76,
    );
    clouds += p(
      'M1567 614L1470 640L1522 660L1543 681L1519 725L1560 724L1595 764L1677 760L1743 729L1717 685L1800 658L1736 622Z',
      '#315585',
      '',
      1,
      0.83,
    );
    clouds += seq(110, (i) => {
      let x = rnd(220, 1324),
        y = 820 + Math.sin(x * 0.024) * 32 + (x - 679) ** 2 * 0.0003 + rnd(-14, 50);
      return c(x, y, rnd(0.5, 2.1), gold, '', 1, rnd(0.24, 0.84));
    });
    for (let b = 0; b < 3; b++) {
      let arm = '';
      for (let i = 0; i < 36; i++) {
        let a = rad(i * 12 + b * 120),
          r = 21 + i * 6,
          u = r * Math.cos(a),
          v = r * Math.sin(a) * 0.5;
        arm += el(
          u,
          v,
          33 - i * 0.34,
          9 - i * 0.08,
          sky,
          '',
          1,
          0.3,
          'rotate(' + N(i * 12 + 90 + b * 120) + ' ' + N(u) + ' ' + N(v) + ')',
        );
      }
      clouds += g(arm, tr(1077, 738, 0, 0.54), 0.73);
    }

    for (let i = 0; i < 190; i++) {
      let x = rnd(28, 1860),
        y = 544 + 0.00022 * (x - 1480) ** 2 + rnd(2, 460),
        r = rnd(0.3, 1.7);
      clouds += g(
        p(
          'M-92 0Q-48 -8 -35 -3Q-6 -15 12 -5Q27 -17 50 -11Q70 -6 106 -6Q37 1 32 -1Q2 6 -17 2Z',
          pick([sky, white, silver, blue]),
        ),
        tr(x, y, -1 * (1480 - x) * 0.019 + rnd(-5, 5), r),
        rnd(0.13, 0.59),
      );
    }
    for (let i = 0; i < 8; i++) {
      let x = rnd(176, 1320),
        y = rnd(810, 954);
      clouds += seq(46, (j) => {
        let u = rnd(0, 19),
          a = j * 0.24;
        return c(x + Math.cos(a) * u * 6, y + Math.sin(a) * u * 2, rnd(0.5, 2.5), gold, '', 1, rnd(0.3, 1));
      });
    }
    sea +=
      clip('limb', cut, clouds) +
      edge(edgePath, hot, 28, 0.32) +
      edge(edgePath, gold, 12, 0.73) +
      edge(edgePath, ivory, 6, 1);
    sea += edge('M-272 984Q660 178 2012 252', white, 1.5, 0.57) + edge('M-202 1064Q566 307 1942 318', silver, 1, 0.4);
    art(8, -14, 'Die Erde aus der Umlaufbahn', [-350, -95, 2365, 1425], sea);
  }
  return finish([
    [
      'Die Schraube',
      'Was hält die',
      'ISS zusammen?',
      null,
      'L',
      'Diese einzelne Schraube könnte in eine Hand passen. Das Bauwerk, an dem sie sitzt, hat die Ausmaße eines Fußballfeldes. Wir vergrößern kleine Teile im Bild stark, damit wir ihren Beitrag aus der Nähe sehen können.',
      { y: 357, size: 88 },
    ],
    [
      'Die Vorspannung',
      'Ein Zug,',
      'der drückt',
      'Beim Anziehen dehnt sich die\nSchraube ein wenig. Wie eine Feder\npresst sie die Bleche zusammen.',
      'R',
      'Stellen Sie sich eine Feder vor, die Sie in die Länge ziehen. Die Schraube dehnt sich beim Anziehen elastisch und zieht Kopf und Mutter zueinander. Ihre Zugkraft drückt die beiden Bleche aufeinander. Diese Vorspannung soll auch unter Belastung erhalten bleiben.',
      { x: 927, y: 275, w: 587, size: 90 },
    ],
    [
      'Der Außeneinsatz',
      'Arbeiten',
      'im All',
      'Im Raumanzug fehlt der\nfeste Stand. Haltegriffe und\nFußstützen helfen, beim\nSchrauben gegenzuhalten.',
      'L',
      'Beim Drehen eines Werkzeugs wirkt auf den Körper ein Drehmoment in die Gegenrichtung. Auf der Erde nehmen unsere Füße dieses Moment auf. Außen an der Station nutzen die Besatzungsmitglieder Griffe oder Fußstützen. Die Leine schützt vor dem Abdriften.',
      { y: 252, w: 563, size: 90 },
    ],
    [
      'Das Labor',
      'Ein Labor',
      'unter Druck',
      'Hinter der Außenhaut atmen\nMenschen Luft. Eine dichte\nHülle hält dem Druckunterschied\nzum All stand.',
      'R',
      'Im Inneren der Station herrscht ungefähr derselbe Luftdruck wie auf Meereshöhe. Draußen ist nahezu Vakuum. Deshalb sind die bewohnbaren Module wie Druckbehälter gebaut. Unsere Schraube sitzt an einer äußeren Halterung und hat eine andere Aufgabe als die Dichtung der Hülle.',
      { x: 940, y: 252, w: 570, size: 90 },
    ],
    [
      'Die Knoten',
      'Zimmer',
      'mit Anschluss',
      'Knotenmodule verbinden die\nLabore. Durch ihre Luken\ngelangen Menschen und\nGeräte von Raum zu Raum.',
      'L',
      'Der runde Anschluss markiert einen Übergang zwischen Modulen. Erst nachdem die Besatzung die Dichtheit geprüft und den Druck ausgeglichen hat, kann sie die Luken öffnen. Auch Leitungen für Strom und Daten laufen durch die Station.',
      { x: 101, y: 274, w: 491, size: 72 },
    ],
    [
      'Der Träger',
      'Ein Rückgrat',
      'aus Metall',
      'Am Gitterträger sitzen\nAntennen, Solarzellen und\nKühlflächen. Diese strahlen\nWärme ins All ab.',
      'R',
      'Die offenen Dreiecke im Träger ergeben eine steife Konstruktion mit vergleichsweise wenig Material. An ihm sitzen unter anderem die Kühlflächen. Im Vakuum gibt es keinen kühlenden Luftstrom. Überschüssige Wärme verlässt die Station deshalb als Wärmestrahlung.',
      { x: 1044, y: 269, w: 490, size: 76 },
    ],
    [
      'Die Solaranlage',
      'Strom aus',
      'Sonnenlicht',
      'Solarzellen versorgen die\nStation mit Strom. Akkus\nliefern Energie, wenn die ISS\ndurch den Erdschatten fliegt.',
      'L',
      'Die farbigen Flügel tragen Solarzellen. Sie wandeln Licht in elektrischen Strom um. Ein Teil der Energie fließt direkt zu den Verbrauchern, ein Teil lädt Akkus. So können Experimente auch im Schatten weiterlaufen.',
      { x: 79, y: 234, w: 454, size: 79, bodySize: 33.5 },
    ],
    [
      'Die Raumstation',
      'Viele Teile,',
      'eine Station',
      'Die ISS umkreist die Erde in rund 90\nMinuten. Schrauben verbinden ihre\nBauteile und übertragen dabei Kräfte.',
      'L',
      'Wir blicken jetzt auf eine vereinfachte Ansicht der Internationalen Raumstation, etwa 400 Kilometer über der Erde. Die Besatzung und die Station fallen gemeinsam um die Erde. Schwerelosigkeit bedeutet dabei keineswegs, dass keine Kräfte wirken. Wenn die Station ihre Lage verändert, sorgen viele Verbindungen dafür, dass sich alle Teile gemeinsam bewegen.',
      { y: 190, w: 659, size: 90 },
    ],
  ]);
}
