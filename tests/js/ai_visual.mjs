import test from 'node:test';
import assert from 'node:assert/strict';
import { visualPlan, visualArtwork } from '../../web/ai/ai-visual.js';
import { chartItems, chartSpec } from '../../web/canvas/charts.js';
import { createBlankDeck, newFrame, parseDeck } from '../../web/core/model.js';
import { visualBox } from '../../web/core/story.js';

const brief = 'Show the stages from seed to harvest.';
const process = {type:'process',title:'Seed to harvest',labels:['Prepare soil','Sow','Water','Harvest']};
const chart = {type:'line',title:'Visits by region'};
const source = 'Region,Visits\nNorth,103\nWest,297\nSouth,86';

function roundTrip({w,h,items}) {
  const frame = {...newFrame({w,h,title:''}),items};
  const deck = {...createBlankDeck(),frames:[frame]};
  const copy = parseDeck(JSON.stringify(deck));
  assert.deepEqual(copy,deck);
  assert.equal(new Set(items.map(i=>i.groupId)).size,1);
  assert.ok(items[0].groupId);
  assert.equal(new Set(items.map(i=>i.id)).size,items.length);
  const text = [];
  for (const item of items) {
    assert.ok(['shape','text','circle','line','arrow','drawing'].includes(item.type));
    assert.ok(!item.href && !item.src && !item.runs && !item.jumpId && !item.locked);
    const box = visualBox(item);
    assert.ok(box.w > 0 && box.h > 0 && box.x >= 0 && box.y >= 0 && box.x+box.w <= w && box.y+box.h <= h);
    if (item.type !== 'text') continue;
    assert.ok(item.fontSize >= 6 && item.text.trim());
    for (const other of text) {
      // Fractional row heights can share the last bit at their boundaries.
      assert.ok(item.x >= other.x+other.w-.001 || item.y >= other.y+other.h-.001 ||
        item.x+item.w <= other.x+.001 || item.y+item.h <= other.y+.001, item.text + ' overlaps ' + other.text);
    }
    text.push(item);
  }
  return copy.frames[0].items;
}

test('model chooses a layout from a bounded set without access to chart cells', () => {
  for (const gpu of [false,true]) {
    const plan = visualPlan({text:brief,language:'ja',gpu});
    assert.match(plan.prompt,/Japanese/);
    assert.deepEqual(plan.decode(JSON.stringify(process)),process);
    assert.deepEqual(plan.decode('```json\n'+JSON.stringify(process)+'\n```'),process);
    if (gpu) {
      assert.deepEqual(plan.schema.properties.type.enum,['process','diagram']);
      assert.equal(plan.schema.additionalProperties,false);
    } else assert.equal(plan.schema,undefined);
    const data = visualPlan({text:'Visits by region',kind:'chart',source,gpu});
    assert.doesNotMatch(data.prompt,/North|West|South|103|297|86/);
    assert.deepEqual(data.decode(JSON.stringify(chart)),{...chart,source});
    if (gpu) assert.deepEqual(data.schema.required,['type','title']);
    assert.throws(()=>plan.decode(JSON.stringify(chart)));
    assert.throws(()=>data.decode(JSON.stringify(process)));
    assert.throws(()=>data.decode(JSON.stringify({...chart,rows:[{label:'Invented',value:55}]})));
  }
});

test('unsafe replies, unexpected fields and invented quantities cannot become artwork', () => {
  const plan = visualPlan({text:'Planting in 2026 at −12.5% and 45%',kind:'process'});
  const read = patch=>plan.decode(JSON.stringify({...process,...patch}));
  assert.equal(read({title:'Planting in 2026'}).title,'Planting in 2026');
  for (const title of ['New 26','90% complete','12.5%','−12.5','45','２０２７','+45%','９９株',
    '\u202eUnsafe','<script>alert(1)</script>','javascript:alert()','https://invalid.example','  ','x'.repeat(49)]) {
    assert.throws(()=>read({title}));
  }
  for (const labels of [null,[],['Only'],['One',' one '],['A','B','C','D','E','F','G'],
    ['A',''],['A','<img>'],['A','x'.repeat(41)],['A',42],['A','99%']]) assert.throws(()=>read({labels}));
  for (const type of ['diagram','constructor','__proto__','bar','image']) assert.throws(()=>read({type}));
  assert.throws(()=>read({src:'about:blank'}));
  assert.throws(()=>read({id:'unsafe'}));
  for (const raw of ['null','[]',undefined,'bad',{},' '.repeat(4001)]) assert.throws(()=>plan.decode(raw));
  assert.throws(()=>visualPlan({text:brief,kind:'constructor'}));
  assert.throws(()=>visualArtwork({...process,color:'constructor'}));
  assert.throws(()=>visualArtwork({...process,title:'<b>Check</b>'}));
});

