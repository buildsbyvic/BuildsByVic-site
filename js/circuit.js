/* Faint light pulses along the circuit traces: in the side margins on wide
   screens, in the page header on smaller ones. Loaded by main.js on desktops. Moves with transform and opacity, so
   the browser never repaints the page for it. Routes come from tools/circuit.py. */
const TILE = 1800;
const SPEED = 95;              // px per second
const GAP = [2200, 4200];      // wait between pulses, in ms
const MAX = 2;

const wide = matchMedia('(min-width: 1680px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const main = document.querySelector('main');
const routes = await (await fetch(new URL('../assets/img/decor/circuit-routes.json', import.meta.url))).json();

function layer(parent, side) {
  const el = document.createElement('div');
  el.className = `pulses ${side}`;
  el.setAttribute('aria-hidden', 'true');
  parent.append(el);
  return el;
}
const margins = { left: layer(main, 'left'), right: layer(main, 'right') };
const header = document.querySelector('.page-hero:not(:has(img))');
const headerLayer = header && layer(header, 'right');
const HEADER_SHIFT = -1010;    // matches background-position in style.css

let live = 0;
let side = 'right';

function pulse() {
  const inHeader = !wide.matches;
  if (inHeader && !header) return;
  side = inHeader || side === 'left' ? 'right' : 'left';
  const area = inHeader ? header : main;
  const into = inHeader ? headerLayer : margins[side];
  const shift = inHeader ? HEADER_SHIFT : 0;
  const scale = area.getBoundingClientRect().width / area.offsetWidth || 1;
  const box = area.getBoundingClientRect();
  const top = -box.top / scale;
  const bottom = top + innerHeight / scale;
  const reach = inHeader ? Math.min(area.offsetWidth * 0.46, 560) * 0.55 : ((area.offsetWidth - 1140) / 2) * 0.7;   // stay out of the faded part
  const edge = inHeader ? 12 : 90;
  const seen = [];
  for (const r of routes[side]) {
    if (r[r.length - 2] > reach) continue;
    for (let y = Math.floor((top - shift) / TILE) * TILE + shift; y < bottom; y += TILE) {
      const a = r[1] + y, b = r[r.length - 1] + y;
      if (Math.min(a, b) > Math.max(top, 0) + edge && Math.max(a, b) < Math.min(bottom, area.offsetHeight) - 12) seen.push([r, y]);
    }
  }
  if (!seen.length) return;

  const [r, y] = seen[Math.floor(Math.random() * seen.length)];
  const pts = [];
  let length = 0;
  for (let i = 0; i < r.length; i += 2) {
    if (i) length += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]);
    pts.push([r[i], r[i + 1] + y, length]);
  }
  const travel = 0.82;         // the rest of the time is the glow at the solder point
  const at = ([px, py], s) => `translate(${px}px, ${py}px) scale(${s})`;
  const frames = pts.map((p) => ({ transform: at(p, 1), offset: (p[2] / length) * travel }));
  const end = pts[pts.length - 1];
  frames.push({ transform: at(end, 1.7), offset: 0.88 }, { transform: at(end, 1.3), offset: 1 });
  const duration = (length / SPEED / travel) * 1000;

  const dot = document.createElement('i');
  into.append(dot);
  live += 1;
  dot.animate([{ opacity: 0 }, { opacity: 0.6, offset: 0.15 }, { opacity: 0.6, offset: 0.88 }, { opacity: 0 }], { duration });
  dot.animate(frames, { duration }).finished.catch(() => {}).then(() => { dot.remove(); live -= 1; });
}

(function next() {
  setTimeout(() => {
    if (!calm.matches && !document.hidden && live < MAX) pulse();
    next();
  }, GAP[0] + Math.random() * (GAP[1] - GAP[0]));
})();
