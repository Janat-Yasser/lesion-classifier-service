// Copyright (c) 2026 Janat Yasser. All rights reserved.
/*
 * Draws the pictures of the README (docs/pictures/*.svg), each for wide screens and for phones.
 *
 *     cd docs/draw && npm install && node draw.mjs
 *
 * Every number in them comes from the shipped model:
 *   - hero, journey   the example answer in the README, from the shipped model
 *   - alarm, sure     its answers on the 1,512 official test photos, from results/lesion_predictions.npz
 *                     in https://github.com/Janat-Yasser/ham10000
 *   - drift           reference_prediction_share in model/model_card.json, against a made-up mix of 500
 *                     answers, scored with app/monitoring.py
 *
 * Text is drawn as outlines (Gabarito, SIL Open Font License), so the pictures look the same everywhere. The loops
 * start on the finished picture, and readers who ask for reduced motion see only that.
 */
import fs from 'fs';
import * as fontkit from 'fontkit';

const OUT = new URL('../pictures/', import.meta.url).pathname;
const F = {};
for (const w of [500, 700, 900]) {
  F[w] = fontkit.openSync(
    new URL(`node_modules/@fontsource/gabarito/files/gabarito-latin-${w}-normal.woff2`, import.meta.url).pathname,
  );
}

// ---------- shapes ----------

