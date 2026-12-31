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

// ---------- The land: one long valley, from the sky on Home down to Contact ----------
let trail = [];   // points along the sheep's path (invisible): {x, y, angle}
let farHills = []; // the hills behind, which scroll a little slower
let herd = [];
let stops = [];   // the "pages": Home, Work, Contact. {from, to} in px down the page
let spotFree = () => true, clearWay = () => true;

// ---------- Texture: speckled grain and small grass strokes, like a print ----------
// Two small tiles of dots are made once, then repeated. No image files needed.
const texture = (() => {
  const T = 560, scale = 1.4;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wave = (x, y) => {   // soft cloudy patches that join up at the edges
    const u = x / T * Math.PI * 2, v = y / T * Math.PI * 2;
    return 0.5 + 0.2 * Math.sin(u + 2 * Math.sin(v)) + 0.18 * Math.sin(2 * v + Math.sin(u) * 1.6) + 0.14 * Math.sin(3 * u - 2 * v);
  };
  const tile = (colour, count, patchy) => {
    const c = document.createElement('canvas');
    c.width = c.height = T * scale;
    const g = c.getContext('2d');
    g.scale(scale, scale); g.fillStyle = colour;
    for (let i = 0; i < count; i++) {
      const x = rnd() * T, y = rnd() * T, r = 0.7 + rnd() * rnd() * 1.7;
      if (patchy && rnd() > wave(x, y) ** 3 * 2.2) continue;
      g.globalAlpha = 0.45 + rnd() * 0.55;
      g.fillRect(x, y, r, r * (0.7 + rnd() * 0.7));
    }
    return c.toDataURL();
  };
  const strokes = (colour, n) => Array.from({ length: n }, () => {
    const x = 10 + rnd() * 240, y = 14 + rnd() * 220, l = 5 + rnd() * 7;
    return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q${(rnd() * 3 - 1).toFixed(1)} ${(-l * 0.6).toFixed(1)} ${(rnd() * 5 - 1).toFixed(1)} ${(-l).toFixed(1)}" stroke="${colour}"/>`;
  }).join('');
  const dots = tile('#fbfbdc', 15000), dark = tile('#123c33', 15000), patches = tile('#fbfbdc', 42000, true);
  document.documentElement.style.setProperty('--grain', `url(${dark})`);
  const image = (id, src, move) => `<pattern id="${id}" width="${T}" height="${T}" patternUnits="userSpaceOnUse" patternTransform="${move}"><image href="${src}" width="${T}" height="${T}"/></pattern>`;
  return '<defs>' + image('light-1', dots, 'translate(0 0)') + image('light-2', dots, 'translate(190 77) rotate(90)') + image('light-3', dots, 'translate(71 310) rotate(180)')
    + image('dark-1', dark, 'translate(33 120)') + image('dark-2', dark, 'translate(240 15) rotate(90)')
    + image('patches', patches, 'rotate(-8)') + image('wash', patches, 'translate(120 60) scale(.9 1.15)')
    + `<pattern id="blades-dark" width="260" height="244" patternUnits="userSpaceOnUse"><g fill="none" stroke-width="1.7" stroke-linecap="round" stroke-opacity=".34">${strokes('#1d4a33', 62)}</g></pattern>`
    + `<pattern id="blades-light" width="260" height="244" patternUnits="userSpaceOnUse" patternTransform="translate(90 40)"><g fill="none" stroke-width="1.7" stroke-linecap="round" stroke-opacity=".42">${strokes('#d9e58c', 54)}</g></pattern></defs>`;
})();

// One textured hill: lighter grain along its top edge, patches of grain further in,
// and darker grain where the next hill (behind) meets it.
let hillCount = 0;
function paintHill({ line, colour, left, to, next, blades, grain = 1, size = 1 }) {
  const id = 'hill-' + hillCount++, shape = `${line}V${to}H${left}Z`;
  const edge = (paint, w, o) => `stroke="url(#${paint})" stroke-width="${w * size}" stroke-opacity="${o * grain}"`;
  return `<clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="var(${colour})"/>
    <g clip-path="url(#${id})" fill="none"><path d="${shape}" fill="url(#patches)" fill-opacity="${0.5 * grain}"/>
    ${blades ? `<path d="${shape}" fill="url(#blades-${blades})"/>` : ''}
    <path d="${line}" ${edge('light-1', 46, 0.6)}/><path d="${line}" ${edge('light-2', 120, 0.5)}/><path d="${line}" ${edge('light-3', 230, 0.36)}/>
    ${next ? `<path d="${next}" ${edge('dark-1', 60, 0.55)}/><path d="${next}" ${edge('dark-2', 150, 0.38)}/>` : ''}</g>`;
}

