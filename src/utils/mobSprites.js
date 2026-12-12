// mobSprites.js
// PROTOTYPE (debug-only, /debug/mob-sprites): small side-on sprites for the roaming
// site mobs, replacing the emoji glyph. Painted in vector at twice the on-screen size
// (so high-DPI screens and the zoomed map keep the detail), following each mob's
// encounter art: shaped silhouettes, gradient form shading, layered fur strokes and a
// warm torchlit rim. No raster assets. Each sprite faces east; the caller mirrors it.
//
// Walk cycles are baked as a static strip of MOB_FRAMES poses side by side; the caller
// steps through the strip (an animated SVG background would be re-rasterised every
// frame for every mob).

export const MOB_W = 44; // on-screen size at the live 30px tile
export const MOB_H = 20;
export const MOB_FRAMES = 4;
const VB = 2; // drawing units per screen pixel

const f1 = (n) => Math.round(n * 10) / 10;
// Small deterministic PRNG so fur strokes are identical on every render.
const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

// --- rat ---------------------------------------------------------------------------
// Drawn from the giant rat encounter art (cave_giant_rats.webp): soot-dark shaggy fur
// with a warm torchlit rim along a ragged back, heavy hunched shoulders, head low and
// forward, glowing orange eye, red-pink ears, a snarling mouth with yellowed fangs,
// pale hooked claws and a long, thick, ringed tail. The scurry swaps diagonal leg
// pairs, bobs the body and swings the tail.
const RAT = {
  line: '#0e0a09', furDeep: '#17110e', fur: '#2c221c', furMid: '#45362a', furLit: '#7a5634',
  rim: '#c58a48', ear: '#c0604c', earIn: '#5e1e1a', tail: '#c48478', tailDark: '#7a4238',
  tailLit: '#e2aa98', claw: '#e6d6bc', paw: '#a8685a', mouth: '#3a0808', fang: '#e9dcae',
  eye: '#ff6a1c', eyeHot: '#ffd36a', nose: '#b4605a',
};

const RAT_DEFS = `<defs>`
  + `<radialGradient id='rb' cx='0.45' cy='0.2' r='0.85'><stop offset='0' stop-color='${RAT.furMid}'/><stop offset='0.55' stop-color='${RAT.fur}'/><stop offset='1' stop-color='${RAT.furDeep}'/></radialGradient>`
  + `<radialGradient id='rh' cx='0.35' cy='0.25' r='0.9'><stop offset='0' stop-color='${RAT.furMid}'/><stop offset='1' stop-color='${RAT.furDeep}'/></radialGradient>`
  + `<linearGradient id='rt' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${RAT.tailLit}'/><stop offset='0.5' stop-color='${RAT.tail}'/><stop offset='1' stop-color='${RAT.tailDark}'/></linearGradient>`
  + `<radialGradient id='re'><stop offset='0' stop-color='${RAT.eyeHot}'/><stop offset='0.45' stop-color='${RAT.eye}'/><stop offset='1' stop-color='${RAT.eye}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;

// Back contour from rump to the back of the head: [x, y] points the tufts follow.
const RAT_DX = 8; // drawing is shifted right so the tail has room
const RAT_BACK = [[13, 25], [16, 18], [22, 13], [30, 10], [38, 8], [45, 8], [51, 11], [56, 15], [60, 16]];
const along = (pts, t) => {
  const n = pts.length - 1;
  const k = Math.min(n - 1, Math.floor(t * n));
  const u = t * n - k;
  const [x0, y0] = pts[k];
  const [x1, y1] = pts[k + 1];
  return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, Math.atan2(y1 - y0, x1 - x0)];
};

// Fur: ragged tufts standing off the back (lit by the torch), then short strokes over the
// flank following the lie of the coat (toward the tail and down).
const ratFur = (bob) => {
  const r = rng(7);
  let s = '';
  for (let i = 0; i < 22; i++) {
    const t = (i + r() * 0.8) / 22;
    const [x, y, a] = along(RAT_BACK, t);
    const len = 1.2 + r() * 2.2;
    const back = a + Math.PI + 0.6 + r() * 0.9; // tuft sweeps back and up
    const x2 = x + Math.cos(back) * len;
    const y2 = y + bob - Math.abs(Math.sin(back) * len) - 0.4;
    s += `<path d='M${f1(x - 1)} ${f1(y + bob + 0.6)} L${f1(x2)} ${f1(y2)} L${f1(x + 1)} ${f1(y + bob + 0.4)} Z' fill='${i % 3 ? RAT.fur : RAT.furMid}'/>`;
    s += `<path d='M${f1(x - 0.4)} ${f1(y + bob)} L${f1(x2)} ${f1(y2)}' stroke='${RAT.rim}' stroke-width='0.5' opacity='${f1(0.25 + r() * 0.4)}'/>`;
  }
  for (let i = 0; i < 70; i++) {
    const x = 16 + r() * 40;
    const yTop = x < 45 ? 12 - (x - 16) * 0.12 : 9 + (x - 45) * 0.6;
    const y = yTop + 2 + r() * (29 - yTop - 2);
    const lit = y < yTop + 6 && r() > 0.35;
    const len = 1.6 + r() * 2.2;
    const col = lit ? RAT.furLit : (r() > 0.5 ? RAT.furMid : RAT.furDeep);
    s += `<path d='M${f1(x)} ${f1(y + bob)} q${f1(-len * 0.5)} ${f1(len * 0.15)} ${f1(-len)} ${f1(len * 0.55)}' stroke='${col}' stroke-width='${lit ? 0.55 : 0.7}' fill='none' stroke-linecap='round' opacity='0.85'/>`;
  }
  return s;
};

// A jointed limb as layered strokes: dark outline under a fur-coloured core, thick at the
// thigh and thinning to the paw. `pts` is hip/shoulder, knee/elbow, hock/wrist, toe.
const limbStroke = (pts, widths, col, line, lit, pad = 1.2) => {
  let s = '';
  const seg = (k) => `M${f1(pts[k][0])} ${f1(pts[k][1])} L${f1(pts[k + 1][0])} ${f1(pts[k + 1][1])}`;
  for (let k = 0; k < pts.length - 1; k++) s += `<path d='${seg(k)}' stroke='${line}' stroke-width='${f1(widths[k] + pad)}' stroke-linecap='round' fill='none'/>`;
  for (let k = 0; k < pts.length - 1; k++) s += `<path d='${seg(k)}' stroke='${Array.isArray(col) ? col[k] : col}' stroke-width='${widths[k]}' stroke-linecap='round' fill='none'/>`;
  // optional light catching the upper-left edge of each segment
  if (lit) for (let k = 0; k < pts.length - 1; k++) {
    const o = widths[k] * 0.28;
    s += `<path d='M${f1(pts[k][0] - o)} ${f1(pts[k][1] - o)} L${f1(pts[k + 1][0] - o)} ${f1(pts[k + 1][1] - o)}' stroke='${lit}' stroke-width='${f1(widths[k] * 0.26)}' stroke-linecap='round' fill='none' opacity='0.55'/>`;
  }
  return s;
};

// Closed outline of a cubic curve whose width tapers from w0 to w1 (tails, horns).
const taper = (p0, p1, p2, p3, w0, w1, n = 14) => {
  const top = [];
  const bot = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
    const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
    const len = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * t) / 2;
    top.push(`${f1(x - (dy / len) * w)} ${f1(y + (dx / len) * w)}`);
    bot.unshift(`${f1(x + (dy / len) * w)} ${f1(y - (dx / len) * w)}`);
  }
  return `M${top.join(' L')} L${bot.join(' L')} Z`;
};

// Hind legs fold in a Z (thigh forward to the knee, shank back to the hock, long foot
// flat on the ground); forelegs are short with the elbow tucked back. `sw` is the
// stride offset of the foot, `lift` raises it off the ground mid-swing.
const ratLeg = (x, y, sw, lift, near, fore) => {
  const c = near ? RAT.furMid : RAT.furDeep;
  const c2 = near ? RAT.fur : RAT.furDeep;
  const g = 37.2 - lift;
  let pts;
  if (fore) pts = [[x, y], [x - 2 + sw * 0.3, y + 4.6], [x + 1.6 + sw, g - 0.8], [x + 4.4 + sw, g]];
  else pts = [[x, y], [x + 4.6 + sw * 0.4, y + 3.6], [x - 1.8 + sw * 0.8, g - 2.4], [x + 3.6 + sw, g]];
  const [tx, ty] = pts[3];
  let claws = '';
  for (let k = 0; k < 3; k++) claws += `<path d='M${f1(tx - 0.6 + k * 0.9)} ${f1(ty - 0.4 + k * 0.1)} q1.3 0.1 1.9 1.3' stroke='${RAT.claw}' stroke-width='0.45' fill='none' stroke-linecap='round'/>`;
  return limbStroke(pts, fore ? [3.6, 2.6, 1.7] : [5.2, 3, 1.7], [c2, c, RAT.paw], RAT.line)
    + (near ? `<path d='M${f1(pts[0][0] - 1)} ${f1(pts[0][1] - 0.6)} L${f1(pts[1][0] - 0.8)} ${f1(pts[1][1] - 1)}' stroke='${RAT.furLit}' stroke-width='0.5' opacity='0.6'/>` : '')
    + claws;
};

const ratFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.abs(Math.sin(ph)) * 0.9);
  const sw = Math.cos(ph) * 3; // stride swing
  const tw = Math.sin(ph + 1.2) * 2.4; // tail swing
  const L = RAT.line;
  // Tail: thick at the root, tapering, curving down and back, with ring creases.
  const tail = `M14 ${f1(24 + bob)} C4 ${f1(25 + bob)} 2 ${f1(34 + tw)} -6 ${f1(32 + tw * 1.3)}`;
  const tailSvg = `<path d='${tail}' stroke='${L}' stroke-width='4' fill='none' stroke-linecap='round'/>`
    + `<path d='${tail}' stroke='url(#rt)' stroke-width='2.8' fill='none' stroke-linecap='round'/>`
    + `<path d='${tail}' stroke='${RAT.tailDark}' stroke-width='2.8' fill='none' stroke-dasharray='0.35 1.5' opacity='0.75'/>`
    + `<path d='M12 ${f1(23.4 + bob)} C4 ${f1(24.2 + bob)} 1.5 ${f1(33 + tw)} -5 ${f1(31.2 + tw * 1.3)}' stroke='${RAT.tailLit}' stroke-width='0.45' fill='none' opacity='0.6'/>`;
  // Far legs first (behind the body), near legs after.
  const lf = (p) => Math.max(0, Math.sin(p)) * 1.6;
  const far = ratLeg(46, 27 + bob, -sw, lf(ph + Math.PI), false, true) + ratLeg(19, 26.5 + bob, sw, lf(ph), false, false);
  const near = ratLeg(51, 28 + bob, sw, lf(ph), true, true) + ratLeg(23, 27.5 + bob, -sw, lf(ph + Math.PI), true, false);
  const g = (inner) => `<g transform='translate(0 ${bob})'>${inner}</g>`;
  // Body: heavy hunched trunk; haunch and shoulder masses drawn over it for form.
  const body = `<path d='M13 25 C12 17 21 11 32 9 C40 7.5 48 7 53 11 C57 14 60 15 62 17 L60 29 C52 32 40 32 28 31.5 C20 31.5 14 30 13 25 Z' fill='url(#rb)' stroke='${L}' stroke-width='0.8'/>`
    + `<ellipse cx='22' cy='24' rx='8.5' ry='6.8' fill='url(#rh)' opacity='0.9'/>`
    + `<path d='M15 21 C17 17 21 16 25 17' stroke='${RAT.furLit}' stroke-width='0.7' fill='none' opacity='0.8'/>`
    + `<ellipse cx='49' cy='20' rx='7' ry='7.5' fill='url(#rh)' opacity='0.75'/>`
    + `<path d='M22 31 C30 32.5 42 32.5 54 30' stroke='${RAT.furDeep}' stroke-width='1.4' fill='none' opacity='0.8'/>`;
  // Head: wedge skull low and forward, open jaw, fangs, glowing eye, ear, whiskers.
  const head = `<path d='M55 14 C60 12.5 66 14 71 18 C74 20 77 22 78.5 24 L77.6 25.6 C74 26 70 26.4 66 27.4 C62 28.6 58 28.4 55.5 26 C53 22 53 17 55 14 Z' fill='url(#rh)' stroke='${L}' stroke-width='0.8'/>`
    + `<path d='M57 15 C62 14 67 15.6 71.5 18.6' stroke='${RAT.rim}' stroke-width='0.7' fill='none' opacity='0.75'/>`
    + `<path d='M64 27.2 C68 26.6 73 26.4 77 26 C75 28.6 71 30.4 66.5 30.6 C64.6 30.4 63.6 29 64 27.2 Z' fill='${RAT.mouth}' stroke='${L}' stroke-width='0.6'/>`
    + `<path d='M75.6 25.8 L76.4 28.6 L77 25.8 Z M72 26.2 L72.6 28.8 L73.4 26.1 Z' fill='${RAT.fang}'/>`
    + `<path d='M69 30 L69.8 28 L70.6 30 Z' fill='${RAT.fang}'/>`
    + `<path d='M64.6 30.2 C67 32 71 31.8 74 30' stroke='${RAT.fur}' stroke-width='1.2' fill='none'/>`
    + `<ellipse cx='78' cy='24.6' rx='1.2' ry='1' fill='${RAT.nose}' stroke='${L}' stroke-width='0.4'/>`
    + `<circle cx='67.6' cy='19.4' r='3' fill='url(#re)'/>`
    + `<ellipse cx='67.6' cy='19.5' rx='1.25' ry='1.05' fill='${RAT.eye}' stroke='${L}' stroke-width='0.4'/>`
    + `<circle cx='68' cy='19.2' r='0.4' fill='${RAT.eyeHot}'/>`
    + `<path d='M65 17.8 L70 18.6' stroke='${L}' stroke-width='0.6'/>`
    + `<path d='M58.6 15.6 C58 11.6 59.4 9.6 62 10.2 C63.8 10.8 63.6 13.4 62.6 16 Z' fill='${RAT.ear}' stroke='${L}' stroke-width='0.7'/>`
    + `<path d='M59.6 14.8 C59.4 12.4 60.2 11.2 61.6 11.6 C62.6 12 62.4 13.6 61.8 15.2 Z' fill='${RAT.earIn}'/>`
    + `<path d='M76 24 L80 21.6 M76.2 24.8 L80 24.4 M75.8 25.4 L79.4 27.4' stroke='${RAT.claw}' stroke-width='0.25' opacity='0.7'/>`;
  return `<g transform='translate(${RAT_DX} 0)'>${tailSvg}${far}${g(body)}${g(ratFur(0))}${g(head)}${near}</g>`;
};

// --- spider ------------------------------------------------------------------------
// From the spider nest art (cave_spider_nest.webp): a glossy black body, a swollen
// abdomen dotted with pale green glowing spots, a cluster of green eyes and long thin
// legs arched high over the body. Legs step in alternating sets.
const SPI = {
  line: '#050605', body: '#0e100e', sheen: '#31443a', leg: '#141614', legLit: '#4a5a4c',
  glow: '#d6f07a', glowDim: '#8fc24a', fang: '#d8d2b8',
};
const SPIDER_DEFS = `<defs>`
  + `<radialGradient id='sa' cx='0.35' cy='0.28' r='0.8'><stop offset='0' stop-color='${SPI.sheen}'/><stop offset='0.45' stop-color='${SPI.body}'/><stop offset='1' stop-color='${SPI.line}'/></radialGradient>`
  + `<radialGradient id='sg'><stop offset='0' stop-color='${SPI.glow}'/><stop offset='0.5' stop-color='${SPI.glowDim}' stop-opacity='0.7'/><stop offset='1' stop-color='${SPI.glowDim}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;
