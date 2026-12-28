import { universe } from './universe.js';
import { internet } from './internet.js';
import { mind } from './mind.js';
import { desert } from './desert.js';
import { ecosystem } from './ecosystem.js';
import { iss } from './iss.js';
import { city } from './city.js';
import { coffee } from './coffee.js';
import { rain } from './rain.js';

// German example projects in the order of the illustration library.
// A recipe never shares mutable project state with any other invocation.
export const zoomRecipes = [
  { id: '01', title: 'Wie weit reicht ein Blick?', make: universe },
  { id: '02', title: 'Wie weit reist ein Bit?', make: internet },
  { id: '03', title: 'Wann hörst du den Vogel?', make: mind },
  { id: '04', title: 'Was macht eine Wüste?', make: desert },
  { id: '05', title: 'Wen ernährt eine Biene?', make: ecosystem },
  { id: '06', title: 'Was hält die ISS zusammen?', make: iss },
  { id: '07', title: 'Wer weckt die Stadt?', make: city },
  { id: '08', title: 'Wer verdient am Kaffee?', make: coffee },
  { id: '09', title: 'Wo beginnt der Regen?', make: rain },
];