function drawLand() {
  const W = main.clientWidth, H = main.offsetHeight;
  const phone = W <= 700;
  // Position of an element on the land. Ignores tilts and entrance animations.
  const box = el => {
    let x = 0, y = 0;
    for (let e = el; e && e !== main; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  // A smooth line through a few points
  const curve = pts => pts.slice(0, -1).reduce((d, p, i) => {
    const a = pts[i - 1] || p, c = pts[i + 1], e = pts[i + 2] || c;
    return d + `C${p[0] + (c[0] - a[0]) / 6} ${p[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - p[0]) / 6} ${c[1] - (e[1] - p[1]) / 6} ${c}`;
  }, `M${pts[0]}`);

  const heroEl = document.querySelector('.hero');
  const hero = box(heroEl), hello = box(document.querySelector('.hello'));
  const title = box(document.querySelector('.title'));
  const cards = box(document.querySelector('.cards')), contact = box(document.querySelector('#contact .plot'));

  // Home. The sky always reaches well below the button, then the hills start.
  const fold = hero.h - parseFloat(getComputedStyle(heroEl).getPropertyValue('--below'));   // bottom of the first screen
  const skyline = Math.max(fold * 0.5, hello.y + hello.h + (phone ? 56 : 64));
  const front = Math.max(fold * 0.79, skyline + (phone ? 150 : 125));                       // where the nearest hill starts
  const deep = front - skyline;
  // level: how far down between skyline and front. bend: [across the page, how much higher] points.
  const tall = Math.min(deep, W * 0.3);
  const ridge = (level, bend) => curve(bend.map(([x, up]) => [x * W, skyline + deep * level - up * tall]));
  const hills = [
    { colour: '--mountain', slow: 0.16, blades: 'light', line: ridge(0.5, [[-0.1, 0.02], [0.12, 0.12], [0.36, 0.5], [0.58, 0.2], [0.8, 0.3], [1.1, 0.02]]) },
    { colour: '--ridge', slow: 0.12, line: ridge(0.6, [[-0.1, 0.34], [0.1, 0.32], [0.34, 0.04], [0.6, 0.02], [0.86, 0.34], [1.1, 0.3]]) },
    { colour: '--green-4', slow: 0.085, blades: 'light', line: ridge(0.74, [[-0.1, 0.08], [0.22, 0.2], [0.5, 0.06], [0.76, 0.02], [1.1, 0.24]]) },
    { colour: '--yellow', slow: 0.05, blades: 'dark', line: ridge(0.88, [[-0.1, -0.1], [0.2, -0.06], [0.52, 0.2], [0.8, 0.1], [1.1, -0.06]]) },
    { colour: '--green-2', slow: 0.025, blades: 'light', line: ridge(0.96, [[-0.1, 0.24], [0.14, 0.18], [0.42, -0.08], [0.7, -0.12], [1.1, 0.16]]) }
  ];
  const nearLine = curve([[-0.1, 0.02], [0.18, 0.1], [0.5, -0.02], [0.78, -0.1], [1.1, 0.02]].map(([x, up]) => [x * W, front - up * tall]));

  // Further down, a new wide band of green takes over every so often.
  // y: height at the middle of the page. bow: how much the line swings.
  const gapY = (cards.y + cards.h + contact.y) / 2;   // the open grass between Work and Contact
  const swing = Math.min(90, W * 0.075);
  const band = (y, l, m, r) => curve([[-W * 0.1, y - l * swing], [W * 0.22, y - (l * 0.5 + m * 0.5) * swing], [W * 0.5, y], [W * 0.78, y - (r * 0.5 - m * 0.5) * swing], [W * 1.1, y - r * swing]]);
  const bands = [
    { colour: '--green-2', line: band(title.y - (phone ? 30 : 40), -0.6, 0.5, 0.7), blades: 'light', grain: 0.6 },
    { colour: '--green-1', line: band(title.y + title.h + (phone ? 26 : 34), 0.5, -0.3, -0.7), blades: 'dark' },
    { colour: '--green-4', line: band(cards.y + cards.h * 0.55, -1, -0.6, 1.2), blades: 'light' },
    { colour: '--green-2', line: band(gapY - swing * 0.45, 1, 0.5, -0.7), grain: 0.7 },
    { colour: '--green-1', line: band(gapY + swing * 0.5, 0, 0.6, 0.5), blades: 'dark' }
  ];

  const left = -W * 0.1;
  const svg = (inner, h, cls = '') => `<svg class="${cls}" width="${W}" height="${h}">${inner}</svg>`;
  const order = [...hills, { line: nearLine }];
  const ground = [{ colour: '--green-3', line: nearLine, blades: 'light' }, ...bands];
  hillCount = 0;
  land.innerHTML = `<div class="sky" style="height:${hero.h}px">${svg(`<rect width="${W}" height="${hero.h}" fill="url(#wash)" fill-opacity=".42"/>`, hero.h)}${skyClouds(W, hello, skyline, phone)}</div>`
    + hills.map((h, i) => svg(paintHill({ ...h, left, to: hero.h, next: order[i + 1].line, size: phone ? 0.6 : 0.8 }), hero.h, 'far')).join('')
    + svg(texture + ground.map((g, i) => paintHill({ ...g, left, to: H, next: ground[i + 1] && ground[i + 1].line, size: phone ? 0.7 : 1 })).join('')
      + `<path id="near" d="${nearLine}" fill="none"/><path id="trail" fill="none"/>`, H);
  farHills = [...land.querySelectorAll('.far')].map((el, i) => ({ el, slow: hills[i].slow }));
  drift();
  paintStamps(curve);

  // How high the nearest hill reaches at any point across the page. Sheep stay below this.
  const sample = (path, step) => {
    const len = path.getTotalLength(), n = Math.round(len / step);
    return Array.from({ length: n + 1 }, (_, i) => { const p = path.getPointAtLength(len * i / n); return { x: p.x, y: p.y }; });
  };
  const near = sample(land.querySelector('#near'), 10);
  const hillTop = x => (near.find(p => p.x >= x) || near[near.length - 1]).y;

  // The sheep's path. Nobody sees it. It comes in along the nearest hill, goes around the Work
  // heading, slips past (or under) the stamps, then goes around the box in Contact.
  const down = phone ? 66 : 100;
  const side = cards.x > 96 ? cards.x / 2 : cards.x + cards.w / 3;
  const way = [[-70, hillTop(0) + down], [W * 0.16, hillTop(W * 0.16) + down],
    ...(phone ? [[W * 0.56, hero.h + 6], [W * 0.84, title.y + title.h / 2]] : [[W * 0.31, hero.h - 10], [W * 0.34, title.y + title.h / 2]]),
    [side, cards.y + cards.h * 0.25], [side, cards.y + cards.h * 0.75], [W * 0.4, gapY]];
  // Around the box in Contact if there's room beside it, otherwise underneath
  const beside = contact.x > 120 ? contact.x * 0.55 : W * 0.5;
  way.push([beside, contact.y + contact.h * 0.2], [beside, contact.y + contact.h * 0.8]);
  way.push([W * 0.42, H + 80]);
  const route = land.querySelector('#trail');
  route.setAttribute('d', curve(way));
  trail = sample(route, STEP);
  trail.forEach((p, i) => {
    const a = trail[Math.max(0, i - 5)], b = trail[Math.min(trail.length - 1, i + 5)];
    p.angle = Math.atan2(b.y - a.y, b.x - a.x);
  });
  const busy = [...document.querySelectorAll('.cards, .plot, .title, .hello')].map(box);

  // The "pages" the herd visits: Home, Work, Contact.
  // On Home they pick a spot on the nearest hill, high enough to see without scrolling.
  stops = [{ from: 0, to: title.y - 60 }, { from: title.y - 60, to: gapY }, { from: gapY, to: H }];
  stops.forEach((s, i) => { s.high = i ? s.from + (i === 1 ? 30 : 0) : front - 20; s.low = i ? s.to - (i === 1 ? 10 : 45) : Math.max(fold - 55, front + 80); });

  // Is this a good place for a sheep to stand? And can it get there without going under a box?
  spotFree = (x, y, r) => x > r && x < W - r && y < H - r && y > hillTop(x) + r + 6 &&
    !busy.some(b => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r);
  clearWay = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 18);
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
      if (busy.some(q => x > q.x - 14 && x < q.x + q.w + 14 && y > q.y - 14 && y < q.y + q.h + 14)) return false;
      if (y < hillTop(x) + 20) return false;
    }
    return true;
  };
  makeHerd(phone ? 0.58 : W < 1000 ? 0.7 : 1);

  // Cloud shadows on the grass, one every screen or so. None on the sky or the far hills.
  const shade = document.querySelector('.shade');
  shade.innerHTML = '';
  for (let y = Math.max(...near.map(p => p.y)) + 40, i = 1; y < H; y += phone ? 620 : 760, i++) {
    const c = new Image();
    c.src = 'cloud-shadow.svg'; c.alt = '';
    c.style.cssText = `width:${(phone ? 380 : 720) * (i % 2 ? 0.8 : 1)}px;top:${y}px;animation-delay:-${(i * 31 + 34) % 80}s;animation-duration:${(phone ? 60 : 80) + (i * 17) % 40}s;animation-direction:${i % 3 === 1 ? 'reverse' : 'normal'}`;
    shade.append(c);
  }

  drawLoops(W, H, { hello, skyline, title, gapY });
}

