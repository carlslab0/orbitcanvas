import { language } from '../i18n/index.js';

// One logical 480 × 300 stage for both the library thumbnail and the insertion.
// Each piece remains a normal Orbit item. The caller assigns IDs and a group.
const navy = '#182947',
  indigo = '#5041c2',
  teal = '#006f72',
  plum = '#753661';
const mint = '#85ebd6',
  lilac = '#cec3ff',
  gold = '#ffcf80',
  coral = '#ff9f87';
const paper = '#ffffff',
  wire = '#8598c9';
const tr = (de, en) => (language === 'de' ? de : en);

function diagram(id, en, de, draw) {
  return {
    id: 'diagram-' + id,
    en,
    de,
    make() {
      const items = [];
      function add(type, x, y, w, h, color, props) {
        items.push({ type, x, y, w, h, color, ...props });
      }
      function label(text, x, y, w, h, fontSize = 20, color = navy, weight = 700) {
        add('text', x, y, w, h, color, {
          text,
          fontSize,
          weight,
          fontFamily: 'Arial',
          lineHeight: 1.12,
          align: 'center',
          valign: 'middle',
        });
      }
      function plate(text, x, y, w, h, bg, fg = navy, size = 20) {
        add('shape', x, y, w, h, bg);
        label(text, x + 3, y, w - 6, h, size, fg);
      }
      function badge(text, x, y, r, bg, fg = navy, size = 20) {
        add('circle', x - r, y - r, 2 * r, 2 * r, bg);
        label(text, x - r, y - r / 2, 2 * r, r, size, fg);
      }
      function icon(variant, x, y, w, h, color, rotation = 0) {
        add('drawing', x, y, w, h, color, { variant, rotation, strokeWidth: 0 });
      }
      function line(x, y, w, h, color = wire) {
        add('line', x, y, w, h, color);
      }
      function arrow(x, y, w, h, direction = 'right', color = wire) {
        add('arrow', x, y, w, h, color, { direction });
      }
      draw({ add, label, plate, badge, icon, line, arrow });
      return items;
    },
  };
}

