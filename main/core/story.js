export const DEFAULT_MOVE = Object.freeze({ bend: 0, duration: 620 });

export function storyEntries(deck) {
  const entries = [];
  function visit(siblings, parent, depth, ancestors) {
    siblings.forEach((node, index) => {
      entries.push({ node, siblings, parent, index, depth, ancestors });
      if (node.type === 'section') visit(node.children, node, depth + 1, [...ancestors, node.id]);
    });
  }
  visit(deck.story, null, 0, []);
  return entries;
}

export function storySteps(deck) {
  return storyEntries(deck).map(({ node }) => node).filter((node) => node.type === 'stop');
}

export function frameStop(deck, frameId) {
  if (deck.frames.some(frame => frame.id === frameId && frame.free)) {
    return storySteps(deck).find(stop => stop.target.type === 'canvas');
  }
  return storySteps(deck).find(({ target }) => target.type === 'frame' && target.frameId === frameId);
}

// All camera fitting, marquee selection and alignment use the visible bounding box.
export function visualBox(item) {
  if (!item.rotation) return { x: item.x, y: item.y, w: item.w, h: item.h };
  const theta = item.rotation * Math.PI / 180;
  const c = Math.abs(Math.cos(theta)), s = Math.abs(Math.sin(theta));
  const w = item.w * c + item.h * s, h = item.h * c + item.w * s;
  return { x: item.x + (item.w - w) / 2, y: item.y + (item.h - h) / 2, w, h };
}

// The free layer uses world coordinates. Its transparent wrapper has no camera bounds.
export function canvasBoxes(frames) {
  return frames.flatMap(frame => frame.free ? frame.items.map(visualBox) : [frame.rotation ? visualBox(frame) : frame]);
}