// The little landscape behind each project drawing. [colour, points across: height]
const SCENES = {
  blue: ['--sky', ['--mountain', 'light', 0.5, 0.3, 0.42, 0.24], ['--ridge', '', 0.62, 0.7, 0.52, 0.6]],
  field: ['--sky', ['--green-4', 'light', 0.2, 0.34, 0.26, 0.42], ['--yellow', 'dark', 0.62, 0.46, 0.5, 0.4]],
  green: ['--mountain', ['--yellow', 'dark', 0.44, 0.4, 0.28, 0.32], ['--green-1', 'light', 0.5, 0.62, 0.66, 0.5]]
};
function paintStamps(curve) {
  document.querySelectorAll('.art').forEach(el => {
    const w = el.clientWidth, h = el.clientHeight, [back, ...layers] = SCENES[el.dataset.scene];
    const lines = layers.map(l => curve(l.slice(2).map((y, i) => [w * (-0.1 + i * 0.4), h * y])));
    const old = el.querySelector('svg');
    if (old) old.remove();
    el.insertAdjacentHTML('afterbegin', `<svg width="${w}" height="${h}" aria-hidden="true"><rect width="${w}" height="${h}" fill="var(${back})"/><rect width="${w}" height="${h}" fill="url(#wash)" fill-opacity=".42"/>`
      + layers.map(([colour, blades], i) => paintHill({ line: lines[i], colour, blades, left: -w * 0.1, to: h + 10, next: lines[i + 1], size: 0.6 })).join('') + '</svg>');
  });
}

