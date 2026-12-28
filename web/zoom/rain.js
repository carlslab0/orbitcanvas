import { parseDeck } from '../core/model.js';
import { objectsInStop } from '../core/animation.js';
import { N, svg, g, tr, p, l, el, c, star, defs, grad, clip, seq, rad, texture } from './art-kit.js';

// The original water story uses its own framing and hand-tuned lighting.
export function rain() {
  const { rnd, pick, dust } = texture(637);
  const W = [0, 317, 535, 896, 1450, 2350, 3740, 6000, 9600],
    place = [null, [10, 277], [620, 17], [2, 5], [585, 252], [0, 279], [13, 141], [580, 210], [0, 0]];
  const sx = [0],
    sy = [0],
    K = W.map((w) => w / 1600);
  sx[8] = sy[8] = 0;
  for (let i = 7; i > 0; i--) {
    sx[i] = sx[i + 1] + place[i][0] * K[i + 1];
    sy[i] = sy[i + 1] + place[i][1] * K[i + 1];
  }
  const wh = (i, x, y, w, h) => ({ x: N(sx[i] + x * K[i]), y: N(sy[i] + y * K[i]), w: N(w * K[i]), h: N(h * K[i]) });
  const ink = '#082832',
    deep = '#061f2c',
    ivory = '#fff4d8',
    gold = '#ffd07e',
    sun = '#ff9a57',
    ice = '#abf3e7',
    foam = '#e5ffec',
    aqua = '#49d9d4',
    copper = '#e9814e',
    mint = '#8fcec1';
  let parts = [];
  function add(i, z, box, ob, logic = {}) {
    const it = { id: ob.id, ...wh(i, ...box), ...ob };
    if (logic.caption || ['erde', 'wurzel'].includes(ob.id)) it.opacity = 0;
    parts.push({ i, z, it, logic });
    return it;
  }
  function art(i, z, id, title, box, body, logic = {}, options = {}) {
    if (['bergwald', 'tannen'].includes(id)) {
      body = clip('hang', 'M-158 269 Q-131 604 228 629 Q584 832 1092 699 Q1647 607 1779 394 L1810 42 H-183Z', body);
    }
    if (['gebirge', 'fluss'].includes(id)) {
      body = clip(
        'ufer',
        'M-140 230L1750 50V1594H93 Q32 909 288 883 C618 850 297 831 134 824 Q-47 829 -61 774 Q90 700 14 643 Q-102 610 -50 564 L-144 451Z',
        body,
      );
    }
    if (id === 'buche' || id === 'wurzel') ((box = [box[0] + 65, box[1], box[2], box[3]]), (body = g(body, tr(65, 0))));
    let src = 'data:image/svg+xml;base64,' + btoa(svg(box, body));
    return add(i, z, box, { type: 'image', id, text: title, layerName: title, src, ...options }, logic);
  }
  function only(i, z, id, title, box, body) {
    return art(i, z, id, title, box, body, { only: i }, { opacity: 0, locked: true });
  }
  const round = (cx, cy, r, color, str = gold, w = 1) => c(cx, cy, r, color, str, w);
  const shell = (d, co1, co2) => p(d, co1, co2, 2);
  const dash = (d, w = 3, col = ice, gap = 12, a = 1) => l(d, col, w, a, 'stroke-dasharray="0.1 ' + gap + '"');
  const spark = (x, y, r = 5) =>
    c(x, y, r * 1.9, aqua, '', 1, 0.15) + c(x, y, r, foam) + c(x - r * 0.16, y - r * 0.18, 0.55 * r, ice);
  const wind = (d, thick = 2, alpha = 1) =>
    l(d, '#60d9db', thick, alpha * 0.45) + dash(d, thick * 1.5, foam, thick * 6, alpha);
  const bird = (x, y, r, a, col = ivory) =>
    g(p('M-25 -5 Q-11 -7 0 2 Q11 -8 26 -6 Q8 -3 0 8 Q-8 -2 -25 -5Z', col), tr(x, y, a, r));
  function fleck(x, y, r, color, rot = 0) {
    return g(p('M-1 0Q0 -0.5 1 0 Q0 .55 -1 0', color), tr(x, y, rot, r));
  }
  // One unbroken night-blue canvas. The solid paper covers Orbit's editing paths.
  add(8, -100, [-260, -262, 2120, 1424], {
    type: 'shape',
    id: 'nacht',
    color: deep,
    locked: true,
    layerName: 'Mitternachtsblau',
  });
  // A single guard-cell pair, the opening preserved on the full leaf.
  {
    let x = 1110,
      y = 426,
      R = 250;
    let b =
      defs('k', ['#0b3840', '#125356', '#123d45'], 'r') + defs('guard', ['#f9df84', '#9ac764', '#30996e', '#137b6f'], 'd');
    b += c(0, 0, R, grad('k'), '#082f37', 12);
    const cells = [];
    for (let i = 0; i < 16; i++) {
      const t = i * 22.5;
      let r = rnd(118, 160);
      cells.push(
        g(
          p(
            'M-25 -' + r + 'Q-75 -181 -48 -255 L48 -255 Q15 -198 30 -156 Q0 -135 -25 -' + r + 'Z',
            pick(['#216458', '#237365', '#175656', '#237162', '#275e53']),
            '#41806a',
            2,
          ) +
            seq(5, (j) =>
              el(
                rnd(-22, 18),
                rnd(-240, -185),
                rnd(3, 6),
                rnd(1.7, 3),
                pick(['#76ad78', '#163f45', '#438973']),
                '',
                1,
                0.7,
              ),
            ),
          tr(0, 0, t),
        ),
      );
    }
    b += g(cells.join(''), ' ', 0.84);
    b += c(0, 0, 254, 'none', gold, 2.1) + c(0, 0, 259, 'none', gold, 1, 0.48);
    b += seq(88, (i) =>
      g(l('M0 -267v' + (i % 11 ? 3 : 12), gold, i % 11 ? 1.3 : 2, i % 11 ? 0.5 : 1), tr(0, 0, (360 * i) / 88)),
    );
    let guard = p(
      'M-8 -148 C-10 -110 -61 -93 -57 -10 C-54 76 1 107 -3 147 C-9 186 -75 184 -119 122 C-178 36 -164 -91 -95 -151 Q-19 -208 -8 -148',
      grad('guard'),
      '#cfdb7d',
      3,
    );
    guard += seq(17, (i) => {
      let t = rad(-68 + 8.5 * i),
        x = -53 * Math.cos(t),
        y = 146 * Math.sin(t);
      return l(
        'M' + x + ' ' + y + ' Q' + (x - 22) + ' ' + y * 1.05 + ' ' + -140 * Math.cos(t) + ' ' + y * 1.22,
        '#235a48',
        1.8,
        0.7,
      );
    });
    guard += seq(22, (i) => {
      let t = rad(-66 + 6.3 * i);
      return el(
        -rnd(92, 126) * Math.cos(t),
        159 * Math.sin(t),
        rnd(5, 11),
        rnd(3, 5.5),
        '#174c40',
        '#f7e28e',
        0.7,
        0.78,
        'rotate(' + rnd(-80, 80) + ' ' + -108 * Math.cos(t) + ' ' + 159 * Math.sin(t) + ')',
      );
    });
    guard += l('M-21 -146C-114 -49 -74 72 -17 143', '#f8e696', 5, 0.92);
    b += g(
      el(0, 0, 89, 158, '#041c29') +
        guard +
        g(guard, 'scale(-1 -1)') +
        el(0, 0, 28, 95, '#0d535f') +
        el(-3, 4, 21, 76, '#071f2d'),
      'rotate(24)',
    );
    let j = defs('glow', ['#52d7b6:0.21', '#52d7b6:0'], 'r') + el(x, y, 409, 406, grad('glow')) + g(b, tr(x, y));
    j += l('M822 497A300 300 0 0 1 1157 133M1409 373A300 300 0 0 1 1066 724', gold, 1.3, 0.9);
    j += star(837, 306, 13) + star(1274, 668, 13) + star(1410, 412, 9);
    art(1, 98, 'spaltoeffnung', 'Blattpore mit zwei bohnenförmigen Schließzellen', [680, 0, 860, 860], j);
    let dots = '';
    for (let i = 0; i < 17; i++) {
      let t = i / 16;
      dots += spark(1110 + Math.sin(t * 7) * 55 + 95 * t, 438 - 390 * t, 3 + 6 * Math.sin(i * 12) ** 2);
    }
    dots += wind('M1110 434 C1250 316 1026 224 1255 36', 1.8, 0.85);
    art(1, 100, 'feuchte', 'Wasserdampf tritt aus der Spaltöffnung aus', [1000, -22, 300, 550], dots);
  }
  // A leaf with a visibly branching vein network, drawn in local botanical coordinates.
  function leaf(len, w, colors, sgn = 1, detail = 8) {
    let blade =
      'M0 0 C' +
      len * 0.24 +
      ' ' +
      -w * 0.86 +
      ' ' +
      len * 0.64 +
      ' ' +
      -w * 0.41 +
      ' ' +
      len +
      ' 0 C' +
      len * 0.68 +
      ' ' +
      w * 0.41 +
      ' ' +
      len * 0.31 +
      ' ' +
      w * 0.82 +
      ' 0 0Z';
    let upper =
      'M0 0 C' +
      len * 0.24 +
      ' ' +
      -w * 0.86 +
      ' ' +
      len * 0.64 +
      ' ' +
      -w * 0.41 +
      ' ' +
      len +
      ' 0 Q' +
      len * 0.54 +
      ' ' +
      w * 0.055 +
      ' 0 0Z';
    let d = p(blade, colors[0]) + p(upper, colors[1]);
    let veins = '';
    for (let i = 0; i < detail; i++) {
      let t = (i + 1) / (detail + 2),
        base = len * (t - 0.055);
      for (let side of [-1, 1]) {
        let a = t * len + (side < 0 ? -len * 0.04 : 0);
        let h = side * w * (0.21 + 0.34 * Math.sin(Math.PI * t));
        let dd =
          'M' +
          (a - len * 0.055) +
          ' ' +
          w * 0.02 * Math.sin(t * Math.PI) +
          ' Q' +
          (a + len * 0.072) +
          ' ' +
          h * 0.1 +
          ' ' +
          (a + len * 0.18) +
          ' ' +
          h;
        veins += l(dd, colors[2], Math.max(w * 0.005, 1), 0.83);
        if (detail > 9)
          for (let k = 0; k < 4; k++)
            veins += l(
              'M' +
                (a + len * (0.005 + 0.037 * k)) +
                ' ' +
                h * (0.09 + 0.13 * k) +
                ' l ' +
                len * (0.067 + 0.012 * k) +
                ' ' +
                h * 0.08,
              colors[2],
              1.3,
              0.35,
            );
      }
    }
    const id = 'n' + Math.floor(rnd(1, 1e8));
    d += clip(id, blade, veins);
    d += p(
      'M0 ' +
        -w * 0.017 +
        ' Q' +
        len * 0.54 +
        ' ' +
        w * 0.049 +
        ' ' +
        len +
        ' 0 Q' +
        len * 0.5 +
        ' ' +
        w * 0.062 +
        ' 0 ' +
        w * 0.018 +
        'Z',
      colors[2],
    );
    return d;
  }
  {
    const a =
      defs('botan', ['#447a54', '#146057', '#084347'], 'd') +
      defs('botan2', ['#a4bf5b', '#578d54', '#196452'], 'd') +
      g(leaf(936, 578, [grad('botan'), grad('botan2'), '#b4d578'], 1, 14), tr(827, 733, -138));
    let b = l('M887 785Q820 704 653 599', '#96a55d', 15) + l('M875 783Q820 704 653 599', '#d2cf7c', 3) + a;
    art(2, 89, 'blatt', 'Ein Blatt mit fein verzweigten Leitbündeln', [45, 17, 898, 810], b);
    let y =
      wind('M733 320 C776 252 673 212 748 146 Q807 101 803 63', 3.3, 0.8) +
      l('M721 353 C812 238 697 232 774 150', ice, 1.5, 0.7);
    y += spark(734, 192, 6) + spark(772, 123, 5) + star(792, 158, 13) + star(682, 141, 7);
    art(2, 99, 'hauch', 'Feuchtigkeit steigt vom Blatt auf', [470, 16, 417, 386], y);
  }
  const pal = [
    ['#197162', '#4b9357', '#b2cb6b'],
    ['#0b524e', '#278363', '#77b368'],
    ['#073a42', '#126052', '#5e9659'],
    ['#d5613d', '#ec9943', '#ffce68'],
    ['#4d8c50', '#90b555', '#e5d77b'],
    ['#156056', '#418963', '#bed879'],
  ];
  const sprig = (x, y, r, s, co) => g(leaf(215, 92, pal[co]), tr(x, y, r, s));
  {
    let wood =
      defs('bark', ['#b7793e', '#724535', '#402f30'], 'v') +
      p(
        'M1137 904 Q1191 850 1163 752 Q1141 698 1070 645 Q1023 605 1004 531 C942 488 943 411 787 386 Q705 377 697 352Q745 364 802 362 Q953 363 1019 467 C1038 489 1059 428 1145 432 Q1116 432 1077 486 C1106 565 1317 540 1229 921 Q1185 880 1137 904Z',
        grad('bark'),
      );
    wood +=
      l('M1224 905Q1244 671 1130 612 C961 568 1070 394 800 373', '#dd9c57', 4) +
      l('M1184 891Q1237 691 1100 624Q1042 598 1013 511', '#f7a950', 2, 0.47);
    wood +=
      p('M1127 620Q1315 482 1494 460Q1332 486 1187 663Z', '#935634') +
      p('M1358 498 Q1339 431 1195 433 Q1317 389 1388 488Z', '#9a643f') +
      l('M1155 430 Q1122 441 1076 494', '#be8f48', 8);
    wood += sprig(795, 368, -174, 0.59, 3) + sprig(776, 370, -127, 0.56, 1) + sprig(822, 381, 140, 0.57, 0);
    wood += sprig(1333, 510, -51, 1.14, 0) + sprig(1412, 475, -44, 0.88, 4) + sprig(1437, 472, 18, 0.91, 1);
    wood += sprig(1118, 633, 131, 1.1, 2) + sprig(1104, 610, 166, 0.79, 4) + sprig(1118, 630, 115, 0.83, 0);
    art(3, 79, 'ast', 'Ein Buchenast mit grünen und kupferfarbenen Blättern', [503, 67, 1192, 978], wood);
    let stream =
      l('M1180 898Q1238 704 1116 626 Q1039 588 1044 519 Q1049 445 1155 451', '#0f5660', 16) +
      wind('M1180 898Q1238 704 1116 626 Q1039 588 1044 519 Q1049 445 1155 451', 5, 0.92);
    stream += spark(1199, 803, 7) + spark(1149, 651, 6) + spark(1046, 508, 6);
    stream +=
      g(p('M-16 -11L6 0 -16 11 -9 0Z', ice), tr(1114, 458, -18)) +
      g(p('M-16 -11L6 0 -16 11 -9 0Z', ice), tr(1185, 701, -115));
    art(3, 88, 'saft', 'Wasser fließt im Holz bis ins Blatt', [956, 406, 576, 525], stream);
    // Robin in profile with a distinctive orange breast, patterned primaries and ink feet.
    let b = l('M-28 55L-21 94L-39 99 M-22 94L-12 104 M7 51L14 95L-6 101 M14 94L26 104', '#301f25', 4);
    b += p('M26 20L177 -29 169 -10 106 21 169 4 Q111 42 46 66Z', '#12323b') + l('M52 31L148 -7', '#9aa374', 3);
    b += p('M-94 -24C-76 -118 3 -90 31 -48 Q59 -11 122 -1Q77 85 -12 79Q-95 76 -94 -24', '#f5e1ab');
    b += p('M-97 -32 Q-78 -114 -9 -78 C37 -56 37 -17 121 0 Q57 52 -7 43 Q-47 20 -97 -32', '#283c3a');
    b += p('M-98 -33Q-79 -73 -34 -55C-5 -43 -3 -12 -15 5 Q-40 41 -10 65 Q-101 55 -98 -33', '#ee633a');
    b += p('M-100 -30Q-77 -67 -52 -55 C-110 -13 -50 37 -35 53Q-104 37 -100 -30', '#ffb74d');
    b += p('M-94 -33L-129 -25 -94 -21Z', '#fbd384') + c(-65, -37, 10, '#092335', gold, 2.4) + c(-67, -40, 2.8, '#fff');
    b += p('M-14 -24Q16 -54 54 -19 Q75 -1 119 1Q50 56 -11 15Q-29 -2 -14 -24', '#607055');
    for (let i = 0; i < 5; i++)
      b += l('M' + (-7 + i * 10) + ' ' + (9 - i * 6) + ' q23 21 ' + (68 - i * 3) + ' ' + (14 - i * 4), '#162e34', 3, 0.88);
    b += l('M-10 -25Q6 -29 40 -10 M-16 -13 Q-1 -8 19 -6', '#f3c676', 3) + fleck(-6, 51, 13, '#b99568', 12);
    art(3, 83, 'rotkehlchen', 'Ein Rotkehlchen auf dem Zweig', [1150, 123, 371, 354], g(b, tr(1303, 329, -9, 1.03)));
  }
  function canopy(cx, cy, rx, ry, col, high, detail = 22) {
    let a = el(cx, cy, rx * 0.83, ry * 0.87, col);
    for (let i = 0; i < detail; i++) {
      const t = rad((i * 360) / detail),
        x = cx + Math.cos(t) * rx * 0.73,
        y = cy + Math.sin(t) * ry * 0.72;
      a += el(x, y, rnd(0.19, 0.37) * rx, rnd(0.21, 0.36) * ry, col);
    }
    a += seq((detail * 1.6) | 0, () => {
      let t = rnd(0, 6.28),
        d = rnd(0.32, 0.98);
      return fleck(cx + Math.cos(t) * d * rx, cy + Math.sin(t) * d * ry, rnd(4, 13), high, rnd(-86, 47));
    });
    return a;
  }
  function fractal(x, y, angle, length, w, d, co, highlight, up = false) {
    let nx = x + length * Math.cos(angle),
      ny = y + length * Math.sin(angle);
    let a = angle + rnd(-0.3, 0.3),
      ex = x + Math.cos(a) * length * 0.56,
      ey = y + Math.sin(a) * length * 0.56;
    let v = l('M' + x + ' ' + y + 'Q' + ex + ' ' + ey + ' ' + nx + ' ' + ny, co, w);
    v += l(
      'M' + (x - w * 0.2) + ' ' + (y - w * 0.19) + ' Q' + (ex - w * 0.21) + ' ' + (ey - w * 0.23) + ' ' + nx + ' ' + ny,
      highlight,
      w * 0.14,
      0.83,
    );
    if (d > 0) {
      let a1 = angle + rnd(-0.73, 0.73),
        a2 = angle + rnd(-0.97, 0.97);
      let fix = (a) => (up ? Math.max(-3.06, Math.min(-0.075, a)) : Math.min(Math.PI - 0.08, Math.max(a, 0.08)));
      v += fractal(nx, ny, fix(a1), length * rnd(0.51, 0.78), w * 0.52, d - 1, co, highlight, up);
      v += fractal(nx, ny, fix(a2), length * rnd(0.53, 0.8), w * 0.57, d - 1, co, highlight, up);
    }
    return v;
  }
  {
    let b = '';
    for (let [x, y, rx, ry] of [
      [489, 302, 306, 141],
      [677, 228, 203, 177],
      [335, 266, 155, 134],
      [471, 171, 161, 131],
      [237, 363, 111, 86],
      [850, 344, 117, 127],
      [523, 374, 223, 105],
    ]) {
      b += canopy(
        x,
        y,
        rx,
        ry,
        ...pick([
          ['#094244', '#3f8761'],
          ['#0e5c4d', '#5f9a5c'],
          ['#164e47', '#408961'],
        ]),
      );
    }
    art(4, 43, 'baumkrone', 'Die mächtige Krone einer Buche', [70, -10, 958, 555], b);
    let twigs = '';
    for (let i = 0; i < 9; i++) {
      let a = rad(-165 + i * 17);
      twigs += fractal(638, 455, a, rnd(111, 160), rnd(13, 25), 4, '#835139', '#eb9d53', true);
    }
    twigs += p(
      'M504 612 C593 585 624 516 596 453 C572 405 478 385 407 365 Q563 385 612 422 Q574 345 595 295 Q586 375 642 417 Q668 377 719 367 Q661 414 686 474 Q696 582 780 609 Q641 591 504 612',
      '#784632',
    );
    twigs += p('M613 602 Q681 523 637 445 Q608 405 592 388 Q663 432 664 492 Q665 577 719 605Z', '#bd7540');
    twigs += l('M720 374Q692 377 661 465', '#8b5135', 45) + l('M720 395Q695 376 655 451', '#e39a55', 6);
    twigs += l('M543 595Q629 548 615 473 M646 524Q653 575 593 598 M663 504Q689 559 680 576', '#ffb355', 3, 0.83);
    art(4, 52, 'buche', 'Der Stamm verzweigt sich in kräftige Äste', [109, 2, 914, 650], twigs);
    b = '';
    for (let [x, y, rx, ry] of [
      [281, 284, 138, 88],
      [423, 315, 120, 67],
      [455, 197, 124, 102],
      [333, 166, 91, 65],
      [567, 300, 85, 76],
      [643, 158, 113, 80],
      [741, 208, 108, 76],
      [839, 279, 80, 74],
      [842, 363, 100, 58],
      [215, 349, 112, 54],
    ]) {
      b += canopy(
        x,
        y,
        rx,
        ry,
        ...pick([
          ['#28724d', '#8caf58'],
          ['#348451', '#b0c461'],
          ['#478f53', '#dae166'],
          ['#186457', '#78aa61'],
        ]),
        17,
      );
    }
    art(4, 56, 'laub', 'Sonnenlicht auf den Blattbüscheln der Baumkrone', [42, 34, 950, 435], b);
    let soil =
      defs('boden', ['#312e2b', '#192933', '#0d2b37']) +
      p('M-220 615 Q148 623 277 603 Q427 583 615 598 Q766 591 828 600 Q1248 567 1880 633V1330H-220Z', grad('boden'));
    for (let i = 0; i < 17; i++)
      soil += l('M-110 ' + (635 + i * 21) + 'q249 -22 434 -6t405 4t451 2t660 17', '#937655', 1, 0.21);
    soil += dust(680, -130, 619, 1840, 434, ['#a27543', '#92613d', '#bda261'], 0.6, 2.2);
    soil += l('M-200 615Q160 624 277 603 Q427 583 615 598Q766 591 828 600 Q1248 567 1730 628', '#d1ac6b', 3);
    for (let i = 0; i < 100; i++) {
      let x = rnd(0, 1280);
      soil += g(
        p('M0 0q1 -15 -10 -23Q2 -17 3 0 Q7 -19 20 -15Q10 -15 6 0Z', pick(['#3e7954', '#8d9f51', '#cf9b46'])),
        tr(x, 597 + Math.pow(x - 640, 2) * 0.000061, rnd(-30, 20), rnd(0.24, 1.22)),
      );
    }
    art(4, 46, 'erde', 'Humusschicht und Bodenkörner unter der Buche', [-192, 530, 2048, 700], soil);
    let roots = '';
    for (let i = 0; i < 10; i++)
      roots += fractal(631, 598, rad(8 + i * 18), rnd(79, 142), rnd(9, 18), 4, '#9b623f', '#e9a563');
    roots +=
      l('M457 739Q566 660 623 627Q654 606 667 556', '#114750', 10) + wind('M457 739Q566 660 623 627Q654 606 667 556', 3.3);
    roots +=
      spark(501, 709, 6) +
      spark(646, 601, 6) +
      spark(664, 566, 5) +
      g(p('M-12 7L0 -14 12 7 0 2Z', ice), tr(658, 582, 21, 0.78));
    for (let j = 0; j < 68; j++) {
      let x = rnd(197, 1103),
        y = rnd(664, 859);
      roots += el(x, y, rnd(1, 6), rnd(1.6, 3), pick([aqua, '#177381', ice]), '', 1, 0.85);
    }
    art(4, 86, 'wurzel', 'Feine Wurzeln und der Weg des Bodenwassers in den Baum', [142, 345, 1040, 556], roots);
  }
  function pine(x, y, h, col, side) {
    let w = h * rnd(0.145, 0.245);
    let shape = 'M0 0';
    for (let i = 1; i <= 9; i++)
      shape += 'L' + (-w * i) / 9 + ' ' + h * (i * 0.088 + 0.07) + 'L' + (-w * i) / 14 + ' ' + h * (i * 0.088 + 0.055);
    shape += 'L0 ' + h * 0.88 + 'Z';
    return g(
      l('M0 ' + h + 'V' + h * 0.1, col, h * 0.052) +
        p(shape, col) +
        g(p(shape, side), 'scale(-1 1)') +
        l('M0 ' + h * 0.18 + 'v' + h * 0.62, side, h * 0.012, 0.6),
      tr(x, y - h, rnd(-5, 5)),
    );
  }
  function stand(x1, x2, count, y, h, col, lit) {
    let v = '';
    for (let j = 0; j < count; j++) {
      let x = rnd(x1, x2);
      v += pine(x, y(x), h * rnd(0.53, 1.3), col, lit);
    }
    return v;
  }
  function wires(x, y, k, dir = 1) {
    let b = '';
    for (let i = -1; i <= 1; i++)
      b += l(
        'M' + i * 22 + ' 0 C' + (106 + i * 33) + ' -101 ' + (-129 + i * 35) + ' -150 ' + i * 36 + ' -253',
        i === 0 ? ice : '#73d5c7',
        i === 0 ? 3 : 1.55,
        i === 0 ? 0.85 : 0.6,
      );
    b += g(p('M-16 7L4 -17 12 12 2 3Z', ice), tr(0, -253, 34, 0.78)) + spark(28, -73, 5) + spark(-44, -180, 4);
    return g(b, tr(x, y, 0, k) + ' scale(' + dir + ' 1)');
  }
  {
    let b =
      defs('valley', ['#216272', '#559490', '#86aa72']) +
      p('M-400 500 Q-140 350 314 492 Q619 618 935 459 Q1342 244 1970 432V1030H-400Z', grad('valley'));
    const ridge = (x) => 553 - 132 * Math.cos((x - 1492) * 0.0042);
    b += stand(-218, 1738, 140, ridge, 86, '#216866', '#2c7366');
    b += p('M-213 519 Q297 410 585 576Q833 667 1052 540Q1484 320 1800 497V994H-213Z', '#194d52');
    b += stand(-70, 1800, 88, (x) => ridge(x) + 66, 116, '#0e4549', '#125955');
    b += p('M-160 645Q285 429 665 650 Q1185 747 1410 508 Q1640 385 1850 556V955H-160Z', '#0a4040');
    art(5, 34, 'bergwald', 'Hintereinanderliegende, dicht bewaldete Hänge', [-160, 142, 2010, 866], b);
    let wood = '';
    for (let [x, y, h] of [
      [37, 667, 310],
      [208, 698, 230],
      [330, 644, 215],
      [487, 693, 129],
      [754, 677, 265],
      [866, 671, 335],
      [1406, 650, 397],
      [1360, 668, 266],
      [1518, 597, 428],
      [1684, 702, 422],
      [1556, 651, 336],
      [659, 732, 264],
    ]) {
      wood += pine(x, y, h, '#092f36', '#176157');
      wood += pine(x + 38, y + 24, h * 0.73, '#0d4540', '#20704d');
    }
    wood += p('M-61 640Q312 540 559 679Q903 778 1233 669 Q1420 555 1813 594 V940H-68Z', '#0a3037');
    art(5, 38, 'tannen', 'Tannen säumen die Lichtung', [-54, 85, 1831, 880], wood);
    let fore = p('M-210 614Q290 480 479 625Q720 756 959 624 Q1122 650 1376 586 T1911 496V1203H-210Z', '#144345');
    fore += p('M-210 703Q438 589 824 686Q1104 602 1412 663L1900 692V987H-210Z', '#0a3037');
    for (let [x, y, h] of [
      [196, 820, 180],
      [354, 790, 232],
      [485, 794, 214],
      [698, 828, 333],
      [620, 785, 288],
      [1474, 800, 285],
      [1540, 818, 244],
      [1597, 807, 357],
      [26, 746, 227],
      [1342, 855, 286],
      [1433, 831, 302],
    ]) {
      fore += pine(x, y, h, '#051f2b', '#103739');
    }
    fore += p('M-110 709 Q151 630 445 692 Q590 739 804 754 Q1201 832 1453 675 Q1574 615 1752 677V1030H-110Z', '#061f2b');
    for (let i = 0; i < 60; i++) {
      let x = rnd(15, 1590);
      fore += fleck(x, 786 + rnd(-14, 62), rnd(4, 17), '#245251', rnd(-28, 14));
    }
    only(5, 42, 'waldrand', 'Dunkle Fichten am Rand der Lichtung', [-100, 379, 1810, 651], fore);
    let v = '';
    for (let [x, y, s, d] of [
      [853, 338, 0.83, -1],
      [970, 375, 1.05, 1],
      [1084, 351, 1.17, 1],
      [1220, 353, 0.86, -1],
      [1361, 267, 0.68, 1],
      [1481, 193, 0.63, 1],
    ])
      v += wires(x, y, s, d);
    v += dust(107, 824, 125, 647, 226, [ice, foam, aqua], 0.7, 3.8);
    art(5, 72, 'aufwind', 'Feuchte Luft steigt über den Baumkronen auf', [712, 18, 866, 412], v);
    let flock = bird(650, 225, 1.05, -10) + bird(720, 184, 0.74, 12) + bird(698, 268, 0.51, 20) + bird(780, 203, 0.38, 15);
    art(5, 66, 'flug', 'Ein kleiner Vogelschwarm über den Bäumen', [530, 131, 282, 159], flock, {}, { opacity: 0 });
  }
  // Cloud banks. The arcs running along their lower edge echo the rings of the pore.
  function cloud(x, y, s, bright = 1) {
    let d =
      'M-316 18 Q-314 -34 -246 -32 Q-236 -96 -153 -84 C-142 -211 50 -216 91 -118 Q193 -141 211 -52 Q289 -61 304 6 Q345 3 364 24 C165 65 -253 56 -316 18';
    let v = defs('mist', ['#ffdf94', '#ffeac1', '#8acabb', '#347b80']) + p(d, grad('mist'), ivory, 2.4);
    v += clip(
      'c12',
      d,
      p(
        'M-315 17Q-257 -29 -212 2Q-170 -77 -74 -55 Q-65 -122 22 -127 Q117 -121 137 -43 Q244 -64 245 5 Q289 -29 368 27L290 89H-297Z',
        '#89c3b9',
      ) +
        p('M-278 23 Q-224 -13 -148 3Q-146 -26 -53 -34Q6 -129 130 -25 Q227 -24 243 17 Q315 6 385 23V57H-328Z', '#498b96') +
        p('M-306 37Q-189 -9 -99 19Q-54 -12 -3 -12Q37 -54 105 -15Q165 -36 195 7 Q286 9 353 35V60H-310Z', '#23637b') +
        seq(14, (j) =>
          l(
            'M' + rnd(-278, -55) + ' ' + (j * 6 - 44) + ' Q-92 ' + (j * 5 - 31) + ' ' + rnd(64, 320) + ' ' + (j * 5 - 31),
            foam,
            1,
            0.26,
          ),
        ),
    );
    v += l(
      'M-296 0Q-272 -27 -236 -20 Q-216 -88 -141 -71 C-119 -190 40 -189 81 -110 M93 -101 Q169 -114 191 -59',
      '#fff9da',
      3,
    );
    v +=
      l('M-353 32Q-75 63 319 36 M-260 52H193 M-172 65H-63', ice, 2, 0.8) +
      l('M-182 -89Q-161 -201 10 -200 M97 -143 Q183 -162 217 -101', gold, 1.6, 0.65);
    return g(v, tr(x, y, 0, s), bright);
  }
  {
    let b = cloud(455, 359, 1.03);
    let ground =
      defs('halt', ['#1a6965', '#124456', '#061f2c']) +
      p(
        'M-240 691 Q15 655 161 636 Q325 718 677 666 Q835 544 945 586 Q1236 663 1422 538 Q1651 430 1852 534V1377H-240Z',
        grad('halt'),
      );
    ground += p('M-240 709 Q-13 664 161 723 Q449 831 708 724 Q1004 629 1124 694 Q1468 772 1861 572V1130H-240Z', '#0a3440');
    ground += p('M-240 757 Q139 678 378 814 Q763 935 1156 747 Q1390 614 1851 728V1334H-240Z', '#082633');
    only(6, 29, 'vorberge', 'Vorgebirge am Waldrand', [-230, 477, 2052, 817], ground);
    art(6, 56, 'wolke', 'Eine vom Sonnenlicht gesäumte Quellwolke', [53, 103, 822, 368], b);
    let v = '';
    for (let i = 0; i < 49; i++) v += c(rnd(262, 606), rnd(402, 498), rnd(1.7, 5.7), ice, '', 0, rnd(0.48, 0.98));
    v += spark(309, 427, 4) + spark(413, 436, 5) + spark(535, 461, 6) + star(281, 483, 9);
    art(6, 57, 'nebel', 'Winzige Wassertröpfchen unter der Wolke', [193, 387, 538, 150], v);
    let w =
      l('M57 281Q90 253 185 265 M206 134Q297 110 348 119 M741 208Q825 225 853 251 M77 320H127', mint, 2) +
      bird(686, 126, 0.81, 4) +
      bird(754, 149, 0.4, 14);
    art(6, 57, 'boee', 'Feine Windlinien und zwei Vögel vor der Wolke', [35, 87, 846, 267], w);
  }
  function range(x, y, w, h, body, snow, shade) {
    let outline = 'M-0.61 0L-0.28 -0.5 -0.22 -0.47 -0.05 -0.88 0 -1 0.076 -0.84 0.13 -0.8 0.28 -0.49 0.31 -0.53 0.61 0Z';
    let s = p(outline, body);
    s += p('M0 -1L0.076 -0.84 0.13 -0.8 0.28 -0.49 0.31 -0.53 0.61 0 -0.13 0 0.012 -0.38 -0.05 -0.56 0.028 -0.75Z', shade);
    s += p(
      'M0 -1L0.076 -0.84 0.13 -0.8 0.19 -0.67 0.103 -0.72 0.08 -0.65 0.019 -0.815 -0.022 -0.653 -0.046 -0.747 -0.134 -0.586 -0.10 -0.75 -0.05 -0.88Z',
      snow,
    );
    s += seq(10, (i) =>
      l(
        'M' + (-0.06 - i * 0.012) + ' ' + (-0.64 + i * 0.022) + 'l' + (-0.04 - i * 0.012) + ' ' + (0.27 + i * 0.019),
        snow,
        0.002,
        0.45,
      ),
    );
    return g(s, 'translate(' + x + ' ' + y + ') scale(' + w + ' ' + h + ')');
  }
  {
    let b =
      range(1431, 712, 965, 512, '#336278', '#87adb3', '#17435a') +
      range(1170, 691, 874, 402, '#416e84', '#94b6ae', '#1a5063') +
      range(906, 655, 759, 453, '#609095', '#ffebbb', '#24566a') +
      range(675, 662, 607, 331, '#588883', '#f8dfac', '#265d68');
    b += p('M-164 588 Q70 455 310 528 Q740 680 999 554 Q1407 390 1760 475V1073H-164Z', '#164656');
    b += stand(634, 1744, 173, (x) => 584 + 78 * Math.sin(x / 265), 56, '#1b5360', '#1b5360');
    b += p('M368 690Q632 642 837 588 Q1388 452 1781 651V1057H368Z', '#32756c');
    b += p('M-86 692Q403 588 688 674Q1035 818 1765 511 V1018H-86Z', '#1b584e');
    art(7, 22, 'gebirge', 'Hohe Gipfel und geschwungene Hänge des Tals', [-82, 158, 1832, 790], b);
    let down = cloud(725, 332, 0.72);
    art(7, 34, 'regenwolke', 'Über dem Bergkamm verdichten sich die Wolken', [471, 162, 560, 270], down);
    let rain = '';
    for (let j = 0; j < 68; j++) {
      let x = rnd(557, 921),
        y = rnd(360, 552);
      rain += l(
        'M' + x + ' ' + y + 'l-10 ' + rnd(16, 54),
        pick([foam, '#a1f2e7', '#86cece']),
        rnd(0.8, 2.4),
        rnd(0.4, 0.96),
      );
    }
    rain += seq(15, () => spark(rnd(580, 905), rnd(395, 555), rnd(1.5, 3.9)));
    art(7, 54, 'regen', 'Regen fällt an den bewaldeten Berghang', [500, 349, 483, 287], rain);
    let river = defs('river', ['#529c93', '#b2e3bf', '#62c2bc', '#2c8e9d']);
    river += p('M-191 600 Q194 620 362 683 Q634 691 977 621 Q1180 576 1608 564L1739 1050H-191Z', '#527d4d');
    river += p('M-90 687 Q431 599 659 644 Q838 672 1130 615 Q1312 561 1699 626V1034H-90Z', '#85a052');
    river += p('M-184 686Q165 625 530 674 Q959 777 1342 648Q1490 609 1730 648V936H-184Z', '#245d4a');
    const path =
      'M853 568 C742 601 1101 564 996 603S674 633 856 665 Q1366 710 751 754 C484 776 450 810 -84 852L-155 740 Q394 761 704 728 Q1217 701 837 675 C578 636 860 629 980 596 Q1033 580 833 583 Q799 579 853 568';
    river += p(path, grad('river'), '#dbd99a', 2.4);
    for (let j = 0; j < 29; j++)
      river += l('M' + rnd(1, 600) + ' ' + rnd(750, 775) + 'h' + rnd(12, 75), ivory, rnd(0.8, 2.2), 0.59);
    river += p('M-72 882Q298 777 654 809Q1116 857 1521 712 Q1802 671 1850 732V1490H-72Z', '#0e3940');
    river += stand(1138, 1800, 48, (x) => 836 - (x - 1150) * 0.22, 118, '#0d3437', '#1b4e43');
    for (let i = 0; i < 18; i++) river += pine(rnd(507, 698), rnd(695, 722), rnd(55, 122), '#0a3b3a', '#25624e');
    art(7, 69, 'fluss', 'Der Bach windet sich durch Wiesen und Wälder bis zur Küste', [-100, 535, 1820, 896], river);
    let town = '';
    for (let [x, y, s] of [
      [1072, 658, 0.91],
      [1125, 647, 1.12],
      [1149, 668, 0.74],
      [1185, 654, 0.85],
      [1091, 684, 0.73],
      [1213, 658, 0.87],
      [1043, 664, 0.67],
    ]) {
      town += g(
        p('M-16 0V-24L-1 -38 17 -24V0Z', '#ffe3a2') +
          p('M17 0V-22L37 -24V-3Z', '#b6834d') +
          p('M-24 -20L-1 -41 18 -22H42L20 -43 -1 -43Z', '#da6038') +
          p('M-4 0V-14H4V0Z', '#654036') +
          c(0, -23, 2, '#733a2e') +
          l('M27 -15v3', ivory, 4),
        tr(x, y, 0, s),
      );
    }
    town += l('M1124 615V575', '#ffe5ab', 16) + p('M1110 577L1125 538 1138 577Z', '#aa4231') + c(1124, 584, 4, '#0d4947');
    art(7, 75, 'dorf', 'Ein Dorf am Flussufer zwischen Wald und Berg', [847, 389, 437, 348], town);
  }
  {
    let b =
      defs('sky', ['#051a2b', '#092c40', '#144859', '#3c8287', '#ffb676']) + p('M-1100 -860H2900V670H-1100Z', grad('sky'));
    b +=
      defs(
        'aurora',
        ['#ffc86b:d', '#e48647:0.22', '#ebaa56:0'].map((x) => x.replace(':d', ':0.66')),
        'r',
      ) + el(433, 587, 753, 486, grad('aurora'));
    b +=
      dust(390, -190, -180, 2230, 693, [gold, ivory, '#a8c6b4'], 0.45, 1.48) +
      seq(29, () => star(rnd(30, 1590), rnd(-67, 365), rnd(2, 7)));
    art(8, 0, 'himmel', 'Ein weiter Himmel im goldenen Abendlicht', [-260, -262, 2120, 931], b);
    let a = defs('sun', ['#ffdd8a', '#ff8a4c']) + c(402, 564, 116, grad('sun'));
    for (let i = 0; i < 4; i++) {
      a += c(402, 564, 132 + i * 14, 'none', '#ffe497', 1.8 - i * 0.3, 0.85 - i * 0.13);
    }
    a += seq(70, (i) => g(l('M0 -187v-' + rnd(8, 31), gold, i % 3 ? 1 : 2, 0.48), tr(402, 564, i * 5.14)));
    art(8, 10, 'sonne', 'Die Sonne über dem Meer', [115, 282, 557, 442], a);
    let water = defs('salz', ['#2d8e93', '#115770', '#0a354c', '#071e2a']) + p('M-811 564H2748V1368H-811Z', grad('salz'));
    water += l('M-357 566H822', gold, 4);
    for (let i = 0; i < 390; i++) {
      let y = rnd(569, 1050),
        x = rnd(-180, 1300);
      water += l(
        'M' + x + ' ' + y + 'h' + rnd(6, 89),
        pick(['#76c9bb', '#499bad', '#0a3348']),
        rnd(0.72, 2.4),
        rnd(0.22, 0.62),
      );
    }
    for (let i = 0; i < 80; i++) {
      let y = rnd(565, 887),
        x = rnd(347, 420) + rnd(-0.11, 0.1) * (y - 565);
      water += l(
        'M' + x + ' ' + y + 'h' + rnd(6, 78),
        pick([gold, sun, ivory]),
        rnd(1.3, 4),
        rnd(0.36, 0.79) * (1 - 0.002 * (y - 571)),
      );
    }
    water += p('M-366 477Q-57 472 66 532L204 564H-366Z', '#13394b');
    water += l('M116 662Q202 689 324 675 M140 692Q201 708 311 690 M191 722Q226 732 266 722', ice, 2, 0.75);
    water +=
      p('M168 633L245 633 232 647H192Z', deep) + p('M206 625V554L174 625Z', ivory) + p('M212 623V568L241 623Z', sun);
    art(8, 17, 'meer', 'Salzwasser, das Licht der Sonne und ein kleines Segelboot', [-260, 430, 2120, 732], water);
    let coast = p(
      'M615 533 Q690 536 750 560 L1750 539 L1844 1265 L714 1288 Q517 1049 746 927 Q854 791 677 752 Q527 732 541 690 Q607 648 528 602 Q479 565 615 533Z',
      '#137174',
      ice,
      7,
    );
    coast += p(
      'M682 535L2050 565 V1286H739 Q663 942 799 890 Q955 763 698 740 Q562 726 570 684 Q631 642 549 595Q494 559 682 535Z',
      '#c7ba79',
    );
    coast += p(
      'M700 535L1890 553V1272H772 Q650 1090 859 876 Q993 726 686 718 Q610 720 607 682 Q673 623 553 586 Q505 566 700 535Z',
      '#0a4142',
    );
    coast += stand(549, 698, 25, (x) => 562 - (x - 549) * 0.18, 54, '#0e4044', '#155351');
    coast += l('M486 642Q586 666 556 709Q534 739 600 765 M516 645Q604 669 579 706Q552 740 679 773', mint, 2);
    art(8, 20, 'kueste', 'Die Küstenlinie verbindet das Meer mit dem Flusstal', [390, 170, 1470, 992], coast);
    let air = '';
    for (let i = 0; i < 3; i++)
      air += l(
        'M' +
          (493 + i * 23) +
          ' 592 C' +
          (430 + 35 * i) +
          ' 353 ' +
          (753 + 15 * i) +
          ' 315 ' +
          (750 + 36 * i) +
          ' 200 C' +
          (781 + 29 * i) +
          ' 89 ' +
          (1083 + i * 12) +
          ' 88 ' +
          (1173 - i * 28) +
          ' 280',
        i === 1 ? ivory : ice,
        i === 1 ? 3.4 : 1.55,
        0.76,
      );
    air += p('M1140 266L1149 295 1121 279 1137 278Z', ivory) + wind('M566 551Q582 484 668 422', 3);
    air += bird(942, 241, 0.87, 13) + bird(992, 200, 0.55, -14) + bird(1031, 224, 0.54, 7);
    air += star(730, 165, 11) + star(915, 101, 6) + star(1047, 160, 8);
    art(8, 30, 'passat', 'Der Wind trägt Feuchtigkeit vom Meer weit ins Land', [408, 12, 847, 677], air);
  }

  // Subtle atmospheric perspective behind the illustration at each magnification.
  for (let i = 1; i <= 7; i++) {
    const xx = [0, 1115, 479, 1140, 542, 1140, 436, 445][i],
      yy = [0, 419, 404, 420, 310, 377, 440, 441][i];
    const iz = [0, 93, 85, 76, 41, 31, 21, 20.5][i];
    let sky =
      defs('tiefe', [i === 1 ? '#19575a' : '#164b57', '#09323f', '#061f2c', '#051c29'], 'r') +
      p('M-850 -840H2350V1630H-850Z', deep) +
      el(xx, yy, 1359, 999, grad('tiefe'));
    sky += dust(188, -200, -60, 2120, 1050, ['#f2cd84', '#6fa992', '#7ce1d2'], 0.55, 1.64);
    if (i === 1 || i === 2 || i === 3) {
      for (let k = 0; k < 8; k++) {
        let x = xx + (k - 4) * 12;
        sky += el(
          x,
          yy,
          433 + 7 * k,
          448 + 17 * k,
          'none',
          '#549991',
          1,
          k % 3 ? 0.18 : 0.34,
          'rotate(-32 ' + x + ' ' + yy + ')',
        );
      }
      sky += seq(17, (k) => star(rnd(30, 1530), rnd(61, 856), rnd(2, 7), pick([gold, ivory, '#a8e7c7'])));
    }
    if (i === 7) {
      sky =
        defs('sommer', ['#092333', '#134051', '#559797', '#f6ba72']) +
        p('M-850 -840H2350V1630H-850Z', deep) +
        p('M-850 -190H2350V772H-850Z', grad('sommer')) +
        p('M-850 439 Q-190 482 46 578 Q582 641 1123 579L2169 677V1446H-850Z', '#17594f') +
        dust(115, -160, -30, 2180, 380);
    }
    if (i === 4 || i === 5 || i === 6 || i === 7) {
      sky +=
        defs('glimmer', ['#e4bc6b:0.50', '#5caca5:0.42', '#165366:0.43', '#166175:0'], 'r') +
        el(xx, 598, 1473, 467, grad('glimmer')) +
        seq(14, (k) => star(rnd(70, 1540), rnd(64, 220), rnd(1.5, 5)));
    }
    if (i === 7) {
      sky +=
        defs('bucht', ['#346e70', '#185367', '#092634']) +
        p('M-775 555 H1389V1100H-775Z', grad('bucht')) +
        l('M-505 558H444', mint, 2, 0.8) +
        seq(75, () => l('M' + rnd(-329, 250) + ' ' + rnd(556, 972) + ' h' + rnd(8, 63), pick([foam, mint]), 0.94, 0.37));
    }
    only(i, iz, 'dunst-' + i, 'Atmosphäre ' + i, [-384, -336, 2368, 1572], sky);
  }

  // Ferns mark the exact spot where the original tree stands above the valley.
  {
    let ground = el(1015, 628, 163, 14, '#0e3836') + el(1011, 623, 112, 7, '#102d31');
    ground += l('M901 629Q1046 623 1114 630M963 638h56M1102 637h26', '#70a36c', 1.85);
    for (let [x, y, size] of [
      [908, 625, 1.1],
      [930, 631, 0.85],
      [1091, 627, 0.85],
      [1129, 626, 1.17],
      [1171, 628, 1.01],
      [957, 628, 0.58],
      [875, 621, 0.66],
      [1077, 632, 0.48],
    ]) {
      ground += g(
        seq(5, (j) =>
          g(
            p('M0 0 Q-10 -25 0 -43 Q11 -24 0 0', pick(['#9ca848', '#5e993d', '#42824b', '#e2a249'])) +
              l('M0 0V-28', '#ffe28c', 0.85),
            tr(0, 0, (j - 2) * 31, rnd(0.5, 1.08)),
          ),
        ),
        tr(x, y, 0, size),
      );
    }
    art(5, 87, 'lichtung', 'Farne am Stamm der Buche', [820, 528, 402, 161], ground, {}, { opacity: 0 });
  }
  // Presenter narration and live, editable text on the same free layer.
  const panels = [
    null,
    [
      'Die Blattpore',
      'Wo beginnt',
      'der Regen?',
      null,
      190,
      307,
      109,
      663,
      'Wo würden Sie nach dem Anfang eines Regenschauers suchen? Schauen wir einmal auf die Unterseite eines einzigen Blattes. Die beiden grünen Zellen umschließen eine winzige Öffnung. Die hellen Punkte stehen für Wasserdampf, den wir mit bloßem Auge gar nicht sehen.',
    ],
    [
      'Das Blatt',
      'Ein Blatt',
      'gibt Wasser ab',
      'Im Blatt verdunstet Wasser.\nDurch winzige Poren gelangt es\nals Dampf in die Luft.',
      890,
      230,
      81,
      663,
      'Diese Öffnungen heißen Spaltöffnungen. Durch sie gelangt Kohlendioxid für die Fotosynthese ins Blatt. Gleichzeitig entweicht Wasserdampf. Die beiden Schließzellen können die Öffnung verengen. Bei Trockenheit spart der Baum so Wasser. Doch woher kommt der Nachschub?',
    ],
    [
      'Der Zweig',
      'Wasser steigt',
      'im Holz',
      'Verdunstung erzeugt einen Sog.\nEr zieht Wasser durch feine\nRöhren im Holz nach oben.',
      168,
      257,
      81,
      579,
      'Folgen Sie der hellen Spur vom Blatt zurück in den Ast. In den Leitgefäßen hängen die Wasserteilchen aneinander. Zieht das Blatt am oberen Ende, bewegt sich Wasser aus tieferen Teilen des Baumes nach. Der Baum braucht dafür keine Pumpe wie unser Herz.',
    ],
    [
      'Die Wurzeln',
      'Unter',
      'der Erde',
      'Feine Wurzeln nehmen Wasser\naus dem Boden auf. Es steigt\nbis in die Baumkrone.',
      1042,
      180,
      83,
      539,
      'In den kleinen Zwischenräumen der Erde bleibt nach einem Regen Wasser zurück. Feine Wurzeln und ihre Wurzelhaare nehmen es auf. Dieses Wasser versorgt über Stamm und Zweige selbst die höchsten Blätter. Verfolgen Sie die helle Linie einmal von unten bis zum Rotkehlchen.',
    ],
    [
      'Der Wald',
      'Millionen',
      'von Blättern',
      'Die Luft über dem Wald wird\nfeuchter. Die Verdunstung kühlt\nzugleich die Blätter.',
      159,
      155,
      83,
      626,
      'Jetzt sehen wir denselben Baum in einer Lichtung. Überall im Wald geschieht das Gleiche. Zum Verdunsten braucht das Wasser Energie. Diese Wärme wird der Umgebung entzogen. Auch deshalb fühlen sich belaubte Wälder an warmen Tagen oft kühl an.',
    ],
    [
      'Die Wolke',
      'Eine Wolke',
      'entsteht',
      'Steigt feuchte Luft auf, kühlt sie ab.\nWasserdampf kann an winzigen\nTeilchen kondensieren. Zusammen\nbilden die Tröpfchen eine Wolke.',
      974,
      206,
      82,
      592,
      'Der Wasserdampf selbst ist unsichtbar. Wenn feuchte Luft aufsteigt, dehnt sie sich aus und kühlt ab. Bei ausreichender Feuchte kondensiert das Wasser an kleinen Partikeln in der Luft. Erst die unzähligen flüssigen Tröpfchen streuen so viel Licht, dass wir die Wolke sehen.',
    ],
    [
      'Der Regen',
      'Es regnet',
      'im Tal',
      'Wolkentröpfchen stoßen\nzusammen und wachsen. Sind\nsie schwer genug, fallen sie\nals Regen ins Tal.',
      1024,
      146,
      78,
      539,
      'In einer warmen Wolke können größere Tropfen kleinere einsammeln. Irgendwann reicht der Aufwind nicht mehr aus, sie zu tragen. Ein Teil des Regens versickert im Waldboden. Ein anderer Teil fließt über Bäche und Flüsse aus dem Tal. Wohin führt der Fluss?',
    ],
    [
      'Der Wasserkreislauf',
      'Der Regen hat',
      'viele Quellen.',
      'Wind trägt feuchte Meeresluft ins Tal.\nAuch unser Blatt kann zum nächsten\nRegenschauer beitragen.',
      140,
      106,
      74,
      649,
      'Folgen Sie dem Fluss bis zum Meer. Die Sonne liefert Energie für die Verdunstung, der Wind bringt die Feuchtigkeit zurück übers Land. Im Wald kommt Wasserdampf aus Blättern hinzu. Das Wasser eines Schauers kann also von weit her kommen und zugleich hier im Tal schon einmal durch ein Blatt geflossen sein. In einem Kreislauf gibt es keinen einzigen Anfang.',
    ],
  ];
  const bodySizes = [0, 0, 35.6, 33, 32, 33, 31, 31.5, 32];
  for (let i = 1; i <= 8; i++) {
    const [label, a, b, body, x, y, f, width] = panels[i];
    // Soft side light in the selected region keeps the lettering clear of surrounding details.
    const right = x > 800;
    let shade = defs('m', ['#041c28:0.91', '#041c28:0.84', '#06232f:0.68', '#062330:0.28', '#062330:0'], 'r');
    const half = [0, 700, 501, 532, 527, 572, 558, 557, 592][i];
    const vx = right ? 1241 : 382,
      vy = y + (body ? 151 : 113);
    shade += el(vx, vy, half, i === 8 ? 270 : i === 7 ? 401 : 465, grad('m'));
    if (i >= 5)
      only(i, 109, 'licht-' + i, 'Leselicht am Motiv ' + label, [vx - half - 15, vy - 500, 2 * half + 30, 1000], shade);
    let tx = (line, sub, yy, size, col, italic = false, copy = false) => {
      const h = size * (copy ? 1.34 * line.split('\n').length + 0.24 : 1.29);
      add(
        i,
        121,
        [x, yy, width, h],
        {
          type: 'text',
          id: 'wort-' + i + '-' + sub,
          layerName: label + ' · ' + line.split('\n')[0],
          text: line,
          fontFamily: copy ? 'Arial' : 'Georgia',
          weight: copy ? 400 : 400,
          align: 'left',
          italic,
          color: col,
          fontSize: N(size * K[i]),
          lineHeight: copy ? 1.32 : 1.12,
        },
        { caption: i },
      );
    };
    tx(a, 'titel', y, f, ivory);
    tx(b, 'ton', y + f * 0.985, f, gold, true);
    if (body) tx(body, 'text', y + f * 2.39, bodySizes[i], '#daf2e9', false, true);
    const ly = y - 37,
      deco =
        l('M' + x + ' ' + ly + 'h66', gold, 2.5) +
        star(x + 82, ly, 10, ivory) +
        l('M' + (x + 99) + ' ' + ly + 'h25', gold, 1.3);
    art(i, 120, 'zeichen-' + i, 'Windrose bei ' + label, [x - 4, ly - 14, 142, 32], deco, { caption: i });
  }

  // The coastline fades at the outer canvas boundary on very wide displays.
  {
    let v =
      defs('rechts', [deep + ':0', deep + ':0.55', deep, deep], 'h') +
      defs('links', [deep, deep, deep + ':0.55', deep + ':0'], 'h') +
      defs('oben', [deep, deep + ':0.68', deep + ':0']) +
      defs('unten', [deep + ':0', deep + ':0.88', deep]);
    v +=
      p('M-296 -382H24V1280H-296Z', grad('links')) +
      p('M1480 -381H1722V1340H1578Z', grad('rechts')) +
      p('M-302 -233H1979V45H-302Z', grad('oben')) +
      p('M-311 822H1974V1080H-311Z', grad('unten')) +
      p('M-414 1079H1970V1300H-414Z', deep);
    art(8, 106, 'rand', 'Übergang zum Nachthimmel', [-327, -260, 2220, 1460], v, {}, { locked: true });
  }
  parts.sort((a, b) => a.z - b.z);
  const frame = { free: true, id: 'flusslandschaft', title: 'Vom Blatt bis ans Meer', items: parts.map((x) => x.it) };
  let deck = {
    title: 'Wo beginnt der Regen?',
    version: 8,
    omitCanvasOverview: true,
    frames: [frame],
    story: [],
    connections: [],
    backdrop: { kind: 'solid', color: deep, ink: 'light' },
  };
  for (let i = 1; i <= 8; i++) {
    const [left, top, width] = [
      null,
      [203, 90, 1280],
      [126, 74, 1337],
      [157, 54, 1338],
      [98, 36.5, 1390],
      [139, 66, 1365],
      [85, 53, 1414],
      [64, 46, 1435],
      [103, 50, 1421],
    ][i];
    const rect = wh(i, left, top, width, (width * 9) / 16);
    let stop = {
      type: 'stop',
      id: 'halt-' + i,
      title: panels[i][0],
      notes: panels[i][8],
      target: { type: 'region', fit: true, rect },
      transition: { duration: [0, 1400, 2250, 1980, 2200, 2100, 2060, 2130, 2600][i], easing: 'smooth', bend: 0 },
      poses: [],
      effects: [],
      visibility: [],
    };
    const inclusions = new Set(objectsInStop(deck, stop).map((z) => z.item.id));
    for (const { it, logic, z, i: k } of parts) {
      if (!inclusions.has(it.id)) continue;
      let amount;
      if (logic.only === i) amount = 100;
      if (logic.caption && logic.caption === i) amount = 100;
      if (logic.caption && logic.caption !== i) amount = 0;
      if (!logic.only && !logic.caption && k > i && z > 0) amount = 0;
      if (it.id === 'erde' && i === 4) amount = 100;
      if (it.id === 'wurzel' && i === 4) amount = 100;
      if (it.id === 'erde' && i >= 5) amount = 0;
      if (it.id === 'wurzel' && i >= 5) amount = 0;
      if (it.id === 'waldrand' && i >= 6) amount = 0;
      if (it.id === 'himmel' && i < 7) amount = 0;
      if (it.id === 'himmel' && i === 7) amount = 0;
      if (it.id === 'aufwind' && i >= 7) amount = 54;
      if (it.id === 'aufwind' && i === 6) amount = 69;
      if (it.id === 'lichtung' && i >= 5) amount = 100;
      if (it.id === 'flug' && i >= 5) amount = 100;
      if (amount !== undefined) stop.poses.push({ itemId: it.id, opacity: amount });
    }
    deck.story.push(stop);
  }
  return parseDeck(JSON.stringify(deck));
}
