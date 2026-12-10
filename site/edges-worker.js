'use strict';
const EXTENT = 8192;
const FLAT = (3 * Math.PI) / 180, CREASE = (24 * Math.PI) / 180, CURVE = (44 * Math.PI) / 180, TAU = 2 * Math.PI, EPS = 1e-9;
const STRIDE = 9;

let buf, view, pos;
const text = new TextDecoder();

function varint() {
  let b = buf[pos++], r = b & 0x7f;
  if (b < 0x80) return r;
  b = buf[pos++]; r |= (b & 0x7f) << 7;
  if (b < 0x80) return r;
  b = buf[pos++]; r |= (b & 0x7f) << 14;
  if (b < 0x80) return r;
  b = buf[pos++]; r |= (b & 0x7f) << 21;
  if (b < 0x80) return r;
  let m = 268435456;
  do { b = buf[pos++]; r += (b & 0x7f) * m; m *= 128; } while (b >= 0x80);
  return r;
}
function skip(wire) {
  if (wire === 0) varint();
  else if (wire === 1) pos += 8;
  else if (wire === 2) pos += varint();
  else if (wire === 5) pos += 4;
  else throw new Error(`unknown wire type ${wire}`);
}
function string() {
  const n = varint(), s = text.decode(buf.subarray(pos, pos + n));
  pos += n;
  return s;
}
function value(end) {
  let v = null;
  while (pos < end) {
    const tag = varint(), field = tag >>> 3, wire = tag & 7;
    if (field === 1 && wire === 2) v = string();
    else if (field === 2 && wire === 5) { v = view.getFloat32(pos, true); pos += 4; }
    else if (field === 3 && wire === 1) { v = view.getFloat64(pos, true); pos += 8; }
    else if (field === 4 && wire === 0) { v = varint(); if (v >= 2 ** 63) v -= 2 ** 64; }
    else if (field === 5 && wire === 0) v = varint();
    else if (field === 6 && wire === 0) { const z = varint(); v = z % 2 ? -(z + 1) / 2 : z / 2; }
    else if (field === 7 && wire === 0) v = varint() !== 0;
    else skip(wire);
  }
  return v;
}
let NAMES = ['building', 'render_height', 'render_min_height'];
function layer(end) {
  const features = [], keys = [], values = [];
  let name = null, extent = 4096;
  while (pos < end) {
    const tag = varint(), field = tag >>> 3, wire = tag & 7;
    if (field === 1 && wire === 2) { name = string(); if (name !== NAMES[0]) return null; }
    else if (field === 2 && wire === 2) { const n = varint(); features.push(pos, pos + n); pos += n; }
    else if (field === 3 && wire === 2) keys.push(string());
    else if (field === 4 && wire === 2) { const n = varint(); values.push(value(pos + n)); }
    else if (field === 5 && wire === 0) extent = varint();
    else skip(wire);
  }
  return name === NAMES[0] ? { features, keys, values, extent } : null;
}