export const diagrams = [
  diagram('process', 'Three-step process', 'Prozess in drei Schritten', ({ add, icon, label, arrow }) => {
    const names = tr(['Idee', 'Entwurf', 'Test'], ['Idea', 'Draft', 'Test']);
    [lilac, mint, gold].forEach((color, i) => {
      const x = 6 + 169 * i;
      if (i) arrow(x - 37, 133, 30, 34);
      add('shape', x, 48, 130, 204, navy);
      add('circle', x + 23, 77, 84, 84, color);
      icon(['spark', 'bolt', 'check'][i], x + 45, 99, 40, 40, navy);
      label(names[i], x + 2, 178, 126, 40, 24, paper);
    });
  }),
  diagram('timeline', 'Project timeline', 'Zeitstrahl', ({ plate, line, add, badge }) => {
    const names = tr(['Auftakt', 'Konzept', 'Prototyp', 'Marktstart'], ['Kickoff', 'Research', 'Prototype', 'Launch']);
    line(54, 146, 372, 8);
    [indigo, teal, plum, navy].forEach((color, i) => {
      const x = 60 + 120 * i;
      const above = i % 2 === 0;
      line(x - 3, above ? 78 : 150, 6, 72, color);
      plate(names[i], x - 58, above ? 22 : 212, 116, 66, color, paper, 18);
      add('circle', x - 37, 113, 74, 74, paper);
      badge('Q' + (i + 1), x, 150, 32, color, paper, 21);
    });
  }),
  diagram('comparison', 'Before and after', 'Vorher-Nachher-Vergleich', ({ add, label, line, icon }) => {
    const sides = tr(
      [
        ['Vorher', 'Drei Listen', 'Doppelte Pflege'],
        ['Nachher', 'Eine Ansicht', 'Ein Datenstand'],
      ],
      [
        ['Before', 'Three lists', 'Duplicate work'],
        ['After', 'One view', 'One source'],
      ],
    );
    sides.forEach(([title, first, second], i) => {
      const x = 8 + 240 * i;
      const ink = i ? navy : paper;
      add('shape', x, 27, 224, 246, i ? mint : navy);
      label(title, x + 5, 57, 214, 44, 28, ink);
      line(x + 27, 119, 170, 3, i ? teal : wire);
      label(first, x + 5, 145, 214, 34, 21, ink);
      label(second, x + 5, 189, 214, 30, 19, ink, 400);
    });
    add('circle', 214, 124, 52, 52, indigo);
    icon('chevron', 232, 139, 17, 22, paper);
  }),
  diagram('org', 'Organization chart', 'Organigramm', ({ plate, label, add, line }) => {
    line(237, 73, 6, 109);
    line(77, 131, 326, 6);
    [77, 397].forEach((x) => line(x, 131, 6, 51));
    plate(tr('Leitung', 'Director'), 140, 12, 200, 76, navy, paper, 24);
    const roles = tr(['Vertrieb', 'Betrieb', 'Technik'], ['Sales', 'Operations', 'Engineering']);
    [gold, mint, lilac].forEach((color, i) => {
      const x = 8 + 160 * i;
      add('shape', x, 177, 144, 106, color);
      label(['Sam', 'Mika', 'Alex'][i], x + 1, 194, 142, 36, 23);
      label(roles[i], x + 1, 231, 142, 32, 17, navy, 400);
    });
  }),
  diagram('funnel', 'Sales funnel', 'Verkaufstrichter', ({ icon, label }) => {
    const steps = tr(['Reichweite', 'Interesse', 'Anfrage', 'Kauf'], ['Reach', 'Interest', 'Inquiry', 'Sale']);
    [indigo, lilac, mint, gold].forEach((color, i) => {
      const w = [460, 290, 184, 114][i];
      const y = 10 + 72 * i;
      icon('trapezoid', 240 - w / 2, y, w, 64, color, 180);
      label(steps[i], 240 - w / 2, y, w, 64, 23, i ? navy : paper);
    });
  }),
  diagram('strategy', 'Strategy pyramid', 'Strategiepyramide', ({ icon, label }) => {
    icon('triangle', 152, 8, 176, 103, navy);
    icon('trapezoid', 96, 117, 288, 76, indigo);
    icon('trapezoid', 11, 199, 458, 90, lilac);
    label(tr('Ziel', 'Goal'), 178, 65, 124, 39, 23, paper);
    label(tr('Strategie', 'Strategy'), 145, 117, 190, 76, 24, paper);
    label(tr('Maßnahmen', 'Actions'), 78, 199, 324, 90, 25);
  }),
  diagram('priorities', 'Priority matrix', 'Prioritätenmatrix', ({ add, label, icon }) => {
    const rules = tr(
      [
        ['Sofort tun', 'Wichtig und dringend'],
        ['Einplanen', 'Wichtig, hat Zeit'],
        ['Delegieren', 'Nur dringend'],
        ['Weglassen', 'Weder noch'],
      ],
      [
        ['Do now', 'Urgent and important'],
        ['Schedule', 'Important, can wait'],
        ['Delegate', 'Urgent only'],
        ['Drop', 'Neither'],
      ],
    );
    rules.forEach(([action, rule], i) => {
      const x = 6 + (i % 2) * 237,
        y = 6 + Math.floor(i / 2) * 148;
      const ink = i ? navy : paper;
      add('shape', x, y, 231, 140, [indigo, mint, gold, lilac][i]);
      icon(['bolt', 'star', 'chevron', 'plus'][i], x + 102, y + 15, 27, 27, ink, i === 3 ? 45 : 0);
      label(action, x + 4, y + 50, 223, 38, 23, ink);
      label(rule, x + 4, y + 91, 223, 30, 17, ink, 400);
    });
  }),
  diagram('cycle', 'Feedback loop', 'Feedbackkreislauf', ({ icon, plate, label, add }) => {
    icon('ring', 71, 29, 338, 242, wire);
    add('circle', 167, 91, 146, 118, navy);
    label('Feedback', 156, 117, 168, 66, 23, paper);
    const steps = tr(['Planen', 'Bauen', 'Testen', 'Lernen'], ['Plan', 'Build', 'Test', 'Learn']);
    const positions = [
      [163, 5],
      [320, 116],
      [163, 227],
      [6, 116],
    ];
    positions.forEach(([x, y], i) => plate(steps[i], x, y, 154, 68, [lilac, mint, gold, coral][i]));
    [
      [342, 57],
      [342, 213],
      [106, 213],
      [106, 57],
    ].forEach(([x, y], i) => {
      add('circle', x - 10, y - 10, 50, 50, indigo);
      icon('chevron', x + 3, y, 24, 30, paper, 45 + i * 90);
    });
  }),
  diagram('growth', 'Skills staircase', 'Kompetenzstufen', ({ add, badge, label }) => {
    const stages = tr(['Kennen', 'Üben', 'Können', 'Lehren'], ['Discover', 'Practice', 'Master', 'Teach']);
    [lilac, mint, gold, coral].forEach((color, i) => {
      const x = 6 + i * 118;
      add('shape', x, 211 - i * 54, 114, 80 + i * 54, color);
      badge(String(i + 1), x + 57, 199 - i * 54, 27, navy, paper, 22);
      label(stages[i], x + 2, 238 - i * 54, 110, 36, 19);
    });
  }),
  diagram('decision', 'Decision tree', 'Entscheidungsbaum', ({ icon, plate, line, label, arrow }) => {
    line(110, 77, 260, 6);
    [110, 364].forEach((x) => line(x, 77, 6, 75));
    icon('diamond', 123, 4, 234, 152, navy);
    label(tr('Test OK?', 'Test passed?'), 154, 59, 172, 42, 19, paper);
    [mint, gold].forEach((color, i) => {
      const x = 113 + i * 254;
      plate(i ? tr('Nein', 'No') : tr('Ja', 'Yes'), x - 42, 133, 84, 38, color);
      arrow(x - 12, 178, 24, 34, 'down');
      plate(
        i ? tr('Überarbeiten', 'Revise') : tr('Freigeben', 'Release'),
        x - 103,
        220,
        206,
        70,
        i ? plum : teal,
        paper,
        23,
      );
    });
  }),
  diagram('hub', 'Hub and spokes', 'Netzwerk', ({ line, plate, badge }) => {
    const teams = tr(
      ['Marke', 'Kunden', 'Produkt', 'Service', 'Vertrieb', 'Team'],
      ['Brand', 'Customers', 'Product', 'Service', 'Sales', 'People'],
    );
    line(237, 42, 6, 216);
    [42, 252].forEach((y) => line(67, y, 346, 6));
    [67, 407].forEach((x) => line(x, 42, 6, 216));
    line(67, 147, 346, 6);
    [
      [3, 14],
      [346, 14],
      [346, 119],
      [346, 224],
      [3, 224],
      [3, 119],
    ].forEach(([x, y], i) => plate(teams[i], x, y, 131, 62, [mint, gold, lilac][i % 3]));
    badge(tr('Wachstum', 'Growth'), 240, 150, 86, indigo, paper, 24);
  }),
  diagram('roadmap', 'Project roadmap', 'Projekt-Roadmap', ({ add, line, label, plate }) => {
    add('shape', 6, 10, 468, 280, navy);
    const months = tr(['April', 'Mai', 'Juni'], ['April', 'May', 'June']);
    months.forEach((month, i) => {
      const x = 21 + 146 * i;
      if (i) line(x - 1, 31, 2, 236, wire);
      label(month, x + 5, 28, 136, 35, 19, paper);
    });
    plate(tr('Konzept', 'Design'), 26, 81, 184, 52, lilac);
    plate(tr('Umsetzung', 'Build'), 137, 146, 224, 52, mint);
    plate(tr('Tests', 'Testing'), 295, 211, 157, 52, gold);
  }),
  diagram('target', 'Target audience', 'Zielgruppe', ({ add, line, plate }) => {
    const groups = tr(['Markt', 'Kunden', 'Zielgruppe'], ['Market', 'Customers', 'Audience']);
    [mint, lilac, indigo].forEach((color, i) =>
      add('circle', 6 + 41 * i, 8 + 41 * i, 284 - 82 * i, 284 - 82 * i, color),
    );
    [mint, indigo, lilac].forEach((color, i) => {
      const y = [49, 150, 233][i];
      const start = [209, 148, 148][i];
      line(start, y - 2, 298 - start, 4, navy);
      add('circle', start - 7, y - 7, 14, 14, navy);
      plate(groups[i], 293, y - 32, 182, 64, color, i === 1 ? paper : navy, 20);
    });
  }),
  diagram('overlap', 'Venn diagram', 'Venn-Diagramm', ({ add, plate, label }) => {
    add('circle', 6, 5, 290, 290, indigo);
    add('circle', 184, 5, 290, 290, teal, { opacity: 90 });
    label(tr('Bedarf', 'Demand'), 15, 120, 164, 60, 25, paper);
    label(tr('Angebot', 'Supply'), 301, 120, 164, 60, 25, paper);
    plate(tr('Wert', 'Value'), 192, 117, 96, 66, gold);
  }),
  diagram('bridge', 'From problem to solution', 'Vom Problem zur Lösung', ({ add, icon, label, arrow }) => {
    const names = tr(
      [
        ['Problem', 'Lange Wege'],
        ['Idee', 'Mobil arbeiten'],
        ['Wirkung', 'Mehr Zeit'],
      ],
      [
        ['Problem', 'Long commute'],
        ['Idea', 'Remote work'],
        ['Impact', 'Time saved'],
      ],
    );
    add('shape', 6, 12, 468, 276, navy);
    names.forEach(([title, note], i) => {
      const x = 14 + 151 * i;
      if (i) arrow(x - 16, 89, 32, 28, 'right', paper);
      add('circle', x + 24, 52, 102, 102, [coral, lilac, mint][i]);
      icon(['pin', 'spark', 'check'][i], x + 49, 77, 52, 52, navy);
      label(title, x, 173, 150, 40, 22, paper);
      label(note, x, 213, 150, 37, 17, paper, 400);
    });
  }),
  diagram('pillars', 'Three pillars', 'Drei Säulen', ({ icon, plate, label, add, line }) => {
    icon('triangle', 6, 4, 468, 90, navy);
    label(tr('Vertrauen', 'Trust'), 105, 46, 270, 42, 24, paper);
    const values = tr(['Qualität', 'Schutz', 'Dialog'], ['Quality', 'Safety', 'Dialogue']);
    [lilac, mint, gold].forEach((color, i) => {
      const x = 24 + i * 149;
      add('shape', x, 102, 134, 138, color);
      line(x + 24, 117, 86, 5, navy);
      icon(['star', 'shield', 'bubble'][i], x + 46, 134, 42, 42, navy);
      label(values[i], x + 2, 184, 130, 39, 20);
    });
    plate(tr('Gemeinsame Werte', 'Shared values'), 6, 248, 468, 48, indigo, paper);
  }),
];
