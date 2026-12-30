const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const main = document.querySelector('main');
const land = document.querySelector('.land');
const STEP = 6;        // spacing of the points along the sheep's path, in px
const SPEED = 165;     // how fast the herd walks, in px per second (phones: 115)

// ---------- Top bar: underline the section you're in ----------
{
  const links = [...document.querySelectorAll('nav a')];
  const parts = links.map(a => document.querySelector(a.getAttribute('href')));
  const mark = () => {
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    let now = 0;
    parts.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.4) now = i; });
    if (atEnd) now = parts.length - 1;
    links.forEach((a, i) => i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  };
  addEventListener('scroll', mark, { passive: true });
  addEventListener('resize', mark);
  mark();
}

// ---------- The land: farms around Home, then open grassland ----------
let trail = [];   // points along the sheep's path: {x, y, angle}
let herd = [];
let stops = [];   // the "pages": Home, each project, Contact. {from, to} in px down the page
let spotFree = () => true, clearWay = () => true;

function drawLand() {
  const W = main.clientWidth, H = main.offsetHeight;
  const phone = W <= 700;
  // Position of an element on the land. Ignores tilts and entrance animations.
  const box = el => {
    let x = 0, y = 0;
    for (let e = el; e && e !== main; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  // Same "random" numbers every time, so the land doesn't reshuffle.
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pick = a => a[Math.floor(rnd() * a.length)];

  // How much farmland is left at this height: 1 around Home, fading to 0 in the open grassland
  const hero = box(document.querySelector('.hero'));
  const fadeFrom = hero.h * 0.72, fadeOver = phone ? 760 : 1050;
  const farm = y => Math.min(1, Math.max(0, 1 - (y - fadeFrom) / fadeOver));

  // Fields: a wobbly grid that leans with the land
  const cw = Math.max(150, W / 6), ch = cw * 0.82;
  const cols = Math.ceil(W / cw) + 3, rows = Math.ceil((fadeFrom + fadeOver) / ch) + 5;
  const pt = [];
  for (let j = 0; j <= rows; j++) {
    pt.push([]);
    for (let i = 0; i <= cols; i++) {
      const x = (i - 1.3) * cw + Math.sin(j * 0.7) * cw * 0.3 + (rnd() - 0.5) * cw * 0.34;
      pt[j].push([x, (j - 2.5) * ch + x * 0.13 + (rnd() - 0.5) * ch * 0.34]);
    }
  }
  const kinds = ['--grass-1', '--grass-1', '--grass-2', '--grass-2', '--grass-3', '--grass-3', '--grass-4', '--flowers', '--paddy'];
  let fields = '', last = '';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let k = pick(kinds);
    const left = farm((pt[j][i][1] + pt[j + 1][i + 1][1]) / 2);
    const see = left === 1 ? 1 : Math.max(0, Math.min(1, left * 1.25 - rnd() * 0.35));
    if (k === last) k = pick(kinds);
    last = k;
    const d = 'M' + [pt[j][i], pt[j][i + 1], pt[j + 1][i + 1], pt[j + 1][i]].map(p => p.map(Math.round).join(' ')).join('L') + 'Z';
    if (see < 0.04) continue;
    fields += `<g opacity="${see.toFixed(2)}"><path d="${d}" fill="var(${k})" stroke="var(--bund)" stroke-width="6" stroke-linejoin="round"/>`;
    const tex = k === '--flowers' ? 'dots' : k === '--paddy' ? 'water' : k === '--grass-4' ? 'tea' : rnd() < 0.55 ? pick(['rows', 'rows2', 'tufts']) : '';
    if (tex) fields += `<path d="${d}" fill="url(#${tex})"/>`;
    fields += '</g>';
  }

  // The sheep's path: past Home, then between the drawing and the writing in every row
  const way = phone
    ? [[W * 0.2, -60], [W * 0.36, hero.h * 0.17], [W * 0.07, hero.h * 0.42], [W * 0.3, hero.h * 0.9]]
    : [[W * 0.2, -60], [W * 0.09, hero.h * 0.3], [W * 0.1, hero.h * 0.66], [W * 0.3, hero.h * 0.98]];
  document.querySelectorAll('.row').forEach((r, i) => {
    const t = box(r.querySelector('.thing')), p = box(r.querySelector('.paper, .plot'));
    const flip = r.classList.contains('flip');
    if (phone) {
      way.push([W * (flip ? 0.12 : 0.88), t.y + t.h * 0.45]);
      way.push([W * 0.5, p.y + p.h * 0.45]);
    } else {
      const mid = t.x < p.x ? (t.x + t.w + p.x) / 2 : (p.x + p.w + t.x) / 2;
      const y = Math.min(t.y, p.y), h = Math.max(t.y + t.h, p.y + p.h) - y;
      way.push([mid + (flip ? -14 : 14), y + h * 0.3], [mid + (flip ? 14 : -14), y + h * 0.7]);
      way.push([W * (flip ? 0.66 : 0.34), y + h + 62]);
    }
  });
  way.pop();
  way.push([W * 0.42, H + 80]);
  const curve = pts => pts.slice(0, -1).reduce((d, p, i) => {
    const a = pts[i - 1] || p, c = pts[i + 1], e = pts[i + 2] || c;
    return d + `C${p[0] + (c[0] - a[0]) / 6} ${p[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - p[0]) / 6} ${c[1] - (e[1] - p[1]) / 6} ${c}`;
  }, `M${pts[0]}`);
  const d = curve(way);
  const tw = phone ? 34 : Math.min(60, W * 0.05);   // width of the path
  const line = (route, c, w, extra = '') => `<path d="${route}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;

  // The river only keeps Home company, then slips off the right edge
  const rw = phone ? 38 : Math.min(84, W * 0.062);
  const water = curve(phone
    ? [[W * 0.7, -60], [W * 0.74, hero.h * 0.1], [W * 0.93, hero.h * 0.2], [W + 90, hero.h * 0.3]]
    : [[W * 0.82, -60], [W * 0.87, hero.h * 0.28], [W * 0.9, hero.h * 0.6], [W + 110, hero.h * 0.95]]);

  // Soft patches so the open grass isn't flat
  let patches = '';
  for (let y = hero.h * 0.8; y < H; y += 210)
    patches += `<ellipse cx="${rnd() * W}" cy="${y + rnd() * 160}" rx="${W * (0.25 + rnd() * 0.3)}" ry="${90 + rnd() * 120}" fill="url(#${rnd() < 0.5 ? 'sunny' : 'shady'})"/>`;

  land.innerHTML = `<svg width="${W}" height="${H}"><defs>
    <radialGradient id="sunny"><stop stop-color="#c3d07f" stop-opacity=".75"/><stop offset="1" stop-color="#c3d07f" stop-opacity="0"/></radialGradient>
    <radialGradient id="shady"><stop stop-color="#8fa85a" stop-opacity=".6"/><stop offset="1" stop-color="#8fa85a" stop-opacity="0"/></radialGradient>
    <linearGradient id="track" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${fadeFrom}" y2="${fadeFrom + fadeOver}"><stop stop-color="var(--sand)"/><stop offset="1" stop-color="var(--trodden)" stop-opacity=".55"/></linearGradient>
    <pattern id="brush" width="420" height="260" patternUnits="userSpaceOnUse" patternTransform="rotate(-3)"><g fill="none" stroke-linecap="round" stroke-width="5"><path d="M20 30q70-8 150 2M250 58q60 8 130 0M70 104q90 10 170-2M300 132q40-6 90 0M10 168q60-6 120 4M190 196q80 8 160-4M60 236q70 8 130 0" stroke="#8ea557" stroke-opacity=".3"/><path d="M230 20q60 6 140-2M40 68q50-8 140 0M290 96q50 6 100-2M20 134q80 8 150 0M220 160q60-8 150 2M30 204q50 6 110-2M260 232q60-6 120 2" stroke="#d3dd96" stroke-opacity=".3"/></g></pattern>
    <pattern id="rows" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(12)"><path d="M0 4H16" stroke="#3f7d3f" stroke-opacity=".2" stroke-width="4"/></pattern>
    <pattern id="rows2" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(98)"><path d="M0 6H20" stroke="#f3f0a8" stroke-opacity=".28" stroke-width="5"/></pattern>
    <pattern id="tea" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)"><path d="M2 8H20" stroke="#2f6d47" stroke-opacity=".5" stroke-width="10" stroke-linecap="round"/></pattern>
    <pattern id="dots" width="26" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(15)"><g fill="#fbe98a"><circle cx="5" cy="6" r="3.4"/><circle cx="18" cy="16" r="4"/></g><g fill="#a8a032" fill-opacity=".5"><circle cx="16" cy="4" r="2.4"/><circle cx="6" cy="18" r="2.8"/></g></pattern>
    <pattern id="water" width="34" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><path d="M4 8h12M20 22h10" stroke="#eaf6df" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/><path d="M24 10v-5M8 24v-5" stroke="#3f8453" stroke-width="3" stroke-linecap="round"/></pattern>
    <pattern id="tufts" width="44" height="40" patternUnits="userSpaceOnUse"><path d="M8 12l3-7 3 7M28 32l3-7 3 7" fill="none" stroke="#3f7d3f" stroke-opacity=".4" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></pattern>
  </defs>${patches}<rect width="${W}" height="${H}" fill="url(#brush)"/>${fields}
  ${line(water, 'var(--sand)', rw + 20)}${line(water, 'var(--river)', rw, 'id="stream"')}
  ${line(water, 'var(--river-light)', 4, `stroke-dasharray="30 74 12 60" transform="translate(${-rw * 0.2} 0)"`)}
  ${line(water, 'var(--river-light)', 3, `stroke-dasharray="16 90 26 50" stroke-dashoffset="40" transform="translate(${rw * 0.22} 6)"`)}
  ${line(d, 'url(#track)', tw, 'id="trail"')}</svg>`;

  // Remember points along the path, so the sheep can find their way
  const sample = (path, step) => {
    const len = path.getTotalLength(), n = Math.round(len / step);
    return Array.from({ length: n + 1 }, (_, i) => { const p = path.getPointAtLength(len * i / n); return { x: p.x, y: p.y }; });
  };
  trail = sample(land.querySelector('#trail'), STEP);
  trail.forEach((p, i) => {
    const a = trail[Math.max(0, i - 5)], b = trail[Math.min(trail.length - 1, i + 5)];
    p.angle = Math.atan2(b.y - a.y, b.x - a.x);
  });
  const wet = sample(land.querySelector('#stream'), 14);

  // Scatter things wherever there's room: farm life near Home, only flowers and grass further on
  const busy = [...document.querySelectorAll('.thing, .paper, .plot')].map(box);
  const taken = [];
  const free = (x, y, r) =>
    !busy.some(b => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r) &&
    !wet.some(p => Math.hypot(p.x - x, p.y - y) < r + rw / 2 + 6) &&
    !trail.some(p => Math.hypot(p.x - x, p.y - y) < r + tw / 2 + 4) &&
    !taken.some(t => Math.hypot(t.x - x, t.y - y) < (r + t.r) * 0.86);
  const put = (name, x, y, w, turn, cls = '') => {
    const im = new Image();
    im.src = `assets/land/${name}.svg`; im.alt = ''; im.className = cls;
    im.style.cssText = `width:${w}px;left:${x - w / 2}px;top:${y - w / 2}px;rotate:${turn}deg`;
    land.append(im);
  };
  const size = phone ? 0.72 : 1;
  const long = H / 4500;   // longer pages get more flowers
  const plan = [['house', 4, 150], ['umbrella', 3, 60], ['cow-1', 3, 74], ['cow-2', 2, 74], ['banana', 6, 104], ['tree-1', 8, 150], ['tree-3', 6, 130], ['tree-2', 11, 100], ['tree-1', 6, 76],
    ['flowers-1', 8 * long, 210], ['flowers-2', 7 * long, 170], ['tuft', 34 * long, 46]];
  for (const [name, count, base] of plan) {
    const animal = name.startsWith('cow');
    for (let i = 0, tries = 0; i < count && tries < 400; tries++) {
      const w = base * size * (0.85 + rnd() * 0.35), x = rnd() * W, y = rnd() * H, meadow = /flowers|tuft/.test(name);
      // Farm things thin out as the farmland does, and meadow things take over
      if (meadow ? rnd() < farm(y) + 0.1 : rnd() > farm(y) ** 1.6) continue;
      if (!free(x, y, w * 0.42)) continue;
      taken.push({ x, y, r: w * 0.42, solid: !meadow });
      put(name, x, y, w, animal ? rnd() * 360 : name === 'house' ? rnd() * 24 - 12 : rnd() * 12 - 6);
      i++;
    }
  }

  // The "pages" the herd visits. Each one runs to halfway across the gap before the next.
  const parts = [hero, ...[...document.querySelectorAll('.row')].map(box)];
  const work = box(document.querySelector('#work h2'));
  stops = parts.map((p, i) => ({
    from: i === 0 ? 0 : i === 1 ? work.y - 60 : (parts[i - 1].y + parts[i - 1].h + p.y) / 2,
    to: i === 0 ? work.y - 60 : i === parts.length - 1 ? H : (p.y + p.h + parts[i + 1].y) / 2
  }));

  // Is this a good place for a sheep to stand? And can it get there without going under a box?
  const things = taken.filter(t => t.solid);
  spotFree = (x, y, r) => x > r && x < W - r && y > 70 && y < H - r &&
    !busy.some(b => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r) &&
    !wet.some(p => Math.hypot(p.x - x, p.y - y) < r + rw / 2 + 12) &&
    !things.some(t => Math.hypot(t.x - x, t.y - y) < r + t.r);
  clearWay = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 18);
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
      if (busy.some(q => x > q.x - 14 && x < q.x + q.w + 14 && y > q.y - 14 && y < q.y + q.h + 14)) return false;
      if (things.some(t => Math.hypot(t.x - x, t.y - y) < t.r + 8)) return false;
    }
    return true;
  };
  makeHerd(phone ? 0.58 : W < 1000 ? 0.7 : 1);

  // Cloud shadows, one every screen or so
  const shade = document.querySelector('.shade');
  shade.innerHTML = '';
  for (let y = 60, i = 0; y < H; y += phone ? 620 : 760, i++) {
    const c = new Image();
    c.src = 'assets/land/cloud-shadow.svg'; c.alt = '';
    c.style.cssText = `width:${(phone ? 380 : 720) * (i % 2 ? 0.8 : 1)}px;top:${y}px;animation-delay:-${(i * 31 + 34) % 80}s;animation-duration:${(phone ? 60 : 80) + (i * 17) % 40}s;animation-direction:${i % 3 === 1 ? 'reverse' : 'normal'}`;
    shade.append(c);
  }

  drawLoops(W, H, box);
}

// ---------- The herd ----------
// Five sheep, each with a mind of its own. When you reach a new part of the page they come in
// together along the path, then peel off one by one to graze or lie down. They stay put while you
// read. When you move on, they get up and come along.
const FLOCK = [   // back: how far behind the front sheep, side: how far off the path
  { kind: 'sheep-1', back: 0, side: 14, w: 100 },
  { kind: 'sheep-2', back: 58, side: -34, w: 94 },
  { kind: 'sheep-1', back: 84, side: 38, w: 104 },
  { kind: 'lamb', back: 128, side: -8, w: 78 },
  { kind: 'sheep-2', back: 186, side: 24, w: 96 }
];
const some = (a, b) => a + Math.random() * (b - a);
const angleGap = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const trailAt = i => trail[Math.max(0, Math.min(trail.length - 1, Math.round(i)))];
const trailIndex = y => { const i = trail.findIndex(p => p.y >= y); return i < 0 ? trail.length - 1 : i; };
const opened = performance.now();
let stopNow = -1, small = 1, lastTick = 0, ticking = false;

function makeHerd(k) {
  small = k;
  herd = FLOCK.map(f => {
    const el = document.createElement('div');
    el.className = 'sheep';
    el.style.width = f.w * k + 'px';
    el.innerHTML = ['', '-walk', '-lie'].map(p => `<img src="assets/land/${f.kind}${p}.svg" alt="">`).join('');
    land.append(el);
    return { el, w: f.w * k, back: f.back * k / STEP, side: f.side * k, x: 0, y: -200, at: -40, turn: Math.PI / 2,
      doing: 'rest', pose: '', wait: 0, halt: 0, nextHalt: some(1, 4), sway: some(0, 6), pace: some(0.92, 1.08) };
  });
  stopNow = -1;
  chooseStop();
  // If the page only changed size, don't make them walk in again
  if (calm || performance.now() - opened > 3000) herd.forEach(settle);
  herd.forEach(show);
  if (!ticking && !calm) { ticking = true; requestAnimationFrame(tick); }
}

// Which part of the page are you on? Small scrolls inside it change nothing.
function chooseStop() {
  if (!stops.length) return;
  const y = scrollY + innerHeight * 0.5, was = stops[stopNow];
  if (was && y > was.from - 50 && y < was.to + 50) return;
  let i = stops.findIndex(s => y < s.to);
  if (i < 0) i = stops.length - 1;
  if (i === stopNow) return;
  stopNow = i;
  // Everyone picks a patch of grass, and where to leave the path to get to it
  const chosen = [], { from, to } = stops[i];
  const lyingDown = new Set([Math.floor(some(0, 5)), Math.floor(some(0, 5))]);
  herd.forEach((s, n) => {
    let spot = null;
    for (let t = 0; t < 260 && !spot; t++) {
      const p = { x: some(0, main.clientWidth), y: some(from + 55, to - 45) };
      const apart = s.w * (t < 160 ? 1.9 : 1.1);
      if (!spotFree(p.x, p.y, s.w * 0.5) || chosen.some(c => Math.hypot(c.x - p.x, c.y - p.y) < apart)) continue;
      // Nearest point on the path it can walk straight from
      let best = -1, near = 1e9;
      for (let j = 0; j < trail.length; j += 5) {
        const d = Math.hypot(trail[j].x - p.x, trail[j].y - p.y);
        if (d < near && d < 620) { near = d; best = j; }
      }
      if (best >= 0 && clearWay(trail[best], p)) spot = { ...p, leave: best };
    }
    if (!spot) {   // nowhere free: stop on the path
      const j = trailIndex((from + to) / 2) + (n - 2) * s.w / STEP;
      spot = { x: trailAt(j).x + s.side, y: trailAt(j).y, leave: Math.max(0, Math.min(trail.length - 1, Math.round(j))) };
    }
    chosen.push(spot);
    s.spot = spot;
    s.sleepy = lyingDown.has(n);
    if (s.doing === 'rest' || s.doing === 'roam') {
      // Get up in its own time, and head back to the path
      s.wait = some(0, s.pose === 'lie' ? 1.3 : 0.8);
      s.doing = 'join';
      let best = Math.round(s.at), near = 1e9;
      for (let j = 0; j < trail.length; j += 5) {
        const d = Math.hypot(trail[j].x - s.x, trail[j].y - s.y);
        if (d < near) { near = d; best = j; }
      }
      s.at = best;
    }
  });
  if (calm) herd.forEach(s => { settle(s); show(s); });
}

function settle(s) {
  s.x = s.spot.x; s.y = s.spot.y; s.at = s.spot.leave;
  s.turn = some(-3, 3);
  s.doing = 'rest'; s.timer = some(4, 9);
  s.pose = s.sleepy ? 'lie' : 'stand';
}

function show(s) {
  s.el.style.transform = `translate(${s.x - s.w / 2}px,${s.y - s.w * 0.42}px) rotate(${s.turn}rad)`;
  if (s.el.dataset.pose !== s.pose) s.el.dataset.pose = s.pose;
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  if (!herd.length || dt <= 0) return;
  const top = scrollY - 90 * small, bottom = scrollY + innerHeight + 90 * small;
  const speed = innerWidth <= 700 ? 115 : SPEED;
  const inHerd = herd.filter(s => s.doing === 'herd' || s.doing === 'join');
  const middle = inHerd.reduce((t, s) => t + s.at + s.back * (s.dir || 1), 0) / (inHerd.length || 1);

  // Out of sight and far behind? Regroup just past the edge of the screen and come in together.
  for (const s of inHerd) {
    s.dir = s.spot.leave >= s.at ? 1 : -1;
    if (s.y > top && s.y < bottom) continue;
    const edge = s.dir > 0 ? trailIndex(top) - s.back - 4 : trailIndex(bottom) + s.back + 4;
    const target = s.spot.leave;
    if ((edge - s.at) * s.dir > 0) {
      // Its patch might be behind the edge already. Then it just turns up near it.
      s.at = Math.max(0, Math.min(trail.length - 1, (target - edge) * s.dir > 0 ? edge : target));
      const p = trailAt(s.at);
      s.x = p.x - Math.sin(p.angle) * s.side; s.y = p.y + Math.cos(p.angle) * s.side;
      if (edge < 0 && s.dir > 0) s.y += edge * STEP;
      s.turn = p.angle + (s.dir < 0 ? Math.PI : 0);
      s.doing = 'herd'; s.wait = 0;
    }
  }

  for (const s of herd) {
    if (s.wait > 0) { s.wait -= dt; continue; }

    if (s.doing === 'rest') {
      s.timer -= dt;
      if (s.timer > 0) continue;
      if (s.sleepy) { s.pose = 'lie'; s.timer = 1e9; show(s); continue; }
      // Grazers amble over to a fresh bit of grass now and then
      s.timer = some(5, 12);
      const a = s.turn + some(-1.3, 1.3), d = some(35, 85) * small, p = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
      const { from, to } = stops[stopNow];
      if (p.y > from && p.y < to && spotFree(p.x, p.y, s.w * 0.45) && clearWay(s, p) && !herd.some(o => o !== s && Math.hypot(o.x - p.x, o.y - p.y) < s.w)) {
        s.spot = { ...p, leave: s.spot.leave }; s.doing = 'roam'; s.late = 0; s.slow = 0.3;
      }
      continue;
    }

    // Now and then a sheep stops for a moment, then hurries to catch up
    s.nextHalt -= dt;
    if (s.nextHalt < 0) { s.halt = some(0.25, 0.8); s.nextHalt = some(2.2, 6); }
    if (s.halt > 0 && s.doing !== 'join') { s.halt -= dt; s.pose = 'stand'; show(s); continue; }

    s.sway += dt * some(0.7, 1.5);
    let goal, v = speed * s.pace;
    if (s.doing === 'roam') {
      goal = s.spot;
      v *= s.slow;
    } else if (s.doing === 'join') {
      goal = trailAt(s.at);
      if (Math.hypot(goal.x - s.x, goal.y - s.y) < 46 * small) s.doing = 'herd';
    }
    if (s.doing === 'herd') {
      // Stay with the others: slow down in front, hurry up at the back
      const ahead = (s.at + s.back * s.dir - middle) * s.dir * STEP;
      v *= Math.max(0.55, Math.min(1.45, 1 - ahead / (260 * small)));
      s.at += s.dir * v * dt / STEP;
      if ((s.at - s.spot.leave) * s.dir >= 0) { s.at = s.spot.leave; s.doing = 'roam'; s.late = 0; s.slow = some(0.6, 0.8); }
      // Aim a little ahead on the path, drifting from side to side
      const p = trailAt(s.at + s.dir * 9), drift = s.side + Math.sin(s.sway) * 16 * small;
      goal = { x: p.x - Math.sin(p.angle) * drift, y: p.y + Math.cos(p.angle) * drift };
      if (s.y < 0) goal = { x: goal.x, y: Math.max(goal.y, s.y + 60) };
    }

    const dx = goal.x - s.x, dy = goal.y - s.y, d = Math.hypot(dx, dy);
    if (s.doing === 'roam') {
      s.late += dt;
      if (d < 10 || s.late > 14) {
        s.doing = 'rest'; s.pose = 'stand'; s.timer = s.sleepy ? some(1.5, 4.5) : some(3, 9);
        show(s); continue;
      }
      if (d < 50) v *= 0.45 + d / 90;
    } else {
      v *= Math.max(0.35, Math.min(1.7, d / (54 * small)));   // keep up with its place on the path
    }
    // Turn towards where it's going, with a bit of wobble, then step forward
    const off = angleGap(Math.atan2(dy, dx) + Math.sin(s.sway * 1.7) * 0.16, s.turn);
    const most = (2.4 + 110 / Math.max(20, d)) * dt;
    s.turn += Math.max(-most, Math.min(most, off));
    const go = v * Math.max(0.25, Math.cos(off)) * dt;
    s.x += Math.cos(s.turn) * go; s.y += Math.sin(s.turn) * go;
    // Don't walk through each other
    for (const o of herd) {
      if (o === s) continue;
      const ox = s.x - o.x, oy = s.y - o.y, gap = Math.hypot(ox, oy) || 1, room = (s.w + o.w) * 0.36;
      if (gap < room) { const push = (room - gap) * Math.min(1, dt * 5); s.x += ox / gap * push; s.y += oy / gap * push; }
    }
    s.pose = 'walk';
    show(s);
  }
}
addEventListener('scroll', chooseStop, { passive: true });

// ---------- Birds and shadows: a different loop for each part of the page ----------
// Every loop is fixed to the land, so you scroll past it. It rests while it's off screen.
const awake = new IntersectionObserver(list => {
  for (const e of list) e.target.classList.toggle('rest', !e.isIntersecting);
}, { rootMargin: '150px' });

function drawLoops(W, H, box) {
  const air = document.querySelector('.air');
  air.querySelectorAll('.loop').forEach(l => awake.unobserve(l));
  air.innerHTML = '';
  const phone = W <= 700, k = phone ? 0.62 : 1;

  // top: where it sits on the page. path: route. crew: [how far behind in seconds, sideways offset, width].
  // drop: how far below the bird its shadow falls (leave out for a shadow on its own).
  const loop = ({ top, path, time, file, crew, drop }) => {
    const el = document.createElement('div');
    el.className = 'loop rest';
    el.style.cssText = `top:${top}px;height:${phone ? 420 : 560}px`;
    const add = (name, [late, side, w], dx, dy, cls) => {
      const im = new Image();
      im.src = `assets/land/${name}.svg`; im.alt = ''; im.className = cls;
      im.style.cssText = `width:${w * k}px;margin:${dy + side * k}px 0 0 ${dx}px;animation-duration:${time}s;animation-delay:${late - time * 0.35}s`;
      im.style.offsetPath = `path("${path}")`;
      if (calm) im.style.offsetDistance = 40 - late * 2 + '%';
      el.append(im);
    };
    if (drop) crew.forEach(c => add(file + '-shadow', c, drop * k * 0.5, drop * k, 's'));
    crew.forEach(c => drop ? add(file, c, 0, 0, '') : add(file + '-shadow', c, 0, 0, 's'));
    air.append(el);
    awake.observe(el);
  };
  // An oval route that joins up with itself
  const oval = (x, y, a, b) => `M${x - a} ${y}a${a} ${b} 0 1 1 ${2 * a} 0a${a} ${b} 0 1 1 ${-2 * a} 0`;
  const out = 260;   // far enough outside the page to be out of sight

  const rows = [...document.querySelectorAll('.row')].map(r => box(r));
  const work = box(document.querySelector('#work h2'));
  const gap = i => rows[i].y + rows[i].h - (phone ? 200 : 240);   // the open land just below row i

  // Home: a flock of egrets sweeps across
  loop({ top: 0, time: 32, file: 'egret', drop: 88, crew: [[0, 0, 84], [0.9, -56, 70], [1, 58, 74], [2, 4, 58]],
    path: `M${-out} 330C${W * 0.25} 90 ${W * 0.6} 260 ${W + out} 70` });
  // Beside the Work title: one big bird circling, only its shadow
  loop({ top: work.y - 90, time: 20, file: 'kite', crew: [[0, 0, 130]],
    path: oval(W * (phone ? 0.62 : 0.52), 190, W * (phone ? 0.26 : 0.17), phone ? 80 : 120) });
  // Below Demi: a small plane's shadow
  loop({ top: gap(0), time: 26, file: 'plane', crew: [[0, 0, 190]],
    path: `M${W + out} 90C${W * 0.7} 200 ${W * 0.3} 300 ${-out} 380` });
  // Below Loop: two egrets chasing each other in a figure of eight
  loop({ top: gap(1), time: 24, file: 'egret', drop: 64, crew: [[0, 0, 66], [1.3, 10, 58]],
    path: (([x, y, a, b]) => `M${x} ${y}C${x + a} ${y - b} ${x + a} ${y + b} ${x} ${y}C${x - a} ${y - b} ${x - a} ${y + b} ${x} ${y}`)([W * 0.5, 230, W * (phone ? 0.5 : 0.36), phone ? 170 : 230]) });
  // Below Balance: a scatter of small shadows heading the other way
  loop({ top: gap(2), time: 30, file: 'egret', crew: [[0, 0, 60], [0.7, -46, 48], [0.9, 40, 52], [1.7, -84, 44], [1.8, 6, 50], [2.6, 74, 42], [2.9, -36, 40]],
    path: `M${W + out} 330C${W * 0.7} 160 ${W * 0.35} 320 ${-out} 150` });
  // Below the board game: two big birds circling
  loop({ top: gap(3), time: 27, file: 'kite', crew: [[0, 0, 104], [13.5, 0, 88]],
    path: oval(W * 0.5, 250, W * (phone ? 0.34 : 0.28), phone ? 100 : 140) });
  // Contact: a last pair of egrets, flying home
  loop({ top: H - (phone ? 420 : 560), time: 34, file: 'egret', drop: 80, crew: [[0, 0, 76], [1.2, 48, 64]],
    path: `M${W + out} 470C${W * 0.6} 400 ${W * 0.45} 120 ${-out} 60` });
}

// ---------- Things land on the grass as you reach them ----------
if (!calm) {
  const seen = new IntersectionObserver(list => {
    for (const e of list) {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) continue;
      e.target.classList.replace('wait', 'in');
      seen.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -18% 0px' });
  document.querySelectorAll('.thing, .paper, h2.plot, .row .plot').forEach(el => { el.classList.add('wait'); seen.observe(el); });
}

// Draw now, and again if the page changes size
let was = '';
const size = new ResizeObserver(() => {
  const now = main.clientWidth + 'x' + main.offsetHeight;
  if (now !== was) { was = now; drawLand(); }
});
size.observe(main);
