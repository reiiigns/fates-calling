/*
 * Lucky Slots — a chrome, three-reel slot machine rendered with Three.js
 * (vendored r186, no network). Modelled on references/slot-machine-reference.jpg.
 *
 * Every texture (marquee, art glass, side panel, reel strips, base panel) is
 * painted on a canvas below, so there are no image assets to cache. The red
 * buttons under the reels are lights: each one switches on as its reel lands.
 *
 * game-modes.js calls window.fatesSlots3D.spin()/reset()/celebrate(). Until
 * this module is ready — or if WebGL is unavailable or the context is lost —
 * the CSS cabinet in index.html remains the fallback.
 */
import * as THREE from './vendor/three.module.min.js';

// ---------------------------------------------------------------------------
// Artwork copy. Change BRAND to rebrand the chips, dice, cards and reel bars.
// ---------------------------------------------------------------------------
const BRAND = 'SET';
const COPY = {
  marquee: 'LUCKY US, LUCKY YOU',
  odds: ['WE LIKE', 'YOUR ODDS.'],
  side: ['PLAY', 'BIG'],
  ribbon: 'JACKPOT',
  band: ['COMMUNITY', 'DAYS'],
  base: 'JACKPOT',
};

const DISPLAY_FONT = 'Ultra, "Rockwell Extra Bold", Rockwell, Georgia, serif';
const SLAB_FONT = '"Zilla Slab", Rockwell, Georgia, serif';

// ---------------------------------------------------------------------------
// Reel strip: 30 stops repeating [bar, feature symbol, digit] for digits 0–9.
// A centred digit has a symbol above and a bar below it, like the reference.
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;
const STOPS = 30;
const STEP = TAU / STOPS;
const FEATURES = ['cherry', 'chip', 'cherry', 'die', 'cherry', 'ace', 'cherry', 'cherry', 'chip', 'cherry'];
const LABELS = { cherry: 'cherries', chip: 'poker chip', die: 'die', ace: 'ace of spades', bar: `${BRAND} bar` };
const stopInfo = (k) => {
  const group = Math.floor(k / 3);
  const slot = k % 3;
  if (slot === 0) return { type: 'bar' };
  if (slot === 1) return { type: FEATURES[group] };
  return { type: 'digit', digit: group };
};
const digitStop = (d) => d * 3 + 2;
const stopLabel = (k) => {
  const info = stopInfo(k);
  return info.type === 'digit' ? String(info.digit) : LABELS[info.type];
};
// Idle pose matches the photo: a cherry above a 7, framed by two bars.
const IDLE_STOP = digitStop(7) - 0.5;

// ---------------------------------------------------------------------------
// Cabinet layout in metres-ish units; the cabinet is one unit wide and the
// reel windows are centred on y = 0.
// ---------------------------------------------------------------------------
const LAYOUT = {
  reel: { radius: 0.75, width: 0.222, xs: [-0.1225, 0.1025, 0.3275], winW: 0.205, winH: 0.48, winR: 0.03 },
  side: { x: -0.36, y: 0.0125, w: 0.22, h: 0.455 },
  bezel: { y0: -0.265, y1: 0.275, depth: 0.05 },
  marquee: { y0: 0.6, y1: 0.825, border: 0.03, depth: 0.06 },
  art: { y0: 0.302, y1: 0.597, border: 0.026, depth: 0.05 },
  ledge: { y0: 0.272, y1: 0.306, depth: 0.1 },
  base: { y0: -0.83, y1: -0.418, border: 0.028, depth: 0.045 },
  shelf: [[0, -0.262], [0.06, -0.262], [0.215, -0.368], [0.215, -0.398], [0, -0.414]],
  lights: [-0.36, -0.1225, 0.1025],
  coin: 0.3275,
};
const CELL_ASPECT = LAYOUT.reel.width / (LAYOUT.reel.radius * STEP);

// Framing for the front-facing camera: the whole cabinet, and a closer view
// of the reels plus the landing lights for the reveal.
const FRAME_FULL = { x0: -0.54, x1: 0.54, y0: -0.665, y1: 0.865 };
const FRAME_REELS = { x0: -0.52, x1: 0.52, y0: -0.43, y1: 0.31 };

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia?.('(pointer: fine)').matches;

// ---------------------------------------------------------------------------
// Canvas helpers
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex, amount) {
  // amount > 0 mixes toward white, < 0 toward black.
  const [r, g, b] = hexToRgb(hex);
  const t = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  const mix = (v) => Math.round(v + (t - v) * k);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

// Letter-spaced text drawn glyph by glyph (canvas letterSpacing is not
// available on every iPad Safari version).
function layoutText(ctx, text, x, spacing, align = 'center') {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (chars.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const glyphs = chars.map((ch, i) => {
    const glyph = { ch, x: cursor };
    cursor += widths[i] + spacing;
    return glyph;
  });
  return { glyphs, left: glyphs.length ? glyphs[0].x : x, right: cursor - spacing, width: total };
}

function drawSpaced(ctx, text, x, y, spacing, align, passes) {
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  const layout = layoutText(ctx, text, x, spacing, align);
  passes.forEach((pass) => {
    pass.setup?.(ctx);
    layout.glyphs.forEach(({ ch, x: gx }) => {
      if (pass.stroke) ctx.strokeText(ch, gx + (pass.dx || 0), y + (pass.dy || 0));
      else ctx.fillText(ch, gx + (pass.dx || 0), y + (pass.dy || 0));
    });
  });
  ctx.textAlign = prev;
  return layout;
}

// Largest font size (<= start) at which `text` fits in maxWidth.
function fitFont(ctx, text, weight, family, start, spacingRatio, maxWidth) {
  let size = start;
  for (let i = 0; i < 40; i += 1) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (layoutText(ctx, text, 0, size * spacingRatio).width <= maxWidth) break;
    size *= 0.95;
  }
  return size;
}

function sparkle(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    const b = a + Math.PI / 4;
    const tip = [x + Math.cos(a) * r, y + Math.sin(a) * r];
    const waist = [x + Math.cos(b) * r * 0.16, y + Math.sin(b) * r * 0.16];
    if (i === 0) ctx.moveTo(tip[0], tip[1]);
    else ctx.lineTo(tip[0], tip[1]);
    ctx.quadraticCurveTo(x + Math.cos(b) * r * 0.06, y + Math.sin(b) * r * 0.06, waist[0], waist[1]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function grain(ctx, w, h, count, alpha, dark = true) {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    ctx.globalAlpha = Math.random() * alpha;
    ctx.fillStyle = dark ? '#3b2a18' : '#ffffff';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  ctx.restore();
}

// Playing-card suits as paths so they never depend on system symbol fonts.
function spadePath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.5);
  ctx.bezierCurveTo(cx + s * 0.1, cy - s * 0.32, cx + s * 0.5, cy - s * 0.12, cx + s * 0.44, cy + s * 0.12);
  ctx.bezierCurveTo(cx + s * 0.38, cy + s * 0.32, cx + s * 0.12, cy + s * 0.32, cx + s * 0.05, cy + s * 0.15);
  ctx.quadraticCurveTo(cx + s * 0.07, cy + s * 0.38, cx + s * 0.2, cy + s * 0.5);
  ctx.lineTo(cx - s * 0.2, cy + s * 0.5);
  ctx.quadraticCurveTo(cx - s * 0.07, cy + s * 0.38, cx - s * 0.05, cy + s * 0.15);
  ctx.bezierCurveTo(cx - s * 0.12, cy + s * 0.32, cx - s * 0.38, cy + s * 0.32, cx - s * 0.44, cy + s * 0.12);
  ctx.bezierCurveTo(cx - s * 0.5, cy - s * 0.12, cx - s * 0.1, cy - s * 0.32, cx, cy - s * 0.5);
  ctx.closePath();
}

function clubPath(ctx, cx, cy, s) {
  const r = s * 0.21;
  ctx.beginPath();
  [[cx, cy - s * 0.24], [cx - s * 0.23, cy + s * 0.06], [cx + s * 0.23, cy + s * 0.06]].forEach(([x, y]) => {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
  });
  ctx.moveTo(cx - s * 0.05, cy);
  ctx.quadraticCurveTo(cx - s * 0.04, cy + s * 0.36, cx - s * 0.19, cy + s * 0.5);
  ctx.lineTo(cx + s * 0.19, cy + s * 0.5);
  ctx.quadraticCurveTo(cx + s * 0.04, cy + s * 0.36, cx + s * 0.05, cy);
  ctx.closePath();
}

function diamondPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.5);
  ctx.quadraticCurveTo(cx + s * 0.18, cy - s * 0.18, cx + s * 0.36, cy);
  ctx.quadraticCurveTo(cx + s * 0.18, cy + s * 0.18, cx, cy + s * 0.5);
  ctx.quadraticCurveTo(cx - s * 0.18, cy + s * 0.18, cx - s * 0.36, cy);
  ctx.quadraticCurveTo(cx - s * 0.18, cy - s * 0.18, cx, cy - s * 0.5);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Shared illustrated elements (chips, dice, cards, cherries, sevens)