// Solid clouds for the sky on Home: small ones above the writing, big ones low down behind the mountain
function skyClouds(W, hello, skyline, phone) {
  const shapes = [
    'M14 100C-10 98-6 60 24 60C26 28 70 18 88 42C104 4 168 4 178 46C204 34 232 52 226 76C246 80 246 100 226 100Z',
    'M12 80C-8 78-4 50 20 50C30 20 78 14 96 38C120 22 152 34 154 56C180 50 192 80 168 80Z'
  ];
  const k = phone ? 0.6 : 1;
  // [shape, width, how high its flat base sits, seconds to cross, head start, where it rests with reduced motion]
  return [
    [0, 330 * k, skyline + 46 * k, 190, 0.40, 4],
    [0, 260 * k, skyline + 20 * k, 230, 0.78, 74],
    [1, 150 * k, 60 + (hello.y - 60) * 0.8, 160, 0.30, 10],
    [1, 120 * k, 60 + (hello.y - 60) * 0.62, 205, 0.69, 68]
  ].map(([n, w, base, time, start, rest]) => {
    const [vw, vh] = n ? [180, 80] : [244, 100], h = w * vh / vw;
    return `<svg class="cloud" viewBox="0 0 ${vw} ${vh}" width="${w}" height="${h}" style="top:${base - h}px;animation-duration:${time}s;animation-delay:-${time * start}s;--rest:${rest}vw"><path d="${shapes[n]}" fill="var(--cloud)"/></svg>`;
  }).join('');
}

