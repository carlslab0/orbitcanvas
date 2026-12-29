import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { topics } from '../../web/ui/feature-topics.js';
import { graph } from '../../web/ui/feature-graph.js';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('each feature has two labels, two tips and a valid optional control', () => {
  const ui = read('web/index.html');
  assert.equal(new Set(topics.map(t => t.id)).size, 8);
  for (const {title, tools} of topics) {
    assert.equal(title.length, 2);
    assert.equal(tools.length, 5);
    for (const {label, tip, button} of tools) {
      assert.equal(label.length, 2);
      assert.equal(tip.length, 2);
      assert.ok([...label, ...tip].every(s => s.trim().length > 0));
      if (button) assert.ok(ui.includes('<button id="' + button + '"'), button);
    }
  }
});

test('both repository images match the map served by Orbit', () => {
  for (const [lang, file] of ['feature-map', 'funktionskarte'].entries()) {
    const svg = read('docs/images/' + file + '.svg');
    assert.equal(svg, graph(lang) + '\n', 'Run node tools/feature_map.mjs');
    assert.doesNotMatch(svg, /<script|href=|data-tool=/);
    const labels = topics.flatMap(t => t.tools.map(tool => tool.label[lang]));
    assert.equal(new Set(labels).size, 40);
    assert.equal(graph(lang, true).match(/data-tool="/g).length, labels.length);
  }
});
