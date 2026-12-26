import test from 'node:test';
import assert from 'node:assert/strict';
import { storyboard, designInput } from '../../web/ai/ai-storyboard.js';
import { designSlides } from '../../web/ai/ai-design.js';

const brief = {task:'draft',text:'Explain the tram network',language:'en',count:6,style:'Professional',
  direction:'auto',theme:'auto',presentationStyle:'auto'};
const variations = Array.from({length:12},(_,i)=>i);
const content = Array.from({length:brief.count},(_,i)=>({
  title:'Stop ' + (i+1),detail:'Board at gate ' + (i+1) + '.',notes:'Point to gate ' + (i+1) + '.'
}));
const reply = (visual,layout)=>JSON.stringify({theme:'Studio',arrangement:'map',
  slides:content.map((row,i)=>({...row,visual,
    layout:layout || (i === 0 ? 'hero' : i === content.length-1 ? 'closing' : 'editorial')}))
});
const stock = reply('orbit');

function draft(variation,request={},source=stock) {
  const plan = storyboard(source,{...brief,...request,variation});
  const rows = designInput(plan.outline,plan);
  return {plan,rows};
}

function positions({plan,rows}) {
  const slides = designSlides(rows,plan);
  assert.deepEqual(rows.map(({title,detail,notes})=>({title,detail,notes})),content);
  return slides.map(({frame,stop},i)=>{
    assert.equal(frame.title,content[i].title);
    assert.ok(frame.items.some(item=>item.text === content[i].detail),frame.title);
    assert.equal(stop.notes,content[i].notes);
    const {x,y} = frame.headings.title;
    return [x,y].join(',');
  });
}

test('rerolling a stock reply changes the composition while preserving text and notes',()=>{
  const layouts = variations.map(variation=>positions(draft(variation)).join(' '));
  assert.ok(new Set(layouts).size > 1);
});

for (const key of ['theme','arrangement']) {
  test('Auto varies the ' + key + ' despite a stock cover, editorial run and closing',()=>{
    const choices = variations.map(variation=>draft(variation).plan[key]);
    assert.ok(new Set(choices).size > 1,choices.join(', '));
  });
}

for (const [language,text] of [['en',brief.text],['de','Erkläre das Straßenbahnnetz']]) {
  test(language + ' tram brief replaces irrelevant repeated artwork starting on the cover',()=>{
    for (const variation of variations) {
      const {rows} = draft(variation,{language,text});
      assert.equal(rows[0].visual,'tram');
      assert.ok(rows.every(row=>row.visual !== 'orbit'));
      assert.ok(new Set(rows.map(row=>row.visual)).size > 1);
    }
  });
}

test('named palette, visual direction and route survive every reroll of a stock reply',()=>{
  const request = {language:'de',text:'Erkläre das Straßenbahnnetz im Galerie-Stil mit Farbpalette Harbor und Zeitstrahl.'};
  for (const variation of variations) {
    const {plan} = draft(variation,request);
    assert.deepEqual([plan.theme,plan.direction,plan.arrangement],['Harbor','gallery','timeline']);
  }
});

test('explicit controls override both the brief and the repeated proposal',()=>{
  const request = {theme:'Plum',direction:'blueprint',
    text:'Explain the tram network in Gallery style with the Harbor palette using a timeline.'};
  for (const variation of variations) {
    const {plan} = draft(variation,request);
    assert.deepEqual([plan.theme,plan.direction,plan.arrangement],['Plum','blueprint','timeline']);
  }
});

test('repeating the fox illustration leaves layout choices open',()=>{
  const source = reply('fox','editorial');
  const request = {text:'Keep the fox illustration throughout the deck'};
  for (const variation of variations) {
    const result = draft(variation,request,source);
    assert.ok(result.rows.every(row=>row.visual === 'fox'));
    assert.ok(new Set(result.rows.map(row=>row.layout)).size > 1);
    assert.ok(new Set(positions(result)).size > 1);
  }
});

test('a German request for one layout and motif keeps the headline in the same position',()=>{
  const source = reply('tram','editorial');
  const request = {language:'de',text:'Auf jeder Folie dasselbe Editorial-Layout und dasselbe Straßenbahn-Motiv'};
  for (const variation of variations) {
    const result = draft(variation,request,source);
    assert.ok(result.rows.every(row=>row.layout === 'editorial' && row.visual === 'tram'));
    assert.equal(new Set(positions(result)).size,1);
  }
});
