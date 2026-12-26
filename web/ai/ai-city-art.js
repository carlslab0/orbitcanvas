// The same 400-unit coordinate space and editable objects as illustration().
export function cityArt(visual, {add,disk,symbol,stroke,spark}, colors, second) {
  const {accent, dark, deep, ink, light, pop} = colors;
  const cream = '#fff8e6';

  if (visual === 'tram') {
    // Front elevation with a diamond pantograph, lit route panel and rails.
    disk(200,192,166,accent);
    stroke([[17,26],[171,42],[229,42],[383,26]],ink,3);
    stroke([[200,102],[151,72],[151,72],[200,42],[200,42],[249,72],[249,72],[200,102]],cream,5);
    stroke([[171,42],[229,42]],ink,6);
    spark(second ? 356 : 44,84,42,ink);
    for (const side of [-1,1]) {
      stroke([[200+side*54,305],[200+side*135,380]],ink,7);
    }
    for (const [y,w] of [[342,112],[368,150]]) stroke([[200-w,y],[200+w,y]],ink,4,70);
    add('shape',107,295,186,35,dark);
    add('shape',85,94,230,220,second ? light : pop);
    add('shape',97,106,206,125,dark);
    stroke([[165,123],[235,123]],pop,9);
    const panes = second ? [110,173,236] : [110,204];
    for (const x of panes) {
      add('shape',x,141,second ? 54 : 86,77,light);
      symbol('parallelogram',x+(second ? 26 : 40),179,second ? 32 : 46,77,cream);
    }
    stroke([[86,242],[200,264],[200,264],[314,242]],accent,6);
    for (const x of [126,274]) {
      disk(x,276,19,dark);
      disk(x,276,13,cream);
    }
    symbol(second ? 'bolt' : 'diamond',200,285,26,24,dark);
    stroke([[88,312],[312,312]],dark,10);
    stroke([[151,317],[249,317]],light,6);
  }

  if (visual === 'fox') {
    // Slanted ears and layered cheek planes form a pointed winter coat.
    disk(200,199,169,accent);
    if (!second) spark(200,64,54,cream);
    for (const side of [-1,1]) {
      const ear = second ? 22 : 15;
      symbol('triangle',200+side*108,117,129,161,pop,side*ear);
      symbol('triangle',200+side*108,139,79,106,dark,side*ear);
    }
    symbol('trapezoid',200,173,340,104,pop);
    symbol('triangle',200,290,340,132,cream,180);
    symbol('triangle',200,277,164,108,pop,180);
    for (const side of [-1,1]) {
      const x = 200+side*61;
      if (second && side === 1) {
        stroke([[x-22,201],[x,219],[x+22,201]],dark,8);
      } else {
        add('circle',x-24,194,48,20,dark,{rotation:-side*21});
        disk(x-3,201,4,cream);
      }
      add('circle',x+side*12-14,174,28,8,cream,{rotation:-side*22});
      for (let i=0; i<2; i++) {
        stroke([[200+side*108,252+i*11],[200+side*165,246+i*28]],dark,3);
      }
    }
    symbol('triangle',200,330,43,27,dark,180);
    add('circle',179,309,42,16,dark);
    stroke([[193,315],[201,315]],cream,3);
    if (second) {
      // The night driver's cap slips down over one eye.
      add('circle',117,60,220,102,dark,{rotation:18});
      add('shape',130,113,168,53,dark,{rotation:18});
      add('circle',109,141,195,42,dark,{rotation:18});
      stroke([[134,117],[289,167]],light,7);
      disk(222,108,22,pop);
      symbol('star',222,107,30,30,dark,18);
    }
  }

  if (visual === 'skyline') {
    // A stepped radio tower and a lower waterfront in front of a rising moon.
    const moon = second ? 153 : 247;
    disk(moon,146,125,pop);
    spark(second ? 290 : 110,54,46,ink);
    spark(second ? 353 : 47,101,28,ink);
    const tower = second ? 225 : 175;
    const buildings = second
      ? [[29,201,54],[77,139,68],[137,183,71],[253,165,81],[318,220,54]]
      : [[29,215,58],[67,163,90],[204,180,61],[246,122,67],[301,209,71]];
    for (const [i,[x,y,w]] of buildings.entries()) {
      add('shape',x,y,w,299-y,i%2 ? deep : accent);
      const start = x+(i===0 ? 12 : 23);
      for (const column of i===2 ? [x+25] : [start,start+15]) {
        stroke([[column,y+17],[column,y+(i%2 ? 80 : 46)]],light,5);
      }
    }
    stroke([[tower,34],[tower,92]],accent,4);
    disk(tower,33,7,ink);
    add('shape',tower-18,72,36,64,dark);
    add('shape',tower-37,101,74,198,dark);
    for (const dx of [-17,0,17]) stroke([[tower+dx,124],[tower+dx,263]],dx ? light : pop,6);
    stroke([[16,298],[384,298]],ink,7);
    for (let i=0; i<5; i++) {
      const x = moon + (i%2 ? 10 : -14), r = 83-i*15;
      stroke([[x-r,315+i*14],[x+r,315+i*14]],i%2 ? ink : pop,6);
    }
  }
}
