// Pick a backdrop from agreeing corners. Flood only matching edge-connected
// pixels, so enclosed details (e.g. the whites of eyes) keep their colour.
function eraseBackground(data,w,h) {
  const end=w*h-1, corners=[0,w-1,end-w+1,end];
  const similar=(a,b)=>data[4*b+3]>220 && [0,1,2].every(k=>Math.abs(data[4*a+k]-data[4*b+k])<=28);
  const bg=corners.find(i=>data[i*4+3]>220 && corners.filter(j=>similar(i,j)).length>=3);
  if (bg===undefined) return;
  const stack=[];
  const visit=i=>{
    if (similar(bg,i)) {
      data[4*i+3]=0;
      stack.push(i);
    }
  };
  for (let x=0;x<w;x++) { visit(x); visit(end-x); }
  for (let y=0;y<h;y++) { visit(y*w); visit(y*w+w-1); }
  while (stack.length) {
    const i=stack.pop();
    if (i%w) visit(i-1);
    if (i%w<w-1) visit(i+1);
    if (i>=w) visit(i-w);
    if (i<=end-w) visit(i+w);
  }
}

// Repeatedly split the colour bucket with the greatest total variance.
// Flat logos keep their exact colours when they fit in the requested palette.
function quantize(data,colors,w,h) {
  const visible=[];
  for (let i=0;i<data.length;i+=4) if (data[i+3]>=16) visible.push(i);
  if (!visible.length) throw Error('Empty image');
  function bucket(indices) {
    const rgb=[0,0,0], squares=[0,0,0];
    for (const i of indices) {
      for (let k=0;k<3;k++) {
        const channel=data[i+k];
        rgb[k]+=channel;
        squares[k]+=channel*channel;
      }
    }
    const spread=squares.map((n,k)=>n-rgb[k]*rgb[k]/indices.length);
    const score=Math.max(...spread);
    return {indices,score,channel:spread.indexOf(score),mean:rgb.map(n=>n/indices.length)};
  }
  const buckets=[bucket(visible)];
  while (buckets.length<colors) {
    const best=buckets.reduce((a,b)=>a.score>b.score?a:b);
    if (!best.score) break;
    const halves=[[],[]], k=best.channel;
    for (const i of best.indices) halves[+(data[i+k]>best.mean[k])].push(i);
    buckets.splice(buckets.indexOf(best),1,...halves.map(bucket));
  }
  const noisy=buckets.some(b=>b.score);
  if (noisy) {
    // Compression can split a flat fill into many almost identical shades.
    buckets.sort((a,b)=>b.indices.length-a.indices.length);
    for (let i=buckets.length-1;i>0;i--) {
      const current=buckets[i];
      const same=buckets.find(other=>other.mean.every((v,k)=>Math.abs(v-current.mean[k])<24));
      if (same!==current) {
        same.indices=same.indices.concat(current.indices);
        buckets.splice(i,1);
      }
    }
  }
  // Zero is transparent, including the one-pixel border used by the tracer.
  const stride=w+2, labels=new Uint16Array(stride*(h+2));
  for (const [index,{indices}] of buckets.entries()) {
    for (const i of indices) {
      const p=i/4;
      labels[(Math.floor(p/w)+1)*stride+p%w+1]=index*8+Math.round(data[i+3]/255*8);
    }
  }
  const palette=buckets.map(({mean})=>'#'+mean.map(n=>Math.round(n).toString(16).padStart(2,'0')).join(''));
  const mixedAlpha=visible.some(i=>data[i+3]!==data[visible[0]+3]);
  return {labels,palette,noisy:noisy || mixedAlpha};
}

// Keep antialias and compression noise from becoming separate parts.
// Clean up mixed edges first, without eroding one-pixel lines in flat art.
// Pool blocks only when a complex photo would overwhelm the editor.
function simplify(labels,w,h,noisy) {
  const stride=w+2, counts=new Uint32Array(257);
  function filter(radius,step=1) {
    const next=labels.slice();
    for (let y=0;y<h;y+=step) {
      for (let x=0;x<w;x+=step) {
        const right=Math.min(x+step,w), bottom=Math.min(y+step,h);
        let mode=labels[(y+1)*stride+x+1];
        counts.fill(0);
        for (let j=Math.max(0,y-radius);j<Math.min(h,bottom+radius);j++) {
          for (let k=Math.max(0,x-radius);k<Math.min(w,right+radius);k++) {
            const id=labels[(j+1)*stride+k+1];
            if (++counts[id]>counts[mode]) mode=id;
          }
        }
        if (step===1) next[(y+1)*stride+x+1]=mode;
        else for (let j=y+1;j<=bottom;j++) next.fill(mode,j*stride+x+1,j*stride+right+1);
      }
    }
    labels=next;
  }
  if (noisy && Math.min(w,h)>=24) {
    const original=labels;
    filter(2);
    filter(1);
    filter(1);
    if (!labels.some(Boolean)) labels=original;
  }
  for (let step=2;;step*=2) {
    let corners=0;
    for (let i=stride+1;i<labels.length;i++) {
      if ((labels[i]!==labels[i-1] || labels[i-stride]!==labels[i-stride-1]) &&
          (labels[i]!==labels[i-stride] || labels[i-1]!==labels[i-stride-1])) corners++;
    }
    if (corners<7500) return labels;
    filter(0,step);
  }
}

