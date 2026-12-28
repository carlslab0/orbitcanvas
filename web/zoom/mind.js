import { create, g, tr, p, l, el, c, star, defs, grad, clip, seq, rad, rect } from './art-kit.js';

export function mind() {
  const ink = '#1c102c',
    gold = '#ffd296',
    lit = '#fff4d8',
    lil = '#bc99ff',
    mint = '#84e1ce',
    coral = '#f77280',
    pink = '#ffb7bb',
    plum = '#521e52',
    sea = '#2f5884';
  const { art, finish, prev, rnd, pick, dust } = create({
    id: '03',
    title: 'Wann hörst du den Vogel?',
    name: 'Von einer Nervenzelle zum menschlichen Bewusstsein',
    deep: ink,
    gold,
    ivory: lit,
    body: '#fae6ec',
    glow: '#572047',
    seed: 783,
    place: [
      [75, 98],
      [540, 15],
      [30, 143],
      [570, 160],
      [25, 75],
      [83, 180],
      [570, 224],
    ],
  });
  let ca = [lil, pink, mint, gold],
    CC = (x, y, r, s = 1) => tr(x, y, r, s);
  function light(id, x, y, r, color, a = 0.62) {
    return defs(id, [color + ':' + a, color + ':' + a * 0.48, color + ':0'], 'r') + c(x, y, r, grad(id));
  }
  const cable = (d, col = gold, sw = 6) => l(d, col, sw * 3, 0.16) + l(d, col, sw, 0.81) + l(d, lit, sw * 0.23, 0.99);
  const spark = (x, y, r, t = gold) =>
    c(x, y, r * 3.1, t, '', 1, 0.19) + c(x, y, r * 1.6, t, '', 1, 0.53) + c(x, y, r, lit);
  function dend(x, y, angle, n, R, C) {
    if (n <= 0) return c(x, y, 3, C) + star(x, y, rnd(4, 9), C);
    const t = rad(angle),
      a = x + Math.cos(t) * R,
      b = y + Math.sin(t) * R,
      qx = x + Math.cos(t + 0.43) * R * 0.4,
      qy = y + Math.sin(t + 0.43) * R * 0.4;
    const path = 'M' + x + ' ' + y + ' Q' + qx + ' ' + qy + ' ' + a + ' ' + b;
    let branches = l(path, C, n * n * 1.13, 0.91) + l(path, lit, n * 0.62, 0.71) + c(a, b, n * 2.35, C);
    if (rnd() < 0.15) branches += spark(a, b, n * 1.8);
    return (
      branches +
      dend(a, b, angle - rnd(9, 43), n - 1, R * rnd(0.54, 0.87), C) +
      dend(a, b, angle + rnd(11, 58), n - 1, R * rnd(0.58, 0.88), C)
    );
  }
  function neuron(x, y, color, s, id, lev = 3, r = 0) {
    let b = light('n' + id, 0, 0, 200, color, 0.52);
    for (let i = 0; i < 8; i++) {
      if (i === 3) continue;
      b += dend(0, 0, i * 45 + rnd(-14, 14), lev, rnd(80, 124), color);
    }
    const soma =
      'M-14 -73Q1 -46 41 -66L33 -40Q88 -29 92 3Q64 16 70 69Q18 32 -10 97Q-33 42 -102 71Q-45 14 -89 -28Q-36 -16 -14 -73Z';
    b +=
      p(soma, color, lit, 1.3, 0.96) +
      c(0, 0, 46, plum, gold, 4) +
      c(-3, 1, 29, coral, pink, 2) +
      c(-12, -7, 11, lit) +
      c(0, 0, 57, 'none', pink, 1.5, 0.9) +
      seq(29, (i) => g(c(0, -50, rnd(0.5, 2.1), lit), tr(0, 0, (i * 360) / 29)));
    return g(b, tr(x, y, r, s));
  }
  {
    let b =
      light('glow', 1140, 403, 466, coral, 0.25) +
      seq(3, (i) => c(1140, 403, 302 + i * 29, 'none', pink, 1, 0.28)) +
      seq(140, (k) =>
        g(
          l('M0 -374v' + (k % 10 ? 8 : 18), k % 10 ? coral : lit, 1.5, k % 10 ? 0.54 : 0.77),
          tr(1140, 403, (k * 360) / 140),
        ),
      );
    art(1, 63, 'Signalumfeld der Nervenzelle', [550, -97, 1215, 1050], b, { end: 2 });
    let neuronBody = neuron(1140, 403, coral, 1, 'origin', 4);
    art(1, 80, 'Zellkörper, Zellkern und Dendriten', [625, -120, 1090, 1063], neuronBody);
    art(
      1,
      76,
      'Anfang des Axons',
      [779, 346, 460, 433],
      cable('M1112 425 Q996 453 1022 563 T938 679 Q898 670 839 705', gold, 19) +
        seq(7, (k) => g(el(0, 0, 4, 8, lit), tr(1021 + Math.cos(k / 2) * 6, 520 + 11 * k, 22))),
    );
    art(
      1,
      79,
      'Eingehende Reize',
      [632, 18, 991, 809],
      seq(31, () => {
        let t = rnd(0, 6.28),
          R = rnd(160, 319);
        return spark(1140 + R * Math.cos(t), 403 + R * Math.sin(t), rnd(1.7, 4.7), pink);
      }),
      { end: 2 },
    );
  }
  {
    let [x, y] = prev(2, 839, 705);
    let path = 'M' + x + ' ' + y + 'C478 515 441 407 360 419 S201 461 197 554 S300 702 208 745';
    let b = cable(path, gold, 13);
    for (let [x, y, t] of [
      [486, 474, 30],
      [413, 433, 24],
      [323, 426, -18],
      [242, 456, -31],
      [201, 532, -78],
      [217, 619, -114],
      [243, 698, -84],
    ]) {
      b += g(
        rect(-37, -24, 74, 48, '#713c79', lil, 2, 21) +
          rect(-27, -22, 54, 10, '#e5b3fc', '', 0, 8, 0.8) +
          seq(6, (i) => l('M' + (-24 + i * 9) + ' -19q12 18 2 38', lil, 2, 0.75)),
        tr(x, y, t),
      );
    }
    art(2, 70, 'Erregungsleitung und Myelinscheiden', [104, 351, 507, 472], b);
    let a = light('pulse', 256, 454, 184, gold, 0.4) + spark(278, 439, 10) + star(278, 439, 35, lit);
    a += l('M457 575C389 621 286 546 288 483Q323 535 339 532 M288 483Q277 517 285 545', mint, 4, 0.85);
    a += l('M368 287H421L444 302 455 174 471 355 488 268 501 287H551', lit, 3);
    art(2, 87, 'Ein elektrischer Impuls', [62, 93, 551, 612], a, { end: 2 });
  }
  {
    const [x, y] = prev(3, 208, 745);
    let b =
      'M' +
      x +
      ' ' +
      y +
      ' Q671 490 746 484 C844 475 829 268 1010 270 C1123 272 1143 609 1031 612 C893 616 859 519 762 517 Q694 523 669 487Z';
    let bulb =
      defs('pre', ['#e97582', '#963764', '#552654'], 'd') +
      p(b, grad('pre'), pink, 3) +
      l('M683 501Q774 529 860 404Q931 290 1000 324', gold, 4, 0.77);
    for (let [x, y] of [
      [936, 402],
      [1005, 350],
      [1031, 430],
      [1014, 518],
      [910, 492],
      [1069, 478],
      [1070, 396],
    ]) {
      bulb +=
        c(x, y, 27, plum, gold, 2) +
        seq(6, (k) => c(x + 13 * Math.cos(k * 1.047), y + 13 * Math.sin(k * 1.047), 4.4, gold));
    }
    art(3, 65, 'Präsynaptisches Endknöpfchen', [635, 245, 503, 409], bulb);
    let m =
      defs('post', ['#8bddcd', '#397994', '#244067'], 'h') +
      p(
        'M1244 451C1232 245 1156 235 1164 330 Q1217 470 1153 578 Q1111 686 1209 624 Q1336 543 1425 639 L1516 737 Q1516 686 1419 585 Q1371 537 1244 451Z',
        grad('post'),
        mint,
        3,
      );
    for (let [j, [x, y, t]] of [
      [1164, 344, -14],
      [1179, 412, -5],
      [1174, 481, 8],
      [1157, 555, 14],
    ].entries()) {
      m += g(p('M19 -27L-14 -27Q-36 -19 -15 -10L0 0 -19 12Q-39 24 -14 28H19Z', '#36879a', lit, 2), tr(x, y, t));
    }
    art(3, 60, 'Rezeptoren der zweiten Zelle', [1098, 199, 487, 572], m);
    let sh = seq(20, (i) => spark(rnd(1080, 1164), rnd(328, 559), rnd(2, 5)));
    art(3, 72, 'Botenstoffe im synaptischen Spalt', [1040, 280, 179, 340], sh);
    art(
      3,
      55,
      'Synapse im Detail',
      [611, 7, 1009, 893],
      seq(4, (i) => el(1090, 446, 366 + 24 * i, 310 + 32 * i, 'none', mint, 1.7, 0.3 - i * 0.05)) +
        dust(190, 722, 147, 778, 589, ca, 0.5, 2.4),
      { end: 3 },
    );
  }
  {
    let [x, y] = prev(4, 1516, 737);
    let neb = light('neb', 526, 436, 450, '#ad4099', 0.33);
    let pts = [
      [219, 289],
      [341, 204],
      [563, 178],
      [819, 216],
      [306, 637],
      [664, 699],
      [208, 485],
      [402, 286],
      [515, 588],
      [820, 463],
      [797, 755],
      [350, 684],
    ];
    let lines = '',
      bb = '';
    for (let [i, [a, b]] of pts.entries()) {
      const [u, v] = pts[(i + 3) % pts.length];
      let d = 'M' + a + ' ' + b + 'Q' + (a + u) / 2 + ' ' + (b + rnd(-109, 114)) + ' ' + u + ' ' + v;
      lines += cable(d, i % 2 ? mint : pink, rnd(1, 2.9));
      bb += neuron(a, b, pick([coral, mint, lil]), rnd(0.27, 0.55), i, 2, i * 39);
    }
    lines += cable(
      'M' + x + ' ' + y + ' Q807 568 820 463Q829 364 819 216Q696 100 563 178T341 204 M402 286Q367 598 306 637',
      gold,
      4.3,
    );
    art(4, 45, 'Leitungsbahnen', [-125, -83, 1167, 1052], lines);
    art(4, 46, 'Verbund aus Nervenzellen', [-125, -83, 1167, 1052], bb);
    art(4, 38, 'Erregungsmuster', [56, -51, 959, 1025], neb, { end: 4 });
  }
  {
    let outline =
      'M728 527 C608 465 625 338 703 307 Q689 231 791 198 Q828 118 925 128 Q988 86 1049 125 Q1157 81 1201 156 Q1294 147 1332 247 Q1447 257 1450 356 C1542 463 1456 593 1311 562 Q1200 691 990 653 Q883 674 811 605 Q697 622 728 527Z';
    let gyri = [
      'M708 314Q804 239 842 303T942 342 Q990 295 945 257 Q873 175 948 134',
      'M778 204Q818 206 816 240 M981 115Q952 220 1042 232 T1099 326',
      'M1052 127Q1129 161 1079 201 M1207 156C1129 151 1106 228 1159 269T1276 267 Q1340 236 1333 320',
      'M1442 374Q1440 319 1378 342 Q1299 381 1248 318 M1469 459Q1444 548 1366 490 Q1316 446 1270 459',
      'M1257 561Q1281 489 1209 511T1088 559 Q1047 630 1109 639',
      'M721 524Q761 457 829 527 T909 603 M921 443 C1026 374 1070 443 1160 391 S1247 427 1316 406',
      'M1161 395Q1121 375 1177 325 M1382 357Q1433 410 1367 458',
      'M1027 640Q985 604 1025 542T965 488 M739 376Q832 344 838 417 T885 486 M806 590Q818 564 778 544',
      'M1146 610Q1125 592 1184 563 M1263 183Q1238 254 1187 204 M973 348 Q1044 319 1030 258',
    ];
    let brain = defs('cortex', ['#66205d', '#813871', '#bc526f', '#e89180'], 'd') + p(outline, grad('cortex'), pink, 4);
    for (let d of gyri) brain += l(d, '#ffa593', 28, 0.39) + l(d, '#602254', 15, 0.78) + l(d, plum, 4, 0.86);
    brain += clip('fol', outline, dust(350, 663, 96, 833, 578, [lil, gold, lit, coral], 0.74, 2.4));
    let stem =
      defs('hind', ['#8c3a6e', '#431841'], 'd') +
      p('M985 470Q1063 510 1060 620L1044 756 966 761 Q971 638 829 576Z', grad('hind'), coral, 3) +
      p('M697 508 C592 541 691 728 857 690 C991 604 833 505 697 508Z', '#904b87', lil, 3) +
      seq(10, (i) => l('M' + (676 + i * 8) + ' ' + (566 + i * 11) + ' q70 -74 155 -7', pink, 3, 0.78));
    art(5, 35, 'Kleinhirn und Hirnstamm', [560, 445, 575, 336], stem, { end: 5 });
    art(5, 36, 'Falten der Großhirnrinde', [585, 78, 942, 651], brain);
    let path =
      'M830 518Q944 522 1020 396T1256 310Q1288 397 1384 393M1245 310Q1184 173 1097 214T945 279M1378 393Q1218 523 1106 561T832 518';
    let a = cable(path, gold, 3.8);
    for (let [x, y, j] of [
      [830, 518, 1],
      [1256, 310, 2],
      [1097, 214, 3],
      [1384, 393, 4],
      [1106, 561, 5],
    ])
      a += light('ar' + j, x, y, 97, gold, 0.42) + spark(x, y, 10) + star(x, y, 23);
    art(5, 57, 'Verbindungen zwischen Hirnregionen', [705, 92, 816, 624], a);
  }
  {
    let outline =
      'M316 860Q492 775 415 577 C251 428 317 111 589 84 C841 68 951 235 910 423 Q904 443 966 514 Q991 552 926 550 L931 585 Q925 601 901 604 Q923 613 915 628 L899 641 Q911 726 820 704 L729 690 Q694 764 786 867Z';
    let b = defs('skin', ['#974564', '#d46768', '#fc9a72', '#bc5966'], 'd') + p(outline, grad('skin'), pink, 2.6);
    b +=
      p('M321 863Q461 807 417 581 Q478 652 609 656Q586 772 653 864Z', '#813954') +
      p('M712 681Q802 704 847 706Q757 708 710 749Z', '#783550') +
      p('M291 865Q421 738 489 752Q592 832 722 777L802 831 852 906Q530 976 211 890Z', '#2e465d', mint, 3);
    b += l('M389 802Q590 893 742 816 M351 820Q588 918 790 837', mint, 5, 0.64);
    b += p(
      'M472 607Q348 599 308 494 C262 384 242 299 335 202 C360 101 445 86 498 84 C600 -12 821 65 900 166 Q1023 338 796 391Q727 410 721 540L688 554 Q641 425 595 509 Q593 610 472 607Z',
      '#391842',
      lil,
      3,
    );
    b += seq(10, (i) => l('M' + (322 + i * 9) + ' ' + (407 + i * 16) + ' q6 -316 385 -304', coral, 1.8, 0.47));
    b +=
      p('M819 462Q870 417 902 449 Q874 439 819 471Z M822 503Q859 514 899 489Q873 536 822 503Z', '#491941') +
      l('M830 505Q869 529 899 489 M889 496L903 481 M878 502L891 482', ink, 3.6) +
      l('M916 542Q926 535 941 542 M901 604L869 594', '#803556', 4) +
      p('M870 594Q899 580 930 584L902 604 915 614Q895 621 870 594Z', '#a5385c');
    b +=
      p('M676 580C641 643 552 513 617 472 Q670 449 692 519Z', '#e18377', pink, 4) +
      l('M610 510C627 455 680 500 666 535Q644 491 636 525T654 561', '#883456', 7) +
      c(651, 588, 11, gold) +
      c(649, 584, 4, lit);
    let coat =
      defs('coat', ['#2e465d', '#334057', '#2a273c']) +
      p('M419 775Q213 787 163 974Q96 1170 87 1548H987Q957 1101 822 835L711 787Z', grad('coat'), mint, 3) +
      p('M322 856Q244 992 244 1403H447Q531 919 322 856Z', '#416770') +
      l('M267 1306Q375 1161 388 968 M747 939Q703 1162 773 1277 M322 908Q266 944 252 1005', mint, 4, 0.77);
    art(6, 22, 'Jacke der Zuhörerin', [30, 729, 1033, 857], coat);
    art(6, 23, 'Eine Zuhörerin im Profil', [181, 8, 881, 1003], b);
    let d = 'M655 528Q631 459 602 430T553 374Q521 363 534 415Q565 425 581 445';
    art(
      6,
      69,
      'Von der Hörbahn zur Hörrinde',
      [437, 212, 350, 380],
      cable(d, mint, 4) + spark(651, 526, 7) + light('ear', 655, 515, 89, lit, 0.42) + spark(540, 373, 10),
      { end: 6 },
    );
    art(
      6,
      18,
      'Aufmerksamkeit',
      [55, -175, 1139, 1139],
      seq(4, (i) => c(618, 393, 354 + 22 * i, 'none', pink, 1.55, 0.7 - i * 0.12)),
      { end: 7 },
    );
  }
  {
    let stem = 'M626 1188 Q683 955 718 892 C789 694 877 550 942 421 Q1008 359 1054 344';
    let a = l(stem, '#482841', 21) + l(stem, '#de826d', 3);
    a += l('M836 638Q853 596 1019 549 M774 772 Q741 584 728 588 M931 442Q840 484 789 436', '#df7666', 6);
    const leaf = (x, y, r, s, col) =>
      g(p('M0 0Q15 -56 112 -6Q47 27 0 0Z', col) + l('M0 0Q39 -11 99 -6', gold, 1.8), tr(x, y, r, s));
    for (let [j, [x, y, t]] of [
      [1012, 549, -46],
      [949, 573, 18],
      [849, 594, -78],
      [737, 629, -78],
      [748, 674, 141],
      [810, 448, 158],
      [956, 414, -12],
      [1015, 367, -30],
      [849, 604, 22],
      [972, 386, 18],
      [804, 690, -88],
    ].entries())
      a += leaf(x, y, t, rnd(0.5, 1.21), j % 2 ? mint : '#508391');
    art(7, 11, 'Der Zweig der Amsel', [486, 257, 709, 970], a);
    let black = '#231833';
    let bird =
      p('M-3 -69 C66 -78 68 20 141 51 L262 115 207 117 87 76 C16 100 -79 49 -82 -17 Q-88 -75 -28 -83Z', black, lil, 1.6) +
      p('M-78 -29Q-119 -36 -145 -59L-73 -51 M-75 -29L-137 -22 -74 -15', gold) +
      c(-44, -49, 12, gold) +
      c(-44, -49, 8, black) +
      c(-47, -51, 3, lit) +
      p('M-10 -25Q50 -69 147 58 Q65 72 -10 -25Z', '#4c426e') +
      seq(6, (i) =>
        l(
          'M' +
            i * 6 +
            ' ' +
            (i * 5 - 19) +
            ' Q' +
            (72 + 3 * i) +
            ' ' +
            (14 - 4 * i) +
            ' ' +
            (144 - 9 * i) +
            ' ' +
            (56 + i),
          '#a48abc',
          2.5,
          0.87,
        ),
      ) +
      l('M-20 62L0 99 -12 118 M16 71L41 95 17 112', gold, 5) +
      l('M-14 120l-9 -4 M18 112l-7 12', gold, 3.2);
    art(7, 27, 'Eine singende Amsel', [740, 187, 426, 346], g(bird, tr(875, 344, -8, 0.91)));
    let arcs = '';
    for (let j = 0; j < 5; j++)
      arcs += l(
        'M' +
          (712 - 35 * j) +
          ' ' +
          (288 - 5 * j) +
          'q' +
          (-25 - j * 10) +
          ' ' +
          (35 + j * 6) +
          ' ' +
          (14 - j) +
          ' ' +
          (72 + j * 27),
        gold,
        4.2,
        0.9 - j * 0.12,
      );
    art(7, 67, 'Wellen von Schall', [394, 183, 376, 379], arcs);
  }
  {
    let b =
      defs('dawn', [ink, '#523c78', '#c85e82', '#ffac75', '#542447']) +
      rect(-304, -252, 2355, 1140, grad('dawn')) +
      light('rays', 1237, 413, 534, gold, 0.46);
    b += c(1237, 413, 190, '#ffd9a1') + seq(3, (i) => c(1237, 413, 211 + 18 * i, 'none', gold, 1.7, 0.74 - i * 0.17));
    b += dust(140, -86, -50, 1820, 360, [lit, gold, pink], 0.7, 2.4);
    for (let [x, y, r] of [
      [864, 130, 1.15],
      [1006, 191, 0.82],
      [1426, 234, 0.93],
      [916, 101, 0.72],
    ])
      b += g(p('M-32 -11Q-14 -14 0 0Q15 -16 29 -15Q10 -8 0 6Q-15 -9 -32 -11', lit), tr(x, y, -14, r));
    b +=
      p('M-290 456L110 369 444 456 712 332 958 526 1228 570 1496 465 1612 303 1881 489V852H-290Z', '#96507b') +
      p('M-300 422Q113 313 460 491T987 554 Q1331 542 1588 460L1842 318V882H-300Z', '#653369') +
      p('M-300 557 Q300 492 679 609 T1826 520V980H-300Z', '#392344');
    b +=
      p('M-300 636H1900V1070H-300Z', '#401e42') +
      seq(160, () => {
        let x = rnd(1027, 1557),
          y = rnd(639, 919);
        return l('M' + x + ' ' + y + 'h' + rnd(9, 65), pick([gold, coral, pink]), rnd(1.3, 4), rnd(0.25, 0.68));
      });
    art(8, 3, 'Morgen am See', [-282, -184, 2170, 1300], b);
    let tree = '';
    for (let j = 0; j < 18; j++) {
      let t = tr(rnd(1424, 1831), rnd(640, 829), rnd(-24, 17), rnd(0.45, 1.5));
      tree += g(
        p('M0 94L-10 -233H0L11 83Z', ink) +
          seq(9, () =>
            el(rnd(-69, 75), rnd(-269, -147), rnd(41, 81), rnd(39, 77), pick(['#24213e', '#262849', '#294154'])),
          ),
        t,
      );
    }
    art(8, 6, 'Wald am Ufer', [1133, -27, 942, 1064], tree);
  }
  for (const i of [7, 8]) {
    let h =
      p('M-379 743Q74 644 286 709 Q482 680 690 723T1131 798Q1354 847 1722 772L1845 1227H-379Z', '#1b112c') +
      p('M-360 738Q160 743 463 838T1878 897V1241H-360Z', '#251737');
    h += seq(108, () => {
      let x = rnd(30, 1093),
        y = 743 + Math.max(0, x - 544) * 0.23;
      return g(
        p('M0 14Q-4 -46 7 -74Q1 -29 14 17Z', pick([ink, plum, '#54284c'])),
        tr(x, y, rnd(-48, 47), rnd(0.23, 0.82)),
      );
    });
    if (i === 7)
      h = p('M-257 957Q156 577 512 710T1204 960L1400 1443H-257Z', ink) + l('M316 740Q420 712 555 757', '#ac506b', 4);
    else
      h += seq(37, () => {
        let x = rnd(958, 1849),
          y = 896 + Math.cos(x) * 26;
        return g(
          l('M0 76Q-8 -34 4 -78', ink, 4) + el(4, -98, 8, 33, pick(['#89415a', '#b85862', ink])),
          tr(x, y, rnd(-38, 30), rnd(0.66, 1.59)),
        );
      });
    art(i, 94, 'Gras am Ufer', [-321, 539, 2230, 686], h, { end: i });
  }
  return finish([
    [
      'Die Nervenzelle',
      'Wann hörst du',
      'den Vogel?',
      null,
      'L',
      'Denken Sie an das erste Vogelzwitschern am Morgen. Wir beginnen mitten im Hörsystem bei einer einzelnen Nervenzelle. Ihre feinen Verästelungen, die Dendriten, nehmen Signale von anderen Zellen auf. Was müsste noch geschehen, damit wir den Vogel bewusst hören?',
      { y: 356, size: 89 },
    ],
    [
      'Das Axon',
      'Ein kurzer',
      'Impuls',
      'Erreicht die Spannung am Anfang\ndes Axons eine Schwelle, läuft ein\nelektrischer Impuls die Faser entlang.',
      'R',
      'Die ankommenden Signale können einander verstärken oder abschwächen. Wird die Schwelle erreicht, entsteht ein Aktionspotenzial. Zwischen den isolierenden Myelinhüllen liegen schmale Lücken. Nur dort muss sich das Signal erneuern. So kommt es schneller voran.',
      { x: 917, y: 275, w: 589, size: 90 },
    ],
    [
      'Die Synapse',
      'Über einen',
      'Spalt',
      'An dieser Synapse setzt\nder Impuls Botenstoffe frei.\nSie binden an Rezeptoren\nder nächsten Zelle.',
      'L',
      'Die kleinen Bläschen enthalten chemische Botenstoffe. Wenn sie mit der Zellmembran verschmelzen, gelangen die Moleküle in einen winzigen Spalt. Auf der anderen Seite können sie die Wahrscheinlichkeit erhöhen oder senken, dass die nächste Zelle feuert.',
      { y: 145, w: 522, size: 90 },
    ],
    [
      'Das Netzwerk',
      'Im Takt',
      'des Rufs',
      'Viele Zellen feuern zu\nunterschiedlichen Zeiten.\nIhr gemeinsames Muster verrät\nden Rhythmus des Rufs.',
      'R',
      'Eine einzelne Spitze in der elektrischen Aktivität verrät uns kaum etwas über das Geräusch. Wichtig ist auch, welche Zellen wie oft und zu welchen Zeitpunkten aktiv sind. So lassen sich etwa zwei kurze Rufe von einem langen unterscheiden.',
      { x: 988, y: 252, w: 534, size: 90 },
    ],
    [
      'Die Hörrinde',
      'Ein Klang',
      'nimmt Form an',
      'In der Hörrinde reagieren\nmanche Bereiche stärker auf\nhohe Töne, andere auf tiefe.\nSo entsteht ein Muster.',
      'L',
      'Ein Vogelruf besteht aus vielen Frequenzen, die sich mit der Zeit ändern. Die Sortierung nach Frequenzen beginnt schon im Innenohr und bleibt bis zur Hörrinde erhalten. Die leuchtenden Wege stehen vereinfacht für das Zusammenspiel mehrerer Hirnregionen.',
      { y: 280, w: 510, size: 67 },
    ],
    [
      'Vom Ohr zum Gehirn',
      'Der Weg',
      'ins Gehirn',
      'Im Innenohr verwandeln\nHaarzellen Schwingungen\nin elektrische Signale.\nÜber den Hörnerv gelangen\nInformationen ins Gehirn.',
      'R',
      'Blicken wir vom Gehirn zum Ohr zurück. Der Schall bewegt zunächst das Trommelfell und die Gehörknöchelchen. In der Hörschnecke werden dann die feinen Fortsätze der Haarzellen ausgelenkt. Die Informationen erreichen die Hörrinde über mehrere Zwischenstationen.',
      { x: 1044, y: 243, w: 483, size: 90, bodySize: 30.0 },
    ],
    [
      'Aufmerksamkeit',
      'Die Amsel',
      'am Ufer',
      'Du achtest auf den\nRuf. Das Rauschen\nder Blätter tritt in den\nHintergrund.',
      'R',
      'Vielleicht haben Sie den Vogel beim ersten Blick auf den Zweig schon erkannt. Aufmerksamkeit kann einen Laut aus vielen hervorheben. Erfahrungen helfen, ihn einer vertrauten Quelle zuzuordnen. Beides prägt, wie wir die Szene erleben.',
      { x: 1156, y: 136, w: 391, size: 78 },
    ],
    [
      'Bewusstes Erleben',
      'Ich höre',
      'die Amsel.',
      'Du nimmst den Ruf bewusst wahr\nund kannst ihn beschreiben.\nWie aus den Signalen dieses\nErleben entsteht, ist noch offen.',
      'L',
      'Für das bewusste Hören arbeiten viele Nervenzellen zusammen. Forschende vergleichen zum Beispiel Hirnaktivität bei bewusst gehörten und unbemerkten Tönen. Eine einzelne Zelle erklärt die Erfahrung nicht. Warum der Ruf für Sie so klingt, wie er klingt, ist weiterhin eine offene Frage.',
      { x: 121, y: 144, w: 547, size: 90, shade: 100 },
    ],
  ]);
}
