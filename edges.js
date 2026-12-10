(function (root) {
  'use strict';
  const ID = 'building-edges', UNDER = 'building-3d', SOURCE = 'omt';
  const STRIDE = 36;
  const CAP = 64 * 1048576, SPARE = 16;
  const UPLOAD = 4 * 1048576;
  const POOL = Math.max(1, Math.min(3, (typeof navigator !== 'undefined' && navigator.hardwareConcurrency || 2) - 1));
  const BIAS = 4;
  const LOD = [12, 24];
  const FAR = [1.2, 2.2], FAR_CORNERS = [1, 1.7];
  const MID = [15, 16.5, 0.6];

  const LINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_a;
layout(location = 1) in vec3 a_b;
layout(location = 2) in vec4 a_pn;
layout(location = 3) in float a_size;
uniform mat4 u_matrix;
uniform vec2 u_camera;
uniform vec2 u_half;
uniform float u_width;
uniform float u_bias;
uniform vec2 u_lod;
uniform vec4 u_far;
out float v_across;
out float v_fade;
float cross2(vec2 p, vec2 q) { return p.x * q.y - p.y * q.x; }
void main() {
  v_across = 0.0;
  v_fade = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  bool corner = a_a.xy == a_b.xy;
  if (corner && a_pn.xy != a_pn.zw) {
    vec2 c = u_camera - a_a.xy;
    if ((cross2(a_pn.xy - a_a.xy, c) < 0.0) == (cross2(a_pn.zw - a_a.xy, c) > 0.0)) return;
  }
  vec4 pa = u_matrix * vec4(a_a, 1.0), pb = u_matrix * vec4(a_b, 1.0);
  float da = pa.z + pa.w, db = pb.z + pb.w;
  if (da < 0.0 && db < 0.0) return;
  if (da < 0.0) pa = mix(pa, pb, da / (da - db));
  else if (db < 0.0) pb = mix(pb, pa, db / (db - da));
  vec2 sa = pa.xy / pa.w * u_half, sb = pb.xy / pb.w * u_half, d = sb - sa;
  float len = length(d);
  vec2 along = len > 1e-4 ? d / len : vec2(1.0, 0.0), across = vec2(-along.y, along.x);
  bool end = gl_VertexID >= 2;
  float side = (gl_VertexID & 1) == 0 ? -1.0 : 1.0, reach = u_width * 0.5 + 1.0;
  vec4 p = end ? pb : pa;
  vec4 g = u_matrix * vec4((a_a.xy + a_b.xy) * 0.5, 0.0, 1.0);
  g.w = max(g.w, 1.0);
  vec2 gx = (u_matrix[0].xy - g.xy / g.w * u_matrix[0].w) / g.w * u_half;
  vec2 gy = (u_matrix[1].xy - g.xy / g.w * u_matrix[1].w) / g.w * u_half;
  v_fade = smoothstep(u_lod.x, u_lod.y, sqrt(abs(gx.x * gy.y - gx.y * gy.x)) * a_size)
    * (1.0 - smoothstep(corner ? u_far.z : u_far.x, corner ? u_far.w : u_far.y, p.w));
  p.xy += (across * side * reach + along * (end ? 0.5 : -0.5) * u_width) / u_half * p.w;
  p.z += u_bias;
  v_across = side * reach;
  gl_Position = p;
}`;
  const LINE_FS = `#version 300 es
precision highp float;
uniform float u_width;
uniform float u_alpha;
in float v_across;
in float v_fade;
out vec4 fragColor;
void main() {
  fragColor = vec4(0.0, 0.0, 0.0, u_alpha * v_fade * clamp(u_width * 0.5 + 0.5 - abs(v_across), 0.0, 1.0));
}`;
  const MIX_VS = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;
  const MIX_FS = `#version 300 es
precision highp float;
uniform vec3 u_color;
out vec4 fragColor;
void main() { fragColor = vec4(u_color, 1.0); }`;

  const rgb = hex => (n => [n >> 16, (n >> 8) & 255, n & 255])(parseInt(hex.slice(1), 16));
  function ramp(spec) {
    if (!Array.isArray(spec)) return () => 1;
    const stops = spec.slice(3), top = stops[stops.length - 1] || 1;
    return z => {
      if (z <= stops[0]) return stops[1] / top;
      for (let i = 2; i < stops.length; i += 2) {
        if (z <= stops[i]) return (stops[i - 1] + ((stops[i + 1] - stops[i - 1]) * (z - stops[i - 2])) / (stops[i] - stops[i - 2])) / top;
      }
      return 1;
    };
  }
  const solidity = spec => (Array.isArray(spec) ? spec[spec.length - 1] : typeof spec === 'number' ? spec : 1);
  function camera(m) {
    const [a00, a01, , a03, a10, a11, , a13, a20, a21, , a23, a30, a31, , a33] = m;
    const b00 = a00 * a11 - a01 * a10, b02 = a00 * a13 - a03 * a10, b04 = a01 * a13 - a03 * a11;
    const b06 = a20 * a31 - a21 * a30, b08 = a20 * a33 - a23 * a30, b10 = a21 * a33 - a23 * a31;
    const x = a10 * b10 - a11 * b08 + a13 * b06, y = a01 * b08 - a00 * b10 - a03 * b06;
    const w = a21 * b02 - a20 * b04 - a23 * b00;
    return [x / w, y / w];
  }

  function create(map, { worker: workerUrl, move, ease, clock, schema }) {
    const sb = schema === 'shortbread', SRC = sb ? 'shortbread' : SOURCE;
    const names = sb ? ['buildings', 'height', 'min_height'] : undefined;
    let workers = null, turn = 0, gl = null, line = null, mixer = null, broken = false;
    let frame = 0, lastVis = 0, bytes = 0, pendingRemove = false;
    const tiles = new Map();
    const stats = { tiles: 0, bytes: 0, drawn: 0, arrivals: [], builds: [], cached: 0, fetched: 0 };
    let cur = null, target = null, morph = null, base = 1, minBase = 1, rampOf = () => 1;
    const on = s => !!s && (s.alpha > 0 || s.hidden > 0);
    const needed = () => on(target) || (!!morph && on(morph.from));

    function fail(message) {
      if (broken) return;
      broken = true;
      console.error(`edges: ${message}`);
    }
    function startWorker() {
      if (workers) return;
      workers = Array.from({ length: POOL }, () => new Worker(workerUrl));
      for (const worker of workers) worker.onerror = e => console.error(`edges worker: ${e.message}`);
      const reply = ({ data }) => {
        const start = performance.now();
        const t = tiles.get(data.key);
        if (!t || t.state !== 'pending') return;
        if (data.error) {
          t.state = 'failed';
          console.error(`edges worker: ${data.error}`);
          return;
        }
        t.state = 'ready';
        t.data = data.data;
        t.count = data.count;
        t.cost = performance.now() - start;
        stats.builds.push(+data.ms.toFixed(1));
        if (data.cached !== null) { stats.fetched++; if (data.cached) stats.cached++; }
        map.triggerRepaint();
      };
      for (const worker of workers) worker.onmessage = reply;
    }

    function program(vs, fs, uniforms) {
      const shader = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const out = { program: p };
      for (const u of uniforms) out[u] = gl.getUniformLocation(p, u);
      return out;
    }
    function setup(context) {
      if (gl === context && line) return true;
      if (broken) return false;
      if (typeof WebGL2RenderingContext === 'undefined' || !(context instanceof WebGL2RenderingContext)) return fail('WebGL 2 is required'), false;
      gl = context;
      try {
        line = program(LINE_VS, LINE_FS, ['u_matrix', 'u_camera', 'u_half', 'u_width', 'u_bias', 'u_alpha', 'u_lod', 'u_far']);
        mixer = program(MIX_VS, MIX_FS, ['u_color']);
        mixer.vao = gl.createVertexArray();
      } catch (e) {
        return fail(e.message), false;
      }
      return true;
    }
    function upload(t) {
      const start = performance.now();
      t.buffer = gl.createBuffer();
      t.vao = gl.createVertexArray();
      gl.bindVertexArray(t.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, t.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, t.data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
      gl.vertexAttribDivisor(0, 1);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE, 12);
      gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.SHORT, false, STRIDE, 24);
      gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.SHORT, false, STRIDE, 32);
      gl.vertexAttribDivisor(3, 1);
      gl.bindVertexArray(null);
      t.bytes = t.data.byteLength;
      bytes += t.bytes;
      t.data = null;
      t.fade = move && lastVis > 0 && t.used >= frame - 1 ? clock() : null;
      stats.arrivals.push(+(t.cost + performance.now() - start).toFixed(2));
      if (stats.arrivals.length > 500) stats.arrivals.splice(0, 250);
      if (stats.builds.length > 500) stats.builds.splice(0, 250);
    }
    function drop(key, t) {
      if (t.vao) {
        gl.deleteVertexArray(t.vao);
        gl.deleteBuffer(t.buffer);
        bytes -= t.bytes;
      }
      tiles.delete(key);
    }
    function release(context) {
      if (gl && gl === context) for (const [key, t] of tiles) drop(key, t);
      tiles.clear();
      bytes = 0;
    }

    function step(now) {
      if (!morph) return;
      morph.begin ??= now;
      const k = ease((now - morph.begin) / move), { from, to } = morph;
      cur = { rgb: to.rgb.map((v, i) => from.rgb[i] + (v - from.rgb[i]) * k), width: from.width + (to.width - from.width) * k,
        alpha: from.alpha + (to.alpha - from.alpha) * k, hidden: from.hidden + (to.hidden - from.hidden) * k };
      if (k < 1) return map.triggerRepaint();
      morph = null;
      minBase = base;
      if (!on(target)) setTimeout(place);
    }

    function render(context, args) {
      frame++;
      if (args.shaderData.variantName !== 'mercator' || !setup(context)) return;
      const style = map.style, tm = style.tileManagers && style.tileManagers[SRC], under = style._layers[UNDER];
      const source = map.getSource(SRC);
      if (!tm || !under || !source || !source.tiles) return;
      const now = clock();
      step(now);
      const op = under.paint.get('fill-extrusion-opacity');
      const vis = Math.max(0, Math.min(op / minBase, rampOf(map.transform.zoom)));
      lastVis = vis;
      const list = [], seen = new Set();
      let budget = UPLOAD;
      for (const key of tm.getRenderableIds()) {
        const tile = tm.getTileByID(key);
        if (!tile || !tile.getBucket(under)) continue;
        const id = tile.tileID, c = id.canonical, k = `${c.z}/${c.x}/${c.y}`;
        if (seen.has(`${k}@${id.wrap}`)) continue;
        seen.add(`${k}@${id.wrap}`);
        let t = tiles.get(k);
        if (!t) {
          startWorker();
          t = { state: 'pending' };
          tiles.set(k, t);
          workers[turn++ % POOL].postMessage({ key: k, url: c.url(source.tiles, map.getPixelRatio(), source.scheme), names });
        }
        t.used = frame;
        if (t.state === 'ready' && !t.vao) {
          if (budget <= 0) { map.triggerRepaint(); continue; }
          budget -= t.data.byteLength;
          upload(t);
        }
        if (t.vao && t.count) list.push([t, id]);
      }
      const idle = [...tiles].filter(([, t]) => t.used !== frame).sort((a, b) => a[1].used - b[1].used);
      for (let i = 0; i < idle.length && (bytes > CAP || idle.length - i > SPARE); i++) drop(...idle[i]);
      stats.tiles = tiles.size;
      stats.bytes = bytes;
      stats.drawn = 0;
      if (!cur || vis <= 0 || !list.length || (cur.alpha <= 0 && cur.hidden <= 0)) return;
      draw(args, list, vis, now);
    }

    function draw(args, list, vis, now) {
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const width = cur.width * map.getPixelRatio(), reach = width / 2 + 1;
      const k = (BIAS * reach * args.fov) / H, bias = (args.projectionMatrix[14] * k) / (1 - k);
      const draws = list.map(([t, id]) => {
        const m = map.transform.getProjectionData({ overscaledTileID: id, applyGlobeMatrix: true, applyTerrainMatrix: true }).mainMatrix;
        let fade = 1;
        if (t.fade !== null && t.fade !== undefined) {
          fade = ease((now - t.fade) / move);
          if (fade >= 1) t.fade = null;
          else map.triggerRepaint();
        }
        return { t, m, c: camera(m), fade };
      });
      gl.colorMask(false, false, false, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(line.program);
      gl.uniform2f(line.u_half, W / 2, H / 2);
      gl.uniform1f(line.u_width, width);
      gl.uniform2f(line.u_lod, LOD[0] * map.getPixelRatio(), LOD[1] * map.getPixelRatio());
      const centre = map.transform.cameraToCenterDistance;
      const mid = MID[2] + (1 - MID[2]) * Math.max(0, Math.min(1, (map.transform.zoom - MID[0]) / (MID[1] - MID[0])));
      gl.uniform4f(line.u_far, FAR[0] * centre, FAR[1] * centre, FAR_CORNERS[0] * centre, FAR_CORNERS[1] * centre);
      gl.enable(gl.BLEND);
      gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.STENCIL_TEST);
      for (const [test, shift, alpha] of [[gl.LEQUAL, bias, cur.alpha], [gl.GREATER, 0, cur.hidden]]) {
        if (alpha <= 0) continue;
        gl.depthFunc(test);
        gl.uniform1f(line.u_bias, shift);
        for (const d of draws) {
          gl.uniformMatrix4fv(line.u_matrix, false, d.m);
          gl.uniform2f(line.u_camera, d.c[0], d.c[1]);
          gl.uniform1f(line.u_alpha, alpha * mid * vis * d.fade);
          gl.bindVertexArray(d.t.vao);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.t.count);
        }
      }
      gl.colorMask(true, true, true, true);
      gl.disable(gl.DEPTH_TEST);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ZERO);
      gl.useProgram(mixer.program);
      gl.uniform3f(mixer.u_color, cur.rgb[0] / 255, cur.rgb[1] / 255, cur.rgb[2] / 255);
      gl.bindVertexArray(mixer.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      stats.drawn = draws.length;
    }

    const layer = {
      id: ID, type: 'custom', renderingMode: '3d', render,
      onRemove(m, context) { if (!needed()) release(context); },
    };
    function place() {
      if (!map.style || !map.style._loaded || !map.getLayer(UNDER)) return;
      const has = !!map.getLayer(ID);
      if (!needed()) {
        if (has) map.removeLayer(ID);
        return;
      }
      const order = map.getLayersOrder().filter(id => id !== ID), before = order[order.indexOf(UNDER) + 1];
      if (!has) map.addLayer(layer, before);
      else if (map.getLayersOrder()[order.indexOf(UNDER) + 1] !== ID) map.moveLayer(ID, before);
    }
    map.on('styledata', place);
    map.on('webglcontextlost', () => { tiles.clear(); bytes = 0; gl = line = mixer = null; });

    function paint(spec, colour, opacity, animate) {
      const was = cur;
      const next = spec
        ? { rgb: rgb(colour), width: spec.width ?? 1, alpha: spec.alpha ?? 1, hidden: spec.hidden ?? 0 }
        : was && { ...was, alpha: 0, hidden: 0 };
      const value = solidity(opacity);
      target = next;
      rampOf = ramp(opacity);
      if (animate && move && (on(was) || on(next))) {
        const from = on(was) ? was : { ...next, alpha: 0, hidden: 0 };
        morph = { from, to: next, begin: null };
        minBase = Math.min(base, value);
        cur = from;
      } else {
        morph = null;
        cur = next;
        minBase = value;
      }
      base = value;
      place();
      map.triggerRepaint();
    }
    return { paint, stats };
  }

  root.createMapEdges = create;
})(typeof self !== 'undefined' ? self : this);