// [hip x, knee x, knee y, foot x] per leg, front to back.
const SPIDER_LEGS = [[50, 64, 17, 76], [48, 57, 11, 66], [44, 33, 10, 22], [42, 22, 15, 8]];
const spiderLeg = (leg, k, ph, near) => {
  const [hx, kx, ky, fx] = leg;
  // alternating sets: legs 0 and 2 of one side move with 1 and 3 of the other
  const p = ph + ((k % 2 === 0) === near ? 0 : Math.PI);
  const dx = Math.cos(p) * 2.6;
  const lift = Math.max(0, Math.sin(p)) * 3.2;
  const o = near ? 0 : -3.5; // far legs sit higher and a little shorter
  const hip = [hx, 30 + o * 0.4];
  const knee = [kx + dx * 0.5 + (near ? 0 : -2), ky + 2 - lift * 0.5 + (near ? 0 : 2)];
  const foot = [fx + dx + (near ? 0 : (k < 2 ? -6 : 5)), 45.5 + o - lift];
  const col = near ? SPI.leg : SPI.line;
  // the lower leg bows outward to a second joint before the pointed foot
  const out = fx > hx ? 1 : -1;
  const ankle = [knee[0] + (foot[0] - knee[0]) * 0.6 + out * 2.2, knee[1] + (foot[1] - knee[1]) * 0.58];
  return limbStroke([hip, knee, ankle, foot], near ? [1.3, 0.95, 0.5] : [1, 0.7, 0.4], col, SPI.line, near ? SPI.legLit : null, 0.5)
    + `<circle cx='${f1(knee[0])}' cy='${f1(knee[1])}' r='${near ? 1 : 0.7}' fill='${col}' stroke='${SPI.line}' stroke-width='0.3'/>`
    + `<circle cx='${f1(ankle[0])}' cy='${f1(ankle[1])}' r='${near ? 0.7 : 0.5}' fill='${col}'/>`;
};
const spiderFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.sin(ph * 2) * 0.5);
  let far = '';
  let near = '';
  SPIDER_LEGS.forEach((leg, k) => { far += spiderLeg(leg, k, ph, false); near += spiderLeg(leg, k, ph, true); });
  const r = rng(3);
  let spots = '';
  [[19, 24, 1.5], [25, 20, 1.8], [31, 22, 1.4], [22, 29, 1.2], [28, 27, 1.6], [34, 28, 1.1], [16, 30, 1]].forEach(([x, y, rad]) => {
    spots += `<circle cx='${x}' cy='${y}' r='${f1(rad * 1.7)}' fill='url(#sg)' opacity='0.7'/><circle cx='${x}' cy='${y}' r='${f1(rad * (0.75 + r() * 0.2))}' fill='${SPI.glow}'/>`;
  });
  const body = `<ellipse cx='26' cy='27' rx='13.5' ry='10.5' fill='url(#sa)' stroke='${SPI.line}' stroke-width='0.8'/>`
    + `<path d='M16 21 C20 17 28 16 34 19' stroke='${SPI.legLit}' stroke-width='0.7' fill='none' opacity='0.7'/>`
    + `<path d='M17 33 C22 36.4 30 36.6 36.4 33 M14.6 29 C15.4 31.6 16.4 33 18 34.6' stroke='${SPI.line}' stroke-width='0.8' fill='none' opacity='0.7'/>`
    + `<path d='M38.6 27 C40 26.2 41 26.4 42 27.4 M38.8 30.6 C40 31.6 41 31.6 42 31' stroke='${SPI.legLit}' stroke-width='0.5' fill='none' opacity='0.6'/>`
    + spots
    + `<ellipse cx='46' cy='30' rx='7.5' ry='5.6' fill='url(#sa)' stroke='${SPI.line}' stroke-width='0.8'/>`
    // eye cluster and fangs
    + `<circle cx='51' cy='28' r='2.6' fill='url(#sg)' opacity='0.7'/>`
    + `<circle cx='50.4' cy='27.4' r='0.95' fill='${SPI.glow}'/><circle cx='52.4' cy='28.6' r='0.8' fill='${SPI.glow}'/>`
    + `<circle cx='48.6' cy='26.6' r='0.6' fill='${SPI.glowDim}'/><circle cx='51.4' cy='30.2' r='0.55' fill='${SPI.glowDim}'/>`
    + `<path d='M52.6 31 q3.2 -0.2 4.4 2.2 M52 32 q2.6 0.6 3.4 2.8' stroke='${SPI.line}' stroke-width='1' fill='none' stroke-linecap='round'/>`
    + `<path d='M51.5 32.4 q2.4 0.6 2.2 3.6 M49.4 33.4 q1.8 1 1.2 3.4' stroke='${SPI.line}' stroke-width='1.5' fill='none' stroke-linecap='round'/>`
    + `<path d='M53.6 35 l0.1 1.4 M50.7 35.8 l-0.2 1.3' stroke='${SPI.fang}' stroke-width='0.6' stroke-linecap='round'/>`;
  return `${far}<g transform='translate(0 ${bob})'>${body}</g>${near}`;
};