// The far hills move a touch slower than the page, so the valley has some depth
let drifting = false;
function drift() {
  drifting = false;
  if (calm || scrollY > innerHeight * 1.6) return;
  for (const h of farHills) h.el.style.transform = `translate3d(0,${scrollY * h.slow}px,0)`;
}
addEventListener('scroll', () => { if (!drifting) { drifting = true; requestAnimationFrame(drift); } }, { passive: true });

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
    el.innerHTML = ['', '-walk', '-lie'].map(p => `<img src="${f.kind}${p}.svg" alt="">`).join('');
    land.append(el);
    return { el, w: f.w * k, back: f.back * k / STEP, side: f.side * k, x: trail[0].x - f.back * k, y: trail[0].y + f.side * k * 0.6, at: 0, turn: 0,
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
  const chosen = [], { high, low } = stops[i];
  const lyingDown = new Set([Math.floor(some(0, 5)), Math.floor(some(0, 5))]);
  herd.forEach((s, n) => {
    let spot = null;
    for (let t = 0; t < 260 && !spot; t++) {
      const p = { x: some(0, main.clientWidth), y: some(high, low) };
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
      const j = Math.max(24, trailIndex((high + low) / 2)) + (n - 2) * s.w / STEP;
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
      if (edge < 0 && s.dir > 0) s.x += edge * STEP;   // still off the left edge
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

function drawLoops(W, H, { hello, skyline, title, gapY }) {
  const air = document.querySelector('.air');
  air.querySelectorAll('.loop').forEach(l => awake.unobserve(l));
  air.innerHTML = '';
  const phone = W <= 700, k = phone ? 0.62 : 1;

  // top: where it sits on the page. path: route. crew: [how far behind in seconds, sideways offset, width].
  // drop: how far below the bird its shadow falls (leave out for a shadow on its own).
  // sky: true for birds up in the sky, with no shadow.
  const loop = ({ top, path, time, file, crew, drop, sky }) => {
    const el = document.createElement('div');
    el.className = 'loop rest';
    el.style.cssText = `top:${top}px;height:${phone ? 420 : 560}px`;
    const add = (name, [late, side, w], dx, dy, cls) => {
      const im = new Image();
      im.src = `${name}.svg`; im.alt = ''; im.className = cls;
      im.style.cssText = `width:${w * k}px;margin:${dy + side * k}px 0 0 ${dx}px;animation-duration:${time}s;animation-delay:${late - time * 0.35}s`;
      im.style.offsetPath = `path("${path}")`;
      if (calm) im.style.offsetDistance = 40 - late * 2 + '%';
      el.append(im);
    };
    if (drop) crew.forEach(c => add(file + '-shadow', c, drop * k * 0.5, drop * k, 's'));
    crew.forEach(c => drop || sky ? add(file, c, 0, 0, '') : add(file + '-shadow', c, 0, 0, 's'));
    air.append(el);
    awake.observe(el);
  };
  // An oval route that joins up with itself
  const oval = (x, y, a, b) => `M${x - a} ${y}a${a} ${b} 0 1 1 ${2 * a} 0a${a} ${b} 0 1 1 ${-2 * a} 0`;
  const out = 260;   // far enough outside the page to be out of sight

  // Home: a flock of egrets crosses the sky, dipping under the writing
  const dip = Math.max(hello.y + hello.h + 34 * k, skyline - 10);
  loop({ top: 0, time: 32, file: 'egret', sky: true, crew: [[0, 0, 74], [0.9, -26, 60], [1.1, 28, 64], [2.1, 2, 50]],
    path: phone   // the writing fills the width on phones, so they stay under it all the way
      ? `M${-out} ${dip + 14}C${W * 0.2} ${dip - 4} ${W * 0.6} ${dip + 26} ${W + out} ${dip + 4}`
      : `M${-out} ${hello.y + 40}C${W * 0.02} ${hello.y + 60} ${W * 0.06} ${dip} ${W * 0.26} ${dip}S${W * 0.6} ${dip + 26} ${W * 0.76} ${dip - 6}S${W * 0.96} ${hello.y + 60} ${W + out} ${hello.y - 10}` });
  // Beside the Work title: one big bird circling, only its shadow
  loop({ top: title.y - 90, time: 20, file: 'kite', crew: [[0, 0, 130]],
    path: oval(W * (phone ? 0.62 : 0.52), 190, W * (phone ? 0.26 : 0.17), phone ? 80 : 120) });
  // Between Work and Contact: a small plane's shadow, and two egrets chasing each other in a figure of eight
  loop({ top: gapY - 230, time: 26, file: 'plane', crew: [[0, 0, 190]],
    path: `M${W + out} 120C${W * 0.7} 190 ${W * 0.3} 260 ${-out} 330` });
  loop({ top: gapY - 230, time: 24, file: 'egret', drop: 64, crew: [[0, 0, 66], [1.3, 10, 58]],
    path: (([x, y, a, b]) => `M${x} ${y}C${x + a} ${y - b} ${x + a} ${y + b} ${x} ${y}C${x - a} ${y - b} ${x - a} ${y + b} ${x} ${y}`)([W * 0.5, 215, W * (phone ? 0.5 : 0.4), phone ? 120 : 150]) });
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
  document.querySelectorAll('.cards, .title, .plot').forEach(el => { el.classList.add('wait'); seen.observe(el); });
}

// Draw now, and again if the page changes size
let was = '';
const size = new ResizeObserver(() => {
  const now = main.clientWidth + 'x' + main.offsetHeight;
  if (now !== was) { was = now; drawLand(); }
});
size.observe(main);
