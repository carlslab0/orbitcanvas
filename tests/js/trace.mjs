import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tracePixels } from '../../web/zoom/trace.js';

const pixels = {
  '.':[0,0,0,0], R:[255,0,0,255], G:[0,255,0,255], B:[0,0,255,128],
  W:[255,255,255,255], w:[249,251,246,255],
};
function image(...rows) {
  return {width:rows[0].length, height:rows.length,
    data:Uint8ClampedArray.from([...rows.join('')].flatMap(ch=>pixels[ch]))};
}

test('A ring and its hole have opposite winding, with a separate translucent centre', () => {
  const svg=tracePixels(image('RRRRR','R...R','R.B.R','R...R','RRRRR'));
  assert.match(svg,/viewBox="0 0 5 5"/);
  assert.match(svg,/fill="#0000ff" fill-opacity="0.5"/);
  const [,d]=svg.match(/<path fill="#ff0000" d="([^"]+)"/);
  const areas=d.match(/M[^Z]+Z/g).map(loop=>{
    const numbers=loop.slice(1,-1).split(' ').map(Number);
    let sum=0;
    for (let i=0;i<numbers.length;i+=2) {
      const j=(i+2)%numbers.length;
      sum+=numbers[i]*numbers[j+1]-numbers[i+1]*numbers[j];
    }
    return sum/2;
  });
  assert.deepEqual(areas,[25,-9]);
});

test('Background removal follows edge-connected near-whites and leaves input intact', () => {
  const bitmap=image('WWWWW','wRRRW','WRWRW','WRRRW','WWWWW');
  const before=tracePixels(bitmap);
  const cutout=tracePixels(bitmap,{removeBackground:true});
  assert.equal(cutout,tracePixels(image('.....','.RRR.','.RWR.','.RRR.','.....')));
  assert.equal(tracePixels(bitmap),before);
  assert.throws(()=>tracePixels(image('WW','WW'),{removeBackground:true}));
});

test('Disconnected shapes can be edited independently, even with one palette entry', () => {
  const svg=tracePixels(image('R.','.G'),{colors:1});
  assert.equal(svg.match(/<path fill="#808000"/g).length,2);
  assert.doesNotMatch(svg,/<image|href|data:/);
  assert.throws(()=>tracePixels(image('...')));
  assert.throws(()=>tracePixels(image('G'),{colors:0}));
});

test('Diagonal stair steps are simplified and the palette respects its limit', () => {
  const svg=tracePixels(image('.......R','......RR','.....RRR','....RRRR',
    '...RRRRR','..RRRRRR','.RRRRRRR','RRRRRRRR'));
  assert.ok(svg.match(/ d="M([^"]+)Z"/)[1].split(' ').length<20);
  const gradient=tracePixels(image('WwRGB'),{colors:2});
  assert.equal(new Set(gradient.match(/fill="[^"]+"/g)).size,2);
});

test('A full-size noisy image stays within the illustration editor budget', () => {
  const data=new Uint8ClampedArray(320*320*4);
  let seed=5;
  for (let i=0;i<data.length;i++) {
    seed=Math.imul(seed,1664525)+1013904223;
    data[i]=i%4===3 ? 255 : seed>>>24;
  }
  const svg=tracePixels({width:320,height:320,data},{colors:16});
  assert.ok(svg.length<2100000);
  assert.ok(svg.match(/<path/g).length<16000);
  assert.doesNotMatch(svg,/undefined|NaN|Infinity|[^\x00-\x7f]/);
});

test('JPEG-like flecks and antialias edges do not become hundreds of tiny editable shapes', () => {
  const size=128, data=new Uint8ClampedArray(size*size*4);
  for (let y=0;y<size;y++) {
    for (let x=0;x<size;x++) {
      const r=Math.hypot(x-64,y-64), noise=(x*13+y*3)%11;
      const color=r>50?[255,255,255]:r>49?[155,135,190]:r>42?[40,20,90]:[250,175,50];
      data.set([...color.map(c=>c-noise),255],(y*size+x)*4);
    }
  }
  const svg=tracePixels({width:size,height:size,data},{removeBackground:true});
  const count=svg.match(/<path/g).length;
  assert.ok(count>=2 && count<=10, 'Expected a ring and a centre, got '+count+' parts');
});

test('A single-pixel line in flat artwork is preserved', () => {
  const rows=Array(60).fill('.'.repeat(60));
  rows[30]='B'.repeat(60);
  const svg=tracePixels(image(...rows));
  assert.equal(svg.match(/<path/g).length,1);
  assert.match(svg,/fill-opacity="0.5"/);
});