// ---------------------------------------------------------------------------
function chipFace(ctx, cx, cy, r, base, ink = '#f2e7cf') {
  ctx.save();
  ctx.fillStyle = base;
  circle(ctx, cx, cy, r);
  ctx.fill();
  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * TAU) / 8);
    ctx.fillStyle = ink;
    ctx.fillRect(-r * 0.14, -r, r * 0.28, r * 0.26);
    ctx.restore();
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = r * 0.05;
  ctx.setLineDash([r * 0.13, r * 0.09]);
  circle(ctx, cx, cy, r * 0.68);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = ink;
  circle(ctx, cx, cy, r * 0.55);
  ctx.fill();
  ctx.fillStyle = base;
  ctx.font = `700 ${r * 0.44}px ${SLAB_FONT}`;
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, BRAND, cx, cy + r * 0.03, r * 0.04, 'center', [{}]);
  ctx.strokeStyle = 'rgba(20,8,8,.8)';
  ctx.lineWidth = r * 0.04;
  circle(ctx, cx, cy, r);
  ctx.stroke();
  ctx.restore();
}

function chipStack(ctx, cx, bottom, rx, count, base, ink) {
  const ry = rx * 0.34;
  const t = rx * 0.24;
  for (let i = 0; i < count; i += 1) {
    const jitter = Math.sin(i * 12.9898 + cx) * rx * 0.035;
    const x = cx + jitter;
    const y = bottom - i * t;
    const side = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
    side.addColorStop(0, shade(base, -0.45));
    side.addColorStop(0.28, shade(base, 0.18));
    side.addColorStop(0.62, base);
    side.addColorStop(1, shade(base, -0.55));
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.moveTo(x + rx, y - t);
    ctx.lineTo(x + rx, y);
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI, false);
    ctx.lineTo(x - rx, y - t);
    ctx.ellipse(x, y - t, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let s = 0; s < 8; s += 1) {
      const phi = (s / 8) * TAU + i * 0.35;
      const sin = Math.sin(phi);
      if (sin <= 0.05) continue;
      const sx = x + Math.cos(phi) * rx;
      const w = rx * 0.26 * sin;
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.55 + 0.45 * sin;
      ctx.fillRect(sx - w / 2, y - t - ry, w, t + ry * 2);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    ctx.strokeStyle = 'rgba(10,6,6,.85)';
    ctx.lineWidth = Math.max(1, rx * 0.035);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI, false);
    ctx.stroke();
  }
  const topY = bottom - count * t;
  ctx.save();
  ctx.translate(cx, topY);
  ctx.scale(1, ry / rx);
  chipFace(ctx, 0, 0, rx, base, ink);
  ctx.restore();
}

function pipsFor(n) {
  const a = 0.26;
  const b = 0.74;
  const m = 0.5;
  return {
    1: [[m, m]],
    2: [[a, a], [b, b]],
    3: [[a, a], [m, m], [b, b]],
    4: [[a, a], [b, a], [a, b], [b, b]],
    5: [[a, a], [b, a], [m, m], [a, b], [b, b]],
    6: [[a, a], [b, a], [a, m], [b, m], [a, b], [b, b]],
  }[n] || [];
}

function cube(ctx, x, y, s, color, { letter, front = 0, top = 0, side = 0 } = {}) {
  const dx = s * 0.3;
  const dy = -s * 0.24;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.06;
  ctx.strokeStyle = 'rgba(30,6,8,.9)';
  // Top face.
  ctx.fillStyle = shade(color, 0.28);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x + s + dx, y + dy);
  ctx.lineTo(x + s, y);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  // Side face.
  ctx.fillStyle = shade(color, -0.32);
  ctx.beginPath();
  ctx.moveTo(x + s, y);
  ctx.lineTo(x + s + dx, y + dy);
  ctx.lineTo(x + s + dx, y + s + dy);
  ctx.lineTo(x + s, y + s);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  // Front face.
  const g = ctx.createLinearGradient(x, y, x + s, y + s);
  g.addColorStop(0, shade(color, 0.12));
  g.addColorStop(1, shade(color, -0.12));
  ctx.fillStyle = g;
  rrect(ctx, x, y, s, s, s * 0.12);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#fbf3ea';
  const pip = s * 0.085;
  pipsFor(front).forEach(([u, v]) => {
    circle(ctx, x + u * s, y + v * s, pip);
    ctx.fill();
  });
  pipsFor(top).forEach(([u, v]) => {
    ctx.beginPath();
    ctx.ellipse(x + u * s + (1 - v) * dx, y + (1 - v) * dy, pip * 0.9, pip * 0.55, 0, 0, TAU);
    ctx.fill();
  });
  pipsFor(side).forEach(([u, v]) => {
    ctx.beginPath();
    ctx.ellipse(x + s + u * dx, y + u * dy + v * s, pip * 0.5, pip * 0.85, -0.5, 0, TAU);
    ctx.fill();
  });
  if (letter) {
    ctx.font = `700 ${s * 0.72}px ${SLAB_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(letter);
    const h = (m.actualBoundingBoxAscent || s * 0.5) - (m.actualBoundingBoxDescent || 0);
    ctx.fillStyle = 'rgba(60,8,12,.55)';
    ctx.fillText(letter, x + s / 2 + s * 0.03, y + s / 2 + h / 2 + s * 0.04);
    ctx.fillStyle = '#fff7ee';
    ctx.fillText(letter, x + s / 2, y + s / 2 + h / 2);
  }
  ctx.restore();
}

function card(ctx, cx, cy, w, h, rot, { rank, suit, red, label }) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = w * 0.08;
  ctx.shadowOffsetX = w * 0.03;
  ctx.shadowOffsetY = w * 0.03;
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, '#fbf7ee');
  g.addColorStop(1, '#e8dfcd');
  ctx.fillStyle = g;
  rrect(ctx, -w / 2, -h / 2, w, h, w * 0.08);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#3a332c';
  ctx.lineWidth = w * 0.02;
  ctx.stroke();
  const ink = red ? '#c4232d' : '#181515';
  ctx.fillStyle = ink;
  const paths = { spade: spadePath, club: clubPath, diamond: diamondPath };
  if (rank) {
    ctx.font = `700 ${w * 0.26}px ${SLAB_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(rank, -w * 0.33, -h * 0.3);
    paths[suit](ctx, -w * 0.33, -h * 0.2, w * 0.16);
    ctx.fill();
    ctx.save();
    ctx.rotate(Math.PI);
    ctx.fillText(rank, -w * 0.33, -h * 0.3);
    paths[suit](ctx, -w * 0.33, -h * 0.2, w * 0.16);
    ctx.fill();
    ctx.restore();
  }
  if (label) {
    ctx.font = `700 ${w * 0.22}px ${SLAB_FONT}`;
    ctx.textBaseline = 'alphabetic';
    drawSpaced(ctx, label, w * 0.1, -h * 0.3, w * 0.02, 'center', [{}]);
  }
  paths[suit](ctx, 0, h * 0.06, w * (label ? 0.6 : 0.42));
  ctx.fill();
  ctx.restore();
}

function cherries(ctx, cx, cy, s) {
  const r = s * 0.19;
  const c1 = [cx - s * 0.2, cy + s * 0.15];
  const c2 = [cx + s * 0.15, cy + s * 0.2];
  const joint = [cx + s * 0.05, cy - s * 0.3];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#47301a';
  ctx.lineWidth = s * 0.036;
  ctx.beginPath();
  ctx.moveTo(c1[0] + r * 0.15, c1[1] - r * 0.9);
  ctx.quadraticCurveTo(cx - s * 0.12, cy - s * 0.16, joint[0], joint[1]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c2[0], c2[1] - r * 0.92);
  ctx.quadraticCurveTo(cx + s * 0.16, cy - s * 0.08, joint[0], joint[1]);
  ctx.stroke();
  ctx.save();
  ctx.translate(joint[0], joint[1]);
  ctx.rotate(-0.25);
  const lg = ctx.createLinearGradient(0, -s * 0.1, 0, s * 0.08);
  lg.addColorStop(0, '#6cb653');
  lg.addColorStop(1, '#25642b');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(s * 0.15, -s * 0.16, s * 0.36, -s * 0.03);
  ctx.quadraticCurveTo(s * 0.17, s * 0.1, 0, 0);
  ctx.fill();
  ctx.strokeStyle = '#1c4a20';
  ctx.lineWidth = s * 0.012;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.03, -s * 0.005);
  ctx.quadraticCurveTo(s * 0.17, -s * 0.05, s * 0.32, -s * 0.03);
  ctx.stroke();
  ctx.restore();
  [c1, c2].forEach(([x, y]) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
    g.addColorStop(0, '#ff8273');
    g.addColorStop(0.35, '#d9222c');
    g.addColorStop(1, '#650710');
    ctx.fillStyle = g;
    circle(ctx, x, y, r);
    ctx.fill();
    ctx.strokeStyle = '#3b0408';
    ctx.lineWidth = s * 0.014;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.78)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.2, r * 0.11, -0.6, 0, TAU);
    ctx.fill();
  });
  ctx.restore();
}

