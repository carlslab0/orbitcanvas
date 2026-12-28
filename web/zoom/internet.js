import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq, rect } from './art-kit.js';

export function internet() {
  const ink = '#041b27',
    black = '#01141e',
    jade = '#0c7169',
    green = '#16b690',
    mint = '#84f1be',
    sea = '#2bb6bd',
    ice = '#7ce8fc',
    white = '#eafffe',
    steel = '#3e82a1',
    blue = '#13445f',
    smoke = '#193d49',
    amber = '#ffbd60',
    copper = '#f06e42',
    cream = '#fff1b7',
    lime = '#e8fd83';
  const { art, finish, rnd, pick } = create({
    id: '02',
    title: 'Wie weit reist ein Bit?',
    name: 'Vom Transistor zur digitalen Infrastruktur der Welt',
    deep: ink,
    gold: mint,
    ivory: '#fff7dd',
    body: '#dff4ef',
    glow: '#17505b',
    seed: 299,
    place: [
      [688, 92],
      [19, 114],
      [517, 152],
      [19, 124],
      [560, 31],
      [15, 30],
      [568, 167],
    ],
  });
  const bg = [-325, -239, 2270, 1360],
    sl = 0.46;
  const aura = (id, x, y, w, h, col, a = 0.42) =>
    defs(id, [col + ':' + a, col + ':0.11', col + ':0'], 'r') + el(x, y, w, h, grad(id));
  const mark = (x, y, r, k = cream) =>
    el(x, y, r * 3.2, r * 3.2, k, '', 0, 0.08) +
    el(x, y, r * 1.6, r * 1.6, k, '', 0, 0.22) +
    c(x, y, r, k) +
    c(x - 1, y - 1, r * 0.4, white);
  const lights = (d, col = ice, a = 1) => l(d, col, 13, a * 0.11) + l(d, col, 6, a * 0.32) + l(d, col, 2, a);
  const pix = (id, cols) => defs(id, cols, 'd');
  const bronze = ['#ffd384', '#a3462e', '#da6938'],
    tin = ['#9ce4f8', '#226686', '#4290a1'],
    dark = ['#1b4c68', '#082238', '#0e354e'],
    pcb = ['#17736b', '#093b37', '#0f514f'],
    neon = ['#abf9df', '#197e73', '#26b79d'],
    graphite = ['#31516b', '#102b3f', '#16485e'];
  function plane(x, y, b) {
    return g(b, 'matrix(1 ' + sl + ' -1 ' + sl + ' ' + x + ' ' + y + ')');
  }
  const pos = (x, y, u, v) => [x + u - v, y + (u + v) * sl];
  function block(x, y, w, d, h, cols = dark, key = black, line = 1.6) {
    const a = pos(x, y, 0, d),
      b = pos(x, y, w, d),
      e = pos(x, y, w, 0);
    const side = (a, b, f) =>
      p('M' + a + 'L' + b + 'v' + h + 'l' + (a[0] - b[0]) + ' ' + (a[1] - b[1]) + 'Z', f, key, line);
    return side(a, b, cols[1]) + side(b, e, cols[2]) + plane(x, y, rect(0, 0, w, d, cols[0], key, line));
  }
  function trace(d, col = cream, w = 2) {
    return l(d, col, w * 3.2, 0.15) + l(d, col, w, 0.84);
  }
  function network(i, x, y) {
    let path = '';
    for (let i = 0; i < 36; i++) {
      const h = rnd(212, 438),
        v = rnd(250, 680),
        d = 'M0 ' + h + 'H' + v + 'l' + (930 - v) + ' ' + (930 - v);
      path +=
        l(d, i % 3 === 0 ? mint : ice, i % 3 === 0 ? 1.4 : 0.9, 0.22) +
        c(v, h, rnd(1.7, 3.8), i % 4 ? ice : amber, '', 0, 0.51);
    }
    const detail =
      plane(x, y - 435, path) + g(plane(x, y - 435, path), 'translate(' + 2 * x + ' ' + 2 * y + ') rotate(180)');
    art(i, -48, 'Leiterbahnen im Gegenlicht', bg, aura('h', x, y, 625, 495, '#2ea48f', 0.37) + detail, { end: i });
  }
  network(1, 438, 417);
  {
    const origin = [384, 303];
    let substrate = block(384, 355, 346, 224, 142, ['#286a81', '#0d324b', '#165876'], ice, 1.8);
    substrate += block(...origin, 346, 224, 54, ['#268892', '#1d5469', '#226c85'], ice, 2);
    let net =
      seq(12, (i) => l('M0 ' + (9 + i * 18) + 'h346', sky(), 1.2, 0.26)) +
      seq(19, (i) => l('M' + (6 + i * 18) + ' 0v224', sky(), 1.2, 0.32));
    function sky() {
      return ice;
    }
    substrate +=
      plane(...origin, net) +
      seq(29, (i) => l('M' + (165 + i * 11.8) + ' ' + (473 + i * 11.8 * sl) + 'v82', blue, 3, 0.8));
    substrate += seq(9, (i) => {
      let y = 476 + i * 14;
      return l('M508 ' + (y + 151) + 'l222 -102', blue, 1.8, 0.72);
    });
    substrate +=
      l('M161 457L506 616L730 513', mint, 4, 0.93) +
      l('M161 464L506 623L730 520', ice, 2, 0.68) +
      g(mark(506, 616, 8, mint));
    art(1, 75, 'Kristall und leitfähiger Kanal', [103, 171, 707, 665], substrate);
    let contact = '',
      side = '';
    let channel = plane(
      ...origin,
      rect(31, 83, 292, 56, mint, '', 0, 9, 0.82) + seq(3, (i) => trace('M42 ' + (91 + i * 20) + 'H310', white, 2.1)),
    );
    for (let j = 0; j < 2; j++) {
      if (j) {
        side = contact;
        contact = '';
      }
      const u = j ? 241 : 21,
        [x, y] = pos(...origin, u, 33);
      contact +=
        block(x, y - 33, 84, 156, 34, bronze, cream, 1.5) +
        block(x + 1, y - 76, 84, 156, 45, ['#ffc570', '#9e4832', '#cf542e'], amber, 1.4);
      contact += plane(
        x + 1,
        y - 76,
        seq(9, (k) => l('M8 ' + (12 + k * 16) + 'h68', cream, 2.2, 0.88)),
      );
      contact += block(x - 15, y - 144, 53, 80, 89, ['#ffdf95', '#b64d24', '#e98235'], cream, 2.5);
    }
    channel += seq(5, (j) => mark(...pos(...origin, 116 + j * 26, 111), 7, ivoryColor()));
    function ivoryColor() {
      return cream;
    }
    art(1, 76, 'Source, Drain und Kanal', [126, 71, 620, 529], channel + side);
    art(1, 78, 'Kontakt am Drain', [335, 162, 454, 495], contact);
    const [tx, ty] = pos(...origin, 137, 20);
    let gate =
      block(tx, ty - 69, 70, 181, 64, neon, mint, 1.5) +
      block(tx, ty - 166, 70, 181, 92, ['#abffed', '#0b859f', '#0caa9d'], white, 2.6);
    gate += plane(
      tx,
      ty - 166,
      rect(6, 7, 58, 167, '#84ffe0') + seq(10, (i) => l('M11 ' + (15 + i * 16) + 'h48', white, 4, 0.67)),
    );
    gate +=
      seq(6, (i) => l('M' + (tx + 65 - i * 30) + ' ' + (ty - 122 + i * 13.8) + 'v53', mint, 2, 0.57)) +
      l('M' + (tx + 70) + ' ' + (ty - 124) + 'l-181 83', white, 4);
    gate += aura('core', 456, 307, 211, 182, mint, 0.32) + star(tx - 181, ty - 83, 24, white);
    art(1, 77, 'Das Gate des Transistors', [172, 87, 507, 494], gate);
    const flux = seq(6, (k) => {
      let tx = 452 + k * 8;
      return lights('M' + tx + ' 221V' + (145 - k * 9) + 'l-94 -43', mint, 0.6) + mark(tx, 145 - k * 9, 3.5, mint);
    });
    art(1, 78, 'Steuerspannung', [175, 10, 480, 328], flux, { end: 1 });
  }
  network(2, 1061, 452);
  {
    const x = 1018,
      y = 187,
      w = 476,
      d = 401;
    let pins = '';
    for (let j = 0; j < 14; j++) {
      let [u, v] = pos(x, y, 14 + j * 34, d + 1);
      pins += block(u, v + 64, 15, 45, 13, bronze, black);
      [u, v] = pos(x, y, w + 1, 14 + j * 27);
      pins += block(u + 2, v + 61, 48, 13, 13, bronze, black);
      [u, v] = pos(x, y - 6, 20 + j * 31, -35);
      pins += block(u + 4, v - 3, 13, 34, 11, bronze, black);
      [u, v] = pos(x, y - 6, -37, 10 + j * 27);
      pins += block(u, v, 38, 12, 11, bronze, black);
    }
    const shell =
      block(x, y + 47, w, d, 47, dark, ice, 1.5) +
      block(x, y, w, d, 49, ['#163448', '#092337', '#11324a'], steel, 2) +
      plane(
        x,
        y,
        rect(19, 19, w - 38, d - 38, '#206174', ice, 3, 7) +
          rect(29, 29, w - 58, d - 58, '#123544', mint, 1.4, 6) +
          c(13, 13, 7, amber),
      );
    art(2, 62, 'Chipgehäuse mit vergoldeten Kontakten', [508, 112, 1090, 662], pins + shell);
    const stripe = seq(11, (i) =>
      trace('M' + (53 + i * 31) + ' 28v44l68 68h' + (288 - i * 24) + 'v215', i % 3 === 0 ? ice : mint, 1.5),
    );
    let chip = plane(x, y, stripe + seq(16, (i) => c(45 + i * 24, 366, 3.6, cream)));
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 5; i++) {
        const [a, b] = pos(x, y - 16, i * 78 + 50, j * 82 + 38);
        if (j > 1 && i < 4) continue;
        chip +=
          block(a, b, 62, 69, 18, pick([tin, pcb, graphite]), black, 1.6) +
          plane(
            a,
            b,
            seq(6, (k) => trace('M8 ' + (10 + k * 9) + 'h46', k % 3 ? mint : amber, 1.2)),
          );
      }
    chip += plane(
      x,
      y,
      seq(17, (i) => l('M29 ' + (167 + i * 11) + 'H78L111 ' + (134 + i * 11), amber, 1.5, 0.75)),
    );
    art(2, 66, 'Schaltkreise auf dem Silizium', [490, 69, 1110, 715], chip);
  }
  network(3, 498, 415);
  {
    const x = 508,
      y = 174,
      w = 492,
      d = 467;
    const slab = block(x, y, w, d, 32, ['#135856', '#083938', '#0e4444'], mint, 2);
    let vias = seq(11, (j) => seq(10, (i) => c(i * 46 + 34, j * 43 + 23, 2, ice, '', 0, 0.46)));
    let lines = '';
    for (let i = 0; i < 16; i++) {
      let col = i % 3 ? mint : amber;
      lines += trace(
        'M' + (41 + i * 24) + ' 58V' + (70 + i * 11) + 'l32 32v130l-35 35v' + (124 - i * 11),
        col,
        i % 4 ? 1.7 : 3,
      );
      lines += trace('M' + (21 + i * 10) + ' 47V' + (88 + i * 20) + 'l48 48h' + (384 - i * 11), col, i % 4 ? 1.5 : 2.5);
    }
    let edge = rect(9, 8, 474, 451, 'none', mint, 2);
    for (let [a, b] of [
      [22, 22],
      [22, 444],
      [470, 22],
      [470, 444],
    ])
      edge += c(a, b, 11, amber, cream, 1) + c(a, b, 6, black);
    art(3, 53, 'Leiterplatte mit Kontaktbahnen', [5, 50, 1066, 628], slab + plane(x, y, vias + lines + edge));
    let parts = '';
    const part = (u, v, r, s, h, co) => {
      let [a, b] = pos(x, y - h, u, v);
      parts += block(a, b, r, s, h, co, black, 1.4);
      return [a, b];
    };
    for (let i = 0; i < 7; i++) {
      let [a, b] = part(40 + i * 22, 44, 12, 128, 26, tin);
      parts += plane(a, b, rect(1, 1, 7, 125, ice));
    }
    for (let i = 0; i < 3; i++) {
      let [a, b] = part(26 + i * 59, 239, 52, 61, 23, graphite);
      parts += plane(
        a,
        b,
        rect(5, 7, 42, 44, '#122535', mint, 1.4) + seq(6, (j) => l('M9 ' + (12 + j * 6) + 'h30', sea, 2)),
      );
    }
    for (let i = 0; i < 6; i++) part(198 + i * 39, 351, 26, 34, 23, bronze);
    for (let i = 0; i < 6; i++) {
      let [a, b] = pos(x, y - 26, 74 + i * 40, 331);
      parts +=
        rect(a - 12, b, 24, 34, steel, ink, 2, 2) +
        el(a, b, 12, 6, ice, white, 1.3) +
        l('M' + (a - 7) + ' ' + b + 'h14', navy(), 2);
    }
    function navy() {
      return blue;
    }
    for (let i = 0; i < 3; i++) {
      let [a, b] = part(51 + i * 103, 387, 85, 78, 59, tin);
      parts += g(
        rect(10, 9, 65, 41, black, mint, 2, 3) +
          seq(6, (j) => rect(16 + j * 9, 36, 6, 12, amber)) +
          rect(21, 3, 42, 10, black),
        'matrix(1 ' + sl + ' 0 1 ' + (a - 78) + ' ' + (b + 78 * sl) + ')',
      );
    }
    parts += plane(
      x,
      y,
      seq(14, (i) => rect(374 + i * 6, 430, 4, 36, amber)),
    );
    art(3, 55, 'Kühlrippen, Kondensatoren und Buchsen', [0, 0, 993, 686], parts);
    const path = 'M396 531L435 549L517 511L562 532';
    art(3, 79, 'Impulse entlang der Leiterbahn', [200, 429, 612, 244], lights(path, cream) + mark(435, 549, 6, cream), {
      end: 3,
    });
  }
  function vent(w, h) {
    let n = Math.floor(w / 11),
      m = Math.floor(h / 10);
    return (
      rect(0, 0, w, h, '#092635', steel, 1.3, 4) +
      seq(m, (j) => seq(n, (i) => c((j % 2 ? 7 : 4) + i * 11, 5 + j * 10, 3.8, black, blue, 0.56)))
    );
  }
  function status(x, y, o = 1) {
    return g(rect(0, 0, 39, 14, black, blue, 1, 2) + rect(3, 3, 33, 8, o === 2 ? amber : o === 1 ? mint : jade), tr(x, y));
  }
  function front(x, y, content, right = false) {
    return g(content, 'matrix(1 ' + (right ? -sl : sl) + ' 0 1 ' + x + ' ' + y + ')');
  }
  function fan(x, y, r) {
    return g(
      c(0, 0, 51, black, steel, 4) +
        c(0, 0, 49, '#0c293a', ice, 2) +
        seq(9, (i) => g(p('M-3 -8Q-29 -19 -4 -43L11 -38Q-12 -21 3 -9Z', '#5daac0'), tr(0, 0, 40 * i))) +
        c(0, 0, 15, blue, ice, 2) +
        c(0, 0, 7, mint),
      tr(x, y, 0, r / 50),
    );
  }
  function port(x, y, w = 100, h = 52) {
    return g(
      rect(0, 0, w, h, black, sea, 1.8, 2) +
        rect(8, 4, w - 16, h - 8, smoke, '#62b7c8', 1.8, 2) +
        seq(6, (i) => rect(15 + (i * (w - 27)) / 6, h - 15, 5, 10, amber)),
      tr(x, y),
    );
  }
  {
    network(4, 1046, 464);
    const x = 938,
      y = 176,
      w = 541,
      d = 449,
      h = 147;
    let hull =
      block(x, y, w, d, h, ['#297289', '#0d3247', '#123952'], ice, 2) +
      plane(x, y, rect(11, 11, w - 22, d - 22, '#1c4358', ice, 1, 11) + rect(31, 35, w - 70, d - 70, '#104052', ink, 3));
    hull += front(
      ...pos(x, y, 0, d),
      rect(11, 7, 519, 132, '#0a1f2c', steel, 2, 7) +
        seq(
          4,
          (i) =>
            rect(22 + i * 94, 18, 87, 111, blue, black, 2, 6) +
            rect(29 + i * 94, 23, 73, 56, '#103048', steel, 1, 3) +
            seq(5, (j) => rect(40 + i * 94, 28 + 9 * j, 54, 4, ink)) +
            status(34 + i * 94, 85, i === 2 ? 0 : 1) +
            rect(38 + i * 94, 109, 50, 6, steel),
        ) +
        fan(468, 72, 48) +
        seq(7, (j) => l('M413 ' + (37 + j * 11) + 'h104', black, 2, 0.81)),
    );
    const ports =
      rect(14, 9, 419, 129, '#0c2737', steel, 2, 5) +
      seq(3, (i) => fan(76 + i * 110, 74, 45)) +
      port(354, 32, 63, 38) +
      port(354, 79, 63, 38);
    hull += front(...pos(x, y, w, d), ports, true);
    art(4, 42, 'Offenes Servergehäuse mit Festplatten', [450, 74, 1102, 753], hull);
    let modules =
      block(999, 299, 58, 54, 23, tin, black, 1.8) +
      plane(999, 299, rect(8, 8, 42, 38, ink, mint, 1.3, 4)) +
      mark(996, 335, 6, cream);
    for (let i = 0; i < 5; i++) {
      const [a, b] = pos(x, y - 38, 372 + i * 29, 75);
      modules += block(a, b, 13, 135, 49, [mint, jade, green], ink, 1.7);
      modules += front(
        a + 13 - 135,
        b + 148 * sl,
        seq(5, (i) => rect(2 + i * 26, 6, 21, 30, black, ice, 0.75)) + rect(2, 38, 132, 5, amber),
        true,
      );
    }
    for (let i = 0; i < 2; i++) {
      const [a, b] = pos(x, y - 34, 367 + i * 73, 261);
      modules +=
        block(a, b, 42, 82, 39, tin, black, 2) +
        plane(
          a,
          b,
          seq(5, (i) => rect(3, 4 + i * 14, 36, 9, blue)),
        );
    }
    art(4, 48, 'Speicher und Kühlkörper', [970, 231, 476, 439], modules);
    const wire = 'M996 335C1139 209 1311 323 1288 453Q1253 537 1393 506';
    art(
      4,
      65,
      'Datenleitung zum Netzwerkanschluss',
      [937, 185, 531, 437],
      l(wire, ink, 13) + l(wire, amber, 7) + trace(wire, cream, 2) + mark(1149, 280, 8) + mark(1289, 440, 8),
    );
  }
  function trays(x, y, w, d, n, h, directed = false) {
    const f = w / 190;
    let v = block(x, y, w, d, n * h, ['#3d8496', '#0c3446', '#16485e'], steel, 2);
    v += plane(
      x,
      y,
      rect(6, 6, w - 12, d - 12, '#1b5770', ice, 1, 7) +
        seq(13, (i) => rect(15 + (i * (w - 26)) / 13, 13, 5, d * 0.47, smoke, '', 0, 2)) +
        rect(14, d * 0.64, w - 26, d * 0.23, ink, steel, 2, 2) +
        seq(6, (i) => rect(21 + i * 14, d * 0.7, 6, d * 0.1, i % 3 ? jade : mint)),
    );
    let rows = seq(n, (i) => {
      let tray =
        rect(2, 2, w - 4, h - 4, '#102b3c', steel, 1.2, 3) + rect(w * 0.1, h * 0.26, w * 0.27, h * 0.42, black, ink, 1, 3);
      tray += seq(7, (j) => rect(w * (0.43 + 0.06 * j), h * 0.3, 0.036 * w, h * 0.41, j === 1 || j === 3 ? sea : ink));
      tray += mark(w * 0.91, h * 0.47, 2.4, i % 5 ? mint : amber);
      return g(tray, tr(0, i * h));
    });
    let side = rect(5, 6, d - 12, n * h - 12, '#10364b', sea, 1);
    side +=
      seq(6, (j) => l('M19 ' + (14 + j * 6) + 'h' + (d - 39), ink, 3)) +
      l('M23 ' + (n * h - 41) + 'h' + (d - 48), blue, 3);
    v += front(...pos(x, y, 0, d), rows) + front(...pos(x, y, w, d), side, true);
    return v;
  }
  {
    const base =
      block(454, 343, 498, 414, 25, ['#105663', '#0b374c', '#0c4052'], sea, 1.8) +
      plane(
        454,
        343,
        seq(12, (i) => l('M' + (15 + i * 39) + ' 0V414', mint, 1, 0.4) + l('M0 ' + (16 + i * 35) + 'h498', mint, 1, 0.4)),
      );
    const racks =
      trays(398, 69, 178, 132, 13, 26) +
      trays(548, 53, 186, 133, 12, 30) +
      trays(696, 94, 189, 129, 12, 31) +
      trays(273, 125, 155, 134, 13, 25) +
      trays(167, 196, 157, 113, 13, 24);
    let frontpart = trays(606, 286, 337, 283, 6, 29);
    const [x, y] = pos(606, 286, 337, 283);
    frontpart += front(
      x,
      y,
      seq(
        6,
        (i) =>
          rect(13, 5 + i * 28, 258, 23, ink, steel, 1, 3) +
          seq(13, (m) => rect(18 + m * 15, 11 + i * 28, 10, 12, steel)) +
          rect(225, 11 + i * 28, 29, 8, i % 3 ? mint : amber),
      ),
      true,
    );
    let guides = '';
    for (let j = 0; j < 4; j++) {
      const d =
        'M' +
        (92 + j * 28) +
        ' ' +
        (555 + j * 13) +
        'L' +
        (275 + j * 28) +
        ' ' +
        (639 + j * 13) +
        'L' +
        (345 + j * 30) +
        ' ' +
        (608 + j * 14) +
        'L' +
        (624 + j * 30) +
        ' ' +
        (738 + j * 14) +
        'L' +
        (884 + j * 16) +
        ' ' +
        (621 + j * 10) +
        'V' +
        (532 + j * 14);
      guides += lights(d, j % 2 ? amber : mint, 0.89);
    }
    art(5, 31, 'Doppelboden und Lichtspuren', [0, 248, 1025, 614], base + guides);
    art(5, 33, 'Reihen mit Serverschränken', [0, 16, 1015, 800], racks + frontpart);
    const links = seq(4, (j) => {
      let wire =
        'M' +
        (168 + j * 122) +
        ' ' +
        (172 - j * 19) +
        'Q' +
        (70 + j * 152) +
        ' ' +
        (-17 - j * 14) +
        ' ' +
        (451 + j * 106) +
        ' ' +
        (94 + j * 28);
      return lights(wire, j % 2 ? ice : mint, 0.58) + mark(451 + j * 106, 94 + j * 28, 5, j % 2 ? ice : mint);
    });
    art(5, -41, 'Verbindungen zwischen Netzwerkgeräten', bg, aura('h', 544, 386, 714, 563, green, 0.31) + links, {
      end: 5,
    });
  }
  {
    // Enlarged optical fiber in a cutaway, exiting the building and entering the bay.
    const run = 'M1106 352C1312 243 1542 298 1431 499Q1353 642 1114 655';
    let cable =
      l(run, black, 122) +
      l(run, blue, 115) +
      l(run, '#116576', 94) +
      l(run, '#167b86', 62) +
      l(run, sea, 35) +
      l(run, ice, 10);
    for (let i = 0; i < 5; i++) {
      const [x, y, rot] = [
        [1177, 322, -19],
        [1417, 327, 35],
        [1448, 461, 108],
        [1356, 579, 148],
        [1252, 633, 164],
      ][i];
      cable += g(rect(-13, -58, 26, 116, '#123c53', ink, 3, 4) + l('M-5 -54V54', ice, 3, 0.8), tr(x, y, rot));
    }
    cable += el(1112, 655, 28, 58, ink, steel, 5);
    cable +=
      p('M1108 603L971 613L979 707L1118 706Q1148 667 1108 603Z', '#b3532c', cream, 2) +
      seq(9, (i) => l('M977 ' + (619 + i * 10) + 'L1117 ' + (611 + i * 10), i % 2 ? amber : copper, 5));
    cable +=
      el(976, 660, 29, 47, ink, amber, 4) +
      p('M977 625L856 618L846 682L980 692Q995 671 977 625Z', steel, ice, 2) +
      el(848, 649, 26, 32, '#083043', white, 3);
    cable += seq(7, (j) => {
      let a = j * 0.8;
      return el(847 + Math.cos(a) * 13, 649 + Math.sin(a) * 16, 5.2, 6.6, [ice, amber, mint][j % 3]);
    });
    art(6, 23, 'Seekabel mit Armierung und Faserkern', [726, 131, 884, 649], cable);
    const strands = seq(5, (j) => {
      const d = 'M851 ' + (643 + 4 * j) + 'C756 ' + (592 + 17 * j) + ' 758 ' + (577 + 28 * j) + ' 662 ' + (557 + 41 * j);
      return (
        l(d, black, 15) +
        l(d, [steel, amber, green, blue, copper][j], 10) +
        lights(d, [ice, cream, mint, ice, amber][j]) +
        mark(662, 557 + 41 * j, 7, [ice, cream, mint, ice, amber][j])
      );
    });
    art(6, 25, 'Licht in den Glasfasern', [581, 438, 317, 371], strands);
    let glow = aura('qq', 1013, 612, 477, 288, jade, 0.37) + aura('gl', 703, 624, 313, 184, sea, 0.56);
    glow += seq(48, (j) => {
      let x = rnd(521, 1474),
        y = rnd(510, 865);
      return l('M' + x + ' ' + y + 'h' + rnd(9, 65), ice, rnd(0.5, 2.4), rnd(0.1, 0.38));
    });
    glow += seq(18, (j) => {
      let x = rnd(576, 691),
        y = rnd(453, 775);
      return star(x, y, rnd(2, 9), j % 2 ? mint : cream);
    });
    art(6, -35, 'Glasfaserlicht im Wasser', bg, glow, { end: 6 });
  }
  function town(x, y, f = 1) {
    let skyline = '';
    for (let i = 0; i < 12; i++) {
      const h = rnd(28, 114),
        w = rnd(13, 25),
        u = i * 16,
        v = 3 * Math.cos(i);
      skyline +=
        rect(u, v - h, w, h, '#135367', ink, 2) +
        rect(u + w * 0.66, v - h, w * 0.4, h, ink) +
        seq(Math.floor(h / 13), (j) => rect(u + 3, v - h + 6 + j * 12, w * 0.37, 4, pick([amber, mint, blue])));
      if (i % 3 === 0) skyline += l('M' + (u + 0.5 * w) + ' ' + (v - h) + 'v-18', ice, 2);
    }
    skyline += p('M-16 0H224L190 14H12Z', ink, jade, 1.3);
    return g(skyline, tr(x, y, 0, f));
  }
  {
    const shore =
      'M278 142Q317 129 383 130Q490 39 606 87Q710 96 761 138Q788 196 763 273L720 324Q704 364 580 361Q513 387 473 362L367 337Q315 354 227 332Q188 335 205 285Q169 267 212 235L265 205Q245 173 278 142Z';
    const island =
      'M167 585Q205 560 268 559Q283 519 376 522L487 602Q555 656 504 690Q468 726 439 704Q374 763 304 716L245 694Q235 646 167 640Q128 594 167 585Z';
    const coast = defs('sea', ['#198697', '#105378', '#06384f', '#06384f:0'], 'r') + el(546, 446, 543, 381, grad('sea'));
    const waves = seq(185, (j) => {
      let x = rnd(112, 914),
        y = rnd(218, 689);
      return l('M' + x + ' ' + y + 'q14 5 ' + rnd(9, 53) + ' -2', pick([sea, ice, cream]), rnd(0.6, 2.1), rnd(0.1, 0.45));
    });
    const dirt =
      p(shore, '#156659', mint, 4) + p(island, '#207663', mint, 4) + g(p(island, '#2c9780'), tr(55, 103, 0, 0.84));
    let coastRoad = '';
    for (let d of [
      'M209 604Q241 650 313 654L387 687Q438 620 477 630',
      'M273 692L337 660L377 617',
      'M214 278Q295 324 370 292L454 346L507 319',
    ])
      coastRoad += l(d, ink, 10) + l(d, cream, 2) + l(d, white, 3, 0.87, 'stroke-dasharray="2 9"');
    const streets = seq(33, (i) => {
      let x = rnd(198, 466),
        y = rnd(564, 694);
      return front(x, y, rect(0, 0, rnd(5, 16), rnd(4, 14), pick([jade, green, ink, smoke])) + rect(1, 1, 2, 2, cream));
    });
    coastRoad += clip('towns', island, streets);
    const people = town(244, 276, 0.82) + town(218, 591, 0.86) + town(322, 617, 0.73) + town(246, 624, 0.51);
    const oceanLine = 'M424 439C343 399 231 371 216 448C212 524 395 465 473 513C522 544 477 581 445 587';
    const details =
      l(oceanLine, ink, 18) +
      l(oceanLine, sea, 10) +
      lights(oceanLine, mint) +
      mark(311, 413, 6) +
      mark(258, 488, 5) +
      mark(490, 564, 7);
    const ship = g(
      p('M-88 0H86L58 21H-66Z', copper, black, 2) +
        p('M-82 7H78L54 25H-63Z', blue) +
        rect(-61, -21, 48, 21, white, ink, 2, 2) +
        rect(-53, -35, 31, 16, steel, ink, 2) +
        l('M-32 -36V-56', cream, 2) +
        seq(3, (i) => rect(-9 + i * 24, -17, 22, 17, i % 2 ? mint : amber, ink, 2)) +
        l('M-94 27H98', ice, 2),
      tr(626, 590, 0, 0.87),
    );
    art(
      7,
      11,
      'Küsten, Hafen und Seekabel',
      [13, 25, 1092, 896],
      coast + waves + dirt + coastRoad + people + details + ship,
    );
    let bubbles = seq(31, () => c(rnd(522, 863), rnd(473, 721), rnd(1.3, 5.4), 'none', ice, 0.9, 0.42));
    art(
      7,
      13,
      'Meeresströmungen',
      bg,
      bubbles +
        seq(6, (i) => l('M536 ' + (645 + i * 11) + 'Q855 ' + (615 + i * 11) + ' 913 ' + (493 + i * 14), ice, 1.6, 0.41)),
    );
  }
  {
    const cx = 1057,
      cy = 445,
      R = 413;
    let globe =
      defs('earth', ['#146e83', '#105777', '#113f5f', '#092439', '#051826'], 'r') +
      aura('g', 1048, 456, 610, 585, green, 0.78) +
      c(cx, cy, R, grad('earth'), mint, 3);
    let globeGrid = seq(6, (j) => el(cx, cy, 45 + j * 63, R, 'none', ice, 1, 0.26));
    for (let j = 1; j <= 6; j++) {
      const y = cy + (j - 3.5) * 103,
        r = Math.sqrt(R * R - (y - cy) ** 2);
      globeGrid += el(cx, y, r, 43, 'none', ice, 1, 0.26);
    }
    const continents = [
      'M746 203L817 139L889 109L930 154L904 197L967 223L951 286L882 321L858 392L802 410L789 460L736 408L695 373L703 257Z',
      'M779 465L898 482L955 523L953 584L917 603L886 707L849 750L834 673L779 612L746 523Z',
      'M944 116L1023 60L1134 74L1114 145L1060 171L979 172Z',
      'M1125 244L1172 180L1237 177L1268 107L1464 192L1460 304L1417 389L1377 332L1339 358L1292 336L1274 392L1194 336L1099 331L1076 291Z',
      'M1143 379L1201 367L1254 395L1284 450L1369 490L1362 534L1322 544L1272 674L1211 700L1217 562L1153 529L1121 471Z',
      'M1362 664L1381 603L1434 577L1455 642L1411 685Z',
    ];
    let land = '';
    for (let d of continents) land += p(d, '#13776f', mint, 1.2, 0.72);
    const whitefield = seq(1800, () =>
      c(rnd(682, 1459), rnd(70, 787), rnd(0.65, 2.6), pick([cream, mint, sea]), '', 0, rnd(0.34, 0.95)),
    );
    const globeCut = 'M644 445a413 413 0 1 1 826 0a413 413 0 1 1 -826 0Z';
    globe +=
      clip('round', globeCut, globeGrid + land + clip('shore', continents.join(' '), whitefield)) +
      c(cx, cy, R + 11, 'none', ice, 1.2, 0.62) +
      c(cx, cy, R + 27, 'none', ice, 0.9, 0.35);
    art(8, -21, 'Die vernetzte Erde', [376, -146, 1415, 1292], globe);
    let routes = '';
    let nodes = [
      [741, 537],
      [927, 287],
      [1135, 251],
      [1267, 313],
      [1400, 265],
      [1448, 467],
      [1359, 610],
      [1242, 566],
      [1098, 660],
      [823, 736],
      [846, 125],
      [1028, 92],
    ];
    const arcs = [
      [0, 2, 776, 20],
      [1, 2, 1010, 103],
      [2, 4, 1266, 24],
      [3, 5, 1570, 180],
      [5, 7, 1433, 521],
      [4, 6, 1656, 393],
      [2, 6, 1259, 474],
      [1, 8, 1343, 285],
      [8, 6, 1369, 885],
      [0, 9, 605, 818],
      [9, 7, 1122, 828],
      [2, 11, 1012, 175],
      [1, 10, 810, 227],
      [11, 4, 1377, -3],
      [3, 6, 1228, 525],
      [4, 5, 1541, 395],
    ];
    for (let [a, b, x, y] of arcs) {
      const [u, v] = nodes[a],
        [w, z] = nodes[b],
        col = a % 3 ? mint : amber;
      const path = 'M' + u + ' ' + v + 'Q' + x + ' ' + y + ' ' + w + ' ' + z;
      routes += lights(path, col, 0.79) + mark((u + w + 2 * x) / 4, (v + z + 2 * y) / 4, 4, col);
    }
    for (let [x, y] of nodes) routes += mark(x, y, 8, amber) + c(x, y, 22, 'none', cream, 1.3, 0.83);
    art(8, 83, 'Lichtpunkte und beispielhafte Routen', [498, -71, 1156, 1054], routes);
  }
  return finish([
    [
      'Der Transistor',
      'Wie weit',
      'reist ein Bit?',
      null,
      'R',
      'Ein Bit kann eine Null oder eine Eins sein. In digitalen Schaltungen stehen dafür unterschiedliche Spannungsbereiche. Das grün leuchtende Gate steuert hier, ob Strom durch einen Transistor fließen kann. Von diesem winzigen Schalter aus folgen wir einer Nachricht über den Ozean.',
      { y: 340, size: 104 },
    ],
    [
      'Der Chip',
      'Schalter',
      'im Verbund',
      'Transistoren bilden zusammen\nLogikgatter. Sie verknüpfen\nBits und ermöglichen so\nBerechnungen.',
      'L',
      'Ein einzelner Schalter kann nur wenig. Mehrere Transistoren bilden beispielsweise ein UND-Gatter, das eine Eins liefert, wenn beide Eingänge auf Eins stehen. Auf einem einzigen Chip arbeiten viele solcher Schaltungen zusammen. Wir haben einen Transistor stark vergrößert, damit er im Bild erkennbar bleibt.',
      { y: 262, w: 475, size: 83, bodySize: 33.5 },
    ],
    [
      'Die Platine',
      'Wege aus',
      'Kupfer',
      'Auf der Platine verbinden\nLeiterbahnen die Chips.\nElektrische Signale tragen die\nBits von Bauteil zu Bauteil.',
      'R',
      'Auf der Leiterplatte laufen Signale zwischen Prozessor, Speicher und Netzwerkanschluss. Eine Nachricht besteht meist aus vielen Bits. Damit sie ihren Weg finden, fasst das sendende System die Daten zu Paketen zusammen und versieht sie mit Adressinformationen.',
      { x: 1029, y: 252, w: 495, size: 90 },
    ],
    [
      'Der Server',
      'Ein Paket',
      'geht auf Reisen',
      'Der Server schickt\nein Foto in vielen\nPaketen. Jedes trägt\ndie Zieladresse.',
      'L',
      'Stellen Sie sich vor, Sie rufen ein Foto auf einer Webseite ab. Der Server liefert die Bilddaten in vielen Paketen. Über seine Netzwerkkarte verlassen sie das Gerät. Welchen Weg sie am Ende nehmen, entscheiden weitere Geräte unterwegs.',
      { x: 75, y: 295, w: 403, size: 54 },
    ],
    [
      'Das Rechenzentrum',
      'Von Netz',
      'zu Netz',
      'Router lesen die Zieladresse.\nFür jedes Paket wählen sie den\nnächsten Abschnitt des Weges.',
      'R',
      'Im Rechenzentrum führen die Leitungen vieler Server zusammen. Die Router vergleichen die Zieladresse mit Einträgen in ihren Weiterleitungstabellen. Dafür müssen sie nicht jeden Schritt bis zum Empfänger kennen. Für unser Foto führt ein möglicher Weg zu einer Station an der Küste.',
      { x: 1004, y: 275, w: 521, size: 90 },
    ],
    [
      'Die Glasfaser',
      'Aus Strom',
      'wird Licht',
      'Ein Sender übersetzt\nelektrische Signale in\nLichtsignale. Feine Glasfasern\nleiten sie durch das Kabel.',
      'L',
      'Die farbigen Schichten zeigen den Aufbau eines Seekabels im Schnitt. Schutzschichten umgeben die feinen Glasfasern. Darin trägt meist unsichtbares Infrarotlicht die Information. Auf langen Strecken verstärken Geräte entlang des Kabels das optische Signal.',
      { x: 89, y: 252, w: 475, size: 90 },
    ],
    [
      'Das Seekabel',
      'Tief unter',
      'den Wellen',
      'Seekabel verbinden Kontinente.\nAm anderen Ufer gelangen\ndie Daten vom Meeresboden\nwieder ins Netz an Land.',
      'R',
      'Das Foto auf unserem Bildschirm hat womöglich einen Ozean überquert. Kabelschiffe legen dafür Leitungen zwischen den Landestationen an den Küsten. Ein Großteil des interkontinentalen Datenverkehrs läuft durch diese Fasern. Gezeigt ist eine schematische Route.',
      { x: 1015, y: 252, w: 508, size: 90 },
    ],
    [
      'Das Internet',
      'Ein Bit reist',
      'um die Welt',
      'Strom, Licht und Funk können\ndasselbe Bit übertragen.\nSein Wert bleibt erhalten, auch\nwenn das Signal wechselt.',
      'L',
      'Unsere Nachricht hat sich durch mehrere Netze bewegt. Die Wege im Bild sind Beispiele und zeigen keine konkreten Kabelverläufe. Bis zum Bildschirm kann das letzte Stück auch über WLAN führen. Am Ende setzt das empfangende Gerät die Bilddaten wieder zusammen. Wir erkennen das Foto, obwohl kein einziges Elektron den ganzen Weg zurückgelegt hat.',
      { x: 90, y: 260, w: 486, size: 83 },
    ],
  ]);
}