// Drawing kit + panels. Runs unchanged in Node (preview) and inside Figma.
const C = {
  skin: '#FFB49A',
  skinLt: '#FFD3C0',
  skinDk: '#F29A7D',
  ink: '#3A0F16',
  milk: '#FFF4EC',
  alarm: '#FF4A30',
  blue: '#BCDDEB',
  blueDk: '#2A6484',
  ochre: '#F7C552',
  tan: '#B5633F',
  brown: '#7C3823',
  rose: '#E77F6B',
};
function rng(s) {
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f1 = (v) => (Math.round(v * 10) / 10).toString();
function blobPts(cx, cy, R, seed, wob, n) {
  const r = rng(seed),
    h = [];
  for (let k = 2; k <= 6; k++) h.push([k, ((r() - 0.5) * 2 * wob) / Math.sqrt(k - 1), r() * 6.283]);
  const p = [];
  n = n || 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283185;
    let q = 1;
    for (const [k, m, o] of h) q += m * Math.cos(k * a + o);
    p.push([cx + R * q * Math.cos(a), cy + R * q * Math.sin(a)]);
  }
  return p;
}
function smooth(p) {
  const n = p.length;
  let d = 'M' + f1(p[0][0]) + ' ' + f1(p[0][1]);
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n],
      b = p[i],
      c = p[(i + 1) % n],
      e = p[(i + 2) % n];
    d +=
      'C' +
      [
        b[0] + (c[0] - a[0]) / 6,
        b[1] + (c[1] - a[1]) / 6,
        c[0] - (e[0] - b[0]) / 6,
        c[1] - (e[1] - b[1]) / 6,
        c[0],
        c[1],
      ]
        .map(f1)
        .join(' ');
  }
  return d + 'Z';
}
const blob = (cx, cy, R, seed, wob, n) => smooth(blobPts(cx, cy, R, seed, wob, n));
function inside(p, x, y) {
  let k = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [c, d] = p[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) k = !k;
  }
  return k;
}
function network(cx, cy, R, seed, sp, inR, poly) {
  // jittered honeycomb, kept between inR and the outline
  const r = rng(seed),
    J = {},
    key = (x, y) => Math.round(x * 4) + ',' + Math.round(y * 4),
    jit = (x, y) => {
      const k = key(x, y);
      if (!J[k]) J[k] = [x + (r() - 0.5) * sp * 0.42, y + (r() - 0.5) * sp * 0.42];
      return J[k];
    };
  let d = '',
    seen = {};
  const w = ((sp * Math.sqrt(3)) / 2) * 1.1547,
    H = sp * 0.866;
  const s = sp * 0.577;
  for (let row = -Math.ceil(R / H) - 1; row <= R / H + 1; row++)
    for (let col = -Math.ceil(R / sp) - 1; col <= R / sp + 1; col++) {
      const hx = cx + (col + (row & 1 ? 0.5 : 0)) * sp,
        hy = cy + row * H * 1;
      const v = [];
      for (let i = 0; i < 6; i++) {
        const a = ((60 * i - 90) * Math.PI) / 180;
        v.push([hx + s * Math.cos(a), hy + s * Math.sin(a)]);
      }
      for (let i = 0; i < 6; i++) {
        const a = v[i],
          b = v[(i + 1) % 6],
          ka = key(...a),
          kb = key(...b),
          k = ka < kb ? ka + kb : kb + ka;
        if (seen[k]) continue;
        seen[k] = 1;
        const p = jit(...a),
          q = jit(...b),
          D = Math.hypot((p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cy);
        if (D < inR || !inside(poly, p[0], p[1]) || !inside(poly, q[0], q[1])) continue;
        d += 'M' + f1(p[0]) + ' ' + f1(p[1]) + 'L' + f1(q[0]) + ' ' + f1(q[1]);
      }
    }
  return d;
}
function arc(cx, cy, r, a0, a1) {
  const p = (a) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const s = p(a0),
    e = p(a1);
  return (
    'M' +
    f1(s[0]) +
    ' ' +
    f1(s[1]) +
    'A' +
    f1(r) +
    ' ' +
    f1(r) +
    ' 0 ' +
    (a1 - a0 > 180 ? 1 : 0) +
    ' 1 ' +
    f1(e[0]) +
    ' ' +
    f1(e[1])
  );
}
const shape = (d, fill, x) => `<path d="${d}" fill="${fill}"${x || ''}/>`,
  line = (d, st, w, x) => `<path d="${d}" fill="none" stroke="${st}" stroke-width="${w}"${x || ''}/>`,
  circle = (x, y, r, fill, e) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${fill}"${e || ''}/>`,
  group = (id, s, x) => `<g id="${id}"${x || ''}>${s}</g>`,
  rect = (x, y, w, h, r, fill, e) =>
    `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${r}" fill="${fill}"${e || ''}/>`;
const text = (name, x, y, size, weight, fill, chars, o) =>
  Object.assign({ name, x, y, size, weight, fill, chars }, o || {});
// a mole seen through the lens: even colour, a regular network, small globules, a few hairs
function mole(cx, cy, R, seed, hairs) {
  const poly = blobPts(cx, cy, R, seed, 0.085),
    q = rng(seed + 9);
  let s = '';
  s +=
    shape(smooth(blobPts(cx, cy, R * 1.1, seed, 0.09)), '#F6A98B', ' fill-opacity="0.8"') +
    shape(smooth(poly), '#C9744E') +
    shape(blob(cx + R * 0.05, cy + R * 0.03, R * 0.8, seed + 1, 0.1), '#AD5A35', ' fill-opacity="0.85"') +
    shape(blob(cx - R * 0.1, cy + R * 0.08, R * 0.56, seed + 2, 0.16), '#8E4327', ' fill-opacity="0.8"') +
    shape(blob(cx + R * 0.22, cy - R * 0.2, R * 0.3, seed + 3, 0.2), '#7E3720', ' fill-opacity="0.7"');
  s += line(
    network(cx, cy, R * 1.08, seed + 4, R * 0.15, R * 0.34, poly),
    '#5C2416',
    f1(R * 0.017),
    ' stroke-opacity="0.75" stroke-linecap="round"',
  );
  let g = '';
  for (let i = 0; i < 19; i++) {
    const a = i * 2.39996,
      d = R * 0.085 * Math.sqrt(i) * 1.02,
      x = cx - R * 0.03 + d * Math.cos(a) + (q() - 0.5) * R * 0.05,
      y = cy + R * 0.03 + d * Math.sin(a) + (q() - 0.5) * R * 0.05;
    g += shape(
      blob(x, y, R * (0.036 + q() * 0.022), seed + 20 + i, 0.16, 9),
      q() < 0.35 ? '#5C2416' : '#6E2C1A',
      ' fill-opacity="0.92"',
    );
  }
  for (let i = 0; i < 24; i++) {
    const a = q() * 6.283,
      d = R * (0.6 + q() * 0.36),
      x = cx + d * Math.cos(a),
      y = cy + d * Math.sin(a);
    if (inside(poly, x, y)) g += circle(x, y, R * (0.012 + q() * 0.02), '#4F1D15', ' fill-opacity="0.8"');
  }
  s += g;
  if (hairs)
    for (const [x0, y0, x1, y1, x2, y2] of hairs)
      s += line(
        `M${f1(cx + x0 * R)} ${f1(cy + y0 * R)}Q${f1(cx + x1 * R)} ${f1(cy + y1 * R)} ${f1(cx + x2 * R)} ${f1(cy + y2 * R)}`,
        '#6A3524',
        f1(R * 0.014),
        ' stroke-opacity="0.7" stroke-linecap="round"',
      );
  return s;
}
// the small mole that dots an i
const dot = (x, y, r, seed) =>
  shape(blob(x, y, r, seed, 0.12, 12), C.brown) +
  shape(blob(x - r * 0.12, y + r * 0.1, r * 0.6, seed + 1, 0.16, 10), '#54201A');

// ---------- photo in, seven probabilities out ----------

const HAIRS = [
  [-1.32, -0.62, -0.2, -1.0, 1.28, -0.42],
  [-1.22, 0.72, 0.1, 0.35, 1.3, 0.6],
  [0.3, -1.33, 0.62, -0.2, 0.42, 1.3],
];
function ringArcs(cx, cy, r, w, id, gap) {
  const A = 360 * 0.2383,
    B = A + 360 * 0.009;
  return group(
    id,
    group(id + '-mole', line(arc(cx, cy, r, B + gap, 360 - gap), C.ink, w)) +
      group(id + '-keratosis', line(arc(cx, cy, r, gap, A - gap), C.milk, w)) +
      group(id + '-others', line(arc(cx, cy, r, A, B), C.blueDk, w)),
  );
}
function freckles(W, H, n, seed, keep) {
  const q = rng(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = q() * W,
      y = q() * H,
      r = 1 + q() * q() * 3.1;
    if (keep(x, y))
      s +=
        r > 2.4
          ? shape(blob(x, y, r, i + 7, 0.13, 10), '#E88F70', ' fill-opacity="' + (0.45 + q() * 0.4).toFixed(2) + '"')
          : circle(x, y, r, '#EC9678', ' fill-opacity="' + (0.4 + q() * 0.45).toFixed(2) + '"');
  }
  return group('freckles', s);
}
function headline(lines, x0, base, size, ls, M, t) {
  const at = [];
  lines.forEach((s, i) => {
    t.push(text('line-' + (i + 1), x0, base[i], size, 900, C.ink, s, { ls }));
    for (let k = 0; k < s.length; k++)
      if (s[k] === 'ı')
        at.push([
          x0 + M(s.slice(0, k + 1), size, 900, ls) - M('ı', size, 900, ls) / 2 - (ls * size) / 2,
          base[i] - size * 0.705,
        ]);
  });
  return at;
}
function lens(cx, cy, rr, rw, seed) {
  const ri = rr - rw / 2 - 8;
  let tk = '';
  for (let d = 0; d < 360; d += 6) {
    const a = (d * Math.PI) / 180,
      l = d % 30 ? 4 : 7;
    tk += `M${f1(cx + (ri + 1) * Math.sin(a))} ${f1(cy - (ri + 1) * Math.cos(a))}L${f1(cx + (ri + 1 - l) * Math.sin(a))} ${f1(cy - (ri + 1 - l) * Math.cos(a))}`;
  }
  return group(
    'lens',
    circle(cx, cy, rr + rw / 2 + 7, C.skinLt) +
      circle(cx, cy, ri + 1, '#FFE4D6') +
      line(tk, C.ink, 1.4, ' stroke-opacity="0.45"') +
      group('mole', mole(cx + 2, cy + 2, ri * 0.7, seed, HAIRS)) +
      group(
        'glare',
        line(arc(cx, cy, ri - 17, -64, -26), '#FFFFFF', '7', ' stroke-opacity="0.8" stroke-linecap="round"') +
          line(arc(cx, cy, ri - 17, -17, -12), '#FFFFFF', '7', ' stroke-opacity="0.8" stroke-linecap="round"'),
      ),
  );
}
function heroPanel(M, ph) {
  const t = [];
  let a = '',
    W,
    H,
    L,
    rr,
    rw,
    at,
    k = 1,
    curve;
  const words = ['Photo ın.', 'Seven', 'probabılıtıes', 'out.'];
  if (!ph) {
    W = 880;
    H = 480;
    L = { x: 666, y: 226 };
    rr = 163;
    rw = 36;
    a += freckles(
      W,
      H,
      420,
      41,
      (x, y) =>
        !(x > 34 && x < 478 && y > 40 && y < 456) && Math.hypot(x - L.x, y - L.y) > 196 && !(x > 555 && y > 408),
    );
    a += lens(L.x, L.y, rr, rw, 33) + ringArcs(L.x, L.y, rr, rw, 'ring', 0.7);
    at = headline(words, 46, [110, 182, 254, 326], 78, -0.02, M, t);
  } else {
    k = 1.32;
    W = 640;
    H = 1130;
    L = { x: 320, y: 720 };
    rr = 220;
    rw = 50;
    a += freckles(W, H, 520, 43, (x, y) => !(y < 470) && Math.hypot(x - L.x, y - L.y) > 262 && y < 1000);
    a += lens(L.x, L.y, rr, rw, 33) + ringArcs(L.x, L.y, rr, rw, 'ring', 0.7);
    at = headline(words, 44, [126, 219, 312, 405], 101, -0.02, M, t);
  }
  const sz = ph ? 101 : 78,
    Z = at[3],
    R0 = rr + rw / 2 + 7;
  if (!ph)
    a += group(
      'pointer',
      `<circle cx="${f1(Z[0])}" cy="${f1(Z[1])}" r="17" fill="none" stroke="${C.ink}" stroke-width="3"/>` +
        line(`M${f1(Z[0] + 17)} ${f1(Z[1])}H${f1(L.x - Math.sqrt(R0 * R0 - (Z[1] - L.y) ** 2) + 1)}`, C.ink, 3),
    );
  else {
    const yy = L.y - 172;
    a += group(
      'pointer',
      `<circle cx="${f1(Z[0])}" cy="${f1(Z[1])}" r="22" fill="none" stroke="${C.ink}" stroke-width="4"/>` +
        line(
          `M${f1(Z[0] + 22)} ${f1(Z[1])}H610V${yy}H${f1(L.x + Math.sqrt(R0 * R0 - 172 * 172) - 1)}`,
          C.ink,
          4,
          ' stroke-linejoin="round"',
        ),
    );
  }
  a += group('dots', at.map(([x, y], i) => group('dot-' + (i + 1), dot(x, y, sz * 0.122, 60 + i * 5))).join(''));
  if (!ph) {
    const sx = L.x + R0 + 7;
    a += group('others-line', line(`M${f1(L.x + R0 - 7)} ${f1(L.y - 4)}H${sx}V424`, C.ink, 2));
    t.push(
      text('others', sx + 1, 440, 15, 500, C.ink, 'Five others share 1%', { anchor: 'end' }),
      text('note', sx + 1, 460, 14, 500, C.ink, 'Research demo. Not a medical device.', { anchor: 'end' }),
      text('sub-1', 48, 368, 20, 500, C.ink, 'A skin-lesion model, out of the notebook'),
      text('sub-2', 48, 393, 20, 500, C.ink, 'and into an API you can run.'),
    );
    [
      ['17 ms', 'a photo'],
      ['58', 'photos a second'],
      ['2', 'CPU cores, no GPU'],
    ].reduce((x, [n, l], i) => {
      t.push(text('stat-' + (i + 1), x, 443, 26, 900, C.ink, n));
      const w = M(n, 26, 900, 0);
      t.push(text('stat-label-' + (i + 1), x + w + 7, 443, 16, 500, C.ink, l));
      return x + w + 7 + M(l, 16, 500, 0) + 22;
    }, 48);
    curve = [
      {
        name: 'label-mole',
        cx: L.x,
        cy: L.y,
        r: rr - 6.5,
        mid: 313,
        size: 18.5,
        weight: 700,
        fill: C.milk,
        chars: 'Ordinary mole 75%',
      },
      {
        name: 'label-keratosis',
        cx: L.x,
        cy: L.y,
        r: rr - 6.5,
        mid: 43,
        size: 18.5,
        weight: 700,
        fill: C.ink,
        chars: 'Actinic keratosis 24%',
      },
    ];
  } else {
    ['A skin-lesion model, out of the', 'notebook and into an API you can run.'].forEach((s, i) =>
      t.push(text('sub-' + (i + 1), 46, 1026 + i * 36, 28, 500, C.ink, s)),
    );
    t.push(text('note', 46, 1100, 23, 500, C.ink, 'Research demo. Not a medical device.'));
    curve = [
      {
        name: 'label-mole',
        cx: L.x,
        cy: L.y,
        r: rr - 9,
        mid: 313,
        size: 26,
        weight: 700,
        fill: C.milk,
        chars: 'Ordinary mole 75%',
      },
      {
        name: 'label-keratosis',
        cx: L.x,
        cy: L.y,
        r: rr - 9,
        mid: 43,
        size: 26,
        weight: 700,
        fill: C.ink,
        chars: 'Actinic keratosis 24%',
      },
    ];
  }
  return { name: ph ? 'hero-phone' : 'hero', W, H, bg: C.skin, rad: ph ? 28 : 22, art: a, text: t, curve };
}

// ---------- what happens to one photo ----------

const STEPS = [
  ['Check', ['JPEG or PNG, up to', '5 MB. Anything else', 'gets a clear no.']],
  ['Fit', ['Resized to 224 × 224,', 'exactly like the', 'training photos.']],
  ['Look', ['EfficientNet-B0 on', 'ONNX Runtime. No', 'PyTorch, no GPU.']],
  ['Calibrate', ['The raw model says', '90% sure. Corrected,', 'it says 75%.']],
  ['Answer', ['Seven probabilities,', 'plus a separate', 'melanoma alarm.']],
];
function stepArt(i, cx, cy, r) {
  const g = r * 0.8,
    rim = circle(cx, cy, r, C.ink) + circle(cx, cy, g + 1, '#FFE4D6');
  if (i === 0) {
    const w = g * 1.3,
      h = g * 1.12;
    return (
      rim +
      `<g transform="rotate(-7 ${f1(cx)} ${f1(cy)})">` +
      rect(cx - w / 2, cy - h / 2, w, h, 5, '#FFFFFF') +
      rect(cx - w / 2 + 5, cy - h / 2 + 5, w - 10, h - 10, 3, '#FFCDB8') +
      mole(cx, cy, g * 0.4, 12) +
      '</g>' +
      circle(cx + g * 0.56, cy + g * 0.54, g * 0.3, C.ink) +
      circle(cx + g * 0.56, cy + g * 0.54, g * 0.3 - 2.5, C.ochre) +
      line(
        `M${f1(cx + g * 0.43)} ${f1(cy + g * 0.55)}L${f1(cx + g * 0.53)} ${f1(cy + g * 0.65)}L${f1(cx + g * 0.7)} ${f1(cy + g * 0.44)}`,
        C.ink,
        f1(g * 0.07),
        ' stroke-linecap="round" stroke-linejoin="round"',
      )
    );
  }
  if (i === 1) {
    const n = 11,
      c = (2 * g) / n,
      q = rng(5),
      poly = blobPts(cx, cy, g * 0.7, 33, 0.085);
    let s = circle(cx, cy, r, C.ink) + circle(cx, cy, g + 1, '#FFE4D6');
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const px = cx - g + (x + 0.5) * c,
          py = cy - g + (y + 0.5) * c,
          d = Math.hypot(px - cx, py - cy);
        if (Math.hypot(Math.abs(px - cx) + c / 2, Math.abs(py - cy) + c / 2) > g + 2) continue;
        const u = d / (g * 0.7) + (q() - 0.5) * 0.22;
        const col = !inside(poly, px, py)
          ? d < g * 0.84
            ? '#F9C3AC'
            : '#FFD8C7'
          : u > 0.8
            ? '#D98A66'
            : u > 0.55
              ? '#B9633D'
              : u > 0.3
                ? '#94492B'
                : '#6E2C1A';
        s += rect(px - c / 2 + 0.5, py - c / 2 + 0.5, c - 1, c - 1, 1.2, col);
      }
    return s;
  }
  if (i === 2) {
    let s = circle(cx, cy, r, C.ink) + circle(cx, cy, g + 1, C.milk);
    [1.16, 0.98, 0.8, 0.62, 0.44, 0.26].forEach((k, j) => {
      s += line(blob(cx + j * 0.9, cy + j * 0.7, g * 0.72 * k, 33 + j * 0, 0.085 + 0.012 * j), C.ink, j === 5 ? 3 : 2);
    });
    const q = rng(8);
    for (let k = 0; k < 11; k++) {
      const a = q() * 6.283,
        d = g * (0.2 + q() * 0.6);
      s += circle(cx + d * Math.cos(a), cy + d * Math.sin(a), 2.6, C.alarm);
    }
    return s;
  }
  if (i === 3) {
    const w = r * 0.2,
      rr = r - w / 2;
    return (
      circle(cx, cy, r, C.milk) +
      line(arc(cx, cy, rr, 0, 359.9), '#8FBFD3', w) +
      line(arc(cx, cy, rr, 0, 360 * 0.896), C.ink, w, ' stroke-opacity="0.28"') +
      line(arc(cx, cy, rr, 0, 360 * 0.7527), C.ink, w) +
      circle(cx, cy, g + 1, C.milk)
    );
  }
  const w = r * 0.2;
  return (
    circle(cx, cy, r, C.skinLt) +
    circle(cx, cy, g + 1, '#FFE4D6') +
    mole(cx, cy, g * 0.64, 33) +
    ringArcs(cx, cy, r - w / 2, w, 'mini-ring', 1.2)
  );
}
function journeyPanel(M, ph) {
  const t = [];
  let a = '',
    W,
    H;
  if (!ph) {
    W = 880;
    H = 412;
    const r = 64,
      cy = 182,
      X = (i) => 46 + r + i * ((W - 92 - 2 * r) / 4);
    for (let i = 0; i < 4; i++) {
      const x0 = X(i) + r + 8,
        x1 = X(i + 1) - r - 10;
      a += line(
        `M${f1(x0)} ${cy}H${f1(x1)}M${f1(x1 - 7)} ${cy - 7}L${f1(x1)} ${cy}L${f1(x1 - 7)} ${cy + 7}`,
        C.ink,
        3,
        ' stroke-linecap="round" stroke-linejoin="round"',
      );
    }
    STEPS.forEach(([h, l], i) => {
      a += group('step-' + (i + 1), stepArt(i, X(i), cy, r));
      const x = X(i) - r;
      t.push(text('step-title-' + (i + 1), x, 290, 25, 900, C.ink, h, { ls: -0.01 }));
      l.forEach((s, k) => t.push(text('step-' + (i + 1) + '-' + (k + 1), x, 317 + k * 21, 16, 500, C.ink, s)));
    });
    t.push(
      text('title', 46, 78, 42, 900, C.ink, 'What happens to one photo', { ls: -0.02 }),
      text('raw', X(3), cy + 9, 28, 900, C.ink, '75%', { anchor: 'middle' }),
    );
  } else {
    W = 640;
    H = 1190;
    const r = 78,
      Y = (i) => 262 + i * 194,
      cx = 46 + r;
    ['What happens', 'to one photo'].forEach((s, i) =>
      t.push(text('title-' + (i + 1), 46, 96 + i * 58, 60, 900, C.ink, s, { ls: -0.02 })),
    );
    for (let i = 0; i < 4; i++) {
      const y0 = Y(i) + r + 7,
        y1 = Y(i + 1) - r - 8;
      a += line(
        `M${cx} ${y0}V${y1}M${cx - 8} ${y1 - 8}L${cx} ${y1}L${cx + 8} ${y1 - 8}`,
        C.ink,
        4,
        ' stroke-linecap="round" stroke-linejoin="round"',
      );
    }
    STEPS.forEach(([h, l], i) => {
      a += group('step-' + (i + 1), stepArt(i, cx, Y(i), r));
      const x = cx + r + 30;
      t.push(text('step-title-' + (i + 1), x, Y(i) - 34, 36, 900, C.ink, h, { ls: -0.01 }));
      l.forEach((s, k) => t.push(text('step-' + (i + 1) + '-' + (k + 1), x, Y(i) + 4 + k * 32, 26, 500, C.ink, s)));
    });
    t.push(text('raw', cx, Y(3) + 12, 36, 900, C.ink, '75%', { anchor: 'middle' }));
  }
  return { name: ph ? 'journey-phone' : 'journey', W, H, bg: C.blue, rad: ph ? 28 : 22, art: a, text: t };
}

