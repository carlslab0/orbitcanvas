import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq, rad } from './art-kit.js';

export function ecosystem() {
  const ink = '#072526',
    pine = '#104331',
    leaf = '#68b164',
    mint = '#99e7ad',
    lime = '#d0ed8d',
    blush = '#f79082',
    gold = '#ffd070',
    cream = '#fff6d5',
    black = '#111d2a';
  const { art, finish, rnd, pick, dust } = create({
    id: '05',
    title: 'Wen ernährt eine Biene?',
    name: 'Von der Biene zum globalen Ökosystem',
    deep: ink,
    gold,
    ivory: cream,
    body: '#e5f7df',
    glow: '#286754',
    seed: 247,
    place: [
      [15, 148],
      [550, 52],
      [19, 120],
      [491, 99],
      [13, 108],
      [196, 91],
      [551, 68],
    ],
  });
  const halo = (x, y, r, col, id) => defs(id, [col + ':0.48', col + ':0.2', col + ':0'], 'r') + c(x, y, r, grad(id));
  const circles = (x, y, r, n, col = gold) => seq(n, (i) => c(x, y, r + i * 13, 'none', col, 1.3, 0.52 - i * 0.08));
  function leaves(x, y, theta, size, fg = leaf, bg = pine) {
    let b = p('M0 0Q-134 -136 0 -311Q119 -114 0 0Z', fg) + p('M0 0Q37 -154 0 -311Q119 -114 0 0Z', bg);
    b += l('M0 12Q18 -123 0 -311', lime, 3.8, 0.78);
    for (let i = 0; i < 8; i++) {
      let yy = -36 - 28 * i,
        r = Math.sin(rad(i * 18 + 27)) * 46;
      b += l(
        'M8 ' + yy + 'q' + -r * 0.76 + ' -22 ' + -r + ' -57 M8 ' + yy + 'q' + r * 0.64 + ' -19 ' + r * 0.78 + ' -55',
        lime,
        2.1,
        0.62,
      );
    }
    b += l('M-28 -44Q-102 -169 -6 -302', lime, 2.4, 0.51);
    return g(b, tr(x, y, theta, size));
  }
  function blossom(x, y, r, a = 0) {
    let b = defs('rose', ['#fffce7', '#ffe6d8', '#fcbdb5', '#ed7873']);
    const shape = 'M0 6C-74 -34 -209 -190 -117 -278Q-56 -342 0 -300Q49 -353 118 -296C195 -229 118 -81 0 6Z';
    let petal =
      p(shape, grad('rose'), '#fcab94', 2) +
      p('M0 -7Q-66 -94 -105 -215Q-62 -131 0 -106 Q54 -156 112 -252Q83 -94 0 -7Z', '#fca49a', '', 1, 0.33);
    for (let i = -4; i <= 4; i++)
      petal += l(
        'M0 -34 Q' + i * 17 + ' -169 ' + i * 28 + ' ' + (-255 + Math.abs(i) * 16),
        '#e37575',
        2.4,
        0.54 - Math.abs(i) * 0.07,
      );
    b += seq(5, (i) => g(petal, tr(0, 0, i * 72, rnd(0.93, 1.03))));
    b +=
      c(0, 0, 65, '#ef965e') +
      seq(35, (i) => {
        let z = rnd(56, 116);
        return g(
          l('M0 0L-3 -' + z, '#ffec9b', 3) + el(-3, -z, 9, 13, pick([gold, '#ffdd74', '#ce703e']), '#be5c41', 1.8),
          tr(0, 0, i * 10.285),
        );
      });
    b += c(0, 0, 21, lime, '#ec8954', 4) + c(0, 0, 9, leaf);
    return g(b, tr(x, y, a, r));
  }
  // 1 A wild bee, viewed from the side
  {
    let b =
      defs('honey', ['#ffd359', '#ffaf3d', '#ea6c25', '#9b333a'], 'd') +
      defs('coal', ['#506357', '#25283a', '#111c24', '#0b151d']) +
      defs('hair', ['#ffe76b', '#e99632', '#b64e35', '#6c3340'], 'r') +
      defs('glass', ['#fff8e0:0.91', '#adebe5:0.67', '#85dce5:0.48', '#5bbbae:0.65'], 'd');
    const wing = 'M-42 -46C-24 -104 1 -297 122 -323C192 -338 235 -238 130 -168Q78 -115 -42 -46Z';
    function network() {
      return (
        p(wing, grad('glass'), cream, 3) +
        l(
          'M-37 -56Q44 -216 159 -311 M-13 -104L47 -124 108 -196 159 -311 M8 -155L42 -139 47 -124 M30 -183L28 -221 68 -230 108 -196 178 -240 M68 -230L101 -284 161 -306 M28 -221L43 -267 M101 -284L98 -307 M66 -148L87 -179 126 -171 M39 -145L73 -183 108 -196',
          '#277773',
          2.7,
          0.88,
        ) +
        l('M-30 -80C15 -265 87 -306 134 -311', cream, 4, 0.8)
      );
    }
    b += g(network(), tr(-34, -19, -22, 0.94), 0.81);
    let backlegs = 'M-108 50L-130 103 -208 135 -221 171 M-83 70L-16 132 -91 182 -90 209 M-2 42L125 63 187 155 226 179';
    b += l(backlegs, '#0b151c', 12) + l(backlegs, '#964823', 3);
    let bulb = 'M6 -35C136 -144 355 -45 344 86C260 146 86 136 9 53Z';
    b += p(bulb, grad('honey'), '#1a1c24', 4);
    let stripes = seq(5, (i) =>
      g(p('M-34 -127C62 -21 -16 74 -81 119L-25 168Q104 55 15 -150Z', grad('coal')), tr(25 + i * 81, i * 13, -11 + i * 5)),
    );
    stripes += dust(390, -31, -101, 412, 252, [gold, cream, black], 0.6, 2.8);
    stripes += seq(76, (i) => {
      let k = i * 4;
      return l('M' + k + ' 0q17 11 22 17', gold, 1.4, 0.3);
    });
    b += clip('gelb', bulb, stripes) + p('M331 81L364 105 316 98Z', black);
    b += el(-36, -12, 134, 124, grad('hair'));
    b += seq(340, (i) => {
      let y = rnd(54, 118);
      return g(
        l(
          'M-12 -' + y + 'l' + rnd(-4, 28) + ' ' + rnd(-46, -8),
          pick([cream, gold, '#84472e', '#fa8d24']),
          rnd(1.7, 4.4),
          rnd(0.4, 0.99),
        ),
        tr(-36, -11, i * 1.059),
      );
    });
    b += g(network(), tr(-9, 6, 25, 1.09));
    b +=
      l('M-183 -55Q-235 -182 -359 -121 M-189 -73Q-175 -155 -284 -211', black, 9) +
      l('M-183 -55Q-235 -182 -359 -121 M-189 -73Q-175 -155 -284 -211', gold, 2.4, 0.84) +
      c(-359, -121, 7.4, gold) +
      c(-284, -211, 7.4, gold);
    b += el(-202, 0, 103, 103, grad('coal'), '#ca6526', 3);
    b +=
      el(-219, -13, 50, 73, '#041e27', '#6ca49b', 3, 'rotate(-15 -219 -13)') +
      el(-233, -45, 15, 25, '#4e8d8e') +
      c(-230, -54, 8.5, cream) +
      c(-245, -29, 3.5, mint);
    b +=
      p('M-297 20Q-303 102 -258 104L-254 58Z', '#402332') +
      l('M-273 72Q-311 138 -356 150', black, 9) +
      l('M-273 72Q-311 138 -356 150', gold, 2.3);
    const legs =
      'M-136 57L-152 119 -214 140 -225 181 -260 183 M-49 57L-81 120 -59 193 -75 214 -81 233 M4 62L59 124 157 186 202 171 237 202';
    b += l(legs, '#090e1b', 15) + l(legs, '#e48b34', 3.3, 0.83);
    b += g(
      el(0, 0, 31, 53, '#f29317') +
        seq(62, () => c(rnd(-26, 22), rnd(-43, 47), rnd(2, 7), pick([gold, cream, '#f59320']))),
      tr(112, 160, -57),
    );
    b += dust(124, -312, 54, 422, 132, [gold, '#ffad17', cream], 1.3, 5.6);
    art(
      1,
      92,
      'Eine Biene mit durchscheinenden Flügeln und Pollen am Hinterbein',
      [663, 40, 928, 829],
      g(b, tr(1125, 485, 10, 0.96)),
    );
    let aura =
      halo(1090, 440, 478, '#9b8b31', 'bee') +
      circles(1118, 424, 340, 3, lime) +
      seq(40, (i) => g(l('M0 -366v-' + (i % 5 ? 7 : 15), cream, 1.8, 0.51), tr(1118, 424, i * 9))) +
      dust(115, 803, 235, 598, 537, [cream, gold], 0.8, 4);
    aura += star(1312, 194, 17, cream) + star(1402, 643, 11, gold) + star(874, 226, 14, gold);
    art(1, 91, 'Staub in der Frühlingsluft', [578, -60, 1105, 1029], aura, { end: 1 });
  }
  // 2 Apple blossom; bee contacts central stigma
  {
    let b =
      leaves(379, 453, -57, 1.32, '#8dc35f', '#357b56') +
      leaves(416, 544, 126, 1.37) +
      leaves(293, 553, -131, 1.02, '#5b9761', '#1a6244');
    b += blossom(422, 467, 0.965, 13);
    art(2, 89, 'Eine Apfelblüte mit fünf Blütenblättern', [5, 82, 827, 826], b);
    let a = seq(3, (i) => g(l('M-57 105C48 45 13 -72 103 -118', lime, 2, 0.61), tr(557 + 8 * i, 412 + 8 * i)));
    a += seq(120, () => c(rnd(371, 731), rnd(390, 590), rnd(2, 7), pick([gold, cream, '#ffb823']), '#db8232', 0.78, 0.85));
    art(2, 90, 'Pollen zwischen Staubblättern und Narbe', [278, 219, 511, 460], a, { end: 3 });
  }
  // 3 Apple, with seeds
  {
    let b =
      defs('rot', ['#ffd573', '#fd6b47', '#de354e', '#841944'], 'd') +
      defs('apfel', ['#fffce1', '#fbe5b0', '#ffba6f'], 'r');
    const a =
      'M-5 -148C-136 -237 -284 -150 -232 54C-198 213 -108 245 5 210C133 269 224 171 237 32C254 -127 153 -247 -5 -148Z';
    b +=
      leaves(24, -194, 72, 0.8, lime, '#5eb550') +
      l('M0 -128Q-4 -189 50 -260', '#653540', 24) +
      l('M0 -128Q-4 -189 50 -260', '#ec9b54', 6);
    b += p(a, grad('rot'), blush, 2) + g(p(a, grad('apfel')), tr(0, 6, 0, 0.91));
    b += p('M0 -118 Q50 -31 112 22 Q26 33 0 175 Q-38 27 -98 35 Q-23 4 0 -118Z', '#f1be79', '', 1, 0.68);
    b += p('M-18 17C-93 -44 -93 93 -27 91M17 11C111 -53 80 96 24 83', '#ebb469');
    b += g(
      p('M-3 -37Q-50 13 -11 35Q25 37 -3 -37Z', '#70322c') + l('M-10 -12Q-24 13 -12 23', gold, 4),
      tr(-32, 50, 14, 0.91),
    );
    b += g(p('M-3 -37Q-50 13 -11 35Q25 37 -3 -37Z', '#793932') + l('M-10 -12Q-24 13 -12 23', gold, 4), tr(48, 38, -6, 1));
    b += l('M-3 167Q-10 224 -34 231M0 204L34 229 M6 -145Q-23 -106 -8 -71', pine, 5);
    b += clip('saft', a, dust(200, -264, -207, 549, 462, [cream, '#d94c3b'], 0.5, 2.5));
    b += l('M-175 -135Q-121 -197 -37 -161', cream, 5, 0.96);
    art(3, 83, 'Kerngehäuse eines reifen Apfels', [863, -86, 663, 868], g(b, tr(1167, 469, -13, 1.06)));
    let twig = p(
      'M688 93Q761 222 914 228L1093 297Q1141 323 1246 196Q1142 284 1067 240L913 206Q756 193 688 93Z',
      '#a95f3a',
    );
    twig += l('M738 138Q763 197 908 220L1058 257M824 210Q794 261 783 293', '#e7b063', 8);
    twig += leaves(970, 242, 22, 0.58, '#478646', '#154a3c') + leaves(763, 183, -67, 0.43);
    art(3, 82, 'Ein Zweig im Wechsel der Jahreszeiten', [529, 11, 761, 342], twig);
  }
  // 4 Amsel
  {
    let b = defs('holz', ['#c47e49', '#78392a', '#3e2530']);
    b +=
      p('M45 611Q269 656 555 544L825 611Q925 679 1025 646Q897 716 772 630L552 574Q294 710 45 611Z', grad('holz')) +
      l('M44 610Q309 647 547 543L825 610', gold, 3, 0.62);
    b +=
      leaves(583, 578, 138, 0.56) +
      leaves(585, 575, -157, 0.66, '#588c4f', '#1f6041') +
      leaves(544, 564, -137, 0.47, '#488944', '#15563f') +
      leaves(537, 542, -98, 0.41, lime, leaf);
    b += leaves(257, 630, -125, 0.36) + leaves(261, 627, 141, 0.51) + leaves(757, 612, 126, 0.66);
    art(4, 77, 'Ein Ast mit frischem Laub', [17, 344, 1049, 533], b);
    let a =
      defs('vogel', ['#326274', '#143c4b', '#101f32', '#0e1725'], 'd') +
      defs('brust', ['#427282', '#105154', '#10253b'], 'h');
    a +=
      p('M-110 43L-308 192 -225 171 -103 156 -33 80Z', black, '#709986', 2) +
      l('M-252 160L-152 101 M-217 158L-120 115 M-161 152L-89 116', '#759c8c', 2);
    a +=
      l('M-48 115L-43 190 -5 186M-43 187L-77 205 M28 115L37 176 69 174M37 176L18 186', black, 9) +
      l('M-48 115L-43 190 -5 186M-43 187L-77 205 M28 115L37 176 69 174', gold, 2.4);
    a += p(
      'M-188 104Q-159 39 -144 -31Q-113 -115 2 -143Q49 -247 151 -216Q213 -196 202 -121L176 -73Q163 2 139 40Q64 188 -53 132Z',
      grad('vogel'),
      '#8ebea3',
      2,
    );
    a += p('M-54 119Q134 95 109 -61L175 -110Q173 35 71 112C45 135 -21 145 -54 119Z', grad('brust'));
    a += p('M-213 126Q-161 80 -151 12Q-133 -92 -12 -94Q71 -65 23 10Q-39 99 -213 126Z', '#25465b');
    a += seq(8, (i) =>
      p(
        'M' +
          (-191 + i * 17) +
          ' ' +
          (101 - i * 3) +
          'Q' +
          (-114 + i * 16) +
          ' ' +
          (62 - i * 11) +
          ' ' +
          (-116 + i * 20) +
          ' ' +
          (-18 - i * 5) +
          'Q' +
          (-62 + i * 16) +
          ' ' +
          (11 - i * 3) +
          ' ' +
          (-191 + i * 17) +
          ' ' +
          (101 - i * 3) +
          'Z',
        i % 2 ? '#153342' : '#0f2633',
        '#568884',
        1.8,
      ),
    );
    a += seq(22, (i) =>
      g(
        p('M-11 -7Q-5 9 10 0Q-1 16 -11 -7Z', i % 5 ? mint : cream, '', 1, 0.47),
        tr(rnd(22, 102), rnd(-109, 53), rnd(-20, 17), rnd(0.38, 0.93)),
      ),
    );
    a +=
      p('M173 -157L293 -122 180 -101Z', '#fd9c30') +
      p('M173 -157L293 -122 185 -131Z', gold) +
      l('M187 -130L282 -123', '#d85839', 3);
    a += c(127, -156, 22, '#eca033') + c(127, -156, 18, black) + c(132, -162, 6, cream);
    a += l('M52 -207Q97 -257 162 -207', mint, 3, 0.8);
    art(4, 94, 'Amselmännchen auf dem Zweig', [9, 120, 675, 603], g(a, tr(284, 484, 0, 0.794)));
  }
  // 5 Below the apple tree, fallen fruit and fungi
  function toadstool(x, y, r, theta, fg = '#eda850') {
    let a =
      p('M-21 -117 Q-35 -64 -24 7 L30 5 Q15 -35 10 -113Z', '#f4e4bd') +
      l('M-4 -80Q-17 -33 -11 -10 M8 -66L9 -21', '#ce9362', 3);
    a += el(0, -118, 107, 30, '#a25a45', '#ffce82', 4);
    a += seq(17, (i) => l('M0 -123L' + (-95 + 12 * i) + ' ' + (-94 - 13 * Math.abs((8 - i) / 8)), '#ffc980', 2.2));
    a += p('M-112 -114Q-78 -213 0 -208Q75 -208 112 -114Q43 -124 0 -119Q-56 -111 -112 -114Z', fg, cream, 2);
    a +=
      p('M-108 -119Q-49 -175 106 -119Q22 -125 -108 -119Z', '#ac4d30', '', 1, 0.41) +
      l('M-86 -149Q-54 -195 -6 -198', cream, 4, 0.72);
    a += seq(9, (i) => c(rnd(-56, 56), rnd(-173, -136), rnd(1.7, 5.5), gold));
    return g(a, tr(x, y, theta, r));
  }
  function flecks(x, y, w, h, n, colours) {
    return seq(n, (i) =>
      g(p('M-10 0Q-1 -7 12 0Q0 7 -10 0Z', pick(colours)), tr(rnd(x, x + w), rnd(y, y + h), rnd(-82, 82), rnd(0.3, 1.3))),
    );
  }
  {
    let b = defs('sk', [pine, '#0e5b47', '#187254'], 'r') + defs('ground', ['#7e412c', '#53312d', '#322332', ink]);
    const top = 'M479 603Q483 418 586 314Q723 113 958 124Q1208 124 1261 315Q1311 494 1150 508L910 520Q875 547 905 617Z';
    b += p(top, grad('sk'));
    b += clip(
      'crown',
      top,
      seq(95, (i) =>
        el(
          rnd(474, 1305),
          rnd(128, 590),
          rnd(23, 110),
          rnd(33, 88),
          pick(['#236842', '#2c7d41', '#325e2d', '#205e47', pine]),
          '',
          1,
          0.85,
        ),
      ) + flecks(458, 111, 897, 472, 244, [leaf, lime, '#789635', mint]),
    );
    b +=
      p(
        'M922 599Q989 437 840 323L875 337 987 414Q986 353 1071 265L1020 394 1159 281Q1152 298 1082 388Q1003 471 1055 593L1167 656 840 645Z',
        '#8a4734',
      ) + l('M903 369Q1045 434 973 553L997 604 M1045 406Q969 504 1031 584Q1046 610 1113 638', '#e38d4c', 5);
    let bed = 'M535 585 Q741 616 996 573Q1327 506 1552 646Q1482 854 1005 849Q690 839 535 585Z';
    b +=
      p(bed, grad('ground')) +
      clip(
        'earth',
        bed,
        dust(309, 611, 541, 986, 304, ['#d57846', '#ffc677', pine], 0.4, 4) +
          flecks(649, 555, 993, 123, 110, [gold, '#da824e', '#a04a28', lime]),
      );
    b += l('M531 585Q741 613 995 571Q1321 508 1551 647', '#afcd72', 13);
    b += p(
      'M908 579Q1002 622 865 669Q987 645 1005 626L949 761Q996 718 1017 656L1127 765Q1055 654 1045 603L1171 702Q1139 622 1051 584Z',
      '#965a3b',
    );
    b += l(
      'M941 597Q1016 631 830 705M1069 619Q1139 649 1218 748 M1018 621Q946 757 880 733 M1066 631Q1056 681 1075 725L1058 773',
      '#f99459',
      3.3,
      0.76,
    );
    art(5, 70, 'Ein Apfelbaum mit Erde und Wurzeln', [426, 89, 1255, 841], b);
    let a =
      toadstool(1225, 591, 1.04, -9) +
      toadstool(1340, 602, 0.71, 15, '#dfa04b') +
      toadstool(1271, 605, 0.49, -11, '#eb7033');
    a +=
      leaves(1143, 604, -46, 0.38, '#81aa55', '#439054') +
      leaves(1143, 603, 18, 0.29, leaf, '#347053') +
      leaves(1362, 607, 51, 0.34, lime, leaf) +
      leaves(1364, 617, 85, 0.27);
    let worm = 'M1169 708C1237 571 1273 714 1335 704Q1420 687 1432 643';
    a += l(worm, '#f98b77', 26) + l(worm, '#c55956', 24, 0.87, 'stroke-dasharray="2 7"') + l(worm, '#ffb793', 8, 0.81);
    a += c(1169, 708, 13, blush) + el(1382, 681, 28, 16, '#f9906b', '', 1, 1, 'rotate(-27 1382 681)');
    art(5, 82, 'Pilze, Laub und Regenwurm', [987, 311, 607, 451], a);
  }
  function warbler(x, y, s, a, flying = false) {
    let b = '';
    if (flying) b += p('M-42 -53C-79 -149 -151 -169 -147 -255Q-20 -194 43 -48Z', '#998263');
    else b += l('M-23 45L-16 94 6 94 M37 29L32 100 59 98', '#b35337', 8);
    b += p('M-125 -7L-298 17 -201 32 -268 57 -62 35Z', '#635042', gold, 2);
    b += p('M-176 6Q-133 -63 -11 -65Q59 -145 107 -84Q130 -41 98 -2Q35 101 -57 66Z', '#b69972', cream, 2);
    b += p('M-152 17Q-44 66 8 -13Q49 -53 110 -26Q31 106 -72 61Z', '#ffe8b7');
    b +=
      p('M109 -55L184 -41 111 -31Z', black) +
      l('M110 -44L171 -41', cream, 2) +
      c(78, -61, 13, cream) +
      c(78, -61, 10, black) +
      c(81, -65, 3, cream);
    if (!flying) {
      b +=
        p('M-190 0Q-117 -93 6 -51Q-9 24 -190 0Z', '#71674f') +
        seq(6, (i) => l('M' + (-177 + i * 19) + ' ' + (-6 - i * 7) + 'Q-49 -48 -4 -21', gold, 1.7, 0.64));
    } else {
      b += p('M-73 -14C-175 -92 -230 -164 -239 -306Q-66 -279 -12 -107L24 -14Z', '#948467', cream, 2);
      b += seq(7, (i) =>
        p(
          'M-61 -53 Q-151 -93 ' + (-241 + i * 19) + ' ' + (-297 + i * 8) + ' Q' + (-182 + i * 13) + ' -231 -33 -44Z',
          i % 2 ? '#736249' : '#584b43',
          '#c9b17d',
          1.8,
        ),
      );
      b += p('M-81 -75Q-92 -97 -61 -94Q-83 -117 -53 -137Q-23 -116 9 -20Q-43 0 -81 -75Z', '#af9a74');
    }
    return g(b, tr(x, y, a, s));
  }
  function fruits(x, y, r) {
    let q = l('M0 164Q15 63 -45 31 M0 141Q3 64 41 16 M-33 48L4 -1 M5 100L78 62', '#d97b47', 5);
    q += seq(31, (i) => {
      let t = rad(i * 137.5),
        u = 15 * Math.sqrt(i);
      return g(
        c(0, 0, 18, '#28364b', '#798986', 2) + el(-8, -8, 6, 3, '#9cc8ba') + c(5, 2, 4, black),
        tr(u * Math.cos(t), u * Math.sin(t) * 0.67 + 7, 27),
      );
    });
    return g(q, tr(x, y, 0, r));
  }
  // 6 Hedgerow in a meadow
  {
    let b = halo(520, 434, 610, '#a4bf3a', 'meadow');
    b += p('M-80 682Q101 517 248 509 Q507 380 776 490Q1045 560 1124 664 Q512 945 -80 682Z', '#327059');
    b +=
      p('M-55 666Q82 605 339 571 Q608 698 1015 613 Q550 874 -55 666Z', '#174a3d') +
      flecks(50, 638, 802, 78, 79, ['#71984a', leaf, lime, '#33603c']);
    b += seq(6, (i) =>
      g(
        p('M-8 83L-4 -46 7 -39 10 84Z', '#8a633e') + el(0, -86, 43, 73, '#267558') + el(-6, -117, 32, 55, '#449557'),
        tr(105 + i * 47, 529 - i * 8, 0, rnd(0.5, 1.1)),
      ),
    );
    b += l('M352 732Q273 477 160 356 M331 649Q226 475 57 527 M234 516L330 429 M340 673Q378 533 487 514', '#8d5834', 18);
    b += l('M352 732Q273 477 160 356 M331 649Q226 475 57 527 M234 516L330 429 M340 673Q378 533 487 514', gold, 3.8, 0.74);
    b +=
      leaves(267, 534, -72, 0.68, '#77a547', '#386a43') +
      leaves(235, 511, 36, 0.57, '#9bbc56', '#466a2f') +
      leaves(178, 413, -42, 0.46, leaf, pine) +
      leaves(333, 704, 53, 0.71) +
      leaves(346, 683, 106, 0.51) +
      leaves(291, 601, -133, 0.77, lime, leaf) +
      leaves(327, 662, -94, 0.73);
    b +=
      l('M206 419Q253 471 368 439L430 374 M119 374L178 456 205 482', '#ad7541', 12) +
      l('M207 419Q253 471 368 439L430 374 M119 374L178 456 205 482', gold, 3) +
      leaves(178, 448, -82, 0.43) +
      fruits(133, 375, 0.74) +
      fruits(205, 466, 0.82) +
      fruits(103, 522, 0.62) +
      fruits(405, 562, 0.72) +
      fruits(326, 517, 0.5) +
      fruits(296, 620, 0.43);
    art(6, 63, 'Holunderhecke am Rand der Obstwiese', [-126, -215, 1301, 1311], b);
    art(
      6,
      97,
      'Eine Gartengrasmücke frisst Holunderbeeren',
      [54, 176, 603, 420],
      g(warbler(0, 0, 0.66, 28), 'translate(314 377) scale(-1 1)'),
      { end: 6 },
    );
  }
  // 7 Flying across Europe. The sun and wind fade to reveal Earth.
  {
    let b = defs('meer', ['#478974', '#186469', '#0c595e', '#153f4e']);
    const coast =
      'M44 546Q133 410 326 462Q628 473 758 384Q902 339 972 441Q907 578 754 687Q675 749 563 756Q429 802 258 759Q125 733 65 655Z';
    b += p(coast, grad('meer'));
    b += clip(
      'see',
      coast,
      seq(194, (i) =>
        l(
          'M' + rnd(20, 882) + ' ' + rnd(462, 736) + 'q17 4 ' + rnd(31, 83) + ' -2',
          pick([mint, lime, '#569d97', cream]),
          rnd(0.72, 2.4),
          rnd(0.11, 0.7),
        ),
      ),
    );
    b += p(
      'M112 447Q242 325 360 299Q565 291 720 384Q876 463 972 437Q852 561 752 547Q650 534 618 592Q600 628 467 589Q321 604 225 549Q110 489 112 447Z',
      '#eda958',
    );
    b += p(
      'M104 455Q243 316 382 297Q518 270 753 389Q883 451 967 430Q845 533 714 515Q638 500 595 563Q580 592 472 564Q191 561 104 455Z',
      '#33654b',
    );
    b +=
      l('M167 526Q388 665 461 601Q598 640 620 601Q646 547 750 560Q854 583 958 479', mint, 4, 0.65) +
      l('M127 517Q216 624 378 639 M664 616Q859 629 897 569', mint, 4, 0.5);
    art(7, 50, 'Ein Küstenstreifen mit Feldern und Meer', [1, 188, 1125, 729], b, { end: 7 });
    let a =
      halo(313, 313, 386, '#e99832', 'sun') +
      defs('gelb', [cream, gold, '#e09549']) +
      c(313, 313, 147, grad('gelb')) +
      circles(313, 313, 154, 3, cream);
    a += seq(42, (i) => g(l('M0 -187v-' + rnd(4, 21), gold, 1.7, 0.64), tr(313, 313, (i * 360) / 42)));
    a += seq(4, (i) => g(l('M179 310Q347 53 572 157T877 211', mint, 1.6, 0.6), tr(12 * i, 11 * i)));
    art(7, 30, 'Aufbruch im Spätsommer', [-110, -99, 1211, 838], a, { end: 7 });
    let q = warbler(545, 226, 0.76, -10, true) + warbler(756, 163, 0.33, -5, true) + warbler(802, 239, 0.22, 6, true);
    art(7, 96, 'Über die Küste nach Süden', [170, -65, 772, 545], q);
  }
  // 8 Mediterranean, the Sahara and equatorial Africa
  {
    let b = halo(1102, 440, 573, '#38a490', 'halo') + defs('sea', ['#35a79e', '#12898f', '#195776', '#092844'], 'r');
    b += c(1102, 443, 368, grad('sea'), mint, 4) + circles(1102, 443, 378, 3, mint);
    const disc = 'M734 443A368 368 0 1 1 1470 443A368 368 0 1 1 734 443';
    let maps =
      seq(5, (i) => el(1102, 443, 51 + i * 63, 368, 'none', '#71e1da', 1, 0.29)) +
      seq(10, (i) => l('M674 ' + (75 + 75 * i) + 'q434 ' + (i - 5) * 22 + ' 861 0', mint, 1.4, 0.33));
    const africa =
      'M942 408L976 389 1035 391 1047 380 1072 392 1077 414 1119 432 1134 423 1167 431 1195 433 1221 485 1253 522 1298 511 1281 540 1237 574 1216 616 1228 651 1208 683 1186 687 1186 714 1139 774 1108 774 1086 717 1076 679 1050 632 1060 591 1032 559 994 550 942 578 897 548 866 503 873 472Z';
    const asia =
      'M1106 61L1201 38 1245 89 1280 89 1288 71 1357 74 1382 49 1501 143 1495 291 1530 331 1474 394 1447 456 1418 436 1403 444 1390 507 1374 527 1353 458 1332 451 1338 429 1305 417 1290 396 1275 409 1300 437 1313 435 1315 453 1297 474 1256 492 1236 472 1219 439 1206 424 1224 398 1206 393 1184 394 1161 381 1139 387 1141 366 1168 362 1163 351 1150 361 1104 342 1115 365 1096 371 1082 333 1059 340 1077 376 1064 382 1047 359 1034 335 1003 341 995 374 984 365 966 372 950 337 976 316 923 269 959 209 1015 230 1043 219 1067 186 1023 184 1026 153 1068 129Z';
    maps += p(asia, '#4e9364', mint, 2) + p(africa, '#89b065', lime, 2);
    maps += p('M1277 620L1296 608 1287 658 1261 691 1248 676 1258 645Z', '#78ac58', lime, 2);
    let land = p('M813 412Q991 293 1227 414L1305 504Q1118 446 970 505L836 512Z', '#e7b65a');
    land += p('M806 407Q1008 482 1217 436L1294 513Q1028 468 833 545Z', '#ef9d59', '', 1, 0.86);
    land += p('M851 554Q941 525 1087 552T1263 536L1246 606Q1141 578 1103 660L932 612Z', '#3c8b59');
    land += p('M951 581Q1096 546 1162 578Q1142 648 1048 656Z', '#247a53');
    land +=
      p('M1031 688L1073 653 1148 680 1145 788 1109 786Z', '#e59e61') +
      l('M1160 430Q1147 481 1164 492T1145 527L1152 578', '#218482', 3.3);
    land += flecks(897, 394, 314, 375, 196, [lime, leaf, '#df9f57', mint]);
    maps += clip('afrika', africa, land);
    maps += l(
      'M740 471Q811 480 834 455 M753 489Q816 499 836 489 M1286 728Q1313 705 1351 712 M1331 647L1401 646',
      mint,
      2.6,
      0.74,
    );
    maps += clip('as', asia, flecks(775, 108, 711, 373, 163, [mint, lime, '#528342']));
    maps += p(
      'M1108 392L1126 392 1110 399Z M1082 385L1099 386 1086 393Z M1190 383L1203 387 1190 390Z M1384 529L1390 540 1383 546 1379 541Z',
      lime,
    );
    b += clip('stern', disc, maps);
    b += seq(12, (i) => star(rnd(748, 1555), rnd(110, 813), rnd(3, 8), cream));
    art(8, 21, 'Die Erde mit Europa, Afrika und dem Indischen Ozean', [482, -188, 1264, 1277], b);
    let a = '';
    const d = 'M1066 276 C1190 310 1041 350 993 396 Q898 469 1016 552';
    a += l(d, '#f3a347', 6, 0.87) + l(d, cream, 4.2, 1, 'stroke-dasharray="0.5 9"');
    a += g(warbler(0, 0, 0.27, 12, true), tr(967, 481, 61));
    a += halo(1016, 552, 74, '#ffd749', 'gold') + circles(1016, 552, 18, 3, gold) + c(1016, 552, 9, cream);
    a += seq(3, (i) => g(l('M770 691C584 550 954 83 1365 105Q1512 124 1482 295', gold, 1.4, 0.74), tr(i * 7, i * 10)));
    a += seq(3, (i) => g(l('M914 757Q1338 810 1495 430', lime, 1.5, 0.87), tr(10 * i, 8 * i)));
    art(8, 94, 'Eine mögliche Zugroute zwischen Europa und Afrika', [431, 34, 1248, 812], a);
  }
  return finish([
    [
      'Die Biene',
      'Wen ernährt',
      'eine Biene?',
      null,
      'L',
      'Schauen Sie auf die gelben Körnchen am Hinterbein. Diese Biene sammelt Pollen für ihren Nachwuchs. Aber auch ein Vogel, der diese Biene nie trifft, kann von ihrem Blütenbesuch profitieren.',
      { y: 352, w: 596, size: 92, shade: 62 },
    ],
    [
      'Bestäubung',
      'Pollen auf',
      'Reisen',
      'Beim Blütenbesuch streift die\nBiene Pollen ab. Bleibt er auf\neiner passenden Narbe haften,\nist die Blüte bestäubt.',
      'R',
      'Die Narbe sitzt in der Mitte unserer Apfelblüte. Oft bringt die Biene Pollen von einer anderen Apfelsorte mit. An den feinen Haaren ihres Körpers bleiben Körnchen hängen, die sie beim Weiterfliegen mitnimmt.',
      { x: 905, y: 252, w: 615, size: 90, shade: 57 },
    ],
    [
      'Fruchtbildung',
      'Wie ein Apfel',
      'entsteht',
      'Nach der Befruchtung entwickeln\nsich die Kerne. Das Gewebe\num sie herum wächst zum\nsaftigen Fruchtfleisch heran.',
      'L',
      'Aus einem passenden Pollenkorn wächst ein Pollenschlauch bis zur Samenanlage. Durch ihn gelangen die männlichen Keimzellen zur Befruchtung. Im Bild liegen der Frühling und der Spätsommer auf einem Zweig. In der Natur braucht dieser Wandel Monate.',
      { x: 108, y: 286, w: 470, size: 69, bodySize: 30.5, shade: 77 },
    ],
    [
      'Nahrung',
      'Ein Fest',
      'für die Amsel',
      'Im Herbst picken Amseln an\nreifen Äpfeln. Die Frucht liefert\nihnen Zucker und Wasser.',
      'R',
      'Wir haben eine Antwort auf die erste Frage gefunden. Dass ein Vogel an einem Apfel picken kann, verdankt er auch der Bestäubung im Frühjahr. Von anderen Früchten, etwa Holunderbeeren, schlucken Amseln die Samen mit und tragen sie weiter.',
      { x: 956, y: 277, w: 566, size: 88, shade: 75 },
    ],
    [
      'Bodenleben',
      'Was zu',
      'Boden fällt',
      'Pilze und Bakterien\nzersetzen Fallobst und\nBlätter. Regenwürmer ziehen\nPflanzenreste in die Erde.',
      'L',
      'Die Reste unter dem Apfelbaum sind für viele Bodenbewohner eine Mahlzeit. Beim Abbau werden Nährstoffe frei, die der Baum über seine Wurzeln wieder aufnehmen kann. Auch unter unseren Füßen setzt sich das Nahrungsnetz fort.',
      { x: 107, y: 256, w: 459, size: 87, shade: 87 },
    ],
    [
      'Hecke',
      'Vorrat für',
      'die Reise',
      'Am Rand der Obstwiese\nwächst Holunder. Viele\nGartengrasmücken fressen vor\nihrem Zug die dunklen Beeren.',
      'R',
      'Auch Holunderblüten bekommen Besuch von Insekten. Seine Beeren sind im Spätsommer reif, gerade wenn die Gartengrasmücke Fettreserven aufbaut. Der kleine Vogel wird für seine Reise sehr viel Energie brauchen.',
      { x: 1019, y: 252, w: 493, size: 90, shade: 68 },
    ],
    [
      'Vogelzug',
      'Weit über',
      'das Meer',
      'Gartengrasmücken ziehen von\nEuropa über das Mittelmeer und\ndie Sahara. Südlich der Wüste\nverbringen sie den Winter.',
      'R',
      'Eine Hecke ist für diesen Vogel nur eine Station im Jahr. Er braucht auch Rastplätze unterwegs und geeignete Lebensräume in Afrika. Die Landschaften sind weit voneinander entfernt, der Vogel nutzt sie alle.',
      { x: 955, y: 252, w: 587, size: 90, shade: 57 },
    ],
    [
      'Globales Ökosystem',
      'Ein Netz',
      'um die Erde',
      'Bienen helfen Pflanzen, Früchte\nzu bilden. Zugvögel verbinden die\nNahrungsnetze mehrerer Kontinente.',
      'L',
      'Unsere Apfelblüte konnte dank der Biene Nahrung für eine Amsel liefern. Die Gartengrasmücke aus der Nachbarhecke verbindet auf ihrem Zug sogar zwei Kontinente. Die Linie zeigt eine mögliche Route. So wirken Bestäubung und Vogelzug auf ganz verschiedenen räumlichen Ebenen zusammen.',
      { y: 236, w: 582, size: 90, shade: 76 },
    ],
  ]);
}
