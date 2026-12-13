// Fictional field notes. Every illustration is made of native Orbit objects.
import { createBlankDeck, newConnection, newEffect, newFrame, newItem, newSection, newStop, parseDeck } from './model.js';
import { chartItems, chartSpec } from './charts.js';
import { storySteps, viewForStop } from './story.js';
import { timelineForStop } from './animation.js';

export function firstFlight() {
  const deck = { ...createBlankDeck(), title: 'First flight · A night on Gull Rock' };
  const navy = '#092841', midnight = '#061d33', coral = '#ff845f', melon = '#ffb17c';
  const foam = '#fdf5db', mint = '#a0ebd6', teal = '#168788', blue = '#13526c';
  let serial = 0, groupId;

  function item(frame, type, x, y, w, h, color, options = {}) {
    const part = newItem(type, { x, y, w, h, color, groupId, ...options });
    part.id = frame.id + '-' + ++serial;
    frame.items.push(part);
    return part;
  }
  const circle = (f, cx, cy, r, color) => item(f, 'circle', cx - r, cy - r, 2 * r, 2 * r, color);
  const rect = (f, x, y, w, h, color) => item(f, 'shape', x, y, w, h, color);
  const line = (f, x, y, w, color, h = 3) => item(f, 'line', x, y, w, h, color);
  function text(f, value, x, y, w, size, color, style = {}) {
    return item(f, 'text', x, y, w, size * 1.35, color, {
      text: value, fontFamily: 'system-ui', fontSize: size, weight: 650, lineHeight: 1.13, ...style,
    });
  }
  function frame(id, x, y, ground) {
    const f = { ...newFrame({ x, y, w: 1280, h: 720, title: '' }), id };
    deck.frames.push(f);
    rect(f, 0, 0, f.w, f.h, ground).locked = true;
    return f;
  }
  const serif = { fontFamily: 'Georgia', weight: 500, spacing: -3 };
  const label = { weight: 720, spacing: 3 };
  function heading(f, chapter, color) {
    text(f, chapter, 74, 57, 700, 21, color, label);
    line(f, 76, 104, 88, color, 3);
  }
  function spark(f, x, y, size, color = foam) {
    return item(f, 'drawing', x, y, size, size, color, { variant: 'spark' });
  }
  function flock(f, x, y, scale, color) {
    groupId = 'flock-' + f.id;
    for (const [left, top, size] of [[0, 35, 44], [57, 3, 60], [142, 0, 36]]) {
      item(f, 'drawing', x + left * scale, y + top * scale, size * scale, size * scale * .48, color,
        { variant: 'pen', strokeWidth: 5 * scale, ink: '0,0 35,4 50,98 50,98 65,6 100,0', rotation: -12 });
    }
    groupId = undefined;
  }
  function sea(f, y, near, far, glint, cx) {
    groupId = 'sea-' + f.id;
    rect(f, 0, y, 1280, 720 - y, far);
    rect(f, 0, y + 74, 1280, 720 - y - 74, near);
    for (const [i, w] of [245, 302, 171, 235, 96, 142, 49].entries()) {
      line(f, cx - w / 2 + (i % 2 ? 10 : -10), y + 8 + i * 18, w, glint, 6);
    }
    for (const [left, top, w] of [[95, 29, 180], [310, 29, 50], [450, 56, 205], [28, 102, 150],
      [305, 131, 197], [675, 111, 54], [1092, 39, 156]]) {
      line(f, left, y + top, w, foam, 3).opacity = 36;
    }
    groupId = undefined;
  }

  // Define the folds by tip and base, then orient an editable triangle along each axis.
  function petrel(f, x, y, scale) {
    groupId = 'petrel-' + f.id;
    function fold(tx, ty, bx, by, width, color) {
      const height = Math.hypot(tx - bx, ty - by);
      item(f, 'drawing', x + (tx + bx - width) * scale / 2, y + (ty + by - height) * scale / 2,
        width * scale, height * scale, color, {
          variant: 'triangle', rotation: Math.round(Math.atan2(ty - by, tx - bx) * 180 / Math.PI + 90),
        });
    }
    fold(-116, -229, -54, 7, 117, blue);
    fold(-322, 128, -120, 25, 68, navy);
    fold(-262, 164, -111, 27, 85, blue);
    fold(-247, 96, 49, -10, 106, '#d7f0df');
    fold(-335, -144, -64, 18, 123, foam);
    fold(-334, -144, -59, 39, 58, mint);
    fold(180, -47, 43, -28, 49, midnight);
    circle(f, x + 47 * scale, y - 8 * scale, 49 * scale, foam);
    fold(-185, 71, 52, -15, 59, foam);
    circle(f, x + 66 * scale, y - 25 * scale, 7.5 * scale, midnight);
    groupId = undefined;
  }

  const opening = frame('flight', 0, 0, navy);
  circle(opening, 912, 341, 313, '#0f3650');
  circle(opening, 912, 341, 276, '#14425b');
  circle(opening, 912, 341, 232, coral);
  for (const [x, y, size] of [[515, 163, 22], [1098, 102, 32], [448, 394, 37],
    [1110, 464, 20], [1186, 366, 16], [668, 76, 17], [583, 424, 16]]) spark(opening, x, y, size);
  sea(opening, 528, midnight, blue, melon, 910);
  petrel(opening, 950, 340, 1.11);
  heading(opening, 'GULL ROCK     /     OCTOBER  13', mint);
  text(opening, 'First', 70, 127, 525, 162, foam, serif);
  text(opening, 'flight.', 70, 268, 510, 166, foam, { ...serif, italic: true });
  text(opening, 'A fable from the night patrol', 76, 476, 555, 28, mint, { weight: 500 });

  const hotel = frame('harbor', 0, 880, melon);
  heading(hotel, '01     /     HARBOR ROAD', navy);
  text(hotel, '17', 64, 101, 510, 262, navy, { ...serif, spacing: -5 });
  text(hotel, 'young petrels', 78, 397, 557, 59, navy, { weight: 760, spacing: -2 });
  text(hotel, 'on the asphalt.', 78, 469, 551, 59, navy, { weight: 500, spacing: -2 });
  text(hotel, 'Did the hotel sign draw them in?', 80, 597, 561, 28, navy, { weight: 500 });
  circle(hotel, 906, 351, 298, navy);
  circle(hotel, 1008, 190, 65, foam);
  circle(hotel, 986, 168, 63, navy);
  flock(hotel, 702, 184, 1, mint);
  for (const [x, y, s] of [[877, 92, 24], [1127, 283, 18], [660, 268, 15]]) spark(hotel, x, y, s);
  groupId = 'pier-hotel';
  rect(hotel, 734, 358, 352, 288, midnight);
  rect(hotel, 716, 351, 388, 18, blue);
  rect(hotel, 766, 255, 288, 97, midnight);
  text(hotel, 'HOTEL', 766, 264, 288, 65, blue, { ...label, align: 'center', spacing: 8 });
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      rect(hotel, 761 + col * 63, 393 + row * 71, 41, 52, (row + col * 2) % 4 === 1 ? melon : blue);
    }
  }
  line(hotel, 665, 639, 487, midnight, 10);
  groupId = undefined;
  const neon = [
    text(hotel, 'HOTEL', 766, 264, 288, 65, '#fff68e', { ...label, align: 'center', spacing: 8 }),
    line(hotel, 778, 266, 264, coral, 5), line(hotel, 778, 333, 264, coral, 5),
  ];

  const patrol = frame('counts', 1470, 880, '#e1f3eb');
  heading(patrol, '02     /     THE NIGHT PATROL', navy);
  text(patrol, 'Four nights, two roads', 685, 50, 520, 32, navy, { align: 'right', weight: 550 });
  const chart = chartItems({
    type: 'bar', title: 'Petrels found on the road', color: '#dd5a38', series: ['Harbor', 'Cove'],
    rows: [
      { label: 'Oct 12 · On', value: [20, 2] }, { label: 'Oct 13 · On', value: [17, 3] },
      { label: 'Oct 14 · Off', value: [5, 2] }, { label: 'Oct 15 · Off', value: [2, 3] },
    ],
  });
  for (const part of chart) {
    part.id = part.id.split('-').slice(0, 2).join('-') + '-patrol';
    part.groupId = 'chart-patrol';
    part.x = 160 + part.x * 1.2;
    part.y = 140 + part.y * 1.2;
    part.w *= 1.2;
    part.h *= 1.2;
    if (part.fontSize) part.fontSize *= 1.2;
    patrol.items.push(part);
  }

  const dawn = frame('dawn', 1470, 0, mint);
  heading(dawn, '03     /     THE NEXT FLIGHT', navy);
  circle(dawn, 325, 443, 232, melon);
  circle(dawn, 325, 443, 195, coral);
  flock(dawn, 177, 174, 2.45, navy);
  text(dawn, 'One dark', 635, 152, 590, 110, navy, serif);
  text(dawn, 'hour.', 635, 260, 530, 121, navy, { ...serif, italic: true });
  text(dawn, 'Every night until the last', 647, 424, 548, 35, navy, { weight: 540 });
  text(dawn, 'chick leaves the island.', 647, 469, 548, 35, navy, { weight: 540 });
  sea(dawn, 540, navy, teal, foam, 325);
  const replay = text(dawn, 'REPLAY  →', 812, 634, 178, 23, foam, label);
  const compare = text(dawn, 'COUNTS  →', 1028, 634, 183, 23, foam, label);

  function stop(id, title, target, notes, bend = 0) {
    return { ...newStop(target, { title, notes, transition: { duration: 1060, bend } }), id };
  }
  function section(id, title, ...children) {
    return { ...newSection(title), id, children };
  }
  const on = f => ({ type: 'frame', frameId: f.id });
  const first = stop('takeoff', 'First flight', on(opening),
    'Imagine taking your first flight in the dark. On our fictional island of Gull Rock, a young storm petrel has just stepped out of its burrow. Its next landing should be on the open ocean.');
  const found = stop('stranded', 'Seventeen on the road', on(hotel),
    'At ten past nine, Mara is walking home along Harbor Road. She spots a tiny dark shape by her shoe. Then another. By the time the night patrol finishes its round, the team has counted seventeen.', -76);
  const switchOff = stop('lights-out', 'The switch', {
    type: 'region', rect: { x: 657, y: hotel.y + 170, w: 500, h: 281.25 },
  }, 'All seventeen were close to the hotel. Could its sign be drawing the birds inland? Mara asks the night clerk for one hour of darkness. Advance once to switch off the sign. Leave the guest rooms lit.');
  switchOff.effects = neon.map((part, i) => newEffect(part.id, 'fade-out', {
    start: i ? 'with' : undefined, duration: 480, delay: i * 85,
  }));
  const survey = stop('observations', 'Four nights, two roads', on(patrol),
    'The patrol has counts for two nights with the sign on. At the cove, where there is no sign, only two or three birds turn up. Advance to reveal the two nights with the sign off. Five on Harbor Road, then just two.', 105);
  for (const [index, column] of [2, 3].entries()) {
    const roles = ['mark' + column, 'mark1' + column, 'value' + column, 'value1' + column];
    roles.forEach((role, i) => survey.effects.push(newEffect('plot-' + role + '-patrol', 'fade-in', {
      motion: i < 2 ? 'rise' : 'pop', duration: 420, delay: i * 50,
      start: i ? 'with' : index ? 'after' : undefined,
    })));
  }
  const wide = stop('fieldwork', 'The sign and the count', { type: 'wide', frameIds: [hotel.id, patrol.id] },
    'Four nights cannot prove what changed. The wind or the weather could matter too. But the cove stayed steady, and the cost of switching off one sign is small enough to try again.');
  const end = stop('pledge', 'One dark hour', on(dawn),
    'Today there is a second switch beside the reception desk. The clerk turns it off at nine and back on at ten. They will keep counting until the last chick leaves. What would you like to ask the patrol?', 160);
  replay.jumpId = first.id;
  compare.jumpId = survey.id;
  deck.story = [first, section('log', 'Gull Rock field log',
    section('night-one', 'The discovery', found, switchOff),
    section('trial', 'The experiment', survey, wide)), end];
  deck.connections = [[opening, hotel, 'Landing'], [hotel, patrol, 'Lights off'], [patrol, dawn, 'Next season']]
    .map(([from, to, label]) => ({ ...newConnection(from.id, to.id, label), id: from.id + '-to-' + to.id }));

  // Stable IDs make this example reproducible and convenient to edit with MCP.
  for (const step of storySteps(deck)) step.effects.forEach((effect, i) => { effect.id = step.id + '-cue-' + i; });
  const checked = parseDeck(JSON.stringify(deck));
  for (const step of storySteps(checked)) {
    if (!viewForStop(checked, step) || timelineForStop(checked, step).effects.length !== step.effects.length) {
      throw new Error('Unresolved stop or cue in ' + step.title);
    }
  }
  chartSpec(checked.frames.find(f => f.id === patrol.id).items.filter(item => item.groupId === 'chart-patrol'));
  return checked;
}