// --- kobold ------------------------------------------------------------------------
// From the kobold art (cave_kobolds.webp): a small hunched reptile-folk with dark green
// scaled hide catching torchlight along the spine, swept-back horns, a long toothy
// snout, burning yellow eyes, a spiked leather shoulder pad and ragged loincloth, and a
// crude spear held low and forward. Digitigrade legs, tail out behind for balance.
const KOB = {
  line: '#090c06', skin: '#344623', skinDark: '#172010', skinLit: '#5f7338', belly: '#77754a', rim: '#d2a85c',
  leather: '#442b1a', leatherDark: '#22140a', leatherLit: '#6e4a2c', horn: '#bfb089', hornDark: '#4a3f2c',
  eye: '#ffc62e', eyeHot: '#fff0a0', mouth: '#4a0c0c', tooth: '#e9e0bc', wood: '#5e4126', woodLit: '#8a6238',
  iron: '#8e959b', ironLit: '#c9cfd4', ironDark: '#454b50',
};
const KOB_TORSO = 'M22 37 C21 30 26 23 33 21.5 C37 21 39.5 23.5 39 27 C38.5 32 35 38 30.5 40 C26.5 41 23 40 22 37 Z';
const KOB_SKULL = 'M35.4 22.4 C34.4 17.6 37 13.4 41.4 13 C44 12.8 46 14 47.6 15.4 L55.4 17 C57.6 17.2 58.4 18.6 57.2 19.4 L49.4 20.8 L46 21.6 C42 23.8 37.4 24.6 35.4 22.4 Z';
const KOBOLD_DEFS = `<defs>`
  + `<linearGradient id='kb' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${KOB.skinLit}'/><stop offset='0.4' stop-color='${KOB.skin}'/><stop offset='1' stop-color='${KOB.skinDark}'/></linearGradient>`
  + `<linearGradient id='kh' x1='1' y1='1' x2='0' y2='0'><stop offset='0' stop-color='${KOB.hornDark}'/><stop offset='0.6' stop-color='${KOB.horn}'/><stop offset='1' stop-color='#e2d8b8'/></linearGradient>`
  + `<radialGradient id='ke'><stop offset='0' stop-color='${KOB.eyeHot}'/><stop offset='0.4' stop-color='${KOB.eye}'/><stop offset='1' stop-color='${KOB.eye}' stop-opacity='0'/></radialGradient>`
  + `<clipPath id='kct'><path d='${KOB_TORSO}'/></clipPath><clipPath id='kch'><path d='${KOB_SKULL}'/></clipPath>`
  + `</defs>`;