// The heavy red slab-serif numerals from the reference reels.
function redNumeral(ctx, text, cx, cy, height, { outline = '#5b0c11', shadow = '#40070b', cream = 0 } = {}) {
  ctx.save();
  // Measure against the same baseline we draw with.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let size = height * 1.35;
  ctx.font = `400 ${size}px ${DISPLAY_FONT}`;
  let m = ctx.measureText(text);
  const measured = (m.actualBoundingBoxAscent || size * 0.7) + (m.actualBoundingBoxDescent || 0);
  size *= height / measured;
  ctx.font = `400 ${size}px ${DISPLAY_FONT}`;
  m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || size * 0.7;
  const desc = m.actualBoundingBoxDescent || 0;
  const base = cy + (asc - desc) / 2;
  ctx.lineJoin = 'round';
  ctx.fillStyle = shadow;
  ctx.fillText(text, cx + height * 0.035, base + height * 0.045);
  if (cream) {
    ctx.strokeStyle = '#f2e3c2';
    ctx.lineWidth = cream;
    ctx.strokeText(text, cx, base);
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = height * 0.05;
  ctx.strokeText(text, cx, base);
  const g = ctx.createLinearGradient(0, base - asc, 0, base + desc);
  g.addColorStop(0, '#ee4148');
  g.addColorStop(0.55, '#cc1f28');
  g.addColorStop(1, '#9c121a');
  ctx.fillStyle = g;
  ctx.fillText(text, cx, base);
  ctx.restore();
  return { top: base - asc, bottom: base + desc, width: m.width };
}

// ---------------------------------------------------------------------------
// Panel artwork
// ---------------------------------------------------------------------------
function glassBackground(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#151212');
  g.addColorStop(0.5, '#0c0a0a');
  g.addColorStop(1, '#070606');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, Math.round((w * h) / 900), 0.08, false);
}

function pinstripe(ctx, w, h, inset, radius, color, width, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  rrect(ctx, inset, inset, w - inset * 2, h - inset * 2, radius);
  ctx.stroke();
  ctx.restore();
}

function drawMarquee(w, h) {
  const { c, ctx } = makeCanvas(w, h);
  glassBackground(ctx, w, h);
  pinstripe(ctx, w, h, h * 0.075, h * 0.05, '#d4c094', h * 0.014);
  pinstripe(ctx, w, h, h * 0.115, h * 0.03, '#d4c094', h * 0.005, 0.5);
  const cream = '#f2e6c9';
  const cy = h * 0.5;
  const condense = 0.8;
  const centre = w * 0.415;
  const size = fitFont(ctx, COPY.marquee, 700, SLAB_FONT, h * 0.5, 0.1, (w * 0.56) / condense);
  ctx.font = `700 ${size}px ${SLAB_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(centre, 0);
  ctx.scale(condense, 1);
  const layout = drawSpaced(ctx, COPY.marquee, 0, cy + size * 0.04, size * 0.1, 'center', [
    { setup: (x) => { x.shadowColor = 'rgba(255,214,150,.5)'; x.shadowBlur = size * 0.16; x.fillStyle = cream; } },
    { setup: (x) => { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.fillStyle = cream; } },
  ]);
  ctx.restore();
  const left = centre + layout.left * condense;
  const right = centre + layout.right * condense;
  ctx.shadowColor = 'rgba(255,230,170,.7)';
  ctx.shadowBlur = h * 0.06;
  sparkle(ctx, left - h * 0.34, cy - h * 0.05, h * 0.13, cream);
  sparkle(ctx, left - h * 0.14, cy + h * 0.09, h * 0.05, cream);
  sparkle(ctx, right + h * 0.17, cy - h * 0.02, h * 0.09, cream);
  ctx.shadowColor = 'transparent';
  const oddsSize = h * 0.155;
  ctx.font = `700 ${oddsSize}px ${SLAB_FONT}`;
  ctx.fillStyle = '#d23c3c';
  ctx.textBaseline = 'alphabetic';
  const oddsX = w - h * 0.26;
  drawSpaced(ctx, COPY.odds[0], oddsX, cy - oddsSize * 0.08, oddsSize * 0.12, 'right', [{}]);
  drawSpaced(ctx, COPY.odds[1], oddsX, cy + oddsSize * 1.02, oddsSize * 0.12, 'right', [{}]);
  return c;
}

function drawArtGlass(w, h) {
  const { c, ctx } = makeCanvas(w, h);
  glassBackground(ctx, w, h);
  pinstripe(ctx, w, h, h * 0.028, h * 0.03, '#d6c398', h * 0.008, 0.9);
  pinstripe(ctx, w, h, h * 0.05, h * 0.02, '#a8333a', h * 0.004, 0.8);
  // Positions are authored in the reference photo's panel pixels (655 × 170).
  const S = w / 655;
  ctx.save();
  ctx.translate(0, (h - 170 * S) / 2);
  ctx.scale(S, S);

  // Gold coin pile behind everything else.
  const coins = [
    [222, 92, 24, -0.1], [258, 96, 24, 0.05], [296, 94, 24, 0], [330, 88, 21, 0.25],
    [238, 70, 23, -0.18], [276, 72, 24, 0.08], [314, 66, 22, 0.28], [254, 48, 22, -0.06],
    [292, 44, 22, 0.15], [326, 42, 19, 0.5], [270, 25, 21, 0.02], [304, 20, 19, 0.35],
  ];
  coins.forEach(([x, y, r, rot]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const ry = r * 0.42;
    ctx.fillStyle = '#7b5d2a';
    ctx.beginPath();
    ctx.ellipse(0, 3.5, r, ry, 0, 0, TAU);
    ctx.fill();
    const g = ctx.createRadialGradient(-r * 0.3, -ry * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#fbefc9');
    g.addColorStop(0.6, '#e2c98f');
    g.addColorStop(1, '#a98745');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#7f6330';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.74, ry * 0.74, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  });

  // Poker chip stacks, back to front.
  chipStack(ctx, 84, 130, 27, 16, '#b3262f', '#f1e6cf');
  chipStack(ctx, 177, 154, 29, 19, '#2f5f98', '#efe9dc');
  chipStack(ctx, 47, 152, 27, 13, '#3a6aa3', '#efe9dc');
  chipStack(ctx, 116, 158, 27, 8, '#c02a33', '#f1e6cf');

  // The big red seven with the brand on its bar.
  const seven = redNumeral(ctx, '7', 393, 52, 88, { cream: 7, outline: '#3d070a' });
  ctx.fillStyle = '#f5e6c4';
  ctx.font = `700 15px ${SLAB_FONT}`;
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, BRAND, 388, seven.top + 11, 1.5, 'center', [{}]);

  // Dice spelling out the brand.
  const letters = [...BRAND];
  cube(ctx, 236, 100, 54, '#e07482', { letter: letters[0], top: 3, side: 2 });
  cube(ctx, 300, 98, 57, '#c83740', { letter: letters[1], top: 5, side: 1 });
  cube(ctx, 366, 100, 56, '#cd3d45', { letter: letters[2], top: 2, side: 3 });

  // Fanned cards, then the last die in front of them.
  card(ctx, 528, 82, 82, 118, -0.3, { rank: 'A', suit: 'club' });
  card(ctx, 572, 80, 82, 118, -0.11, { rank: 'A', suit: 'diamond', red: true });
  card(ctx, 617, 84, 82, 118, 0.05, { suit: 'spade', label: BRAND });
  cube(ctx, 446, 104, 52, '#e47c8a', { front: 5, top: 4, side: 2 });
  ctx.restore();
  return c;
}

function drawSidePanel(w, h) {
  const { c, ctx } = makeCanvas(w, h);
  glassBackground(ctx, w, h);
  pinstripe(ctx, w, h, w * 0.03, w * 0.03, '#d6c398', w * 0.012, 0.9);
  pinstripe(ctx, w, h, w * 0.055, w * 0.02, '#a8333a', w * 0.006, 0.7);

  // PLAY / BIG in pink with a cream keyline.
  const size = fitFont(ctx, COPY.side[0], 400, DISPLAY_FONT, w * 0.36, 0.04, w * 0.8);
  ctx.font = `400 ${size}px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const pinkPasses = [
    { stroke: true, setup: (x) => { x.strokeStyle = '#f4e3c3'; x.lineWidth = size * 0.16; } },
    { stroke: true, setup: (x) => { x.strokeStyle = '#6b1217'; x.lineWidth = size * 0.07; } },
    { setup: (x) => { x.fillStyle = '#ee918b'; } },
  ];
  drawSpaced(ctx, COPY.side[0], w / 2, h * 0.15, size * 0.04, 'center', pinkPasses);
  drawSpaced(ctx, COPY.side[1], w / 2, h * 0.27, size * 0.04, 'center', pinkPasses);

  // JACKPOT ribbon with pointed ends.
  const ry = h * 0.36;
  const rh = h * 0.07;
  const rw = w * 0.86;
  const tip = w * 0.06;
  const ribbon = () => {
    ctx.beginPath();
    ctx.moveTo(w / 2 - rw / 2, ry);
    ctx.lineTo(w / 2 - rw / 2 + tip, ry - rh / 2);
    ctx.lineTo(w / 2 + rw / 2 - tip, ry - rh / 2);
    ctx.lineTo(w / 2 + rw / 2, ry);
    ctx.lineTo(w / 2 + rw / 2 - tip, ry + rh / 2);
    ctx.lineTo(w / 2 - rw / 2 + tip, ry + rh / 2);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ribbon();
  ctx.strokeStyle = '#120c0c';
  ctx.lineWidth = w * 0.05;
  ctx.stroke();
  ctx.fillStyle = '#c42a31';
  ctx.fill();
  ctx.strokeStyle = '#f0dfbd';
  ctx.lineWidth = w * 0.014;
  ctx.stroke();
  const ribbonSize = fitFont(ctx, COPY.ribbon, 700, SLAB_FONT, rh * 0.68, 0.1, rw * 0.66);
  ctx.font = `700 ${ribbonSize}px ${SLAB_FONT}`;
  ctx.fillStyle = '#f6e8c8';
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, COPY.ribbon, w / 2, ry + ribbonSize * 0.05, ribbonSize * 0.1, 'center', [{}]);

  // COMMUNITY DAYS on a cream band.
  const by = h * 0.425;
  const bh = h * 0.135;
  ctx.fillStyle = '#efe0bd';
  ctx.fillRect(w * 0.07, by, w * 0.86, bh);
  ctx.strokeStyle = '#7b2a24';
  ctx.lineWidth = w * 0.008;
  ctx.strokeRect(w * 0.09, by + bh * 0.07, w * 0.82, bh * 0.86);
  const bandSize = fitFont(ctx, COPY.band[0], 700, SLAB_FONT, bh * 0.4, 0.06, w * 0.74);
  ctx.font = `700 ${bandSize}px ${SLAB_FONT}`;
  ctx.fillStyle = '#2c1a14';
  ctx.textBaseline = 'middle';
  drawSpaced(ctx, COPY.band[0], w / 2, by + bh * 0.33, bandSize * 0.06, 'center', [{}]);
  drawSpaced(ctx, COPY.band[1], w / 2, by + bh * 0.71, bandSize * 0.1, 'center', [{}]);

  // A roulette-style chip and two orange dice.
  const cx = w * 0.3;
  const cy = h * 0.735;
  const r = w * 0.2;
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 ? '#c32b31' : '#f1e5cc';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, (i * TAU) / 12, ((i + 1) * TAU) / 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#141010';
  circle(ctx, cx, cy, r * 0.66);
  ctx.fill();
  ctx.strokeStyle = '#e9d8b4';
  ctx.lineWidth = r * 0.05;
  circle(ctx, cx, cy, r * 0.56);
  ctx.stroke();
  ctx.fillStyle = '#f1e2c0';
  ctx.font = `700 ${r * 0.38}px ${SLAB_FONT}`;
  drawSpaced(ctx, BRAND, cx, cy + r * 0.02, r * 0.03, 'center', [{}]);
  ctx.strokeStyle = '#0d0909';
  ctx.lineWidth = r * 0.05;
  circle(ctx, cx, cy, r);
  ctx.stroke();
  cube(ctx, w * 0.54, h * 0.66, w * 0.22, '#e98a55', { front: 3, top: 2, side: 1 });
  cube(ctx, w * 0.62, h * 0.775, w * 0.22, '#e27c48', { front: 5, top: 1, side: 2 });
  ctx.shadowColor = 'rgba(255,230,170,.7)';
  ctx.shadowBlur = w * 0.03;
  sparkle(ctx, w * 0.17, h * 0.885, w * 0.04, '#f2e6c9');
  sparkle(ctx, w * 0.84, h * 0.6, w * 0.03, '#f2e6c9');
  return c;
}