function read(bytes) {
  buf = bytes;
  view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  pos = 0;
  let found = null;
  while (pos < buf.length && !found) {
    const tag = varint();
    if (tag === 0x1a) { const n = varint(), end = pos + n; found = layer(end); pos = end; }
    else skip(tag & 7);
  }
  const X = [], Y = [], ring = [], rings = [], tops = [], bots = [], sides = [], widths = [];
  if (!found) return { X, Y, ring, rings, tops, bots, sides, widths };
  const { features, keys, values, extent } = found;
  const kTop = keys.indexOf(NAMES[1]), kBot = keys.indexOf(NAMES[2]), kHide = keys.indexOf('hide_3d');
  const scale = EXTENT / extent;
  const at = v => Math.min(16383, Math.max(-16384, Math.round(v * scale)));
  for (let f = 0; f < features.length; f += 2) {
    pos = features[f];
    const end = features[f + 1];
    let type = 0, tags = -1, tagsEnd = -1, geom = -1, geomEnd = -1;
    while (pos < end) {
      const tag = varint(), field = tag >>> 3, wire = tag & 7;
      if (field === 2 && wire === 2) { const n = varint(); tags = pos; tagsEnd = pos += n; }
      else if (field === 3 && wire === 0) type = varint();
      else if (field === 4 && wire === 2) { const n = varint(); geom = pos; geomEnd = pos += n; }
      else skip(wire);
    }
    if (type !== 3 || geom < 0) continue;
    let top = 6, bot = 0, hide = false;
    for (pos = tags; tags >= 0 && pos < tagsEnd;) {
      const k = varint(), v = values[varint()];
      if (k === kTop && typeof v === 'number') top = v;
      else if (k === kBot && typeof v === 'number') bot = v;
      else if (k === kHide) hide = v === true;
    }
    top = Math.max(0, top);
    bot = Math.max(0, bot);
    if (hide || top <= bot) continue;
    const fid = tops.length;
    let side = 0, solid = 0, perimeter = 0, x = 0, y = 0, cmd = 0, count = 0, start = -1;
    const close = () => {
      if (start < 0) return;
      let n = X.length - start;
      while (n > 1 && X[start + n - 1] === X[start] && Y[start + n - 1] === Y[start]) { X.pop(); Y.pop(); n--; }
      let area = 0, length = 0;
      for (let i = 0; i < n; i++) {
        const j = i + 1 < n ? i + 1 : 0;
        area += X[start + i] * Y[start + j] - X[start + j] * Y[start + i];
        length += Math.hypot(X[start + j] - X[start + i], Y[start + j] - Y[start + i]);
      }
      if (n < 3 || area === 0) { X.length = Y.length = start; }
      else {
        if (!side) side = area > 0 ? 1 : -1;
        solid += (area * side) / 2;
        perimeter += length;
        rings.push(start, n, fid);
        for (let i = 0; i < n; i++) ring.push(rings.length / 3 - 1);
      }
      start = -1;
    };
    pos = geom;
    while (pos < geomEnd) {
      if (!count) {
        const c = varint();
        cmd = c & 7; count = c >>> 3;
        if (cmd === 7) { close(); count = 0; continue; }
        if (cmd === 1) close();
      }
      count--;
      const dx = varint(), dy = varint();
      x += (dx >>> 1) ^ -(dx & 1);
      y += (dy >>> 1) ^ -(dy & 1);
      const px = at(x), py = at(y);
      if (cmd === 1) start = X.length;
      else if (px === X[X.length - 1] && py === Y[Y.length - 1]) continue;
      X.push(px); Y.push(py);
    }
    close();
    if (side) { tops.push(top); bots.push(bot); sides.push(side); widths.push(Math.max(0, (4 * solid) / perimeter)); }
  }
  return { X, Y, ring, rings, tops, bots, sides, widths };
}

let t0 = 0, t1 = 1;
function cut(p, q) {
  if (p === 0) return q >= 0;
  const r = q / p;
  if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
  else { if (r < t0) return false; if (r < t1) t1 = r; }
  return true;
}
function clip(ax, ay, bx, by) {
  t0 = 0; t1 = 1;
  const dx = bx - ax, dy = by - ay;
  return cut(-dx, ax) && cut(dx, EXTENT - ax) && cut(-dy, ay) && cut(dy, EXTENT - ay) && t1 > t0;
}
function union(ws) {
  ws.sort((a, b) => a.s - b.s);
  const out = [];
  for (const w of ws) {
    const e = w.s + w.span, last = out[out.length - 1];
    if (last && w.s <= last.e + EPS) { if (e > last.e) { last.e = e; last.ep = w.ep; } }
    else out.push({ s: w.s, e, sp: w.sp, ep: w.ep });
  }
  if (out.length > 1) {
    const a = out[0], z = out[out.length - 1];
    if (z.e >= a.s + TAU - EPS) {
      if (a.e + TAU > z.e) { z.e = a.e + TAU; z.ep = a.ep; }
      out.shift();
    }
  }
  for (const w of out) if (w.e - w.s >= TAU - EPS) return null;
  return out;
}