// ---------- the melanoma alarm ----------

const stamps = {};
function moleDot(x, y, r, k, kind) {
  const id = 'm_' + kind[0] + k + '_' + Math.round(r * 10);
  if (!stamps[id]) stamps[id] = drawMole(0, 0, r, k, kind);
  return '<use href="#' + id + '" x="' + f1(x) + '" y="' + f1(y) + '"/>';
}
function drawMole(x, y, r, k, kind) {
  if (kind === 'miss')
    return `<path d="${blob(x, y, r, k, 0.09, 10)}" fill="none" stroke="${C.skin}" stroke-width="2" stroke-opacity="0.6"/>`;
  const a = kind === 'alarm' ? C.alarm : C.skin,
    b = kind === 'alarm' ? '#B81E12' : '#D9795A';
  return shape(blob(x, y, r, k, 0.09, 10), a) + shape(blob(x - r * 0.1, y + r * 0.08, r * 0.48, k + 3, 0.16, 8), b);
}
function moleGrid(x0, y0, c, cols) {
  let n = '',
    al = '',
    mi = '';
  for (let i = 0; i < 171; i++) {
    const x = x0 + ((i % cols) + 0.5) * c,
      y = y0 + (Math.floor(i / cols) + 0.5) * c,
      k = 100 + ((i * 7) % 23);
    if (i < 117) n += moleDot(x, y, c * 0.4, k, 'named');
    else if (i < 136) al += group('alarm-' + (i - 116), moleDot(x, y, c * 0.42, k, 'alarm'));
    else mi += moleDot(x, y, c * 0.36, k, 'miss');
  }
  return group('named', n) + group('alarm', al) + group('missed', mi);
}
const KEY = [
  ['117', C.skin, ['labelled melanoma'], 'named', 104],
  ['19', C.alarm, ['labelled something else,', 'but the alarm went off'], 'alarm', 111],
  ['35', C.skinLt, ['missed by both'], 'miss', 118],
];
function alarmPanel(M, ph) {
  const t = [];
  let a = '',
    W,
    H;
  if (!ph) {
    W = 880;
    H = 500;
    const c = 27.4,
      x0 = W - 46 - 19 * c,
      y0 = 160;
    a += moleGrid(x0, y0, c, 19);
    ['The alarm catches 19 melanomas', 'that the label gets wrong.'].forEach((s, i) =>
      t.push(text('title-' + (i + 1), 46, 78 + i * 44, 42, 900, C.milk, s, { ls: -0.02 })),
    );
    [196, 276, 376].forEach((y, i) => {
      const [v, f, l, k, sd] = KEY[i];
      a += group('key-' + k, moleDot(58, y - 13, 12, sd, k));
      t.push(text('n-' + (i + 1), 82, y, 38, 900, f, v, { ls: -0.01 }));
      l.forEach((s, j) =>
        t.push(text('n-' + (i + 1) + '-label-' + (j + 1), 82, y + 23 + j * 20, 16.5, 500, C.skinLt, s)),
      );
    });
    t.push(
      text(
        'caption',
        x0 + 3,
        y0 + 9 * c + 22,
        16.5,
        500,
        C.skinLt,
        'All 171 melanomas in the official test set, one mole each.',
      ),
      text(
        'price',
        46,
        464,
        16.5,
        500,
        C.skinLt,
        'The price: it also went off for 147 of the 1,341 photos that were not melanoma.',
      ),
    );
  } else {
    W = 640;
    H = 1010;
    const c = 28.8,
      x0 = 46,
      y0 = 286;
    a += moleGrid(x0, y0, c, 19);
    ['The alarm catches', '19 melanomas that', 'the label gets wrong.'].forEach((s, i) =>
      t.push(text('title-' + (i + 1), 46, 96 + i * 58, 56, 900, C.milk, s, { ls: -0.02 })),
    );
    t.push(text('caption', 46, y0 + 9 * c + 36, 24, 500, C.skinLt, 'All 171 melanomas in the official test set'));
    [670, 752, 864].forEach((y, i) => {
      const [v, f, l, k, sd] = KEY[i];
      a += group('key-' + k, moleDot(62, y - 18, 16, sd, k));
      t.push(text('n-' + (i + 1), 96, y, 52, 900, f, v, { ls: -0.01 }));
      const w = Math.max(...KEY.map((q) => M(q[0], 52, 900, 0)));
      l.forEach((s, j) =>
        t.push(
          text(
            'n-' + (i + 1) + '-label-' + (j + 1),
            96 + w + 18,
            y - (l.length > 1 ? 22 : 7) + j * 31,
            25,
            500,
            C.skinLt,
            s,
          ),
        ),
      );
    });
    ['The price: it also went off for 147 of the', '1,341 photos that were not melanoma.'].forEach((s, i) =>
      t.push(text('price-' + (i + 1), 46, 930 + i * 31, 25, 500, C.skinLt, s)),
    );
  }
  return { name: ph ? 'alarm-phone' : 'alarm', W, H, bg: C.ink, rad: ph ? 28 : 22, art: a, text: t };
}