// Rows of small overlapping scales inside a clip shape.
const koboldScales = (clip, x0, y0, x1, y1, seed) => {
  const r = rng(seed);
  let s = '';
  let row = 0;
  for (let y = y0; y < y1; y += 1.9, row++) {
    for (let x = x0 + (row % 2) * 1.1; x < x1; x += 2.2) {
      const lit = (x - x0) + (y - y0) < (x1 - x0) * 0.75 && r() > 0.55;
      s += `<path d='M${f1(x)} ${f1(y)} q1.1 1.3 2.2 0' stroke='${lit ? KOB.skinLit : KOB.skinDark}' stroke-width='0.45' fill='none' opacity='${lit ? 0.7 : 0.85}'/>`;
    }
  }
  return `<g clip-path='url(#${clip})'>${s}</g>`;
};
const koboldLeg = (x, y, sw, lift, near) => {
  const g = 54.2 - lift;
  const pts = [[x, y], [x + 4.6 + sw * 0.4, y + 7], [x - 1.4 + sw * 0.8, g - 4.2], [x + 4.2 + sw, g]];
  const c = near ? KOB.skin : KOB.skinDark;
  const [tx, ty] = pts[3];
  return limbStroke(pts, [5, 3, 1.9], [c, c, near ? KOB.skin : KOB.skinDark], KOB.line, near ? KOB.skinLit : null)
    + `<path d='M${f1(pts[1][0] + 1.6)} ${f1(pts[1][1] - 0.4)} l1.8 0.2 l-1.2 1.2 Z' fill='${KOB.horn}' stroke='${KOB.line}' stroke-width='0.3'/>`
    + `<path d='M${f1(tx + 0.4)} ${f1(ty - 0.3)} l2.2 0.8 M${f1(tx - 0.4)} ${f1(ty + 0.2)} l2 1 M${f1(tx - 1.2)} ${f1(ty + 0.4)} l1.4 1.1' stroke='${KOB.horn}' stroke-width='0.5' stroke-linecap='round'/>`;
};
const koboldFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.abs(Math.sin(ph)) * 0.9);
  const sw = Math.cos(ph) * 3.4;
  const lf = (p) => Math.max(0, Math.sin(p)) * 2;
  const tw = Math.sin(ph + 0.8) * 2;
  const L = KOB.line;
  const tp = [[24, 36.4 + bob], [16, 37 + bob], [10, 42.4 + tw], [1.6, 38.4 + tw]];
  const tailSvg = `<path d='${taper(...tp, 5, 0.6)}' fill='url(#kb)' stroke='${L}' stroke-width='0.7' stroke-linejoin='round'/>`
    + `<path d='M${tp[0][0]} ${f1(tp[0][1])} C${tp[1][0]} ${f1(tp[1][1])} ${tp[2][0]} ${f1(tp[2][1])} ${tp[3][0]} ${f1(tp[3][1])}' stroke='${KOB.skinDark}' stroke-width='2.6' fill='none' stroke-dasharray='0.45 1.9' opacity='0.55'/>`
    + `<path d='M${tp[0][0] - 2} ${f1(tp[0][1] - 2.2)} C${tp[1][0]} ${f1(tp[1][1] - 2)} ${tp[2][0] + 1} ${f1(tp[2][1] - 1.6)} ${tp[3][0] + 3} ${f1(tp[3][1] - 0.6)}' stroke='${KOB.rim}' stroke-width='0.45' fill='none' opacity='0.55'/>`;
  const g = (inner) => `<g transform='translate(0 ${bob})'>${inner}</g>`;
  // spear: shaft with a lit edge, lashed iron head
  const spear = `<path d='M19 29.6 L56 33' stroke='${L}' stroke-width='2.2' stroke-linecap='round'/>`
    + `<path d='M19 29.6 L56 33' stroke='${KOB.wood}' stroke-width='1.2' stroke-linecap='round'/>`
    + `<path d='M19 29.3 L55 32.6' stroke='${KOB.woodLit}' stroke-width='0.35' opacity='0.8'/>`
    + `<path d='M54.4 30.4 L63.6 33.8 L54 35.6 Z' fill='${KOB.iron}' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + `<path d='M54.6 30.8 L63.2 33.7 L55 33 Z' fill='${KOB.ironLit}' opacity='0.8'/>`
    + `<path d='M55 33.1 L63.4 33.8' stroke='${KOB.ironDark}' stroke-width='0.4'/>`
    + `<path d='M52.2 30.8 l-0.3 4 M53.4 30.9 l-0.3 4' stroke='${KOB.leather}' stroke-width='0.9' stroke-linecap='round'/>`
    + `<path d='M52.8 34.8 l-1.4 3 M53.4 34.9 l0.6 2.6' stroke='${KOB.leatherLit}' stroke-width='0.4' stroke-linecap='round'/>`;
  const farArm = limbStroke([[34, 27], [40, 30], [45, 32.4]], [2.6, 2.2], KOB.skinDark, L);
  const torso = `<path d='${KOB_TORSO}' fill='url(#kb)' stroke='${L}' stroke-width='0.7'/>`
    + koboldScales('kct', 21, 22, 40, 41, 21)
    // pale belly, then the shadowed underside
    + `<path d='M34.6 25 C36.4 29 35 35 30.6 38.8' stroke='${KOB.belly}' stroke-width='2.2' fill='none' opacity='0.5' stroke-linecap='round'/>`
    + `<path d='M23 38.6 C27 41 33 39 38.8 28.4 C38 33 35 38.4 30.5 40 C26.5 41 23.8 40.4 23 38.6 Z' fill='${KOB.skinDark}' opacity='0.6'/>`
    + `<path d='M22.6 33 C22.6 28 27 23 33 21.6' stroke='${KOB.rim}' stroke-width='0.55' fill='none' opacity='0.75'/>`
    // dorsal spines
    + `<path d='M23.4 31 l-2.8 -1.8 l3 -0.4 Z M25.6 27 l-2.6 -2.4 l3.4 0.2 Z M28.8 23.8 l-1.8 -3 l3.2 1 Z' fill='${KOB.skinDark}' stroke='${L}' stroke-width='0.45' stroke-linejoin='round'/>`
    // ragged loincloth with a belt
    + `<path d='M22.4 36 L34 36.6 L33.4 42.6 L31 40.2 L29.4 44.4 L27 40.6 L24.6 43.2 L23 39.6 Z' fill='${KOB.leather}' stroke='${L}' stroke-width='0.55' stroke-linejoin='round'/>`
    + `<path d='M25 38 L25.4 41.4 M28.4 38 L29 42.4 M31.4 38 L32 41' stroke='${KOB.leatherDark}' stroke-width='0.5' opacity='0.8'/>`
    + `<path d='M22.6 36.3 L34 36.9' stroke='${KOB.leatherDark}' stroke-width='1.5'/><path d='M22.8 35.8 L34 36.4' stroke='${KOB.leatherLit}' stroke-width='0.35' opacity='0.7'/>`
    // neck
    + `<path d='M31 23 C33 20 35.6 18.6 37.4 18 L39 24.4 C37 26.6 34.6 27.4 33 27 Z' fill='url(#kb)' stroke='${L}' stroke-width='0.6'/>`
    // chest strap and spiked shoulder pad
    + `<path d='M29 25 L36.4 35' stroke='${KOB.leatherDark}' stroke-width='2.4' stroke-linecap='round'/><path d='M29 25 L36.4 35' stroke='${KOB.leather}' stroke-width='1.5' stroke-linecap='round'/>`
    + `<circle cx='33' cy='30.4' r='0.9' fill='${KOB.iron}' stroke='${L}' stroke-width='0.3'/>`
    + `<path d='M26.6 24.8 C27.6 20.8 32.6 19.6 36 22.2 C35.6 25 31.6 26.8 27.4 26.2 Z' fill='${KOB.leather}' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + `<path d='M27.6 23.6 C29 21.4 32.4 20.8 34.8 22.2' stroke='${KOB.leatherLit}' stroke-width='0.5' fill='none' opacity='0.8'/>`
    + `<path d='M28.8 21.6 l0.2 -3.2 l1.7 2.5 Z M32.2 20.6 l1.2 -3 l0.9 3.1 Z' fill='${KOB.iron}' stroke='${L}' stroke-width='0.4' stroke-linejoin='round'/>`;
  const head = `<path d='M40 23 L48.5 22.4 L55 24.6 C55.8 25.6 55 26.5 53.8 26.3 L44.6 26 C42 26 40.4 24.8 40 23 Z' fill='${KOB.skin}' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + `<path d='M41 24.6 C45 25.6 50 25.8 54.6 25.6' stroke='${KOB.skinDark}' stroke-width='0.9' fill='none' opacity='0.8'/>`
    + `<path d='M45.6 21.8 L57 19.5 L49.6 22.1 L55 24.6 L46 23.2 Z' fill='${KOB.mouth}'/>`
    + `<path d='${KOB_SKULL}' fill='url(#kb)' stroke='${L}' stroke-width='0.7' stroke-linejoin='round'/>`
    + koboldScales('kch', 35, 13, 58, 24, 9)
    + `<path d='M36.4 17 C37 14.6 39.4 13.4 42 13.4 M48 15.9 L55 17.3' stroke='${KOB.rim}' stroke-width='0.5' fill='none' opacity='0.75'/>`
    // teeth: uneven, upper then lower
    + `<path d='M47.6 21.2 l0.5 1.5 l0.6 -1.7 Z M50 20.8 l0.4 1.2 l0.6 -1.4 Z M52.2 20.4 l0.5 1.5 l0.6 -1.8 Z M54.6 20 l0.3 1 l0.6 -1.2 Z M48.4 23.6 l0.5 -1.2 l0.6 1.3 Z M51 24 l0.5 -1.4 l0.6 1.5 Z M53.4 24.5 l0.4 -1 l0.5 1.1 Z' fill='${KOB.tooth}' stroke='${KOB.tooth}' stroke-width='0.2' stroke-linejoin='round'/>`
    + `<ellipse cx='56.2' cy='18' rx='0.55' ry='0.4' fill='${L}'/>`
    // heavy brow, burning eye
    + `<circle cx='44.2' cy='17.3' r='3' fill='url(#ke)' opacity='0.75'/>`
    + `<ellipse cx='44.2' cy='17.4' rx='1.35' ry='0.95' fill='${KOB.eye}' stroke='${L}' stroke-width='0.35'/>`
    + `<ellipse cx='44.6' cy='17.4' rx='0.35' ry='0.85' fill='${L}'/>`
    + `<path d='M40.4 15.8 L43.6 13.9 L47.8 16.5 L44 16.1 Z' fill='${KOB.skinDark}' stroke='${L}' stroke-width='0.45' stroke-linejoin='round'/>`
    // horns sweep back, dark at the root; jaw frill below
    + `<path d='${taper([39.4, 14.4], [36.4, 10.4], [32, 8], [26.6, 8.4], 3.6, 0.3)}' fill='url(#kh)' stroke='${L}' stroke-width='0.55' stroke-linejoin='round'/>`
    + `<path d='${taper([36.6, 19], [34, 17.2], [31.6, 17], [28.6, 18.6], 2.6, 0.3)}' fill='url(#kh)' stroke='${L}' stroke-width='0.5' stroke-linejoin='round'/>`
    + `<path d='M37.6 12 l-0.6 1.6 M35.2 10.4 l-0.8 1.5 M32.6 9.4 l-0.6 1.3' stroke='${KOB.hornDark}' stroke-width='0.4' opacity='0.7'/>`
    + `<path d='M37.4 24.2 l-1.8 2.6 l2.8 -1.2 l-0.4 2.6 l2.4 -2.2 Z' fill='${KOB.skinDark}' stroke='${L}' stroke-width='0.45' stroke-linejoin='round'/>`;
  const nearArm = limbStroke([[32, 26], [31, 32.6], [37, 31.6]], [3.4, 2.7], [KOB.skin, KOB.skin], L, KOB.skinLit)
    + `<path d='M32.6 32.5 L35 32.1' stroke='${L}' stroke-width='3.9' stroke-linecap='butt'/><path d='M32.6 32.5 L35 32.1' stroke='${KOB.leather}' stroke-width='3' stroke-linecap='butt'/>`
    + `<path d='M33.2 31.2 l0.4 2.6 M34.4 31 l0.4 2.6' stroke='${KOB.leatherDark}' stroke-width='0.4'/>`
    + `<path d='M36 30.4 C37.6 29.6 39.2 30.4 39 32 C38.8 33.4 37 33.8 35.8 33 Z' fill='${KOB.skin}' stroke='${L}' stroke-width='0.5'/>`
    + `<path d='M37 31 l1.6 0.2 M36.8 32 l1.7 0.3' stroke='${KOB.skinDark}' stroke-width='0.4'/>`;
  const farLeg = koboldLeg(25, 38 + bob, -sw, lf(ph + Math.PI), false);
  const nearLeg = koboldLeg(28, 39 + bob, sw, lf(ph), true);
  return tailSvg + farLeg + g(farArm) + g(torso) + nearLeg + g(spear) + g(head) + g(nearArm);
};

// --- lurker ------------------------------------------------------------------------
// From the cave lurker art (cave_lurker.webp): a pallid, eyeless, emaciated crawler
// with over-long limbs whose joints rise above its back, hooked claws, a ribbed trunk
// and a face that is nothing but a ring of feelers around a toothed maw.
const LUR = {
  line: '#15100f', skin: '#cfc6bc', skinDark: '#7d736c', skinLit: '#f1ebe2', shade: '#4a403c',
  maw: '#3a0a0c', tooth: '#efe8d2', claw: '#3a302c', vein: '#a48c8c',
};
const LURKER_DEFS = `<defs>`
  + `<linearGradient id='lb' x1='0' y1='0' x2='0.3' y2='1'><stop offset='0' stop-color='${LUR.skinLit}'/><stop offset='0.5' stop-color='${LUR.skin}'/><stop offset='1' stop-color='${LUR.skinDark}'/></linearGradient>`
  + `</defs>`;
const lurkerLimb = (root, joint, footX, sw, lift, near) => {
  const foot = [footX + sw, 42.4 - lift];
  const j = [joint[0] + sw * 0.4, joint[1] - lift * 0.6];
  const c = near ? LUR.skin : LUR.skinDark;
  const out = footX > root[0] ? 1 : -1;
  return limbStroke([root, j, foot], near ? [2.4, 1.6] : [2, 1.3], c, LUR.line, near ? LUR.skinLit : null, 0.9)
    + `<circle cx='${f1(j[0])}' cy='${f1(j[1])}' r='${near ? 1.5 : 1.2}' fill='${c}' stroke='${LUR.line}' stroke-width='0.4'/>`
    + `<path d='M${f1(foot[0])} ${f1(foot[1] - 0.6)} q${2.4 * out} -0.4 ${3.4 * out} 1.4 M${f1(foot[0])} ${f1(foot[1])} q${1.6 * out} 0.2 ${2.6 * out} 1.4 M${f1(foot[0])} ${f1(foot[1] - 1)} q${2.8 * out} -1.4 ${4.2 * out} 0' stroke='${LUR.claw}' stroke-width='0.6' fill='none' stroke-linecap='round'/>`;
};
const lurkerFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.sin(ph * 2) * 0.6);
  const sw = Math.cos(ph) * 3;
  const lf = (p) => Math.max(0, Math.sin(p)) * 3;
  const L = LUR.line;
  const far = lurkerLimb([24, 24 + bob], [13, 11], 12, -sw, lf(ph + Math.PI), false)
    + lurkerLimb([48, 22 + bob], [55, 9], 61, sw, lf(ph), false);
  const near = lurkerLimb([27, 26 + bob], [19, 8], 19, sw, lf(ph), true)
    + lurkerLimb([51, 24 + bob], [61, 7], 69, -sw, lf(ph + Math.PI), true);
  let ribs = '';
  for (let k = 0; k < 6; k++) ribs += `<path d='M${34 + k * 3} ${f1(20.4 - k * 0.2)} q1.6 4 -0.6 ${f1(7.4 - k * 0.3)}' stroke='${LUR.skinDark}' stroke-width='0.6' fill='none' opacity='0.8'/>`;
  let spine = '';
  for (let k = 0; k < 9; k++) spine += `<circle cx='${22 + k * 3.6}' cy='${f1(21.4 - Math.sin(k / 8 * Math.PI) * 2.6)}' r='0.8' fill='${LUR.skinLit}' stroke='${LUR.skinDark}' stroke-width='0.3'/>`;
  const tw = Math.sin(ph + 1) * 2;
  const tail = `<path d='${taper([20, 25], [13, 26], [9, 30 + tw], [3, 27 + tw], 3, 0.4)}' fill='url(#lb)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`;
  // feelers fan out round the maw and curl with the stride
  let feelers = '';
  [[-58, 9], [-32, 11], [-8, 12], [16, 11], [42, 10], [68, 8]].forEach(([deg, len], k) => {
    const a = (deg + Math.sin(ph + k) * 9) * Math.PI / 180;
    const x = 64 + Math.cos(a) * len;
    const y = 27 + Math.sin(a) * len;
    feelers += `<path d='${taper([62.5, 27], [63 + Math.cos(a) * len * 0.4, 27 + Math.sin(a) * len * 0.2], [x - 2, y - Math.sin(a + 1) * 3], [x, y], 1.5, 0.3, 8)}' fill='${k % 2 ? LUR.skin : LUR.skinLit}' stroke='${L}' stroke-width='0.4' stroke-linejoin='round'/>`;
  });
  const body = `<path d='M20 23 C24 18.6 34 18 44 18.4 C50 18.6 54 20 57 22.4 C60 23 62.6 24.6 63 27 C63 29.4 60.6 31 57.6 30.6 C54 30.4 51 29 48 28.4 C42 30.4 37 28.6 32 28 C27 29 21.4 28.4 20 26 Z' fill='url(#lb)' stroke='${L}' stroke-width='0.7' stroke-linejoin='round'/>`
    + `<path d='M30 27.4 C36 25.6 42 26.4 48 27.8' stroke='${LUR.shade}' stroke-width='1.2' fill='none' opacity='0.55'/>`
    + ribs + spine
    + `<path d='M50 21 C52 23 52 26 50.6 28' stroke='${LUR.skinDark}' stroke-width='0.6' fill='none'/>`
    + `<path d='M56 23.4 q2 -1.6 4.6 -0.6' stroke='${LUR.vein}' stroke-width='0.4' fill='none' opacity='0.8'/>`
    + feelers
    + `<ellipse cx='62.4' cy='27' rx='1.9' ry='2.5' fill='${LUR.maw}' stroke='${L}' stroke-width='0.5'/>`
    + `<path d='M61.4 25.2 l0.5 1.3 l0.5 -1.4 M62.8 25.1 l0.4 1.2 l0.5 -1.2 M61.5 28.8 l0.5 -1.3 l0.5 1.4 M62.9 28.9 l0.4 -1.2 l0.4 1.1' fill='${LUR.tooth}' stroke='${LUR.tooth}' stroke-width='0.2'/>`;
  return `${far}<g transform='translate(0 ${bob})'>${tail}${body}</g>${near}`;
};

