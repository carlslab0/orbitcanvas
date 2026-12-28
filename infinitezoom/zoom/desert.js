import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq } from './art-kit.js';

export function desert() {
  const ink = '#20192f',
    light = '#fff5ce',
    citrus = '#ffd07e',
    sand = '#f2a854',
    red = '#aa4341',
    rose = '#ec7959',
    aqua = '#8edfd8',
    soft = '#fcdfb7';
  const { art, finish, rnd, pick, dust } = create({
    id: '04',
    title: 'Was macht eine Wüste?',
    name: 'Vom Sandkorn zur Wüste',
    deep: ink,
    gold: citrus,
    ivory: light,
    body: '#ffe5d4',
    place: [
      [14, 245],
      [540, 220],
      [35, 120],
      [523, 210],
      [30, 278],
      [455, 232],
      [550, 71],
    ],
  });
  const bg = [-450, -270, 2500, 1490];
  const dot = (d, col = light, w = 3, space = 11, op = 0.9) => l(d, col, w, op, 'stroke-dasharray="0.2 ' + space + '"');
  const halo = (x, y, r, col, id) => defs(id, [col + ':0.55', col + ':0.15', col + ':0'], 'r') + c(x, y, r, grad(id));
  function pebble(x, y, r, theta = 0, col = citrus, shadow = '#b04847') {
    return g(
      p('M-28 0L-16 -23 -2 -32 22 -21 29 6 22 17 4 26 -20 17Z', col) +
        p('M-28 0L-10 8 11 1 22 -21 29 6 22 17 4 26 -20 17Z', shadow, '', 1, 0.67) +
        p('M-28 0L-16 -23 -2 -32 12 -23 -10 -12Z', light, '', 1, 0.82),
      tr(x, y, theta, r / 30),
    );
  }
  function grainCloud(n, x, y, w, h, r = 8) {
    return seq(n, () =>
      pebble(rnd(x, x + w), rnd(y, y + h), rnd(1, r), rnd(-90, 90), pick([citrus, sand, light, '#f99367'])),
    );
  }
  function tracks(d, y0, num, col = light, spacing = 7) {
    return seq(num, (i) => g(l(d, col, Math.max(1, 2.1 - 0.09 * i), 0.32 - i * 0.015), tr(0, y0 + spacing * i)));
  }
  // 1 An inclusion floating in the crystal
  {
    let b =
      defs('schliff', ['#fffae9', '#ffdf9a', '#fbad62', '#ab595c', '#81425d'], 'd') +
      defs('schatten', ['#bb5254', '#522f4b'], 'd');
    const outline =
      'M-245 -39Q-199 -195 -149 -204L-49 -233 Q-24 -243 13 -228L151 -163Q193 -145 198 -113L233 16Q243 55 215 82L95 211Q70 228 33 218L-57 211 Q-126 207 -150 174L-223 91Q-257 40 -245 -39Z';
    b += p(outline, grad('schliff'), light, 3);
    b += p(
      'M-244 -37L-111 27 -69 160 60 136 162 47 229 30 221 76 90 205 36 218 -76 209 -151 169 -233 64Z',
      grad('schatten'),
      'none',
      1,
      0.67,
    );
    b +=
      p('M-242 -38L-132 -166 -11 -195 -113 26Z', light, '', 1, 0.75) +
      p('M-113 26L56 -48 152 -159 188 -110 165 44 57 138 -70 160Z', '#ffde93', '', 1, 0.61);
    b +=
      p('M-112 24L-7 -196 56 -48Z', '#ffc570') +
      p('M57 -47L-5 -196 147 -160Z', light, '', 1, 0.68) +
      p('M56 -48L163 47 60 135Z', soft) +
      p('M-233 55 L-69 160 -143 163Z', citrus);
    b += l(
      'M-241 -39L-112 24 -7 -196 152 -161 56 -48 -112 24 -68 161 59 136 161 44 57 -48 59 136 M-146 -200L-8 -196 6 -227 M-10 -195L58 -45 M161 47L194 -113 M-244 -40L-132 -166 -11 -195',
      light,
      3,
      0.8,
    );
    b += clip(
      'gr',
      outline,
      dust(350, -250, -233, 490, 470, [light, '#fa8843', '#aa4745'], 0.4, 2.9) +
        seq(53, () => {
          let x = rnd(-247, 242),
            y = rnd(-234, 215);
          return l('M' + x + ' ' + y + 'l' + rnd(8, 81) + ' -39', pick([light, red]), rnd(0.42, 2), 0.24);
        }),
    );
    b += l('M15 117L-9 99 6 58 -12 47 -22 55 -27 37 M-9 99L-46 85 -23 78 -22 55 M6 58L14 56 33 35', red, 2.7, 0.7);
    b += star(-124, -135, 27, light) + star(-91, -148, 12, light) + star(157, 49, 21, light);
    art(1, 80, 'Ein abgerundetes Quarzkorn mit feinen Rissen', [800, 100, 620, 655], g(b, tr(1115, 430, -11)));
    let r = halo(1115, 430, 515, '#ef7542', 'licht');
    r +=
      seq(3, (i) => c(1115, 430, 300 + 15 * i, 'none', citrus, 1.3, 0.32)) +
      seq(72, (i) => g(l('M0 -330v' + (i % 6 ? 6 : 14), light, 1.8, 0.62), tr(1115, 430, i * 5)));
    r += dust(100, 789, 102, 689, 700, [sand, light], 0.8, 3.8) + star(1435, 348, 12, light) + star(880, 648, 16, citrus);
    art(1, 70, 'Licht im Quarz', [588, -100, 1070, 1080], r, { end: 1 });
  }
  // 2 A block separating along fissures
  {
    const shape =
      'M31 571L114 394 116 280 169 239 223 162 372 122 473 178 502 268 480 315 535 339 521 417 559 450 493 564 348 606 334 652 153 676 47 628Z';
    let b = defs('fels', ['#ffab69', '#c3574e', '#843651', '#593048'], 'd') + p(shape, grad('fels'));
    let rash = seq(56, (i) => {
      let y = 106 + i * 11;
      return l('M-50 ' + y + 'q242 50 381 -36t386 -96', pick([sand, ink, '#f36b4f', light]), rnd(0.5, 5), rnd(0.13, 0.5));
    });
    b += clip('schicht', shape, rash + dust(300, 10, 106, 586, 573, [ink, light], 0.7, 3.5));
    b += p('M34 571L114 394 116 280 170 239 224 162 372 122 312 195 223 222 208 337 184 362 157 437Z', '#ffb46e');
    b += p(
      'M484 217L396 244 354 444 162 650 337 630 371 570 486 514 558 451 518 421 540 338 482 312 503 269Z',
      '#46273e',
      '',
      1,
      0.72,
    );
    b +=
      p('M222 163L372 122 472 179 407 207 309 182Z', citrus) +
      p('M123 281L168 242 222 162 202 268 155 304Z', light, '', 1, 0.79);
    b += l(
      'M254 158L285 216 234 286 284 313 273 362 374 378 357 444 422 526 M285 215L383 201 398 246 348 264 383 325 465 294 481 318 M231 286L180 294 147 356 103 418 M273 366L194 421 236 496 218 541 128 582',
      ink,
      8,
      0.95,
    );
    b += l(
      'M262 165L292 215 245 284 291 311 278 357 M376 380L364 439 M192 425 L228 497 213 536 M143 352L182 289 228 282 M383 331L460 302',
      soft,
      3,
      0.77,
    );
    b +=
      pebble(353, 618, 72, 33, rose) +
      pebble(404, 557, 46, 22, sand) +
      pebble(475, 570, 45, -29, rose) +
      pebble(160, 644, 24, -15, sand) +
      pebble(121, 675, 47, -62, rose);
    b +=
      grainCloud(90, 110, 656, 670, 44, 13) +
      grainCloud(35, 398, 599, 380, 54, 24) +
      grainCloud(34, 570, 265, 186, 98, 12);
    art(2, 65, 'Bruchkanten und Verwitterungsspuren', [7, 85, 805, 669], b, { end: 3 });
    art(
      2,
      50,
      'Ein Hauch von Gesteinsstaub',
      [-14, 187, 864, 588],
      dust(195, 114, 249, 682, 453, [light, citrus], 0.6, 2.6) + l('M55 719 Q225 672 376 705 T822 669', rose, 1.8, 0.7),
      { end: 3 },
    );
  }
  // 3 Saltation
  {
    let b = '';
    for (let i = 0; i < 4; i++) {
      let x = 1015 + i * 81,
        y = 603 + i * 10;
      let d = 'M' + x + ' ' + y + 'q165 -306 286 3q100 -184 169 5q69 -131 148 15';
      b += dot(d, light, 4, 14, 0.9 - i * 0.13) + l(d, citrus, 1.2, 0.63);
      b += pebble(x + 130, y - 150, rnd(12, 21), 32) + pebble(x + 285 + 86, y - 86, 9, 66);
    }
    b += grainCloud(165, 930, 571, 773, 78, 11) + grainCloud(65, 1183, 498, 479, 111, 8);
    b +=
      l('M762 297 C928 167 1315 241 1409 210 C1515 172 1424 126 1404 168', citrus, 3, 0.86) +
      p('M1404 186L1397 159 1411 161Z', citrus);
    b +=
      tracks('M848 300 C1093 211 1357 301 1542 230', 0, 4, light, 11) +
      l('M930 373 Q1049 299 1352 328', citrus, 2) +
      p('M1337 319L1371 330 1336 336Z', citrus);
    b += dust(132, 819, 205, 706, 215, [sand, soft], 0.6, 3);
    art(3, 57, 'Flugbahnen und springende Sandkörner', [663, 73, 1253, 625], b, { end: 3 });
  }
  // 4 sand ridge
  function dune(x, y, w, h, top, face, dark, id) {
    const a =
      'M-550 158C-159 150 -118 -27 25 -90Q59 -112 146 -73C276 -23 322 107 550 145Q341 215 83 180Q-153 236 -550 158Z';
    const b = 'M48 -100C122 -60 34 64 295 155Q390 173 550 145C308 105 297 -32 98 -96Q76 -104 48 -100Z';
    let z = defs(id, [top, face, dark]) + p(a, grad(id)) + p(b, dark);
    z += p('M-550 158Q-179 120 0 84T295 155Q135 126 52 60Q36 38 60 -27Q-74 56 -550 158Z', top, '', 1, 0.2);
    z +=
      l('M-462 147C-155 117 -113 -36 32 -94Q71 -117 153 -69', light, 4, 0.83) +
      l('M46 -100C113 -47 26 43 259 144', top, 3.8, 0.78);
    z += clip(
      id + 'b',
      a,
      seq(16, (i) =>
        l(
          'M-468 ' + (161 + 11 * i) + 'Q-73 ' + (123 + 5 * i) + ' ' + (34 + i * 2) + ' ' + (-98 + 12 * i),
          light,
          2.1,
          0.38 - i * 0.018,
        ),
      ),
    );
    return g(z, 'translate(' + x + ' ' + y + ') scale(' + w / 1100 + ' ' + h / 330 + ')');
  }
  {
    let b = dune(384, 500, 1620, 543, '#ffd680', '#dd6347', '#702b48', 'd0');
    b += grainCloud(90, 259, 346, 179, 93, 7) + grainCloud(35, 421, 316, 230, 41, 4);
    b += grainCloud(90, 564, 489, 116, 94, 5);
    art(4, 51, 'Windseite und steiler Rutschhang', [-520, 220, 1720, 733], b);
    let a =
      tracks('M44 527 Q164 467 319 319 T616 375', 0, 4, citrus, 14) +
      p('M611 349L629 414 592 362Z', citrus) +
      dot('M613 393Q626 514 866 679', citrus, 4, 15) +
      grainCloud(63, 597, 534, 159, 68, 6) +
      dust(110, 243, 235, 312, 109, [light, citrus], 0.55, 3.9);
    art(4, 61, 'Über den Kamm', [25, 88, 1030, 650], a, { end: 4 });
  }
  function grass(x, y, r = 1, col = '#562140') {
    let a = seq(15, (i) =>
      g(p('M0 0Q-8 -45 6 -78Q1 -22 5 0Z', i % 3 ? col : '#cb7152'), tr(0, 0, rnd(-74, 70), rnd(0.36, 1.3))),
    );
    return g(a, tr(x, y, 0, r));
  }
  {
    let b = halo(1085, 511, 661, '#eb4840', 'glanz');
    b +=
      dune(977, 415, 996, 264, '#ffb85b', '#e56243', '#742e46', 'du1') +
      dune(1418, 561, 1076, 319, '#ffd57f', '#e55f43', '#5e2a41', 'du2');
    b +=
      dune(1013, 648, 1566, 411, '#e9884b', '#b84649', '#742b4f', 'du3') +
      dune(1289, 665, 906, 172, citrus, rose, '#722642', 'du4');
    art(5, 42, 'Das Dünenfeld', [175, -188, 1810, 1390], b);
    let a =
      dune(904, 788, 1372, 232, '#97324b', '#6c2541', '#421e38', 'du5') +
      grass(1217, 701, 0.9) +
      grass(1284, 721, 0.36) +
      grass(1258, 715, 0.36) +
      grass(1170, 689, 0.33);
    let fox = p('M-16 -4Q-87 -3 -117 -63Q-181 -136 -207 -83Q-166 -85 -144 -33Q-116 14 -16 -4Z', '#d45237');
    fox += p('M-154 -93Q-181 -132 -207 -83Q-177 -85 -156 -60Z', ink);
    fox +=
      p('M-54 1C-170 -27 -50 -104 -43 -134L28 -112Q1 -52 -3 0Z', sand) +
      p('M-95 -24 Q-88 -77 -44 -55Q-14 -34 -13 -14L-59 -4Z', '#e46e44');
    fox +=
      p('M-27 -95Q10 -64 -10 0H-1V-20Q45 -69 27 -112Z', light) +
      p('M-64 -130Q-150 -271 -34 -191L-20 -165 -6 -218Q52 -293 37 -141L75 -129Q59 -99 20 -92L-3 -69Z', citrus);
    fox += p('M-38 -145Q-102 -210 -36 -177L-20 -158Z M-1 -164Q1 -193 25 -215Q33 -177 23 -157Z', rose);
    fox +=
      p('M-4 -99L33 -133 71 -128Q58 -97 24 -95L6 -85Z', light) +
      c(68, -128, 7, ink) +
      c(20, -139, 6, ink) +
      c(22, -141, 2, light) +
      p('M-1 -7L9 0H-4Z', ink);
    a += g(fox, tr(1088, 713, 0, 1.38)) + el(1044, 716, 128, 6, '#66223c') + grass(971, 720, 0.44) + grass(832, 733, 0.49);
    art(5, 71, 'Ein Fennek im Windschatten', [151, 254, 1578, 830], a);
  }
  function clouds(x, y, r) {
    let d = 'M-275 38Q-243 -17 -180 1Q-150 -67 -73 -32Q-52 -115 31 -109Q94 -105 111 -47Q187 -65 218 1Q259 -8 284 40Z';
    let b =
      defs('regen', ['#fde1b8', '#97c0c6', '#677ba0', '#4c4a71']) +
      p(d, grad('regen'), soft, 2) +
      l('M-193 14Q-135 -37 -73 3Q-43 -91 35 -82Q93 -69 105 -23Q157 -40 189 14', light, 2.4, 0.72) +
      l('M-220 59H118 M134 59H176 M-121 71H263', aqua, 2.5);
    b += seq(52, () => {
      let x = rnd(-225, 263),
        y = rnd(75, 214);
      return l('M' + x + ' ' + y + 'l-10 ' + rnd(11, 70), aqua, rnd(1, 3.8), rnd(0.36, 0.9));
    });
    return g(b, tr(x, y, 0, r));
  }
  function ridge(x, y, r, col, face, edge) {
    let b = p(
      'M-574 55L-413 -27 -356 -49 -261 -121 -211 -95 -49 -285 23 -394 62 -373 87 -302 148 -223 176 -189 208 -231 317 -133 394 -66 462 -40 681 59Q290 149 -574 55Z',
      col,
    );
    b +=
      p('M23 -394L-43 -240 -19 -216 -128 -144 -149 -67 -380 13 -356 -49 -261 -121 -211 -95 -49 -285Z', face) +
      p('M26 -384L67 -242 150 -145 105 -113 52 -95 29 -41 -36 2 48 -208 8 -261Z', face);
    b += p(
      'M-574 55L-341 -50 -260 -122 -301 -34 -243 -10 -308 37Z M211 -227L246 -112 353 -39 415 26 256 -22 161 -131Z',
      face,
    );
    b += p('M-98 -228L23 -394 62 -373 87 -302 126 -254 68 -296 70 -259 21 -326 -7 -281 -2 -312 -76 -234Z', edge);
    b += l(
      'M-413 -27L-356 -49 -261 -121 -211 -95 -49 -285 23 -394M177 -188L208 -231 285 -165 M-150 -66L-22 -212 -70 -176',
      edge,
      2.6,
      0.68,
    );
    return g(b, tr(x, y, 0, r));
  }
  {
    let m =
      halo(915, 529, 745, '#ef7857', 'licht') +
      ridge(981, 592, 0.81, '#5d435e', '#a55b6a', '#eab698') +
      ridge(676, 669, 1.15, '#443451', '#91425b', '#ffd399');
    m += ridge(1162, 708, 0.7, '#3f304e', '#795275', '#aa9eaf') + dust(115, 794, 249, 682, 453, [light, aqua], 0.7, 2.6);
    art(6, 23, 'Ein Gebirge staut feuchte Luft', [-123, -238, 1881, 1557], m);
    art(6, 37, 'Aufsteigende Luft und Regen', [686, 28, 959, 651], clouds(1105, 236, 1.21));
    let wind = seq(4, (i) =>
      g(l('M1544 616C1348 573 1492 159 1207 100', aqua, i === 1 ? 4 : 1.6, 0.77), tr(15 * i, -7 * i)),
    );
    wind += p('M1235 79L1188 90 1220 119 1220 98Z', aqua);
    art(6, 40, 'Luftstrom vom Meer', [1159, 5, 583, 727], wind, { end: 6 });
  }
  {
    let b = halo(505, 435, 650, '#e5683e', 'ab') + ridge(520, 645, 0.72, '#854257', '#c86157', '#eba876');
    b += dune(418, 697, 1393, 365, '#ef9053', '#bf4847', '#6a2644', 'du6');
    b += p('M-423 631Q46 583 217 660T639 743Q811 708 873 742T2091 728L2081 1251H-429Z', '#612642');
    b +=
      p('M-300 667Q125 648 283 752T776 831Q1298 793 2111 711V1201H-300Z', '#47213a') +
      p('M-283 704Q33 726 161 841T933 867Q1171 831 2052 814V1211H-290Z', ink) +
      tracks('M-268 655Q84 633 328 767T939 807', 2, 9, rose, 6) +
      grass(200, 720, 0.74, ink) +
      grass(274, 751, 0.3, ink);
    art(7, 11, 'Heißer Talboden', [-442, -235, 2550, 1398], b, { end: 7 });
    let air = seq(4, (i) =>
      g(l('M1057 273C685 35 765 599 343 513', i === 1 ? light : citrus, i === 1 ? 4 : 2, 0.8), tr(i * 10, i * 17)),
    );
    air += p('M370 512L323 524 362 555 359 533Z', light) + dust(73, 315, 346, 322, 205, [citrus, sand], 0.82, 3.38);
    air += seq(5, (i) => g(l('M-6 10C-43 -52 28 -55 -8 -100', citrus, 3, 0.77), tr(273 + i * 50, 653, 0, rnd(0.5, 1.13))));
    art(7, 48, 'Absinkende Luft im Regenschatten', [-89, 14, 1455, 881], g(air, tr(-187, 0)), { end: 7 });
  }
  {
    let b =
      defs('horizont', [ink, '#412441', '#934059', '#f27349', '#ffbe65']) +
      p('M-485 -300H2199V728H-485Z', grad('horizont'));
    b += halo(801, 321, 558, '#ff9934', 'sn') + defs('sun', [light, '#ffdf90', '#ff8137']) + c(816, 316, 132, grad('sun'));
    b +=
      seq(5, (i) => c(816, 316, 135 + i * 10, 'none', light, 1.55, 0.65 - i * 0.11)) +
      seq(72, (i) => g(l('M0 -187v-' + rnd(2, 15), light, 1.7, 0.61), tr(816, 316, i * 5)));
    b +=
      dust(328, -211, -175, 2177, 545, [citrus, light], 0.55, 2.1) +
      seq(11, () => star(rnd(342, 1588), rnd(13, 311), rnd(3, 10), light));
    b += ridge(1495, 470, 0.92, '#74405c', '#bb5653', '#f69b6b') + ridge(404, 491, 0.66, '#bb5050', '#ea7950', '#ffb768');
    b +=
      p('M-480 442Q140 492 581 426T1252 458T2150 461V1040H-480Z', '#b44d4e') +
      dune(442, 527, 1698, 427, '#fdac54', '#d65540', '#903046', 'du7') +
      dune(1388, 576, 1657, 391, '#f7914c', '#b84842', '#892d44', 'du8');
    art(8, 4, 'Sonne über der Trockenzone', bg, b);
    let a =
      defs('tal', ['#c24f43', '#5f2140', '#371833', '#291830', ink]) +
      p('M-460 635Q-153 628 176 736C562 842 740 535 1284 646Q1664 775 2184 502V1390H-460Z', grad('tal'));
    a += tracks('M-432 653C482 946 625 518 1267 654Q1679 741 2162 538', 2, 14, sand, 7);
    a += p('M-467 558Q-155 512 207 634T796 750Q1043 769 1259 682T2121 621V1211H-467Z', '#442039');
    a += p('M-429 718Q94 822 681 821C1152 832 1340 631 2168 721V1334H-429Z', ink);
    a += l('M849 746Q1083 738 1258 682T2030 607', citrus, 3, 0.9);
    function camel(x, y, r) {
      let d =
        'M-58 -11L-57 -71 Q-78 -114 -53 -124 Q-44 -124 -19 -152 Q-9 -160 5 -155 Q26 -143 45 -122 C78 -115 56 -94 83 -98 Q92 -105 95 -156 L91 -177 Q105 -191 134 -178 L148 -173 Q154 -163 144 -158 L115 -151 Q113 -62 60 -77 L62 -21 71 -6 67 0 52 -4 45 -74 32 -63 23 -9 29 -1 13 0 14 -33 17 -70 Q-1 -63 -34 -74L-6 -19 0 -7 -16 -7 -44 -55 -45 -11 -37 -3 -62 0 Z';
      let m = p(d, ink) + p('M94 -171L85 -192 100 -182 110 -192 107 -176Z', ink) + l('M-54 -118Q-79 -103 -73 -64', ink, 5);
      m +=
        p('M-39 -128L-23 -144 29 -132 29 -98 -7 -84 -38 -98Z', '#b74e42') +
        l('M-37 -115L-9 -100 28 -112 M-37 -108L-9 -93 28 -105', sand, 3) +
        c(113, -173, 1.8, sand);
      return g(m, tr(x, y, -12, r));
    }
    a +=
      camel(953, 743, 0.72) +
      camel(1164, 704, 0.79) +
      camel(1375, 649, 0.63) +
      l('M1044 608Q1091 670 1110 632M1258 560Q1303 619 1331 596', ink, 2);
    a += grass(1555, 697, 0.8, ink) + grass(1503, 681, 0.5, ink) + grass(664, 796, 0.62, ink) + grass(607, 784, 0.33, ink);
    art(8, 87, 'Karawane vor dem Abendhimmel', bg, a);
  }
  return finish([
    [
      'Das Sandkorn',
      'Was macht',
      'eine Wüste?',
      null,
      'L',
      'Dieses goldene Korn ist ein Stück Quarz. Wir sehen es hier stark vergrößert. Würden wir alle Körner aus einer Wüste entfernen, wäre der Ort dann noch eine Wüste?',
      { y: 341, w: 608, size: 103, shade: 62 },
    ],
    [
      'Verwitterung',
      'Ein Stück',
      'vom Fels',
      'Wasser dringt in Risse ein. Gefriert\nes, kann es Gestein sprengen und\neinzelne Quarzkörner freilegen.',
      'R',
      'Ein Quarzkorn kann schon lange unterwegs sein, bevor es die Wüste erreicht. Gestein verwittert etwa im kalten Hochgebirge. Flüsse können die Bruchstücke ins Tal tragen und dort ablagern.',
      { x: 925, y: 275, w: 567, size: 90, shade: 65 },
    ],
    [
      'Sandtransport',
      'Sand macht',
      'Sprünge',
      'Wind hebt Körner an. Beim\nAufprall stoßen sie weitere an,\ndie ihrerseits hochspringen.',
      'L',
      'Schauen Sie auf die hellen Bögen über dem Boden. So bewegt sich ein großer Teil des Sandes bei kräftigem Wind. Fachleute nennen diese kurzen Sprünge Saltation. Sehr feiner Staub kann dagegen lange in der Luft schweben.',
      { x: 109, y: 275, w: 589, size: 90, shade: 45 },
    ],
    [
      'Dünen',
      'Eine Düne',
      'wandert',
      'Der Wind treibt Sand über den Kamm.\nAm steilen Hang rutscht er hinab.\nSo wandert die Düne vorwärts.',
      'R',
      'Links führt der flachere Hang hinauf zum Kamm. Im Windschatten rechts häuft sich Sand an, bis er abrutscht. Wenn der Wind immer wieder aus derselben Richtung weht, verlagert sich die ganze Düne.',
      { y: 275, size: 90 },
    ],
    [
      'Dünenfeld',
      'Ein Meer',
      'aus Sand',
      'Wo viel Sand liegt und kaum\nPflanzen ihn festhalten, kann der\nWind ganze Dünenfelder formen.',
      'L',
      'Im Windschatten sitzt ein Fennek. Mit seinen großen Ohren kann der nordafrikanische Wüstenfuchs Wärme abgeben. Auch er lebt in einer Landschaft, deren Form sich ständig verändert. Aber warum wächst hier so wenig?',
      { x: 110, y: 189, w: 604, size: 90, shade: 61 },
    ],
    [
      'Steigungsregen',
      'Regen am',
      'Gebirge',
      'Ein Gebirge zwingt feuchte Luft\nzum Aufsteigen. Sie kühlt ab.\nWolken bilden sich und\nes kann regnen.',
      'L',
      'Eine mögliche Erklärung für Trockenheit liegt weit entfernt von den Dünen. Folgen wir dem Luftstrom von rechts. Beim Aufstieg kühlt er sich ab, bis Wasserdampf zu Tröpfchen kondensiert. Ein Teil des Wassers fällt an dieser Bergseite als Regen.',
      { x: 107, y: 142, w: 555, size: 80, shade: 82 },
    ],
    [
      'Regenschatten',
      'Im Schatten',
      'der Berge',
      'Hinter dem Kamm sinkt die\nLuft ab und wird wärmer.\nIhre relative Feuchte fällt.\nWolken lösen sich auf.',
      'R',
      'Die andere Seite des Gebirges kann sehr trocken bleiben. Hier im Regenschatten verdunstet Wasser rasch. Wenn über lange Zeit kaum Regen ankommt, fehlt den meisten Pflanzen das Wasser zum Wachsen.',
      { x: 948, y: 134, w: 558, size: 90 },
    ],
    [
      'Wüste',
      'Es fehlt',
      'das Wasser.',
      'Auch ohne Sand bleibt eine\nWüste eine Wüste. Wo dauerhaft\nzu wenig Wasser verfügbar\nist, wächst kaum etwas.',
      'L',
      'Unsere Reise hat an einem einzelnen Quarzkorn begonnen. Es erklärt, wie eine Düne entsteht. Eine Wüste kann aber auch fast nur aus Fels oder Kies bestehen. Neben dem Regenschatten begünstigen zum Beispiel absinkende Luft in den Subtropen oder die große Entfernung zum Meer die Trockenheit.',
      { x: 107, y: 182, w: 544, size: 90, shade: 98 },
    ],
  ]);
}
