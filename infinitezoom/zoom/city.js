import { create, g, tr, p, l, el, c, star, defs, grad, seq, rect } from './art-kit.js';

export function city() {
  const ink = '#0b1831',
    night = '#142445',
    sea = '#267591',
    mist = '#66cacc',
    mint = '#b1e6d9',
    butter = '#fff4c9',
    sun = '#ffc575',
    orange = '#f38251',
    red = '#cc493d',
    purple = '#434071',
    plum = '#723c50';
  const { art, finish, rnd, pick, dust } = create({
    id: '07',
    title: 'Wer weckt die Stadt?',
    name: 'Vom einzelnen Menschen bis zum Organismus einer Großstadt',
    deep: ink,
    gold: sun,
    ivory: butter,
    body: '#ebf5f2',
    place: [
      [20, 207],
      [549, 270],
      [32, 180],
      [560, 63],
      [27, 118],
      [541, 187],
      [75, 165],
    ],
  });
  const t = (d, color = butter, w = 2, o = 0.7) => l(d, color, w, o);
  const u = (x, y, w, h, fill, rx = 0) => rect(x, y, w, h, fill, '', 1, rx);
  const gradB = (id, ...a) => defs(id, a, 'd');
  const decor = (name, x, y, R, col = sun) =>
    defs(name, [col + ':0.48', col + ':0.17', col + ':0'], 'r') + c(x, y, R, grad(name));
  const swifts = (x, y, a, s, z = butter) =>
    g(p('M-28 -5Q-13 -6 0 2Q17 -11 31 -6 Q11 -4 0 9Q-14 -1 -28 -5Z', z), tr(x, y, a, s));
  const loaf = (x, y, a = 0, s = 1) =>
    g(
      p('M-107 11 C-102 -55 100 -56 108 11 Q111 39 1 36 Q-100 35 -107 11Z', '#bd5b2a') +
        p('M-107 7 C-98 -71 95 -68 105 3 Q104 17 20 18Q-99 21 -107 7Z', '#f4ac49') +
        seq(4, (i) => p('M' + (-65 + i * 38) + ' -32q-14 3 -19 31q9 -21 29 -31z', butter)) +
        seq(34, () => el(rnd(-86, 88), rnd(-14, 12), 2, 1.3, pick([butter, '#ce7035']))),
      tr(x, y, a, s),
    );
  const lamp = (x, y, s) =>
    g(
      decor('lan' + Math.round(x), 0, 0, 85) +
        u(-3, 4, 6, 181, ink) +
        u(-8, 154, 16, 30, night, 5) +
        p('M-17 -12H17L11 18H-11Z', butter, ink, 3) +
        p('M-24 -12L0 -29 24 -12Z', ink) +
        c(0, -29, 3, ink),
      tr(x, y, 0, s),
    );
  // 01 Warm light at the end of the night
  {
    const b =
      decor('gl', 1114, 437, 505, orange) +
      seq(4, (i) => c(1114, 436, 288 + i * 30, 'none', sun, 1.25, 0.4 - i * 0.08)) +
      seq(75, (i) => g(t('M0 -365v' + (i % 5 == 0 ? '16' : '7'), sun, 1.7, 0.58), tr(1114, 436, i * 4.8))) +
      dust(115, 739, 120, 764, 614, [butter, sun], 0.8, 2.4) +
      star(1402, 206, 16, sun) +
      star(794, 553, 12, butter) +
      star(900, 192, 9, mint);
    art(1, 63, 'Die erste Stunde', [540, -120, 1160, 1110], b, { end: 1 });
    let body =
      gradB('co', '#fffbe7', '#ffc9a1', '#b75446') +
      gradB('ap', '#73c6bc', '#267381', '#184864') +
      gradB('ha', '#523446', '#1c1933');
    body += p(
      'M1041 684L1010 745 952 756Q926 774 972 780H1065L1080 679ZM1174 682L1205 751 1154 756Q1119 770 1165 780H1251L1238 682Z',
      ink,
      butter,
      2,
    );
    body += p('M1186 397L1135 415 Q1100 426 1080 476L1011 698Q1142 734 1287 697L1287 506Q1289 428 1221 409Z', grad('co'));
    body += p('M1112 341L1118 417Q1123 445 1186 412L1187 318Z', '#ce6650');
    body += p('M1110 239Q1051 268 1065 315L1046 340 1066 342Q1073 402 1134 383Q1203 362 1211 281Z', '#f9a26d');
    body += p('M1068 298Q1097 277 1106 245Q1142 312 1198 343Q1275 264 1172 211L1073 237Z', grad('ha'));
    body +=
      c(1221, 316, 49, grad('ha')) +
      t('M1210 288Q1255 296 1255 330M1161 273Q1188 312 1221 319', sun, 2, 0.52) +
      c(1166, 330, 16, '#f9a26d') +
      t('M1160 334Q1166 321 1171 330', plum, 3) +
      c(1166, 349, 7, sun);
    body += l('M1083 317q12 10 22 -1M1080 299q11 -8 25 -4M1071 357q18 5 27 -3', ink, 4) + el(1109, 338, 14, 8, '#ec7954');
    body += p(
      'M1051 266L1031 232 C959 222 985 133 1058 151Q1082 94 1149 127Q1232 99 1240 169 Q1284 190 1230 228L1228 268 Q1140 224 1051 266Z',
      grad('co'),
      butter,
      2,
    );
    body +=
      p('M1045 246Q1130 214 1234 244L1230 272Q1140 237 1053 270Z', butter) +
      l('M1073 230L1058 182M1172 227L1187 171M1123 224L1120 152', '#df977b', 3, 0.67);
    body += p(
      'M1121 422L1093 484L1179 470L1204 405L1227 417L1187 502L1252 710Q1109 729 1000 698L1087 473L1106 423Z',
      grad('ap'),
    );
    body +=
      c(1190, 466, 6, sun) +
      c(1097, 476, 5, sun) +
      p('M1072 599L1170 610L1154 675L1055 665Z', '#205c74') +
      t('M1075 612L1165 622M1023 692Q1112 706 1219 698', mist, 3);
    body += p('M1267 443 Q1331 481 1291 567 Q1254 614 1105 557 L1111 502L1210 522 Q1215 421 1267 443Z', grad('co'));
    body +=
      p('M1100 500L1143 509 L1137 573 L1087 557Z', butter) +
      p('M1102 519Q1060 516 1028 498L989 508Q955 501 981 526L1024 550L1096 554Z', '#fbab73') +
      p('M941 496L994 507L964 546L897 518Z', '#f29b6c');
    art(1, 78, 'Mira, die Bäckerin', [810, 68, 580, 756], body);
    let tray = p('M771 466H1130L1098 505H807Z', '#894440') + u(767, 465, 374, 12, butter, 6) + loaf(961, 435, -3, 1.4);
    tray += seq(3, (i) => t('M' + (901 + i * 54) + ' 349q-42 -37 -11 -65t-12 -70', butter, 4 - i, 0.64));
    art(1, 80, 'Frisches Brot und Dampf', [750, 184, 415, 350], tray);
  }
  // 02 Bakery counter
  {
    const b =
      defs('brick', ['#5d3144', '#9d4848', '#db7448']) +
      u(150, 145, 666, 500, grad('brick')) +
      u(170, 254, 624, 388, '#492d40') +
      u(189, 255, 269, 363, plum) +
      seq(3, (j) =>
        g(
          u(-3, 3, 268, 12, orange) + seq(3, (i) => loaf(43 + 84 * i, -11, pick([-3, 2, 0]), 0.37)),
          tr(192, 336 + j * 75),
        ),
      ) +
      seq(3, (i) =>
        g(
          u(-17, 0, 41, 98, sun, 20) + seq(4, (k) => t('M-8 ' + (16 + k * 19) + 'l18 -9', orange, 3)),
          tr(221 + i * 51, 479, i * 7 - 17),
        ),
      ) +
      p('M220 520H388L373 597H246Z', orange) +
      seq(4, (i) => t('M235 ' + (531 + i * 14) + 'h140', plum, 2)) +
      decor('room', 601, 419, 280, sun) +
      t('M499 209V292', ink, 5) +
      c(499, 298, 23, butter) +
      p('M452 294H546Q493 216 452 294Z', sea) +
      u(142, 207, 37, 455, sea) +
      u(788, 207, 36, 455, sea) +
      u(145, 637, 679, 27, night);
    art(2, 70, 'Die Auslage und der warme Laden', [128, 120, 740, 570], b);
    let a =
      seq(12, (i) => {
        let x = 168 + 54 * i;
        return p('M' + x + ' 135h54l' + (i * 6 - 30) + ' 88q-31 34 -60 0Z', i % 2 ? red : butter);
      }) + u(155, 132, 664, 17, orange, 8);
    a +=
      u(146, 545, 662, 114, sea) +
      u(157, 565, 642, 79, '#193d57') +
      u(130, 539, 706, 19, sun, 6) +
      u(133, 653, 698, 13, ink) +
      seq(12, (i) => u(171 + 52 * i, 572, 3, 68, mist));
    a += g(c(0, 0, 70, night, sun, 6) + loaf(0, 5, -12, 0.47) + t('M-24 34h48', sun, 2), tr(477, 142));
    art(2, 81, 'Markise und Ladentheke', [81, 58, 810, 620], a);
    art(
      2,
      52,
      'Der erste Lichtschein',
      [40, 578, 843, 157],
      el(466, 660, 403, 48, '#396281') + el(481, 663, 309, 20, plum) + t('M145 669H834M274 691H557', sun, 2),
      { end: 2 },
    );
  }

  // Architectural vocabulary shared by the same neighborhood
  const tree = (x, y, s = 1, m = sea, n = mist) =>
    g(
      c(-21, -69, 28, m) +
        c(17, -76, 34, m) +
        c(-12, -99, 32, n) +
        c(12, -94, 23, n) +
        p('M-3 0L-1 -96L4 0Z', night) +
        t('M0 -47l-28 -27M0 -71l23 -24', night, 4) +
        seq(9, () => el(rnd(-34, 28), rnd(-113, -72), 4, 2, mint, '', 0, 0.6)),
      tr(x, y, 0, s),
    );
  const wm = (x, y, w, h, co, mull = true) =>
    u(x, y, w, h, co) +
    u(x - 2, y + h, w + 4, h * 0.09, night) +
    (!mull ? '' : u(x + w * 0.45, y, w * 0.1, h, night) + u(x, y + h * 0.32, w, h * 0.065, night));
  const homes = (x, y, w, h, n, f, co, ac, dormer = true) => {
    let top = y - h,
      tw = w / n,
      th = h / f;
    return (
      u(x, top, w, h, co) +
      (dormer
        ? p('M' + x + ' ' + top + 'l' + w * 0.5 + ' ' + -w * 0.39 + 'l' + w * 0.5 + ' ' + w * 0.39 + 'Z', ac) +
          c(x + w * 0.5, top - w * 0.14, w * 0.065, night, sun, 2)
        : u(x + w * 0.1, top - 12, w * 0.8, 14, ac)) +
      u(x - 5, top - 7, w + 10, 10, night) +
      seq(n, (i) =>
        seq(f, (j) =>
          wm(
            x + tw * (i + 0.22),
            top + (j + 0.21) * th,
            tw * 0.56,
            th * 0.58,
            pick([ink, ink, night, night, sun, butter, orange]),
            th > 42,
          ),
        ),
      ) +
      u(x + w * 0.83, top, w * 0.17, h, '#10163231')
    );
  };
  const skyline = (x0, x1, y, lo, hi, w0, w1, col, lit = true) => {
    let b = '';
    for (let x = x0; x < x1; ) {
      const w = rnd(w0, w1),
        h = rnd(lo, hi),
        fill = pick(col);
      b += u(x, y - h, w, h, fill) + u(x + 3, y - h - 7, w * 0.52, 8, fill) + u(x + w * 0.13, y - h - 16, 3, 13, fill);
      if (lit) {
        for (let j = 12; j < h - 9; j += 15) {
          for (let i = 8; i < w - 8; i += 12) {
            if (rnd() < 0.42) b += u(x + i, y - h + j, 4, 6, pick([sun, sun, mist, butter]));
          }
        }
      }
      x += w - rnd(0, 6);
    }
    return b;
  };
  const bike = (x, y, s) =>
    g(
      c(-38, 0, 29, 'none', ink, 5) +
        c(38, 0, 29, 'none', ink, 5) +
        l('M-39 0L-15 -39L1 0H-39M1 0L26 -34L-13 -34M37 0L22 -51H39', sun, 4) +
        l('M-25 -45h17', ink, 6),
      tr(x, y, 0, s),
    );
  {
    let h =
      homes(632, 666, 396, 427, 6, 5, '#c26455', plum, false) +
      homes(1017, 666, 219, 415, 3, 5, '#357591', sea) +
      homes(1230, 666, 179, 340, 3, 4, '#965065', plum) +
      homes(1404, 666, 116, 253, 2, 4, sea, sea, false);
    h +=
      u(624, 178, 415, 71, '#793e51') + u(620, 172, 425, 13, night) + u(667, 129, 28, 63, red) + u(663, 128, 36, 13, plum);
    h += seq(4, (i) => wm(666 + 97 * i, 195, 36, 42, pick([ink, butter]))) + u(627, 431, 378, 229, plum);
    h +=
      u(1369, 305, 23, 61, plum) +
      u(1366, 290, 29, 17, red) +
      p('M1377 294q-62 -45 -23 -111q20 -30 -4 -68q69 37 36 76q-26 35 -9 103Z', '#5489a4', '', 1, 0.4);
    art(3, 61, 'Über den ersten Läden wohnen Nachbarn', [570, 72, 967, 612], h);
    let people =
      bike(1120, 641, 0.88) + lamp(1037, 443, 1.2) + tree(1342, 669, 1.77) + tree(1444, 668, 1.2) + tree(612, 666, 1.51);
    people += g(
      c(0, -90, 12, sun) +
        p('M-11 -78H12L19 -27H-15Z', orange) +
        l('M-5 -27L-16 0M5 -27L17 0', ink, 9) +
        l('M-10 -64L-18 -43', orange, 10) +
        u(-35, -44, 27, 26, butter),
      tr(1237, 664),
    );
    art(3, 83, 'Wege vor der Haustür', [511, 395, 1026, 296], people);
    art(
      3,
      59,
      'Ein gemeinsamer Gehweg',
      [470, 650, 1120, 92],
      p('M571 665H1541L1502 689H584Z', sea) + t('M515 666H1553M770 688H1401', mint, 2),
      { end: 4 },
    );
    art(3, 58, 'Morgenrot in den Fenstern', [424, -190, 1226, 1240], decor('morgen', 1032, 437, 571, orange), { end: 4 });
  }
  // 04 Tram
  {
    const top = 292,
      y = 614;
    let rail =
      p('M51 583H902Q1106 705 925 766H11Q-132 671 51 583Z', night) +
      u(-13, 591, 957, 15, sea) +
      t('M-9 704H968M51 729H944', mint, 3) +
      t('M62 759H943', sun, 2);
    rail +=
      homes(97, 592, 146, 304, 4, 6, purple, night, false) +
      homes(235, 592, 152, 229, 3, 4, '#345172', sea) +
      tree(240, 595, 1.4) +
      lamp(123, 414, 0.98) +
      l('M54 586V338L794 399V587M54 386Q213 430 427 378M453 378Q605 461 794 411', mist, 3) +
      u(785, 310, 13, 296, sea) +
      u(42, 292, 11, 312, sea);
    art(4, 51, 'Straße und Fahrdraht', [-122, 251, 1190, 561], rail);
    let b =
      defs('tram', ['#fffce2', '#ffd284', '#ee5648', '#bb3335']) +
      u(142, 534, 558, 147, grad('tram'), 31) +
      u(127, 529, 583, 13, butter, 7) +
      u(165, 678, 511, 14, ink, 5);
    b +=
      u(143, 565, 557, 76, night, 12) +
      u(145, 648, 552, 6, butter) +
      l('M290 527l-28 -44l94 -48l-26 -34M324 527L294 489L388 444L358 402', ink, 5) +
      l('M303 398h77', butter, 4) +
      seq(8, (i) =>
        g(
          u(0, 0, 57, 58, sea, 4) +
            el(32, 26, 10, 11, night) +
            p('M9 58Q18 19 44 38L55 58Z', pick([ink, ink, plum])) +
            p('M0 0H32L0 39Z', mist, '', 0, 0.6),
          tr(156 + i * 68, 573),
        ),
      ) +
      seq(3, (i) =>
        g(
          u(0, 0, 60, 117, night, 4) + u(4, 5, 24, 64, sea, 3) + u(32, 5, 24, 64, sea, 3) + u(30, 8, 1, 104, mist),
          tr(221 + i * 136, 562),
        ),
      ) +
      seq(4, (i) => c(202 + [0, 127, 295, 434][i], 689, 18, ink, mist, 2)) +
      decor('f', 693, 651, 61) +
      c(687, 658, 8, butter) +
      c(151, 658, 6, red) +
      u(659, 542, 26, 15, night, 3);
    b += u(57, 540, 9, 170, ink) + c(61, 520, 26, sun, mint, 4) + l('M54 507V532M69 507V532M55 519H68', night, 5);
    art(4, 86, 'Die erste Straßenbahn', [6, 364, 777, 387], b);
    art(
      4,
      38,
      'Die Nachbarviertel',
      [2, 146, 875, 487],
      skyline(62, 811, 585, 192, 370, 50, 82, [purple, '#263d5b', night]),
      { end: 4, opacity: 65 },
    );
  }
  // 05 Bridge along the river
  {
    let b =
      defs('waves', ['#28678b', '#164a6f', night]) +
      p('M530 543H1517Q1681 700 1514 815Q1272 838 1064 798Q951 774 750 836Q469 792 530 543Z', grad('waves'));
    b += seq(160, (i) => {
      let y = rnd(588, 777),
        x = rnd(562, 1495);
      return t('M' + x + ' ' + y + 'h' + rnd(6, 89), pick([mist, mint, sun, sea]), rnd(0.9, 3), rnd(0.22, 0.62));
    });
    b += seq(4, (i) =>
      g(
        seq(24, (j) => t('M' + rnd(-27, 8) + ' ' + j * 7 + 'h' + rnd(9, 46), sun, 3, 0.65 - j * 0.02)),
        tr(803 + i * 207, 572),
      ),
    );
    art(5, 20, 'Spuren der Lichter im Fluss', [315, 510, 1497, 411], b);
    b = skyline(646, 1528, 536, 97, 304, 50, 120, [purple, '#2b5676', plum]) + tree(1484, 532, 1) + tree(1466, 532, 0.75);
    b += p('M492 500H1592V567H492Z', ink) + t('M463 504H1590M469 520H1580', sun, 3);
    b += seq(3, (i) =>
      g(
        p('M0 105V0H235V105H207 Q182 -29 25 86L25 105Z', night) +
          p('M13 105V94Q110 -45 224 87V105H206Q118 -44 30 105Z', sea) +
          u(0, 105, 34, 8, sun) +
          u(212, 105, 26, 8, sun),
        tr(826 + i * 231, 549),
      ),
    );
    b +=
      seq(7, (i) => lamp(1134 + i * 68, 437, 0.41)) +
      seq(6, (i) =>
        g(
          u(0, -15, 43, 13, pick([red, sea, sun]), 5) +
            u(9, -23, 18, 10, mint, 3) +
            c(8, 0, 5, ink) +
            c(33, 0, 5, ink) +
            c(40, -8, 3, butter),
          tr(1141 + i * 64, 499),
        ),
      );
    art(5, 44, 'Die Brücke verbindet die Ufer', [396, 157, 1227, 525], b);
    art(
      5,
      18,
      'Vögel über der Brücke',
      [440, -140, 1222, 986],
      decor('bl', 1107, 352, 430, '#ac666b') +
        swifts(1221, 184, -4, 0.95) +
        swifts(1272, 144, 8, 0.64) +
        swifts(1180, 133, -16, 0.54),
      { end: 5 },
    );
  }

  // 06 Inland harbor and the city's mill
  {
    let b =
      defs('water', ['#20708f', '#13587b', '#162d53']) +
      p('M44 447Q243 433 742 451Q1053 432 1067 566Q1094 772 483 783Q-55 790 -12 549Q-9 496 44 447Z', grad('water')) +
      seq(133, () =>
        t('M' + rnd(10, 874) + ' ' + rnd(510, 748) + 'h' + rnd(8, 84), pick([mist, sun, sea]), rnd(1, 3), rnd(0.1, 0.6)),
      );
    art(6, 12, 'Hafenbecken', [-125, 403, 1251, 420], b);
    b =
      defs('silo', ['#f5965b', '#ffdba6', '#cd6d51', '#823d52'], 'h') +
      u(55, 432, 376, 25, night) +
      u(45, 459, 400, 9, orange) +
      u(64, 391, 260, 55, plum) +
      seq(3, (i) =>
        g(
          u(0, 0, 66, 182, grad('silo')) +
            p('M-5 0L33 -24 71 0Z', sea) +
            seq(6, (k) => t('M0 ' + (k * 26 + 16) + 'H66', plum, 1.3)),
          tr(67 + i * 68, 237),
        ),
      ) +
      u(274, 166, 54, 258, sea) +
      u(255, 154, 96, 39, plum) +
      u(102, 184, 179, 11, orange) +
      seq(4, (i) => wm(260 + i * 21, 161, 13, 16, butter, false)) +
      u(286, 216, 7, 187, night) +
      l('M329 200L468 351M325 210L473 371M414 305V517', sun, 6) +
      t('M334 209L416 194L425 304M352 219L416 195L457 337', orange, 3) +
      p('M393 475H435L421 501H403Z', orange);
    art(6, 53, 'Getreidesilos und Förderrohr', [12, 70, 494, 519], b);
    b =
      p('M114 608L625 628 780 579 704 671H187Z', ink) +
      p('M161 651H719L695 679H205Z', red) +
      u(231, 541, 436, 73, plum) +
      seq(3, (i) =>
        g(
          p('M0 5Q64 -92 128 5Z', sun) + dust(56, 24, -23, 76, 23, [orange, butter], 0.9, 2.1) + u(-7, 1, 143, 29, red),
          tr(264 + 137 * i, 558),
        ),
      ) +
      u(138, 529, 130, 87, butter) +
      u(125, 502, 146, 38, sea) +
      seq(5, (i) => u(132 + i * 29, 509, 18, 23, mint)) +
      u(120, 497, 155, 8, orange) +
      u(162, 461, 5, 39, ink) +
      c(165, 461, 5, red) +
      t('M116 605L551 621L780 579', butter, 4) +
      seq(9, (i) => c(202 + i * 51, 638, 5, mint)) +
      p('M71 667Q248 689 467 677Q694 691 813 659Q683 709 439 690Q187 705 71 667Z', mist);
    art(6, 70, 'Ein Binnenschiff bringt Weizen', [40, 419, 794, 293], b);
  }
  // 07 Wind generation
  const tower = (x, y, s, a) =>
    g(
      p('M-11 22L-3 -285H3L12 22Z', mint) +
        seq(3, (i) =>
          g(
            p('M-4 -9 C-16 -23 -10 -72 0 -138 Q6 -89 5 -51L4 -11Z', butter) + p('M0 -138L4 -107H-4Z', orange),
            tr(0, -285, a + 120 * i),
          ),
        ) +
        c(0, -285, 12, mist, night, 3),
      tr(x, y, 0, s),
    );
  {
    let hill = p(
      'M690 591Q945 615 1111 496Q1273 377 1499 475Q1762 590 1462 692Q1284 786 1093 712Q963 663 690 591Z',
      '#1b5265',
    );
    hill += seq(12, (i) => t('M1210 ' + (475 + i * 13) + 'q133 -59 268 27', mist, 1, 0.6));
    hill += seq(8, (i) => tree(1163 + i * 45, 547 + Math.abs(i - 3) * 20, rnd(0.5, 0.8), '#266070', '#3b8c92'));
    art(7, 3, 'Am Rand der Stadt', [660, 377, 1163, 481], hill);
    let gen =
      decor('glow', 1267, 326, 325, orange) +
      tower(1120, 473, 0.6, -3) +
      tower(1441, 506, 0.72, 13) +
      tower(1277, 461, 0.98, -16);
    gen +=
      seq(4, (i) => t('M921 ' + (143 + i * 12) + 'q208 -138 346 58', mist, 1.7, 0.67)) +
      swifts(1071, 134, 2, 0.8) +
      swifts(1009, 169, -16, 0.53);
    art(7, 1, 'Windstrom von den Hügeln', [827, -61, 803, 776], gen);
    let net =
      l('M1489 650C1387 569 1287 591 1217 630S984 715 903 634S855 568 816 537', sun, 3) +
      l('M1499 667C1397 586 1297 608 1227 647S994 732 913 651S865 585 826 554', orange, 1.7) +
      seq(6, (i) =>
        g(
          c(0, 0, 12, sun, '', 1, 0.23) + c(0, 0, 5, butter),
          tr(
            ...[
              [1472, 636],
              [1373, 595],
              [1227, 625],
              [1061, 680],
              [926, 653],
              [816, 537],
            ][i],
          ),
        ),
      );
    art(7, 94, 'Ein Lichtweg zurück in die Stadt', [775, 495, 779, 235], net, { end: 7 });
  }
  // 08 Dawn
  {
    let sky =
      defs('sky', [ink, '#313467', '#ae5265', '#ff9d67', '#ffd37e']) +
      u(-286, -194, 2255, 812, grad('sky')) +
      dust(157, -45, -52, 1850, 411, [butter, sun, mist], 0.7, 2.5) +
      decor('sunlight', 1118, 455, 462, sun) +
      c(1118, 454, 164, butter) +
      seq(5, (i) => c(1118, 454, 180 + i * 20, 'none', sun, 1.6, 0.79 - i * 0.14)) +
      seq(100, (i) => g(t('M0 -174v-88', butter, 1, 0.42), tr(1118, 454, i * 3.6)));
    sky +=
      skyline(-298, 1826, 606, 88, 228, 38, 100, ['#80516c', '#855574', '#985e78'], false) +
      skyline(-255, 1851, 615, 78, 188, 65, 112, ['#444566', '#394268']);
    sky += swifts(1194, 245, 8, 1.17, ink) + swifts(1300, 174, -20, 0.83, ink) + swifts(1298, 273, 1, 0.55, night);
    art(8, -76, 'Der Himmel im Morgengrauen', [-307, -204, 2310, 876], sky);
    let town =
      skyline(-236, 1733, 667, 83, 195, 55, 110, [purple, night, '#273955']) +
      skyline(1252, 1692, 613, 211, 361, 65, 127, [night, '#2d385b', '#23365b']);
    town +=
      u(1362, 302, 141, 347, night) +
      u(1377, 238, 107, 101, night) +
      u(1400, 174, 66, 82, night) +
      u(1426, 95, 6, 104, night) +
      c(1429, 94, 5, red);
    town +=
      seq(13, (i) => u(1387, 272 + i * 21, 89, 6, pick([sea, sun, sea, orange, sea, sea]))) +
      seq(36, (i) => u(1409 + (i % 6) * 8, 185 + Math.floor(i / 6) * 8, 4, 4, sun));
    town += p('M-310 601L1867 638V1280H-310Z', ink);
    art(8, -54, 'Neue Wohnviertel und ein Hochhaus', [-325, 58, 2243, 1228], town);
    let river =
      defs('water', ['#125b75', '#1d7490', night, ink]) +
      p(
        'M434 504H653Q631 609 704 613Q1166 652 1088 739 C1016 829 360 718 247 922Q153 1082 287 1232H-327V817C174 678 958 764 826 683Q436 662 434 504Z',
        grad('water'),
      );
    river += seq(56, (i) => t('M' + rnd(731, 998) + ' ' + rnd(685, 745) + 'h' + rnd(4, 58), pick([sun, mist]), 1.3, 0.46));
    art(8, 0, 'Die Flussbiegung', [-330, 492, 1617, 822], river);
    let park =
      seq(19, (i) =>
        tree(1053 + i * 45, 701 + Math.sin(i / 5) * 26, rnd(0.56, 1.13), sea, pick(['#489092', '#2a6176', plum])),
      ) + seq(12, (i) => tree(-183 + i * 47, 670 + Math.sin(i / 5) * 26, rnd(0.52, 1.35), sea, pick([mist, plum])));
    park +=
      p('M-244 657Q155 637 369 671L612 693L315 716L-244 759Z', ink) +
      p('M1042 705Q1274 643 1841 668V1162H701Q958 859 1286 812Z', ink);
    park += t('M-226 682Q56 645 460 692M1111 713Q1424 650 1891 706', orange, 4) + t('M1211 719Q1345 672 1782 706', sun, 2);
    park +=
      seq(15, (i) => lamp(1130 + i * 51, 637 - Math.cos((i - 6) * 0.18) * 26, 0.45)) +
      seq(6, (i) => lamp(13 + 57 * i, 606, 0.34));
    art(8, 29, 'Uferpark und Lichter am Kai', [-306, 448, 2270, 740], park);
  }
  return finish([
    [
      'Die Bäckerin',
      'Wer weckt',
      'die Stadt?',
      null,
      'L',
      'Es ist vier Uhr morgens. Mira holt das erste Brot aus dem Ofen, während über der Backstube noch alle schlafen. Ist sie heute wirklich die Erste, die in dieser Stadt arbeitet?',
      { y: 340, size: 104, shade: 64 },
    ],
    [
      'Die Bäckerei',
      'Licht in der',
      'Backstube',
      'Der Ofen ist heiß, das Mehl ist da.\nWer hat dafür gesorgt, bevor\nMira die Tür aufschließt?',
      'R',
      'Mira ist eine erfundene Bäckerin. Wir folgen ihrem Brot durch eine Stadt am Fluss. Noch bevor der erste Kunde kommt, hat sie schon die Arbeit anderer Menschen in den Händen.',
      { x: 913, y: 275, w: 580, size: 90, shade: 63 },
    ],
    [
      'Die Nachbarschaft',
      'Ein Laden',
      'um die Ecke',
      'Wer nebenan wohnt, kann zu\nFuß Brot holen. Der kurze Weg\nmacht den Laden zum Treffpunkt.',
      'L',
      'Die Frau auf dem Gehweg kommt gerade von ihrer Nachtschicht. Auf dem Heimweg erzählt sie Mira, dass die Straße am Nachmittag gesperrt wird. Beim Einkaufen wechseln auch Nachrichten die Straßenseite.',
      { x: 88, y: 130, w: 530, size: 90, shade: 79 },
    ],
    [
      'Die Straßenbahn',
      'Die erste',
      'Bahn',
      'Während die einen zur Arbeit fahren,\nkommen andere nach Hause.\nBeide brauchen dieselbe Linie.',
      'R',
      'Die Frau von der Nachtschicht ist gerade aus der Bahn gestiegen. Um diese Zeit fahren auch Menschen zum Frühdienst in die Klinik. Ein Fahrplan verbindet Schichten, die zu ganz verschiedenen Zeiten beginnen.',
      { x: 949, y: 157, w: 577, size: 90 },
    ],
    [
      'Die Brücke',
      'Der Weg',
      'übers Wasser',
      'Eine Brücke verkürzt Wege.\nBei einer Sperrung staut es\nsich noch im Nachbarviertel.',
      'L',
      'Die nächste Brücke liegt in unserer Stadt weit flussaufwärts. Während einer Sperrung nehmen Lieferwagen und Pendler denselben Umweg. Auch wer den Fluss gar nicht überqueren will, kann so im Stau stehen.',
      { y: 135, w: 515, size: 77, shade: 80 },
    ],
    [
      'Der Binnenhafen',
      'Weizen im',
      'Schiffsbauch',
      'Ein Schiff bringt Weizen\nzur Mühle. Von dort fährt\nein Lieferwagen das Mehl\nin Miras Viertel.',
      'R',
      'Der Weizen auf dem Schiff ist für die kommenden Wochen bestimmt. Das Mehl für Miras Brot lag gestern schon im Lager. Die Silos verbinden den unregelmäßigen Takt der Schiffe mit dem täglichen Bedarf der Bäckerei.',
      { x: 1015, y: 117, w: 500, size: 81 },
    ],
    [
      'Das Stromnetz',
      'Strom vor',
      'Sonnenaufgang',
      'Bei Windstille können\nSpeicher einspringen.\nMiras Ofen bleibt heiß.',
      'L',
      'Miras Elektroofen teilt sich das Stromnetz mit Mühle und Straßenbahn. Erzeugung und Verbrauch müssen sich laufend ausgleichen. Leitstellen koordinieren das auch mitten in der Nacht. Wir können dem Brot nicht ansehen, welche Anlage gerade Strom geliefert hat.',
      { x: 94, y: 121, w: 497, size: 66, shade: 93 },
    ],
    [
      'Die ganze Stadt',
      'Alle wecken',
      'einander.',
      'Mira backt für die Fahrerin.\nDie fährt den Müller zur Arbeit.\nEr mahlt das Mehl für Mira.',
      'L',
      'Wo ist jetzt die Backstube? Die kleine rote Markise ist zwischen den Häusern kaum noch zu sehen. Eine Großstadt ähnelt einem Organismus, weil viele Teile einander versorgen. Welche Menschen haben Ihren Morgen möglich gemacht, bevor Sie aufgestanden sind?',
      { x: 107, y: 93, w: 630, size: 81, bodySize: 32.0, shade: 86 },
    ],
  ]);
}