// --- stone figures -----------------------------------------------------------------
// Shared helper: a faceted stone block with a lit top-left plane and dark underside.
const crack = (d, c) => `<path d='${d}' stroke='${c.line}' stroke-width='0.4' fill='none' opacity='0.75'/>`;

// --- treasure guardian -------------------------------------------------------------
// From the guardian art (cave_treasure_guardian.webp): a hulking golem of mossy brown
// boulders with glowing blue eyes and rune stones set in its chest and limbs, leaning
// on a gnarled staff. Slow, heavy tread.
const GUA = {
  line: '#14110b', stone: '#5c5440', dark: '#2f2a1e', lit: '#8f8562', moss: '#4f6e2c', mossLit: '#7c9a44',
  glow: '#8fe6ff', glowDim: '#2f8fb8', wood: '#5a4526', woodLit: '#86693a',
};
const GUARDIAN_DEFS = `<defs>`
  + `<linearGradient id='gs' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${GUA.lit}'/><stop offset='0.45' stop-color='${GUA.stone}'/><stop offset='1' stop-color='${GUA.dark}'/></linearGradient>`
  + `<radialGradient id='gg'><stop offset='0' stop-color='#ffffff'/><stop offset='0.35' stop-color='${GUA.glow}'/><stop offset='1' stop-color='${GUA.glowDim}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;
const rune = (x, y, r) => `<circle cx='${x}' cy='${y}' r='${r * 2.2}' fill='url(#gg)' opacity='0.7'/><path d='M${x - r} ${y} L${x} ${y - r} L${x + r} ${y} L${x} ${y + r} Z' fill='${GUA.glow}' stroke='${GUA.glowDim}' stroke-width='0.3'/>`;
const boulder = (d) => `<path d='${d}' fill='url(#gs)' stroke='${GUA.line}' stroke-width='0.8' stroke-linejoin='round'/>`;
const moss = (d) => `<path d='${d}' fill='${GUA.moss}' stroke='${GUA.mossLit}' stroke-width='0.4' stroke-linejoin='round' opacity='0.95'/>`;
const guardianLeg = (x, sw, lift, near) => {
  const y = 62.6 - lift;
  const fx = x + sw;
  const o = near ? '' : ` opacity='0.82'`;
  return `<g${o}>`
    + boulder(`M${f1(x - 4)} 40 L${f1(x + 5)} 40 L${f1((x + fx) / 2 + 5.4)} 51 L${f1((x + fx) / 2 - 4.4)} 51.6 Z`)
    + boulder(`M${f1((x + fx) / 2 - 4)} 50.6 L${f1((x + fx) / 2 + 5)} 50 L${f1(fx + 5)} ${f1(y - 4.6)} L${f1(fx - 4.6)} ${f1(y - 4)} Z`)
    + boulder(`M${f1(fx - 5.6)} ${f1(y - 4.6)} L${f1(fx + 5)} ${f1(y - 5)} L${f1(fx + 8)} ${f1(y)} L${f1(fx - 6)} ${f1(y)} Z`)
    + (near ? moss(`M${f1(fx - 5)} ${f1(y - 4.6)} l4 -0.6 l1.6 1.6 l-3 1 Z`) : '')
    + `</g>`;
};
const guardianFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.abs(Math.sin(ph)) * 1.1);
  const sw = Math.cos(ph) * 3;
  const lf = (p) => Math.max(0, Math.sin(p)) * 1.8;
  const L = GUA.line;
  const g = (inner) => `<g transform='translate(0 ${bob})'>${inner}</g>`;
  const farArm = `<g opacity='0.82'>` + boulder('M33 20 L40 21 L42 30 L35 31 Z') + boulder('M36 30 L43 29.4 L46 39 L39 41 Z') + boulder('M39.6 40 L46.6 38.4 L49 44 L43 47 Z') + `</g>`;
  const torso = boulder('M13 22 L18 14.6 L30 12 L39 15.4 L42 24 L39.6 34 L33 41.6 L19 42 L13.6 35 Z')
    + `<path d='M14.6 23 L19 15.6 L30 13.2' stroke='${GUA.lit}' stroke-width='0.8' fill='none' opacity='0.8'/>`
    + crack('M19 15 L23 24 L18.6 31 M30 12.6 L28 21 L33 27 L30.6 34 M23 24 L28 21', GUA)
    + `<path d='M19 42 L33 41.6 L39.6 34 L34 37 L20 38 L13.6 35 Z' fill='${GUA.dark}' opacity='0.55'/>`
    + moss('M17 16 L24 12.8 L31 12.2 L28.6 15 L23 15.4 L20 18.4 Z') + moss('M13.4 26 l3 -1 l1 3.6 l-2.6 2.4 Z')
    + rune(27, 26, 2.2) + rune(35.4, 31, 1.2);
  const head = boulder('M26 5 L35 4.2 L39.4 8.6 L38.4 14.4 L29 15.4 L25 11 Z')
    + `<path d='M26.6 5.6 L34.8 5' stroke='${GUA.lit}' stroke-width='0.7' opacity='0.8'/>`
    + moss('M26 5 L32 4.4 L30 6.6 L26.6 7.4 Z')
    + `<path d='M31 8.4 L39 8' stroke='${L}' stroke-width='1.4'/>`
    + `<circle cx='35.6' cy='9.8' r='2.6' fill='url(#gg)' opacity='0.8'/><path d='M34 9.4 L37 9 L37 10.6 L34.4 10.8 Z' fill='${GUA.glow}'/>`
    + `<path d='M32 13 L38 12.6' stroke='${L}' stroke-width='0.7'/>`;
  // staff planted ahead, gripped by the near fist
  const st = Math.sin(ph) * 1.2;
  const staff = `<path d='M${f1(49 + st)} 62.4 L${f1(46.6 + st * 0.3)} 8' stroke='${L}' stroke-width='3' stroke-linecap='round'/>`
    + `<path d='M${f1(49 + st)} 62.4 L${f1(46.6 + st * 0.3)} 8' stroke='${GUA.wood}' stroke-width='1.8' stroke-linecap='round'/>`
    + `<path d='M${f1(48.4 + st)} 61 L${f1(46.2 + st * 0.3)} 9' stroke='${GUA.woodLit}' stroke-width='0.45' opacity='0.8'/>`
    + `<path d='M${f1(46.6 + st * 0.3)} 9 q-3.6 -3.4 -0.6 -5.6 q3.4 -1 3.6 2.4 q-0.4 1.8 -2 1.4' stroke='${L}' stroke-width='2.6' fill='none' stroke-linecap='round'/>`
    + `<path d='M${f1(46.6 + st * 0.3)} 9 q-3.6 -3.4 -0.6 -5.6 q3.4 -1 3.6 2.4 q-0.4 1.8 -2 1.4' stroke='${GUA.wood}' stroke-width='1.5' fill='none' stroke-linecap='round'/>`
    + moss(`M${f1(45 + st * 0.3)} 6 l2 -2.4 l2.4 1.6 l-1.6 1.6 Z`);
  const nearArm = boulder('M10 18 L20 15 L24 24 L15 28 L9.6 24 Z')
    + moss('M10.6 18.4 L19 15.8 L17 19.4 L12 20.6 Z')
    + boulder('M15 27 L24 24 L33 31.6 L28.6 37.6 Z') + rune(23.4, 29.6, 1.3)
    + boulder(`M28.6 37 L33 31 L${f1(47 + st * 0.5)} 33 L${f1(48.6 + st * 0.5)} 39.4 L${f1(43 + st * 0.5)} 42 Z`)
    + boulder(`M${f1(43 + st * 0.5)} 32 L${f1(51 + st * 0.5)} 33 L${f1(52 + st * 0.5)} 40 L${f1(45 + st * 0.5)} 42 Z`)
    + crack(`M${f1(46 + st * 0.5)} 35 l4.6 0.6 M${f1(46.4 + st * 0.5)} 38 l4.6 0.4`, GUA);
  return guardianLeg(29, -sw, lf(ph + Math.PI), false) + g(farArm) + guardianLeg(21, sw, lf(ph), true)
    + g(torso) + g(head) + staff + g(nearArm);
};

// --- animated statue ---------------------------------------------------------------
// From the sentinel art (ruin_animated_statue.webp): a grey carved stone knight come
// to life, great helm with a dim blue glow in the eye slit, rune-cut breastplate and
// pauldrons, a heavy stone sword levelled forward, grit falling as it strides.
const STA = {
  line: '#101214', stone: '#6c7074', dark: '#30343a', lit: '#aeb4b6', glow: '#9fd4ff', glowDim: '#3a78b0', mossy: '#4e5c40',
};
const STATUE_DEFS = `<defs>`
  + `<linearGradient id='ss' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${STA.lit}'/><stop offset='0.45' stop-color='${STA.stone}'/><stop offset='1' stop-color='${STA.dark}'/></linearGradient>`
  + `<radialGradient id='sgl'><stop offset='0' stop-color='#ffffff'/><stop offset='0.4' stop-color='${STA.glow}'/><stop offset='1' stop-color='${STA.glowDim}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;
const slab = (d, extra = '') => `<path d='${d}' fill='url(#ss)' stroke='${STA.line}' stroke-width='0.7' stroke-linejoin='round'${extra}/>`;
const statueLeg = (x, sw, lift, near) => {
  const y = 62.6 - lift;
  const fx = x + sw;
  const kx = (x + fx) / 2 + 1.4;
  return `<g${near ? '' : ` opacity='0.8'`}>`
    + slab(`M${f1(x - 3.4)} 40 L${f1(x + 4)} 40 L${f1(kx + 3.6)} 50.6 L${f1(kx - 3.2)} 51 Z`)
    + slab(`M${f1(kx - 2.6)} 52 L${f1(kx + 3)} 51.6 L${f1(fx + 2.8)} ${f1(y - 2.6)} L${f1(fx - 2.6)} ${f1(y - 2.4)} Z`)
    + slab(`M${f1(kx - 3.6)} 49.4 L${f1(kx + 4.2)} 49 L${f1(kx + 4.4)} 53 L${f1(kx - 3.2)} 53.4 Z`)
    + slab(`M${f1(fx - 3.2)} ${f1(y - 3)} L${f1(fx + 3.4)} ${f1(y - 3.2)} L${f1(fx + 7)} ${f1(y)} L${f1(fx - 3.6)} ${f1(y)} Z`)
    + `</g>`;
};
const statueFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.abs(Math.sin(ph)) * 0.9);
  const sw = Math.cos(ph) * 3.2;
  const lf = (p) => Math.max(0, Math.sin(p)) * 1.8;
  const L = STA.line;
  const g = (inner) => `<g transform='translate(0 ${bob})'>${inner}</g>`;
  const farArm = `<g opacity='0.8'>` + slab('M31 19 L37 20 L38 29 L32.6 29.6 Z') + slab('M32.6 29 L38 28.6 L43 35 L39 38 Z') + `</g>`;
  const torso = slab('M18 21 L22 17 L33 16.4 L37 20.4 L36 31 L33.6 40.4 L21 40.6 L18.6 32 Z')
    + `<path d='M18.8 21.4 L22.4 17.8 L32.6 17.2' stroke='${STA.lit}' stroke-width='0.7' fill='none' opacity='0.85'/>`
    // rune-cut breastplate, belt and tasset
    + `<path d='M23 20.6 L32.6 20 L33.6 30 L24 31 Z' fill='none' stroke='${L}' stroke-width='0.5' opacity='0.8'/>`
    + `<circle cx='28.4' cy='25.4' r='2.6' fill='url(#sgl)' opacity='0.55'/><path d='M28.4 22.8 L28.4 28 M26.4 24.4 L30.4 24.4 M26.8 27 L30 27' stroke='${STA.glow}' stroke-width='0.5' opacity='0.9'/>`
    + `<path d='M19 32.4 L35.8 31.4 L35.4 34.4 L19.6 35.4 Z' fill='${STA.dark}' stroke='${L}' stroke-width='0.5'/>`
    + `<path d='M21.4 35.4 L33.8 34.6 L33.4 43.6 L29.4 41.6 L27.4 44.6 L24.6 41.8 L22 43.6 Z' fill='url(#ss)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + crack('M20 24 L22.6 29 L21 33 M34.6 22 L33.4 26 M25 36 L26 40', STA)
    + `<path d='M19.4 36 l2 -1 l0.6 2.6 Z' fill='${STA.mossy}' opacity='0.9'/>`;
  const head = slab('M24 5.6 L31.6 4.6 L36 8 L35.6 15.4 L30 17.2 L24.4 15.6 L23 10 Z')
    + `<path d='M24.6 6.2 L31.4 5.4' stroke='${STA.lit}' stroke-width='0.7' opacity='0.85'/>`
    + `<path d='M30.4 5 L30.8 17' stroke='${L}' stroke-width='0.5' opacity='0.8'/>`
    + `<circle cx='33' cy='10.4' r='3' fill='url(#sgl)' opacity='0.7'/>`
    + `<path d='M29.6 9.8 L36 9.2 L36 11 L29.8 11.6 Z' fill='${L}'/><path d='M31.6 10 L35.6 9.7 L35.6 10.6 L31.8 10.9 Z' fill='${STA.glow}'/>`
    + `<path d='M32 13 l0 2.4 M33.6 12.9 l0 2.2 M35 12.7 l0 1.8' stroke='${L}' stroke-width='0.4'/>`
    + crack('M25 8 L27.4 11 L26 14', STA);
  // sword levelled forward from the near hand
  const sx = Math.sin(ph) * 1;
  const sword = `<path d='M${f1(40 + sx)} 30.6 L${f1(57.6 + sx)} 24.2 L${f1(59.4 + sx)} 25.6 L${f1(58.4 + sx)} 27.6 L${f1(41 + sx)} 33.6 Z' fill='url(#ss)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + `<path d='M${f1(41 + sx)} 31.6 L${f1(58 + sx)} 25.4' stroke='${STA.lit}' stroke-width='0.5' opacity='0.9'/>`
    + `<path d='M${f1(45 + sx)} 30.6 l1 1.6 M${f1(49 + sx)} 29.2 l0.8 1.4 M${f1(53 + sx)} 27.8 l0.8 1.2' stroke='${STA.glowDim}' stroke-width='0.5' opacity='0.9'/>`
    + `<path d='M${f1(38.6 + sx)} 28 L${f1(41.6 + sx)} 36.6' stroke='${L}' stroke-width='2.6' stroke-linecap='round'/><path d='M${f1(38.6 + sx)} 28 L${f1(41.6 + sx)} 36.6' stroke='${STA.stone}' stroke-width='1.5' stroke-linecap='round'/>`;
  const nearArm = slab('M14.6 18 L22.6 15.4 L26.6 20 L24.6 25 L16 26 Z')
    + `<path d='M15.4 18.6 L22.4 16.2' stroke='${STA.lit}' stroke-width='0.7' opacity='0.85'/>`
    + crack('M18 19 L20 23', STA)
    + slab('M18 25 L24.6 24 L30 31 L25.6 34.6 Z')
    + slab(`M25.6 34 L29.6 30.4 L${f1(38.6 + sx)} 31.4 L${f1(38 + sx)} 36 Z`)
    + slab(`M${f1(36.6 + sx)} 30.4 L${f1(41.4 + sx)} 30.6 L${f1(42 + sx)} 35.6 L${f1(37 + sx)} 36.6 Z`);
  // grit shaken loose
  const dust = [0, 1, 2].map((k) => `<circle cx='${f1(17 + k * 7 + ((i * 3 + k * 5) % 4))}' cy='${f1(44 + ((i * 5 + k * 7) % 14))}' r='0.6' fill='${STA.lit}' opacity='0.6'/>`).join('');
  return statueLeg(30, -sw, lf(ph + Math.PI), false) + g(farArm) + statueLeg(24, sw, lf(ph), true)
    + g(torso) + g(head) + g(sword) + g(nearArm) + dust;
};

// --- ghost -------------------------------------------------------------------------
// From the restless spirit art (ruin_ghost.webp): a pale blue-white woman of mist,
// long hair and gown streaming behind, hollow glowing eyes, arms reaching forward,
// the gown fraying into wisps instead of feet. She drifts rather than walks.
const GHO = { core: '#f2fbff', mid: '#a9d8f2', deep: '#4f8fc0', line: '#2c5a86', eye: '#0e2a44' };
const GHOST_DEFS = `<defs>`
  + `<linearGradient id='hg' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${GHO.core}' stop-opacity='0.96'/><stop offset='0.5' stop-color='${GHO.mid}' stop-opacity='0.8'/><stop offset='1' stop-color='${GHO.deep}' stop-opacity='0.05'/></linearGradient>`
  + `<radialGradient id='hh'><stop offset='0' stop-color='${GHO.mid}' stop-opacity='0.5'/><stop offset='1' stop-color='${GHO.mid}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;
const ghostFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.sin(ph) * 1.6);
  const w = (k) => f1(Math.sin(ph + k) * 2.2);
  const L = GHO.line;
  const gown = `M22 20 C26 21 28.6 25 28 31 C27.6 38 25 44 ${20 + w(0)} 50 C${17 + w(1)} 55 ${12 + w(2)} 58 ${6 + w(1)} 61.6`
    + ` C${9 + w(2)} 56 ${9 + w(0)} 53 ${7 + w(1)} 50 C${10 + w(2)} 47 ${10 + w(0)} 43 ${8 + w(2)} 39 C12 36 13 30 15 24 C16.6 21 19 19.6 22 20 Z`;
  const hair = `M20 9 C15 9 12 13 12.6 19 C12.8 25 ${9 + w(1)} 29 ${5 + w(2)} 33 C${10 + w(0)} 32 14 29 16 25 C17 21 17.6 16 20 13 Z`;
  let wisps = '';
  [[10, 54, 5], [16, 57, 4], [4, 47, 4], [13, 46, 3]].forEach(([x, y, len], k) => {
    wisps += `<path d='M${f1(x + Number(w(k)))} ${y} q${-len * 0.6} ${len * 0.5} ${-len} ${len * 1.6}' stroke='${GHO.mid}' stroke-width='0.6' fill='none' stroke-linecap='round' opacity='${f1(0.18 + (k % 2) * 0.12)}'/>`;
  });
  const arm = (y, o) => `<path d='${taper([22, y], [27, y + 1], [31, y - 1 + o], [36.6, y - 2.4 + o], 3, 1.4, 8)}' fill='url(#hg)' stroke='${L}' stroke-width='0.4' stroke-opacity='0.6'/>`
    + `<path d='M36 ${f1(y - 2.6 + o)} l3 -1.2 M36.4 ${f1(y - 2 + o)} l3.2 0 M36 ${f1(y - 1.4 + o)} l2.6 1.2' stroke='${GHO.core}' stroke-width='0.5' stroke-linecap='round' opacity='0.85'/>`;
  const fig = `<ellipse cx='20' cy='30' rx='19' ry='29' fill='url(#hh)'/>`
    + wisps
    + `<path d='${hair}' fill='url(#hg)' stroke='${L}' stroke-width='0.4' stroke-opacity='0.5'/>`
    + arm(25.6, Number(w(2)) * 0.4)
    + `<path d='${gown}' fill='url(#hg)' stroke='${L}' stroke-width='0.5' stroke-opacity='0.6' stroke-linejoin='round'/>`
    // folds in the gown
    + `<path d='M24 26 C24.6 34 22 42 ${16 + w(0)} 50 M19 25 C18.6 33 16 40 ${11 + w(1)} 46' stroke='${GHO.deep}' stroke-width='0.6' fill='none' opacity='0.5'/>`
    + `<path d='M26.6 24 C27.6 28 27.4 32 26.4 36' stroke='${GHO.core}' stroke-width='0.7' fill='none' opacity='0.8'/>`
    // head: pale oval, hollow eyes and mouth
    + `<path d='M20 8.6 C24.6 8 27.6 11 27.4 15 C27.2 18.6 24.6 21 22 20.6 C18.6 20.4 17 17 17.4 13.6 C17.6 10.6 18.6 9 20 8.6 Z' fill='${GHO.core}' fill-opacity='0.95' stroke='${L}' stroke-width='0.5' stroke-opacity='0.6'/>`
    + `<path d='M20 8.8 C17 10 15.6 14 16.6 19 C17.6 15 18.4 12 21 10.6 C23 10 25 10.4 26.6 11.8 C25.6 9.6 23 8.2 20 8.8 Z' fill='${GHO.mid}' opacity='0.9'/>`
    + `<path d='M21.4 13.6 q1.2 -0.8 2.2 0.2 q-0.6 1.6 -1.6 1.4 q-0.8 -0.4 -0.6 -1.6 Z M24.8 13.6 q1 -0.9 1.9 0 q-0.2 1.5 -1.1 1.5 q-0.8 -0.3 -0.8 -1.5 Z' fill='${GHO.eye}' opacity='0.85'/>`
    + `<path d='M21 12.8 l2.6 0.4 M24.6 13 l2.2 -0.4' stroke='${GHO.deep}' stroke-width='0.4' opacity='0.8'/>`
    + `<path d='M23.6 17.4 q1 -0.6 1.8 0.1 q-0.2 1.9 -0.9 2 q-0.8 -0.2 -0.9 -2.1 Z' fill='${GHO.eye}' opacity='0.7'/>`
    + arm(27.4, Number(w(0)) * 0.4);
  return `<g transform='translate(0 ${bob})'>${fig}</g>`;
};

// --- cultist -----------------------------------------------------------------------
// From the dark ritual art (ruin_cultists.webp): a figure in a heavy black hooded robe
// with a violet lining, face lost in the hood, carrying a candle that burns with a
// purple flame and casts a violet light up the folds.
const CUL = {
  line: '#070509', robe: '#1d1822', robeLit: '#3a3044', robeDark: '#0e0b12', lining: '#5a2a7a', trim: '#8a4ab8',
  flame: '#c88cff', flameHot: '#f6e6ff', skin: '#b89a8a', wax: '#d8d0bc', rope: '#6a5a3a',
};
const CULTIST_DEFS = `<defs>`
  + `<linearGradient id='cr' x1='1' y1='0' x2='0' y2='0.6'><stop offset='0' stop-color='${CUL.robeLit}'/><stop offset='0.4' stop-color='${CUL.robe}'/><stop offset='1' stop-color='${CUL.robeDark}'/></linearGradient>`
  + `<radialGradient id='cf'><stop offset='0' stop-color='${CUL.flameHot}'/><stop offset='0.3' stop-color='${CUL.flame}' stop-opacity='0.8'/><stop offset='1' stop-color='${CUL.trim}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;
const cultistFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const bob = f1(Math.abs(Math.sin(ph)) * 0.8);
  const sw = Math.cos(ph) * 2.4;
  const hem = (k) => f1(Math.sin(ph + k) * 1.2);
  const L = CUL.line;
  const flick = [0, 0.6, -0.4, 0.3][i];
  const foot = (x, d, lift) => `<path d='M${f1(x + d - 1.6)} ${f1(58.4 - lift)} q2 -1.6 5 0 l0.6 1.2 l-6 0.2 Z' fill='${CUL.robeDark}' stroke='${L}' stroke-width='0.5'/>`;
  const robe = `M12 22 C13 17 18 15.6 22 16 C26.4 16.4 28.6 20 29 25 C29.6 34 31 46 ${33 + hem(0)} 56.6`
    + ` L${27 + hem(1)} 57.6 L${23 + hem(2)} 56.4 L${18 + hem(0)} 57.8 L${13 + hem(1)} 56.6 L${8 + hem(2)} 57.4 C9 46 10.4 32 12 22 Z`;
  const fig = `<circle cx='33.6' cy='26' r='11' fill='url(#cf)' opacity='0.55'/>`
    + `<path d='${robe}' fill='url(#cr)' stroke='${L}' stroke-width='0.7' stroke-linejoin='round'/>`
    // folds, violet light catching the front edge, lining at the hem
    + `<path d='M15 28 C14 38 12.6 48 ${11.6 + hem(1)} 56 M20 30 C20 40 19.6 49 ${18.6 + hem(0)} 57 M25 30 C26 40 26.6 49 ${26.4 + hem(1)} 57' stroke='${L}' stroke-width='0.6' fill='none' opacity='0.7'/>`
    + `<path d='M28.6 26 C29.4 36 30.6 46 ${32.2 + hem(0)} 56' stroke='${CUL.trim}' stroke-width='0.6' fill='none' opacity='0.75'/>`
    + `<path d='M${8.6 + hem(2)} 56.8 L${13 + hem(1)} 56 L${18 + hem(0)} 57.2 L${23 + hem(2)} 55.8 L${27 + hem(1)} 57 L${32.6 + hem(0)} 56' stroke='${CUL.lining}' stroke-width='0.9' fill='none' stroke-linejoin='round'/>`
    + `<path d='M12.6 34 C18 36.4 24 36 29.6 33.6' stroke='${CUL.rope}' stroke-width='1' fill='none'/><path d='M22 35.8 l-0.6 5 M23.4 35.6 l0.6 4.6' stroke='${CUL.rope}' stroke-width='0.7' stroke-linecap='round'/>`
    // hood: deep cowl with the face in shadow
    + `<path d='M13 18 C12 10 17 4.6 23 5 C28.6 5.4 31.6 10 30.6 15.6 C30 19.6 27 22 24 22 C20 23.4 15 22 13 18 Z' fill='url(#cr)' stroke='${L}' stroke-width='0.7' stroke-linejoin='round'/>`
    + `<path d='M23 5.2 C19 8 17 13 18 19' stroke='${L}' stroke-width='0.5' fill='none' opacity='0.7'/>`
    + `<path d='M22.6 9 C26.6 8.4 29.6 11.4 29.2 15.4 C28.8 18.6 26.6 20.4 24.4 20.4 C21.6 19.6 20.6 16.6 21 13.4 C21.2 11.4 21.6 9.8 22.6 9 Z' fill='${CUL.robeDark}' stroke='${CUL.lining}' stroke-width='0.4' stroke-opacity='0.6'/>`
    + `<circle cx='25' cy='14.2' r='0.55' fill='${CUL.flame}'/><circle cx='27.6' cy='14' r='0.5' fill='${CUL.flame}'/>`
    + `<path d='M29.4 12 C30.4 13.6 30.4 15.6 29.6 17.4' stroke='${CUL.trim}' stroke-width='0.5' fill='none' opacity='0.8'/>`
    // sleeve, hand and candle
    + `<path d='M17 23 C21 22.6 26 24.6 31 27.6 L30.6 32.6 C26 33 20.6 31.4 16.6 28.6 Z' fill='url(#cr)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + `<path d='M30.8 27.8 L30.4 32.4' stroke='${CUL.lining}' stroke-width='1.1'/>`
    + `<path d='M31 28.4 C33 28 34.6 29 34.4 30.6 C34.2 32 32.4 32.4 30.8 32 Z' fill='${CUL.skin}' stroke='${L}' stroke-width='0.4'/>`
    + `<path d='M32.4 22.4 L35 22.4 L35.2 30 L32.6 30.2 Z' fill='${CUL.wax}' stroke='${L}' stroke-width='0.4'/><path d='M33 23 l0.2 3 M34.4 23 l0 2' stroke='#a89c84' stroke-width='0.4'/>`
    + `<path d='M33.7 22.4 C${f1(31.8 + flick)} 20 ${f1(33 + flick)} 17.6 ${f1(34 + flick)} 15.6 C${f1(35.6 + flick)} 18 ${f1(35.6 - flick)} 20.6 33.7 22.4 Z' fill='${CUL.flame}'/>`
    + `<path d='M33.7 22 C${f1(33 + flick)} 20.6 33.4 19.4 ${f1(33.9 + flick * 0.6)} 18.4 C34.6 19.6 34.6 21 33.7 22 Z' fill='${CUL.flameHot}'/>`;
  return foot(15, -sw, Math.max(0, Math.sin(ph + Math.PI)) * 1.2) + foot(21, sw, Math.max(0, Math.sin(ph)) * 1.2)
    + `<g transform='translate(0 ${bob})'>${fig}</g>`;
};

// --- boss --------------------------------------------------------------------------
// One shared figure for every site boss until bosses get their own art: a looming
// horned warlord in blackened plate with a torn crimson cloak, red glow behind the visor
// and a great axe grounded at its side. Drawn larger than the roaming mobs. Bosses hold
// their tile, so the frames are only a slow breathing sway.
const BOS = {
  line: '#070606', plate: '#34343a', plateDark: '#141418', plateLit: '#7c7c86', cloak: '#6a1418', cloakDark: '#2c0608',
  cloakLit: '#a02a2a', glow: '#ff4a2a', glowHot: '#ffd0a0', horn: '#c8b890', hornDark: '#4a4030', gold: '#b08a3a',
  wood: '#3e2c1c', steel: '#9aa0a8', steelLit: '#dfe4ea',
};
const BOSS_DEFS = `<defs>`
  + `<linearGradient id='bp' x1='1' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${BOS.plateLit}'/><stop offset='0.4' stop-color='${BOS.plate}'/><stop offset='1' stop-color='${BOS.plateDark}'/></linearGradient>`
  + `<linearGradient id='bc' x1='1' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${BOS.cloakLit}'/><stop offset='0.4' stop-color='${BOS.cloak}'/><stop offset='1' stop-color='${BOS.cloakDark}'/></linearGradient>`
  + `<linearGradient id='bh' x1='0' y1='1' x2='1' y2='0'><stop offset='0' stop-color='${BOS.hornDark}'/><stop offset='1' stop-color='${BOS.horn}'/></linearGradient>`
  + `<radialGradient id='bg'><stop offset='0' stop-color='${BOS.glowHot}'/><stop offset='0.4' stop-color='${BOS.glow}'/><stop offset='1' stop-color='${BOS.glow}' stop-opacity='0'/></radialGradient>`
  + `</defs>`;