// ---------- calibration ----------

const BINS = [
  [54.9, 50.0, 54.9, 58.8],
  [65.6, 52.3, 65.3, 64.7],
  [75.1, 59.6, 75.4, 72.1],
  [85.9, 66.3, 85.5, 84.0],
  [98.8, 92.2, 97.6, 97.0],
]; // says, right: raw model, then calibrated
function sureChart(X0, X1, Y0, Y1, k, t) {
  const x = (v) => X0 + ((v - 50) / 50) * (X1 - X0),
    y = (v) => Y0 - ((v - 48) / 52) * (Y0 - Y1),
    fs = k > 1 ? 22 : 14.5;
  let a = '';
  a +=
    group(
      'grid',
      [50, 60, 70, 80, 90, 100]
        .map((v) =>
          line(`M${f1(X0 - 10 * k)} ${f1(y(v))}H${f1(X1 + 10 * k)}`, C.ink, 1.2 * k, ' stroke-opacity="0.16"'),
        )
        .join(''),
    ) +
    group(
      'honest',
      line(
        `M${f1(x(50))} ${f1(y(50))}L${f1(x(100))} ${f1(y(100))}`,
        C.ink,
        2.5 * k,
        ` stroke-dasharray="${2 * k} ${7 * k}" stroke-linecap="round"`,
      ),
    );
  a +=
    group(
      'lift',
      BINS.map(([s0, r0, s1, r1], i) =>
        i === 4
          ? ''
          : line(
              `M${f1(x(s0))} ${f1(y(r0) - 11 * k)}L${f1(x(s1))} ${f1(y(r1) + 12 * k)}`,
              C.ink,
              2.5 * k,
              ' stroke-opacity="0.5" stroke-linecap="round"',
            ),
      ).join(''),
    ) +
    group(
      'raw',
      BINS.map(
        ([s, r]) =>
          `<circle cx="${f1(x(s))}" cy="${f1(y(r))}" r="${9 * k}" fill="${C.ochre}" stroke="${C.ink}" stroke-width="${2.5 * k}"/>`,
      ).join(''),
    ) +
    group(
      'fixed',
      BINS.map(([, , s, r], i) =>
        group(
          'fixed-' + (i + 1),
          shape(blob(x(s), y(r), 12.5 * k, 70 + i * 3, 0.09, 12), C.brown) +
            shape(blob(x(s) - 1.5, y(r) + 1, 6.6 * k, 71 + i * 3, 0.15, 10), '#4A1A14'),
        ),
      ).join(''),
    );
  [50, 60, 70, 80, 90, 100].forEach((v) => {
    t.push(
      text('y-' + v, X0 - 20 * k, y(v) + 5 * k, fs, 500, C.ink, v + '%', { anchor: 'end' }),
      text('x-' + v, x(v), y(50) + 30 * k, fs, 500, C.ink, v + '%', { anchor: 'middle' }),
    );
  });
  t.push(
    text(
      'y-title',
      X0 - 20 * k - M0('100%', fs),
      Y1 - 22 * k,
      fs + (k > 1 ? 1 : 0.5),
      700,
      C.ink,
      'how often it is right',
    ),
    text('x-title', X1 + 10 * k, y(50) + 54 * k, fs + (k > 1 ? 1 : 0.5), 700, C.ink, 'how sure it says it is', {
      anchor: 'end',
    }),
  );
  return a;
}
let M0 = (s, z) => s.length * z * 0.55;
function sureKey(x, y, k, t) {
  const fs = k > 1 ? 25 : 17,
    g = k > 1 ? 8 : 0;
  t.push(
    text('key-1', x + g + 22 + 12 * k, y + 6 * k, fs, 700, C.ink, 'calibrated, what the API returns'),
    text('key-2', x + g + 22 + 12 * k, y + 35 * k, fs, 500, C.ink, 'raw model'),
    text('key-3', x + g + 22 + 12 * k, y + 64 * k, fs, 500, C.ink, 'exactly as sure as it should be'),
  );
  return group(
    'key',
    shape(blob(x + 12 * k, y, 11 * k, 70, 0.09, 12), C.brown) +
      shape(blob(x + 11 * k, y + 1, 5.8 * k, 71, 0.15, 10), '#4A1A14') +
      `<circle cx="${x + 12 * k}" cy="${y + 29 * k}" r="${8.5 * k}" fill="${C.ochre}" stroke="${C.ink}" stroke-width="${2.5 * k}"/>` +
      line(
        `M${x + 2 * k} ${y + 58 * k}H${x + 22 * k}`,
        C.ink,
        2.5 * k,
        ` stroke-dasharray="${2 * k} ${7 * k}" stroke-linecap="round"`,
      ),
  );
}
function surePanel(M, ph) {
  M0 = (s, z) => M(s, z, 500, 0);
  const t = [];
  let a = '',
    W,
    H;
  const ti = ['When it says 85%,', 'it is right 84%', 'of the time.'];
  if (!ph) {
    W = 880;
    H = 440;
    a += sureChart(504, 820, 352, 76, 1, t);
    ti.forEach((s, i) => t.push(text('title-' + (i + 1), 46, 84 + i * 46, 44, 900, C.ink, s, { ls: -0.02 })));
    [
      'The raw model bluffed: at 86% sure it was',
      'right only 66% of the time. One number, fitted',
      'on the validation photos, takes the bluff out.',
    ].forEach((s, i) => t.push(text('body-' + (i + 1), 47, 222 + i * 24, 17.5, 500, C.ink, s)));
    a += sureKey(46, 318, 1, t);
  } else {
    W = 640;
    H = 1120;
    ti.forEach((s, i) => t.push(text('title-' + (i + 1), 46, 100 + i * 62, 62, 900, C.ink, s, { ls: -0.02 })));
    [
      'The raw model bluffed: at 86% sure it was',
      'right only 66% of the time. One number,',
      'fitted on the validation photos, takes',
      'the bluff out.',
    ].forEach((s, i) => t.push(text('body-' + (i + 1), 47, 282 + i * 33, 26, 500, C.ink, s)));
    a += sureChart(134, 574, 868, 496, 1.6, t);
    a += sureKey(46, 996, 1.5, t);
  }
  return { name: ph ? 'sure-phone' : 'sure', W, H, bg: C.ochre, rad: ph ? 28 : 22, art: a, text: t };
}

