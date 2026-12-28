import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq, rad, rect } from './art-kit.js';

export function coffee() {
  const ink = '#201628',
    wine = '#512439',
    coffee = '#602e2a',
    dark = '#262032',
    terra = '#ba5935',
    verm = '#f16b42',
    amber = '#ffb555',
    cream = '#fff0cc',
    sage = '#98bb82',
    jade = '#26836d',
    leafy = '#144d48',
    ocean = '#175565',
    teal = '#46b7a5';
  const { art, finish, rnd, pick, dust } = create({
    id: '08',
    title: 'Wer verdient am Kaffee?',
    name: 'Von der Kaffeebohne zur Weltwirtschaft',
    deep: ink,
    gold: amber,
    ivory: cream,
    body: '#f8e9de',
    glow: '#733644',
    seed: 821,
    place: [
      [14, 211],
      [560, 184],
      [24, 54],
      [565, 31],
      [24, 64],
      [570, 126],
      [20, 159],
    ],
  });
  const t = (d, color = cream, w = 2, o = 0.7) => l(d, color, w, o);
  const u = (x, y, w, h, fill, rx = 0) => rect(x, y, w, h, fill, '', 1, rx);
  const gl = (name, x, y, R, col = amber) =>
    defs(name, [col + ':0.48', col + ':0.2', col + ':0'], 'r') + c(x, y, R, grad(name));
  const dash = (d, w = 3, col = amber, gap = 13, a = 1) => l(d, col, w, a, 'stroke-dasharray="0.1 ' + gap + '"');
  const bird = (x, y, a, s, z = cream) =>
    g(p('M-28 -5Q-13 -6 0 2Q17 -11 31 -6 Q11 -4 0 9Q-14 -1 -28 -5Z', z), tr(x, y, a, s));
  const raw = (x, y, r, s, mature = false) =>
    g(
      el(0, 0, 9, 13, mature ? coffee : '#b1bd82', mature ? terra : cream, 0.6) +
        t('M0 -12C-6 -4 6 6 0 12', mature ? amber : leafy, 1.3),
      tr(x, y, r, s),
    );
  // A bean cut along its longitudinal groove
  function seed(x, y, angle, scale, flipped = false) {
    const id = 'seed' + x;
    const shell =
      'M0 -291C122 -294 194 -174 184 -28C175 127 129 281 8 293C-111 307 -186 181 -184 -6C-182 -198 -107 -284 0 -291Z';
    let b =
      defs(id, ['#f9e3a9', '#d9cd8f', '#94a66d', '#657e56', '#28483c'], 'd') +
      defs(id + 'l', ['#f0e2ab', '#a6b27a', '#668264'], 'd') +
      p(shell, grad(id), '#e3d095', 7) +
      p('M-141 -112 Q-93 -274 4 -262 Q114 -244 149 -77 Q112 -236 3 -212 Q-121 -197 -141 -112Z', '#fff2c4', '', 0, 0.52) +
      p('M11 -276C-99 -74 83 19 10 269Q145 166 157 -22Q181 -229 11 -276Z', grad(id + 'l')) +
      clip(
        id + 't',
        shell,
        dust(264, -185, -298, 370, 596, ['#345141', '#69784d', '#fff3b6'], 0.6, 2.1) +
          seq(27, (i) => g(l('M-81 -245 C-202 -100 -143 135 -95 264', i % 3 ? cream : leafy, 1, 0.28), tr(i * 14, -6))),
      );
    b +=
      p('M6 -287C-97 -114 74 61 5 290 C133 69 -46 -84 6 -287Z', '#434831') +
      p('M6 -282C-53 -140 82 109 10 290 C63 94 -93 -130 6 -282Z', '#e7c185') +
      t('M-13 -279C-99 -137 28 38 1 232M-110 -202Q-235 23 -113 207', '#fff4c2', 4, 0.78) +
      t('M42 -245 C-4 -89 116 23 43 219M77 -212 C59 -72 148 2 82 163', leafy, 2.5, 0.51) +
      t('M-74 -136Q-115 35 -38 200M-126 -153Q-153 -4 -106 104', cream, 2.8, 0.51) +
      t('M42 264Q131 202 152 39M38 -273 Q123 -229 147 -97', leafy, 2, 0.63);
    return g(b, tr(x, y, angle, scale) + (flipped ? ' scale(-1 1)' : ''));
  }
  {
    const frame =
      gl('shine', 1110, 449, 479, verm) +
      seq(5, (i) =>
        el(
          1110,
          449,
          289 + i * 18,
          330 + i * 18,
          'none',
          amber,
          i < 2 ? 1.5 : 0.7,
          0.67 - i * 0.12,
          'rotate(23 1110 449)',
        ),
      ) +
      seq(92, (i) => g(t('M0 -340v' + (i % 4 ? '6' : '22'), cream, i % 4 ? 0.9 : 2, 0.52), tr(1110, 449, 3.913 * i))) +
      dust(132, 670, 85, 852, 690, [amber, cream], 0.6, 1.8) +
      star(846, 212, 15, cream) +
      star(1391, 630, 18, amber) +
      star(789, 532, 11, amber);
    art(1, 82, 'Ein Korn aus der Nähe', [580, -50, 1070, 1030], frame, { end: 1 });
    art(1, 88, 'Der grüne Samen', [782, 70, 662, 750], seed(1110, 442, 22, 1));
  }
  {
    let b =
      defs('fruit', ['#ffac51', '#ed572e', '#91253b', '#490f33'], 'd') +
      defs('pulp', ['#ffde84', '#fbc067', '#e04f2b'], 'd') +
      p('M446 232Q425 180 456 63L500 56 478 200Z', leafy) +
      p('M466 156Q551 46 662 118Q547 107 488 179Z', sage) +
      p('M466 153Q391 63 342 118Q418 103 450 177Z', jade) +
      p(
        'M495 149C710 75 839 279 827 448Q824 693 604 762Q344 846 170 584Q72 373 227 201Q323 84 495 149Z',
        grad('fruit'),
        terra,
        3,
      ) +
      el(490, 455, 307, 292, grad('pulp'), amber, 4, 'rotate(-15 490 455)') +
      seq(93, (i) => g(t('M0 -254l' + rnd(-4, 4) + ' -20', cream, 1.7, 0.58), tr(490, 455, i * 3.872))) +
      el(446, 451, 144, 210, terra, '', 0, 0.57, 'rotate(-14 446 451)') +
      el(620, 469, 132, 205, terra, '', 0, 0.57, 'rotate(22 620 469)') +
      p('M477 234Q567 449 520 629Q504 441 477 234Z', cream) +
      t('M250 213Q337 123 408 157', cream, 7) +
      t('M224 667Q423 832 677 710', verm, 4);
    art(2, 81, 'Rote Schale und goldenes Fruchtfleisch', [87, 13, 821, 807], b);
    art(2, 87, 'Der zweite Samen', [198, 221, 328, 441], seed(369, 442, -16, 0.557, true));
  }
  // Botanical engraving
  const leaf = (x, y, angle, s, n = '#417c5e', m = '#143e36') => {
    let tag = 'leaf' + Math.round(x) + Math.round(Math.abs(y) + angle);
    const shell =
      'M0 0Q48 -88 97 -63Q120 -85 150 -68Q189 -54 211 -51Q275 -50 305 1Q278 5 261 23Q251 42 204 47Q170 74 149 64Q108 78 79 53Q25 51 0 0Z';
    let a =
      defs(tag, [n, m], 'd') +
      p(shell, grad(tag), n, 2) +
      p('M1 0Q82 51 305 1Q231 36 198 47Q185 67 114 66Q33 40 1 0Z', m, '', 1, 0.66);
    a +=
      clip(
        tag + 'c',
        shell,
        seq(12, (i) =>
          t(
            'M' + (7 + i * 19) + ' ' + (i < 8 ? 14 : 11) + 'q16 -5 53 -92m-52 90q14 15 56 53',
            i % 3 ? cream : amber,
            1.25,
            0.4,
          ),
        ) + seq(50, (i) => t('M' + (4 + i * 6) + ' 11q19 -9 36 -72', n, 1, 0.41)),
      ) + t('M-20 1Q112 32 303 1', sage, 2.8, 0.86);
    return g(a, tr(x, y, angle, s));
  };
  const cherries = (x, y, a, s, col = verm, shade = '#7c1736') =>
    g(
      el(0, 0, 44, 55, shade) +
        el(-6, -6, 39, 48, col) +
        el(-11, -15, 29, 30, '#ffb05b', '', 0, 0.21) +
        t('M-32 -19Q-20 -41 -4 -40', cream, 4) +
        p('M-7 46L4 42L11 49 1 54Z', wine),
      tr(x, y, a, s),
    );
  const flower = (x, y, a, s) =>
    g(
      seq(5, (k) =>
        g(p('M0 0Q-24 -19 -13 -38Q9 -61 14 -33Q23 -17 0 0Z', cream) + t('M1 -6L-2 -31', amber, 1.6), tr(0, 0, k * 72)),
      ) +
        c(0, 0, 8, amber) +
        seq(8, (i) => g(c(0, -12, 2.8, amber), tr(0, 0, i * 45))),
      tr(x, y, a, s),
    );
  {
    let stem =
      p('M767 679 C879 472 1216 395 1414 204Q1318 356 1035 487Q912 540 793 695Z', '#844e38') +
      t('M786 677Q899 497 1229 362', amber, 5) +
      l('M969 501L965 248M1139 427Q1189 480 1364 510M1046 457L1151 669', leafy, 13);
    stem +=
      leaf(951, 365, -128, 1, '#699354', leafy) +
      leaf(1119, 422, -92, 1.19) +
      leaf(1265, 326, -34, 0.93, '#91a55b', jade) +
      leaf(1218, 368, 7, 1.15, '#618956', leafy) +
      leaf(1160, 455, 44, 1.34) +
      leaf(1074, 504, 79, 0.94, '#82a859', leafy) +
      leaf(937, 559, 130, 0.94);
    art(3, 72, 'Dunkle Blätter am Arabica-Zweig', [655, -85, 983, 961], stem);
    let berries =
      cherries(1325, 469, -26, 1.59, red()) +
      cherries(1260, 527, 19, 1.62) +
      cherries(1161, 473, 21, 1.8, '#dc2f31') +
      cherries(1212, 366, 25, 1.59, amber, terra) +
      cherries(1082, 347, 0, 1.65) +
      cherries(1062, 534, -33, 1.97, '#c71a34') +
      cherries(982, 620, 14, 1.5) +
      cherries(1277, 246, -18, 0.86, sage, leafy) +
      cherries(1216, 244, 20, 0.89, jade, leafy);
    function red() {
      return '#ef4230';
    }
    berries +=
      flower(1083, 241, 0, 1.13) + flower(1011, 265, 50, 0.72) + flower(1323, 355, 33, 1.27) + flower(1380, 401, 12, 0.64);
    art(3, 73, 'Kirschen in verschiedenen Reifestadien', [813, 136, 626, 592], berries);
  }

  // Picking by hand in the coffee highlands
  const branchlet = (x, y, r, s) =>
    g(
      seq(5, (i) =>
        g(
          p('M1 0Q-5 -54 27 -61Q16 -18 1 0Z', pick([sage, leafy, jade])) + t('M0 0L17 -41', cream, 1, 0.6),
          tr(0, 0, i * 54 - 146),
        ),
      ) + seq(5, (i) => c(rnd(-20, 17), rnd(-15, 8), rnd(4, 8), pick([verm, amber, '#c9323b']))),
      tr(x, y, r, s),
    );
  {
    let grove =
      p('M507 331L613 466Q683 554 630 713L700 717Q708 509 660 462L539 302Z', '#72412f') +
      p('M648 680L604 562L583 513L676 630Z', terra) +
      l('M636 533Q688 429 750 471M639 584L507 504', coffee, 14);
    grove +=
      seq(22, (i) => branchlet(rnd(554, 767), rnd(461, 640), rnd(-21, 32), rnd(0.8, 1.4))) +
      leaf(635, 685, -166, 1.07) +
      leaf(639, 675, -31, 0.87, '#608c68') +
      leaf(345, 701, -132, 0.66);
    grove +=
      p('M46 710Q121 608 358 646Q543 698 819 650Q938 780 580 794Q288 827 46 710Z', leafy) +
      seq(53, (i) => t('M' + rnd(173, 645) + ' ' + rnd(693, 769) + 'h' + rnd(8, 41), sage, 1.4, 0.51));
    art(4, 59, 'Der tragende Strauch', [2, 187, 949, 638], grove);
    let woman =
      defs('dress', ['#f37644', '#d44537', '#8c2935'], 'd') +
      defs('skin', ['#ffbf6f', '#bc643b', '#9c4339'], 'd') +
      defs('hat', ['#ffde87', '#ffb960', '#c56b38'], 'd');
    woman +=
      p('M173 540L169 694L226 704Q246 681 206 671L229 549ZM281 558L296 706H363Q373 686 338 678L340 549Z', dark) +
      p('M191 336Q252 294 278 354Q314 432 303 472Q367 558 381 658Q282 679 89 637Q109 525 192 451Z', grad('dress')) +
      p('M181 457Q194 507 116 619Q213 556 219 475ZM255 497L224 619Q276 610 255 497Z', wine, '', 1, 0.4) +
      t('M105 616Q172 651 364 640M111 602Q177 636 359 624', amber, 4) +
      p('M186 322Q140 407 184 466L297 461L286 332Q232 301 186 322Z', cream) +
      p('M210 317L210 270L254 246L247 318Q223 357 210 317Z', grad('skin')) +
      p('M191 210Q226 139 288 221L288 244L300 267L284 269Q285 314 242 294Q204 280 191 210Z', grad('skin')) +
      p('M257 222Q244 253 209 262Q207 318 155 304Q129 249 182 239Q191 173 257 222Z', ink) +
      el(221, 252, 11, 15, terra) +
      c(220, 273, 7, amber) +
      l('M258 243q9 7 19 -1M262 279q12 5 18 0M258 233q10 -4 19 1', ink, 2.8) +
      el(256, 258, 10, 5, '#c04c32') +
      g(
        p('M116 241L169 163Q224 128 270 172L346 231Z', grad('hat')) +
          el(230, 232, 133, 18, grad('hat'), amber, 3, 'rotate(-2 230 232)') +
          p('M141 207L286 195L306 214L132 224Z', leafy) +
          seq(10, (i) => t('M' + (173 + i * 9) + ' 175l' + (i - 4) * 5 + ' 18', cream, 1.5, 0.76)),
        tr(0, -29),
      );
    woman +=
      p('M249 341Q293 296 336 375L415 356Q432 349 459 366L430 377Q381 391 322 408L265 389Z', grad('skin')) +
      p('M233 322Q269 311 310 344L275 396L224 377Z', cream) +
      t('M253 380L279 346', amber, 3);
    woman +=
      p('M187 356Q201 342 223 371L262 444L343 447L345 482L240 479Q200 464 187 356Z', grad('skin')) +
      p('M161 390Q151 327 191 319Q217 316 239 373Z', cream) +
      t('M171 375L222 358', amber, 4);
    woman += u(164, 449, 88, 17, jade, 4) + u(170, 465, 99, 10, leafy, 3);
    art(4, 80, 'Ana bei der Ernte', [65, 94, 434, 638], woman);
    let basket =
      el(375, 465, 115, 41, coffee) +
      seq(72, (i) => c(rnd(286, 464), rnd(432, 477), rnd(7, 16), pick([verm, '#9b1836', '#d83538', '#b72427']))) +
      p('M257 464Q379 497 489 463L446 595Q358 611 296 583Z', '#c38040', amber, 3) +
      seq(12, (i) => t('M' + (265 + i * 19) + ' 482L' + (300 + i * 13) + ' 582', coffee, 3)) +
      seq(7, (i) => t('M' + (268 + i * 5) + ' ' + (478 + i * 16) + 'q85 33 ' + (211 - i * 11) + ' 0', cream, 3, 0.69)) +
      t('M257 461Q369 500 489 463', amber, 9);
    let hands =
      p(
        'M399 362Q413 350 440 346L450 344Q464 344 452 352L433 358L470 357Q485 360 473 367L448 371Q442 382 403 380Z',
        '#c46b44',
      ) +
      t('M454 365L470 365M440 368L452 367', '#7d3827', 1.7) +
      p('M260 442L286 437L318 445Q337 451 331 463Q326 471 309 462L292 459L267 452Z', '#da8050') +
      t('M311 450l16 9M309 456l14 7', '#7d3827', 1.6);
    art(4, 92, 'Kirsche für Kirsche', [237, 301, 283, 208], hands);
    art(4, 84, 'Ein Korb voller Kaffeekirschen', [221, 364, 299, 290], basket);
    art(4, 39, 'Die erste Sonne', [15, -34, 1020, 969], gl('sh', 469, 439, 435, verm), { end: 4 });
  }
  // Patios
  const palm = (x, y, s, a) =>
    g(
      p('M-6 0Q6 -62 -7 -115Q17 -80 4 0Z', coffee) +
        seq(8, (i) =>
          g(p('M0 0Q50 -17 74 40L55 30L42 18L41 24L19 9L18 17Z', i % 2 ? leafy : jade), tr(-5, -107, -55 + 45 * i, 0.88)),
        ),
      tr(x, y, a, s),
    );
  {
    let farm =
      defs('mt', ['#73af7d', jade, leafy]) +
      gl('dawn', 1119, 316, 344, amber) +
      c(1119, 290, 122, amber) +
      seq(4, (i) => c(1119, 290, 137 + i * 11, 'none', cream, 1, 0.68 - i * 0.1));
    farm +=
      p(
        'M452 464L694 260L818 265L960 122L1138 341L1232 249L1420 406L1512 325L1614 493Q1558 752 1084 639Q698 601 452 464Z',
        grad('mt'),
      ) +
      p('M656 308L940 179L960 123L822 299L738 289ZM1231 248L1427 412L1352 397Z', sage) +
      p('M388 533Q652 171 1053 374Q1476 258 1588 505L1539 636Q1265 836 706 725Q418 684 388 533Z', leafy);
    farm +=
      seq(12, (i) => t('M' + (917 + i * 30) + ' 443Q1374 ' + (283 + i * 8) + ' 1528 ' + (475 + i * 12), sage, 3, 0.66)) +
      bird(1271, 192, 17, 0.91) +
      bird(1354, 224, 1, 0.56) +
      bird(1239, 161, 13, 0.54);
    art(5, 42, 'Berge im Morgenlicht', [290, -76, 1390, 926], farm);
    let b =
      trees() +
      p('M1167 368L1247 299L1324 358V474H1167Z', cream) +
      u(1321, 358, 160, 119, terra) +
      p('M1244 286H1418L1497 361H1308Z', verm) +
      p('M1149 370L1240 280L1336 367L1321 378L1241 303L1164 383Z', wine) +
      u(1203, 391, 56, 94, leafy) +
      u(1335, 392, 115, 39, coffee);
    function trees() {
      return palm(1141, 468, 0.96, -9) + palm(1460, 464, 1.15, 11) + palm(1520, 485, 0.7, 16);
    }
    b += seq(7, (i) => t('M' + (1263 + i * 21) + ' 302l47 47', amber, 1.5)) + t('M1224 392V477M1332 410H1456', amber, 2.5);
    b += p('M865 471L1475 464L1548 641Q1262 732 526 693Z', '#c85a38') + p('M880 470H1451L1502 629L612 664Z', '#ffd186');
    b += seq(5, (i) =>
      p('M' + (907 + i * 110) + ' 484h82L' + (145 * i + 814) + ' 621L' + (145 * i + 696) + ' 627Z', '#cd8e4b'),
    );
    b += seq(200, () => {
      let i = Math.floor(rnd(0, 5)),
        y = rnd(493, 620),
        x0 = 907 + 110 * i,
        f = (y - 484) / 143;
      return raw(x0 - f * (211 - 35 * i) + rnd(7, 80), y, rnd(4, 158), rnd(0.23, 0.41));
    });
    b += seq(21, (i) => branchlet(667 + i * 44, 690 + Math.sin(i * 0.22) * 53, rnd(1, 63), rnd(0.61, 1.13)));
    art(5, 52, 'Haus und Trockenterrassen', [480, 210, 1111, 627], b);
  }
  // Green coffee export
  const bag = (x, y, a, s) =>
    g(
      p('M-56 -111Q-12 -103 59 -115L39 -70Q91 -44 89 103Q13 141 -89 103Q-82 -39 -37 -73Z', '#c37942', amber, 3) +
        p('M-35 -69H39Q80 2 61 95L-56 104Q-82 -33 -35 -69Z', '#f1b85f') +
        seq(16, (i) => t('M-67 ' + (-57 + i * 10) + 'q80 -11 130 -2', coffee, 1.2, 0.36)) +
        seq(8, (i) => t('M' + (-42 + i * 12) + ' -67v166', cream, 1.2, 0.38)) +
        l('M-44 -74H45M-43 -80H48', leafy, 5) +
        c(0, 21, 49, leafy, cream, 3) +
        raw(3, 19, 32, 2.9) +
        p('M-38 -79L-77 -64L-49 -64L-48 -35Z', leafy),
      tr(x, y, a, s),
    );
  {
    let shore =
      defs('sea', ['#328e99', '#0d5666', '#183947']) +
      p('M226 457Q630 474 848 400Q973 590 835 715C697 802 165 873 45 665Q-54 472 226 457Z', grad('sea')) +
      seq(110, () =>
        t('M' + rnd(163, 793) + ' ' + rnd(470, 722) + 'h' + rnd(12, 65), pick([teal, cream, amber]), 2, rnd(0.19, 0.62)),
      );
    shore += t('M268 494Q602 507 825 446', cream, 1.8);
    art(6, 23, 'Die Küste am Exporthafen', [6, 345, 1022, 524], shore);
    let main =
      p('M6 410L241 422L374 607L51 624Z', coffee) +
      seq(11, (i) => t('M' + (18 + i * 24) + ' 436l81 176', amber, 2.7, 0.74));
    main += bag(143, 400, -14, 0.9) + bag(241, 429, 12, 0.87) + bag(152, 516, 4, 0.86);
    art(6, 58, 'Rohkaffee im Sack', [0, 230, 460, 435], main);
    let cargo =
      u(362, 535, 383, 83, wine) +
      seq(12, (i) =>
        g(
          u(0, 0, 66, 34, pick([jade, verm, amber, wine, terra]), 2) +
            seq(8, (j) => t('M' + (7 + j * 7) + ' 4v26', ink, 1.7, 0.43)),
          tr(343 + (i % 6) * 68, 504 + Math.floor(i / 6) * 37),
        ),
      );
    cargo +=
      u(297, 493, 67, 103, cream) +
      u(288, 476, 89, 29, teal) +
      seq(5, (i) => u(293 + i * 16, 480, 10, 12, ocean)) +
      u(307, 441, 18, 36, terra) +
      u(311, 419, 3, 33, cream) +
      p('M269 560Q570 607 811 544L740 662H347Z', ink) +
      p('M319 635L761 627L735 663H349Z', verm) +
      t('M271 561Q570 608 810 547', cream, 3) +
      seq(10, (i) => c(359 + i * 38, 610, 4, amber)) +
      p('M112 661Q309 646 614 666Q794 663 843 629Q795 683 628 680L257 678Z', teal) +
      t('M129 657Q264 665 366 667M580 663Q721 684 831 636', cream, 3) +
      t('M154 685H304M663 693H737', amber, 2.4);
    art(6, 67, 'Mit dem Containerschiff über den Ozean', [52, 352, 850, 375], cargo);
  }

  // The price of a cup
  {
    let b = defs('china', ['#fff5ce', '#ffdeac', '#bd6937'], 'd') + defs('brim', ['#f8c071', '#a84929', '#46212b'], 'r');
    b +=
      el(1266, 673, 279, 78, terra) +
      el(1266, 661, 282, 78, cream) +
      el(1266, 661, 251, 67, '#d58a51', amber, 4) +
      el(1266, 661, 200, 56, coffee) +
      el(1266, 661, 158, 26, wine);
    b +=
      p('M1404 396Q1551 351 1558 452Q1572 563 1392 590L1402 553Q1521 516 1515 451Q1511 401 1408 440Z', grad('china')) +
      p('M1044 398C1056 770 1449 780 1465 398Z', grad('china')) +
      p('M1060 470Q1265 563 1452 470Q1448 499 1433 544Q1267 623 1082 544Z', jade) +
      t('M1088 559Q1265 639 1425 559M1062 453Q1252 542 1453 453', terra, 3.8) +
      seq(12, (i) => g(raw(0, 0, 24, 1.3, true), tr(1099 + i * 28, 536 - (i - 5.5) ** 2 * 1.12, -25 + i * 5))) +
      el(1254, 394, 211, 65, grad('brim'), cream, 10) +
      el(1255, 402, 193, 51, '#652e22', amber, 4) +
      el(1254, 404, 166, 43, '#3c1d26');
    b +=
      t('M1160 391Q1273 347 1341 400Q1342 436 1202 423Q1134 403 1259 389Q1322 393 1262 405', amber, 3, 0.68) +
      seq(38, (i) => {
        let a = rad(i * 9.472);
        return c(1252 + 174 * Math.cos(a), 401 + 42 * Math.sin(a), rnd(1.3, 4), pick([cream, amber]));
      });
    b +=
      seq(25, (i) => raw(rnd(998, 1131), rnd(656, 718), rnd(0, 165), rnd(0.8, 1.81), true)) +
      seq(10, (i) => raw(rnd(1389, 1490), rnd(671, 715), rnd(0, 165), rnd(0.8, 1.6), true));
    art(7, 74, 'Der geröstete Kaffee in der Tasse', [931, 264, 659, 537], b);
    b =
      gl('s', 1288, 373, 347, amber) +
      seq(4, (i) =>
        g(
          t('M0 0C-134 -65 104 -131 -34 -234', i % 2 ? amber : cream, 3.3, 0.73),
          tr(1190 + i * 51, 347, -16 + 12 * i, 1 - i * 0.07),
        ),
      ) +
      star(1203, 156, 15, cream) +
      star(1394, 241, 10, amber) +
      star(1322, 111, 8, amber) +
      dust(55, 1114, 110, 307, 196, [cream, amber], 0.7, 2.1);
    art(7, 40, 'Duft von gerösteten Bohnen', [890, -41, 781, 801], b);
    let route = 'M790 569C814 681 990 722 1067 581';
    art(
      7,
      65,
      'Die letzte Strecke bis ins Café',
      [738, 533, 388, 237],
      t(route, amber, 2) +
        dash('M783 573C808 698 1010 732 1079 587', 2.7, cream, 12) +
        p('M1051 584L1078 565L1069 595Z', cream),
      { end: 7 },
    );
  }
  // The painted globe
  {
    const R = 367,
      OX = 503,
      OY = 452;
    const globe = 'M-367 0A367 367 0 1 1 367 0A367 367 0 1 1 -367 0Z';
    let atlas =
      defs('wave', ['#297581', '#164e5f', '#183243'], 'd') +
      defs('land', ['#edd388', '#d88747', '#ac6142'], 'd') +
      p(globe, grad('wave'));
    const america =
      'M-377 -225L-341 -218L-321 -277L-282 -281L-221 -332L-129 -277L-138 -227L-172 -231L-165 -201L-114 -171L-115 -145L-174 -113L-214 -78L-217 -40L-184 -12L-151 -12L-151 0L-181 6L-216 -17L-258 -57L-294 -66L-307 -130L-365 -166Z';
    const south =
      'M-143 -14L-110 -1L-80 -3L-54 21L-34 51L18 60L-4 123L-28 139L-41 179L-74 211L-83 257L-127 277L-126 295L-146 283L-136 212L-139 140L-171 112L-201 59L-184 16Z';
    const greenland = 'M-114 -321L-70 -351L-7 -341L10 -316L-24 -285L-29 -247L-80 -206L-109 -224L-94 -266Z';
    const africa =
      'M25 -86L103 -100L124 -82L150 -82L201 -20L241 -31L187 27L186 65L160 123L154 148L127 184L104 185L91 138L73 84L83 62L59 19L6 20L-12 -4L-15 -46Z';
    const europe =
      'M52 -109L28 -121L45 -143L69 -151L67 -172L106 -188L94 -216L127 -254L163 -281L169 -242L155 -198L176 -206L202 -270L271 -291L370 -211L401 -78L363 -10L312 -47L285 -96L236 -84L207 -128L131 -139L123 -121L95 -141L65 -136Z';
    let land = [
      america,
      south,
      greenland,
      africa,
      europe,
      'M-151 -61L-95 -54L-113 -47Z',
      'M-12 -212L11 -227L7 -213L28 -183L-4 -182Z',
      'M42 -212L52 -197L45 -180L34 -193Z',
      'M222 92L212 136L193 145L196 114Z',
      'M193 -77L241 -99L279 -54L224 -30Z',
    ]
      .map((d) => p(d, grad('land'), '#e5ad68', 1.72))
      .join('');
    let map =
      land +
      seq(11, (i) => el(0, 0, Math.abs((i - 5) * 73) + 0.5, 367, 'none', cream, 0.8, 0.25)) +
      seq(9, (i) => t('M-372 ' + (i * 78 - 312) + 'q376 ' + (i - 4) * 51 + ' 744 0', cream, 1, 0.42));
    map +=
      t(
        'M-338 -101Q-227 -337 27 -165T275 174M-166 146Q-297 -222 277 -180M-328 88Q-294 -61 -73 96Q64 163 298 11',
        cream,
        2.3,
        0.66,
      ) +
      t(
        'M-160 164Q-315 -61 -36 -182Q121 -287 209 -53M-252 -232Q-94 133 233 145M-158 78Q-227 -219 250 -203',
        amber,
        2.3,
        0.8,
      );
    map += [
      [-258, -106],
      [-165, 133],
      [-95, 77],
      [-265, -176],
      [7, -196],
      [76, -161],
      [168, -257],
      [135, 122],
      [85, 36],
      [201, -117],
    ]
      .map(([x, y]) => c(x, y, 17, cream, '', 1, 0.21) + c(x, y, 6, cream) + c(x, y, 11, 'none', amber, 1.3))
      .join('');
    atlas +=
      clip('round', globe, map) +
      c(0, 0, R, 'none', amber, 3) +
      seq(3, (i) => c(0, 0, 377 + i * 12, 'none', cream, 1.15, 0.66 - i * 0.15)) +
      seq(120, (i) => g(t('M0 -388v' + (i % 5 == 0 ? '17' : '6'), cream, 1.5, 0.7), tr(0, 0, i * 3)));
    let halo =
      gl('sphere', OX, OY, 566, verm) +
      g(atlas, tr(OX, OY, -6)) +
      star(192, 190, 17, cream) +
      star(776, 146, 11, amber) +
      star(267, 757, 16, amber);
    art(8, 10, 'Handelswege auf einem stilisierten Globus', [-94, -122, 1244, 1159], halo);
    let currency = seq(3, (i) =>
      g(
        c(0, 0, 50, terra) +
          c(-2, -6, 50, amber, cream, 2) +
          c(-2, -6, 42, 'none', terra, 2) +
          seq(4, (i) => t('M-26 ' + (-23 + 12 * i) + 'h47', cream, 1, 0.44)) +
          raw(-2, -4, -27, 2.26, true),
        tr(593 + i * 69, 758 - i * 21, i * 57, i === 1 ? 0.83 : 0.66),
      ),
    );
    art(8, 90, 'Was von der Bohne bleibt', [537, 635, 257, 219], currency);
  }
  return finish([
    [
      'Die Kaffeebohne',
      'Wer verdient',
      'am Kaffee?',
      null,
      'L',
      'Die Bohne vor uns ist noch grün. Sie ist der Samen einer Frucht und schon vor dem Rösten ein Handelsgut. Wer hat an ihr gearbeitet, bevor wir an der Kasse im Café stehen?',
      { y: 343, size: 101, shade: 64 },
    ],
    [
      'Die Kaffeekirsche',
      'Zwei Samen,',
      'eine Frucht',
      'In einer Kaffeekirsche\nwachsen meist zwei Samen.\nDas rote Fruchtfleisch umgibt\ndie späteren Bohnen.',
      'R',
      'Aufgeschnitten sieht die Kirsche anders aus als die Bohnen aus der Tüte. Meist liegen die beiden Samen mit den flachen Seiten aneinander. Manchmal entwickelt sich nur ein einziger runder Samen, eine sogenannte Perlbohne.',
      { x: 917, y: 252, w: 574, size: 90, shade: 62 },
    ],
    [
      'Der Kaffeestrauch',
      'Die Ernte',
      'in Etappen',
      'An einem Zweig hängen\ngrüne und rote Kirschen.\nWer nur reife pflückt, muss\nmehrmals zurückkommen.',
      'L',
      'Wir folgen einer rot reifenden Arabica-Sorte. Die Blüten öffnen sich nach Regenfällen zu verschiedenen Zeiten, deshalb reifen auch die Früchte versetzt. Ob jemand diesen Zweig zweimal oder viermal absucht, verändert den Arbeitsaufwand.',
      { x: 105, y: 252, w: 541, size: 90, shade: 61 },
    ],
    [
      'Die Ernte',
      'Was kostet',
      'die Ernte?',
      'Ana erntet von Hand.\nTrägt jeder Strauch weniger\nKirschen, braucht sie für\neinen Korb mehr Zeit.',
      'R',
      'Ana steht hier beispielhaft für eine Kaffeebäuerin. Sie geht auf demselben Hang von Strauch zu Strauch. Eine schlechte Ernte kann bedeuten, dass sie pro Stunde weniger Kaffee pflückt. Auch die eigene Arbeitszeit gehört in die Rechnung.',
      { x: 978, y: 252, w: 532, size: 90, shade: 72 },
    ],
    [
      'Die Aufbereitung',
      'Sonne und',
      'Geduld',
      'Auf der Farm trocknen die\nSamen nach dem Entfernen\ndes Fruchtfleischs. Bei\nRegen deckt Ana sie ab.',
      'L',
      'Auf dieser Farm wird der Kaffee gewaschen aufbereitet. Eine Maschine trennt das meiste Fruchtfleisch ab, dann lösen sich die restlichen Schleimstoffe bei der Fermentation. Die Samen trocknen in ihrer Pergamenthaut auf der Terrasse. Erst später entfernt die Mühle auch diese Hülle.',
      { x: 98, y: 139, w: 494, size: 90, shade: 61 },
    ],
    [
      'Der Export',
      'Rohkaffee',
      'geht auf See',
      'Ein Exporteur kauft\nKaffee von vielen Höfen.\nEr lässt ihn sortieren und im\nContainer verschiffen.',
      'R',
      'Eine Rösterei kann ganze Partien einer bestimmten Qualität bestellen. Der Exporteur sammelt dafür geeignete Mengen, bereitet Unterlagen vor und organisiert den Transport. Wer die Seefracht bezahlt und das Transportrisiko trägt, regelt der Kaufvertrag.',
      { x: 1031, y: 152, w: 487, size: 84, shade: 79 },
    ],
    [
      'Die Kaffeetasse',
      'Was kostet',
      'eine Tasse?',
      'Im Café zahlen wir für das\nRösten und den Service mit.\nAuch die Miete steckt im Preis.',
      'L',
      'Beim Rösten entstehen die vertrauten Aromen und die Bohnen verlieren an Gewicht. Jetzt bezahlt das Café also auch für Röstung und Verpackung. Den Preis pro Kilo Rohkaffee mit dem Preis einer fertigen Tasse zu vergleichen, würde mehrere Arbeitsschritte ausblenden.',
      { y: 183, w: 490, size: 89, shade: 72 },
    ],
    [
      'Die Weltwirtschaft',
      'Was bleibt',
      'für Ana?',
      'Viele teilen sich den Erlös.\nAnas Gewinn hängt vom\nPreis für ihre Ernte und\nvon ihren Kosten ab.',
      'R',
      'Weltmarktpreise beeinflussen die Verhandlungen über Rohkaffee. Auch Qualität, Wechselkurse und die Verträge vor Ort zählen. Aus dem Kassenbon im Café können wir Anas Einkommen deshalb nicht ablesen. Wir müssten ihren Verkaufserlös kennen und davon ihre Kosten abziehen.',
      { x: 1031, y: 252, w: 493, size: 90, shade: 53 },
    ],
  ]);
}