const plate = (d) => `<path d='${d}' fill='url(#bp)' stroke='${BOS.line}' stroke-width='0.8' stroke-linejoin='round'/>`;
const bossFrame = (i) => {
  const ph = (i / MOB_FRAMES) * Math.PI * 2;
  const br = f1(Math.sin(ph) * 0.6);
  const cw = (k) => f1(Math.sin(ph + k) * 1.4);
  const L = BOS.line;
  const cloak = `<path d='M22 22 C14 26 10 40 ${7 + cw(0)} 58 L${5 + cw(1)} 71 L${10 + cw(0)} 67.6 L${13 + cw(2)} 73 L${17 + cw(1)} 68 L${21 + cw(0)} 73.4 L${25 + cw(2)} 68.6 L30 72 L36 30 Z' fill='url(#bc)' stroke='${L}' stroke-width='0.8' stroke-linejoin='round'/>`
    + `<path d='M18 30 C15 44 13 56 ${12 + cw(2)} 70 M25 32 C23 46 22 58 ${21 + cw(0)} 70' stroke='${BOS.cloakDark}' stroke-width='0.9' fill='none' opacity='0.8'/>`;
  const legs = plate('M26 46 L35 46 L36 58 L28 58.6 Z') + plate('M27.6 58 L36 57.6 L36.6 70 L29 70 Z') + plate('M27 69.4 L37 69 L42 74 L26.6 74 Z')
    + plate('M37 46 L46 45.6 L48 58 L40 58.6 Z') + plate('M40 58 L48 57.4 L50 70 L42.6 70.4 Z') + plate('M41.6 69.6 L50.6 69 L56 74 L41 74 Z')
    + `<path d='M27 52 L35.6 51.6 M39 52 L47 51.4' stroke='${BOS.gold}' stroke-width='0.6' opacity='0.8'/>`;
  const torso = plate(`M22 ${23 + br} L28 19 L43 18.6 L50 ${22.6 + br} L49 36 L46.6 47 L26 47.6 L23 36 Z`)
    + `<path d='M30 ${24 + br} L36.4 31 L43 ${23.6 + br} M36.4 31 L36.6 44' stroke='${L}' stroke-width='0.6' fill='none' opacity='0.85'/>`
    + `<path d='M43.6 19.6 L49 ${23 + br} L48.4 34' stroke='${BOS.plateLit}' stroke-width='0.7' fill='none' opacity='0.8'/>`
    + `<path d='M24.6 40 L48 39 L47.4 43 L25.4 44 Z' fill='${BOS.plateDark}' stroke='${L}' stroke-width='0.5'/><path d='M34.6 39.4 L38.6 39.2 L38.8 43.6 L34.8 43.8 Z' fill='${BOS.gold}' stroke='${L}' stroke-width='0.4'/>`
    + `<path d='M27 47 L46 46.4 L46.6 53 L42 50.6 L39.6 55 L36.6 51 L33 55 L30.6 51 L27.4 53.4 Z' fill='url(#bc)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`;
  // spiked pauldrons
  const pauldron = (x, y, far) => `<g${far ? ` opacity='0.85'` : ''}>` + plate(`M${x - 8} ${y + 3} C${x - 7} ${y - 4} ${x + 6} ${y - 5} ${x + 8} ${y + 2} L${x + 6} ${y + 7} L${x - 6} ${y + 8} Z`)
    + `<path d='M${x - 4} ${y - 2} l-1.6 -6 l4 4.6 Z M${x + 2} ${y - 3} l1 -6.4 l2.6 5.6 Z' fill='${BOS.plateLit}' stroke='${L}' stroke-width='0.5' stroke-linejoin='round'/>`
    + `<path d='M${x - 6.4} ${y + 5} L${x + 6.4} ${y + 4}' stroke='${BOS.gold}' stroke-width='0.6' opacity='0.8'/></g>`;
  const farArm = `<g opacity='0.85'>` + plate(`M46 ${26 + br} L53 ${27 + br} L55 39 L49 40 Z`) + plate('M49 39.4 L55 38.6 L57 48 L52 49.6 Z') + `</g>`;
  const head = plate(`M30 ${6 + br} L39 ${4.6 + br} L44.6 ${8.6 + br} L44.6 ${17 + br} L39 ${20.4 + br} L31 ${19.6 + br} L28.6 ${13 + br} Z`)
    + `<circle cx='40' cy='${f1(12.4 + br)}' r='5' fill='url(#bg)' opacity='0.75'/>`
    + `<path d='M35 ${11.4 + br} L44.8 ${10.6 + br} L44.8 ${13 + br} L35.4 ${13.8 + br} Z' fill='${L}'/><path d='M37.4 ${11.8 + br} L44.4 ${11.2 + br} L44.4 ${12.4 + br} L37.6 ${13 + br} Z' fill='${BOS.glow}'/>`
    + `<path d='M39.4 ${4.8 + br} L39.8 ${20 + br}' stroke='${L}' stroke-width='0.5' opacity='0.8'/>`
    + `<path d='M40.6 ${15 + br} l0 3.4 M42.4 ${14.8 + br} l0 3 M44 ${14.6 + br} l0 2.4' stroke='${L}' stroke-width='0.5'/>`
    + `<path d='${taper([31, 8 + Number(br)], [26, 7 + Number(br)], [22, 3], [23, -3 + 4], 4, 0.4)}' fill='url(#bh)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`
    + `<path d='${taper([42, 6.4 + Number(br)], [46, 4 + Number(br)], [50, 2], [50.6, -1 + 2.4], 3.4, 0.4)}' fill='url(#bh)' stroke='${L}' stroke-width='0.6' stroke-linejoin='round'/>`;
  // great axe grounded in front
  const axe = `<path d='M59 74 L57 10' stroke='${L}' stroke-width='3.2' stroke-linecap='round'/><path d='M59 74 L57 10' stroke='${BOS.wood}' stroke-width='1.9' stroke-linecap='round'/>`
    + `<path d='M57.4 12 C62 9 66 12 67.4 18 C66.6 24 62 27 57.8 24 Z' fill='${BOS.steel}' stroke='${L}' stroke-width='0.8' stroke-linejoin='round'/>`
    + `<path d='M63 11.6 C65.6 13.6 66.8 16 67 18.4' stroke='${BOS.steelLit}' stroke-width='0.9' fill='none'/>`
    + `<path d='M57.2 13 C53.6 13 52 16 52.6 18.6 C53 21 55 22.4 57.6 22.6 Z' fill='${BOS.steel}' stroke='${L}' stroke-width='0.7' stroke-linejoin='round'/>`
    + `<path d='M56.6 8 l0.8 -4.6 l1.4 4.4 Z' fill='${BOS.steel}' stroke='${L}' stroke-width='0.5'/>`
    + `<path d='M55.6 26 L59.4 25.6 M55.8 28 L59.6 27.6' stroke='${BOS.gold}' stroke-width='0.8'/>`;
  const nearArm = plate(`M20 ${27 + br} L28 ${25 + br} L32 37 L25 40 Z`) + plate('M25 39 L32 36.4 L44 40 L42 46.4 Z')
    + plate('M41 39 L55 37.6 L56 44.6 L42.6 47 Z') + plate('M54 36 L61.4 35.6 L62 44 L55 45 Z')
    + `<path d='M56 38.4 l5 -0.3 M56.2 41 l5 -0.3' stroke='${L}' stroke-width='0.5'/>`;
  return `<ellipse cx='36' cy='40' rx='30' ry='34' fill='${BOS.glow}' opacity='0.05'/>`
    + cloak + legs + farArm + pauldron(48, 22 + Number(br), true) + torso + head + axe + nearArm + pauldron(24, 22 + Number(br), false);
};