// ---------- drift ----------

const REF = { NV: 0.6197, BKL: 0.1124, MEL: 0.127, BCC: 0.0582, AKIEC: 0.0317, DF: 0.0271, VASC: 0.0238 },
  NOW = { NV: 0.38, BKL: 0.22, MEL: 0.15, BCC: 0.08, AKIEC: 0.12, DF: 0.02, VASC: 0.03 };
const HUE = { NV: C.skin, BKL: '#D08A67', MEL: C.alarm, BCC: C.ochre, AKIEC: C.milk, DF: '#9CC9DC', VASC: '#E98FA0' },
  NAME = {
    NV: ['Ordinary mole'],
    BKL: ['Benign', 'keratosis'],
    MEL: ['Melanoma'],
    BCC: ['Basal', 'cell'],
    AKIEC: ['Actinic', 'keratosis'],
  };
function mixBar(id, x, y, w, h, mix, fs, M, t, only) {
  let s = '',
    p = x;
  const g = 4,
    ks = Object.keys(mix),
    tot = ks.reduce((a, k) => a + mix[k], 0),
    av = w - g * (ks.length - 1);
  ks.forEach((k) => {
    const q = (mix[k] / tot) * av;
    s += group(id + '-' + k, rect(p, y, q, h, Math.min(8, q / 2), HUE[k]));
    const L = [...(NAME[k] || []), Math.round(mix[k] * 100) + '%'];
    if (NAME[k] && (!only || only.includes(k)) && Math.max(...L.map((c) => M(c, fs, 700, 0))) + fs * 1.1 < q)
      L.forEach((c, i) =>
        t.push(
          text(
            id + '-' + k + '-' + (i + 1),
            p + fs * 0.62,
            y + fs * 1.5 + i * fs * 1.22,
            fs,
            i === L.length - 1 ? 900 : 700,
            C.ink,
            c,
          ),
        ),
      );
    p += q + g;
  });
  return group(id, s);
}
function dial(cx, cy, r, w, v, k, t) {
  const ang =
    v <= 0.1
      ? -90 + (v / 0.1) * 50
      : v <= 0.25
        ? -40 + ((v - 0.1) / 0.15) * 50
        : 10 + Math.min(1, (v - 0.25) / 0.25) * 80;
  t.push(
    text('dial-value', cx, cy + 54 * k, 40 * k, 900, C.milk, '0.32', { anchor: 'middle', ls: -0.01 }),
    text('dial-word', cx, cy + 78 * k, 18 * k, 700, C.alarm, 'shifted', { anchor: 'middle' }),
    text('dial-title', cx, cy - r - w / 2 - 16 * k, 16 * k, 700, C.blue, 'Drift score (PSI)', { anchor: 'middle' }),
  );
  return (
    group(
      'dial',
      line(arc(cx, cy, r, -90, -41.5), '#8EC5A4', w) +
        line(arc(cx, cy, r, -38.5, 8.5), C.ochre, w) +
        line(arc(cx, cy, r, 11.5, 90), C.alarm, w),
    ) +
    group(
      'needle',
      `<path transform="rotate(${f1(ang)} ${cx} ${cy})" d="M${cx - 5 * k} ${cy}L${cx} ${cy - r - w * 0.2}L${cx + 5 * k} ${cy}Z" fill="${C.milk}"/>` +
        circle(cx, cy, 10 * k, C.milk),
    )
  );
}
function driftPanel(M, ph) {
  const t = [];
  let a = '',
    W,
    H;
  if (!ph) {
    W = 880;
    H = 582;
    ['Nobody tells it when it', 'is wrong, so it watches', 'its own answers.'].forEach((s, i) =>
      t.push(text('title-' + (i + 1), 46, 80 + i * 45, 43, 900, C.milk, s, { ls: -0.02 })),
    );
    a += dial(730, 158, 80, 25, 0.3214, 1, t);
    t.push(text('bar-1', 46, 246, 17, 700, C.blue, 'What it answered on the test photos'));
    a += mixBar('test', 46, 260, 788, 84, REF, 15.5, M, t);
    t.push(
      text('bar-2', 46, 384, 17, 700, C.blue, 'Its last 500 answers, after the photos change (a made-up example)'),
    );
    a += mixBar('recent', 46, 398, 788, 84, NOW, 15.5, M, t);
    t.push(
      text(
        'rule',
        46,
        522,
        16.5,
        500,
        C.blue,
        'Under 0.1 is stable. Up to 0.25 is worth a look. Above that, the photos no longer look like the test set.',
      ),
      text(
        'rule-2',
        46,
        545,
        16.5,
        500,
        C.blue,
        'The two thin blocks at the end are dermatofibroma and vascular lesions.',
      ),
    );
  } else {
    W = 640;
    H = 1130;
    ['Nobody tells it', 'when it is wrong,', 'so it watches its', 'own answers.'].forEach((s, i) =>
      t.push(text('title-' + (i + 1), 46, 100 + i * 60, 60, 900, C.milk, s, { ls: -0.02 })),
    );
    t.push(text('bar-1', 46, 356, 25, 700, C.blue, 'What it answered on the test photos'));
    a += mixBar('test', 46, 374, 548, 104, REF, 25, M, t, ['NV']);
    t.push(
      text('bar-2', 46, 536, 25, 700, C.blue, 'Its last 500 answers, after the photos'),
      text('bar-3', 46, 567, 25, 700, C.blue, 'change (a made-up example)'),
    );
    a += mixBar('recent', 46, 586, 548, 104, NOW, 25, M, t, ['NV']);
    a += dial(200, 900, 112, 36, 0.3214, 1.45, t);
    ['Under 0.1', 'is stable.', 'Up to 0.25 is', 'worth a look.', 'Above that, the', 'photos have', 'changed.'].forEach(
      (s, i) =>
        t.push(text('rule-' + (i + 1), 372, 806 + i * 34 + (i > 1 ? 14 : 0) + (i > 3 ? 14 : 0), 26, 500, C.blue, s)),
    );
  }
  return { name: ph ? 'drift-phone' : 'drift', W, H, bg: '#1F4C63', rad: ph ? 28 : 22, art: a, text: t };
}

