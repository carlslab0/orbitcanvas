// Regenerate the two GitHub illustrations after editing Orbit's feature map.
import { writeFileSync } from 'node:fs';
import { graph } from '../web/ui/feature-graph.js';

for (const [lang, file] of ['feature-map', 'funktionskarte'].entries()) {
  const path = new URL('../docs/images/' + file + '.svg', import.meta.url);
  writeFileSync(path, graph(lang) + '\n');
}