const KINDS = {
  rat: { defs: RAT_DEFS, frame: ratFrame, w: MOB_W, h: MOB_H },
  spider: { defs: SPIDER_DEFS, frame: spiderFrame, w: 42, h: 24 },
  kobold: { defs: KOBOLD_DEFS, frame: koboldFrame, w: 32, h: 28 },
  lurker: { defs: LURKER_DEFS, frame: lurkerFrame, w: 40, h: 22 },
  guardian: { defs: GUARDIAN_DEFS, frame: guardianFrame, w: 30, h: 32 },
  statue: { defs: STATUE_DEFS, frame: statueFrame, w: 31, h: 32 },
  ghost: { defs: GHOST_DEFS, frame: ghostFrame, w: 22, h: 32 },
  cultist: { defs: CULTIST_DEFS, frame: cultistFrame, w: 22, h: 30 },
  boss: { defs: BOSS_DEFS, frame: bossFrame, w: 35, h: 38 },
};

// Encounter icon -> sprite kind. Mobs store the encounter object itself (no table key),
// and each mob type has a distinct icon, so the icon is the stable lookup that also works
// for older saves. Mobs without an entry keep their emoji glyph.
export const MOB_KIND_BY_ICON = {
  '\u{1F400}': 'rat', // 🐀 cave_giant_rats
  '\u{1F577}\uFE0F': 'spider', // 🕷️ cave_spider_nest
  '\u{1F98E}': 'kobold', // 🦎 cave_kobolds
  '\u{1F441}\uFE0F': 'lurker', // 👁️ cave_lurker
  '\u{1F409}': 'guardian', // 🐉 cave_treasure_guardian
  '\u{1F5FF}': 'statue', // 🗿 ruin_animated_statue
  '\u{1F47B}': 'ghost', // 👻 ruin_ghost
  '\u{1F56F}\uFE0F': 'cultist', // 🕯️ ruin_cultists
};

export const mobKindFor = (mob) => {
  if (mob && mob.spriteKind) return mob.spriteKind; // debug override
  // Every boss shares one figure for now, whatever encounter it borrows its stats from.
  if (mob && mob.isBoss) return 'boss';
  const icon = mob && mob.encounter && mob.encounter.icon;
  return (icon && MOB_KIND_BY_ICON[icon]) || null;
};

const _strips = new Map();
// Walk strip for a kind: { url, frames, w, h } or null for an unknown kind.
export const mobStrip = (kind) => {
  const k = KINDS[kind];
  if (!k) return null;
  let out = _strips.get(kind);
  if (out === undefined) {
    let poses = '';
    const fw = k.w * VB;
    for (let i = 0; i < MOB_FRAMES; i++) poses += `<svg x='${i * fw}' width='${fw}' height='${k.h * VB}' viewBox='0 0 ${fw} ${k.h * VB}'>${k.frame(i)}</svg>`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${fw * MOB_FRAMES} ${k.h * VB}'>${k.defs}${poses}</svg>`;
    out = { url: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, frames: MOB_FRAMES, w: k.w, h: k.h };
    _strips.set(kind, out);
  }
  return out;
};

export const MOB_SPRITE_KINDS = Object.keys(KINDS);