const MERGE = 1.5;
function clean(X, Y, ring, rings, tops, bots, unit) {
  const N = X.length, D = MERGE / unit, D2 = D * D, R = rings.length / 3;
  const key = (gx, gy) => (gx + 16384) * 32768 + gy + 16384;
  const SPAN = new Float64Array(R), NXT = new Int32Array(N);
  for (let r = 0; r < R; r++) {
    const s = rings[3 * r], n = rings[3 * r + 1], f = rings[3 * r + 2];
    SPAN[r] = tops[f] - bots[f];
    for (let i = 0; i < n; i++) NXT[s + i] = s + ((i + 1) % n);
  }
  const P = new Int32Array(N), PX = new Float64Array(N), PY = new Float64Array(N), PS = new Float64Array(N), PR = [];
  const near = new Map(), cell = Math.max(1, D);
  const order = Array.from({ length: R }, (_, r) => r).sort((a, b) => SPAN[b] - SPAN[a] || a - b);
  let M = 0;
  for (const r of order) for (let v = rings[3 * r], end = v + rings[3 * r + 1]; v < end; v++) {
    const x = X[v], y = Y[v], gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    let best = -1, bd = D2;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = near.get(key(gx + i, gy + j));
      if (list) for (const p of list) {
        const d = (PX[p] - x) ** 2 + (PY[p] - y) ** 2;
        if (d <= bd && !PR[p].includes(r)) { bd = d; best = p; }
      }
    }
    if (best < 0) {
      best = M++;
      PX[best] = x; PY[best] = y; PS[best] = SPAN[r]; PR.push([r]);
      const k = key(gx, gy), list = near.get(k);
      if (list) list.push(best); else near.set(k, [best]);
    } else PR[best].push(r);
    P[v] = best;
  }
  const SEG = Math.max(32, 2 * D), LO = -1024, G = Math.ceil(10240 / SEG), head = new Int32Array(G * G).fill(-1);
  let link = new Int32Array(N * 16), wall = new Int32Array(N * 16), filed = 0;
  const at = v => Math.min(G - 1, Math.max(0, Math.floor((v - LO) / SEG)));
  const file = (i, j, a) => {
    if (filed === wall.length) {
      const l = new Int32Array(filed * 2), w = new Int32Array(filed * 2);
      l.set(link); w.set(wall); link = l; wall = w;
    }
    const c = i * G + j;
    wall[filed] = a; link[filed] = head[c]; head[c] = filed++;
  };
  for (let a = 0; a < N; a++) {
    const p = P[a], q = P[NXT[a]];
    if (p === q) continue;
    const x0 = at(Math.min(PX[p], PX[q]) - D), x1 = at(Math.max(PX[p], PX[q]) + D);
    const y0 = at(Math.min(PY[p], PY[q]) - D), y1 = at(Math.max(PY[p], PY[q]) + D);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) file(i, j, a);
  }
  const put = new Map(), hits = [];
  let fx = 0, fy = 0;
  let ft = 0;
  const foot = (a, x, y) => {
    const u = P[a], w = P[NXT[a]], dx = PX[w] - PX[u], dy = PY[w] - PY[u], l2 = dx * dx + dy * dy;
    ft = ((x - PX[u]) * dx + (y - PY[u]) * dy) / l2;
    if (ft * ft * l2 < 1 || (1 - ft) * (1 - ft) * l2 < 1 || ft <= 0 || ft >= 1) return -1;
    fx = PX[u] + dx * ft; fy = PY[u] + dy * ft;
    return (fx - x) ** 2 + (fy - y) ** 2;
  };
  for (let p = 0; p < M; p++) {
    hits.length = 0;
    let best = -1, bd = D2;
    for (let e = head[at(PX[p]) * G + at(PY[p])]; e >= 0; e = link[e]) {
      const a = wall[e];
      if (P[a] === p || P[NXT[a]] === p) continue;
      const d = foot(a, PX[p], PY[p]);
      if (d < 0 || d > D2 || PR[p].includes(ring[a])) continue;
      hits.push(a);
      if (d < bd) { bd = d; best = a; }
    }
    if (best < 0) continue;
    if (PS[p] < SPAN[ring[best]]) { foot(best, PX[p], PY[p]); PX[p] = Math.round(fx * 16) / 16; PY[p] = Math.round(fy * 16) / 16; }
    for (const a of hits) {
      const d = foot(a, PX[p], PY[p]);
      if (d < 0 || d > D2 * 1.01) continue;
      const at = put.get(a);
      if (at) at.push(ft, p); else put.set(a, [ft, p]);
    }
  }
  const OX = [], OY = [], out = [], ids = [];
  for (let r = 0; r < R; r++) {
    const s = rings[3 * r], n = rings[3 * r + 1];
    ids.length = 0;
    const add = p => { if (p !== ids[ids.length - 1]) ids.push(p); };
    let before = 0, after = 0;
    for (let v = s; v < s + n; v++) {
      const w = NXT[v];
      before += X[v] * Y[w] - X[w] * Y[v];
      add(P[v]);
      const list = put.get(v);
      if (!list) continue;
      const pairs = [];
      for (let i = 0; i < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
      pairs.sort((u, z) => u[0] - z[0]);
      for (const [, p] of pairs) add(p);
    }
    while (ids.length > 1 && ids[ids.length - 1] === ids[0]) ids.pop();
    if (ids.length < 3) continue;
    for (let i = 0; i < ids.length; i++) {
      const p = ids[i], q = ids[(i + 1) % ids.length];
      after += PX[p] * PY[q] - PX[q] * PY[p];
    }
    if (after === 0 || after > 0 !== before > 0) continue;
    out.push(OX.length, ids.length, rings[3 * r + 2]);
    for (const p of ids) { OX.push(PX[p]); OY.push(PY[p]); }
  }
  return { X: OX, Y: OY, rings: out };
}