test('process and concept map keep long multilingual labels inside the artboard', () => {
  const examples = ['ランドスケープを保全する','סדר השלבים','العناية بالنباتات','Wasserqualität','Évaluer la récolte','संरक्षण'];
  for (const type of ['process','diagram']) {
    for (let count=2;count<=6;count++) {
      for (const labels of [examples.slice(0,count),
        examples.slice(0,count).map((_,i)=>'樹'.repeat(39)+'abcdef'[i])]) {
        const title = '春夏秋冬'.repeat(12);
        const plan = visualPlan({text:brief,kind:type});
        const data = plan.decode(JSON.stringify({type,title,labels}));
        const items = roundTrip(visualArtwork(data));
        for (const value of [title,...labels]) {
          const item = items.find(row=>row.text===value);
          assert.ok(item && item.type === 'text' && item.fontSize >= 12);
        }
        assert.equal(items.filter(i=>i.type==='arrow').length,type==='process' ? count-1 : 0);
        assert.equal(items.filter(i=>i.type==='line').length,type==='diagram' ? count : 1);
        assert.ok(!items.find(i=>i.text===title).id.startsWith('visual-step'));
        for (const [i,value] of labels.entries()) {
          const parts = items.filter(item=>item.id.startsWith('visual-step'+i+'-'));
          assert.ok(parts.some(item=>item.text===value));
          assert.equal(parts.filter(item=>item.type==='arrow').length,type==='process' && i ? 1 : 0);
          assert.equal(parts.filter(item=>item.type==='line').length,type==='diagram' ? 1 : 0);
        }
      }
    }
  }
});

test('layout and accent changes keep labels and use fresh native IDs', () => {
  const a = roundTrip(visualArtwork(process));
  const b = roundTrip(visualArtwork({...process,type:'diagram',color:'teal'}));
  assert.notEqual(a[0].groupId,b[0].groupId);
  assert.notEqual(a[0].color,b[0].color);
  for (const value of process.labels) assert.ok(b.some(item=>item.text===value));
  assert.ok(b.every(item=>!a.some(original=>original.id===item.id)));
});

test('single and multi-series charts round-trip and reopen in the native chart editor', () => {
  const multiple = 'Region;Current;Forecast\nNorth;-0,125;100\nWest;17;0\nSouth;3;5';
  for (const type of ['bar','line','table']) {
    for (const source of [multiple,'Region,Visits\n"North, coast",103\nWest,297\nSouth,86']) {
      const art = visualArtwork({...chart,type,source,color:'blue'});
      const items = roundTrip(art);
      const spec = chartSpec(items);
      assert.equal(spec.title,chart.title);
      assert.equal(spec.type,type);
      assert.equal(spec.color,'#205cb6');
      assert.ok(items[0].groupId.startsWith('chart-'));
      assert.deepEqual(items[0].chartData.cells,source===multiple ?
        [['North','-0.125','100'],['West','17','0'],['South','3','5']] :
        [['North, coast','103'],['West','297'],['South','86']]);
      const revised = chartItems({...spec,title:'Revised'},items);
      assert.equal(chartSpec(revised).title,'Revised');
      assert.equal(revised[0].groupId,items[0].groupId);
      assert.deepEqual(revised[0].chartData.cells,items[0].chartData.cells);
    }
  }
});

test('time labels and a percentage heading survive a line chart without sending readings', () => {
  const source = 'Time,Charge (%)\n07:00,20\n10:00,50\n13:00,85\n16:00,100';
  const plan = visualPlan({kind:'chart',text:'Battery charge',source});
  assert.doesNotMatch(plan.prompt,/07:00|10:00|13:00|16:00/);
  const data = plan.decode(JSON.stringify({type:'line',title:'Battery charge'}));
  const items = roundTrip(visualArtwork(data));
  assert.deepEqual(items[0].chartData.head,['Time','Charge (%)']);
  assert.deepEqual(items[0].chartData.cells,[['07:00','20'],['10:00','50'],['13:00','85'],['16:00','100']]);
});

test('reject invalid chart sources before generation', () => {
  for (const source of ['','One,9','A,1\nB,NaN','<svg>,12\nB,23','One,1000000000\nTwo,3','A,1\nB,5,6']) {
    assert.throws(()=>visualPlan({text:brief,kind:'chart',source}));
    assert.throws(()=>visualArtwork({...chart,source}));
  }
});

test('dense charts keep all source cells and bound every label at the row and series limits', () => {
  for (const type of ['bar','line','table']) {
    for (let count=2;count<=10;count++) {
      for (let series=1;series<=3;series++) {
        const headings = Array.from({length:series},(_,s)=>'部'.repeat(15)+'ABC'[s]);
        const rows = Array.from({length:count},(_,i)=>['語'.repeat(23)+'abcdefghij'[i],
          ...headings.map((_,s)=>['-999999999.9999','0','0.0001'][(s+i)%3])]);
        const source = [['Region',...headings],...rows].map(row=>row.join(',')).join('\n');
        const items = roundTrip(visualArtwork({...chart,type,source}));
        assert.deepEqual(items[0].chartData.cells,rows);
      }
    }
  }
});
