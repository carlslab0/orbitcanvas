import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq, rad } from './art-kit.js';

export function universe() {
  const ink = '#070f26',
    pearl = '#fff6df',
    gold = '#ffd08a',
    aqua = '#8de9ff',
    rose = '#ff846d',
    lil = '#bcadff';
  const { art, finish, prev, rnd, pick, dust } = create({
    id: '01',
    title: 'Wie weit reicht ein Blick?',
    name: 'Vom Atom bis zum beobachtbaren Universum',
    deep: ink,
    gold,
    ivory: pearl,
    body: '#dceafa',
    glow: '#253a76',
    seed: 108,
    place: [
      [35, 128],
      [570, 282],
      [37, 114],
      [570, 300],
      [75, 67],
      [550, 209],
      [18, 108],
    ],
  });
  let pal = [aqua, gold, lil, pearl, '#fcafbc', '#9ab6ef'];
  function aura(id, r, color, alpha = 1) {
    return (
      defs(id, [color + ':' + alpha, color + ':' + alpha * 0.52, color + ':' + alpha * 0.18, color + ':0'], 'r') +
      c(0, 0, r, grad(id))
    );
  }
  const core = (r, a, b) =>
    g(
      c(0, 0, r, a, b, 1.3) +
        c(-r * 0.21, -r * 0.23, r * 0.76, b, '', 1, 0.26) +
        c(-r * 0.33, -r * 0.47, r * 0.3, pearl, '', 1, 0.58),
    );
  const group = (z, x, y, s = 1, t = 0) => g(z, tr(x, y, t, s));
  function far(i, x, y, r, n) {
    art(
      i,
      2,
      'Sternenstaub',
      [x - r - 30, y - r - 30, 2 * r + 60, 2 * r + 60],
      seq(n, () => {
        let t = rnd(0, 6.28),
          d = r * Math.sqrt(rnd());
        return star(x + Math.cos(t) * d, y + Math.sin(t) * d, rnd(1, 9), pick(pal));
      }),
      { end: i, opacity: 65 },
    );
  }
  const roundArt = (i, z, label, x, y, r, b, opts = {}) =>
    art(i, z, label, [x - r, y - r, 2 * r, 2 * r], group(b, x, y), opts);
  {
    let a = aura('cl', 378, '#ed5e94', 0.48) + aura('hot', 210, '#ffb05e', 0.86);
    for (let k = 0; k < 8; k++)
      a += g(el(0, 0, 275 - k * 10, 185 - k * 8, 'none', k % 3 ? rose : gold, 1.3, 0.27), tr(0, 0, k * 37));
    a += seq(1100, () => {
      let t = rnd(0, 6.284),
        d = rnd(0, 1) ** 0.68 * 305;
      return c(d * Math.cos(t), d * Math.sin(t), rnd(0.5, 3.8), pick([rose, pearl, gold]), '', 1, 0.85 - d / 530);
    });
    roundArt(1, 86, 'Elektronenwolke des Sauerstoffatoms', 1110, 424, 390, a);
    let b = '';
    for (const [i, [x, y]] of [
      [-18, -61],
      [29, -54],
      [-54, -34],
      [2, -25],
      [52, -17],
      [-59, 11],
      [-25, 12],
      [23, 11],
      [49, 23],
      [-25, 56],
      [17, 51],
      [15, -53],
      [-22, -19],
      [21, -16],
      [-15, 26],
      [28, 22],
    ].entries())
      b += group(core(25, i % 2 ? '#ef6056' : '#428cb7', i % 2 ? '#ffd18e' : '#c3eeff'), x, y);
    roundArt(1, 88, 'Acht Protonen und acht Neutronen', 1110, 424, 111, b);
    let rim =
      seq(130, (k) =>
        g(l('M0 -320v' + (k % 10 ? 6 : 20), k % 10 ? aqua : pearl, 1.5, k % 10 ? 0.3 : 0.8), tr(0, 0, (k * 360) / 130)),
      ) + c(0, 0, 328, 'none', lil, 0.9, 0.46);
    for (const t of [40, 155, 270]) rim += g(star(0, -327, 13, pearl), tr(0, 0, t));
    roundArt(1, 82, 'Die Lupe', 1110, 424, 350, rim, { end: 2 });
    far(1, 1110, 424, 531, 52);
  }
  {
    const [x, y] = prev(2, 1110, 424);
    for (const [k, [a, b]] of [
      [412, 232],
      [572, 637],
    ].entries()) {
      let join = 'M' + x + ' ' + y + ' L' + a + ' ' + b;
      art(
        2,
        70,
        'Gemeinsames Elektronenpaar ' + (k + 1),
        [180, 76, 659, 798],
        l(join, '#267ea1', 83, 0.58) + l(join, '#4e8fb3', 44) + l(join, aqua, 7) + l(join, pearl, 2),
      );
      let h =
        aura('h', 181, '#43e4fa', 0.53) + c(0, 0, 101, '#1277a3', aqua, 1.6, 0.65) + c(0, 0, 116, 'none', aqua, 1, 0.6);
      h +=
        seq(127, () => {
          let t = rnd(0, 6.29),
            r = rnd(31, 107);
          return c(Math.cos(t) * r, Math.sin(t) * r, rnd(0.5, 2.4), pearl, '', 1, rnd(0.2, 1));
        }) + core(29, '#4badd0', aqua);
      roundArt(2, 75, 'Wasserstoffatom ' + (k + 1), a, b, 185, h);
    }
    let arch =
      l('M499 285A175 175 0 0 0 586 531', gold, 2, 0.75, 'stroke-dasharray="2 7"') +
      star(499, 285, 12, gold) +
      star(586, 531, 12, gold);
    art(2, 81, 'Der Bindungswinkel', [405, 237, 240, 336], arch, { end: 2 });
    far(2, 540, 435, 484, 49);
  }
  {
    const d = 'M1016 49 C992 179 713 346 744 552 C766 899 1310 919 1327 559 C1335 395 1128 242 1016 49Z';
    let water = defs('blue', ['#084468', '#0e8db1', '#24477f', '#112655', '#1f88ae'], 'd') + p(d, grad('blue'), aqua, 4);
    const molecule = (x, y, r, s) =>
      group(c(0, 0, 24, '#da9ca9', pearl, 0.92) + c(-29, -17, 13, '#bdf9fc') + c(-8, 33, 13, '#bdf9fc'), x, y, s, r);
    water += clip(
      'm',
      d,
      g(
        seq(32, (i) => molecule(rnd(746, 1331), rnd(205, 845), rnd(-180, 180), rnd(0.46, 1.03))),
        '',
        0.32,
      ) + dust(110, 759, 293, 557, 485, [aqua, pearl], 0.6, 3),
    );
    water +=
      l('M1005 114C966 216 753 366 769 544 M813 657Q901 814 1088 797', aqua, 6, 0.68) +
      p('M1105 230Q1386 490 1258 661Q1314 494 1105 230', pearl, '', 1, 0.64) +
      el(1212, 431, 21, 65, pearl, '', 1, 0.7, 'rotate(-27 1212 431)') +
      c(1249, 512, 12, pearl);
    art(3, 60, 'Wassertropfen mit Molekülen', [730, 33, 633, 811], water);
    let ripple =
      seq(5, (i) => el(1040, 756, 330 + 64 * i, 31 + i * 19, 'none', aqua, 2 - 0.22 * i, 0.55 - i * 0.074)) +
      seq(17, () => {
        let x = rnd(650, 1500),
          y = rnd(520, 795),
          r = rnd(2, 15);
        return c(x, y, r, '#148db5', aqua, 1.3, 0.7) + c(x - r * 0.2, y - r * 0.4, 0.26 * r, pearl);
      });
    art(3, 57, 'Spiegelung auf dem Wasser', [389, 481, 1305, 418], ripple, { end: 3 });
    far(3, 1063, 436, 563, 36);
  }
  {
    const land = '#62c7ad',
      dry = '#d7bd77';
    let a =
      aura('air', 439, '#70ccff', 0.85) +
      defs('sea', ['#1d9aca', '#1c559e', '#162d68', '#0f2355'], 'd') +
      c(0, 0, 339, grad('sea'), aqua, 4);
    let b =
      p(
        'M-331 -141L-239 -249 -191 -252 -107 -311 -57 -291 -94 -245 -12 -212 -8 -162 -89 -135 -103 -86 -157 -83 -174 -43 -114 19 -111 47 -164 17 -222 -39 -243 -114 -290 -120Z',
        land,
      ) +
      p('M-138 15L-57 28 -21 71 52 96 37 151 -28 188 -53 259 -96 292 -130 249 -120 188 -171 108 -157 52Z', land) +
      p('M-34 -278L-32 -317 93 -302 37 -234 -5 -198Z', pearl) +
      p('M189 -303 L327 -182 403 14 330 97 275 92 237 -3 193 -79 202 -131 264 -173 186 -179 170 -243Z', land) +
      p('M-225 291Q24 304 217 238L173 381H-192Z', '#baf7ff');
    b += p(
      'M-308 -153L-193 -244 -246 -143 -167 -88 -207 -66Z M-139 62L-120 128 -86 171 -83 269 -145 176Z M243 -106L376 -71 361 28 236 4Z',
      dry,
    );
    b +=
      seq(12, (i) => el(0, 0, 48 + i * 27, 338, 'none', aqua, 1, 0.15)) +
      seq(11, (i) => l('M-334 ' + (i * 57 - 285) + ' h668', aqua, 1, 0.2));
    for (let [x, y, s, r] of [
      [-233, -176, 1, -17],
      [-140, -128, 0.64, -15],
      [-76, -41, 0.67, 22],
      [-144, 181, 1.08, -20],
      [-36, 231, 0.61, -28],
      [102, -216, 1.1, 26],
      [111, 131, 0.73, 8],
      [-274, 97, 0.75, 25],
    ]) {
      b += group(
        p(
          'M-116 19Q-54 -7 -28 -6 Q72 -38 132 -14 Q32 -21 7 11 Q88 -11 103 8 Q24 17 2 23 T-116 19',
          '#d3faff',
          '',
          1,
          0.84,
        ) + l('M-98 5Q-16 -46 106 -31', pearl, 3, 0.8),
        x,
        y,
        s,
        r,
      );
    }
    a +=
      clip('o', 'M-336 0A336 336 0 1 1 336 0A336 336 0 1 1 -336 0', b) + l('M-312 -129 A338 338 0 0 1 172 -292', pearl, 6);
    roundArt(4, 51, 'Erde mit Wolkenbändern und Atlantik', 479, 430, 449, a);
    roundArt(
      4,
      42,
      'Mond',
      810,
      172,
      78,
      core(51, '#8d92c4', '#dacee7') + c(18, -22, 13, '#9493b8') + c(-5, 21, 7, '#9190ae'),
    );
    far(4, 472, 440, 716, 100);
  }
  {
    let [ex, ey] = prev(5, 479, 430),
      x = 1235,
      y = 338;
    let angle = (Math.atan2(ey - y, ex - x) * 180) / Math.PI - 180,
      dist = Math.hypot(ex - x, ey - y);
    let ring = '';
    for (let [i, r] of [167, 251, dist, 545, 687, 876].entries()) {
      ring += el(0, 0, r, r * 0.65, 'none', i === 2 ? gold : '#8f9cbc', i === 2 ? 2 : 1.6, i === 2 ? 0.8 : 0.52);
    }
    ring += seq(245, () => {
      let r = rnd(595, 623),
        t = rnd(0, 6.28);
      return c(r * Math.cos(t), r * 0.65 * Math.sin(t), rnd(0.45, 2.4), pick(pal), '', 1, 0.75);
    });
    roundArt(5, 28, 'Bahnen um die Sonne', x, y, 902, g(ring, tr(0, 0, angle)), { end: 6, opacity: 80 });
    let A =
      aura('s', 281, '#ff8b38', 0.86) +
      defs('h', ['#fffce6', '#fff590', '#ff933d'], 'r') +
      c(0, 0, 114, grad('h'), '#fff4c2', 3) +
      seq(147, (i) => g(l('M0 -120v-' + rnd(2, 33), gold, rnd(0.6, 2.7), rnd(0.3, 0.96)), tr(0, 0, (i * 360) / 147)));
    A += seq(14, (i) => g(l('M-31 -113Q-13 -153 15 -120T36 -109', '#ffb254', 2.45, 0.8), tr(0, 0, i * 26.7)));
    roundArt(5, 44, 'Die Sonne', x, y, 286, A);
    for (let [r, t, sz, color] of [
      [167, 220, 15, '#a58a8b'],
      [251, 70, 30, '#f3c05a'],
      [545, 133, 19, '#ec644b'],
      [687, 78, 69, '#e3926a'],
    ]) {
      let u = r * Math.cos(rad(t)),
        v = 0.65 * r * Math.sin(rad(t)),
        a = x + u * Math.cos(rad(angle)) - v * Math.sin(rad(angle)),
        b = y + u * Math.sin(rad(angle)) + v * Math.cos(rad(angle));
      roundArt(5, 39, 'Planet', a, b, sz + 10, core(sz, color, gold));
    }
    far(5, 1180, 423, 781, 135);
  }
  function spiral(id, n, scale = 1) {
    let b = aura('lum' + id, 485, '#604fa8', 0.72);
    for (let k = 0; k < 4; k++) {
      let xys = seq(134, (i) => {
        let t = i / 134,
          r = 19 + t * 421,
          j = t * 4.9 + k * 1.57;
        return (i ? 'L' : 'M') + r * Math.cos(j) + ' ' + r * Math.sin(j) + ' ';
      });
      b += l(xys, ['#88a4ff', '#f4acb5', '#9d8feb', '#a1bdeb'][k], 39, 0.13) + l(xys, '#b2b4ff', 14, 0.24);
      b += seq(n, (i) => {
        let t = rnd(),
          R = 19 + t * 426,
          j = t * 4.9 + k * 1.57,
          r = R + (rnd() + rnd() - 1) * (17 + R * 0.18),
          cx = r * Math.cos(j),
          cy = r * Math.sin(j),
          sz = rnd(0.3, 1) ** 4 * (n > 100 ? 4.7 : 14) + 0.73;
        return c(cx, cy, sz, pick(pal), '', 1, rnd(0.38, 1));
      });
    }
    return b + aura('co' + id, 184, '#ffb96a', 0.94) + aura('cen' + id, 88, pearl, 1) + el(0, 0, 45, 20, pearl);
  }
  {
    let b = spiral(6, 425);
    roundArt(6, 19, 'Die Spiralarme der Milchstraße', 417, 511, 540, g(b, 'rotate(-32) scale(1.02 .73)'));
    far(6, 504, 450, 773, 130);
  }
  const other = (x, y, r, s, col) =>
    group(
      el(0, 0, 1.3, 0.57, col, '', 1, 0.15) +
        el(0, 0, 1, 0.36, col, '', 1, 0.72) +
        el(0, 0, 0.58, 0.21, pearl, '', 1, 0.69) +
        star(0, 0, 0.44, pearl),
      x,
      y,
      r,
      s,
    );
  {
    const b = group(g(spiral(7, 86), 'scale(1 .52)'), 1253, 340, 0.34, -43);
    art(7, 18, 'Die Andromedagalaxie', [1044, 49, 480, 500], b);
    let cloud = '';
    for (let [x, y, r, tilt] of [
      [1151, 317, 20, 45],
      [1169, 620, 35, -24],
      [750, 327, 16, 43],
      [769, 646, 9, 38],
      [1210, 747, 27, 22],
      [1431, 512, 24, 112],
      [993, 153, 13, -15],
      [924, 721, 14, -60],
      [1177, 148, 14, 30],
      [1379, 438, 8, 90],
      [975, 314, 17, -43],
      [1311, 508, 9, 23],
      [1023, 643, 11, 45],
    ])
      cloud += other(x, y, r, tilt, pick(pal));
    cloud += group(g(spiral(9, 43), 'scale(1 .8)'), 1298, 654, 0.19, 65);
    art(7, 15, 'Zwerggalaxien und der Dreiecksnebel', [713, 64, 856, 790], cloud);
    let ring = g(
      el(0, 0, 470, 286, 'none', aqua, 1.5, 0.51) +
        el(0, 0, 482, 298, 'none', gold, 2, 0.56, '') +
        dust(115, -471, -296, 945, 590, pal, 0.36, 2.1),
      tr(1080, 453, -26),
    );
    art(7, 9, 'Die Lokale Gruppe', [564, 20, 1049, 864], ring, { end: 7, opacity: 65 });
    far(7, 1102, 452, 744, 140);
  }
  {
    let b = defs('field', ['#17396f', '#171846', '#362153', '#4d2e4d'], 'r') + c(0, 0, 359, grad('field'), gold, 2);
    let net = '';
    const nodes = Array.from({ length: 92 }, () => {
      let t = rnd(0, Math.PI * 2),
        r = 365 * Math.sqrt(rnd());
      return [r * Math.cos(t), r * Math.sin(t)];
    });
    for (let [i, [x, y]] of nodes.entries()) {
      for (let [u, v] of nodes.slice(0, i)) {
        let D = Math.hypot(u - x, v - y);
        if (D > 105) continue;
        let col = pick([lil, '#9581fb', rose, aqua, gold]);
        let x1 = (x + u) / 2 + rnd(-14, 14),
          y1 = (y + v) / 2 + rnd(-9, 9);
        net +=
          l('M' + x + ' ' + y + 'Q' + x1 + ' ' + y1 + ' ' + u + ' ' + v, col, rnd(1, 9), 0.17) +
          l('M' + x + ' ' + y + 'Q' + x1 + ' ' + y1 + ' ' + u + ' ' + v, col, rnd(0.5, 2), 0.68);
        net += seq(3, () => {
          let n = rnd();
          return c(n * x + (1 - n) * u + rnd(-8, 8), n * y + (1 - n) * v + rnd(-7, 7), rnd(0.4, 2.2), col);
        });
      }
      net += other(x, y, rnd(1.7, 9), rnd(-60, 60), pick(pal));
    }
    net += dust(305, -355, -355, 710, 710, pal, 0.42, 1.9);
    b += clip('lim', 'M-355 0A355 355 0 1 1 355 0A355 355 0 1 1 -355 0', net);
    for (let i = 0; i < 4; i++) b += c(0, 0, 363 + 7 * i, 'none', i % 2 ? rose : gold, i % 2 ? 1.2 : 3, 0.74 - i * 0.15);
    b += seq(226, (i) => g(l('M0 -394v' + (i % 9 ? 6 : 15), gold, 1.36, i % 9 ? 0.4 : 0.9), tr(0, 0, (i * 360) / 226)));
    roundArt(8, 3, 'Der Horizont des beobachtbaren Universums', 559, 442, 412, b);
    roundArt(8, 0, 'Licht vom Rand der sichtbaren Welt', 559, 442, 575, aura('hzn', 570, '#d1456e', 0.86));
    far(8, 480, 455, 794, 96);
  }
  return finish([
    [
      'Sauerstoff',
      'Wie weit reicht',
      'ein Blick?',
      null,
      'L',
      'Schauen Sie auf den kleinen Kern in der Mitte. Acht Protonen verraten uns, dass wir Sauerstoff vor uns haben. Die Punkte außen zeigen, wo wir Elektronen finden könnten. Die Abstände und Größen dieser Reise sind stark gestaucht, damit der Anfang im Bild bleibt.',
      { y: 357, size: 88 },
    ],
    [
      'Molekül',
      'Ein Trio',
      'aus Atomen',
      'Zwei Wasserstoffatome teilen\nElektronen mit dem Sauerstoffatom.\nZusammen bilden sie ein\nWassermolekül.',
      'R',
      'Die beiden hellblauen Atome sind Wasserstoff. Ihre Bindungen stehen in einem Winkel von rund 104,5 Grad zueinander. Durch die gewinkelte Form und die ungleiche Ladungsverteilung hat Wasser einen positiven und einen negativen Pol.',
      { x: 932, y: 252, w: 575, size: 90 },
    ],
    [
      'Tropfen',
      'Was hält ihn',
      'zusammen?',
      'Wassermoleküle ziehen einander an.\nAn der Oberfläche wirkt diese\nAnziehung wie eine gespannte Haut.',
      'L',
      'Die leicht positiven Wasserstoffatome ziehen die leicht negativen Sauerstoffseiten anderer Moleküle an. Solche Wasserstoffbrücken wechseln ständig ihre Partner. Ein frei schwebender Tropfen strebt dadurch eine Kugelform an. Hier löst sich gerade ein Tropfen von einer Spitze.',
      { y: 275, w: 592, size: 90 },
    ],
    [
      'Erde',
      'Ein blauer',
      'Planet',
      'Wasser bedeckt rund 71\nProzent der Erdoberfläche.\nFast alles davon ist salzig.',
      'R',
      'Unser Tropfen könnte aus dem Atlantik stammen. Die blaue Fläche reicht im Bild von der amerikanischen Küste bis nach Afrika. Auf den ganzen Planeten bezogen ist dieses Wasser nur eine dünne Schicht. Woher kommt die Energie, die es verdunsten lässt?',
      { x: 937, y: 275, w: 557, size: 90 },
    ],
    [
      'Sonnensystem',
      'Acht Minuten',
      'Sonnenlicht',
      'Sonnenlicht braucht im Mittel\nacht Minuten und zwanzig\nSekunden bis zur Erde.',
      'L',
      'Über die rund 150 Millionen Kilometer von der Sonne zur Erde wäre selbst das Licht eines Blitzes mehr als acht Minuten unterwegs. Unser Bild zeigt eine Auswahl der Planeten. Die Erde ist hier stark vergrößert, damit wir unseren Tropfen wiederfinden können.',
      { y: 139, w: 536, size: 79 },
    ],
    [
      'Milchstraße',
      'Ein Stern unter',
      'Milliarden',
      'Unsere Sonne zieht mit ihren\nPlaneten um das Zentrum der\nMilchstraße. Eine Runde dauert\nüber 200 Millionen Jahre.',
      'R',
      'Folgen Sie dem hellen Band vom Zentrum nach außen. Unser Sonnensystem liegt in einem Spiralarmsegment, rund 26.000 Lichtjahre vom Zentrum entfernt. Die Ansicht von außen ist eine Rekonstruktion. Von der Erde aus sehen wir die Scheibe von innen als helles Band.',
      { x: 1004, y: 278, w: 521, size: 68 },
    ],
    [
      'Lokale Gruppe',
      'Galaxien als',
      'Nachbarn',
      'Die Milchstraße und Andromeda\ngehören zur Lokalen Gruppe.\nDie Schwerkraft hält sie und viele\nkleine Galaxien zusammen.',
      'L',
      'Das Licht unserer großen Nachbargalaxie war ungefähr zweieinhalb Millionen Jahre zu uns unterwegs. Ein Blick zu Andromeda zeigt uns daher ihre Vergangenheit. Auch diese ganze Nachbarschaft ist Teil einer viel größeren Struktur.',
      { y: 200, w: 563, size: 90 },
    ],
    [
      'Beobachtbares Universum',
      'So weit das',
      'Licht reicht',
      'Das Licht ferner Galaxien\nreist Milliarden Jahre zu uns.\nWir sehen heute, wie sie\ndamals aussahen.',
      'R',
      'Die leuchtenden Fäden stehen für das kosmische Netz aus Materie. Der Kreis markiert unseren Beobachtungshorizont, keine Wand im All. Wegen der Expansion des Raums sind die fernsten heute beobachtbaren Regionen inzwischen rund 46 Milliarden Lichtjahre entfernt. Auch der Sauerstoff vom Anfang hat eine kosmische Geschichte. Er entstand im Inneren eines Sterns.',
      { x: 993, y: 252, w: 531, size: 90 },
    ],
  ]);
}
