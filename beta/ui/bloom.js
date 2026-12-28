// An illustrated, editable example of a camera story with coordinated motion.
// All artwork uses the same elements available in the offline editor.
import { createBlankDeck, newConnection, newEffect, newFrame, newItem, newSection, newStop, parseDeck } from '../core/model.js';

export function bloom() {
  const cream='#fff5d8', peach='#ffb6a1', sun='#ffce4d', pink='#ffc3cc', berry='#e93249';
  const red='#a91643', dark='#163f30', green='#238156', lime='#c8e775', leaf='#539c51';
  const deck={...createBlankDeck(), title:'Bloom · A tiny orchard',
    backdrop:{kind:'gradient',color:'#f8e9ba',color2:'#c8ddaf',angle:145}};
  let serial=0, frame, groupId;
  function panel(id, x, y, color) {
    frame={...newFrame({x,y,w:1280,h:720,title:''}),id};
    deck.frames.push(frame);
    add('shape',0,0,1280,720,color,{locked:true,layerName:'Paper'});
    return frame;
  }
  function add(type,x,y,w,h,color,props={}) {
    const obj={...newItem(type,{x,y,w,h,color,groupId,...props}),id:frame.id+'-'+ ++serial};
    frame.items.push(obj);
    return obj;
  }
  const oval=(x,y,w,h,c,rotation=0)=>add('circle',x-w/2,y-h/2,w,h,c,{rotation});
  const spark=(x,y,w,c)=>add('drawing',x-w/2,y-w/2,w,w,c,{variant:'spark'});
  const word=(text,x,y,w,size,color,props={})=>add('text',x,y,w,size*1.4,color,
    {text,fontSize:size,fontFamily:'system-ui',weight:600,lineHeight:1.13,...props});
  function headline(one,two,ink) {
    const style={weight:500,fontFamily:'Georgia',spacing:-4};
    const width=frame.id==='cover' ? 562 : 650;
    word(one,72,151,width,119,ink,style);
    word(two,72,272,width,119,ink,{...style,italic:true});
  }
  function chapter(n,label,color) {
    word('BLOOM     /     '+label,76,58,760,19,color,{weight:700,spacing:3});
    word(n+'   /   04',1040,58,163,19,color,{align:'right',spacing:2});
    add('line',78,107,1122,2,color,{opacity:54});
  }
  function blossom(x,y,size,center,petal,group) {
    groupId=group;
    for (let i=0;i<5;i++) {
      const t=i*Math.PI*.4;
      oval(x+Math.sin(t)*size*.48,y-Math.cos(t)*size*.48,size*.86,size*1.02,petal,i*72);
    }
    oval(x,y,size*.84,size*.84,center);
    for (let i=0;i<12;i++) {
      const t=i*Math.PI/6;
      oval(x+Math.sin(t)*size*.31,y-Math.cos(t)*size*.31,size*.06,size*.11,dark,i*30);
    }
    oval(x,y,size*.34,size*.34,lime);
    groupId=undefined;
  }
  function strawberry(x,y,size,group) {
    groupId=group;
    add('drawing',x-size*.5,y-size*.43,size,size*.99,berry,{variant:'heart',layerName:'Strawberry'});
    for (const [j,count] of [5,6,5,4,3,2,1].entries()) {
      const r=j<2 ? .114 : .108;
      for (let i=0;i<count;i++) {
        const col=i-(count-1)/2;
        const cx=x+size*r*col,cy=y+size*(j*.099-.232+.008*col*col);
        oval(cx,cy+size*.012,size*.053,size*.08,red,Math.round(-col*9));
        oval(cx,cy,size*.036,size*.064,sun,Math.round(-col*9));
      }
    }
    oval(x+size*.041,y-size*.48,size*.068,size*.29,dark,22);
    for (const [dx,dy,degrees,c] of [[-.168,-.453,-64,green],[.168,-.453,62,leaf],
      [-.149,-.361,69,dark],[.148,-.361,-69,green],[0,-.339,8,leaf]]) {
      oval(x+size*dx,y+size*dy,size*.123,size*.36,c,degrees);
    }
    groupId=undefined;
  }
  function bee(x,y) {
    const start=frame.items.length;
    groupId='pollinator';
    oval(x+19,y-46,45,94,'#afdcd1',24);
    oval(x-10,y-45,49,99,'#d7f0dd',-38);
    oval(x,y,129,84,dark);
    oval(x+6,y,106,81,sun);
    for (const dx of [-13,17]) oval(x+dx,y,20,82,dark);
    oval(x-56,y-1,70,70,dark);
    oval(x-65,y-10,11,11,cream);
    oval(x-48,y+25,22,22,sun);
    groupId=undefined;
    return frame.items.slice(start);
  }
  const start=panel('cover',0,0,cream);
  chapter('01','GARDEN NOTES',dark);
  headline('A tiny','orchard',dark);
  word('One strawberry holds',79,477,586,37,dark);
  word('a crowd of little fruits.',79,527,600,37,dark);
  word('FOLLOW THE FLOWER   →',78,633,578,20,green,{spacing:2,jumpId:'pollination'});
  oval(944,407,524,524,peach);
  strawberry(941,433,397,'hero-berry');
  spark(1167,221,68,dark);
  spark(723,564,49,dark);
  spark(1117,598,33,cream);

  const flower=panel('flower',1540,0,dark);
  chapter('02','POLLINATION',cream);
  headline('First, a','visitor.',cream);
  word('A bee moves pollen',79,480,566,37,lime);
  word('across the flower.',79,531,566,37,lime);
  oval(993,570,108,322,green,64);
  oval(820,556,92,244,leaf,-50);
  blossom(933,401,232,sun,cream,'flowers');
  const visitor=bee(1015,346);
  word('LOOK CLOSER   →',78,633,420,20,cream,{spacing:2,jumpId:'achenes'});

  const detail=panel('detail',1540,960,pink);
  chapter('03','THE FRUIT',dark);
  headline('Every dot','is a fruit.',dark);
  word('The seed is tucked inside',79,478,594,35,dark);
  word('a tiny fruit called an achene.',79,529,618,35,dark);
  word('ZOOM IN   →',78,633,480,20,red,{spacing:2,jumpId:'close-up'});
  strawberry(963,428,411,'ripe-berry');
  const ring=add('drawing',866,349,54,58,cream,{variant:'ring',layerName:'Look closely'});
  const pointer=add('arrow',737,366,120,24,cream,{direction:'right'});

  const finish=panel('finish',0,960,lime);
  chapter('04','BACK IN THE GARDEN',dark);
  headline('Pick one.','Find many.',dark);
  word('How many fruits can you',79,480,650,35,dark);
  word('count on a real strawberry?',79,530,650,35,dark);
  word('REPLAY   ↺',78,633,265,20,dark,{spacing:2,jumpId:'begin'});
  word('SEE THE MAP   →',336,633,330,20,dark,{spacing:2,jumpId:'whole'});
  oval(985,403,463,463,dark);
  blossom(954,340,160,sun,cream,'small-flower');
  strawberry(1042,484,252,'small-berry');
  spark(1192,262,53,cream);
  spark(764,489,48,cream);
  spark(793,226,30,green);

  function stop(id,title,at,notes,transition={}) {
    return {...newStop(at.id?{type:'frame',frameId:at.id}:at,{title,notes,
      transition:{duration:1120,easing:'smooth',...transition}}),id};
  }
  const cover=stop('begin','A tiny orchard',start,
    'Ask the audience to imagine holding a strawberry. How many fruits are in your hand?');
  const flight=stop('pollination','First, a visitor',flower,
    'Advance once to bring in the bee. A strawberry flower has many pistils. A visiting insect can distribute pollen across them.',
    {travel:'wide',bend:-108});
  const path=[[22,-18],[44,-31],[66,-34],[86,-32],[106,-23],[124,-12],[143,-6],
    [161,-8],[177,-19],[191,-39],[203,-61],[214,-90],[216,-123],[210,-160],[195,-196]];
  flight.effects=visitor.map((item,i)=>({...newEffect(item.id,'fade-in',
    {motion:'path',path,duration:1850,start:i?'with':undefined}),id:'landing-'+i}));
  const dots=stop('achenes','Every dot is a fruit',detail,
    'The fleshy red part is enlarged flower tissue. Each little fruit on its surface contains a seed. Advance to mark one.',
    {travel:'wide',bend:80});
  dots.effects=[ring,pointer].map((item,i)=>({...newEffect(item.id,'fade-in',
    {motion:'pop',duration:420,start:i?'with':undefined,delay:i*120}),id:'look-'+i}));
  const close=stop('close-up','Inside the circle',{type:'region',
    rect:{x:detail.x+724,y:detail.y+265,w:383,h:215.4375},fit:true},
    'Point out the yellow achene. Look for its neighbors. Use a real specimen for a count.');
  const overview=stop('whole','From flower to fruit',{type:'wide',frameIds:deck.frames.map(f=>f.id)},
    'Use the arrows to retrace the sequence. Select any frame to revisit it.',{duration:1480,bend:-145});
  const end=stop('question','Pick one. Find many.',finish,
    'Try this with a strawberry at home. Return to the opening question or the map to discuss.');
  deck.story=[cover,{...newSection('How it grows'),id:'growth',children:[flight,dots,close]},overview,end];
  deck.connections=[[start,flower,'Visit'],[flower,detail,'Grow'],[detail,finish,'Count']].map(([a,b,label],i)=>({
    ...newConnection(a.id,b.id,label,{bend:i===1?10:-12,weight:7,color:dark,dash:'dashed'}),id:'link-'+i,
  }));
  return parseDeck(JSON.stringify(deck));
}