export function boundsForFrames(frames) {
  frames = canvasBoxes(frames);
  if (!frames.length) return { x: 0, y: 0, w: 0, h: 0 };
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { x, y, w, h } of frames) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + w);
    bottom = Math.max(bottom, y + h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function intersection(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

export function viewForStop(deck, stop) {
  const target = stop?.target ?? { type: 'canvas' };
  const frame = deck.frames.find(({ id }) => id === target.frameId);
  switch (target.type) {
    case 'frame':
      return frame ? { rect: frame, frameIds: [frame.id], wide: false, maxScale: 2.2,
        clean: stop.stage === 'clean' && !frame.free } : null;
    case 'object': {
      const item = frame?.items.find(({ id }) => id === target.itemId);
      const box = item && visualBox(item);
      const rect = frame?.free ? box : box && intersection(frame, { ...box, x: frame.x + box.x, y: frame.y + box.y });
      return rect ? { rect, frameIds: [frame.id], wide: false, maxScale: 6 } : null;
    }
    case 'region':
      return {
        rect: target.rect, wide: true, maxScale: target.fit === true ? 72 : 6,
        frameIds: deck.frames.filter(candidate => canvasBoxes([candidate]).some(box => intersection(box, target.rect))).map(({ id }) => id),
      };
    case 'wide': {
      const frames = deck.frames.filter(({ id }) => target.frameIds.includes(id));
      return frames.length >= 2 ? {
        rect: connectedBounds(deck, frames), frameIds: frames.map(({ id }) => id), wide: true, maxScale: 2.2,
      } : null;
    }
    case 'canvas':
      return { rect: connectedBounds(deck), frameIds: deck.frames.map(({ id }) => id), wide: true, maxScale: 2.2 };
    default:
      return null;
  }
}

// Camera stops and the editor use exactly the same geometry for wide shots.
// A connector must be fully visible even when its endpoints are on a line.
export function connectionLabelSize(length,label) {
  // At normal zoom labels are 18px. A phone or a far-out view can enlarge
  // short labels without letting a long paragraph cover the whole canvas.
  return Math.max(18,Math.min(96,length*.065,length*.85/Math.max(1,Array.from(label).length)));
}

export function connectedBounds(deck, frames = deck.frames) {
  if (!deck.connections?.length) return boundsForFrames(frames);
  const byId = new Map(frames.map(f => [f.id, f]));
  const boxes = [...frames];
  for (const link of deck.connections) {
    const from = byId.get(link.from), to = byId.get(link.to);
    if (!from || !to) continue;
    const curve = connectionRoute(from, to, link.bend);
    // Axis extrema of a quadratic can occur away from the midpoint.
    for (const key of ['x','y']) {
      const a = curve.start[key], b = curve.control[key], c = curve.end[key];
      const t = (a - b) / (a - 2*b + c);
      if (t > 0 && t < 1) {
        const {x,y} = pointOnCurve(curve,t);
        boxes.push({x:x-10,y:y-10,w:20,h:20});
      }
    }
    if (link.label) {
      const size = connectionLabelSize(curve.length,link.label);
      const width = Array.from(link.label).length * size + 12;
      boxes.push({x:curve.x-width/2, y:curve.y-size*1.7-12, w:width,h:size*1.7+12});
    }
  }
  return boundsForFrames(boxes);
}

// Find the first place the curve leaves the padded frame. Work from both
// ends, then extract that exact segment with a de Casteljau subdivision.
function exitTime(curve, frame, reverse) {
  function inside(t) {
    const p = pointOnCurve(curve, reverse ? 1 - t : t);
    return p.x > frame.x - 3 && p.y > frame.y - 3 &&
      p.x < frame.x + frame.w + 3 && p.y < frame.y + frame.h + 3;
  }
  let hi = 1/16;
  while (hi < 1 && inside(hi)) hi += 1/16;
  let lo = hi - 1/16;
  for (let i=0; i<20; ++i) {
    const mid = (lo + hi) / 2;
    if (inside(mid)) lo = mid;
    else hi = mid;
  }
  return reverse ? 1-hi : hi;
}

export function connectionRoute(from, to, bend = 0) {
  const {start:a, end:b, normal} = motionCurve(from,to);
  const length = Math.max(100, Math.hypot(b.x-a.x,b.y-a.y));
  const curve = motionCurve(from, to, bend * length / 100);
  const u = exitTime(curve,from,false), v = exitTime(curve,to,true);
  let start = pointOnCurve(curve,u), end = pointOnCurve(curve,v);
  let control;
  if (v>u && Math.hypot(end.x-start.x,end.y-start.y)>10) {
    const c = curve.control;
    control = {
      x:start.x+(v-u)*((1-u)*(c.x-a.x)+u*(b.x-c.x)),
      y:start.y+(v-u)*((1-u)*(c.y-a.y)+u*(b.y-c.y)),
    };
  } else {
    // When the frames touch or overlap there is no straight open segment.
    const bottom = bend * normal.y > 0;
    start = {x:a.x-Math.min(20,from.w/4),y:bottom ? from.y+from.h+3 : from.y-3};
    end = {x:b.x+Math.min(20,to.w/4),y:bottom ? to.y+to.h+3 : to.y-3};
    const offset = 68 + Math.abs(bend)*length/50;
    control = {x:(a.x+b.x)/2, y:bottom ? Math.max(start.y,end.y)+offset : Math.min(start.y,end.y)-offset};
  }
  const route = {start,control,end};
  return {...route,...pointOnCurve(route,.5),normal,length};
}

export function motionCurve(from, to, bend = 0) {
  const start = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
  const end = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  const normal = distance ? { x: -dy / distance, y: dx / distance } : { x: 0, y: -1 };
  return {
    start, end, normal,
    control: { x: (start.x + end.x) / 2 + 2 * normal.x * bend, y: (start.y + end.y) / 2 + 2 * normal.y * bend },
  };
}

export function pointOnCurve({ start, end, control }, progress) {
  const remaining = 1 - progress;
  return {
    x: remaining ** 2 * start.x + 2 * remaining * progress * control.x + progress ** 2 * end.x,
    y: remaining ** 2 * start.y + 2 * remaining * progress * control.y + progress ** 2 * end.y,
  };
}

/** Identical camera path for the editor, projector and portable player.
 * The rendered start can differ from 'from' if the last move was interrupted. */
export function cameraFlight(from, to, start, endScale, width, height, move, reverse) {
  const x = (width / 2 - start.e) / start.a, y = (height / 2 - start.f) / start.a;
  const curve = motionCurve({x, y, w: 0, h: 0}, to, reverse ? -move.bend : move.bend);
  const mid = pointOnCurve(curve, .5);
  const natural = Math.sqrt(start.a * endScale);
  let middle = natural;
  if (move.travel === 'wide') {
    // At halfway, both stops must fit around the bent path's actual center.
    const radiusX = Math.max(Math.abs(x - mid.x) + from.w / 2,
      Math.abs(curve.end.x - mid.x) + to.w / 2);
    const radiusY = Math.max(Math.abs(y - mid.y) + from.h / 2,
      Math.abs(curve.end.y - mid.y) + to.h / 2);
    middle = Math.min(start.a, endScale, .44 * width / radiusX, .44 * height / radiusY);
  } else if (move.travel === 'custom') {
    middle *= 1 - (move.pullback ?? 50) / 100;
  }
  const keyframes = Array.from({length: 49}, (_, index) => {
    const t = index / 48, center = pointOnCurve(curve, t);
    let scale = start.a * (endScale / start.a) ** t;
    if (move.travel === 'wide') {
      // Meet at the widest scale with no snap or overshoot near a small stop.
      const distance = Math.abs(t * 2 - 1);
      const endpoint = t < .5 ? start.a : endScale;
      scale = middle * (endpoint / middle) ** (distance * distance * (2 - distance));
    } else if (move.travel === 'custom') {
      scale *= (middle / natural) ** (4 * t * (1 - t));
    }
    const tx = width / 2 - center.x * scale, ty = height / 2 - center.y * scale;
    return { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')' };
  });
  const easing = move.easing === 'linear' ? 'linear' : move.easing === 'smooth'
    ? 'ease-in-out' : 'cubic-bezier(.27,.73,.26,1)';
  return [keyframes, { duration: move.duration, easing }];
}
