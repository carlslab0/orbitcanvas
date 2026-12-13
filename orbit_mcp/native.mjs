// The MCP process sends normalized chart fields through stdin. Use the same
// layout engine and native objects as the offline editor, with no browser.
import { readFileSync } from 'node:fs';
import { applyStyle } from '../stylesets.js';
import { starterDeck } from '../templates.js';
import { chartSpec, chartItems } from '../charts.js';
import { newFrame, newStop } from '../model.js';

const { previous = [], spec, origin, template, style, frames, includeFreeText } = JSON.parse(readFileSync(0, 'utf8'));
const current = previous.length ? chartSpec(previous) : null;

let response;
if (style) {
  const styled = applyStyle({ frames }, style, includeFreeText);
  response = { frames: styled.frames.map(({theme, items}) => ({
    theme, items: items.map(({fontFamily, color}) => ({fontFamily, color}))
  })) };
} else if (template) {
  response = starterDeck(template);
} else if (!spec) {
  response = { spec: current };
} else if (current) {
  response = { items: chartItems(spec, previous), oldTitle: current.title };
} else {
  const frame = newFrame({ x: origin.x, y: origin.y, w: 800, h: 450, title: '' });
  frame.items = chartItems(spec);
  const stop = newStop({ type: 'frame', frameId: frame.id }, { title: spec.title, automatic: true });
  response = { frame, stop };
}
process.stdout.write(JSON.stringify(response));