function drawBasePanel(w, h) {
  const { c, ctx } = makeCanvas(w, h);
  const g = ctx.createRadialGradient(w / 2, h * 0.35, h * 0.1, w / 2, h * 0.5, w * 0.6);
  g.addColorStop(0, '#c0262e');
  g.addColorStop(0.6, '#93161e');
  g.addColorStop(1, '#4f080d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, Math.round((w * h) / 700), 0.08);
  pinstripe(ctx, w, h, h * 0.04, h * 0.04, '#f0dcae', h * 0.012);
  pinstripe(ctx, w, h, h * 0.065, h * 0.025, '#f0dcae', h * 0.004, 0.6);
  const size = fitFont(ctx, COPY.base, 400, DISPLAY_FONT, h * 0.42, 0.05, w * 0.82);
  ctx.font = `400 ${size}px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const base = h * 0.4;
  drawSpaced(ctx, COPY.base, w / 2, base, size * 0.05, 'center', [
    { dx: size * 0.03, dy: size * 0.045, setup: (x) => { x.fillStyle = '#3c0508'; } },
    { stroke: true, setup: (x) => { x.strokeStyle = '#4b070b'; x.lineWidth = size * 0.06; } },
    { setup: (x) => {
      const fill = x.createLinearGradient(0, base - size * 0.75, 0, base);
      fill.addColorStop(0, '#fff3d6');
      fill.addColorStop(1, '#e6cf9d');
      x.fillStyle = fill;
    } },
  ]);
  ctx.shadowColor = 'rgba(255,230,170,.8)';
  ctx.shadowBlur = h * 0.03;
  [0.32, 0.5, 0.68].forEach((x, i) => sparkle(ctx, w * x, h * 0.58, h * (i === 1 ? 0.045 : 0.03), '#f6e3b8'));
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(240,220,174,.55)';
  ctx.lineWidth = h * 0.006;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.58);
  ctx.lineTo(w * 0.28, h * 0.58);
  ctx.moveTo(w * 0.72, h * 0.58);
  ctx.lineTo(w * 0.88, h * 0.58);
  ctx.stroke();
  return c;
}

function drawReelStrip(cellH) {
  const cellW = Math.round(cellH * CELL_ASPECT);
  const h = cellH * STOPS;
  const { c, ctx } = makeCanvas(cellW, h);
  ctx.fillStyle = '#f3e9d1';
  ctx.fillRect(0, 0, cellW, h);
  const edge = ctx.createLinearGradient(0, 0, cellW, 0);
  edge.addColorStop(0, 'rgba(110,80,40,.22)');
  edge.addColorStop(0.07, 'rgba(110,80,40,0)');
  edge.addColorStop(0.93, 'rgba(110,80,40,0)');
  edge.addColorStop(1, 'rgba(110,80,40,.22)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, cellW, h);
  grain(ctx, cellW, h, Math.round((cellW * h) / 260), 0.12);
  for (let k = 0; k < STOPS; k += 1) {
    const cx = cellW / 2;
    const cy = (k + 0.5) * cellH;
    const info = stopInfo(k);
    if (info.type === 'digit') {
      redNumeral(ctx, String(info.digit), cx, cy, cellH * 0.66);
    } else if (info.type === 'bar') {
      const bw = cellW * 0.9;
      const bh = cellH * 0.44;
      ctx.fillStyle = '#171313';
      rrect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, bh * 0.16);
      ctx.fill();
      ctx.strokeStyle = '#dccaa2';
      ctx.lineWidth = cellH * 0.012;
      rrect(ctx, cx - bw / 2 + bh * 0.09, cy - bh / 2 + bh * 0.09, bw - bh * 0.18, bh * 0.82, bh * 0.1);
      ctx.stroke();
      ctx.fillStyle = '#f1e4c5';
      ctx.font = `700 ${bh * 0.6}px ${SLAB_FONT}`;
      ctx.textBaseline = 'middle';
      drawSpaced(ctx, BRAND, cx, cy + bh * 0.04, bh * 0.16, 'center', [{}]);
    } else if (info.type === 'cherry') {
      cherries(ctx, cx, cy, cellH);
    } else if (info.type === 'chip') {
      chipFace(ctx, cx, cy, cellH * 0.34, '#b5252f');
    } else if (info.type === 'die') {
      cube(ctx, cx - cellH * 0.3, cy - cellH * 0.22, cellH * 0.48, '#d9606f', { letter: BRAND[0], top: 3, side: 2 });
    } else if (info.type === 'ace') {
      card(ctx, cx, cy, cellH * 0.5, cellH * 0.72, -0.12, { rank: 'A', suit: 'spade' });
    }
  }
  return c;
}

// Motion-blurred copy used while a reel turns faster than the eye can track.
function blurStrip(src) {
  const w = Math.max(64, Math.round(src.width / 2));
  const h = Math.round(src.height / 2);
  const { c, ctx } = makeCanvas(w, h);
  const samples = 14;
  const span = (h / STOPS) * 1.1;
  for (let i = 0; i < samples; i += 1) {
    const offset = (i / (samples - 1) - 0.5) * span;
    ctx.globalAlpha = 1 / (i + 1);
    [-h, 0, h].forEach((wrap) => ctx.drawImage(src, 0, offset + wrap, w, h));
  }
  ctx.globalAlpha = 1;
  return c;
}

function drawWindowShade() {
  const { c, ctx } = makeCanvas(128, 512);
  let g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(0,0,0,.78)');
  g.addColorStop(0.06, 'rgba(0,0,0,.4)');
  g.addColorStop(0.2, 'rgba(0,0,0,.06)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(0.82, 'rgba(0,0,0,.06)');
  g.addColorStop(0.94, 'rgba(0,0,0,.35)');
  g.addColorStop(1, 'rgba(0,0,0,.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 512);
  g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(0,0,0,.55)');
  g.addColorStop(0.12, 'rgba(0,0,0,0)');
  g.addColorStop(0.88, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 512);
  return c;
}

function drawGlassStreaks() {
  const { c, ctx } = makeCanvas(256, 512);
  ctx.translate(128, 256);
  ctx.rotate(-0.38);
  const band = (x, width, alpha) => {
    const g = ctx.createLinearGradient(x - width, 0, x + width, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - width, -420, width * 2, 840);
  };
  band(-70, 46, 0.2);
  band(-8, 14, 0.12);
  band(80, 26, 0.07);
  return c;
}

function drawButtonFace() {
  const w = 256;
  const h = 160;
  const { c, ctx } = makeCanvas(w, h);
  const g = ctx.createRadialGradient(w * 0.45, h * 0.4, 4, w / 2, h / 2, w * 0.6);
  g.addColorStop(0, '#d0262c');
  g.addColorStop(0.6, '#8d0f15');
  g.addColorStop(1, '#3c0306');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // A pressed, pyramid-cut lens: lit top/left facets, dark bottom/right.
  const o = [10, 10, w - 10, h - 10];
  const i = [w * 0.24, h * 0.27, w * 0.76, h * 0.73];
  const facet = (pts, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };
  facet([[o[0], o[1]], [o[2], o[1]], [i[2], i[1]], [i[0], i[1]]], 'rgba(255,150,140,.32)');
  facet([[o[0], o[1]], [i[0], i[1]], [i[0], i[3]], [o[0], o[3]]], 'rgba(255,120,110,.2)');
  facet([[o[2], o[1]], [o[2], o[3]], [i[2], i[3]], [i[2], i[1]]], 'rgba(40,0,0,.35)');
  facet([[o[0], o[3]], [i[0], i[3]], [i[2], i[3]], [o[2], o[3]]], 'rgba(30,0,0,.45)');
  const inner = ctx.createLinearGradient(0, i[1], 0, i[3]);
  inner.addColorStop(0, '#e2353a');
  inner.addColorStop(1, '#9d1219');
  ctx.fillStyle = inner;
  ctx.fillRect(i[0], i[1], i[2] - i[0], i[3] - i[1]);
  ctx.strokeStyle = 'rgba(255,190,180,.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(i[0], i[1], i[2] - i[0], i[3] - i[1]);
  return c;
}

function drawGlow(inner, outer) {
  const { c, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.3, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

// Warm, softly lit room as an HDR equirectangular map: it is what the
// chrome reflects. Bright patches are boosted well above 1.0 so the bevels
// pick up crisp highlights.
function drawEnvironment(w, h) {
  const { c, ctx } = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#15120f');
  g.addColorStop(0.3, '#2a241f');
  g.addColorStop(0.46, '#4a3f35');
  g.addColorStop(0.5, '#3a3029');
  g.addColorStop(0.56, '#1c1713');
  g.addColorStop(1, '#090706');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const X = (u) => u * w;
  const Y = (v) => v * h;
  const rect = (u0, v0, u1, v1, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(X(u0), Y(v0), X(u1) - X(u0), Y(v1) - Y(v0));
  };
  // Ceiling: linear fixtures and two softboxes (top bevels, the shelf).
  rect(0, 0.055, 1, 0.07, '#fff6e6');
  rect(0, 0.19, 1, 0.2, '#f6e8d2');
  rect(0.68, 0.13, 0.83, 0.27, '#fff4e2');
  rect(0.17, 0.24, 0.33, 0.3, '#e8d9c4');
  // Lit wall behind the camera (+z is u = 0.75): what flat chrome mirrors.
  const wall = ctx.createLinearGradient(0, Y(0.31), 0, Y(0.64));
  wall.addColorStop(0, '#b4a591');
  wall.addColorStop(0.55, '#7d6e60');
  wall.addColorStop(1, '#3c332c');
  ctx.fillStyle = wall;
  ctx.fillRect(X(0.68), Y(0.31), X(0.83) - X(0.68), Y(0.64) - Y(0.31));
  rect(0.69, 0.33, 0.735, 0.46, '#e9dac4');
  rect(0.752, 0.43, 0.772, 0.64, '#1f1a16');
  rect(0.795, 0.35, 0.81, 0.5, '#e3d5c1');
  // Windows around the horizon (vertical bevels).
  [[0.455, 0.53], [0.585, 0.625], [0.86, 0.895], [0.97, 1.0], [0.0, 0.02], [0.12, 0.155], [0.37, 0.405]].forEach(([u0, u1], i) => {
    rect(u0, 0.27, u1, 0.6, i % 2 ? '#f4e6d2' : '#fff7ea');
  });
  // Behind the machine (-z, u = 0.25): seen in up-facing surfaces.
  rect(0.2, 0.36, 0.3, 0.47, '#d9cbb8');
  // Warm floor bounce and practical bulbs for sparkle.
  rect(0, 0.51, 1, 0.56, 'rgba(110,84,60,.4)');
  ctx.fillStyle = '#fffbe9';
  [[0.15, 0.42], [0.33, 0.46], [0.63, 0.44], [0.9, 0.41], [0.94, 0.47], [0.72, 0.29]].forEach(([u, v]) => {
    circle(ctx, X(u), Y(v), 4);
    ctx.fill();
  });
  return c;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function roundedRectPath(path, w, h, r, cx = 0, cy = 0) {
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const y0 = cy - h / 2;
  const y1 = cy + h / 2;
  const rad = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4));
  path.moveTo(x0 + rad, y0);
  path.lineTo(x1 - rad, y0);
  path.absarc(x1 - rad, y0 + rad, rad, -Math.PI / 2, 0, false);
  path.lineTo(x1, y1 - rad);
  path.absarc(x1 - rad, y1 - rad, rad, 0, Math.PI / 2, false);
  path.lineTo(x0 + rad, y1);
  path.absarc(x0 + rad, y1 - rad, rad, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + rad);
  path.absarc(x0 + rad, y0 + rad, rad, Math.PI, Math.PI * 1.5, false);
  return path;
}

function roundedPolygon(path, pts, r) {
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const rad = Math.min(r, da / 2, db / 2);
    const s = [p[0] + ((a[0] - p[0]) / da) * rad, p[1] + ((a[1] - p[1]) / da) * rad];
    const e = [p[0] + ((b[0] - p[0]) / db) * rad, p[1] + ((b[1] - p[1]) / db) * rad];
    if (i === 0) path.moveTo(s[0], s[1]);
    else path.lineTo(s[0], s[1]);
    path.quadraticCurveTo(p[0], p[1], e[0], e[1]);
  });
  path.closePath();
  return path;
}

// ExtrudeGeometry is non-indexed, so computeVertexNormals would give flat
// facets. Weld coincident vertices first for smooth chrome bevels.
function smoothGeometry(geometry) {
  const pos = geometry.attributes.position;
  const lookup = new Map();
  const vertices = [];
  const index = [];
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let id = lookup.get(key);
    if (id === undefined) {
      id = vertices.length / 3;
      lookup.set(key, id);
      vertices.push(x, y, z);
    }
    index.push(id);
  }
  geometry.dispose();
  const welded = new THREE.BufferGeometry();
  welded.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  welded.setIndex(index);
  welded.computeVertexNormals();
  return welded;
}

// A rounded, bevelled slab spanning z ∈ [0, depth], with optional holes.
function slab({ w, h, r, depth, bevel = 0.008, holes = [], segments = 5 }) {
  const shape = roundedRectPath(new THREE.Shape(), w - bevel * 2, h - bevel * 2, r - bevel);
  holes.forEach((hole) => {
    shape.holes.push(roundedRectPath(new THREE.Path(), hole.w + bevel * 2, hole.h + bevel * 2, hole.r + bevel, hole.x || 0, hole.y || 0));
  });
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0005, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segments,
    curveSegments: 14,
  });
  geometry.translate(0, 0, bevel);
  return smoothGeometry(geometry);
}

function ring({ w, h, r, border, depth, bevel = 0.006 }) {
  return slab({ w, h, r, depth, bevel, holes: [{ w: w - border * 2, h: h - border * 2, r: Math.max(0.004, r - border * 0.7) }] });
}

// Profile drawn in the (z, y) plane and extruded along x, centred on x = 0.
function profileBar(points, width, radius, bevel) {
  const shape = roundedPolygon(new THREE.Shape(), points, radius);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 10,
  });
  geometry.rotateY(-Math.PI / 2);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  geometry.translate(-(box.min.x + box.max.x) / 2, 0, 0);
  return smoothGeometry(geometry);
}

// Cylinder around the x axis whose v coordinate runs around the
// circumference, so the strip's stop k faces the viewer at rotation -k·STEP.
function reelGeometry(radius, width, segments = 180) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const index = [];
  const offset = 1 - 0.5 / STOPS;
  for (let i = 0; i <= segments; i += 1) {
    const theta = (i / segments) * TAU;
    const y = Math.sin(theta);
    const z = Math.cos(theta);
    for (let side = 0; side < 2; side += 1) {
      positions.push((side - 0.5) * width, y * radius, z * radius);
      normals.push(0, y, z);
      uvs.push(side, theta / TAU + offset);
    }
  }
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Normalised travel: smooth spin-up, steady cruise, quadratic run-down.
function travelProfile(u, ua, ud) {
  const cruise = 1 - ua - ud;
  const v = 1 / (ua / 2 + cruise + ud / 3);
  if (u <= 0) return 0;
  if (u < ua) {
    const x = u / ua;
    return v * ua * (x * x * x - (x * x * x * x) / 2);
  }
  if (u < 1 - ud) return v * (ua / 2 + (u - ua));
  if (u >= 1) return 1;
  const s = (u - (1 - ud)) / ud;
  return v * (ua / 2 + cruise + (ud * (1 - Math.pow(1 - s, 3))) / 3);
}

const SETTLE_MS = 240;
const CRUISE_SPEED = 14; // radians per second, about 2.2 turns.

function randomInt(max) {
  if (window.crypto?.getRandomValues) {
    const values = new Uint32Array(1);
    window.crypto.getRandomValues(values);
    return values[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function randomSymbolStop() {
  const options = [];
  for (let k = 0; k < STOPS; k += 1) if (stopInfo(k).type !== 'digit') options.push(k);
  return options[randomInt(options.length)];
}

// ---------------------------------------------------------------------------
// The machine
// ---------------------------------------------------------------------------
const stage = document.querySelector('.game-stage[data-scene="slots"]');
const host = document.getElementById('slot3d');

let renderer = null;
let scene = null;
let camera = null;
let canvas = null;
let active = false;
let initStarted = false;
let raf = 0;
let lastFrame = 0;
let viewW = 0;
let viewH = 0;
let zoom = 0;
let zoomTarget = 0;
let zoomTau = 0.6;
let zoomOutTimer = 0;
const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
let celebrateAt = -1e9;
let spinState = null;
const reels = [];
const lights = [];
const glowPanels = [];
let reelMaterial = null;
let goldLight = null;

function buildScene() {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texture = (source, { repeatY = false } = {}) => {
    const t = new THREE.CanvasTexture(source);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    if (repeatY) t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  scene = new THREE.Scene();

  // Environment for reflections.
  const envCanvas = drawEnvironment(1024, 512);
  const pixels = envCanvas.getContext('2d').getImageData(0, 0, 1024, 512).data;
  const half = new Uint16Array(1024 * 512 * 4);
  const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const lut = new Float32Array(256).map((_, i) => toLinear(i / 255));
  for (let row = 0; row < 512; row += 1) {
    const src = (511 - row) * 1024 * 4;
    const dst = row * 1024 * 4;
    for (let x = 0; x < 1024 * 4; x += 4) {
      const r = lut[pixels[src + x]];
      const g = lut[pixels[src + x + 1]];
      const b = lut[pixels[src + x + 2]];
      const peak = Math.max(r, g, b);
      const boost = 1 + 11 * peak * peak * peak;
      half[dst + x] = THREE.DataUtils.toHalfFloat(r * boost);
      half[dst + x + 1] = THREE.DataUtils.toHalfFloat(g * boost);
      half[dst + x + 2] = THREE.DataUtils.toHalfFloat(b * boost);
      half[dst + x + 3] = 15360; // 1.0
    }
  }
  const envTexture = new THREE.DataTexture(half, 1024, 512, THREE.RGBAFormat, THREE.HalfFloatType);
  envTexture.mapping = THREE.EquirectangularReflectionMapping;
  envTexture.colorSpace = THREE.LinearSRGBColorSpace;
  envTexture.magFilter = THREE.LinearFilter;
  envTexture.minFilter = THREE.LinearFilter;
  envTexture.generateMipmaps = false;
  envTexture.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(envTexture).texture;
  envTexture.dispose();
  pmrem.dispose();

  // Materials.
  const chrome = new THREE.MeshStandardMaterial({ color: 0xf3f3f5, metalness: 1, roughness: 0.12 });
  const chromeSatin = new THREE.MeshStandardMaterial({ color: 0xe9e9ec, metalness: 1, roughness: 0.22 });
  const chromeDark = new THREE.MeshStandardMaterial({ color: 0xcfcfd4, metalness: 1, roughness: 0.3 });
  const machine = new THREE.Group();
  scene.add(machine);
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = machine) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const panelMaterial = (source, emissive, roughness = 0.2) => {
    const map = texture(source);
    const material = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: emissive, roughness, metalness: 0 });
    material.userData.baseEmissive = emissive;
    return material;
  };
  const streaks = texture(drawGlassStreaks());
  const glassMaterial = new THREE.MeshBasicMaterial({ map: streaks, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
  const glassSheen = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, envMapIntensity: 0.32, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const addGlass = (w, h, x, y, z) => {
    add(new THREE.PlaneGeometry(w, h), glassSheen, x, y, z).renderOrder = 3;
    add(new THREE.PlaneGeometry(w, h), glassMaterial, x, y, z + 0.0005).renderOrder = 4;
  };

  // Cabinet body, set back so the facade sections read as stepped chrome.
  add(slab({ w: 1.012, h: 1.69, r: 0.05, depth: 0.9, bevel: 0.022 }), chromeSatin, 0, 0, -1.0);

  // Marquee.
  {
    const m = LAYOUT.marquee;
    const h = m.y1 - m.y0;
    const y = (m.y0 + m.y1) / 2;
    add(ring({ w: 0.98, h, r: 0.04, border: m.border, depth: m.depth, bevel: 0.014 }), chrome, 0, y, 0);
    const pw = 0.98 - m.border * 2 + 0.006;
    const ph = h - m.border * 2 + 0.006;
    const material = panelMaterial(drawMarquee(2048, Math.round((2048 * ph) / pw)), 0.52);
    glowPanels.push(material);
    add(new THREE.PlaneGeometry(pw, ph), material, 0, y, 0.022);
    add(ring({ w: pw + 0.004, h: ph + 0.004, r: 0.012, border: 0.007, depth: 0.012, bevel: 0.0035 }), chromeSatin, 0, y, 0.018);
    addGlass(pw, ph, 0, y, 0.034);
  }

  // Art glass.
  {
    const a = LAYOUT.art;
    const h = a.y1 - a.y0;
    const y = (a.y0 + a.y1) / 2;
    add(ring({ w: 0.98, h, r: 0.032, border: a.border, depth: a.depth, bevel: 0.012 }), chrome, 0, y, 0);
    const pw = 0.98 - a.border * 2 + 0.006;
    const ph = h - a.border * 2 + 0.006;
    const material = panelMaterial(drawArtGlass(2048, Math.round((2048 * ph) / pw)), 0.4);
    glowPanels.push(material);
    add(new THREE.PlaneGeometry(pw, ph), material, 0, y, 0.016);
    add(ring({ w: pw + 0.004, h: ph + 0.004, r: 0.012, border: 0.007, depth: 0.012, bevel: 0.0035 }), chromeSatin, 0, y, 0.012);
    addGlass(pw, ph, 0, y, 0.028);
  }

  // Chrome ledge between the art glass and the reels.
  {
    const l = LAYOUT.ledge;
    add(profileBar([[0, l.y0], [l.depth, l.y0 + 0.004], [l.depth, l.y1 - 0.004], [0, l.y1]], 1.0, 0.012, 0.01), chrome);
  }

  // Reel bezel with three windows and the side art opening.
  const R = LAYOUT.reel;
  const side = LAYOUT.side;
  {
    const b = LAYOUT.bezel;
    const h = b.y1 - b.y0;
    const y = (b.y0 + b.y1) / 2;
    const holes = R.xs.map((x) => ({ w: R.winW, h: R.winH, r: R.winR, x, y: -y }));
    holes.push({ w: side.w, h: side.h, r: 0.02, x: side.x, y: side.y - y });
    add(slab({ w: 1.0, h, r: 0.02, depth: b.depth, bevel: 0.01, holes }), chrome, 0, y, 0);
    R.xs.forEach((x) => {
      add(ring({ w: R.winW + 0.04, h: R.winH + 0.04, r: R.winR + 0.018, border: 0.026, depth: 0.022, bevel: 0.009 }), chrome, x, 0, b.depth - 0.004);
    });
    add(ring({ w: side.w + 0.032, h: side.h + 0.032, r: 0.03, border: 0.022, depth: 0.018, bevel: 0.008 }), chrome, side.x, side.y, b.depth - 0.004);
    const sideMaterial = panelMaterial(drawSidePanel(512, Math.round((512 * side.h) / side.w)), 0.34);
    glowPanels.push(sideMaterial);
    add(new THREE.PlaneGeometry(side.w + 0.004, side.h + 0.004), sideMaterial, side.x, side.y, 0.014);
    addGlass(side.w, side.h, side.x, side.y, 0.03);
  }

  // Reels.
  {
    const maxTexture = renderer.capabilities.maxTextureSize;
    const cellH = maxTexture >= 8192 ? 260 : 132;
    const strip = drawReelStrip(cellH);
    const reelMap = texture(strip, { repeatY: true });
    const blurMap = texture(blurStrip(strip), { repeatY: true });
    reelMaterial = new THREE.MeshStandardMaterial({ map: reelMap, emissive: 0xfff3dc, emissiveMap: reelMap, emissiveIntensity: 0.2, roughness: 0.55, metalness: 0 });
    reelMaterial.userData.baseEmissive = 0.2;
    const geometry = reelGeometry(R.radius, R.width);
    const shade = texture(drawWindowShade());
    const shadeMaterial = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
    R.xs.forEach((x, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0, -0.012 - R.radius);
      machine.add(pivot);
      const drum = add(geometry, reelMaterial, 0, 0, 0, pivot);
      const blurMaterial = new THREE.MeshStandardMaterial({ map: blurMap, emissive: 0xfff3dc, emissiveMap: blurMap, emissiveIntensity: 0.2, roughness: 0.55, metalness: 0, transparent: true, opacity: 0, depthWrite: false });
      const blur = add(geometry, blurMaterial, 0, 0, 0, pivot);
      blur.scale.setScalar(1.002);
      blur.visible = false;
      add(new THREE.PlaneGeometry(R.winW, R.winH), shadeMaterial, x, 0, -0.004).renderOrder = 2;
      addGlass(R.winW, R.winH, x, 0, 0.036);
      reels.push({ index: i, pivot, drum, blur, blurMaterial, angle: -IDLE_STOP * STEP, prev: -IDLE_STOP * STEP, plan: null });
    });
  }

  // Button shelf.
  add(profileBar(LAYOUT.shelf, 1.0, 0.012, 0.012), chrome);
  const [, top, front] = LAYOUT.shelf;
  const slope = new THREE.Vector2(front[0] - top[0], front[1] - top[1]).normalize();
  const normal = { z: -slope.y, y: slope.x };
  const tilt = -Math.atan2(normal.y, normal.z);
  const mid = { z: (top[0] + front[0]) / 2 + normal.z * 0.013, y: (top[1] + front[1]) / 2 + normal.y * 0.013 };

  // Red button lamps: one per reel, lit as that reel lands.
  {
    const faceTexture = texture(drawButtonFace());
    const glowTexture = texture(drawGlow('rgba(255,40,16,1)', 'rgba(200,10,4,.45)'));
    const bezel = ring({ w: 0.162, h: 0.112, r: 0.022, border: 0.02, depth: 0.014, bevel: 0.006 });
    const body = slab({ w: 0.13, h: 0.08, r: 0.014, depth: 0.024, bevel: 0.007 });
    LAYOUT.lights.forEach((x) => {
      const group = new THREE.Group();
      group.position.set(x, mid.y, mid.z);
      group.rotation.x = tilt;
      machine.add(group);
      add(bezel, chrome, 0, 0, 0, group);
      const lens = new THREE.MeshPhysicalMaterial({ color: 0x5e070b, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xff1206, emissiveIntensity: 0 });
      add(body, lens, 0, 0, 0.002, group);
      const face = new THREE.MeshStandardMaterial({ map: faceTexture, emissive: 0xff1a08, emissiveMap: faceTexture, emissiveIntensity: 0, roughness: 0.14, metalness: 0, transparent: true, opacity: 0.92 });
      add(new THREE.PlaneGeometry(0.116, 0.068), face, 0, 0, 0.0265, group);
      const spill = new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      add(new THREE.PlaneGeometry(0.34, 0.22), spill, 0, 0, 0.0008, group).renderOrder = 5;
      const halo = new THREE.SpriteMaterial({ map: glowTexture, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const sprite = new THREE.Sprite(halo);
      sprite.position.set(0, 0, 0.05);
      sprite.scale.set(0.3, 0.22, 1);
      sprite.renderOrder = 6;
      group.add(sprite);
      const lamp = new THREE.PointLight(0xff3020, 0, 0.6, 2);
      lamp.position.set(0, 0, 0.07);
      group.add(lamp);
      lights.push({ lens, face, spill, halo, sprite, lamp, on: false, flashAt: -1e9, level: 0 });
    });
  }

  // Chrome coin cup with a dark mouth.
  {
    const group = new THREE.Group();
    group.position.set(LAYOUT.coin, mid.y, mid.z);
    group.rotation.x = tilt;
    machine.add(group);
    const cup = new THREE.Shape();
    cup.absarc(0, 0, 0.06, 0, TAU, false);
    const cupGeometry = new THREE.ExtrudeGeometry(cup, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 6, curveSegments: 48 });
    cupGeometry.translate(0, 0, 0.016);
    add(smoothGeometry(cupGeometry), chrome, 0, 0, 0, group);
    const mouth = new THREE.MeshStandardMaterial({ color: 0x070606, roughness: 0.6, metalness: 0.2 });
    add(new THREE.CircleGeometry(0.036, 48), mouth, 0, 0, 0.0525, group);
    add(ring({ w: 0.08, h: 0.08, r: 0.04, border: 0.008, depth: 0.008, bevel: 0.003 }), chromeDark, 0, 0, 0.049, group);
    const slot = new THREE.MeshStandardMaterial({ color: 0x241f1e, roughness: 0.4, metalness: 0.6 });
    add(new THREE.PlaneGeometry(0.044, 0.007), slot, 0, 0.008, 0.053, group);
  }

  // Red JACKPOT base panel.
  {
    const b = LAYOUT.base;
    const h = b.y1 - b.y0;
    const y = (b.y0 + b.y1) / 2;
    add(ring({ w: 0.98, h, r: 0.032, border: b.border, depth: b.depth, bevel: 0.012 }), chrome, 0, y, 0);
    const pw = 0.98 - b.border * 2 + 0.006;
    const ph = h - b.border * 2 + 0.006;
    const material = panelMaterial(drawBasePanel(2048, Math.round((2048 * ph) / pw)), 0.24, 0.35);
    add(new THREE.PlaneGeometry(pw, ph), material, 0, y, 0.016);
    addGlass(pw, ph, 0, y, 0.026);
  }

  // Lighting: the environment does most of the work; a warm key light from
  // the upper left gives the painted panels and reels some modelling.
  const key = new THREE.DirectionalLight(0xfff1dd, 1.5);
  key.position.set(-1.4, 2.4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe7ff, 0.35);
  fill.position.set(2, 0.3, 2);
  scene.add(fill);
  goldLight = new THREE.PointLight(0xffc36a, 0, 1.6, 2);
  goldLight.position.set(0.05, 0.1, 0.55);
  scene.add(goldLight);

  camera = new THREE.PerspectiveCamera(28, 1, 0.05, 30);
  applyReelAngles();
}

function applyReelAngles() {
  reels.forEach((reel) => {
    reel.pivot.rotation.x = reel.angle;
  });
}

// ---------------------------------------------------------------------------
// Camera framing (front-facing: the camera only ever translates)
// ---------------------------------------------------------------------------
function framingFor(region) {
  const aspect = viewW / Math.max(1, viewH);
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const needH = Math.max(region.y1 - region.y0, (region.x1 - region.x0) / aspect);
  const distance = needH / 2 / Math.tan(halfFov);
  return { x: (region.x0 + region.x1) / 2, y: (region.y0 + region.y1) / 2, z: 0.07 + distance };
}

function updateCamera() {
  const full = framingFor(FRAME_FULL);
  const near = framingFor(FRAME_REELS);
  const t = easeInOutCubic(Math.min(1, Math.max(0, zoom)));
  camera.position.set(
    full.x + (near.x - full.x) * t + parallax.x * 0.035,
    full.y + (near.y - full.y) * t + parallax.y * 0.025,
    full.z + (near.z - full.z) * t,
  );
  camera.rotation.set(0, 0, 0);
}

function resize() {
  if (!renderer || !host) return;
  const rect = host.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (!w || !h) return;
  if (w === viewW && h === viewH) return;
  viewW = w;
  viewH = h;
  // Cap the drawing buffer near 4.5 megapixels to keep spins at full frame rate.
  const budget = Math.sqrt(4.5e6 / (w * h));
  renderer.setPixelRatio(Math.max(1, Math.min(window.devicePixelRatio || 1, 2, budget)));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // setSize clears the drawing buffer; repaint now so a resize never flashes.
  updateCamera();
  if (visible()) renderer.render(scene, camera);
  requestFrame();
}

// ---------------------------------------------------------------------------
// Frame loop (renders only while something is moving)
// ---------------------------------------------------------------------------
function visible() {
  return active && stage && !stage.hidden && document.visibilityState !== 'hidden' && viewW > 0 && viewH > 0;
}

function requestFrame() {
  if (!raf && renderer) raf = requestAnimationFrame(frame);
}

function frame(now) {
  raf = 0;
  if (!scene || !reelMaterial) return;
  const dt = lastFrame ? Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000)) : 1 / 60;
  lastFrame = now;
  let busy = false;
  if (spinState) busy = updateSpin(now, dt) || busy;
  busy = updateLights(now) || busy;
  // Camera zoom and pointer parallax.
  const k = 1 - Math.exp(-dt / zoomTau);
  zoom += (zoomTarget - zoom) * k;
  if (Math.abs(zoomTarget - zoom) > 0.0005) busy = true;
  else zoom = zoomTarget;
  const p = 1 - Math.exp(-dt / 0.22);
  parallax.x += (parallax.tx - parallax.x) * p;
  parallax.y += (parallax.ty - parallax.y) * p;
  if (Math.abs(parallax.tx - parallax.x) + Math.abs(parallax.ty - parallax.y) > 0.0005) busy = true;
  // Panel back-lighting pulses after a win.
  const since = now - celebrateAt;
  const pulse = since < 1800 ? Math.pow(Math.max(0, Math.sin((since / 1800) * Math.PI * 3)), 2) * (1 - since / 1800) : 0;
  if (since < 1800) busy = true;
  glowPanels.forEach((material) => { material.emissiveIntensity = material.userData.baseEmissive * (1 + pulse * 1.3); });
  reelMaterial.emissiveIntensity = reelMaterial.userData.baseEmissive * (1 + pulse * 0.45);
  reels.forEach((reel) => { reel.blurMaterial.emissiveIntensity = reelMaterial.emissiveIntensity; });
  goldLight.intensity = pulse * 0.9;
  updateCamera();
  if (visible()) renderer.render(scene, camera);
  if (busy) requestFrame();
  else lastFrame = 0;
}

function updateLights(now) {
  let busy = false;
  const since = now - celebrateAt;
  const blinking = since >= 0 && since < 1300;
  lights.forEach((light, i) => {
    let target = 0;
    if (light.on) {
      const flash = Math.exp(-(now - light.flashAt) / 170);
      target = 1 + flash * 1.4;
      if (flash > 0.01) busy = true;
      if (blinking) {
        const phase = (since / 260 + i * 0.18) % 1;
        target *= phase < 0.55 ? 1.25 : 0.3;
        busy = true;
      }
    }
    // Lamps warm up quickly and cool a little slower, like bulbs.
    const rate = target > light.level ? 0.55 : 0.25;
    light.level += (target - light.level) * rate;
    if (Math.abs(target - light.level) > 0.002) busy = true;
    else light.level = target;
    const v = light.level;
    light.lens.emissiveIntensity = v * 0.55;
    light.face.emissiveIntensity = v * 0.62;
    light.spill.opacity = Math.min(1, v * 0.7);
    light.halo.opacity = Math.min(1, v * 0.55);
    light.sprite.scale.set(0.3 + v * 0.06, 0.22 + v * 0.04, 1);
    light.lamp.intensity = v * 0.14;
  });
  return busy;
}

function setLight(i, on, now = performance.now()) {
  const light = lights[i];
  if (!light) return;
  light.on = on;
  if (on) light.flashAt = now;
  requestFrame();
}

function updateSpin(now, dt) {
  const state = spinState;
  const settleNow = state.settleRequested?.();
  let allDone = true;
  reels.forEach((reel, i) => {
    const plan = reel.plan;
    if (!plan || plan.done) return;
    if (!plan.landed && (settleNow || now >= plan.t1)) {
      plan.landed = true;
      plan.landedAt = now;
      if (settleNow || plan.overshoot === 0) plan.done = true;
      setLight(i, true, now);
      state.onReelStop?.(i, state.labels[i]);
    }
    if (!plan.landed) {
      if (now > plan.t0) {
        const u = (now - plan.t0) / (plan.t1 - plan.t0);
        const windup = -0.3 * STEP * Math.sin(Math.PI * Math.min(1, u / plan.uw));
        reel.angle = plan.a0 + (plan.a1 + plan.overshoot - plan.a0) * travelProfile(u, plan.ua, plan.ud) + (u < plan.uw ? windup : 0);
      }
      allDone = false;
    } else if (!plan.done) {
      const s = (now - plan.landedAt) / SETTLE_MS;
      if (s >= 1 || settleNow) {
        plan.done = true;
      } else {
        reel.angle = plan.a1 + plan.overshoot * (1 - easeInOutCubic(s)) - plan.overshoot * 0.12 * Math.sin(s * Math.PI) * (1 - s);
        allDone = false;
      }
    }
    if (plan.done) reel.angle = plan.a1;
  });
  // Motion blur from angular speed.
  reels.forEach((reel) => {
    const speed = Math.abs(reel.angle - reel.prev) / dt / STEP; // stops per second
    reel.prev = reel.angle;
    const amount = smoothstep(7, 18, speed);
    reel.blur.visible = amount > 0.01;
    reel.blurMaterial.opacity = amount;
  });
  applyReelAngles();
  if (allDone) {
    reels.forEach((reel) => {
      reel.angle = ((reel.angle % TAU) + TAU) % TAU;
      reel.prev = reel.angle;
      reel.blur.visible = false;
      reel.plan = null;
    });
    applyReelAngles();
    host?.setAttribute('aria-label', `Slot machine reels show ${state.labels.join(', ')}`);
    spinState = null;
    state.resolve(state.labels);
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Public API used by game-modes.js
// ---------------------------------------------------------------------------
function spin({ faces, duration = 3600, onReelStop, settleRequested } = {}) {
  if (!active) return Promise.resolve(null);
  window.clearTimeout(zoomOutTimer);
  const now = performance.now();
  const targets = faces.map((face) => (face === null || face === undefined ? randomSymbolStop() : digitStop(Number(face))));
  const labels = targets.map(stopLabel);
  lights.forEach((_, i) => setLight(i, false, now));
  host?.setAttribute('aria-label', 'Slot machine reels spinning');
  const instant = reducedMotion || duration < 450;
  const fractions = [0.7, 0.84, 0.98];
  return new Promise((resolve) => {
    reels.forEach((reel, i) => {
      const t0 = now + (instant ? 0 : i * 70);
      const t1 = instant ? now : now + duration * fractions[i];
      const length = Math.max(1, t1 - t0);
      const ua = Math.min(0.3, 320 / length);
      const ud = Math.min(0.45, 560 / length);
      const uw = Math.min(0.12, 150 / length);
      const efficiency = ua / 2 + (1 - ua - ud) + ud / 3;
      const travel = instant ? 0 : Math.max(TAU, CRUISE_SPEED * (length / 1000) * efficiency);
      const base = -targets[i] * STEP;
      const a0 = reel.angle;
      const a1 = base + TAU * Math.ceil((a0 + travel - base) / TAU - 1e-6);
      reel.prev = a0;
      reel.plan = { t0, t1, ua, ud, uw, a0, a1, overshoot: instant ? 0 : 0.26 * STEP, landed: false, done: false };
    });
    spinState = { labels, onReelStop, settleRequested, resolve };
    if (!instant) {
      zoomTau = Math.max(0.35, (duration / 1000) * 0.28);
      zoomTarget = 1;
    }
    requestFrame();
  });
}

function reset() {
  window.clearTimeout(zoomOutTimer);
  celebrateAt = -1e9;
  lights.forEach((_, i) => setLight(i, false));
  if (!spinState) {
    reels.forEach((reel) => {
      reel.angle = -IDLE_STOP * STEP;
      reel.prev = reel.angle;
      reel.plan = null;
      reel.blur.visible = false;
    });
    if (reels.length) applyReelAngles();
  }
  zoomTau = 0.5;
  zoomTarget = 0;
  host?.setAttribute('aria-label', 'Chrome slot machine with three reels, ready to spin');
  requestFrame();
}

function celebrate() {
  if (!active) return;
  celebrateAt = reducedMotion ? -1e9 : performance.now();
  window.clearTimeout(zoomOutTimer);
  zoomOutTimer = window.setTimeout(() => {
    zoomTau = 0.65;
    zoomTarget = 0;
    requestFrame();
  }, 4200);
  requestFrame();
}

// ---------------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------------
function webglAvailable() {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch {
    return false;
  }
}

async function loadFonts() {
  if (!('FontFace' in window) || !document.fonts) return;
  const faces = [
    ['Ultra', './fonts/ultra-latin-400-normal.woff2', '400'],
    ['Zilla Slab', './fonts/zilla-slab-latin-600-normal.woff2', '600'],
    ['Zilla Slab', './fonts/zilla-slab-latin-700-normal.woff2', '700'],
  ];
  const loads = faces.map(async ([family, url, weight]) => {
    const face = new FontFace(family, `url(${url}) format("woff2")`, { weight });
    document.fonts.add(await face.load());
  });
  await Promise.race([Promise.allSettled(loads), new Promise((resolve) => setTimeout(resolve, 4000))]);
}

function activate() {
  // Never swap renderers in the middle of a CSS reel spin.
  if (document.getElementById('slotMachine')?.classList.contains('pulling')) {
    window.setTimeout(activate, 250);
    return;
  }
  active = true;
  stage.classList.add('slots-3d');
  host.classList.add('is-ready');
  reset();
  resize();
  requestFrame();
}

function deactivate(reason) {
  if (reason) console.warn('Lucky Slots 3D unavailable; using CSS reels.', reason);
  active = false;
  stage?.classList.remove('slots-3d');
  host?.classList.remove('is-ready');
  if (spinState) {
    const pending = spinState;
    spinState = null;
    pending.resolve(null);
  }
}

async function init() {
  if (initStarted || !stage || !host) return;
  initStarted = true;
  if (!webglAvailable()) return;
  try {
    await loadFonts();
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    buildScene();
    host.appendChild(canvas);
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      deactivate('WebGL context lost');
    });
    new ResizeObserver(() => resize()).observe(host);
    new MutationObserver(() => {
      if (!stage.hidden) {
        viewW = 0;
        resize();
        requestFrame();
      }
    }).observe(stage, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', () => requestFrame());
    if (finePointer && !reducedMotion) {
      host.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const rect = host.getBoundingClientRect();
        parallax.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        parallax.ty = -((event.clientY - rect.top) / rect.height - 0.5) * 2;
        requestFrame();
      });
      host.addEventListener('pointerleave', () => {
        parallax.tx = 0;
        parallax.ty = 0;
        requestFrame();
      });
    }
    updateCamera();
    renderer.compile(scene, camera);
    activate();
  } catch (error) {
    deactivate(error);
  }
}

window.fatesSlots3D = {
  isActive: () => active,
  spin,
  reset,
  celebrate,
};

// Build as soon as the slots scene opens, otherwise when the page is idle.
if (stage && host) {
  const startWhenShown = new MutationObserver(() => {
    if (!stage.hidden) {
      startWhenShown.disconnect();
      init();
    }
  });
  startWhenShown.observe(stage, { attributes: true, attributeFilter: ['hidden'] });
  if (!stage.hidden) init();
  const idle = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 1200));
  idle(() => init(), { timeout: 2500 });
}
