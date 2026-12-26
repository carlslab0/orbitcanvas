import test from 'node:test';
import assert from 'node:assert/strict';
import { designSlides, previewFrame } from '../../web/ai/ai-design.js';

const image = {w:1200,h:400,text:'Rooftop beds',
  src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg=='};
const data = [{label:'April',value:12.5},{label:'May',value:0},{label:'June',value:31}];
const slides = [
  {title:'The rooftop garden',chapter:'  Getting   started ',visual:'leaf'},
  {title:'Where to plant',points:['Raised beds','Containers']},
  {title:'A sunny corner',layout:'editorial',image,variation:0},
  {title:'Planting day',layout:'process',points:['Fill the pots','Plant seeds','Water gently']},
  {title:'Give it time',layout:'statement',detail:'Check the soil every morning.'},
  {title:'The harvest',layout:'section',chapter:'Picking season',visual:'bloom'},
  {title:'What grew',layout:'diagram',points:['Peas','Beans','Tomatoes']},
  {title:'Total beds',layout:'metric',data:[{label:'Beds',value:7}]},
  ...['bar','line','donut','table'].map(layout=>({
    title:'Harvest by month',layout,data,labelHeader:'Month',valueHeader:'Kilos'
  })),
  {title:'The second planting',layout:'process',points:['Clear the beds','Sow again'],variation:65535},
  {title:'A neighbor remembers',layout:'quote',detail:'We shared every tomato.'},
  {title:'Join us next spring'}
];

// Keep chart role prefixes, group membership and all geometry, including fractional coordinates.
function comparable(frame) {
  const copy = structuredClone(frame);
  const ids = new Map();
  for (const object of [copy,...copy.items]) {
    for (const key of ['id','groupId']) {
      const id = object[key];
      if (!id) continue;
      if (!ids.has(id)) ids.set(id,ids.size);
      object[key] = id.replace(/-(?:[a-f0-9-]{36}|[a-z0-9]+-[a-z0-9]+)$/, '-' + ids.get(id));
    }
  }
  return copy;
}

for (const options of [
  {direction:'auto',theme:'Studio'},
  {direction:'gallery',theme:'Midnight',variation:7},
  {direction:'editorial',theme:'Editorial',variation:3},
  {direction:'blueprint',theme:'Botanical',variation:9},
  {direction:'kinetic',theme:'Sienna',variation:1}
]) {
  test(options.direction + ' miniatures match the full design in any preview order', () => {
    const design = designSlides(slides,options);
    for (let i=slides.length-1; i>=0; i--) {
      const slide = slides[i];
      const preview = previewFrame(slides,i,options);
      assert.deepEqual(comparable(preview),comparable(design[i].frame),slide.title);
      assert.equal(preview.eyebrow,i<5 ? 'Getting started' : 'Picking season');
      const labels = preview.items.filter(item=>item.type === 'text').map(item=>item.text);
      const page = String(i+1).padStart(2,'0') + ' / ' + slides.length;
      assert.equal(labels.includes(page),slide.layout !== 'statement');
      for (const point of slide.points || []) assert.ok(labels.includes(point),point);
      if (slide.image) {
        const photo = preview.items.find(item=>item.type === 'image');
        assert.equal(photo.src,image.src);
        assert.equal(photo.text,image.text);
      }
      if (slide.data?.length > 1) {
        const card = preview.items.find(item=>item.chartData);
        assert.deepEqual(card.chartData.cells,data.map(({label,value})=>[label,String(value)]));
      }
    }
  });
}

test('a local variation of zero overrides the deck variation without changing adjacent spreads', () => {
  const options = {direction:'gallery',theme:'Botanical',variation:7};
  const source = ['hero','editorial','section'].map(layout=>({title:'Planting',layout,visual:'leaf'}));
  const edited = source.map((slide,i)=>i === 1 ? {...slide,variation:0} : slide);
  const original = designSlides(source,options);
  const updated = designSlides(edited,options);
  edited.forEach((_,i)=>{
    const preview = comparable(previewFrame(edited,i,options));
    assert.deepEqual(preview,comparable(updated[i].frame));
    if (i === 1) assert.notDeepEqual(preview.headings.title,original[i].frame.headings.title);
    else assert.deepEqual(preview,comparable(original[i].frame));
  });
});