const LEVEL = 1;
function levels(hs) {
  const map = new Map();
  for (let i = 0; i < hs.length;) {
    let j = i;
    while (j + 1 < hs.length && hs[j + 1] - hs[i] <= LEVEL) j++;
    const v = hs[i] <= 0 ? 0 : hs[j];
    for (let k = i; k <= j; k++) map.set(hs[k], v);
    i = j + 1;
  }
  return map;
}

function edges(bytes, unit) {
  const t = read(bytes), { tops, bots, sides, widths } = t;
  const { X, Y, rings } = clean(t.X, t.Y, t.ring, t.rings, tops, bots, unit);
  const N = X.length;
  const sizes = widths.map(w => Math.min(32767, Math.round(w)));
  let out = new Float32Array(Math.max(1024, N * 2 * STRIDE)), i16 = new Int16Array(out.buffer), count = 0;
  const emit = (ax, ay, az, bx, by, bz, px, py, nx, ny, size) => {
    if ((count + 1) * STRIDE > out.length) {
      const grown = new Float32Array(out.length * 2);
      grown.set(out);
      out = grown;
      i16 = new Int16Array(out.buffer);
    }
    const o = count++ * STRIDE, h = (o + 6) * 2;
    out[o] = ax; out[o + 1] = ay; out[o + 2] = az; out[o + 3] = bx; out[o + 4] = by; out[o + 5] = bz;
    i16[h] = px; i16[h + 1] = py; i16[h + 2] = nx; i16[h + 3] = ny; i16[h + 4] = size;
  };
  const NX = new Int32Array(N), PV = new Int32Array(N), FE = new Int32Array(N);
  for (let r = 0; r < rings.length; r += 3) {
    const s = rings[r], n = rings[r + 1], f = rings[r + 2];
    for (let i = 0; i < n; i++) {
      NX[s + i] = s + (i + 1) % n;
      PV[s + i] = s + (i + n - 1) % n;
      FE[s + i] = f;
    }
  }
  const spot = (x, y) => (Math.round(x * 16) + 262144) * 524288 + Math.round(y * 16) + 262144;
  const first = new Map(), same = new Int32Array(N).fill(-1), H = new Int32Array(N);
  for (let v = N - 1; v >= 0; v--) {
    const k = spot(X[v], Y[v]), h = first.get(k);
    if (h !== undefined) same[v] = h;
    first.set(k, v);
  }
  for (let v = 0; v < N; v++) H[v] = first.get(spot(X[v], Y[v]));

  const F = tops.length, block = Int32Array.from({ length: F }, (_, i) => i), area = new Float64Array(F), rim = new Float64Array(F);
  const find = f => { while (block[f] !== f) f = block[f] = block[block[f]]; return f; };
  for (let a = 0; a < N; a++) {
    const f = FE[a], b = NX[a];
    if (bots[f] > 0) continue;
    area[f] += ((X[a] * Y[b] - X[b] * Y[a]) * sides[f]) / 2;
    rim[f] += Math.hypot(X[b] - X[a], Y[b] - Y[a]);
    for (let k = H[a]; k >= 0; k = same[k]) {
      const g = FE[k];
      if (k === a || bots[g] > 0) continue;
      const side = X[NX[k]] === X[b] && Y[NX[k]] === Y[b] ? sides[g] : X[PV[k]] === X[b] && Y[PV[k]] === Y[b] ? -sides[g] : 0;
      if (side !== -sides[f]) continue;
      rim[f] -= Math.hypot(X[b] - X[a], Y[b] - Y[a]);
      block[find(f)] = find(g);
      break;
    }
  }
  const blockArea = new Float64Array(F), blockRim = new Float64Array(F), ground = new Int32Array(F);
  for (let f = 0; f < F; f++) { const r = find(f); blockArea[r] += area[f]; blockRim[r] += rim[f]; }
  for (let f = 0; f < F; f++) {
    const r = find(f);
    ground[f] = bots[f] > 0 ? sizes[f] : Math.min(32767, Math.max(sizes[f], Math.round((4 * blockArea[r]) / Math.max(blockRim[r], 1))));
  }

  const occ = [];
  const solid = (s, above, h) => {
    for (let i = 0; i < occ.length; i += 4) {
      if (occ[i] === s && (above ? occ[i + 1] <= h && occ[i + 2] > h : occ[i + 1] < h && occ[i + 2] >= h)) return true;
    }
    return false;
  };
  const heights = [];
  for (let a = 0; a < N; a++) {
    const b = NX[a], ax = X[a], ay = Y[a], bx = X[b], by = Y[b];
    if (Math.max(ax, bx) < 0 || Math.min(ax, bx) > EXTENT || Math.max(ay, by) < 0 || Math.min(ay, by) > EXTENT) continue;
    const f = FE[a];
    let mine = true;
    let base = ground[f];
    occ.length = 0;
    occ.push(sides[f], bots[f], tops[f], sizes[f]);
    for (let k = H[a]; k >= 0; k = same[k]) {
      if (k === a) continue;
      const n = NX[k], p = PV[k];
      let seg, side;
      if (X[n] === bx && Y[n] === by) { seg = k; side = sides[FE[k]]; }
      else if (X[p] === bx && Y[p] === by) { seg = p; side = -sides[FE[k]]; }
      else continue;
      if (seg < a) { mine = false; break; }
      occ.push(side, bots[FE[k]], tops[FE[k]], sizes[FE[k]]);
      base = Math.max(base, ground[FE[k]]);
    }
    if (!mine || !clip(ax, ay, bx, by)) continue;
    const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
    if (occ.length === 4) {
      emit(x0, y0, tops[f], x1, y1, tops[f], 0, 0, 0, 0, sizes[f]);
      emit(x0, y0, bots[f], x1, y1, bots[f], 0, 0, 0, 0, base);
      continue;
    }
    heights.length = 0;
    for (let i = 0; i < occ.length; i += 4) heights.push(occ[i + 1], occ[i + 2]);
    heights.sort((p, q) => p - q);
    const lv = levels(heights);
    for (let i = 0; i < occ.length; i += 4) { occ[i + 1] = lv.get(occ[i + 1]); occ[i + 2] = lv.get(occ[i + 2]); }
    for (let i = 0; i < heights.length; i++) {
      const h = lv.get(heights[i]);
      if (h === lv.get(heights[i - 1])) continue;
      const la = solid(1, true, h), lb = solid(1, false, h), ra = solid(-1, true, h), rb = solid(-1, false, h);
      if ((la === ra && lb === rb) || (la === lb && ra === rb)) continue;
      let size = 0;
      for (let j = 0; j < occ.length; j += 4) if (occ[j + 1] === h || occ[j + 2] === h) size = Math.max(size, occ[j + 3]);
      emit(x0, y0, h, x1, y1, h, 0, 0, 0, 0, h > 0 ? size : base);
    }
  }

  const wedge = k => {
    const x = X[k], y = Y[k], n = NX[k], p = PV[k];
    const out = Math.atan2(Y[n] - y, X[n] - x), back = Math.atan2(Y[p] - y, X[p] - x);
    const left = sides[FE[k]] > 0;
    const s = left ? out : back;
    let span = (left ? back : out) - s;
    if (span <= 0) span += TAU;
    if (span < EPS || span > TAU - EPS) return null;
    return { s, span, sp: left ? n : p, ep: left ? p : n, bot: bots[FE[k]], top: tops[FE[k]], size: sizes[FE[k]] };
  };
  const bend = k => { const w = wedge(k); return w ? Math.PI - w.span : 0; };
  const curved = k => {
    const t = bend(k), a = bend(PV[k]), b = bend(NX[k]), mild = u => Math.abs(u) >= FLAT && Math.abs(u) < CURVE;
    return mild(a) && mild(b) && Math.sign(a) === Math.sign(t) && Math.sign(b) === Math.sign(t);
  };
  const kind = w => {
    const turn = Math.abs(Math.PI - (w.e - w.s));
    return turn < FLAT ? '' : turn >= CREASE ? 'c' : `${X[w.sp]},${Y[w.sp]},${X[w.ep]},${Y[w.ep]}`;
  };
  const rise = (x, y, lo, hi, k, size) => {
    if (k === 'c') emit(x, y, lo, x, y, hi, x, y, x, y, size);
    else if (k) { const [px, py, nx, ny] = k.split(',').map(Number); emit(x, y, lo, x, y, hi, px, py, nx, ny, size); }
  };
  for (let v = 0; v < N; v++) {
    const x = X[v], y = Y[v];
    if (H[v] !== v || x < 0 || x > EXTENT || y < 0 || y > EXTENT) continue;
    if (same[v] < 0) {
      const w = wedge(v);
      if (!w) continue;
      const turn = Math.abs(Math.PI - w.span);
      if (turn < FLAT) continue;
      const wall = Math.round(Math.hypot(X[w.ep] - x, Y[w.ep] - y));
      if (turn >= CREASE && !(turn < CURVE && curved(v))) emit(x, y, w.bot, x, y, w.top, x, y, x, y, wall < w.size / 2 ? wall : w.size);
      else emit(x, y, w.bot, x, y, w.top, X[w.sp], Y[w.sp], X[w.ep], Y[w.ep], w.size);
      continue;
    }
    const ws = [];
    for (let k = v; k >= 0; k = same[k]) { const w = wedge(k); if (w) ws.push(w); }
    const lv = levels(ws.flatMap(w => [w.bot, w.top]).sort((p, q) => p - q));
    for (const w of ws) { w.bot = lv.get(w.bot); w.top = lv.get(w.top); }
    const cuts = [...new Set(ws.flatMap(w => [w.bot, w.top]))].sort((p, q) => p - q);
    let lo = 0, hi = 0, kinds = [], size = 0;
    for (let c = 0; c + 1 < cuts.length; c++) {
      const h0 = cuts[c], h1 = cuts[c + 1], parts = ws.filter(w => w.bot <= h0 && w.top >= h1);
      const merged = union(parts.map(w => ({ ...w })));
      let ks = merged ? merged.map(kind).filter(Boolean) : [];
      if (ks.includes('c')) ks = ['c'];
      const s = Math.max(0, ...parts.map(w => w.size));
      if (hi === h0 && ks.join(';') === kinds.join(';')) { hi = h1; size = Math.max(size, s); continue; }
      for (const k of kinds) rise(x, y, lo, hi, k, size);
      lo = h0; hi = h1; kinds = ks; size = s;
    }
    for (const k of kinds) rise(x, y, lo, hi, k, size);
  }
  return { data: out.slice(0, count * STRIDE), count };
}

self.onmessage = async ({ data: { key, url, names } }) => {
  if (names) NAMES = names;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const entry = performance.getEntriesByName(url).pop();
    const cached = entry && 'transferSize' in entry ? entry.transferSize === 0 : null;
    if (performance.getEntriesByType('resource').length > 200) performance.clearResourceTimings();
    const start = performance.now();
    const [z, x, y] = key.split('/').map(Number), n = 2 ** z;
    const unit = (40075016.686 * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))))) / n / EXTENT;
    const { data, count } = edges(bytes, unit);
    self.postMessage({ key, data: data.buffer, count, ms: performance.now() - start, cached }, [data.buffer]);
  } catch (e) {
    self.postMessage({ key, error: String((e && e.message) || e) });
  }
};
