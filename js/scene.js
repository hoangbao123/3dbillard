// Đồ hoạ three.js: bàn, bi, cơ, phòng, đường ngắm, camera. Xem CONTRACT.md. Hình học bàn lấy từ table.js.
(function (B) {
  'use strict';
  const PI = Math.PI, R0 = 0.028575, FLOOR = -0.79;
  const ROOM = { x: 4.3, z: 3.5, top: 2.3 };       // nửa kích thước phòng, cao trần
  const BAG_Y = -0.195;                            // đáy túi hứng bi
  const LAMP_Y = 1.30;                             // mép dưới chụp đèn
  const COLORS = { 1: '#f5b800', 2: '#0b3fb0', 3: '#d3161b', 4: '#4a1a86', 5: '#f26a0c', 6: '#0a7a3c', 7: '#7d1420', 8: '#101012' };
  const IVORY = [247, 241, 226];
  const QUALITY = {
    low: { ratio: 1.25, shadow: 0, ball: 512, seg: 32, phys: false, aniso: 2, tex: 512 },
    medium: { ratio: 1.75, shadow: 2048, ball: 1024, seg: 48, phys: true, aniso: 8, tex: 1024 },
    high: { ratio: 2, shadow: 3072, ball: 1024, seg: 72, phys: true, aniso: 16, tex: 1024 }
  };
  const DEF_THEME = { cloth: '#1a6fa3', wood: '#633a22' };
  const DEF_LOOK = { shaft: '#e6cfa2', forearm: '#8a4a24', wrap: '#23262b', butt: '#2b1610', ring: '#d9c58c', tip: '#3f86b8' };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
  const wrapPi = a => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };

  // ---------------------------------------------------------------- nhiễu, canvas
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const NT = (() => { const r = rng(77), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r(); return a; })();
  // nhiễu giá trị; px, py = chu kỳ lặp (để texture ghép không lộ mép)
  function noise(x, y, px, py) {
    let xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    px = px || 256; py = py || 256;
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
    const h = (a, b) => NT[((a & 255) + (b & 255) * 256)];
    return lerp(lerp(h(x0, y0), h(x1, y0), fx), lerp(h(x0, y1), h(x1, y1), fx), fy);
  }
  function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function pixels(w, h, fn) {
    const c = mkCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, o = [0, 0, 0, 255];
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { o[3] = 255; fn(x, y, o); d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = o[3]; }
    g.putImageData(im, 0, 0); return c;
  }
  // normal map từ hàm độ cao lặp được
  function normalCanvas(n, hf, k) {
    const H = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = hf(x, y);
    return pixels(n, n, (x, y, o) => {
      const dx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * k, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      o[0] = 127.5 - dx * l * 127.5; o[1] = 127.5 + dy * l * 127.5; o[2] = 127.5 + l * 127.5;
    });
  }
  const hex = h => { const c = new THREE.Color(h).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; };

  // ---------------------------------------------------------------- dựng khối
  // Đa giác thô (mỗi tam giác 9 số) -> geometry có pháp tuyến mượt dưới góc gãy
  function crease(pos, uv, deg) {
    const n = pos.length / 3, T = n / 3, fn = new Float32Array(T * 3), map = new Map(), keys = new Array(n);
    for (let t = 0; t < T; t++) {
      const i = t * 9, ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2];
      const bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2];
      fn[t * 3] = ay * bz - az * by; fn[t * 3 + 1] = az * bx - ax * bz; fn[t * 3 + 2] = ax * by - ay * bx;
    }
    for (let v = 0; v < n; v++) {
      const k = Math.round(pos[v * 3] * 2e5) + '_' + Math.round(pos[v * 3 + 1] * 2e5) + '_' + Math.round(pos[v * 3 + 2] * 2e5);
      keys[v] = k; const l = map.get(k); const t = (v / 3) | 0; if (l) l.push(t); else map.set(k, [t]);
    }
    const out = new Float32Array(n * 3), cs = Math.cos((deg || 35) * PI / 180);
    for (let v = 0; v < n; v++) {
      const t = (v / 3) | 0, x = fn[t * 3], y = fn[t * 3 + 1], z = fn[t * 3 + 2], L = Math.hypot(x, y, z) || 1;
      let sx = 0, sy = 0, sz = 0;
      for (const q of map.get(keys[v])) {
        const a = fn[q * 3], b = fn[q * 3 + 1], c = fn[q * 3 + 2], l = Math.hypot(a, b, c);
        if (l > 1e-14 && (a * x + b * y + c * z) >= cs * l * L) { sx += a; sy += b; sz += c; }
      }
      const l = Math.hypot(sx, sy, sz) || 1; out[v * 3] = sx / l; out[v * 3 + 1] = sy / l; out[v * 3 + 2] = sz / l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }
  // Khối lăng trụ theo đường bao [x,z], nhiều tầng {i: thụt vào, y, dy}; w = trọng số vát từng đỉnh
  function loft(contour, w, levels, uvf, opt) {
    opt = opt || {};
    let S = 0; const n = contour.length;
    for (let i = 0; i < n; i++) { const p = contour[i], q = contour[(i + 1) % n]; S += p[0] * q[1] - q[0] * p[1]; }
    let pts = contour.slice(), ws = w ? w.slice() : pts.map(() => 1);
    if (S < 0) { pts.reverse(); ws.reverse(); }
    const nm = pts.map((p, i) => {
      const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n];
      let x1 = p[0] - a[0], z1 = p[1] - a[1], x2 = c[0] - p[0], z2 = c[1] - p[1];
      const l1 = Math.hypot(x1, z1) || 1, l2 = Math.hypot(x2, z2) || 1; x1 /= l1; z1 /= l1; x2 /= l2; z2 /= l2;
      if (ws[i].d) return ws[i].d; const k = 1 / Math.max(0.35, 1 + x1 * x2 + z1 * z2); return [(-z1 - z2) * k, (x1 + x2) * k];
    });
    ws = ws.map(v => v.d ? 1 : v);
    const rings = levels.map(L => pts.map((p, i) => [p[0] + nm[i][0] * L.i * ws[i], L.y + (L.dy || 0) * ws[i], p[1] + nm[i][1] * L.i * ws[i]]));
    const pos = [], uv = [];
    const tri = (a, b, c) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (const v of [a, b, c]) { const t = uvf ? uvf(v[0], v[1], v[2]) : [v[0], v[2]]; uv.push(t[0], t[1]); } };
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = rings[k][i], Bb = rings[k][j], C = rings[k + 1][j], D = rings[k + 1][i];
      tri(A, C, Bb); tri(A, D, C);
    }
    const cap = (ring, up) => {
      const f = THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p[0], p[2])), []);
      for (const [a, b, c] of f) {
        const p = ring[a], q = ring[b], r = ring[c], ny = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
        if ((ny > 0) === up) tri(p, q, r); else tri(p, r, q);
      }
    };
    if (opt.top !== false) cap(rings[rings.length - 1], true);
    if (opt.bottom) cap(rings[0], false);
    return crease(pos, uv, opt.crease);
  }
  // các tầng của khối bo cạnh trên bt, dưới bb
  function rounded(y0, y1, bt, bb, seg) {
    const L = []; seg = seg || 5;
    if (bb) for (let k = 0; k <= seg; k++) { const t = k / seg * PI / 2; L.push({ i: bb * (1 - Math.sin(t)), y: y0, dy: bb * (1 - Math.cos(t)) }); } else L.push({ i: 0, y: y0 });
    for (let k = 0; k <= seg; k++) { const t = k / seg * PI / 2; L.push({ i: bt * (1 - Math.cos(t)), y: y1, dy: -bt * (1 - Math.sin(t)) }); }
    return L;
  }
  function roundRect(hx, hz, r, seg) {
    const o = []; seg = seg || 8;
    for (const [cx, cz, a0] of [[hx - r, hz - r, 0], [-hx + r, hz - r, PI / 2], [-hx + r, -hz + r, PI], [hx - r, -hz + r, 1.5 * PI]])
      for (let k = 0; k <= seg; k++) { const t = a0 + k / seg * PI / 2; o.push([cx + r * Math.cos(t), cz + r * Math.sin(t)]); }
    return o;
  }
  function lathe(pts, seg) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[0], 1e-5), p[1])), seg || 32); }

  // ---------------------------------------------------------------- texture bi
  function ballCanvas(id, W) {
    const H = W / 2, col = id ? hex(COLORS[id > 8 ? id - 8 : id]) : IVORY, stripe = id > 8;
    const G = 160, gc = mkCanvas(G, G), g = gc.getContext('2d'); let gd = null;
    if (id) {
      g.fillStyle = '#fff'; g.fillRect(0, 0, G, G); g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const two = id > 9; g.font = '700 ' + (two ? 92 : 108) + 'px "Helvetica Neue", Arial, "Liberation Sans", sans-serif';
      g.save(); g.translate(G / 2, G / 2); if (two) g.scale(0.92, 1); g.fillText(String(id), 0, two ? 33 : 38); g.restore();
      if (id === 6 || id === 9) g.fillRect(G / 2 - 26, G / 2 + 46, 52, 8);
      gd = g.getImageData(0, 0, G, G).data;
    }
    const px = PI / H, CR = 0.40, DR = 0.155;
    const samp = (u, v) => { // song tuyến
      const x = clamp((u * 0.5 + 0.5) * G - 0.5, 0, G - 1.01), y = clamp((0.5 - v * 0.5) * G - 0.5, 0, G - 1.01), i = x | 0, j = y | 0, fx = x - i, fy = y - j;
      const k = (a, b) => gd[(a + b * G) * 4]; return lerp(lerp(k(i, j), k(i + 1, j), fx), lerp(k(i, j + 1), k(i + 1, j + 1), fx), fy) / 255;
    };
    return pixels(W, H, (x, y, o) => {
      const ph = (x + 0.5) / W * 2 * PI, th = (y + 0.5) / H * PI, st = Math.sin(th), vx = -Math.cos(ph) * st, vy = Math.cos(th), vz = Math.sin(ph) * st;
      let c0 = col[0], c1 = col[1], c2 = col[2];
      if (stripe) { const t = smooth(-px, px, Math.asin(0.60) - Math.abs(PI / 2 - th)); c0 = lerp(IVORY[0], c0, t); c1 = lerp(IVORY[1], c1, t); c2 = lerp(IVORY[2], c2, t); }
      if (id) {
        const s = vz > 0 ? 1 : -1, d = Math.acos(clamp(vz * s, -1, 1));
        if (d < CR + 2 * px) {
          const t = smooth(-px, px, CR - d), ink = d < CR ? samp(vx * s / Math.sin(CR), vy / Math.sin(CR)) : 1;
          c0 = lerp(c0, IVORY[0] * ink + 14 * (1 - ink), t); c1 = lerp(c1, IVORY[1] * ink + 14 * (1 - ink), t); c2 = lerp(c2, IVORY[2] * ink + 16 * (1 - ink), t);
        }
      } else {
        const m = Math.max(Math.abs(vx), Math.abs(vy), Math.abs(vz)), d = Math.acos(clamp(m, -1, 1)), t = smooth(-px, px, DR - d);
        c0 = lerp(c0, 205, t); c1 = lerp(c1, 22, t); c2 = lerp(c2, 28, t);
      }
      o[0] = c0; o[1] = c1; o[2] = c2;
    });
  }
  function woodCanvas(base, W, H, seed) {
    const c = hex(base), k = seed || 0, q = Math.min(1, H / 1024);
    return pixels(W, H, (x, y, o) => {
      const u = x / W, v = y / H, wob = noise(u * 5 + k, v * 3, 256, 256) * 0.42 + noise(u * 14 + k, v * 7) * 0.10;
      const ring = Math.sin((v * 9 + wob * 2.6 + k) * 2 * PI) * 0.5 + 0.5, line = Math.sin((v * 46 + wob * 9) * 2 * PI) * 0.5 + 0.5;
      const fine = noise(u * 16 + k * 3, v * 420 * q), pore = 1 - 0.30 * smooth(0.70, 0.96, noise(u * 95 + 9, v * 500 * q + k)); // thớ mảnh + lỗ mạch gỗ
      const cloud = noise(u * 5, v * 4 + 40 + k), l = (0.70 + 0.17 * Math.pow(ring, 1.6) + 0.10 * line * (0.4 + 0.6 * cloud) + 0.22 * (fine - 0.5) + 0.34 * (cloud - 0.5)) * pore;
      o[0] = c[0] * l * 1.12; o[1] = c[1] * (l * 1.08 - 0.02); o[2] = c[2] * (l * 1.0 - 0.02);
    });
  }

  // ---------------------------------------------------------------- dải ruy băng trên nỉ
  const RIB_VS = 'attribute vec2 nrm; attribute vec2 sl; uniform float uW, uPx, uVH; varying vec2 vS;\n#include <common>\nvoid main(){ vS = sl; vec4 c = projectionMatrix * modelViewMatrix * vec4(position,1.0);' +
    ' float mpp = 2.0*c.w/(projectionMatrix[1][1]*uVH); float w = max(uW, uPx*mpp); vec3 p = position + vec3(nrm.x,0.0,nrm.y)*w*0.5; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); gl_Position.z -= 0.00012*gl_Position.w; }';
  const RIB_FS = 'uniform vec3 uC; uniform float uA, uF, uLen, uDash, uNow, uLife; varying vec2 vS;\n#include <common>\nvoid main(){ float e = 1.0 - smoothstep(0.55,1.0,abs(vS.x)); float a = uA*e; if(uF>0.0) a *= 1.0 - smoothstep(uLen*(1.0-uF), uLen, vS.y);' +
    ' if(uLife>0.0){ float g = clamp(1.0-(uNow-vS.y)/uLife,0.0,1.0); a *= g*g*(3.0-2.0*g); } if(uDash>0.0){ float f = fract(vS.y/uDash); a *= smoothstep(0.0,0.08,f)*(1.0-smoothstep(0.55,0.63,f)); } gl_FragColor = vec4(uC, a);\n#include <colorspace_fragment>\n}';
  class Ribbon {
    constructor(max, o) {
      this.max = max; const g = this.geo = new THREE.BufferGeometry();
      this.p = new Float32Array(max * 6); this.n = new Float32Array(max * 4); this.s = new Float32Array(max * 4);
      const add = (k, a, d) => { const t = new THREE.BufferAttribute(a, d); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); };
      add('position', this.p, 3); add('nrm', this.n, 2); add('sl', this.s, 2);
      const ix = []; for (let i = 0; i + 1 < max; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(ix);
      this.u = { uW: { value: o.w }, uPx: { value: o.px || 2 }, uVH: { value: 800 }, uC: { value: new THREE.Color(o.c) }, uA: { value: o.a }, uF: { value: o.fade || 0 }, uLen: { value: 1 }, uDash: { value: o.dash || 0 }, uNow: { value: 0 }, uLife: { value: 0 } };
      this.mat = new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = o.order || 5; this.y = o.y || 0.0012;
    }
    set(pts, maxLen) {
      const P = []; let L = 0;
      for (const q of pts || []) {
        const l = P[P.length - 1]; if (!l) { P.push([q.x, q.z, q.t != null && this.u.uLife.value ? q.t : 0]); continue; }
        const d = Math.hypot(q.x - l[0], q.z - l[1]); if (d < 2e-4) continue;
        if (maxLen && L + d > maxLen) { const t = (maxLen - L) / d; L = maxLen; P.push([lerp(l[0], q.x, t), lerp(l[1], q.z, t), L]); break; }
        L += d; P.push([q.x, q.z, q.t != null && this.u.uLife.value ? q.t : L]); if (P.length >= this.max) break;
      }
      const n = P.length; if (n < 2) { this.mesh.visible = false; return; }
      for (let i = 0; i < n; i++) {
        const a = P[Math.max(0, i - 1)], c = P[i], b = P[Math.min(n - 1, i + 1)];
        let x1 = c[0] - a[0], z1 = c[1] - a[1], x2 = b[0] - c[0], z2 = b[1] - c[1]; const l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2);
        if (l1) { x1 /= l1; z1 /= l1; } if (l2) { x2 /= l2; z2 /= l2; } if (!l1) { x1 = x2; z1 = z2; } if (!l2) { x2 = x1; z2 = z1; }
        const k = 1 / Math.max(0.5, 1 + x1 * x2 + z1 * z2), nx = -(z1 + z2) * k, nz = (x1 + x2) * k;
        for (let s = 0; s < 2; s++) { const j = i * 2 + s, g = s ? -1 : 1; this.p[j * 3] = c[0]; this.p[j * 3 + 1] = this.y; this.p[j * 3 + 2] = c[1]; this.n[j * 2] = nx * g; this.n[j * 2 + 1] = nz * g; this.s[j * 2] = g; this.s[j * 2 + 1] = c[2]; }
      }
      for (const k of ['position', 'nrm', 'sl']) this.geo.attributes[k].needsUpdate = true;
      this.geo.setDrawRange(0, (n - 1) * 6); this.u.uLen.value = L; this.mesh.visible = true;
    }
    hide() { this.mesh.visible = false; }
  }

  // ================================================================= create
  function create(canvas, opts) {
    if (!globalThis.THREE) throw new Error('Thiếu three.js (THREE chưa được nạp).');
    opts = opts || {};
    let qName = QUALITY[opts.quality] ? opts.quality : 'medium', Q = QUALITY[qName];
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
    catch (e) { throw new Error('Trình duyệt hoặc máy này không bật được WebGL nên không vẽ được bàn 3D. (' + (e && e.message || e) + ')'); }
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { env = makeEnv(); scene.environment = env.texture; setTableEnv(); renderer.shadowMap.needsUpdate = true; });

    const scene = new THREE.Scene(); scene.background = new THREE.Color('#07090a');
    const cam3 = new THREE.PerspectiveCamera(45, 1, 0.03, 30);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let env = null, T = opts.table || B.Table.make(), theme = Object.assign({}, DEF_THEME, opts.theme), roomG = null, tableG = null, W = 1, H = 1, time = 0;
    const tex = (c, srgb, rep, wrap) => {
      const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(Q.aniso, maxAniso);
      if (rep) { t.wrapS = t.wrapT = wrap || THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t;
    };
    const std = o => new THREE.MeshStandardMaterial(o);
    // Chèn vào shader: n = pháp tuyến thế giới. Bi: phần dưới khuất đèn và bị chính bóng của nó che nên tối dần. Băng: mặt dưới nhận ánh nỉ hắt lên.
    const inject = (m, code, key) => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ vec3 wN = inverseTransformDirection(normal, viewMatrix); ' + code + ' }'); }; m.customProgramCacheKey = () => key; return m; };
    const BALL_AO = 'float g = smoothstep(-1.0, 0.45, wN.y); reflectedLight.indirectDiffuse *= mix(0.16, 1.0, g); reflectedLight.indirectSpecular *= mix(0.30, 1.0, g);\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect *= mix(0.40, 1.0, g);\n#endif\n';
    // Mặt vát thành gỗ và mũi băng ở xa hẹp hơn một điểm ảnh: pháp tuyến quay cả chục độ trong một điểm ảnh nên sáng tối đọng thành chấm li ti mà MSAA không khử được.
    // Đo độ quay của pháp tuyến trên mỗi điểm ảnh; quá nhanh thì ngả dần pháp tuyến lên trên cho bằng màu mặt trên. Chỉ áp cho mép quay lưng về phía mắt; mặt phẳng, mặt vát nhìn gần hay quay về phía mắt và góc nhìn từ trên giữ nguyên.
    // outer = nửa kích thước bàn: thành gỗ lấy hướng mép theo vị trí, vì pháp tuyến nội suy ở viền bị MSAA kéo lệch có khi lật ngược.
    const thinBevel = (m, outer) => {
      const f = m.onBeforeCompile; m.onBeforeCompile = sh => { f(sh); if (outer) { sh.uniforms.uHalf = { value: outer }; sh.fragmentShader = 'uniform vec2 uHalf;\n' + sh.fragmentShader; } sh.fragmentShader = sh.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `
{ vec3 gn = normalize(vNormal), up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, wv = (vec4(vViewPosition, 0.0) * viewMatrix).xyz; vec2 hn = ` + (outer ? `(cameraPosition - wv).xz; hn = abs(hn.x) - uHalf.x > abs(hn.y) - uHalf.y ? vec2(hn.x, 0.0) : vec2(0.0, hn.y);` : `(vec4(gn, 0.0) * viewMatrix).xz;`) + `
  float away = -dot(hn, wv.xz) / max(1e-5, length(hn) * length(wv.xz)), k = smoothstep(0.18, 0.50, length(fwidth(gn))) * smoothstep(-0.02, 0.08, away) * (1.0 - smoothstep(0.75, 0.95, wv.y / length(wv))) * step(0.0, cameraPosition.y - wv.y);
  normal = normalize(mix(normal, up, k)); nonPerturbedNormal = normalize(mix(nonPerturbedNormal, up, k)); }
#include <clearcoat_normal_fragment_begin>`); }; return m;
    };
    // Thân, chân bàn: ánh đèn rọi xuống thảm quanh bàn rồi hắt ngược lên, màu nâu đỏ của thảm, càng gần sàn càng rõ
    const FLOOR_GI = k => 'float wy = cameraPosition.y - (vec4(vViewPosition, 0.0) * viewMatrix).y; reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.90, 0.65, 0.53) * ' + k.toFixed(2) + ' * smoothstep(0.80, -0.70, wN.y) * mix(1.0, 0.55, smoothstep(-0.75, -0.05, wy));';
    const CUSH_GI = 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.30, 0.285, 0.26) * smoothstep(0.35, -0.55, wN.y);';
    // vật liệu bóng có lớp véc-ni; máy yếu dùng Standard
    const gloss = o => { if (Q.phys) return new THREE.MeshPhysicalMaterial(o); const p = Object.assign({}, o); if (p.clearcoat) p.roughness = Math.min(p.roughness, 0.16 + (p.clearcoatRoughness || 0)); delete p.clearcoat; delete p.clearcoatRoughness; delete p.sheen; delete p.sheenRoughness; delete p.sheenColor; return new THREE.MeshStandardMaterial(p); };
    function disposeTree(g) {
      if (!g) return; const mats = new Set(), texs = new Set();
      g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) mats.add(m); });
      mats.forEach(m => { for (const k in m) if (m[k] && m[k].isTexture && k !== 'envMap') texs.add(m[k]); m.dispose(); });
      texs.forEach(t => t.dispose()); if (g.parent) g.parent.remove(g);
    }
    const mesh = (g, m, parent, o) => { const k = new THREE.Mesh(g, m); if (o) { if (o.p) k.position.set(o.p[0], o.p[1], o.p[2]); if (o.r) k.rotation.set(o.r[0], o.r[1], o.r[2]); if (o.cast) k.castShadow = true; if (o.recv) k.receiveShadow = true; } if (parent) parent.add(k); return k; };

    // Gộp các mesh tĩnh cùng vật liệu thành một để giảm lệnh vẽ
    function mergeStatic(root, keep) {
      root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), gs = new Map(), mt = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
      const walk = o => { if (keep && keep.includes(o)) return; if (o.isMesh) { const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join(); if (!gs.has(k)) gs.set(k, []); gs.get(k).push(o); } o.children.forEach(walk); }; walk(root);
      const dead = new Set();
      for (const L of gs.values()) {
        if (L.length < 2) continue; const col = !!L[0].geometry.attributes.color, P = [], N = [], U = [], C = [];
        for (const o of L) {
          const g = o.geometry, ix = g.index, n = ix ? ix.count : g.attributes.position.count, p = g.attributes.position, q = g.attributes.normal, t = g.attributes.uv, c = g.attributes.color; mt.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(mt);
          for (let i = 0; i < n; i++) { const j = ix ? ix.getX(i) : i; v.fromBufferAttribute(p, j).applyMatrix4(mt); P.push(v.x, v.y, v.z); v.fromBufferAttribute(q, j).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(t.getX(j), t.getY(j)); if (col) C.push(c.getX(j), c.getY(j), c.getZ(j)); }
          dead.add(g); o.parent.remove(o); for (const h of o.children.slice()) root.attach(h);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        const m = new THREE.Mesh(g, L[0].material); m.castShadow = L[0].castShadow; m.receiveShadow = L[0].receiveShadow; m.renderOrder = L[0].renderOrder; root.add(m);
      }
      dead.forEach(g => g.dispose());
    }
    // ------------------------------------------------------------ env map: phòng tối, 3 chụp đèn, dải sáng tường
    const lampX = [-0.78, 0, 0.78];
    function makeEnv(clothCol) {
      const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), bin = [];
      const add = (g, col, k, p, r) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }); bin.push(g, m); const q = new THREE.Mesh(g, m); q.position.set(...p); if (r) q.rotation.set(...r); s.add(q); };
      add(new THREE.BoxGeometry(8.6, 3.1, 7), '#1d1a17', 0.75, [0, 0.75, 0]);
      if (clothCol) add(new THREE.PlaneGeometry(7, 5), new THREE.Color(clothCol).lerp(new THREE.Color('#d8dcdf'), 0.16), 0.95, [0, -0.55, 0], [PI / 2, 0, 0]); // nỉ sáng hắt ngược lên bi và mặt dưới băng
      for (const x of lampX) { add(new THREE.CircleGeometry(0.20, 32), '#ffe9c8', 15, [x, 1.32, 0], [PI / 2, 0, 0]); add(new THREE.CylinderGeometry(0.10, 0.24, 0.16, 32, 1, true), '#14120f', 1, [x, 1.41, 0]); }
      for (const [x, z, ry] of [[4.2, -1.7, -PI / 2], [4.2, 1.7, -PI / 2], [-4.2, -1.7, PI / 2], [-4.2, 1.7, PI / 2], [-1.9, -3.4, 0], [1.9, -3.4, 0], [-1.9, 3.4, PI], [1.9, 3.4, PI]])
        add(new THREE.PlaneGeometry(0.5, 1.3), '#ffb56a', 0.8, [x, 1.0, z], [0, ry, 0]);
      const rt = pm.fromScene(s, 0.004, 0.05, 20); pm.dispose(); bin.forEach(b => b.dispose()); return rt;
    }
    env = makeEnv(); scene.environment = env.texture; let envT = makeEnv(theme.cloth);

    function setTableEnv() { const o = envT; envT = makeEnv(theme.cloth); for (const i in balls) balls[i].mesh.material.envMap = envT.texture; o.dispose(); }
    // ------------------------------------------------------------ đèn
    const lights = new THREE.Group(); scene.add(lights);
    const key = new THREE.SpotLight('#fff0d8', 17, 0, 0.66, 0.75, 2); key.position.set(0, 2.25, 0); key.target.position.set(0, 0, 0); lights.add(key, key.target);
    key.shadow.camera.near = 0.9; key.shadow.camera.far = 3.4; key.shadow.bias = -0.0002; key.shadow.normalBias = 0.003; key.shadow.radius = 5;
    const sideLights = [-0.78, 0.78].map(x => { const l = new THREE.SpotLight('#ffe6c0', 2.7, 0, 1.15, 0.9, 2); l.position.set(x, LAMP_Y - 0.02, 0); l.target.position.set(x, 0, 0); lights.add(l, l.target); return l; });
    const hemi = new THREE.HemisphereLight('#b9c4d6', '#3a2415', 0.28); lights.add(hemi);
    function applyShadow() {
      renderer.shadowMap.enabled = !!Q.shadow; key.castShadow = !!Q.shadow;
      if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
      if (Q.shadow) key.shadow.mapSize.set(Q.shadow, Q.shadow); renderer.shadowMap.needsUpdate = true;
    }

    // ------------------------------------------------------------ phòng
    let lampG = null, lampMats = [];
    function buildRoom() {
      disposeTree(roomG); roomG = new THREE.Group(); scene.add(roomG); lampMats = [];
      const S = qName === 'low' ? 512 : 1024;
      // sàn gỗ sồi sẫm: ván so le
      const r = rng(5), rows = 12, tint = []; for (let i = 0; i < rows; i++) tint.push([r(), r() * 0.8 + 0.1, r(), r()]);
      const fc = pixels(S, S, (x, y, o) => {
        const v = y / S * rows, row = v | 0, fv = v - row, t = tint[row]; let u = x / S + t[1]; const half = (u * 2 | 0) & 1, fu = (u * 2) % 1;
        const n = noise(x / S * 10 + row * 13, y / S * 260, 256, 256), n2 = noise(x / S * 5 + row * 7 + half * 31, v * 3.1), k = 0.62 + 0.4 * (half ? t[0] : t[2]) + 0.35 * (n - 0.5) + 0.4 * (n2 - 0.5);
        const gap = Math.min(smooth(0, 0.035, Math.min(fv, 1 - fv)), smooth(0, 0.004, Math.min(fu, 1 - fu))) * 0.75 + 0.25;
        o[0] = 104 * k * gap; o[1] = 67 * k * gap; o[2] = 42 * k * gap;
      });
      const fm = std({ map: tex(fc, true, [ROOM.x * 2 / 1.9, ROOM.z * 2 / 1.9]), roughness: 0.42, envMapIntensity: 0.55 });
      mesh(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.z * 2), fm, roomG, { p: [0, FLOOR, 0], r: [-PI / 2, 0, 0], recv: true });
      // thảm: viền kép, nền than ấm
      const rw = 1024, rh = 704, rc = mkCanvas(rw, rh), g = rc.getContext('2d');
      g.fillStyle = '#2a1f1d'; g.fillRect(0, 0, rw, rh); g.fillStyle = '#5c2420'; g.fillRect(16, 16, rw - 32, rh - 32);
      g.strokeStyle = '#b98d4c'; g.lineWidth = 5; g.strokeRect(34, 34, rw - 68, rh - 68); g.fillStyle = '#231d1f'; g.fillRect(64, 64, rw - 128, rh - 128); g.lineWidth = 2; g.strokeRect(72, 72, rw - 144, rh - 144);
      g.fillStyle = '#b98d4c'; // hoa văn quả trám trên viền
      const dia = (x, y, s) => { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.fill(); };
      for (let x = 50; x < rw - 40; x += 33) { dia(x, 49.5, 6); dia(x, rh - 49.5, 6); } for (let y = 82; y < rh - 70; y += 33) { dia(49.5, y, 6); dia(rw - 49.5, y, 6); }
      g.strokeStyle = 'rgba(185,141,76,.16)'; g.lineWidth = 2; for (let x = 104; x < rw - 90; x += 58) for (let y = 110; y < rh - 90; y += 58) { g.beginPath(); g.moveTo(x, y - 18); g.lineTo(x + 18, y); g.lineTo(x, y + 18); g.lineTo(x - 18, y); g.closePath(); g.stroke(); }
      const id = g.getImageData(0, 0, rw, rh), d = id.data; for (let i = 0; i < d.length; i += 4) { const k = 0.8 + 0.4 * NT[(i * 7 >> 2) & 65535]; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } g.putImageData(id, 0, 0);
      const rug = loft(roundRect(2.15, 1.48, 0.02, 2), null, [{ i: 0, y: FLOOR }, { i: 0.004, y: FLOOR + 0.012 }], (x, y, z) => [x / 4.3 + 0.5, z / 2.96 + 0.5]);
      mesh(rug, std({ map: tex(rc, true), roughness: 1, envMapIntensity: 0.35 }), roomG, { recv: true });

      // tường: vẽ sẵn ánh đèn hắt (rẻ, không tốn đèn thật)
      const wallTex = (len, spots) => {
        const w = 1024, h = 384, hm = ROOM.top - FLOOR, py = y => (ROOM.top - y) / hm * h, pan = py(0.22), c = mkCanvas(w, h), q = c.getContext('2d');
        const gr = q.createLinearGradient(0, 0, 0, pan); gr.addColorStop(0, '#0e1715'); gr.addColorStop(1, '#1b2b27'); q.fillStyle = gr; q.fillRect(0, 0, w, pan);
        q.fillStyle = '#2a180e'; q.fillRect(0, pan, w, h - pan);
        const pw = w / Math.round(len / 0.62);
        for (let x = 0; x < w - 1; x += pw) { // ván ốp chân tường
          q.fillStyle = '#331e12'; q.fillRect(x + 6, pan + 16, pw - 12, h - pan - 44); q.fillStyle = '#24140c'; q.fillRect(x + 11, pan + 21, pw - 22, h - pan - 54);
          q.fillStyle = 'rgba(255,190,120,.10)'; q.fillRect(x + 11, h - 34, pw - 22, 1.5); q.fillRect(x + 6, pan + 16, pw - 12, 1.2);
        }
        q.fillStyle = '#4a2c1a'; q.fillRect(0, pan - 3, w, 9); q.fillStyle = 'rgba(255,205,150,.28)'; q.fillRect(0, pan - 3, w, 1.5); q.fillStyle = '#160c07'; q.fillRect(0, pan + 6, w, 4); q.fillStyle = '#3a2113'; q.fillRect(0, h - 22, w, 22); q.fillStyle = 'rgba(255,205,150,.14)'; q.fillRect(0, h - 22, w, 1.5);
        q.globalCompositeOperation = 'lighter';
        for (const s of spots) { const x = (s + len / 2) / len * w, y = py(1.22); for (const [ry, k] of [[210, 0.50], [90, 0.55]]) { const e = q.createRadialGradient(0, 0, 0, 0, 0, 1); e.addColorStop(0, 'rgba(255,170,90,' + k + ')'); e.addColorStop(0.35, 'rgba(210,120,55,' + k * 0.35 + ')'); e.addColorStop(1, 'rgba(120,60,20,0)'); q.save(); q.translate(x, y); q.scale(ry * 0.62, ry); q.fillStyle = e; q.fillRect(-1, -1, 2, 2); q.restore(); } }
        q.globalCompositeOperation = 'source-over';
        const im = q.getImageData(0, 0, w, h), a = im.data; for (let i = 0; i < a.length; i += 4) { const k = 0.93 + 0.14 * NT[(i * 13 >> 2) & 65535]; a[i] *= k; a[i + 1] *= k; a[i + 2] *= k; } q.putImageData(im, 0, 0);
        return tex(c, true);
      };
      const hh = ROOM.top - FLOOR, cy = (ROOM.top + FLOOR) / 2, spX = [-1.75, 1.75], spZ = [-2.2, 2.2];
      const mX = new THREE.MeshBasicMaterial({ map: wallTex(ROOM.z * 2, spX) }), mZ = new THREE.MeshBasicMaterial({ map: wallTex(ROOM.x * 2, spZ) });
      const brass = std({ color: '#b8893f', metalness: 1, roughness: 0.28 }), blackM = std({ color: '#121314', metalness: 0.7, roughness: 0.38 });
      const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(2.2) }), wd = std({ map: tex(woodCanvas('#5a3018', 512, 256, 3), true), roughness: 0.35 });
      const wall = (i, m, len, x, z, ry, sp) => { const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; roomG.add(G); mesh(new THREE.PlaneGeometry(len, hh), m, G, { p: [0, cy, 0] });
        for (const s of sp) { mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.20, 20), glow, G, { p: [s, 1.22, 0.09] }); mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 20), brass, G, { p: [s, 1.33, 0.09] }); mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 20), brass, G, { p: [s, 1.11, 0.09] }); mesh(new THREE.BoxGeometry(0.04, 0.08, 0.09), brass, G, { p: [s, 1.1, 0.045] }); } return G; };
      const E = wall(0, mX, ROOM.z * 2, ROOM.x, 0, -PI / 2, spX), Wt = wall(1, mX, ROOM.z * 2, -ROOM.x, 0, PI / 2, spX), N = wall(2, mZ, ROOM.x * 2, 0, -ROOM.z, 0, spZ), So = wall(3, mZ, ROOM.x * 2, 0, ROOM.z, PI, spZ);
      mesh(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.z * 2), new THREE.MeshBasicMaterial({ color: '#0b0c0c' }), roomG, { p: [0, ROOM.top, 0], r: [PI / 2, 0, 0] });

      // giá cơ
      const rackM = ['#8a4a24', '#1d1d22', '#7a1c1c', '#c98f4e', '#23405a', '#3a2216', '#8a4a24', '#dfc79a'].map(c => std({ color: c, roughness: 0.32 }));
      const rack = G => {
        const q = new THREE.Group(); q.position.set(0, 0, 0.02); G.add(q);
        mesh(new THREE.BoxGeometry(1.0, 0.13, 0.03), wd, q, { p: [0, 1.28, 0.02] }); mesh(new THREE.BoxGeometry(1.06, 0.06, 0.13), wd, q, { p: [0, -0.02, 0.06] }); mesh(new THREE.BoxGeometry(1.0, 0.16, 0.03), wd, q, { p: [0, 0.08, 0.02] });
        const sm = rackM[7]; const sg = lathe([[0.0064, 1.45], [0.0066, 1.1], [0.0105, 0.74]], 12), bg = lathe([[0.0106, 0.74], [0.0128, 0.4], [0.0145, 0.02], [0.012, 0]], 12);
        for (let i = 0; i < 7; i++) { const x = -0.42 + i * 0.14; mesh(sg, sm, q, { p: [x, 0.012, 0.075] }); mesh(bg, rackM[i], q, { p: [x, 0.012, 0.075] }); mesh(new THREE.TorusGeometry(0.014, 0.004, 8, 16), brass, q, { p: [x, 1.28, 0.065], r: [PI / 2, 0, 0] }); }
      };
      rack(E); rack(So);
      // tranh hình học: bi, bàn, đường băng
      const poster = (G, x, kind) => {
        const c = mkCanvas(360, 480), q = c.getContext('2d'), P = [['#d9c7a3', '#b23a2a', '#1f3b4d', '#d79a2b'], ['#1c3b46', '#e0a63a', '#d8cbb0', '#b3392c'], ['#5e1f1b', '#e3d3b0', '#d79a2b', '#16242b']][kind];
        q.fillStyle = P[0]; q.fillRect(0, 0, 360, 480);
        if (kind === 0) { for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) { q.fillStyle = P[1 + (r + i) % 3]; q.beginPath(); q.arc(180 + (i - r / 2) * 58, 120 + r * 50, 27, 0, 7); q.fill(); } }
        else if (kind === 1) { q.fillStyle = P[1]; q.beginPath(); q.arc(180, 215, 120, 0, 7); q.fill(); q.fillStyle = P[2]; q.beginPath(); q.arc(180, 215, 56, 0, 7); q.fill(); q.fillStyle = '#111'; q.font = '700 84px Arial, sans-serif'; q.textAlign = 'center'; q.fillText('9', 180, 245); q.fillStyle = P[3]; q.fillRect(60, 380, 240, 10); q.fillRect(60, 402, 150, 10); }
        else { q.strokeStyle = P[1]; q.lineWidth = 7; q.strokeRect(80, 60, 200, 360); q.strokeStyle = P[2]; q.lineWidth = 4; q.beginPath(); q.moveTo(120, 380); q.lineTo(276, 210); q.lineTo(84, 110); q.lineTo(160, 64); q.stroke(); q.fillStyle = P[1]; q.beginPath(); q.arc(120, 380, 17, 0, 7); q.fill(); }
        const im = q.getImageData(0, 0, 360, 480), a = im.data; for (let i = 0; i < a.length; i += 4) { const k = 0.42 + 0.06 * NT[(i * 5 >> 2) & 65535]; a[i] *= k; a[i + 1] *= k * 0.93; a[i + 2] *= k * 0.84; } q.putImageData(im, 0, 0);
        mesh(new THREE.BoxGeometry(0.66, 0.86, 0.03), blackM, G, { p: [x, 1.12, 0.018] }); mesh(new THREE.PlaneGeometry(0.60, 0.80), new THREE.MeshBasicMaterial({ map: tex(c, true) }), G, { p: [x, 1.12, 0.035] });
      };
      poster(E, -0.98, 0); poster(E, 0.98, 1); poster(Wt, 0, 2); poster(Wt, -0.95, 1); poster(Wt, 0.95, 0); poster(N, 0, 1); poster(N, -0.95, 2); poster(N, 0.95, 0);
      // bàn cao và ghế đẩu
      const seat = std({ color: '#4d1f18', roughness: 0.5 });
      const stool = (x, z) => { const q = new THREE.Group(); q.position.set(x, FLOOR, z); roomG.add(q); mesh(lathe([[0.001, 0.80], [0.15, 0.80], [0.172, 0.785], [0.175, 0.76], [0.165, 0.735], [0.001, 0.73]], 28), seat, q); mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.012, 28), brass, q, { p: [0, 0.735, 0] }); for (let i = 0; i < 4; i++) { const t = i * PI / 2 + 0.4, l = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.75, 10), blackM); l.position.set(Math.cos(t) * 0.145, 0.37, Math.sin(t) * 0.145); l.rotation.set(Math.sin(t) * -0.12, 0, Math.cos(t) * 0.12); l.rotation.set(-Math.sin(t) * 0.11, 0, Math.cos(t) * 0.11); q.add(l); } mesh(new THREE.TorusGeometry(0.155, 0.008, 8, 28), brass, q, { p: [0, 0.26, 0], r: [PI / 2, 0, 0] }); };
      const pub = (x, z) => { const q = new THREE.Group(); q.position.set(x, FLOOR, z); roomG.add(q); mesh(lathe([[0.001, 1.07], [0.285, 1.07], [0.30, 1.058], [0.295, 1.035], [0.001, 1.03]], 40), wd, q); mesh(lathe([[0.2, 0], [0.2, 0.012], [0.05, 0.04], [0.03, 0.08], [0.028, 1.03]], 28), blackM, q); mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.13, 20), std({ color: '#c9802c', roughness: 0.08, transparent: true, opacity: 0.72 }), q, { p: [0.09, 1.135, 0.05] }); mesh(new THREE.CylinderGeometry(0.035, 0.034, 0.018, 20), std({ color: '#f1e6d0', roughness: 0.9 }), q, { p: [0.09, 1.208, 0.05] }); };
      pub(3.55, -2.75); stool(2.98, -2.85); stool(3.6, -2.1); pub(-3.55, 2.75); stool(-2.95, 2.8); stool(-3.65, 2.1);

      // đèn thả: 3 chụp đen lòng kem trên thanh đồng
      lampG = new THREE.Group(); roomG.add(lampG); lampG.position.y = LAMP_Y;
      const ig = mkCanvas(4, 64), igx = ig.getContext('2d'), igr = igx.createLinearGradient(0, 64, 0, 0); igr.addColorStop(0, '#8a7a5c'); igr.addColorStop(0.35, '#cdbb95'); igr.addColorStop(1, '#ffffff'); igx.fillStyle = igr; igx.fillRect(0, 0, 4, 64); const shade = gloss({ color: '#0f1513', roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.FrontSide }), inner = new THREE.MeshBasicMaterial({ map: tex(ig, true), color: new THREE.Color('#ffe2b4').multiplyScalar(1.15), side: THREE.BackSide }), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3dc').multiplyScalar(4) }), lb = brass.clone();
      const prof = [[0.232, 0], [0.236, 0.006], [0.215, 0.05], [0.165, 0.105], [0.10, 0.145], [0.055, 0.17], [0.045, 0.20], [0.03, 0.215], [0.001, 0.216]], pin = prof.slice(0, 6).map(p => [p[0] - 0.002, p[1]]).concat([[0.001, 0.171]]);
      const gs = lathe(prof, 48), gi = lathe(pin, 48), gt = new THREE.TorusGeometry(0.234, 0.0035, 8, 64), gb = new THREE.SphereGeometry(0.045, 20, 14);
      for (const x of lampX) { mesh(gs, shade, lampG, { p: [x, 0, 0] }); mesh(gi, inner, lampG, { p: [x, 0, 0] }); mesh(gt, lb, lampG, { p: [x, 0.002, 0], r: [PI / 2, 0, 0] }); mesh(gb, bulb, lampG, { p: [x, 0.085, 0] }); mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 12), lb, lampG, { p: [x, 0.26, 0] }); }
      mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.0, 16), lb, lampG, { p: [0, 0.31, 0], r: [0, 0, PI / 2] });
      for (const x of [-1, 1]) { mesh(new THREE.SphereGeometry(0.024, 16, 12), lb, lampG, { p: [x, 0.31, 0] }); mesh(new THREE.CylinderGeometry(0.004, 0.004, ROOM.top - LAMP_Y - 0.31, 8), lb, lampG, { p: [x * 0.6, (ROOM.top - LAMP_Y + 0.31) / 2, 0] }); }
      lampMats = [shade, inner, bulb, lb]; mergeStatic(lampG); mergeStatic(roomG, [lampG]);
    }

    // ------------------------------------------------------------ bàn
    let M = {}, legsG = null, chalks = [];
    function buildTable() {
      disposeTree(tableG); tableG = new THREE.Group(); scene.add(tableG);
      const { a, b, cushionDepth: dep, railWidth: rwid, railTop: top, noseH } = T, bx = a + dep, bz = b + dep, ox = bx + rwid, oz = bz + rwid;
      const n = Q.phys ? 512 : 256, r = rng(11), wear = rng(3);
      // nỉ: vân dệt chéo + sợi lông
      const per = n / 8, weave = (x, y) => { const p = Math.sin((x + y) / 8 * 2 * PI) * 0.5, q = Math.sin((x - y) / 8 * 2 * PI) * 0.35; return p + q + (NT[(x * 131 + y * 977) & 65535] - 0.5) * 1.3 + (noise(x / 4, y / 14, n / 4, 256) - 0.5) * 0.8; };
      const clothMap = (() => { const c = pixels(n, n, (x, y, o) => { const v = 222 + weave(x, y) * 11 + (noise(x / 32, y / 32, n / 32, n / 32) - 0.5) * 4; o[0] = o[1] = o[2] = v; }); return c; })();
      const TS = 0.11; // một ô texture = 11 cm
      const cm = tex(clothMap, true, [1 / TS, 1 / TS]), cn = tex(normalCanvas(n, weave, 0.55), false, [1 / TS, 1 / TS]);
      const clothO = { color: theme.cloth, map: cm, normalMap: cn, normalScale: new THREE.Vector2(0.42, 0.42), roughness: 0.94, envMapIntensity: 0.24 };
      M.cloth = qName === 'high' ? new THREE.MeshPhysicalMaterial(Object.assign({ sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(theme.cloth).lerp(new THREE.Color('#fff'), 0.35) }, clothO)) : std(clothO);
      M.cush = thinBevel(inject(std(Object.assign({}, clothO)), CUSH_GI, 'cush'));
      M.woodTex = tex(woodCanvas(theme.wood, Q.tex, Q.tex, 1), true, [1 / 1.1, 1 / 0.42], THREE.MirroredRepeatWrapping);
      M.wood = gloss({ map: M.woodTex, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.13, envMapIntensity: 0.6 }); thinBevel(inject(M.wood, FLOOR_GI(0.22), 'wood' + Q.phys), new THREE.Vector2(ox, oz));
      M.body = gloss({ map: M.woodTex, color: '#b9aca4', roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.18, envMapIntensity: 1.5 }); inject(M.body, FLOOR_GI(1.05), 'body' + Q.phys);
      const lea = normalCanvas(256, (x, y) => { const t = noise(x / 5, y / 5, 256 / 5 | 0, 256 / 5 | 0); return t * 1.5 + NT[(x + y * 256) & 65535] * 0.25; }, 0.9);
      M.liner = std({ color: '#17150f', roughness: 0.52, normalMap: tex(lea, false, [14, 14]), normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.9 });
      M.liner2 = M.liner.clone(); M.liner2.side = THREE.BackSide; const bag = std({ color: '#2c1b12', vertexColors: true, roughness: 0.75, side: THREE.BackSide, normalMap: tex(lea, false, [6, 2]), envMapIntensity: 0.25 });
      const slate = std({ color: '#3c4043', roughness: 0.8, side: THREE.BackSide, envMapIntensity: 0.3 });
      const lip = std({ color: theme.cloth, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.3 }); M.lip = lip;
      const pearl = gloss({ color: '#ece6d6', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1 });
      const metal = std({ color: '#a8854a', metalness: 1, roughness: 0.3 });

      // mặt nỉ khoét lỗ (phần ngoài nằm khuất dưới gỗ)
      // Lưới tự chia: ô chữ nhật chung đỉnh, quanh mỗi lỗ là vành nối cung tròn với 4 góc ô. Không có tam giác mảnh nên không hở khe.
      const ex = ox - 0.02, ez = oz - 0.02, bed = (() => {
        const pc = T.pockets.find(p => p.sx === 1 && p.sz === 1), ps = T.pockets.find(p => p.sx === 0 && p.sz === 1), hw = Math.max(pc.r, ps.r) + 0.012, z0 = Math.min(pc.z, ps.z) - hw, z1 = Math.max(pc.z, ps.z) + hw;
        const span = (u, v, n) => { const o = []; for (let i = 0; i < n; i++) o.push(lerp(u, v, i / n)); return o; }, both = h => h.slice().reverse().map(v => -v).concat(h);
        const xs = both([hw].concat(span(hw, pc.x - hw, 4).slice(1), [pc.x - hw, pc.x + hw, ex])), zs = both([z0 / 3, z0, z1, ez]);
        const pos = [], uv = [], nor = [], ix = [], vert = (x, z) => { pos.push(x, 0, z); uv.push(x, -z); nor.push(0, 1, 0); return pos.length / 3 - 1; };
        const id = zs.map(z => xs.map(x => vert(x, z))), tri = (p, q, w) => { const c = (pos[q * 3 + 2] - pos[p * 3 + 2]) * (pos[w * 3] - pos[p * 3]) - (pos[q * 3] - pos[p * 3]) * (pos[w * 3 + 2] - pos[p * 3 + 2]); if (c > 0) ix.push(p, q, w); else ix.push(p, w, q); };
        for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
          const A = id[j][i], Bb = id[j][i + 1], C = id[j + 1][i + 1], D = id[j + 1][i], p = T.pockets.find(k => k.x > xs[i] && k.x < xs[i + 1] && k.z > zs[j] && k.z < zs[j + 1]);
          if (!p) { tri(A, Bb, C); tri(A, C, D); continue; }
          const N = 64, cor = [C, D, A, Bb], arcV = []; for (let k = 0; k < N; k++) arcV.push(vert(p.x + (p.r + 0.002) * Math.cos(k / N * 2 * PI), p.z + (p.r + 0.002) * Math.sin(k / N * 2 * PI)));
          for (let k = 0; k < N; k++) { const c = k / (N / 4) | 0; tri(arcV[k], arcV[(k + 1) % N], cor[c]); if (k % (N / 4) === 0) tri(arcV[k], cor[c], cor[(c + 3) % 4]); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
      })();
      mesh(bed, M.cloth, tableG, { recv: true });

      // lớp phủ: tối dần sát băng, vết lơ, vệt mòn chỗ phá
      const ow = 1024, oh = Math.round(ow * bz / bx), oc = mkCanvas(ow, oh), g = oc.getContext('2d'), sc = ow / (2 * bx), X = x => (x + bx) * sc, Z = z => (z + bz) * sc;
      const im = g.createImageData(ow, oh), D = im.data;
      for (let y = 0, k = 0; y < oh; y++) for (let x = 0; x < ow; x++, k += 4) { const px = x / sc - bx, pz = y / sc - bz, e = Math.min(a - Math.abs(px), b - Math.abs(pz)); const ao = 0.62 * Math.exp(-Math.max(0, e + 0.012) / 0.020) + 0.10 * Math.exp(-Math.max(0, e) / 0.10); D[k + 3] = 255 * clamp(ao, 0, 0.75); }
      g.putImageData(im, 0, 0);
      for (let i = 0; i < 26; i++) { const x = X((wear() * 2 - 1) * a * 0.92), y = Z((wear() * 2 - 1) * b * 0.88), s = 4 + wear() * 9, e = g.createRadialGradient(x, y, 0, x, y, s); e.addColorStop(0, 'rgba(190,215,235,' + (0.03 + wear() * 0.05) + ')'); e.addColorStop(1, 'rgba(190,215,235,0)'); g.fillStyle = e; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
      { const x = X(T.footX), y = Z(0), e = g.createRadialGradient(x, y, 0, x, y, 60); e.addColorStop(0, 'rgba(235,240,245,.07)'); e.addColorStop(1, 'rgba(235,240,245,0)'); g.fillStyle = e; g.fillRect(x - 60, y - 60, 120, 120); }
      g.strokeStyle = 'rgba(235,240,245,.022)'; g.lineWidth = 1.4; for (let i = 0; i < 14; i++) { const y0 = Z(0) + (wear() - 0.5) * 26; g.beginPath(); g.moveTo(X(T.headX) + (wear() - 0.5) * 60, y0); g.lineTo(X(T.footX) - 12, Z(0) + (wear() - 0.5) * 8); g.stroke(); }
      g.globalCompositeOperation = 'destination-out'; for (const p of T.pockets) { g.beginPath(); g.arc(X(p.x), Z(p.z), (p.r + 0.002) * sc, 0, 7); g.fill(); }
      const flat = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, o));
      const ov = new THREE.PlaneGeometry(2 * bx, 2 * bz); ov.rotateX(-PI / 2); mesh(ov, flat({ map: tex(oc, true) }), tableG, { p: [0, 0.0002, 0] }).renderOrder = 1;
      // vạch đầu bàn, chấm
      const mark = flat({ color: '#dfe8ec', opacity: 0.62 }); const hl = new THREE.PlaneGeometry(0.003, 2 * b); hl.rotateX(-PI / 2); mesh(hl, mark, tableG, { p: [T.headX, 0.0004, 0] }).renderOrder = 2;
      const dot = (x, rr, m) => { const q = new THREE.CircleGeometry(rr, 28); q.rotateX(-PI / 2); mesh(q, m, tableG, { p: [x, 0.0005, 0] }).renderOrder = 2; };
      const spotM = flat({ color: '#0f1113', opacity: 0.85 }); dot(T.footX, 0.0085, spotM); dot(T.headX, 0.0055, spotM); dot(0, 0.0035, spotM);

      // băng: mũi ở noseH, mặt dưới xiên vào trong, hàm cắt nghiêng nhẹ xuống
      const LV = [[0.031, 0.0095, 0.0002], [0.023, 0.0072, 0.010], [0.0072, 0.0026, noseH - 0.0075], [0.0022, 0.0011, noseH - 0.0032], [0.0004, 0.0003, noseH - 0.0012], [0, 0, noseH], [0.0005, 0.0005, noseH + 0.0011], [0.002, 0.0018, noseH + 0.0021], [0.0046, 0.004, noseH + 0.0027]];
      const isect = (p, d, q, e) => { const k = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0]); return [p[0] + d[0] * k, p[1] + d[1] * k]; };
      for (const c of T.cushions) {
        const P = c.pts.map(p => [p.x, p.z]), sub = (p, q) => { const x = p[0] - q[0], z = p[1] - q[1], l = Math.hypot(x, z); return [x / l, z / l]; };
        const t = sub(P[2], P[1]), cx = (P[0][0] + P[1][0] + P[2][0] + P[3][0]) / 4, cz = (P[0][1] + P[1][1] + P[2][1] + P[3][1]) / 4;
        const inn = (p, d) => { let q = [-d[1], d[0]]; if ((cx - p[0]) * q[0] + (cz - p[1]) * q[1] < 0) q = [-q[0], -q[1]]; return q; };
        const nb = inn(P[1], t), bk = [P[0][0] + nb[0] * 0.0012, P[0][1] + nb[1] * 0.0012], j1 = sub(P[0], P[1]), j2 = sub(P[3], P[2]), n1 = inn(P[1], j1), n2 = inn(P[2], j2);
        // lưng băng lấn 1,2 mm vào gỗ, thấp hơn mặt gỗ 0,2 mm: kín khe đen ở mối ghép mà không trùng mặt
        const rings = LV.map(([d, dj, y]) => {
          const rl = [P[1][0] + nb[0] * d, P[1][1] + nb[1] * d], q1 = [P[1][0] + n1[0] * dj, P[1][1] + n1[1] * dj], q2 = [P[2][0] + n2[0] * dj, P[2][1] + n2[1] * dj];
          const A = isect(bk, t, q1, j1), C1 = isect(rl, t, q1, j1), C2 = isect(rl, t, q2, j2), Z2 = isect(bk, t, q2, j2), f = 0.0055, o = [A];
          const fil = (c, u, v) => { for (let i = 0; i <= 5; i++) { const s = i / 5, k0 = (1 - s) * (1 - s) * f, k1 = s * s * f; o.push([c[0] + u[0] * k0 + v[0] * k1, c[1] + u[1] * k0 + v[1] * k1]); } };
          fil(C1, j1, t); fil(C2, [-t[0], -t[1]], j2); o.push(Z2);
          const yb = y > noseH ? lerp(noseH, top - 0.0002, (y - noseH) / 0.0027) : y;
          return o.map(p => { const e = clamp(((p[0] - rl[0]) * nb[0] + (p[1] - rl[1]) * nb[1]) / (dep - d), 0, 1); return [p[0], lerp(y, yb, e), p[1]]; });
        });
        const pos = [], uv = [], tri = (p, q, s) => { // tự hướng ra ngoài theo tâm khối
          const nx = (q[1] - p[1]) * (s[2] - p[2]) - (q[2] - p[2]) * (s[1] - p[1]), ny = (q[2] - p[2]) * (s[0] - p[0]) - (q[0] - p[0]) * (s[2] - p[2]), nz = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
          if (nx * (p[0] - cx) + ny * (p[1] - 0.02) + nz * (p[2] - cz) < 0) { const h = q; q = s; s = h; }
          for (const v of [p, q, s]) { pos.push(v[0], v[1], v[2]); uv.push(v[0] * t[0] + v[2] * t[1], v[0] * nb[0] + v[2] * nb[1] - v[1]); }
        };
        for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i + 1 < rings[k].length; i++) { tri(rings[k][i], rings[k][i + 1], rings[k + 1][i + 1]); tri(rings[k][i], rings[k + 1][i + 1], rings[k + 1][i]); }
        const L = rings[rings.length - 1]; for (let i = 1; i + 1 < L.length; i++) tri(L[0], L[i], L[i + 1]);
        mesh(crease(pos, uv, 40), M.cush, tableG, { recv: true }); // không đổ bóng: mũi băng cong tự đổ bóng sinh răng cưa, bóng dưới băng đã có lớp phủ
      }

      // gỗ rail: 4 thanh ghép mòi 45°, khoét theo lỗ
      const LW = 0.011, corner = T.pockets.find(p => p.sx === 1 && p.sz === 1), side = T.pockets.find(p => p.sx === 0 && p.sz === 1), Rc = 0.055, rw = corner.r + LW, bev = 0.011, tiny = 0.08;
      const arc = (cx, cz, rr, t0, t1, m, w, o, ow) => { for (let i = 0; i <= m; i++) { const t = lerp(t0, t1, i / m); o.push([cx + rr * Math.cos(t), cz + rr * Math.sin(t)]); ow.push(w); } };
      const railShape = (hx, hz, back, cc1, cc2, sd) => { // thanh song song trục 1: hx = mép ngoài dọc, hz = mép ngoài ngang
        const o = [], w = [], th0 = Math.asin((back - cc2) / rw);        // giao cung lỗ góc với lưng băng
        // nửa dương: từ giữa ra góc
        if (sd) { const ts = Math.asin((back - sd.z) / (sd.r + LW)); arc(0, sd.z, sd.r + LW, PI / 2, ts, 14, tiny, o, w); w[w.length - 1] = 0.01; }
        const ib = w.length; arc(cc1, cc2, rw, PI - th0, PI / 4, 16, tiny, o, w); w[ib] = 0.01; // mép giáp băng gần như không vát: mặt vát tí hon ở đó đọng thành chấm đen, chấm trắng
        arc(hx - Rc, hz - Rc, Rc, PI / 4, PI / 2, 7, 1, o, w); w[w.length - 8] = { d: [-Math.SQRT1_2, -Math.SQRT1_2] }; // ở mòi 45°: vát trượt dọc đường ghép
        const m = o.map((p, i) => [[-p[0], p[1]], w[i].d ? { d: [-w[i].d[0], w[i].d[1]] } : w[i]]).reverse(); if (sd) m.pop();
        for (const [p, k] of m) { o.push(p); w.push(k); } return [o, w];
      };
      const lvl = rounded(-0.052, top, bev, 0.006, 6);
      const dm = (w, f) => w.map(v => v.d ? { d: f(v.d) } : v), [lo, lw] = railShape(ox, oz, bz, corner.x, corner.z, side), [so, sw] = railShape(oz, ox, bx, corner.z, corner.x, null);
      for (const s of [-1, 1]) {
        mesh(loft(lo.map(p => [p[0], p[1] * s]), dm(lw, d => [d[0], d[1] * s]), lvl, (x, y, z) => [x + s * 0.37, Math.abs(z) - y], { crease: 32 }), M.wood, tableG, { cast: true, recv: true });
        mesh(loft(so.map(p => [p[1] * s, p[0]]), dm(sw, d => [d[1] * s, d[0]]), lvl, (x, y, z) => [z + s * 0.21 + 0.6, Math.abs(x) - y + 0.11], { crease: 32 }), M.wood, tableG, { cast: true, recv: true });
      }
      // viền lỗ cao su/da + lòng lỗ + túi
      for (const p of T.pockets) {
        const tails = []; for (const c of T.cushions) for (const e of [c.pts[0], c.pts[3]]) if (Math.hypot(e.x - p.x, e.z - p.z) < p.r * 1.3) tails.push(e);
        const ax = Math.atan2(p.sz, p.kind === 'side' ? 0 : p.sx), ang = e => wrapPi(Math.atan2(e.z - p.z, e.x - p.x) - ax);
        tails.sort((u, v) => ang(u) - ang(v)); const [t0, t1] = [tails[0], tails[tails.length - 1]], a0 = ang(t0), a1 = ang(t1), d0 = Math.hypot(t0.x - p.x, t0.z - p.z);
        const o = [], w = [], N = 44, ro = p.r + LW + 0.0004;
        for (let i = 0; i <= N; i++) { const t = lerp(a0, a1, i / N), e = Math.min(t - a0, a1 - t), rr = lerp(d0, p.r, smooth(0, 0.55, e)); o.push([p.x + rr * Math.cos(ax + t), p.z + rr * Math.sin(ax + t)]); w.push(i === 0 || i === N ? 0.3 : 1); }
        const back = p.kind === 'side' ? bz - Math.abs(p.z) : null, aO = p.kind === 'side' ? PI / 2 - Math.asin(back / ro) : 3 * PI / 4 - Math.asin((bz - Math.abs(p.z)) / ro); // góc giao vòng ngoài với lưng băng
        for (let i = 0; i <= N; i++) { const t = lerp(aO, -aO, i / N); o.push([p.x + ro * Math.cos(ax + t), p.z + ro * Math.sin(ax + t)]); w.push(i === 0 || i === N ? 0.2 : 0.3); }
        mesh(loft(o, w, rounded(-0.001, top + 0.0022, 0.0045, 0, 5), (x, y, z) => [x, z - y], { crease: 50 }), M.liner, tableG, { cast: true, recv: true });
        const q = new THREE.Group(); q.position.set(p.x, 0, p.z); tableG.add(q);
        const half = p.kind === 'side' ? 1.28 : 1.05, face = Math.atan2(-p.sx, -p.sz), part = (pts, m, h, f) => { const g = new THREE.LatheGeometry(pts.map(v => new THREE.Vector2(v[0], v[1])), 48, f - h, 2 * h); return mesh(g, m, q, { recv: true }); };
        part([[p.r + 0.0025, 0.0001], [p.r + 0.0008, -0.0006], [p.r, -0.0025], [p.r, -0.009]], lip, half, face); part([[p.r, -0.031], [p.r, -0.009]], slate, half, face);
        part([[p.r, -0.031], [p.r, 0.002]], M.liner2, PI - half, face + PI);
        const bg = lathe([[0.0005, BAG_Y], [p.r * 0.5, BAG_Y + 0.003], [p.r * 0.84, BAG_Y + 0.014], [p.r * 1.0, BAG_Y + 0.036], [p.r * 1.05, -0.10], [p.r * 1.04, -0.06], [p.r * 1.0, -0.031]], 48), bp = bg.attributes.position, bc = []; for (let i = 0; i < bp.count; i++) { const k = lerp(0.35, 1, smooth(BAG_Y - 0.01, -0.04, bp.getY(i))); bc.push(k, k, k); }
        bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); mesh(bg, bag, q, { recv: true });
        mesh(new THREE.TorusGeometry(p.r, 0.0022, 8, 48), metal, q, { p: [0, -0.032, 0], r: [PI / 2, 0, 0] });
      }
      // diamond khảm trai
      const dg = (() => { const k = 0.0150, m = 0.0080; const s = new THREE.Shape(); s.moveTo(k, 0); s.lineTo(0, m); s.lineTo(-k, 0); s.lineTo(0, -m); const e = new THREE.ShapeGeometry(s); e.rotateX(-PI / 2); return e; })();
      const dOut = 0.0937, pm = pearl; pm.polygonOffset = true; pm.polygonOffsetFactor = -2; pm.polygonOffsetUnits = -2;
      for (const s of [-1, 1]) { for (let k = -3; k <= 3; k++) if (k) mesh(dg, pm, tableG, { p: [k * a / 4, top + 0.0003, s * (b + dOut)], r: [0, 0, 0], recv: true }); for (let k = -1; k <= 1; k++) mesh(dg, pm, tableG, { p: [s * (a + dOut), top + 0.0003, k * b / 2], r: [0, PI / 2, 0], recv: true }); }

      // thân, nẹp đồng, chân
      const body = roundRect(ox - 0.022, oz - 0.022, 0.045, 8), uvB = (x, y, z) => [Math.abs(z) > oz - 0.08 ? x : z, y * 1.0 + 0.3];
      mesh(loft(body, null, [{ i: 0.030, y: -0.275 }, { i: 0.026, y: -0.27 }, { i: 0, y: -0.075 }, { i: 0, y: -0.045 }], uvB, { top: false, bottom: true }), M.body, tableG, { cast: true, recv: true });
      mesh(loft(roundRect(ox - 0.018, oz - 0.018, 0.047, 8), null, rounded(-0.069, -0.055, 0.003, 0.003, 3), null, { top: false }), metal, tableG, { cast: false });
      const leg = loft(roundRect(0.085, 0.085, 0.022, 5), null, [{ i: 0.034, y: FLOOR + 0.03 }, { i: 0.030, y: FLOOR + 0.05 }, { i: 0.006, y: -0.33 }, { i: 0, y: -0.31 }, { i: 0, y: -0.27 }], (x, y, z) => [y, x + z], { bottom: true });
      legsG = new THREE.Group(); tableG.add(legsG); const foot = lathe([[0.001, 0.032], [0.030, 0.032], [0.034, 0.012], [0.042, 0.006], [0.042, 0]], 28);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (a - 0.06), z = sz * (b - 0.02); mesh(leg, M.body, legsG, { p: [x, 0, z], cast: true, recv: true }); mesh(foot, metal, legsG, { p: [x, FLOOR + 0.011, z] }); }
      // cục lơ trên thành
      chalks = [];
      const chalk = (x, z, ry) => {
        const q = new THREE.Group(), m = std({ vertexColors: true, roughness: 0.9 }); q.position.set(x, top, z); q.rotation.y = ry; tableG.add(q);
        for (const [h, l, c] of [[0.0108, [{ i: 0, y: 0 }, { i: 0, y: 0.019 }], '#1f4f6e'], [0.0107, [{ i: 0, y: 0.019 }, { i: 0.0012, y: 0.0215 }], '#4ea0cc']]) { const g = loft(roundRect(h, h, 0.001, 2), null, l, null), n = g.attributes.position.count, k = new THREE.Color(c), a = []; for (let i = 0; i < n; i++) a.push(k.r, k.g, k.b); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); mesh(g, m, q, { cast: true }); }
        mergeStatic(q); chalks.push({ g: q, m, a: 1, to: 1 });
      };
      chalk(-a * 0.62, b + 0.05 + rwid * 0.72, 0.4); chalk(a * 0.38, -(b + 0.05 + rwid * 0.70), 1.1);
      mergeStatic(legsG); mergeStatic(tableG, [legsG].concat(chalks.map(c => c.g)));
      renderer.shadowMap.needsUpdate = true;
    }

    // ------------------------------------------------------------ bi
    const balls = {}; let ballGeo = null;
    const ballsG = new THREE.Group(); scene.add(ballsG);
    // Biến chung cho shader bi: vị trí mọi bi (w: 0 = bỏ qua, 1 = trơn, 2 = sọc), trục sọc, màu, kích thước bàn, vết lơ trên bi cái
    const v4 = n => Array.from({ length: n }, () => new THREE.Vector4()), v3 = n => Array.from({ length: n }, () => new THREE.Vector3());
    const BU = { uB: { value: v4(16) }, uAx: { value: v3(16) }, uC: { value: v3(16) }, uT: { value: new THREE.Vector4() }, uCl: { value: new THREE.Vector3() }, uWd: { value: new THREE.Vector3() }, uR: { value: T.R }, uPx: { value: 0.001 }, uMk: { value: v4(3) }, uMc: { value: new THREE.Vector3() } };
    for (let i = 0; i < 16; i++) { const c = new THREE.Color(i ? COLORS[i > 8 ? i - 8 : i] : '#f7f1e2'); BU.uC.value[i].set(c.r, c.g, c.b); }
    function setBounce() { // màu nỉ, gỗ mà bi phản chiếu; cùng mức sáng với mặt nỉ trong env map
      const c = new THREE.Color(theme.cloth).lerp(new THREE.Color('#d8dcdf'), 0.16), w = new THREE.Color(theme.wood);
      BU.uCl.value.set(c.r, c.g, c.b).multiplyScalar(0.95); BU.uWd.value.set(w.r, w.g, w.b).multiplyScalar(0.9); BU.uT.value.set(T.a, T.b, T.cushionDepth, T.cushionDepth + T.railWidth); BU.uR.value = T.R;
    }
    // Mức cao: dò tia từ mặt bi tới các bi khác và mặt nỉ rồi thay vào phần phản chiếu của env map.
    // Mép vật được làm mềm theo đúng bề rộng một điểm ảnh sau phản chiếu nên không răng cưa, không nhấp nháy khi bi ở xa.
    const RT_PARS = '\nuniform vec4 uB[16]; uniform vec3 uAx[16]; uniform vec3 uC[16]; uniform vec4 uT; uniform vec3 uCl, uWd; uniform float uR, uPx;\n';
    const RT = `
      float bOcc = 0.0; vec3 bGlow = vec3(0.0);
      {
        vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz), wV = (vec4(vViewPosition, 0.0) * viewMatrix).xyz; float dc = length(wV); vec3 V = wV / dc, P = cameraPosition - wV, rd = reflect(-V, wN), O = P - wN * uR;
        if (O.y > 0.0) {
          float spread = 2.0 * dc * uPx / (uR * max(dot(wN, V), 0.10)), best = 1e9, cov = 0.0, sh = 0.0, tg = rd.y < -1e-3 ? -P.y / rd.y : 1e4; vec3 hc = vec3(0.0); vec2 G = P.xz + rd.xz * tg;
          for (int i = 0; i < 16; i++) {
            if (uB[i].w < 0.5) continue; vec3 c = uB[i].xyz, oc = c - O; float d0 = dot(oc, oc); vec2 g = G - c.xz; sh = max(sh, exp(-dot(g, g) / (uR * uR * 0.9)));
            if (d0 < uR * uR) continue;
            float f = uR * uR / d0 * max(dot(wN, oc) / sqrt(d0), 0.0); bOcc += f; bGlow += uC[i] * f;
            vec3 pc = c - P; float t = dot(pc, rd); if (t <= 0.0 || t > best) continue;
            float d = sqrt(max(dot(pc, pc) - t * t, 0.0)), w = dc * uPx + t * spread, k = (1.0 - smoothstep(uR - w, uR + w, d)) * min(1.0, uR / w); if (k < 0.004) continue;
            vec3 hn = (P + rd * (t - sqrt(max(uR * uR - d * d, 0.0))) - c) / uR; best = t; cov = k;
            vec3 al = uB[i].w > 1.5 ? mix(uC[0], uC[i], 1.0 - smoothstep(0.55, 0.65, abs(dot(hn, uAx[i])))) : uC[i];
            hc = al * (0.10 + 1.05 * max(hn.y, 0.0)) + al * uCl * 0.5 * max(-hn.y, 0.0);
          }
          float m = max(abs(G.x) - uT.x, abs(G.y) - uT.y), w = 0.002 + tg * spread / max(-rd.y, 0.05);
          vec3 fl = mix(uCl * (1.0 - 0.72 * sh), uCl * 0.62, smoothstep(-w, w, m)); fl = mix(fl, uWd, smoothstep(-w, w, m - uT.z)); fl = mix(fl, vec3(0.020, 0.014, 0.011), smoothstep(-w, w, m - uT.w));
          float kf = smoothstep(-0.005, -0.07, rd.y);
          radiance = mix(mix(radiance, fl * envMapIntensity, kf), hc * envMapIntensity, cov);
          #ifdef USE_CLEARCOAT
          clearcoatRadiance = mix(mix(clearcoatRadiance, fl * envMapIntensity, kf), hc * envMapIntensity, cov);
          #endif
        }
      }
`;
    // Vết lơ: đốm phấn lem ~2 mm, viền rách, nhạt; khác hẳn chấm đỏ tròn in trên bi
    const MK_PARS = '\nuniform vec4 uMk[3]; uniform vec3 uMc;\nfloat mkH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat mkN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(mkH(i), mkH(i + vec3(1,0,0)), f.x), mix(mkH(i + vec3(0,1,0)), mkH(i + vec3(1,1,0)), f.x), f.y), mix(mix(mkH(i + vec3(0,0,1)), mkH(i + vec3(1,0,1)), f.x), mix(mkH(i + vec3(0,1,1)), mkH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n';
    const MK = '\n{ vec3 q = normalize(vOb); for (int i = 0; i < 3; i++) if (uMk[i].w > 0.01) { float d = length(q - uMk[i].xyz); if (d < 0.16) { float n = mkN(q * 38.0), n2 = mkN(q * 130.0); diffuseColor.rgb = mix(diffuseColor.rgb, uMc, uMk[i].w * (1.0 - smoothstep(0.035, 0.105, d + 0.07 * (n - 0.5))) * (0.45 + 0.55 * n2)); } } }\n';
    function ballShader(m, id) {
      const rt = qName === 'high', mk = id === 0;
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, BU); let f = sh.fragmentShader;
        f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ vec3 wN = inverseTransformDirection(normal, viewMatrix); ' + (rt ? 'reflectedLight.indirectDiffuse *= 1.0 - min(0.6, bOcc); reflectedLight.indirectDiffuse += diffuseColor.rgb * bGlow * 0.10; ' : '') + BALL_AO + ' }');
        if (rt) f = f.replace('#include <common>', '#include <common>' + RT_PARS).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>' + RT);
        if (mk) { f = f.replace('#include <common>', '#include <common>\nvarying vec3 vOb;' + MK_PARS).replace('#include <map_fragment>', '#include <map_fragment>' + MK); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = normal;'); }
        sh.fragmentShader = f;
      };
      m.customProgramCacheKey = () => 'ball' + Q.phys + rt + mk; return m;
    }
    // Vết lơ: ghi theo toạ độ gắn với bi nên xoay cùng bi; mòn dần theo quãng lăn và thời gian
    const marks = BU.uMk.value, mkP = new THREE.Vector3(), mkQ = new THREE.Quaternion(), mk = { q: new THREE.Quaternion(), ok: false, n: 0, x: 0, z: 0 };
    function clearMarks() { for (const m of marks) m.w = 0; }
    function addMark(n) { mkP.set(n[0], n[1], n[2]).applyQuaternion(mkQ.copy(mk.q).invert()).normalize(); const m = marks[mk.n++ % 3]; m.set(mkP.x, mkP.y, mkP.z, 0.62); }
    function wearMarks(dt) { const p = balls[0].mesh.position, d = Math.min(0.2, Math.hypot(p.x - mk.x, p.z - mk.z)), k = Math.exp(-dt / 25 - d / 5); mk.x = p.x; mk.z = p.z; for (const m of marks) if (m.w) { m.w *= k; if (m.w < 0.02) m.w = 0; } }

    // Bóng dưới bi, gộp mọi bi vào một lệnh vẽ: mỗi bi 1 quầng tối chỗ chạm nỉ (loại 0) + 2 vệt mờ đổ xa khỏi hai chụp đèn ngoài (loại 1)
    const shA = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4), shB = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4); shA.setUsage(THREE.DynamicDrawUsage); shB.setUsage(THREE.DynamicDrawUsage);
    const shGeo = new THREE.InstancedBufferGeometry(); shGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); shGeo.setIndex([0, 1, 2, 0, 2, 3]); shGeo.setAttribute('iA', shA); shGeo.setAttribute('iB', shB); shGeo.instanceCount = 0;
    const shMesh = new THREE.Mesh(shGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'attribute vec4 iA, iB; varying vec4 vP; void main(){ vec2 q = position.xz * iA.zw; vP = vec4(position.xz, iB.zw); gl_Position = projectionMatrix * modelViewMatrix * vec4(iA.x + q.x * iB.x - q.y * iB.y, 0.0006, iA.y + q.x * iB.y + q.y * iB.x, 1.0); }',
      fragmentShader: 'varying vec4 vP; void main(){ float r = length(vP.xy), a; if (vP.w < 0.5) a = clamp(0.95 * exp(-r * r / 0.09) + 0.55 * exp(-r * r / 0.3136), 0.0, 1.0) * smoothstep(1.0, 0.8, r); else { a = 1.0 - smoothstep(0.30, 1.0, r); a *= a * (3.0 - 2.0 * a); } gl_FragColor = vec4(0.0, 0.0, 0.0, a * vP.z); }' }));
    shMesh.frustumCulled = false; shMesh.renderOrder = 3; scene.add(shMesh);
    function drawShadows() {
      let n = 0; const A = shA.array, Bf = shB.array, put = (x, z, l, w, c, s, a, k) => { const i = n++ * 4; A[i] = x; A[i + 1] = z; A[i + 2] = l; A[i + 3] = w; Bf[i] = c; Bf[i + 1] = s; Bf[i + 2] = a; Bf[i + 3] = k; };
      for (let i = 0; i < 16; i++) {
        const b = balls[i].blob; if (!b.visible) continue; put(b.x, b.z, b.s / 2, b.s / 2, 1, 0, b.op, 0); const p = balls[i].mesh.position, h = LAMP_Y - p.y;
        for (const lx of [lampX[0], lampX[2]]) { const dx = p.x - lx, dz = p.z, d = Math.hypot(dx, dz) || 1e-6, t = d / h, ca = 1 / Math.sqrt(1 + t * t), a = 0.42 * ca * ca * ca * b.op; if (a > 0.015) put(p.x + dx / h * p.y, p.z + dz / h * p.y, T.R * 1.5 / ca, T.R * 1.5, dx / d, dz / d, a, 1); }
      }
      shGeo.instanceCount = n; shMesh.visible = n > 0; if (n) shA.needsUpdate = shB.needsUpdate = true;
    }
    function buildBalls() {
      disposeTree(ballsG); while (ballsG.children.length) ballsG.remove(ballsG.children[0]); scene.add(ballsG); setBounce();
      ballGeo = new THREE.SphereGeometry(T.R, Q.seg, Q.seg * 2 / 3 | 0);
      for (let id = 0; id < 16; id++) {
        const m = ballShader(gloss({ map: tex(ballCanvas(id, Q.ball), true), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.02, envMap: envT.texture, envMapIntensity: 0.95, shadowSide: THREE.FrontSide }), id);
        const o = mesh(ballGeo, m, ballsG, { cast: true, recv: true }); o.visible = false;
        balls[id] = { id, mesh: o, blob: { visible: false, op: 0, x: 0, z: 0, s: 0 }, live: false };
      }
    }
    function placeBlob(e, x, y, z) {
      const h = y - T.R, b = e.blob; let op = 0.9 * Math.exp(-Math.max(0, h) / 0.05); if (h < -0.004) op = 0;
      for (const p of T.pockets) op *= smooth(p.r * 0.9, p.r * 1.25, Math.hypot(x - p.x, z - p.z));
      if (Math.abs(x) > T.a + 0.03 || Math.abs(z) > T.b + 0.03) op = 0;
      const k = Q.shadow ? 0.02 : 0.1; b.visible = op > 0.02; b.op = op; b.s = T.R * (Q.shadow ? 2.9 : 3.4) * (1 + Math.max(0, h) * 5); b.x = x + x * k * T.R * 6; b.z = z + z * k * T.R * 6;
    }
    // Bi đã rơi: nằm lại trong túi. Mô phỏng nhỏ chỉ để nhìn: trọng lực, đáy cong, thành túi, bi chèn nhau.
    let bagSeq = 0; const qd = new THREE.Quaternion(), ax = new THREE.Vector3();
    function enterBag(e, pocket, instant) {
      const p = T.pockets[pocket]; if (!p) return false; const o = e.mesh.position, t = Math.random() * 2 * PI, mates = []; for (let i = 0; i < 16; i++) if (balls[i].bag && balls[i].bag.p === p) mates.push(balls[i]);
      if (instant) o.set(p.x + 0.015 * Math.cos(t), -0.10 + 0.05 * Math.min(2, mates.length / 3 | 0), p.z + 0.015 * Math.sin(t));
      e.bag = { p, v: [0.35 * Math.cos(t), instant ? 0 : -1.3, 0.35 * Math.sin(t)], t: 0, seq: ++bagSeq }; e.mesh.visible = true;
      if (mates.length >= 6) { mates.sort((x, y) => x.bag.seq - y.bag.seq); mates[0].mesh.visible = false; mates[0].bag.t = 9; } // túi đầy: bi dưới cùng khuất hẳn
      if (instant) for (let i = 0; i < 300; i++) bagStep(1 / 240); return true;
    }
    function bagStep(h) {
      const R = T.R; let any = false;
      for (let i = 0; i < 16; i++) { const e = balls[i], g = e.bag; if (!g || g.t > 2.2 || !e.mesh.visible) continue; any = true; g.t += h; const o = e.mesh.position, v = g.v; v[1] -= 9.81 * h; o.x += v[0] * h; o.y += v[1] * h; o.z += v[2] * h; }
      if (!any) return false;
      for (let k = 0; k < 2; k++) for (let i = 0; i < 16; i++) {
        const e = balls[i], g = e.bag; if (!g || !e.mesh.visible) continue; const o = e.mesh.position, v = g.v;
        for (let j = i + 1; j < 16; j++) { const f = balls[j]; if (!f.bag || f.bag.p !== g.p || !f.mesh.visible) continue; const q = f.mesh.position, dx = q.x - o.x, dy = q.y - o.y, dz = q.z - o.z, d = Math.hypot(dx, dy, dz) || 1e-6; if (d >= 2 * R) continue; const m = (2 * R - d) / 2 / d, w = f.bag.v; o.x -= dx * m; o.y -= dy * m; o.z -= dz * m; q.x += dx * m; q.y += dy * m; q.z += dz * m;
          const vn = ((w[0] - v[0]) * dx + (w[1] - v[1]) * dy + (w[2] - v[2]) * dz) / d; if (vn < 0) { const c = vn * 0.62 / d; v[0] += dx * c; v[1] += dy * c; v[2] += dz * c; w[0] -= dx * c; w[1] -= dy * c; w[2] -= dz * c; if (vn < -0.12) { g.t = Math.min(g.t, 1.2); f.bag.t = Math.min(f.bag.t, 1.2); } } }
        const x = o.x - g.p.x, z = o.z - g.p.z, d = Math.hypot(x, z), lim = g.p.r * 1.03 - R; if (d > lim) { const nx = x / d, nz = z / d, vn = v[0] * nx + v[2] * nz; o.x = g.p.x + nx * lim; o.z = g.p.z + nz * lim; if (vn > 0) { v[0] -= 1.25 * vn * nx; v[2] -= 1.25 * vn * nz; } }
        const u = Math.min(1, d / lim), fl = BAG_Y + 0.002 + R + 0.012 * u * u; if (o.y < fl) { o.y = fl; if (v[1] < 0) v[1] *= -0.22; v[0] = v[0] * 0.985 - x * 0.10; v[2] = v[2] * 0.985 - z * 0.10; }
      }
      for (let i = 0; i < 16; i++) { const e = balls[i], g = e.bag; if (!g || g.t > 2.2) continue; const l = Math.hypot(g.v[0], g.v[2]); if (l > 0.01) { ax.set(g.v[2] / l, 0, -g.v[0] / l); e.mesh.quaternion.premultiply(qd.setFromAxisAngle(ax, l * h / R)); } }
      return true;
    }
    function pushBalls() { for (let i = 0; i < 16; i++) { const e = balls[i], o = e.mesh, b = BU.uB.value[i]; b.set(o.position.x, o.position.y, o.position.z, o.visible && !e.bag && o.position.y > 0 ? (i > 8 ? 2 : 1) : 0); if (i > 8) BU.uAx.value[i].set(0, 1, 0).applyQuaternion(o.quaternion); } BU.uPx.value = 2 * Math.tan(cam3.fov * PI / 360) / (H * ratio); }
    let bagAcc = 0;
    function stepBags(dt) { bagAcc = Math.min(0.06, bagAcc + dt); let m = false; while (bagAcc > 1 / 240) { bagAcc -= 1 / 240; if (bagStep(1 / 240)) m = true; else { bagAcc = 0; break; } } if (m) renderer.shadowMap.needsUpdate = true; }
    function syncBalls(world) {
      const seen = {}; let moved = false; const now = performance.now() / 1000;
      for (const b of world.balls) {
        const e = balls[b.id]; if (!e) continue; seen[b.id] = 1; const o = e.mesh;
        if (b.state === 'pocketed') {
          e.live = false; e.blob.visible = false; if (b.id === 0) { clearMarks(); if (handUsed) continue; }
          if (e.bag && e.bag.p === T.pockets[b.pocket]) continue; moved = true; const was = o.visible && !e.bag && o.position.y < 0; e.bag = null; o.visible = false; enterBag(e, b.pocket, !was); continue;
        }
        e.bag = null; const vis = b.state !== 'off' && b.pos.y > -0.5;
        if (vis !== o.visible) { o.visible = vis; moved = true; } e.live = vis && b.state !== 'fall'; if (!vis) { e.blob.visible = false; continue; }
        const p = b.pos, q = b.q; if (Math.abs(p.x - o.position.x) + Math.abs(p.y - o.position.y) + Math.abs(p.z - o.position.z) > 1e-6) { moved = true; o.position.set(p.x, p.y, p.z); placeBlob(e, p.x, p.y, p.z); } else if (!e.blob.visible) placeBlob(e, p.x, p.y, p.z);
        if (q) o.quaternion.set(q.x, q.y, q.z, q.w);
        if (b.id === 0 && trailOn && e.live) { const l = trail[trail.length - 1]; if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.006) { if (l && Math.hypot(l.x - p.x, l.z - p.z) > 0.5) trail.length = 0; if (trail.length < 2000) { trail.push({ x: p.x, z: p.z, t: now }); trailDirty = true; } } else if (l && trail.length === 1) l.t = now; }
      }
      for (let i = 0; i < 16; i++) if (!seen[i] && !(i === 0 && handUsed) && (balls[i].mesh.visible || balls[i].bag)) { balls[i].bag = null; balls[i].mesh.visible = balls[i].blob.visible = balls[i].live = false; moved = true; }
      if (moved) renderer.shadowMap.needsUpdate = true;
    }

    // ------------------------------------------------------------ cơ: gốc toạ độ = tâm vòm đầu cơ, thân kéo về -Y
    const cueG = new THREE.Group(); scene.add(cueG); let cueB = null; const CUE_L = 1.47, TIP_R = 0.0105, TIP_W = 0.006375;
    const PROF = [[0, 0.006375], [0.03, 0.00645], [0.30, 0.0069], [0.50, 0.0083], [0.735, 0.0106], [1.05, 0.0126], [1.36, 0.0141], [1.455, 0.0146]];
    const cueR = t => { for (let i = 1; i < PROF.length; i++) if (t <= PROF[i][0]) { const a = PROF[i - 1], b = PROF[i]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); } return 0.0146; };
    function stepChalk(dt) { for (const c of chalks) { if (c.a === c.to) continue; c.a += (c.to - c.a) * damp(16, dt); if (Math.abs(c.a - c.to) < 0.01) c.a = c.to; const t = c.a < 1; if (c.m.transparent !== t) { c.m.transparent = t; c.m.needsUpdate = true; } c.m.opacity = c.a; c.g.visible = c.a > 0.01; const k = c.g.children[0], w = c.a > 0.5; if (k.castShadow !== w) { k.castShadow = w; renderer.shadowMap.needsUpdate = true; } } }
    function setCue(look) {
      look = Object.assign({}, DEF_LOOK, look || {}); { const c = new THREE.Color(look.tip).lerp(new THREE.Color('#5a7f9c'), 0.35); BU.uMc.value.set(c.r, c.g, c.b).multiplyScalar(0.62); } disposeTree(cueB); cueB = new THREE.Group(); cueG.add(cueB);
      const seg = qName === 'low' ? 20 : 36, yo = TIP_R; // y của đỉnh đầu cơ
      const part = (t0, t1, mat, grow, n) => { const p = []; n = n || 6; for (let i = n; i >= 0; i--) { const t = lerp(t0, t1, i / n); p.push([cueR(t) + (grow || 0), yo - t]); } if (grow) { p.unshift([cueR(t1), yo - t1]); p.push([cueR(t0), yo - t0]); } return mesh(lathe(p, seg), mat, cueB, { cast: true, recv: true }); };
      const lac = o => gloss(Object.assign({ roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.9 }, o));
      const dome = [], cap = Math.asin(TIP_W / TIP_R); for (let i = 0; i <= 8; i++) { const t = cap * (1 - i / 8); dome.push([TIP_R * Math.sin(t), TIP_R * Math.cos(t)]); }
      const tl = 0.0085; mesh(lathe([[TIP_W, yo - tl]].concat(dome), seg), std({ color: look.tip, roughness: 1, envMapIntensity: 0.5 }), cueB, { cast: true });
      part(tl, tl + 0.0006, std({ color: '#181818', roughness: 0.6 }), 0, 1); part(tl + 0.0006, 0.034, lac({ color: '#f3eee0' }), 0, 2);
      part(0.034, 0.722, lac({ map: tex((() => { const c = hex(look.shaft); return pixels(64, 512, (x, y, o) => { const l = 0.95 + 0.10 * (noise(x / 3, y / 90, 21) - 0.5) + 0.05 * (noise(x, y / 26, 64) - 0.5); o[0] = c[0] * l; o[1] = c[1] * l * 0.995; o[2] = c[2] * l * 0.98; }); })(), true), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.18 }), 0, 14);
      const ringM = std({ color: look.ring, metalness: 0.9, roughness: 0.22 }), dark = lac({ color: '#121214' });
      part(0.722, 0.727, ringM, 0.0003, 1); part(0.727, 0.741, dark, 0.0003, 1); part(0.741, 0.746, ringM, 0.0003, 1);
      // ngọn cán: gỗ + mũi nhọn khảm
      const fc = (() => { const w = 256, h = 512, c = woodCanvas(look.forearm, h, w, 5), k = mkCanvas(w, h), g = k.getContext('2d'); g.translate(w / 2, h / 2); g.rotate(PI / 2); g.drawImage(c, -h / 2, -w / 2); g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 4; i++) for (const [col, wd, ht] of [[look.ring, 58, 0.80], [look.butt, 50, 0.76], [look.wrap, 32, 0.56], [look.ring, 14, 0.40]]) { const x = (i + 0.5) * w / 4; g.fillStyle = col; g.beginPath(); g.moveTo(x - wd / 2, h); g.lineTo(x, h * (1 - ht)); g.lineTo(x + wd / 2, h); g.fill(); } return k; })();
      part(0.746, 1.045, lac({ map: tex(fc, true) }), 0, 6); part(1.045, 1.050, ringM, 0.0003, 1);
      const wc = (() => { const c = hex(look.wrap); return pixels(64, 512, (x, y, o) => { const l = 0.72 + 0.35 * Math.abs(Math.sin(y / 4 * PI)) + (NT[(x * 31 + y * 517) & 65535] > 0.72 ? 0.5 : 0), k = NT[(x * 31 + y * 517) & 65535] > 0.80 ? 34 : 0; o[0] = c[0] * l + k; o[1] = c[1] * l + k; o[2] = c[2] * l + k; }); })();
      part(1.050, 1.345, std({ map: tex(wc, true), roughness: 0.92, envMapIntensity: 0.6 }), 0, 6); part(1.345, 1.350, ringM, 0.0003, 1);
      part(1.350, 1.440, lac({ map: tex((() => { const c = woodCanvas(look.butt, 256, 128, 8), g = c.getContext('2d'); g.fillStyle = look.ring; for (let i = 0; i < 8; i++) { const x = 16 + i * 32; g.beginPath(); g.moveTo(x, 34); g.lineTo(x + 7, 64); g.lineTo(x, 94); g.lineTo(x - 7, 64); g.fill(); } return c; })(), true) }), 0, 3); part(1.440, 1.446, ringM, 0.0003, 1);
      mesh(lathe([[0.001, yo - CUE_L], [0.0125, yo - CUE_L], [0.0142, yo - CUE_L + 0.004], [0.0146, yo - 1.446]], seg), std({ color: '#161616', roughness: 0.75 }), cueB, { cast: true });
    }
    // Độ nâng nhỏ nhất để thân cơ không đâm vào thành bàn/bi phía sau
    function clearElev(x, y, z, dir, a, b) {
      const dx = -Math.cos(dir), dz = -Math.sin(dir), rx = -Math.sin(dir), rz = Math.cos(dir), R = T.R, sx = x + rx * a * R, sz = z + rz * a * R, y0 = y + b * R; let e = 0;
      const tx = dx > 1e-6 ? (T.a - sx) / dx : dx < -1e-6 ? (-T.a - sx) / dx : 9, tz = dz > 1e-6 ? (T.b - sz) / dz : dz < -1e-6 ? (-T.b - sz) / dz : 9, t = Math.max(0.02, Math.min(tx, tz));
      if (t < CUE_L) e = Math.max(e, Math.atan2(T.railTop + 0.003 + cueR(t) - y0, t));
      for (let i = 0; i < 16; i++) { const k = balls[i]; if (!i || !k || !k.live) continue; const p = k.mesh.position, qx = p.x - sx, qz = p.z - sz, u = qx * dx + qz * dz; if (u < R || u > CUE_L) continue; const s = Math.abs(qx * rx + qz * rz), rr = R + cueR(u) + 0.0015; if (s < rr) e = Math.max(e, Math.atan2(p.y + Math.sqrt(rr * rr - s * s) - y0, Math.max(0.03, u - R * 0.3))); }
      return clamp(e, 0, 1.4);
    }
    const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), cueState = { visible: false, elev: 0, hit: false };
    let lastCueKey = '';
    function updateCue(o) {
      cueG.visible = cueState.visible = !!(o && o.visible); if (!cueG.visible) { cueState.hit = false; for (const c of chalks) c.to = 1; if (lastCueKey) { lastCueKey = ''; renderer.shadowMap.needsUpdate = true; } return; }
      const a = o.a || 0, b = o.b || 0, R = T.R, pull = o.pull || 0, elev = Math.max(o.elev || 0, pull > -0.001 || !cueState.lock ? clearElev(o.x, o.y == null ? R : o.y, o.z, o.dir, a, b) : 0, pull < 0 ? cueState.elev : 0);
      cueState.elev = elev; cueState.lock = pull < 0;
      const ce = Math.cos(elev), se = Math.sin(elev), cd = Math.cos(o.dir), sd = Math.sin(o.dir);
      const d = [cd * ce, -se, sd * ce], r = [-sd, 0, cd], u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]], c = Math.sqrt(Math.max(0, 1 - a * a - b * b));
      const n = [0, 1, 2].map(i => a * r[i] + b * u[i] - c * d[i]), C = [o.x, o.y == null ? R : o.y, o.z]; // n: từ tâm bi tới điểm chạm
      const p = n.map((v, i) => C[i] + v * (R + TIP_R)); // tâm vòm đầu cơ
      // đầu cơ vừa đi qua điểm chạm: để lại vết lơ. Hướng bi lấy ở khung trước cú đánh
      const cb = balls[0].mesh; if (pull >= 0) { cueState.hit = true; mk.ok = Math.abs(cb.position.x - o.x) + Math.abs(cb.position.z - o.z) < 0.002; mk.q.copy(cb.quaternion); } else if (cueState.hit) { cueState.hit = false; if (mk.ok) addMark(n); }
      let sl = -pull; if (sl > 0 && se > 0.02) sl = Math.min(sl, Math.max(0, (p[1] - TIP_R - 0.0005) / se));
      cueG.position.set(p[0] + d[0] * sl, p[1] + d[1] * sl, p[2] + d[2] * sl); cueG.quaternion.setFromUnitVectors(UP, V().set(d[0], d[1], d[2]));
      for (const c of chalks) { const g = c.g.position, x = g.x - cueG.position.x, y = g.y + 0.011 - cueG.position.y, z = g.z - cueG.position.z, t = clamp(-(x * d[0] + y * d[1] + z * d[2]), 0, CUE_L); c.to = smooth(0.003, 0.020, Math.hypot(x + d[0] * t, y + d[1] * t, z + d[2] * t) - cueR(t) - 0.0155); } // cán cơ sắp chạm cục lơ: cho cục lơ mờ đi
      const k = [cueG.position.x, cueG.position.y, cueG.position.z, o.dir, elev].map(v => v.toFixed(4)).join(); if (k !== lastCueKey) { lastCueKey = k; renderer.shadowMap.needsUpdate = true; }
    }

    // ------------------------------------------------------------ đường ngắm, đánh dấu
    const fx = new THREE.Group(); scene.add(fx);
    const ribs = { cue: new Ribbon(400, { w: 0.005, px: 2.3, c: '#ffffff', a: 0.88, y: 0.0014, order: 7 }), after: new Ribbon(400, { w: 0.0044, px: 2.0, c: '#d6efff', a: 0.62, y: 0.0013, fade: 0.45, dash: 0.032, order: 6 }), obj: new Ribbon(400, { w: 0.0054, px: 2.5, c: '#ffc64a', a: 0.95, y: 0.0014, fade: 0.25, order: 7 }), trail: new Ribbon(2000, { w: 0.0040, px: 1.7, c: '#ff8a5c', a: 0.72, y: 0.0010, order: 4 }) };
    for (const k in ribs) fx.add(ribs[k].mesh);
    const circle = (x, z, r, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 * PI; o.push({ x: x + r * Math.cos(t), z: z + r * Math.sin(t) }); } return o; };
    const ringRib = (r, o) => { const q = new Ribbon(66, o); q.set(circle(0, 0, r, 64)); q.mesh.visible = false; fx.add(q.mesh); return q; };
    const R = T.R;
    const ghostRing = ringRib(R * 0.97, { w: 0.0026, px: 1.6, c: '#ffffff', a: 0.95, y: 0.0016, order: 8 });
    const ghostMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Color('#fff') } }, vertexShader: 'varying vec3 vN, vV; void main(){ vec4 m = modelViewMatrix*vec4(position,1.0); vN = normalMatrix*normal; vV = -m.xyz; gl_Position = projectionMatrix*m; }', fragmentShader: 'uniform vec3 uC; varying vec3 vN, vV; void main(){ float f = 1.0 - abs(dot(normalize(vN),normalize(vV))); gl_FragColor = vec4(uC, 0.07 + 0.75*pow(f,2.6)); }' });
    const ghost = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), ghostMat); ghost.visible = false; ghost.renderOrder = 9; fx.add(ghost);
    function updateAim(p, o) {
      const show = (o && o.show) || 'full';
      if (!p || show === 'none') { ribs.cue.hide(); ribs.after.hide(); ribs.obj.hide(); ghost.visible = ghostRing.mesh.visible = false; return; }
      ribs.cue.set(p.cue); if (p.hit) { ghost.visible = ghostRing.mesh.visible = true; ghost.position.set(p.hit.x, R, p.hit.z); ghostRing.mesh.position.set(p.hit.x, 0, p.hit.z); } else ghost.visible = ghostRing.mesh.visible = false;
      ribs.cue.u.uF.value = p.hit ? 0 : 0.15;
      ribs.obj.set(p.hit && p.obj, show === 'short' ? 0.26 : 0); if (show === 'full' && p.hit) ribs.after.set(p.cueAfter); else ribs.after.hide();
    }
    const tgtRing = ringRib(1, { w: 0.005, px: 2, c: '#7dffb0', a: 0.9, y: 0.0011, order: 4 }), tgtDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#5bff9e', transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    tgtDisc.visible = false; tgtDisc.renderOrder = 3; tgtDisc.position.y = 0.0008; fx.add(tgtDisc);
    function setTarget(t) { tgtRing.mesh.visible = tgtDisc.visible = !!t; if (t) { tgtRing.set(circle(t.x, t.z, t.r, 64)); tgtDisc.position.set(t.x, 0.0008, t.z); tgtDisc.scale.set(t.r, 1, t.r); } }
    const hl = []; for (let i = 0; i < 16; i++) hl.push(ringRib(R * 1.32, { w: 0.0042, px: 2, c: '#ffe08a', a: 0.9, y: 0.0012, order: 5 })); let hlIds = [];
    const pk = ['#ffd257', '#ffffff'].map((c, i) => { const q = new THREE.Group(); q.visible = false; fx.add(q); const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: i ? 0.55 : 0.95, toneMapped: false }); q.add(new THREE.Mesh(new THREE.TorusGeometry(0.0665, 0.0024, 10, 64).rotateX(PI / 2), m)); const ar = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.034, 4).rotateX(PI), m); q.add(ar); q.userData.ar = ar; if (i) ar.visible = false; return q; });
    function markPocket(id, hover) { const f = (q, i) => { const p = i == null ? null : T.pockets[i]; q.visible = !!p; if (p) q.position.set(p.x, T.railTop + 0.006, p.z); }; f(pk[0], id); f(pk[1], hover === id ? null : hover); }
    const hand = { ring: ringRib(R * 1.45, { w: 0.005, px: 2.4, c: '#7dffb0', a: 0.95, y: 0.0013, order: 6 }), ball: null, arrows: new THREE.Group() }; fx.add(hand.arrows); hand.arrows.visible = false;
    const arrM = new THREE.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), arrG = new THREE.BufferGeometry(); arrG.setAttribute('position', new THREE.Float32BufferAttribute([0.062, 0, 0, 0.048, 0, 0.011, 0.048, 0, -0.011], 3)); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(arrG, arrM); m.rotation.y = i * PI / 2; m.renderOrder = 6; hand.arrows.add(m); }
    let handUsed = false;
    function setHand(o) {
      const v = !!(o && o.visible); hand.ring.mesh.visible = hand.arrows.visible = v; if (!v) { if (handUsed) { handUsed = false; const e = balls[0]; if (!e.live) { e.mesh.visible = e.blob.visible = false; } renderer.shadowMap.needsUpdate = true; } return; }
      const col = o.ok === false ? '#ff5a4d' : '#7dffb0'; hand.ring.u.uC.value.set(col); arrM.color.set(col); hand.ring.mesh.position.set(o.x, 0, o.z); hand.arrows.position.set(o.x, 0.0015, o.z);
      const e = balls[0]; if (e.live) handUsed = false; else { handUsed = true; e.bag = null; e.mesh.visible = true; e.mesh.position.set(o.x, R, o.z); placeBlob(e, o.x, R, o.z); renderer.shadowMap.needsUpdate = true; }
    }
    const trail = []; let trailOn = false, trailDirty = false, trailLife = 0;
    // setTrail(on, {fade, color, life}): fade = vệt tan dần theo thời gian (life giây, mặc định 2,2); không có opts = vệt cam giữ nguyên cho luyện tập
    function setTrail(on, o) {
      o = o || {}; const life = o.fade ? (o.life > 0 ? o.life : 2.2) : 0; if (life !== trailLife) { trail.length = 0; ribs.trail.hide(); }
      trailOn = !!on; trailLife = life; ribs.trail.u.uLife.value = life; ribs.trail.u.uC.value.set(o.color || (life ? '#ffffff' : '#ff8a5c')); ribs.trail.u.uA.value = life ? 0.55 : 0.72; ribs.trail.u.uPx.value = life ? 2.6 : 1.7; if (!on) { trail.length = 0; ribs.trail.hide(); }
    }

    // ------------------------------------------------------------ camera
    const cam = (() => {
      const st = { mode: 'tp', tr: 1, dur: 0.5 }; let inited = false;
      // Tư thế máy quay = điểm nhìn trên bàn (x,y,z) + hướng ngẩng màn hình yaw + góc cúi ph (90° = thẳng xuống) + khoảng cách d + fov.
      // Chuyển góc nhìn thì nội suy các số này nên điểm nhìn luôn ở giữa khung và chân trời luôn thẳng, không thể ngước lên tường.
      let cur = null, from = null; const calm = () => { try { return !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
      const f3 = V(), u3 = V(), r3 = V();
      function measure(fov) { // tư thế vừa tính trong pos/look/up
        const x = pos.x - look.x, y = pos.y - look.y, z = pos.z - look.z, h = Math.hypot(x, z), top = st.mode === 'top';
        return { x: look.x, y: look.y, z: look.z, yaw: top ? Math.atan2(up.z, up.x) : Math.atan2(-z, -x), ph: top ? PI / 2 : Math.atan2(y, h), d: Math.hypot(h, y), fov, top };
      }
      function blend(a, b, t) {
        const e = t * t * (3 - 2 * t), ed = b.top && !a.top ? Math.pow(e, 1.5) : a.top && !b.top ? 1 - Math.pow(1 - e, 1.5) : e; // lên cao: cúi trước rồi mới lùi xa; xuống thì ngược lại
        const pull = 1 - 0.55 * 4 * e * (1 - e), o = { x: lerp(a.x, b.x, e) * pull, y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e) * pull, yaw: a.yaw + wrapPi(b.yaw - a.yaw) * e, ph: lerp(a.ph, b.ph, e), d: a.d * Math.pow(b.d / a.d, ed), top: false };
        o.fov = 2 * Math.atan(lerp(Math.tan(a.fov * PI / 360), Math.tan(b.fov * PI / 360), ed)) * 180 / PI;
        const ya = a.y + a.d * Math.sin(a.ph), yb = b.y + b.d * Math.sin(b.ph), lo = Math.min(ya, yb, 0.16); if (o.y + o.d * Math.sin(o.ph) < lo) o.ph = Math.asin(clamp((lo - o.y) / o.d, 0, 1)); // không chạm mặt bàn, thành băng
        const cx = Math.cos(o.yaw) * Math.cos(o.ph), cz = Math.sin(o.yaw) * Math.cos(o.ph), lim = (c, l, w) => Math.abs(c) < 1e-6 ? 1e9 : (w + (c > 0 ? l : -l)) / Math.abs(c); // không xuyên tường
        o.d = Math.max(0.3, Math.min(o.d, lim(cx, o.x, ROOM.x - 0.2), lim(cz, o.z, ROOM.z - 0.2))); return o;
      }
      function aim(o) { // đặt pos và q từ tư thế
        const c = Math.cos(o.ph), n = Math.sin(o.ph), cy = Math.cos(o.yaw), sy = Math.sin(o.yaw); f3.set(cy * c, -n, sy * c); u3.set(cy * n, c, sy * n); r3.crossVectors(f3, u3);
        pos.set(o.x, o.y, o.z).addScaledVector(f3, -o.d); mtx.makeBasis(r3, u3, f3.negate()); q.setFromRotationMatrix(mtx);
      }
      const u = { fp: { pitch: 0.125, dist: 0.74 }, tp: { yaw: 0, pitch: 0.55, dist: 2.15 }, free: { yaw: PI * 0.72, pitch: 0.52, dist: 2.9 }, top: { zoom: 1 } }, tgt = JSON.parse(JSON.stringify(u));
      const LIM = { fp: { pitch: [0.06, 1.1], dist: [0.42, 1.7] }, tp: { pitch: [0.24, 1.25], dist: [1.1, 3.2] }, free: { pitch: [0.06, 1.5], dist: [0.45, 3.6] }, top: { zoom: [1, 3.5] } };
      const s = { dir: 0, obs: 0, x: 0, z: 0, elev: 0, mv: 0, fx: 0, fz: 0, ax: 0, az: 0 }, pos = V(), look = V(), up = V(), q = new THREE.Quaternion(), mtx = new THREE.Matrix4(); let ins = { top: 0, right: 0, bottom: 0, left: 0 };
      const kk = { a: 0, t: 0 }, kq = new THREE.Quaternion(), ke = new THREE.Euler();
      function kick(v) { if (calm()) return; kk.a = Math.max(kk.a, clamp(v == null ? 1 : +v || 0, 0, 1)); kk.t = 0; }
      const vf = (base, minH) => { const asp = W / H, t = Math.tan(base * PI / 360); const need = Math.tan(minH * PI / 360) / asp; return Math.min(82, 2 * Math.atan(Math.max(t, need)) * 180 / PI); };
      function pose() {
        let fov = 45; const cd = Math.cos(s.dir), sd = Math.sin(s.dir), m = st.mode; up.set(0, 1, 0);
        if (m === 'fp') {
          const p = u.fp, st2 = smooth(0.60, 0.98, s.elev) * (1 - s.mv), d = lerp(lerp(p.dist, Math.max(p.dist, 1.0), st2), Math.max(p.dist, 1.35), s.mv), ph = lerp(lerp(p.pitch, Math.max(p.pitch, 0.42), st2), Math.max(p.pitch, 0.48), s.mv), h = d * Math.cos(ph), ya = s.dir + 0.5 * st2, cy = Math.cos(ya), sy = Math.sin(ya); // cơ dựng cao: mắt lệch sang bên để cán cơ không che bi
          const cueH = R + h * Math.max(Math.tan(Math.min(1.1, s.elev)) + 0.088 / h, s.obs); // mắt luôn cao hơn cán cơ ~9 cm (cằm kề cơ) và nhìn qua được bi chắn phía sau
          pos.set(s.ax - cy * h, Math.max(R + d * Math.sin(ph), (1 - s.mv) * (1 - st2) * Math.min(cueH, 1.15)), s.az - sy * h);
          const low = (1 - s.mv) * (1 - st2) * smooth(0.5, 0.2, ph), L = lerp(lerp(lerp(0.62, 0.98, low), 0.25, st2), 0.8, s.mv); look.set(s.ax + cd * L, lerp(0.012, 0.0, low), s.az + sd * L); look.x = lerp(look.x, lerp(look.x, s.fx, 0.5), s.mv); look.z = lerp(look.z, lerp(look.z, s.fz, 0.5), s.mv); fov = vf(lerp(46, 42, low), 36);
        } else if (m === 'tp') {
          const p = u.tp, y = s.dir + p.yaw, cy = Math.cos(y), sy = Math.sin(y), h = p.dist * Math.cos(p.pitch); let px = lerp(s.ax * 0.72, s.ax * 0.45, s.mv), pz = lerp(s.az * 0.72, s.az * 0.45, s.mv);
          const ex = Math.max(0, px * cy + pz * sy - 0.45) * 0.8; px -= cy * ex; pz -= sy * ex; const la = pz * cy - px * sy, lw = W < H ? 0.52 : 0.72, el = la - clamp(la, -lw, lw); px += sy * el; pz -= cy * el; // bi sát băng mà nhìn ra ngoài: lùi lại để vẫn thấy tâm bàn
          pos.set(px - cy * h, p.dist * Math.sin(p.pitch), pz - sy * h); look.set(px + cy * 0.42, 0, pz + sy * 0.42); look.x = lerp(look.x, look.x * 0.6 + s.fx * 0.3, s.mv); look.z = lerp(look.z, look.z * 0.6 + s.fz * 0.3, s.mv); fov = vf(44, 50);
        } else if (m === 'free') { const p = u.free, h = p.dist * Math.cos(p.pitch); pos.set(Math.cos(p.yaw) * h, p.dist * Math.sin(p.pitch), Math.sin(p.yaw) * h); look.set(0, 0, 0); fov = vf(44, 46); }
        else {
          fov = 26; const ox = T.a + T.cushionDepth + T.railWidth + 0.05, oz = T.b + T.cushionDepth + T.railWidth + 0.05, iw = Math.max(60, W - ins.left - ins.right), ih = Math.max(60, H - ins.top - ins.bottom), port = iw < ih, hw = port ? oz : ox, hh = port ? ox : oz, t = Math.tan(fov * PI / 360);
          const mpp = Math.max(2 * hw / iw, 2 * hh / ih) / u.top.zoom, h = mpp * H / (2 * t), k = 1 - 1 / u.top.zoom; // mét mỗi pixel ở mặt nỉ
          const sx = (ins.right - ins.left) / 2 * mpp, sy = (ins.bottom - ins.top) / 2 * mpp; // dịch để bàn nằm giữa vùng trống; sy>0: bàn lên trên
          let cx = s.x * k, cz = s.z * k; if (port) { cx -= sy; cz += sx; up.set(1, 0, 0); } else { cx += sx; cz += sy; up.set(0, 0, -1); }
          pos.set(cx, h + T.railTop, cz); look.set(cx, 0, cz);
        }
        if (m !== 'top') { pos.x = clamp(pos.x, -ROOM.x + 0.2, ROOM.x - 0.2); pos.z = clamp(pos.z, -ROOM.z + 0.2, ROOM.z - 0.2); pos.y = clamp(pos.y, 0.075, ROOM.top - 0.12); }
        mtx.lookAt(pos, look, up); q.setFromRotationMatrix(mtx); return fov;
      }
      function setMode(m, instant, dur) { // dur: giây, mặc định 0,5
        if (!LIM[m]) return; if (m === st.mode && inited) { if (instant) st.tr = 1; return; }
        from = cur; st.mode = m; tgt.tp.yaw = u.tp.yaw = 0; st.dur = dur > 0 ? dur : 0.5; st.tr = instant || !inited || !cur || calm() ? 1 : 0;
      }
      function update(dt, o) {
        dt = clamp(dt || 0, 0, 0.1); o = o || {}; const c = o.cue, dir = o.dir == null ? s.dir : o.dir;
        if (!inited) { s.dir = dir; if (c) { s.x = s.ax = s.fx = c.x; s.z = s.az = s.fz = c.z; } inited = true; }
        const mv = o.moving ? 1 : 0; s.mv += (mv - s.mv) * damp(mv ? 3.2 : 4.5, dt); if (Math.abs(mv - s.mv) < 1e-3) s.mv = mv;
        if (c) { s.x += (c.x - s.x) * damp(9, dt); s.z += (c.z - s.z) * damp(9, dt); if (!mv) { s.ax += (c.x - s.ax) * damp(9, dt); s.az += (c.z - s.az) * damp(9, dt); } }
        const f = o.focus || (mv ? c : null); if (f) { s.fx += (clamp(f.x, -T.a, T.a) - s.fx) * damp(2.2, dt); s.fz += (clamp(f.z, -T.b, T.b) - s.fz) * damp(2.2, dt); }
        if (!mv) { const d = wrapPi(dir - s.dir); s.dir = wrapPi(s.dir + d * damp(26 / (1 + 5 * Math.max(0, Math.abs(d) - 0.15)), dt)); }
        s.elev += (Math.max(o.elev || 0, cueState.visible ? cueState.elev : 0) - s.elev) * damp(8, dt);
        if (st.mode === 'fp') { let n = 0; if (!mv) { const cd = Math.cos(s.dir), sd = Math.sin(s.dir); for (let i = 1; i < 16; i++) { const e = balls[i]; if (!e.live) continue; const x = e.mesh.position.x - s.ax, z = e.mesh.position.z - s.az, a = -(x * cd + z * sd), l = Math.abs(z * cd - x * sd); if (a > 0.03 && a < u.fp.dist + 0.04) n = Math.max(n, (R + 0.016) / Math.max(0.09, a) * smooth(0.085, 0.045, l)); } } s.obs += (n - s.obs) * damp(7, dt); }
        const k = damp(14, dt); for (const a in u) for (const b in u[a]) u[a][b] += (tgt[a][b] - u[a][b]) * k;
        let fov = pose();
        cur = measure(fov); if (st.tr < 1 && (st.tr = Math.min(1, st.tr + dt / st.dur)) < 1) { cur = blend(from, cur, st.tr); aim(cur); fov = cur.fov; }
        if (kk.a > 0.002) { kk.t += dt; kk.a *= Math.exp(-6.5 * dt); const w = kk.a, a = Math.sin(kk.t * 71) * w, b2 = Math.sin(kk.t * 53 + 1.3) * w; if (st.mode !== 'top') pos.y = Math.max(0.07, pos.y + a * 0.0035); q.multiply(kq.setFromEuler(ke.set(a * 0.0045, b2 * 0.0025, b2 * 0.0035))); } else kk.a = 0;
        cam3.position.copy(pos); cam3.quaternion.copy(q); if (Math.abs(cam3.fov - fov) > 1e-4) { cam3.fov = fov; } cam3.near = pos.y > 3 ? 0.5 : 0.03; cam3.updateProjectionMatrix(); cam3.updateMatrixWorld();
        // đèn mờ đi khi camera lên ngang đèn, ở chế độ trên cao, hoặc khi đèn che bàn
        const near = Math.hypot(Math.max(0, Math.abs(pos.x) - 1.1), pos.z), hi = smooth(LAMP_Y - 0.12, LAMP_Y + 0.02, pos.y), al = 1 - Math.max(hi, smooth(0.75, 0.45, near) * smooth(LAMP_Y - 0.45, LAMP_Y - 0.2, pos.y)); fadeLamp(al);
        legsG.visible = pos.y < 2.6; /* nhìn thẳng xuống, mặt chân dựng đứng gây lỗi độ sâu */ const wk = lerp(1, 0.12, smooth(2.2, 4, pos.y)); M.wood.envMapIntensity = 0.6 * wk; const bk = 0.95 * lerp(0.45, 1, (wk - 0.12) / 0.88); for (let i = 0; i < 16; i++) balls[i].mesh.material.envMapIntensity = bk; renderer.toneMappingExposure = lerp(1.0, 1.12, (wk - 0.12) / 0.88); // nhìn thẳng từ trên: bớt đèn loá trên véc-ni
      }
      function orbit(dx, dy) { const m = st.mode, k = 0.0052, p = tgt[m]; if (m === 'top') return; if (p.yaw != null) p.yaw += dx * k; if (m === 'tp') p.yaw = clamp(p.yaw, -2.4, 2.4); p.pitch = clamp(p.pitch + dy * k * (m === 'fp' ? 0.6 : 1), LIM[m].pitch[0], LIM[m].pitch[1]); }
      function zoom(d) { const m = st.mode, p = tgt[m], f = Math.exp(-0.12 * d); if (m === 'top') p.zoom = clamp(p.zoom / f, 1, LIM.top.zoom[1]); else p.dist = clamp(p.dist * f, LIM[m].dist[0], LIM[m].dist[1]); }
      return { setMode, update, orbit, zoom, kick, get mode() { return st.mode; }, setInsets(o) { ins = Object.assign({ top: 0, right: 0, bottom: 0, left: 0 }, o); }, params: tgt, snap() { for (const a in u) Object.assign(u[a], tgt[a]); st.tr = 1; inited = false; }, three: cam3 };
    })();
    let lampA = -1;
    function fadeLamp(a) { if (Math.abs(a - lampA) < 0.004) return; lampA = a; lampG.visible = a > 0.01; for (const m of lampMats) { const t = a < 0.99; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = a; } }

    // ------------------------------------------------------------ chọn bằng con trỏ
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function pick(cx, cy) {
      const rc = canvas.getBoundingClientRect(); ndc.set((cx - rc.left) / rc.width * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ndc, cam3);
      const o = ray.ray.origin, d = ray.ray.direction, at = y => { const t = (y - o.y) / d.y; return t > 0 && isFinite(t) ? { x: o.x + d.x * t, z: o.z + d.z * t } : null; }; let ball = null, best = 1e9;
      const px = 2 * Math.tan(cam3.fov * PI / 360) / rc.height;
      for (let i = 0; i < 16; i++) { const e = balls[i]; if (!e.mesh.visible || e.bag) continue; const p = e.mesh.position, x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t < 0) continue; const m = Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)), rr = Math.max(R * 1.08, Math.min(R * 1.8, 11 * px * t)); if (m < rr && m / rr < best) { best = m / rr; ball = i; } }
      let pocket = null; for (const y of [T.railTop, 0]) { const p = at(y); if (p && pocket == null) for (const k of T.pockets) if (Math.hypot(p.x - k.x, p.z - k.z) < k.r * 1.3) { pocket = k.id; break; } }
      return { ball, pocket, point: at(R) }; // point nằm trên mặt phẳng tâm bi y=R
    }

    // ------------------------------------------------------------ khung
    let ratio = 1, last = 0; const stats = { fps: 0, ms: 0, calls: 0, triangles: 0, ratio: 1, scale: 1, level: 0, quality: qName }, adaptive = opts.adaptive !== false;
    // Tự thích nghi: nấc 0 đủ nét; 1 giảm bóng đổ; 2 nét x0,87; 3 nét x0,75 (sàn). Chậm 3 s thì hạ một nấc, nhanh 10 s thì thử nâng một nấc;
    // nâng xong lại chậm thì khoá không nâng tới nấc đó nữa. Hạ hai nấc mà không nhanh hơn (máy bị khoá 30 fps, nghẽn CPU) thì trả nét lại và thôi hạ.
    const LV = [1, 1, 0.87, 0.75], ad = { slow: 0, fast: 0, since: 1e9, up: false, best: 0, before: 0, dud: 0, stop: false, hang: 0 };
    function setLevel(n) { stats.level = n; const sc = LV[n]; if (Q.shadow) { const z = n ? Q.shadow / 2 : Q.shadow; if (key.shadow.mapSize.x !== z) { key.shadow.mapSize.set(z, z); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } renderer.shadowMap.needsUpdate = true; } } if (sc !== stats.scale) { stats.scale = sc; resize(); } }
    function resetLevel() { Object.assign(ad, { slow: 0, fast: 0, since: 1e9, up: false, best: 0, before: 0, dud: 0, stop: false, hang: 0 }); stats.ms = 0; stats.level = 0; stats.scale = 1; }
    function adapt(dt) {
      // khung lẻ rất dài (vừa hiện lại tab, máy khựng) thì bỏ qua; 3 khung liền trở lên là máy chậm thật
      if (dt < 250) ad.hang = 0; else if (++ad.hang < 3) { ad.fast = 0; return; }
      const real = Math.min(dt, 2000); dt = Math.min(dt, 250); stats.ms = lerp(stats.ms || real, real, dt < 100 ? 0.05 : 0.3); stats.fps = 1000 / stats.ms; if (!adaptive) return;
      ad.since += dt; ad.slow = stats.ms > 24 ? ad.slow + dt : 0; ad.fast = stats.ms < 18.5 ? ad.fast + dt : 0; const n = stats.level, st = i => !Q.shadow && i === 1; // máy thấp không có bóng: bỏ nấc 1
      if (ad.slow > 3000 && !ad.stop && n < 3) { // đã ở sàn thì giữ nguyên, không tính là hạ vô ích
        ad.slow = 0; if (ad.up && ad.since < 15000) ad.best = n + 1; ad.up = false;
        if (ad.before && stats.ms > ad.before * 0.93) ad.dud++; else ad.dud = 0; ad.before = stats.ms;
        if (ad.dud >= 2) { ad.stop = true; setLevel(Math.max(0, n - 2)); } else { setLevel(st(n + 1) ? n + 2 : n + 1); ad.since = 0; }
      } else if (ad.fast > 10000 && n > ad.best) { ad.fast = 0; ad.before = 0; ad.dud = 0; setLevel(Math.max(ad.best, st(n - 1) ? n - 2 : n - 1)); ad.up = true; ad.since = 0; }
    }
    // Chỉ đọc kích thước khung vẽ khi trình duyệt báo nó đổi: đọc clientWidth mỗi khung ép tính lại bố cục
    let sizeDirty = true; const sizeRO = globalThis.ResizeObserver ? new ResizeObserver(() => { sizeDirty = true; }) : null; if (sizeRO) sizeRO.observe(canvas);
    function resize() { const w = Math.max(1, canvas.clientWidth || canvas.width), h = Math.max(1, canvas.clientHeight || canvas.height); W = w; H = h; ratio = Math.min(globalThis.devicePixelRatio || 1, Q.ratio) * stats.scale; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam3.aspect = w / h; cam3.updateProjectionMatrix(); stats.ratio = ratio; }
    function render() {
      const now = performance.now(), dt = last ? now - last : 16; last = now; adapt(dt); stepBags(dt / 1000);
      time = now / 1000; if (!sizeRO || sizeDirty) { sizeDirty = false; if (canvas.clientWidth && (canvas.clientWidth !== W || canvas.clientHeight !== H)) resize(); }
      if (handUsed && !balls[0].live) balls[0].mesh.visible = true;
      drawShadows(); stepChalk(dt / 1000); wearMarks(Math.min(dt, 100) / 1000); if (qName === 'high') pushBalls();
      const vh = H; for (const k in ribs) ribs[k].u.uVH.value = vh; for (const r of [ghostRing, tgtRing, hand.ring]) r.u.uVH.value = vh;
      if (trailLife && trail.length) { let n = 0; while (n < trail.length && time - trail[n].t > trailLife) n++; if (n) { trail.splice(0, n === trail.length ? n - 1 : n); trailDirty = true; } ribs.trail.u.uNow.value = time; }
      if (trailDirty) { ribs.trail.set(trail); trailDirty = false; }
      const pul = 0.5 + 0.5 * Math.sin(time * 4); for (let i = 0; i < 16; i++) { const h = hl[i], on = hlIds.includes(i) && balls[i].live; h.mesh.visible = on; if (on) { const p = balls[i].mesh.position; h.mesh.position.set(p.x, 0, p.z); h.u.uA.value = 0.55 + 0.4 * pul; h.u.uVH.value = vh; const s = 1 + 0.06 * pul; h.mesh.scale.set(s, 1, s); } }
      if (pk[0].visible) { const ar = pk[0].userData.ar; ar.position.y = 0.055 + 0.012 * pul; ar.rotation.y = time * 1.6; }
      renderer.render(scene, cam3); stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles; stats.geometries = renderer.info.memory.geometries; stats.textures = renderer.info.memory.textures;
    }
    function setTheme(t) {
      const n = Object.assign({}, theme); if (t && t.cloth) n.cloth = t.cloth; if (t && t.wood) n.wood = t.wood; const wood = n.wood !== theme.wood; theme = n;
      M.cloth.color.set(n.cloth); M.cush.color.set(n.cloth); M.lip.color.set(n.cloth); setTableEnv(); setBounce(); if (M.cloth.sheenColor) M.cloth.sheenColor.set(n.cloth).lerp(new THREE.Color('#fff'), 0.35);
      if (wood) { const o = M.woodTex; M.woodTex = tex(woodCanvas(n.wood, Q.tex, Q.tex, 1), true, [1 / 1.1, 1 / 0.42], THREE.MirroredRepeatWrapping); M.wood.map = M.body.map = M.woodTex; o.dispose(); }
    }
    function setTable(t, th) { if (t) T = t; if (th) theme = Object.assign({}, theme, th.cloth ? { cloth: th.cloth } : null, th.wood ? { wood: th.wood } : null); for (let i = 0; i < 16; i++) if (balls[i].bag) { balls[i].bag = null; balls[i].mesh.visible = false; } buildTable(); setBounce(); clearMarks(); markPocket(null); setTarget(null); if (th && th.cloth) setTableEnv(); }
    let look = opts.cue || null;
    function setQuality(q) { if (!QUALITY[q] || q === qName) return; qName = q; Q = QUALITY[q]; stats.quality = q; resetLevel(); applyShadow(); const old = Object.keys(balls).map(i => ({ p: balls[i].mesh.position.clone(), q: balls[i].mesh.quaternion.clone(), v: balls[i].mesh.visible, l: balls[i].live, b: balls[i].bag })); buildRoom(); lampA = -1; buildTable(); buildBalls(); old.forEach((o, i) => { const e = balls[i]; e.mesh.position.copy(o.p); e.mesh.quaternion.copy(o.q); e.mesh.visible = o.v; e.live = o.l; e.bag = o.b; if (o.v && !o.b) placeBlob(e, o.p.x, o.p.y, o.p.z); }); setCue(look); resize(); }
    function dispose() { if (sizeRO) sizeRO.disconnect(); shGeo.dispose(); shMesh.material.dispose(); disposeTree(roomG); disposeTree(tableG); disposeTree(ballsG); disposeTree(cueG); disposeTree(fx); env.dispose(); envT.dispose(); if (key.shadow.map) key.shadow.map.dispose(); renderer.dispose(); }

    applyShadow(); buildRoom(); buildTable(); buildBalls(); setCue(look); cueG.visible = false; resize(); cam.update(0.016, {}); cam.snap();
    return {
      setTable, setTheme, setQuality, syncBalls, setCue(l) { look = l; setCue(l); renderer.shadowMap.needsUpdate = true; }, updateCue, clearElev, updateAim, setTarget,
      highlight(ids) { hlIds = ids || []; }, markPocket, setHand, setTrail, clearTrail() { trail.length = 0; trailDirty = false; ribs.trail.hide(); },
      camera: cam, pick, resize, _adapt: adapt, render, stats, dispose, renderer, three: scene, project(x, y, z) { const v = V().set(x, y, z).project(cam3); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, front: v.z < 1 }; }
    };
  }
  B.Scene = { create, COLORS, DEFAULT_THEME: DEF_THEME };
})(globalThis.Bida = globalThis.Bida || {});