// Soften stair steps by averaging adjacent pixel corners. Preserve sharp
// corners on long runs and junctions where several different fills meet.
function contour(points,stride,grid) {
  const offset=n=>Math.max(-1,Math.min(1,n/4));
  const coords=points.map(v=>[v%stride-1,Math.floor(v/stride)-1]);
  const smooth=coords.map(([x,y],i)=>{
    const [a,b]=coords.at(i-1), [c,d]=coords[(i+1)%coords.length];
    const v=points[i];
    const fills=new Set([grid[v],grid[v-1],grid[v-stride],grid[v-stride-1]]);
    if (points.length<=4 || fills.size>2 ||
        (Math.abs(a-x)+Math.abs(b-y)>1 && Math.abs(c-x)+Math.abs(d-y)>1)) return [x,y];
    return [x+offset(a+c-2*x),y+offset(b+d-2*y)];
  });
  const result=smooth.filter(([x,y],i)=>{
    const [a,b]=smooth.at(i-1), [c,d]=smooth[(i+1)%smooth.length];
    return (x-a)*(d-y)!==(y-b)*(c-x);
  });
  return 'M'+(result.length>=3?result:coords).map(p=>p.join(' ')).join(' ')+'Z';
}

export function tracePixels({width:w,height:h,data}, {colors=8,removeBackground=false}={}) {
  if (![w,h].every(n=>Number.isInteger(n) && n>0 && n<=320) || data.length!==w*h*4 ||
      !Number.isInteger(colors) || colors<1 || colors>32) throw Error('Invalid image or palette size');
  if (removeBackground) {
    data=data.slice();
    eraseBackground(data,w,h);
  }
  const {labels,palette,noisy}=quantize(data,colors,w,h);
  const grid=simplify(labels,w,h,noisy);
  const stride=w+2, seen=new Uint8Array(grid.length), edges=new Uint8Array(grid.length);
  const neighbor=[-stride,1,stride,-1], corner=[0,1,stride+1,stride], move=[1,stride,-1,-stride];
  const paths=[];
  for (let i=0;i<grid.length;i++) {
    const id=grid[i];
    if (!id || seen[i]) continue;
    // One connected component per editable path. Keep the ink to the right
    // of every directed edge, so holes automatically wind the other way.
    const stack=[i], starts=[];
    seen[i]=1;
    while (stack.length) {
      const pixel=stack.pop();
      for (let d=0;d<4;d++) {
        const next=pixel+neighbor[d];
        if (grid[next]!==id) {
          const start=pixel+corner[d];
          edges[start]|=1<<d;
          starts.push(start*4+d);
        } else if (!seen[next]) {
          seen[next]=1;
          stack.push(next);
        }
      }
    }
    let path='';
    for (const edge of starts) {
      const start=Math.floor(edge/4), first=edge%4;
      let v=start, direction=first;
      if (!(edges[v]&(1<<direction))) continue;
      const points=[];
      do {
        edges[v]^=1<<direction;
        v+=move[direction];
        const right=(direction+1)%4, left=(direction+3)%4;
        const turn=v===start ? first : edges[v]&(1<<right) ? right : edges[v]&(1<<direction) ? direction : left;
        if (turn!==direction) points.push(v);
        direction=turn;
      } while (v!==start);
      path+=contour(points,stride,grid);
    }
    const color=palette[Math.floor((id-1)/8)], alpha=((id-1)%8+1)/8;
    paths.push('<path fill="'+color+'"'+(alpha<1?' fill-opacity="'+alpha+'"':'')+' d="'+path+'"/>');
  }
  if (!paths.length) throw Error('Empty image');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+paths.join('')+'</svg>';
}