// ---------- text, animation and files ----------

const M = (s, size, w, ls) => {
  const f = F[w];
  return (f.layout(s).advanceWidth / f.unitsPerEm) * size + (ls || 0) * size * s.length;
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  n2 = (v) => (+v.toFixed(2)).toString();
// text becomes outlines, each glyph stored once
function Glyphs() {
  const defs = {};
  return {
    run(t, cls) {
      const f = F[t.weight],
        u = f.unitsPerEm,
        k = t.size / u,
        r = f.layout(t.chars);
      let w = 0;
      const ls = (t.ls || 0) * t.size;
      const pos = [];
      r.glyphs.forEach((g, i) => {
        const p = r.positions[i];
        pos.push([g, w + p.xOffset * k]);
        w += p.xAdvance * k + ls;
      });
      const x0 = t.anchor === 'end' ? t.x - w : t.anchor === 'middle' ? t.x - w / 2 : t.x;
      let s = '';
      for (const [g, x] of pos) {
        if (!g.path.commands.length) continue;
        const id = `g${t.weight / 100}_${g.id}`;
        defs[id] =
          defs[id] ||
          g.path
            .scale(1, -1)
            .toSVG()
            .replace(/(\d+)\.(\d)\d+/g, '$1.$2');
        s += `<use href="#${id}" transform="translate(${n2(x0 + x)} ${n2(t.y)}) scale(${+k.toFixed(5)})"/>`;
      }
      return `<g${cls ? ` class="${cls}"` : ''} fill="${t.fill}">${s}</g>`;
    },
    curve(c, cls) {
      const f = F[c.weight],
        k = c.size / f.unitsPerEm,
        r = f.layout(c.chars),
        tot = r.advanceWidth * k;
      let a = (c.mid * Math.PI) / 180 - tot / c.r / 2,
        s = '';
      r.glyphs.forEach((g, i) => {
        const w = r.positions[i].xAdvance * k,
          th = a + w / 2 / c.r;
        a += w / c.r;
        if (!g.path.commands.length) return;
        const id = `g${c.weight / 100}_${g.id}`;
        defs[id] =
          defs[id] ||
          g.path
            .scale(1, -1)
            .toSVG()
            .replace(/(\d+)\.(\d)\d+/g, '$1.$2');
        s += `<use href="#${id}" transform="translate(${n2(c.cx + c.r * Math.sin(th))} ${n2(c.cy - c.r * Math.cos(th))}) rotate(${n2((th * 180) / Math.PI)}) translate(${n2(-w / 2)} 0) scale(${+k.toFixed(5)})"/>`;
      });
      return `<g${cls ? ` class="${cls}"` : ''} fill="${c.fill}">${s}</g>`;
    },
    defs: () =>
      Object.entries(defs)
        .map(([id, d]) => `<path id="${id}" d="${d}"/>`)
        .join(''),
  };
}
const EASE = 'cubic-bezier(.3,.8,.3,1)';
function save(p, body, css, title, extra) {
  const g = p.g;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${p.W}" height="${p.H}" viewBox="0 0 ${p.W} ${p.H}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs><clipPath id="card"><rect width="${p.W}" height="${p.H}" rx="${p.rad}"/></clipPath>${g.defs()}${extra || ''}</defs><g clip-path="url(#card)"><rect width="${p.W}" height="${p.H}" fill="${p.bg}"/>${body}</g></svg>`;
  fs.writeFileSync(`${OUT}/${p.name}.svg`, svg);
  console.log(p.name.padEnd(14), (svg.length / 1024).toFixed(0) + ' KB');
}
const only = (p, f) => p.text.filter((t) => f(t.name)),
  draw = (p, f, cls) =>
    only(p, f)
      .map((t) => p.g.run(t, cls))
      .join('');
for (const ph of [false, true]) {
  {
    // hero: the ring draws itself, the picked mole pulses, light moves across the glass
    const p = heroPanel(M, ph);
    p.g = Glyphs();
    const len = (a, r) => ((a * Math.PI) / 180) * r,
      c = p.curve[0],
      rr = ph ? 220 : 163;
    let a = p.art;
    const dash = (id, deg, d, dur) => {
      const l = len(deg, rr) + 2;
      a = a.replace(
        `<g id="${id}"><path `,
        `<g id="${id}"><path class="sweep" style="--l:${l.toFixed(0)};animation-delay:${d}s;animation-duration:${dur}s" `,
      );
    };
    dash('ring-keratosis', 84.4, 0.25, 0.55);
    dash('ring-others', 3.2, 0.8, 0.1);
    dash('ring-mole', 269.6, 0.9, 1.15);
    const ptr = a.match(/<g id="pointer"><circle cx="([\d.]+)" cy="([\d.]+)" r="(\d+)"/);
    const track = `<circle cx="${c.cx}" cy="${c.cy}" r="${rr}" fill="none" stroke="${C.ink}" stroke-opacity=".14" stroke-width="${ph ? 50 : 36}"/>`;
    a = a
      .replace('<g id="ring">', track + '<g id="ring">')
      .replace(
        '<g id="pointer">',
        `<circle class="ping" cx="${ptr[1]}" cy="${ptr[2]}" r="${ptr[3]}" fill="none" stroke="${C.ink}" stroke-width="3"/><g id="pointer">`,
      )
      .replace('<g id="glare">', `<g id="glare" class="glare" style="transform-origin:${c.cx}px ${c.cy}px">`);
    a = a.replace(
      /<g id="dot-(\d)">/g,
      (m, i) => `<g id="dot-${i}" class="pop" style="animation-delay:${(0.1 + i * 0.12).toFixed(2)}s">`,
    );
    const css = `.sweep{stroke-dasharray:var(--l);animation:sweep 1s ${EASE} both}@keyframes sweep{from{stroke-dashoffset:var(--l)}to{stroke-dashoffset:0}}.pop{transform-box:fill-box;transform-origin:center;animation:pop .5s cubic-bezier(.3,1.7,.5,1) both}@keyframes pop{from{transform:scale(0)}to{transform:none}}.in{animation:in .6s ease-out both}@keyframes in{from{opacity:0}to{opacity:1}}.ping{opacity:0;transform-box:fill-box;transform-origin:center;animation:ping 4.5s ease-out 2.4s infinite}@keyframes ping{0%{transform:scale(1);opacity:.7}28%,100%{transform:scale(1.9);opacity:0}}.glare{animation:glare 7s ease-in-out infinite alternate}@keyframes glare{from{transform:rotate(-9deg)}to{transform:rotate(16deg)}}`;
    let body = a + draw(p, () => true);
    body +=
      p.g.curve(p.curve[1], 'in" style="animation-delay:.7s') +
      p.g.curve(p.curve[0], 'in" style="animation-delay:1.7s');
    save(
      p,
      body,
      css,
      'Photo in. Seven probabilities out. A drawn mole under a round lens. The ring around it is a real answer from the model: ordinary mole 75%, actinic keratosis 24%, five others 1%.',
    );
  }
  {
    // journey: attention walks from step to step; the over-confident part of the dial falls away
    const p = journeyPanel(M, ph);
    p.g = Glyphs();
    let a = p.art;
    a = a.replace(
      /<g id="step-(\d)">/g,
      (m, i) => `<g id="step-${i}" class="step" style="animation-delay:${((i - 1) * 1.1).toFixed(1)}s">`,
    );
    const r = ph ? 78 : 64,
      l = 2 * Math.PI * (r - r * 0.1) * 0.7527,
      l9 = 2 * Math.PI * (r - r * 0.1) * 0.896;
    const k = a.indexOf('stroke-opacity="0.28"'),
      at = a.lastIndexOf('<path', a.indexOf('<path', k));
    a =
      a.slice(0, at) +
      a
        .slice(at)
        .replace(
          /<path d="([^"]+)" fill="none" stroke="#3A0F16"/,
          (m, d) => `<path d="${d}" fill="none" stroke="#3A0F16"`,
        );
    const css = `.step{transform-box:fill-box;transform-origin:center;animation:step 7.5s ease-in-out infinite}@keyframes step{0%,16%,100%{transform:none}5%,9%{transform:scale(1.07)}}`;
    save(
      p,
      a + draw(p, () => true),
      css,
      'What happens to one photo, in five steps. Check: JPEG or PNG up to 5 MB, anything else gets a clear no. Fit: resized to 224 by 224 exactly like the training photos. Look: EfficientNet-B0 on ONNX Runtime, no PyTorch and no GPU. Calibrate: the raw model says 90% sure, corrected it says 75%. Answer: seven probabilities plus a separate melanoma alarm.',
    );
  }
  {
    // alarm: the 19 rescued moles light up one after another
    for (const k in stamps) delete stamps[k];
    const p = alarmPanel(M, ph);
    p.g = Glyphs();
    let a = p.art.replace(
      /<g id="alarm-(\d+)">/g,
      (m, i) => `<g class="ring" style="animation-delay:${(i * 0.07).toFixed(2)}s">`,
    );
    const css = `.ring{transform-box:fill-box;transform-origin:center;animation:ring 6s ease-in-out infinite}@keyframes ring{0%,14%,100%{transform:none}5%{transform:scale(1.34)}}`;
    save(
      p,
      a + draw(p, () => true),
      css,
      'The alarm catches 19 melanomas that the label gets wrong. All 171 melanomas in the official test set, drawn as one mole each: 117 were labelled melanoma, 19 were labelled something else but the alarm went off, 35 were missed by both. The price: it also went off for 147 of the 1,341 photos that were not melanoma.',
      Object.entries(stamps)
        .map(([id, m]) => `<g id="${id}">${m}</g>`)
        .join(''),
    );
  }
  {
    // sure: each mole rises from what the raw model did to where it should be
    const p = surePanel(M, ph);
    p.g = Glyphs();
    let a = p.art;
    const X0 = ph ? 134 : 504,
      X1 = ph ? 574 : 820,
      Y0 = ph ? 868 : 352,
      Y1 = ph ? 496 : 76,
      x = (v) => X0 + ((v - 50) / 50) * (X1 - X0),
      y = (v) => Y0 - ((v - 48) / 52) * (Y0 - Y1);
    a = a.replace(/<g id="fixed-(\d)">/g, (m, i) => {
      const [s0, r0, s1, r1] = BINS[i - 1];
      return `<g id="fixed-${i}" class="rise" style="--x:${(x(s0) - x(s1)).toFixed(1)}px;--y:${(y(r0) - y(r1)).toFixed(1)}px;animation-delay:${((i - 1) * 0.18).toFixed(2)}s">`;
    });
    const css = `.rise{animation:rise 9s ease-in-out infinite}@keyframes rise{0%,32%{transform:none}41%,50%{transform:translate(var(--x),var(--y))}64%,100%{transform:none}}`;
    save(
      p,
      a + draw(p, () => true),
      css,
      'When it says 85%, it is right 84% of the time. A chart of how sure the model says it is against how often it is right. Raw model: 86% sure, right 66% of the time. Calibrated: 85% sure, right 84% of the time, close to the line where the two are equal.',
    );
  }
  {
    // drift: the lower bar slides away from the test mix and the needle follows
    const p = driftPanel(M, ph);
    p.g = Glyphs();
    let a = p.art;
    const bw = ph ? 548 : 788,
      x0 = 46,
      g = 4,
      ks = Object.keys(REF),
      pos = (mix) => {
        const tot = ks.reduce((s, k) => s + mix[k], 0),
          av = bw - g * 6;
        let q = x0;
        const o = {};
        ks.forEach((k) => {
          const w = (mix[k] / tot) * av;
          o[k] = [q, w];
          q += w + g;
        });
        return o;
      },
      A = pos(REF),
      B = pos(NOW);
    ks.forEach((k) => {
      a = a.replace(
        `<g id="recent-${k}">`,
        `<g id="recent-${k}" class="seg" style="--x:${(A[k][0] - B[k][0]).toFixed(1)}px;--s:${(A[k][1] / B[k][1]).toFixed(3)}">`,
      );
    });
    const cx = ph ? 200 : 730,
      cy = ph ? 900 : 158;
    a = a.replace('<g id="needle">', `<g id="needle" class="needle" style="transform-origin:${cx}px ${cy}px">`);
    const isDial = (n) => n === 'dial-value' || n === 'dial-word',
      isIn = (n) => n.startsWith('recent-');
    const val = only(p, (n) => n === 'dial-value')[0],
      word = only(p, (n) => n === 'dial-word')[0];
    const calm =
      p.g.run({ ...val, chars: '0.01' }, 'calm') + p.g.run({ ...word, chars: 'stable', fill: '#8EC5A4' }, 'calm');
    const css = `.seg{transform-box:fill-box;transform-origin:left center;animation:seg 12s ease-in-out infinite}@keyframes seg{0%,30%{transform:none}40%,56%{transform:translateX(var(--x)) scaleX(var(--s))}74%,100%{transform:none}}.needle{animation:needle 12s ease-in-out infinite}@keyframes needle{0%,30%{transform:none}40%,56%{transform:rotate(-117.8deg)}74%,100%{transform:none}}.late{animation:late 12s linear infinite}@keyframes late{0%,30%{opacity:1}34%,72%{opacity:0}77%,100%{opacity:1}}.calm{opacity:0;animation:calm 12s linear infinite}@keyframes calm{0%,35%{opacity:0}40%,57%{opacity:1}62%,100%{opacity:0}}`;
    save(
      p,
      a + draw(p, (n) => !isDial(n) && !isIn(n)) + draw(p, (n) => isDial(n) || isIn(n), 'late') + calm,
      css,
      'Nobody tells it when it is wrong, so it watches its own answers. Two bars compare the mix of answers on the test photos (62% ordinary mole) with a made-up example of its last 500 answers after the photos change (38% ordinary mole). A dial shows the drift score, 0.32, in the zone called shifted. Under 0.1 is stable, up to 0.25 is worth a look.',
    );
  }
}
