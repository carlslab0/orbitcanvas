// Clockwise from north. Leave the horizontal axis open for overview links.
const spokes = [[0, -1.6], [1, -1], [1, 1], [0, 1.6], [-1, 1], [-1, -1]];
const byCount = [[], [0], [1, 4], [0, 2, 4], [1, 2, 4, 5], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5]];
const overview = { w: 960, h: 540 };

export function radialLayout(groups, { left, top, dx, dy }) {
  const hubs = [], frames = [];
  for (let start = 0; start < groups.length; start += spokes.length) {
    const page = groups.slice(start, start + spokes.length);
    const first = frames.length;
    let minX = 0, maxX = overview.w;
    // Measure relative to the overview. A pinned row reserves its usual slot.
    page.forEach(({ rows }, i) => {
      const [u, v] = spokes[byCount[page.length][i]];
      rows.forEach(({ frame }, j) => {
        const x = (overview.w - frame.w) / 2 + u * dx * (j + 1);
        const y = top + (overview.h - frame.h) / 2 + v * dy * (j + 1);
        frames.push({ x, y });
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x + frame.w);
      });
    });
    // Shift the whole page past obstacles or the previous page's longest arm.
    const x = left - minX;
    hubs.push({ x, y: top });
    for (let i = first; i < frames.length; i++) frames[i].x += x;
    left = x + maxX + 260;
  }
  return { hubs, frames };
}
