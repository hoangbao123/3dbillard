// Vật lý bida: B.Physics. Đơn vị SI, trục phải, y hướng lên, nỉ ở y = 0.
//
// Cách chạy: lõi tiến theo bước cố định H (1/480 s, có bi bay thì 1/960 s), độ dài bước chỉ phụ thuộc trạng thái,
// nên step(1/60), step(1/240) và simulate() cho đúng MỘT quỹ đạo tới từng bit. Trong mỗi bước, bi trên nỉ
// chạy theo công thức giải tích (trượt -> lăn -> đứng) và va chạm được bắt đúng thời điểm (TOI) bằng quét liên tục.
// Phần lẻ giữa hai bước được nội suy khi chép ra world.balls, vì vậy hình luôn mượt.
//
// Quy ước xoáy: bi lăn theo +x có w.z = -v/R. Áp phê phải (a > 0) có w.y > 0 (ngược chiều kim đồng hồ nhìn từ trên).
(function (B) {
  'use strict';

  const DEFAULTS = {
    g: 9.81,
    // --- nỉ ---
    muSlide: 0.20,      // trượt bi-nỉ (Alciatore, billiards.colostate.edu: 0.15-0.4, điển hình 0.2)
    muRoll: 0.0084,     // cản lăn (0.005-0.015)
    muSpin: 0.0117,     // cản xoáy đứng; gia tốc góc = 5*muSpin*g/(2R), 0.0117 -> ~10 rad/s^2 (đo: 5-15)
    // --- mặt đá ---
    eBed: 0.50,         // độ nảy bi-mặt đá có nỉ (Alciatore ~0.5)
    vHop: 0.05,         // vận tốc đứng nhỏ hơn mức này coi như dính nỉ (nảy < 0.13 mm)
    // --- bi-bi (nhựa phenolic) ---
    eBall: 0.960,       // hệ số hồi phục (0.92-0.98); 0.96 cho bi đích đi xa gấp ~6.5 lần bi cái khi bi cái lăn chính diện (thật 6.5-8)
    muB0: 9.951e-3, muB1: 0.108, muB2: 1.088, // mu = b0 + b1*exp(-b2*v_trượt), Alciatore TP A.14 (số liệu Marlow)
    hertzK: 5.26e8,     // độ cứng Hertz của cặp bi phenolic (E ~ 5.8 GPa) N/m^1.5, chỉ dùng cho cụm bi dính nhau
    clusterGap: 1e-4,   // khe hở nhỏ hơn mức này xem là dính (thời gian chạm thật ~0.25 ms, bi lún ~0.1-0.8 mm)
    // --- băng (Mathavan, Jackson, Parkin 2010) ---
    // Bài báo khớp ee = 0.98, mu_w = 0.14 trên bàn snooker; bàn pool (cao su K-66, nỉ len) đo được nảy kém hơn và bám hơn.
    // Hiệu chỉnh (cùng muRoll nỉ nhanh) theo tốc độ lăn cần để chạy 1/2/3/4/5 lượt dọc bàn 9 ft: 1.36/2.86/5.39/9.89/~20 mph
    // (ước lượng của Jewett cho bàn điển hình, không phải số đo chính xác); cú 18 mph chạy 4-4.8 lượt; áp phê nghịch khép góc rõ.
    eCushion: 0.98,     // hồi phục năng lượng của cao su theo phương pháp tuyến tiếp xúc
    eCushionV: 0.0283,  // giảm theo vận tốc pháp tuyến (cao su nóng/lún sâu khi đập mạnh), 1/(m/s)
    eCushionMin: 0.70,
    muCushion: 0.26,    // ma sát bi-băng
    muCushionBed: 0.212,// ma sát bi-nỉ trong lúc ép băng
    tCushion: 0.006,    // thời gian bi lún vào cao su (~5-10 ms): đủ để bi hở nỉ vài mm bị mũi băng ép chạm nỉ ngay trong va chạm
    eJaw: 0.80,         // mặt hàm lỗ có miếng lót cứng nên nảy kém hơn
    // --- lỗ ---
    eLiner: 0.16, muLiner: 0.12, linerTilt: 0.25, // thành sau (da/nhựa) nghiêng ~14 độ nên ép bi đi xuống
    eRim: 0.30, muRim: 0.20,
    pocketDepth: 0.12,
    // --- mặt gỗ (bi văng) ---
    eRail: 0.45, muRail: 0.3,
    // --- đầu cơ ---
    cueMass: 0.54,      // 19 oz
    cueEff: 0.80,       // hồi phục đầu cơ da (cơ đánh 0.71-0.81, cơ phá phenolic ~0.87)
    cueSquirt: 2.0,     // góc squirt (độ) khi đánh lệch 0.5R; cơ thường 2-2.5, cơ low-deflection ~1.7-1.8
    tipFriction: 0.70   // ma sát đầu cơ-bi khi có lơ tốt (0.6-0.7)
  };
  const CLOTHS = {
    fast: { name: 'Nỉ nhanh (thi đấu)', muSlide: 0.20, muRoll: 0.0084, muSpin: 0.0117 },
    medium: { name: 'Nỉ vừa', muSlide: 0.22, muRoll: 0.0108, muSpin: 0.0140 },
    slow: { name: 'Nỉ chậm (quán)', muSlide: 0.25, muRoll: 0.0142, muSpin: 0.0175 }
  };

  const H = 1 / 480;
  const REST = 0, SLIDE = 1, ROLL = 2, SPIN = 3, AIR = 4, FALL = 5, POCKETED = 6, OFF = 7;
  const NAMES = ['rest', 'slide', 'roll', 'spin', 'air', 'fall', 'pocketed', 'off'];
  const CODE = {}; NAMES.forEach((n, i) => { CODE[n] = i; });
  // Bố cục mỗi bi trong mảng lõi
  const PX = 0, PY = 1, PZ = 2, VX = 3, VY = 4, VZ = 5, WX = 6, WY = 7, WZ = 8, QX = 9, QY = 10, QZ = 11, QW = 12, N = 13;
  const TOUCH = 1e-6;
  const sqrt = Math.sqrt, abs = Math.abs, min = Math.min, max = Math.max;
  const smooth = (x, lo, hi) => { const t = min(1, max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

  // Băm (seed, a, b) -> [0,1), để trượt cơ tất định
  function hash01(seed, a, b) {
    let h = (Math.floor(seed) ^ 0x9e3779b9) | 0;
    h = Math.imul(h ^ Math.round(a * 1e4), 0x85ebca6b); h ^= h >>> 13;
    h = Math.imul(h ^ Math.round(b * 1e4), 0xc2b2ae35); h ^= h >>> 16;
    h = Math.imul(h, 0x2545f491); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  function World(opts) {
    if (!opts) return;
    this.table = opts.table || B.Table.make();
    this.cloth = CLOTHS[opts.cloth] ? opts.cloth : 'fast';
    const c = CLOTHS[this.cloth];
    this.params = Object.assign({}, DEFAULTS, { muSlide: c.muSlide, muRoll: c.muRoll, muSpin: c.muSpin }, opts.params || {});
    this.R = this.table.R; this.m = this.table.mass;
    this.time = 0; this.events = []; this.balls = [];
    this._quiet = false; this._noQ = false;
    this._prepTable();
    this._alloc(0);
  }
  const P = World.prototype;

  P._prepTable = function () {
    const t = this.table, R = this.R;
    // hộp bao + dữ liệu phẳng cho từng đoạn băng
    this.segs = t.segments.map(s => ({
      x1: s.x1, z1: s.z1, x2: s.x2, z2: s.z2, len: s.len, nx: s.nx, nz: s.nz,
      tx: (s.x2 - s.x1) / s.len, tz: (s.z2 - s.z1) / s.len, cushion: s.cushion, kind: s.kind,
      loX: min(s.x1, s.x2) - R, hiX: max(s.x1, s.x2) + R, loZ: min(s.z1, s.z2) - R, hiZ: max(s.z1, s.z2) + R
    }));
    this.holes = t.pockets.map(p => {
      const L = p.kind === 'corner' ? Math.SQRT2 : 1;
      return { id: p.id, x: p.x, z: p.z, r: p.r, ox: p.sx / L, oz: p.sz / L };
    });
    const s = (t.noseH - R) / R;
    this.sinT = s; this.cosT = sqrt(1 - s * s); this.noseD = R * this.cosT;
  };

  P._alloc = function (n) {
    this.n = n; this._ri = -1; this._reach = 0; // bi cái đang theo dõi (chỉ số, -1 là thôi) và x xa nhất trước chạm đầu
    this.S = new Float64Array(n * N);     // trạng thái lõi tại _tc
    this.S0 = new Float64Array(n * N);    // trạng thái lõi ở bước trước (để nội suy hình)
    this.V = new Float64Array(n * N);     // giá trị đã chép ra ball lần cuối (nhận biết sửa từ ngoài)
    this.st = new Uint8Array(n); this.vst = new Uint8Array(n);
    this.pk = new Int8Array(n).fill(-1);
    this.railT = new Float64Array(n);
    this.hold = new Float64Array(n);      // thời gian bi đã đi trước trong _hertz, phải đứng chờ thế giới đuổi kịp
    this.mvl = new Int32Array(n); this.E = new Float64Array(n * 3);     // độ dời dự kiến trong phần bước còn lại
    this._tc = this.time; this._tp = this.time;
  };

  // ---------- đồng bộ ball <-> lõi ----------
  P._write = function (alpha) {
    const { S, S0, V, st, vst, balls } = this, k = 1 - alpha;
    for (let i = 0, o = 0; i < this.n; i++, o += N) {
      const b = balls[i];
      if (alpha >= 1) for (let j = 0; j < N; j++) V[o + j] = S[o + j];
      else {
        for (let j = 0; j < 3; j++) V[o + j] = S0[o + j] * k + S[o + j] * alpha;
        for (let j = 3; j < 9; j++) V[o + j] = S[o + j];
        let l = 0;
        for (let j = 9; j < N; j++) { const q = S0[o + j] * k + S[o + j] * alpha; V[o + j] = q; l += q * q; }
        l = l > 0 ? 1 / sqrt(l) : 1;
        for (let j = 9; j < N; j++) V[o + j] *= l;
      }
      b.pos.x = V[o]; b.pos.y = V[o + 1]; b.pos.z = V[o + 2];
      b.vel.x = V[o + 3]; b.vel.y = V[o + 4]; b.vel.z = V[o + 5];
      b.w.x = V[o + 6]; b.w.y = V[o + 7]; b.w.z = V[o + 8];
      b.q.x = V[o + 9]; b.q.y = V[o + 10]; b.q.z = V[o + 11]; b.q.w = V[o + 12];
      vst[i] = st[i]; b.state = NAMES[st[i]]; b.pocket = this.pk[i] < 0 ? null : this.pk[i];
    }
  };
  // Người dùng có thể sửa thẳng ball.pos / vel / w / state: phát hiện và nạp lại vào lõi.
  P._read = function () {
    const { S, V, st, vst, balls } = this;
    if (balls.length !== this.n) { this._rebuild(); return; }
    let changed = false;
    for (let i = 0, o = 0; i < this.n; i++, o += N) {
      const b = balls[i], p = b.pos, v = b.vel, w = b.w;
      const c = CODE[b.state];
      if (p.x === V[o] && p.y === V[o + 1] && p.z === V[o + 2] && v.x === V[o + 3] && v.y === V[o + 4] && v.z === V[o + 5] &&
        w.x === V[o + 6] && w.y === V[o + 7] && w.z === V[o + 8] && c === vst[i]) continue;
      changed = true;
      this._load(i, b, c !== vst[i]);
    }
    if (changed) { this._tc = this._tp = this.time; this._write(1); }
  };
  P._load = function (i, b, stateSet) {
    const o = i * N, S = this.S, p = b.pos, v = b.vel, w = b.w, q = b.q;
    S[o] = p.x; S[o + 1] = p.y; S[o + 2] = p.z; S[o + 3] = v.x; S[o + 4] = v.y; S[o + 5] = v.z;
    S[o + 6] = w.x; S[o + 7] = w.y; S[o + 8] = w.z; S[o + 9] = q.x; S[o + 10] = q.y; S[o + 11] = q.z; S[o + 12] = q.w;
    this.hold[i] = 0;
    const c = CODE[b.state] === undefined ? REST : CODE[b.state];
    this.pk[i] = b.pocket === null || b.pocket === undefined ? -1 : b.pocket;
    if (c >= POCKETED) { this.st[i] = c; for (let j = 3; j < 9; j++) S[o + j] = 0; return; }
    this.pk[i] = -1;
    if (p.y > this.R + 1e-6 || v.y > this.params.vHop || (c === FALL && stateSet)) this.st[i] = AIR;
    else { S[o + 1] = this.R; S[o + 4] = 0; this._classify(i); }
  };
  P._rebuild = function () {
    const n = this.balls.length;
    this._alloc(n);
    for (let i = 0; i < n; i++) this._load(i, this.balls[i], true);
    this._write(1);
  };

  function makeBall(id, x, z, R) {
    // hướng ban đầu khác nhau theo số bi, xác định
    const a = 0.7 + id * 1.37, s = Math.sin(a / 2), k = 1 / sqrt(3), b = id % 2 ? k : -k;
    return { id, pos: { x, y: R, z }, vel: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 },
      q: { x: s * k, y: s * b, z: s * k, w: Math.cos(a / 2) }, state: 'rest', pocket: null };
  }
  P.setBalls = function (list) {
    this.balls = list.map(b => makeBall(b.id, b.x, b.z, this.R));
    this._rebuild();
  };
  P._index = function (id) { for (let i = 0; i < this.balls.length; i++) if (this.balls[i].id === id) return i; return -1; };
  P.getBall = function (id) { const i = this._index(id); return i < 0 ? null : this.balls[i]; };
  P.placeBall = function (id, x, z) {
    this._read();
    const i = this._index(id);
    if (i < 0) { this.balls.push(makeBall(id, x, z, this.R)); this._rebuild(); return this.balls[this.n - 1]; }
    const b = this.balls[i], o = i * N;
    b.pos.x = x; b.pos.y = this.R; b.pos.z = z; b.pocket = null; b.state = 'rest';
    b.vel.x = b.vel.y = b.vel.z = b.w.x = b.w.y = b.w.z = 0;
    this._load(i, b, true);
    this.S0.set(this.S.subarray(o, o + N), o); this.V.set(this.S.subarray(o, o + N), o); this.vst[i] = this.st[i];
    return b;
  };
  P.canPlace = function (id, x, z) {
    const t = this.table, R = this.R;
    // tâm bi tới được cách mũi băng noseD = R cos(theta) (mũi băng cao hơn tâm bi)
    if (!(abs(x) <= t.a - this.noseD + 1e-9 && abs(z) <= t.b - this.noseD + 1e-9)) return false;
    for (const h of this.holes) if (Math.hypot(x - h.x, z - h.z) < h.r + 1e-4) return false;
    for (const b of this.balls) {
      if (b.id === id || b.state === 'pocketed' || b.state === 'off') continue;
      if (Math.hypot(b.pos.x - x, b.pos.y - R, b.pos.z - z) < 2 * R - 1e-7) return false;
    }
    return true;
  };
  P._coreMoving = function () {
    const st = this.st;
    for (let i = 0; i < this.n; i++) if (st[i] !== REST && st[i] < POCKETED) return true;
    return false;
  };
  P.isMoving = function () { this._read(); return this._coreMoving() || this._tc > this.time + 1e-9; };
  P.drainEvents = function () { const e = this.events; this.events = []; return e; };
  P._emit = function (e) { if (!this._quiet) this.events.push(e); };

  P.clone = function () {
    this._read();
    const w = new World();
    w._copyFrom(this);
    w.time = w._tc = w._tp = this._tc;
    w.balls = this.balls.map(b => ({ id: b.id, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, state: 'rest', pocket: null }));
    w._write(1);
    return w;
  };
  P._copyFrom = function (o) {
    this.table = o.table; this.cloth = o.cloth; this.params = o.params; this.R = o.R; this.m = o.m;
    this.segs = o.segs; this.holes = o.holes; this.sinT = o.sinT; this.cosT = o.cosT; this.noseD = o.noseD;
    this.events = []; this._quiet = false; this._noQ = false;
    if (this.n !== o.n) { this.time = o._tc; this._alloc(o.n); }
    this.S.set(o.S); this.st.set(o.st); this.pk.set(o.pk); this.railT.set(o.railT); this.hold.set(o.hold);
    this.time = this._tc = this._tp = o._tc; this._ri = o._ri; this._reach = o._reach;
  };

  // ---------- chuyển động trên nỉ ----------
  P._classify = function (i) {
    const o = i * N, S = this.S, R = this.R;
    const ux = S[o + VX] + R * S[o + WZ], uz = S[o + VZ] - R * S[o + WX];
    const v2 = S[o + VX] * S[o + VX] + S[o + VZ] * S[o + VZ];
    if (ux * ux + uz * uz > 1e-10) this.st[i] = SLIDE;
    else if (v2 > 1e-10) this.st[i] = ROLL;
    else { S[o + VX] = S[o + VZ] = S[o + WX] = S[o + WZ] = 0; this.st[i] = abs(S[o + WY]) > 1e-3 ? SPIN : REST; if (this.st[i] === REST) S[o + WY] = 0; }
  };
  // vị trí dự kiến sau dt (không đổi trạng thái), ghi độ dời vào E
  P._look = function (i, dt) {
    const o = i * N, S = this.S, E = this.E, e = i * 3, R = this.R, g = this.params.g, st = this.st[i];
    let dx = 0, dy = 0, dz = 0;
    if (st >= AIR) {
      dx = S[o + VX] * dt; dz = S[o + VZ] * dt; dy = S[o + VY] * dt - 0.5 * g * dt * dt;
      if (st === AIR && S[o + PY] + dy < R && S[o + PY] >= R) dy = R - S[o + PY];
    } else if (st === SLIDE || st === ROLL) {
      let vx = S[o + VX], vz = S[o + VZ];
      if (st === SLIDE) {
        const mu = this.params.muSlide * g;
        const ux = vx + R * S[o + WZ], uz = vz - R * S[o + WX], u = sqrt(ux * ux + uz * uz);
        const ts = 2 * u / (7 * mu), t = dt < ts ? dt : ts, k = u > 0 ? mu / u : 0;
        dx = vx * t - 0.5 * k * ux * t * t; dz = vz * t - 0.5 * k * uz * t * t;
        vx -= k * ux * t; vz -= k * uz * t; dt -= t;
      }
      if (dt > 0) {
        const ar = this.params.muRoll * g, v = sqrt(vx * vx + vz * vz);
        if (v > 1e-9) { const t = min(dt, v / ar), s = t - 0.5 * ar * t * t / v; dx += vx * s; dz += vz * s; }
      }
    }
    E[e] = dx; E[e + 1] = dy; E[e + 2] = dz;
  };
  P._rotate = function (o, wx, wy, wz, dt) {
    const S = this.S, w = sqrt(wx * wx + wy * wy + wz * wz), th = w * dt * 0.5;
    if (th < 1e-9) return;
    const s = Math.sin(th) / w, c = Math.cos(th), ax = wx * s, ay = wy * s, az = wz * s;
    const x = S[o + QX], y = S[o + QY], z = S[o + QZ], q = S[o + QW];
    let nx = c * x + ax * q + ay * z - az * y, ny = c * y + ay * q + az * x - ax * z,
      nz = c * z + az * q + ax * y - ay * x, nw = c * q - ax * x - ay * y - az * z;
    const l = 1.5 - 0.5 * (nx * nx + ny * ny + nz * nz + nw * nw); // chuẩn hoá bậc nhất
    S[o + QX] = nx * l; S[o + QY] = ny * l; S[o + QZ] = nz * l; S[o + QW] = nw * l;
  };
  P._roll = function (i, dt) {   // tiến chính xác một bi trên nỉ
    const o = i * N, S = this.S, R = this.R, p = this.params, g = p.g;
    const w0x = S[o + WX], w0y = S[o + WY], w0z = S[o + WZ];
    let left = dt, vx = S[o + VX], vz = S[o + VZ];
    if (this.st[i] === SLIDE) {
      const mu = p.muSlide * g;
      const ux = vx + R * S[o + WZ], uz = vz - R * S[o + WX], u = sqrt(ux * ux + uz * uz);
      const ts = 2 * u / (7 * mu), t = left < ts ? left : ts, k = u > 0 ? mu / u : 0;
      S[o + PX] += vx * t - 0.5 * k * ux * t * t; S[o + PZ] += vz * t - 0.5 * k * uz * t * t;
      vx -= k * ux * t; vz -= k * uz * t;
      if (left < ts) {
        const al = 2.5 * k * t / R;
        S[o + WX] += al * uz; S[o + WZ] -= al * ux; left = 0;
      } else { this.st[i] = ROLL; S[o + WX] = vz / R; S[o + WZ] = -vx / R; left -= t; }
    }
    if (this.st[i] === ROLL && left > 0) {
      const ar = p.muRoll * g, v = sqrt(vx * vx + vz * vz), tr = v / ar;
      if (left < tr) {
        const s = left - 0.5 * ar * left * left / v, f = 1 - ar * left / v;
        S[o + PX] += vx * s; S[o + PZ] += vz * s; vx *= f; vz *= f;
      } else { S[o + PX] += vx * tr * 0.5; S[o + PZ] += vz * tr * 0.5; vx = vz = 0; this.st[i] = SPIN; }
      S[o + WX] = vz / R; S[o + WZ] = -vx / R;
    }
    S[o + VX] = vx; S[o + VZ] = vz;
    const dw = 5 * p.muSpin * g / (2 * R) * dt;
    if (abs(w0y) <= dw) { S[o + WY] = 0; if (this.st[i] === SPIN) this.st[i] = REST; }
    else S[o + WY] = w0y - (w0y > 0 ? dw : -dw);
    if (!this._noQ) this._rotate(o, 0.5 * (w0x + S[o + WX]), 0.5 * (w0y + S[o + WY]), 0.5 * (w0z + S[o + WZ]), dt);
  };

  // ---------- va chạm với vật tĩnh (mặt đá, mép lỗ, gỗ): n hướng về phía tâm bi ----------
  // Trả về tốc độ pháp tuyến tiếp cận.
  P._static = function (o, nx, ny, nz, e, mu) {
    const S = this.S, R = this.R;
    const vn = S[o + VX] * nx + S[o + VY] * ny + S[o + VZ] * nz;
    if (vn >= 0) return 0;
    if (vn > -0.06) e = 0;
    const J = -(1 + e) * vn;
    // vận tốc điểm chạm: v + w x (-R n)
    const wx = S[o + WX], wy = S[o + WY], wz = S[o + WZ];
    let ux = S[o + VX] - vn * nx - R * (wy * nz - wz * ny), uy = S[o + VY] - vn * ny - R * (wz * nx - wx * nz), uz = S[o + VZ] - vn * nz - R * (wx * ny - wy * nx);
    const u = sqrt(ux * ux + uy * uy + uz * uz);
    S[o + VX] += J * nx; S[o + VY] += J * ny; S[o + VZ] += J * nz;
    if (u > 1e-9) {
      const k = min(mu * J, u * 2 / 7) / u, fx = -k * ux, fy = -k * uy, fz = -k * uz, c = 2.5 / R;
      S[o + VX] += fx; S[o + VY] += fy; S[o + VZ] += fz;
      S[o + WX] -= c * (ny * fz - nz * fy); S[o + WY] -= c * (nz * fx - nx * fz); S[o + WZ] -= c * (nx * fy - ny * fx);
    }
    return -vn;
  };
  // Sau mọi xung: bi trên nỉ bị ép xuống thì nảy mặt đá, bị hất lên thì bay
  P._settle = function (i, eBed, muK) {
    const o = i * N, S = this.S, p = this.params;
    if (this.st[i] >= AIR) return;
    if (S[o + VY] < -1e-4) {
      const v = this._static(o, 0, 1, 0, eBed === undefined ? p.eBed : eBed, p.muSlide * (muK === undefined ? 1 : muK));
      if (v > 0.15) this._emit({ t: this._now, type: 'bounce', ball: this.balls ? this._id(i) : i, v });
    }
    if (S[o + VY] > p.vHop) { this.st[i] = AIR; this.railT[i] = 0; } else { S[o + VY] = 0; S[o + PY] = this.R; this._classify(i); }
  };
  P._find = function (id) { return (this._src || this)._index(id); };
  P._id = function (i) { return (this._src || this).balls[i].id; };

  // ---------- bi - bi ----------
  P._pairVn = function (i, j) {
    const S = this.S, a = i * N, b = j * N;
    const dx = S[b] - S[a], dy = S[b + 1] - S[a + 1], dz = S[b + 2] - S[a + 2], d = sqrt(dx * dx + dy * dy + dz * dz);
    return ((S[a + VX] - S[b + VX]) * dx + (S[a + VY] - S[b + VY]) * dy + (S[a + VZ] - S[b + VZ]) * dz) / d;
  };
  P._ballBall = function (i, j) {
    const S = this.S, R = this.R, p = this.params, a = i * N, b = j * N;
    let nx = S[b] - S[a], ny = S[b + 1] - S[a + 1], nz = S[b + 2] - S[a + 2];
    const d = sqrt(nx * nx + ny * ny + nz * nz); nx /= d; ny /= d; nz /= d;
    const gx = S[a + VX] - S[b + VX], gy = S[a + VY] - S[b + VY], gz = S[a + VZ] - S[b + VZ];
    const vn = gx * nx + gy * ny + gz * nz;
    if (d < 2 * R) { // sai số TOI cỡ micromet: tách ra cho khít
      const c = (2 * R - d) * 0.5 + 1e-9, si = this.st[i], sj = this.st[j];
      S[a] -= nx * c; S[a + 2] -= nz * c; S[b] += nx * c; S[b + 2] += nz * c;
      if (si >= AIR) S[a + 1] -= ny * c; if (sj >= AIR) S[b + 1] += ny * c;
    }
    if (vn <= 0) return 0;
    if (this._gather(i, j) > 2 && vn > 0.02) { this._hertz(i, j); return vn; }
    this._emitBall(i, j, vn);
    const J = 0.5 * (1 + (vn < 0.01 ? 0 : p.eBall)) * vn; // chia cho m
    const wx = (S[a + WX] + S[b + WX]) * R, wy = (S[a + WY] + S[b + WY]) * R, wz = (S[a + WZ] + S[b + WZ]) * R;
    const tx = gx - vn * nx + wy * nz - wz * ny, ty = gy - vn * ny + wz * nx - wx * nz, tz = gz - vn * nz + wx * ny - wy * nx;
    const s = sqrt(tx * tx + ty * ty + tz * tz);
    let fx = 0, fy = 0, fz = 0;
    if (s > 1e-9) {
      const mu = p.muB0 + p.muB1 * Math.exp(-p.muB2 * s), k = min(mu * J, s / 7) / s;
      fx = k * tx; fy = k * ty; fz = k * tz;
      const c = 2.5 / R, cx = c * (ny * fz - nz * fy), cy = c * (nz * fx - nx * fz), cz = c * (nx * fy - ny * fx);
      S[a + WX] -= cx; S[a + WY] -= cy; S[a + WZ] -= cz; S[b + WX] -= cx; S[b + WY] -= cy; S[b + WZ] -= cz;
    }
    S[a + VX] -= J * nx + fx; S[a + VY] -= J * ny + fy; S[a + VZ] -= J * nz + fz;
    S[b + VX] += J * nx + fx; S[b + VY] += J * ny + fy; S[b + VZ] += J * nz + fz;
    this._settle(i); this._settle(j);
    return vn;
  };
  P._emitBall = function (i, j, v) {
    if (this._onHit) this._onHit(i, j, v);
    if (this._quiet) return;
    const S = this.S;
    // bi cái luôn là a; nếu không thì bi nhanh hơn là a
    const ia = this._id(i), ib = this._id(j), sp = k => { const o = k * N; return S[o + 3] ** 2 + S[o + 5] ** 2; };
    if (ib === 0 || (ia !== 0 && sp(j) > sp(i))) { const t = i; i = j; j = t; }
    if (v < 0.01) { // ép nhau liên tục: đừng xả sự kiện
      for (let k = this.events.length - 1; k >= 0 && this._now - this.events[k].t < 0.1; k--) { const e = this.events[k]; if (e.type === 'ball' && e.a === this._id(i) && e.b === this._id(j)) return; }
    }
    const a = i * N, b = j * N, e = { t: this._now, type: 'ball', a: this._id(i), b: this._id(j), v, x: (S[a] + S[b]) / 2, y: (S[a + 1] + S[b + 1]) / 2, z: (S[a + 2] + S[b + 2]) / 2 };
    if (i === this._ri) { e.reachX = max(this._reach, S[a]); this._ri = -1; } // chạm đầu của bi cái: tâm bi đã đi xa nhất tới đâu theo x (luật vạch)
    this.events.push(e);
  };

  // Cụm bi dính nhau: gom các bi nối với i hoặc j bằng khe < clusterGap
  const CL = new Int32Array(64), IN = new Uint8Array(256);
  P._gather = function (i, j) {
    const S = this.S, n = this.n, lim = (2 * this.R + this.params.clusterGap) ** 2, st = this.st;
    if (n > 64) return 2;
    IN.fill(0, 0, n); CL[0] = i; CL[1] = j; IN[i] = IN[j] = 1;
    let c = 2;
    for (let h = 0; h < c; h++) {
      const a = CL[h] * N;
      for (let k = 0; k < n; k++) {
        if (IN[k] || st[k] >= POCKETED) continue;
        const b = k * N, dx = S[a] - S[b], dz = S[a + 2] - S[b + 2], dy = S[a + 1] - S[b + 1];
        if (dx * dx + dy * dy + dz * dz < lim) { IN[k] = 1; CL[c++] = k; }
      }
    }
    return c;
  };
  // Tích phân thời gian lực Hertz + giảm chấn (Tsuji 1992) qua khoảng chạm thật (~0.25-1 ms). Các tiếp xúc chồng
  // thời gian lên nhau như ngoài đời nên xung lan qua cụm bi đúng: con lắc Newton, bi dính, và phá bi.
  // Kết thúc ngay khi không còn cặp nào nén. Thời gian đã tiêu ghi vào hold[]: bi trong cụm đứng chờ đúng chừng đó, nên độ dời luôn là v*t thật.
  // Băng cũng là một tiếp xúc trong cụm: cao su mềm hơn bi nhiều (chạm ~6 ms so với 0.25 ms) nên trong lúc bi còn bị bi khác nén
  // nó chỉ lún vào băng (tối đa JAM), vừa hết nén thì nhận trọn xung băng Mathavan.
  const HX = new Float64Array(64 * 3), HV = new Float64Array(64 * 6), HP = new Float64Array(64 * 3), HS = new Uint8Array(64), SQ = new Uint8Array(64), JAM = 0.0008, F = new Float64Array(64 * 6);
  const KD = new Float64Array(1024), KI = new Int32Array(1024), KJ = new Int32Array(1024), KV = new Float64Array(1024), KO = new Int32Array(1024);
  P._hertz = function (i0, j0) {
    const S = this.S, R = this.R, p = this.params, m = this.m;
    const v0 = this._pairVn(i0, j0), D = 2 * R; let n = this._gather(i0, j0);
    const le = Math.log(p.eBall), alpha = Math.sqrt(5) * -le / sqrt(le * le + Math.PI * Math.PI);
    const K = p.hertzK, C = alpha * sqrt(0.5 * m * K), I = 0.4 * m * R * R;
    let nc = 0, no = 0, nb = 0, time = 0;
    const t0 = this._now, ev = this.events, onRail = this._onRail, xl = this.table.a - this.noseD, zl = this.table.b - this.noseD; let rails = [];
    this._onRail = null;
    for (let pass = 0; ; pass++) { // chạy lại khi bi trong cụm lấn sang bi ngoài cụm: bi đó cũng phải tham gia
    nc = no = 0; time = 0; this.events = rails = [];
    for (let a = 0; a < nb; a++) { const o = CL[a] * N; for (let j = 0; j < 6; j++) S[o + VX + j] = HV[a * 6 + j]; for (let j = 0; j < 3; j++) S[o + j] = HP[a * 3 + j]; this.st[CL[a]] = HS[a]; }
    for (let a = nb; a < n; a++) { const o = CL[a] * N; for (let j = 0; j < 6; j++) HV[a * 6 + j] = S[o + VX + j]; for (let j = 0; j < 3; j++) HP[a * 3 + j] = S[o + j]; HS[a] = this.st[CL[a]]; }
    nb = n;
    for (let a = 0; a < n; a++) { const o = CL[a] * N; HX[a * 3] = S[o]; HX[a * 3 + 1] = S[o + 1]; HX[a * 3 + 2] = S[o + 2]; }
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const dx = HX[a * 3] - HX[b * 3], dy = HX[a * 3 + 1] - HX[b * 3 + 1], dz = HX[a * 3 + 2] - HX[b * 3 + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < (D + 0.02) ** 2) {
        // độ dài nghỉ: cặp đã lỡ chồng nhau thì tính nén từ khoảng cách hiện tại, không để lò xo sinh năng lượng
        KI[nc] = a; KJ[nc] = b; KV[nc] = -1; KD[nc] = sqrt(d2) < D + 2.5 * TOUCH ? sqrt(d2) : D; nc++;
      }
    }
    const dt = 6e-6 * Math.pow(max(v0, 0.02), -0.2), steps = 900;
    for (let s = 0; s < steps; s++) {
      F.fill(0, 0, n * 6); SQ.fill(0, 0, n);
      let active = false;
      for (let c = 0; c < nc; c++) {
        const a = KI[c], b = KJ[c], A = a * 3, Bk = b * 3;
        let nx = HX[Bk] - HX[A], ny = HX[Bk + 1] - HX[A + 1], nz = HX[Bk + 2] - HX[A + 2];
        const d2 = nx * nx + ny * ny + nz * nz;
        if (d2 >= KD[c] * KD[c] && s > 0) continue;
        const d = sqrt(d2), del = KD[c] - d; nx /= d; ny /= d; nz /= d;
        const o = CL[a] * N, q = CL[b] * N;
        const gx = S[o + VX] - S[q + VX], gy = S[o + VY] - S[q + VY], gz = S[o + VZ] - S[q + VZ], vn = gx * nx + gy * ny + gz * nz;
        if (del <= 0) { if (c === 0 && s === 0) active = true; continue; }
        if (vn > 1e-4 || del > 1e-7) active = true; // bỏ qua cặp chỉ "nén" cỡ sai số máy
        SQ[a] = SQ[b] = 1;
        const r = sqrt(del), f = K * del * r + C * sqrt(r) * vn;
        if (KV[c] < 0) { KV[c] = max(vn, 0); KO[no++] = c; } else if (vn > KV[c]) KV[c] = vn;
        if (f <= 0) continue;
        const wx = (S[o + WX] + S[q + WX]) * R, wy = (S[o + WY] + S[q + WY]) * R, wz = (S[o + WZ] + S[q + WZ]) * R;
        const tx = gx - vn * nx + wy * nz - wz * ny, ty = gy - vn * ny + wz * nx - wx * nz, tz = gz - vn * nz + wx * ny - wy * nx;
        const u = sqrt(tx * tx + ty * ty + tz * tz);
        let fx = f * nx, fy = f * ny, fz = f * nz;
        if (u > 1e-9) {
          const mu = p.muB0 + p.muB1 * Math.exp(-p.muB2 * u), k = min(mu * f, 0.4 * m * u / (7 * dt)) / u;
          const qx = k * tx, qy = k * ty, qz = k * tz; fx += qx; fy += qy; fz += qz;
          const cx = R * (ny * qz - nz * qy), cy = R * (nz * qx - nx * qz), cz = R * (nx * qy - ny * qx);
          F[a * 6 + 3] -= cx; F[a * 6 + 4] -= cy; F[a * 6 + 5] -= cz; F[b * 6 + 3] -= cx; F[b * 6 + 4] -= cy; F[b * 6 + 5] -= cz;
        }
        F[a * 6] -= fx; F[a * 6 + 1] -= fy; F[a * 6 + 2] -= fz; F[b * 6] += fx; F[b * 6 + 1] += fy; F[b * 6 + 2] += fz;
      }
      // băng: bi đang tựa mũi băng và còn đi vào
      for (let a = 0; a < n; a++) {
        const A = a * 3, x = HX[A], z = HX[A + 2];
        if (abs(x) < xl && abs(z) < zl) continue;
        const i = CL[a], o = i * N;
        if (this.st[i] >= AIR && this._hole(x, z) || !this._nose(x, HX[A + 1], z)) continue;
        if (S[o + VX] * NS.x + S[o + VZ] * NS.z > -1e-6 || (SQ[a] && NS.pen < JAM)) continue;
        const nx = NS.x, nz = NS.z;
        S[o] = x; S[o + 1] = HX[A + 1]; S[o + 2] = z;
        this._now = t0 + time;
        const s0 = this.st[i];
        this._cushion(i, nx, nz, NS.seg, NS.jaw);
        if (s0 >= AIR) this.st[i] = s0;
        HX[A + 1] = S[o + 1];
      }
      if (!active) break;
      time += dt;
      const km = dt / m, ki = dt / I;
      for (let a = 0; a < n; a++) {
        const o = CL[a] * N, A = a * 3, f = a * 6;
        S[o + VX] += F[f] * km; S[o + VY] += F[f + 1] * km; S[o + VZ] += F[f + 2] * km;
        S[o + WX] += F[f + 3] * ki; S[o + WY] += F[f + 4] * ki; S[o + WZ] += F[f + 5] * ki;
        HX[A] += S[o + VX] * dt; HX[A + 1] += S[o + VY] * dt; HX[A + 2] += S[o + VZ] * dt;
      }
    }
    if (pass > 12) break;
    if (this.n > n) for (let k = 0; k < this.n; k++) {
      if (IN[k] || this.st[k] >= POCKETED) continue;
      const q = k * N;
      for (let a = 0; a < nb; a++) {
        const dx = HX[a * 3] - S[q], dy = HX[a * 3 + 1] - S[q + 1], dz = HX[a * 3 + 2] - S[q + 2];
        if (dx * dx + dy * dy + dz * dz < D * D) { IN[k] = 1; CL[n++] = k; break; }
      }
    }
    if (n === nb) break;
    }
    this.events = ev; this._onRail = onRail; this._now = t0;
    // chốt an toàn: sai số tích phân không được phép làm tăng động năng
    let e0 = 0, e1 = 0; const kw = 0.4 * R * R;
    for (let a = 0; a < n; a++) {
      const o = CL[a] * N, h = a * 6;
      e0 += HV[h] ** 2 + HV[h + 1] ** 2 + HV[h + 2] ** 2 + kw * (HV[h + 3] ** 2 + HV[h + 4] ** 2 + HV[h + 5] ** 2);
      e1 += S[o + VX] ** 2 + S[o + VY] ** 2 + S[o + VZ] ** 2 + kw * (S[o + WX] ** 2 + S[o + WY] ** 2 + S[o + WZ] ** 2);
    }
    if (e1 > e0) { const k = sqrt(e0 / e1); for (let a = 0; a < n; a++) { const o = CL[a] * N; for (let j = VX; j <= WZ; j++) S[o + j] *= k; } }
    for (let a = 0; a < n; a++) { const o = CL[a] * N; S[o] = HP[a * 3]; S[o + 1] = HP[a * 3 + 1]; S[o + 2] = HP[a * 3 + 2]; }
    for (let k = 0; k < no; k++) { const c = KO[k]; if (KV[c] > 1e-3 || k === 0) this._emitBall(CL[KI[c]], CL[KJ[c]], KV[c]); }
    for (const e of rails) { if (e.type === 'cushion' && onRail) onRail(this._find(e.ball)); this._emit(e); }
    // Nhận cả vị trí cuối: trong ~1 ms chạm, bi đã xê dịch vài mm và hướng nối tâm đã xoay. Trả về chỗ cũ thì các cặp
    // còn "tiếp cận" theo hình học cũ sẽ va lại hàng chục lần.
    for (let a = 0; a < n; a++) { const o = CL[a] * N; S[o] = HX[a * 3]; S[o + 2] = HX[a * 3 + 2]; if (this.st[CL[a]] >= AIR) S[o + 1] = HX[a * 3 + 1]; }
    for (let a = 0; a < n; a++) { const i = CL[a], o = i * N; if (this.st[i] !== REST || S[o + VX] !== 0 || S[o + VZ] !== 0 || S[o + VY] !== 0) { this._settle(i); this.hold[i] += time; } }
  };

  // ---------- băng: Mathavan 2010 ----------
  // N0 = pháp tuyến ngang hướng về phía bi. Tích phân xung Coulomb tại điểm chạm mũi băng (I) và điểm chạm nỉ (C).
  P._cushion = function (i, nx, nz, seg, jaw) {
    const o = i * N, S = this.S, R = this.R, p = this.params;
    // Độ hở nỉ: theo dõi y trong lúc chạm. Bi hở nhỏ bị ép xuống tới nỉ rồi được mặt đá đỡ (không dúi rồi nảy vọt lên);
    // bi bay cao thật thì chưa kịp chạm nỉ. Chuyển tiếp liên tục theo độ hở, không có ngưỡng cứng.
    const bed = this.st[i] !== FALL && this._floor(S[o], S[o + 2]) === 0;
    let gap = this.st[i] < AIR ? 0 : max(0, S[o + PY] - R);
    let hy = (this.table.noseH - S[o + PY]) / R; hy = max(-0.999, min(0.999, hy));
    const ch = sqrt(1 - hy * hy);
    const Nx = -nx * ch, Ny = hy, Nz = -nz * ch; // từ tâm bi tới điểm chạm
    let vx = S[o + VX], vy = S[o + VY], vz = S[o + VZ], wx = S[o + WX], wy = S[o + WY], wz = S[o + WZ];
    let vn = vx * Nx + vy * Ny + vz * Nz;
    if (vn <= 0) return 0;
    const v0 = vn;
    if (this._onRail) this._onRail(i);
    if (v0 > 0.01) this._emit({ t: this._now, type: 'cushion', ball: this._id(i), cushion: seg.cushion, kind: jaw ? 'jaw' : 'rail', v: v0, x: S[o] - nx * R, z: S[o + 2] - nz * R });
    let ee = v0 < 0.015 ? 0 : max(p.eCushionMin, p.eCushion - p.eCushionV * v0) * (jaw ? p.eJaw : 1);
    ee *= ee;
    const dP = v0 / 60, c = 2.5 / R, mw = p.muCushion * dP, lim = 2 / 7;
    let Wc = 0, Wr = 0, comp = true;
    const dts = p.tCushion / 116; // ~60 bước nén + ~56 bước nhả
    for (let k = 0; k < 400; k++) {
      // trượt tại I: v + w x (R N)
      const sx = vx - vn * Nx + R * (wy * Nz - wz * Ny), sy = vy - vn * Ny + R * (wz * Nx - wx * Nz), sz = vz - vn * Nz + R * (wx * Ny - wy * Nx);
      const s = sqrt(sx * sx + sy * sy + sz * sz);
      let f = 0; if (s > 1e-9) f = min(mw, s * lim) / s;
      const jx = -f * sx, jy = -f * sy, jz = -f * sz;
      let tx = -Nx * dP + jx, ty = -Ny * dP + jy, tz = -Nz * dP + jz;
      wx += c * (Ny * jz - Nz * jy); wy += c * (Nz * jx - Nx * jz); wz += c * (Nx * jy - Ny * jx);
      if (gap > 0) {
        gap += vy * dts;
        if (gap <= 0) { // chạm nỉ giữa chừng: nảy như mặt đá thường, băng còn ép thì lại bị dìm xuống
          gap = 0;
          const e = vy > -0.06 ? 0 : p.eBed, dn = -(1 + e) * vy, ux = vx + R * wz, uz = vz - R * wx, u = sqrt(ux * ux + uz * uz);
          vy = -e * vy;
          if (u > 1e-9) { const q = min(p.muSlide * dn, u * lim) / u, qx = -q * ux, qz = -q * uz; vx += qx; vz += qz; wx -= c * qz; wz += c * qx; }
          vn = vx * Nx + vy * Ny + vz * Nz;
        }
      }
      if (bed && gap === 0 && vy > 0) gap = 1e-12 + vy * dts;
      if (bed && gap === 0 && ty + vy < 0) { // băng ép bi xuống nỉ: phản lực (kể cả hãm vận tốc rơi) + ma sát tại C
        const dn = vy < 0 ? -ty - vy : -ty, ux = vx + R * wz, uz = vz - R * wx, u = sqrt(ux * ux + uz * uz);
        ty = vy < 0 ? -vy : 0;
        if (dn > 0 && u > 1e-9) {
          const q = min(p.muCushionBed * dn, u * lim) / u, qx = -q * ux, qz = -q * uz;
          tx += qx; tz += qz; wx -= c * qz; wz += c * qx;
        }
      }
      vx += tx; vy += ty; vz += tz;
      const v1 = vx * Nx + vy * Ny + vz * Nz, W = 0.5 * (vn + v1) * dP;
      vn = v1;
      if (comp) { if (v1 > 0) Wc += W; else { comp = false; if (ee === 0) break; } }
      else { Wr -= W; if (Wr >= ee * Wc) break; }
    }
    S[o + VX] = vx; S[o + VY] = vy; S[o + VZ] = vz; S[o + WX] = wx; S[o + WY] = wy; S[o + WZ] = wz;
    if (this.st[i] === AIR && bed) S[o + PY] = min(S[o + PY], R + gap);
    this._settle(i);
    return v0;
  };

  // ---------- bi bay / bi rơi lỗ: bước nhỏ, tiếp xúc tổng quát ----------
  P._hole = function (x, z) { // lỗ chứa điểm (x,z)
    for (const h of this.holes) { const dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz < h.r * h.r) return h; }
    return null;
  };
  P._floor = function (x, z) { // độ cao mặt đỡ (không kể lỗ)
    const t = this.table, ax = abs(x), az = abs(z);
    if (ax <= t.a && az <= t.b) return 0;
    const w = t.cushionDepth;
    if (ax > t.a + w + t.railWidth || az > t.b + w + t.railWidth) return -t.bedHeight;
    if (ax > t.a + w || az > t.b + w) return t.railTop;
    // trong dải cao su: thuộc đa giác băng nào thì là mặt băng, không thì là miệng lỗ (mặt đá)
    for (const c of t.cushions) {
      let inside = true, sg = 0;
      for (let k = 0; k < 4; k++) {
        const p = c.pts[k], q = c.pts[(k + 1) % 4], cr = (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x);
        if (sg === 0) sg = cr; else if (cr * sg < 0) { inside = false; break; }
      }
      if (inside) { // mặt cao su dốc thoải từ mũi băng (noseH) lên mặt gỗ (railTop) trong 1 cm đầu
        let d = 0.01;
        for (let k = 0; k < 3; k++) { const p = c.pts[k], q = c.pts[k + 1], L = Math.hypot(q.x - p.x, q.z - p.z); d = min(d, abs((q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x)) / L); }
        return t.noseH + (t.railTop - t.noseH) * d / 0.01;
      }
    }
    return 0;
  };
  // Bi tâm (x,y,z) có chạm/lún mũi băng không? Kết quả trong NS: pháp tuyến ngang (về phía bi), độ lún ngang, đoạn băng.
  const NS = { x: 0, z: 0, pen: 0, seg: null, jaw: false };
  P._nose = function (x, y, z) {
    const R = this.R, hh = this.table.noseH - y;
    if (abs(hh) >= R) return false;
    const dh = sqrt(R * R - hh * hh);
    let best = dh, hit = false;
    for (const s of this.segs) {
      if (x < s.loX || x > s.hiX || z < s.loZ || z > s.hiZ) continue;
      let u = (x - s.x1) * s.tx + (z - s.z1) * s.tz; const end = u <= 0 || u >= s.len;
      u = u < 0 ? 0 : u > s.len ? s.len : u;
      const cx = x - (s.x1 + s.tx * u), cz = z - (s.z1 + s.tz * u), d = sqrt(cx * cx + cz * cz), side = cx * s.nx + cz * s.nz;
      // tâm đã qua mũi băng ở phía trên: mặt băng đỡ (xem _floor), không đẩy ngang nữa
      if (d < best && side > (end ? -0.004 : -0.012) && (side > 0 || hh > 0)) {
        best = d; hit = true; NS.seg = s; NS.jaw = s.kind === 'jaw' || end;
        if (side > 0 && d > 1e-6) { NS.x = cx / d; NS.z = cz / d; } else { NS.x = s.nx; NS.z = s.nz; }
      }
    }
    NS.pen = dh - best;
    return hit;
  };
  P._fly = function (i, dt) {
    const o = i * N, S = this.S, R = this.R, p = this.params, t = this.table;
    let left = dt;
    while (left > 1e-12 && this.st[i] >= AIR && this.st[i] < POCKETED) {
      const v = sqrt(S[o + VX] * S[o + VX] + S[o + VY] * S[o + VY] + S[o + VZ] * S[o + VZ]);
      const h = min(left, 0.0006, 0.002 / max(v, 0.01)); left -= h;
      S[o + PX] += S[o + VX] * h; S[o + PZ] += S[o + VZ] * h;
      S[o + PY] += S[o + VY] * h - 0.5 * p.g * h * h; S[o + VY] -= p.g * h;
      if (!this._noQ) this._rotate(o, S[o + WX], S[o + WY], S[o + WZ], h);
      const cap = v * h + 2e-4; // mọi phép đẩy ra khỏi vật cản không vượt quãng vừa đi
      const T = this._now + (dt - left);
      const x = S[o], z = S[o + 2];
      // 1) lỗ
      const hole = this._hole(x, z);
      if (hole) {
        const dx = x - hole.x, dz = z - hole.z, rho = sqrt(dx * dx + dz * dz), rx = rho > 1e-9 ? dx / rho : 1, rz = rho > 1e-9 ? dz / rho : 0;
        const y = S[o + PY], back = rx * hole.ox + rz * hole.oz > -0.28;
        let hit = 0;
        if (y < R) this.st[i] = FALL;
        if (y < 0 || (back && y < t.railTop)) {
          const pen = rho + R - hole.r;
          if (pen > 0) {
            const k = y < -0.5 * R ? 0 : p.linerTilt, l = 1 / sqrt(1 + k * k);
            hit = this._static(o, -rx * l, -k * l, -rz * l, p.eLiner, p.muLiner);
            const q = min(pen, cap); S[o] -= rx * q; S[o + 2] -= rz * q;
          }
        } else if (y < R || back) { // mép đá phía trước (cao 0) hoặc miệng lót phía sau (cao railTop)
          const ey = back ? y - t.railTop : y, ex = rho - hole.r, d = sqrt(ex * ex + ey * ey);
          if (d < R) {
            const nx = rx * ex / d, nz = rz * ex / d, ny = ey / d, pen = min(R - d, cap);
            hit = this._static(o, nx, ny, nz, p.eRim, p.muRim);
            S[o] += nx * pen; S[o + 1] += ny * pen; S[o + 2] += nz * pen;
            // cân bằng không bền ngay trên mép: đẩy nhẹ vào trong để không treo mãi
            if (S[o + VX] ** 2 + S[o + VZ] ** 2 < 4e-4) { S[o + VX] -= rx * p.g * h * 0.05; S[o + VZ] -= rz * p.g * h * 0.05; }
          }
        }
        if (hit > 0.15) this._emit({ t: T, type: 'rim', ball: this._id(i), v: hit });
        if (S[o + PY] < -p.pocketDepth) {
          this.st[i] = POCKETED; this.pk[i] = hole.id;
          this._emit({ t: T, type: 'pocket', ball: this._id(i), pocket: hole.id, v });
          for (let j = 3; j < 9; j++) S[o + j] = 0;
          return;
        }
      } else {
        // 2) mặt đỡ
        const f = this._floor(x, z), pen = f + R - S[o + PY];
        if (pen > 0) {
          if (f < 0) { // rơi ra ngoài bàn
            this.st[i] = OFF; this._emit({ t: T, type: 'off', ball: this._id(i) });
            for (let j = 3; j < 9; j++) S[o + j] = 0;
            return;
          }
          if (f === 0) {
            const vh = this._static(o, 0, 1, 0, p.eBed, p.muSlide);
            S[o + PY] = R;
            if (vh > 0.15) this._emit({ t: T, type: 'bounce', ball: this._id(i), v: vh });
            if (abs(S[o + VY]) < p.vHop) {
              S[o + VY] = 0; this._classify(i);
              if (left > 0) this._roll(i, left);
              return;
            }
            this.st[i] = AIR;
          } else if (S[o + PY] > t.noseH) {
            const vh = this._static(o, 0, 1, 0, p.eRail, p.muRail);
            S[o + PY] += min(pen, cap);
            if (vh > 0.15) this._emit({ t: T, type: 'bounce', ball: this._id(i), v: vh });
            this.railT[i] += h;
            const k = max(0, 1 - 0.8 * h); S[o + VX] *= k; S[o + VZ] *= k;
            if (this.railT[i] > 0.05 && S[o + VX] ** 2 + S[o + VZ] ** 2 < 0.0009 || this.railT[i] > 3) { // nằm trên thành bàn = ra ngoài
              this.st[i] = OFF; this._emit({ t: T, type: 'off', ball: this._id(i) });
              for (let j = 3; j < 9; j++) S[o + j] = 0;
              return;
            }
          }
        } else if (this.st[i] === FALL) this.st[i] = AIR;
      }
      // 3) mũi băng
      const y = S[o + PY], hh = t.noseH - y;
      if (abs(hh) < R && (abs(x) > t.a - R || abs(z) > t.b - R)) {
        if (this._nose(S[o], y, S[o + 2])) {
          this._now = T;
          const s0 = this.st[i];
          const bx = NS.x, bz = NS.z, dh = sqrt(R * R - hh * hh), dn = dh - NS.pen, d3 = sqrt(dn * dn + hh * hh);
          this._cushion(i, bx, bz, NS.seg, NS.jaw);
          this.st[i] = s0;
          // đẩy theo pháp tuyến 3D: bi rơi lên mép băng được nâng lên chứ không bị hất ngang
          if (d3 > 1e-6) { const q = min(R - d3, cap) / d3; S[o] += bx * dn * q; S[o + 2] += bz * dn * q; S[o + 1] -= hh * q; }
          this._now = T - (dt - left);
        }
      }
    }
  };

  // ---------- vòng lặp lõi ----------
  P._coreStep = function () {
    const { S, st, E, n, segs, holes, table, mvl, hold } = this, R = this.R, D2 = 4 * R * R;
    if (this._ri >= 0 && S[this._ri * N] > this._reach) this._reach = S[this._ri * N];
    let air = false;
    for (let i = 0; i < n; i++) if (st[i] === AIR || st[i] === FALL) { air = true; break; }
    const h = air ? H / 2 : H, t0 = this._tc;
    let rem = h;
    const xl = table.a - 0.045, zl = table.b - 0.045, nd = this.noseD;
    for (let iter = 0; ; iter++) {
      // bi vừa ra khỏi cụm còn nợ thời gian: chia bước tại lúc hết nợ để quét vẫn chính xác
      let lim = rem;
      for (let i = 0; i < n; i++) if (hold[i] > 0) { if (hold[i] < 1e-12 || st[i] === REST || st[i] >= POCKETED) hold[i] = 0; else if (hold[i] < lim) lim = hold[i]; }
      // bi bay: dừng đúng lúc đáp nỉ; trong tầm mũi băng / lỗ thì đi từng đoạn <= 0.7 mm. Nhờ vậy quét bi-bi và băng luôn thấy hết
      for (let i = 0; i < n; i++) { // (kể cả bi vừa bị hất lên giữa bước)
        if (st[i] !== AIR && st[i] !== FALL || hold[i] > 0) continue;
        const o = i * N, y = S[o + 1], vy = S[o + VY], v = sqrt(S[o + VX] * S[o + VX] + vy * vy + S[o + VZ] * S[o + VZ]) + 0.01, go = v * lim + R + 0.001;
        if (y > R) { const q = vy + sqrt(vy * vy + 2 * this.params.g * (y - R)), t = q / this.params.g + 1e-9; if (t < lim) lim = max(t, 1e-6); }
        if (y > -R && y < table.railTop + go && (abs(S[o]) > table.a - go || abs(S[o + 2]) > table.b - go)) lim = min(lim, max(0.0007 / v, 2e-6));
      }
      let tb = lim, kind = 0, ci = 0, cj = 0, cseg = null, cnx = 0, cnz = 0, cjaw = false;
      let nm = 0;
      for (let i = 0; i < n; i++) {
        const s = st[i];
        if (s === REST || s === SPIN) { const e = i * 3; E[e] = E[e + 1] = E[e + 2] = 0; } else if (s < POCKETED) { if (hold[i] > 0) { const e = i * 3; E[e] = E[e + 1] = E[e + 2] = 0; } else this._look(i, lim); mvl[nm++] = i; }
      }
      if (iter >= 1500) break; // không bao giờ cho bi chạy mà không quét va chạm: thà bỏ phần bước còn lại
      for (let k0 = 0; k0 < nm; k0++) {
        const i = mvl[k0], s = st[i];
        const o = i * N, e = i * 3, x = S[o], y = S[o + 1], z = S[o + 2], ex = E[e], ey = E[e + 1], ez = E[e + 2];
        // bi - bi
        for (let j = 0; j < n; j++) {
          if (iter >= 600) break; // cụm kẹt: chỉ còn giữ bi trong băng và lỗ
          const f = j * 3, b = j * N, dx = S[b] - x, rx = E[f] - ex;
          const reach = 2 * R + abs(rx); if (dx > reach || dx < -reach) continue;
          const dz = S[b + 2] - z, rz = E[f + 2] - ez;
          const reaz = 2 * R + abs(rz); if (dz > reaz || dz < -reaz) continue;
          const sj = st[j];
          if (j === i || sj >= POCKETED || (j < i && sj !== REST && sj !== SPIN)) continue; // cặp cùng chạy chỉ xét một lần
          const dy = S[b + 1] - y, ry = E[f + 1] - ey;
          const B2 = dx * rx + dy * ry + dz * rz;
          if (B2 >= 0) continue;
          const C2 = dx * dx + dy * dy + dz * dz - D2;
          if (C2 < 4 * R * TOUCH) { if (this._pairVn(i, j) > 1e-7) { tb = 0; kind = 1; ci = i; cj = j; } continue; }
          const A2 = rx * rx + ry * ry + rz * rz, disc = B2 * B2 - A2 * C2;
          if (disc <= 0) continue;
          const t = C2 / (-B2 + sqrt(disc)) * lim;
          if (t < tb) { tb = t; kind = 1; ci = i; cj = j; }
        }
        if (s >= AIR) continue;
        if (abs(x) + abs(ex) < xl && abs(z) + abs(ez) < zl) continue;
        // mép lỗ
        for (let k = 0; k < holes.length; k++) {
          const H0 = holes[k], dx = x - H0.x, dz = z - H0.z, r = H0.r;
          if (abs(dx) > r + abs(ex) || abs(dz) > r + abs(ez)) continue;
          const C2 = dx * dx + dz * dz - r * r, B2 = dx * ex + dz * ez;
          if (C2 <= 0) { tb = 0; kind = 3; ci = i; break; }
          if (B2 >= 0) continue;
          const A2 = ex * ex + ez * ez, disc = B2 * B2 - A2 * C2;
          if (disc <= 0) continue;
          const t = C2 / (-B2 + sqrt(disc)) * lim + 1e-9;
          if (t < tb) { tb = t; kind = 3; ci = i; }
        }
        // băng
        const lox = min(x, x + ex), hix = max(x, x + ex), loz = min(z, z + ez), hiz = max(z, z + ez);
        for (let k = 0; k < segs.length; k++) {
          const g = segs[k];
          if (hix < g.loX || lox > g.hiX || hiz < g.loZ || loz > g.hiZ) continue;
          const vn = ex * g.nx + ez * g.nz, px = x - g.x1, pz = z - g.z1;
          const d0 = px * g.nx + pz * g.nz;
          if (vn < 0 && d0 > 0) {
            let t = (d0 - nd) / -vn; if (t < 0) t = 0;
            if (t * lim < tb) {
              const u = (px + ex * t) * g.tx + (pz + ez * t) * g.tz;
              if (u >= 0 && u <= g.len && !(t * vn * -1 < TOUCH && S[o + VX] * g.nx + S[o + VZ] * g.nz > -1e-7)) {
                tb = t * lim; kind = 2; ci = i; cseg = g; cnx = g.nx; cnz = g.nz; cjaw = g.kind === 'jaw'; continue;
              }
            }
          }
          for (let q = 0; q < 2; q++) { // hai đầu đoạn = mũi hàm tròn
            const cx = q ? x - g.x2 : px, cz = q ? z - g.z2 : pz;
            const B2 = cx * ex + cz * ez; if (B2 >= 0) continue;
            const C2 = cx * cx + cz * cz - nd * nd, A2 = ex * ex + ez * ez;
            let t;
            if (C2 < 2 * nd * TOUCH) { if (S[o + VX] * cx + S[o + VZ] * cz > -1e-7 * nd) continue; t = 0; }
            else { const disc = B2 * B2 - A2 * C2; if (disc <= 0) continue; t = C2 / (-B2 + sqrt(disc)) * lim; }
            if (t < tb) {
              const qx = cx + ex * t / lim, qz = cz + ez * t / lim, l = sqrt(qx * qx + qz * qz);
              // chỉ nhận khi điểm gần nhất đúng là đầu đoạn (nằm ngoài khoảng của đoạn)
              const u = qx * g.tx + qz * g.tz; if (q ? u < -1e-9 : u > 1e-9) continue;
              tb = t; kind = 2; ci = i; cseg = g; cnx = qx / l; cnz = qz / l; cjaw = true;
            }
          }
        }
      }
      this._now = t0 + (h - rem);
      if (tb > 0) for (let i = 0; i < n; i++) {
        const s = st[i];
        if (s === REST || s >= POCKETED) continue;
        if (hold[i] > 0) { hold[i] -= tb; continue; }
        if (s >= AIR) this._fly(i, tb); else this._roll(i, tb);
      }
      rem -= tb;
      this._now = t0 + (h - rem);
      if (kind === 0) { if (rem > 1e-15) continue; break; }
      if (kind === 1) this._ballBall(ci, cj);
      else if (kind === 2) {
        const o = ci * N;
        // khử lún do quét tuyến tính
        const px = S[o] - cseg.x1, pz = S[o + 2] - cseg.z1, d = px * cseg.nx + pz * cseg.nz;
        if (cnx === cseg.nx && cnz === cseg.nz && d < nd) { S[o] += cnx * (nd - d + 1e-9); S[o + 2] += cnz * (nd - d + 1e-9); }
        this._cushion(ci, cnx, cnz, cseg, cjaw);
      } else { st[ci] = FALL; }
    }
    // chốt an toàn cuối: bi trên nỉ mà ở ngoài lòng bàn, hoặc bi bay quá xa / hỏng số, coi như văng
    for (let i = 0; i < n; i++) {
      const s = st[i], o = i * N; if (s >= POCKETED) continue;
      const ax = abs(S[o]), az = abs(S[o + 2]), m = s >= AIR ? 6 : 0.09;
      if (!(ax < table.a + m && az < table.b + m && S[o + 1] < 20)) {
        st[i] = OFF; hold[i] = 0; this._now = t0 + h; this._emit({ t: this._now, type: 'off', ball: this._id(i) });
        if (!(ax + az < 1e3)) { S[o] = table.a + 1; S[o + 1] = R; S[o + 2] = table.b + 1; }
        for (let j = VX; j <= WZ; j++) S[o + j] = 0;
      }
    }
    this._tc = t0 + h;
  };

  P.step = function (dt) {
    this._read();
    if (!(dt > 0)) return;
    const T = this.time + dt;
    let moving = this._coreMoving();
    if (!moving && this._tc <= this.time) { this.time = this._tc = this._tp = T; return; }
    while (moving && this._tc < T - 1e-9) {
      this.S0.set(this.S); this._tp = this._tc;
      this._coreStep();
      moving = this._coreMoving();
    }
    this.time = T;
    if (this._tc <= T + 1e-9) { if (!moving) this._tc = T; this._tp = this._tc; this._write(1); } else this._write((T - this._tp) / (this._tc - this._tp));
  };
  // Chạy tới khi đứng yên. Trả về mọi sự kiện tích luỹ (kể cả 'cue' của cú vừa đánh) và xoá hàng đợi, như drainEvents().
  // opts.until(world): dừng sớm khi trả true (gọi mỗi bước; world.balls CHƯA cập nhật, dùng world.events).
  // opts.noQ: bỏ tích phân hướng vẽ (nhanh hơn chút, cho AI).
  P.simulate = function (maxT, opts) {
    this._read();
    const end = this._tc + (maxT === undefined ? 20 : maxT), until = opts && opts.until;
    this._noQ = !!(opts && opts.noQ);
    while (this._tc < end && this._coreMoving()) { this._coreStep(); if (until && until(this)) break; }
    this._noQ = false;
    this.time = this._tp = this._tc;
    this._write(1);
    return this.drainEvents();
  };

  // ---------- đầu cơ ----------
  // Giới hạn lệch tâm (theo R): góc giữa lực và pháp tuyến có tan = d/sqrt(1-d^2) không được quá ma sát đầu cơ.
  function miscueLimit(cue, chalk) {
    let mu = cue && cue.tipFriction > 0 ? cue.tipFriction : DEFAULTS.tipFriction;
    mu = min(1, max(0.35, mu));
    chalk = chalk === undefined || chalk === null ? 1 : min(1, max(0, chalk));
    mu *= 0.62 + 0.38 * sqrt(chalk);
    return mu / sqrt(1 + mu * mu);
  }
  const RAMP_LO = 0.045, RAMP_HI = 0.025; // vùng rủi ro quanh giới hạn
  // Độ lệch an toàn tuyệt đối. Lơ tốt (>= 0.7): dưới 0.5R luôn an toàn với mọi cơ.
  function safeOffset(cue, chalk) {
    const lo = miscueLimit(cue, chalk) - RAMP_LO, c = chalk === undefined || chalk === null ? 1 : chalk;
    return lo < 0.5 ? lo + (0.5 - lo) * smooth(c, 0.5, 0.7) : lo;
  }
  function miscueChance(shot) {
    const d = Math.hypot(shot.a || 0, shot.b || 0), lo = safeOffset(shot.cue, shot.chalk);
    return smooth(d, lo, max(lo + 0.04, miscueLimit(shot.cue, shot.chalk) + RAMP_HI));
  }
  P._strikeCore = function (i, shot, allowMiscue) {
    const p = this.params, R = this.R, m = this.m, S = this.S, o = i * N;
    const cue = shot.cue || {}, M = cue.mass > 0 ? cue.mass : p.cueMass;
    let eff = cue.eff > 0 ? min(0.95, cue.eff) : p.cueEff;
    let a = shot.a || 0, b = shot.b || 0, d2 = a * a + b * b;
    if (d2 > 0.64) { const k = 0.8 / sqrt(d2); a *= k; b *= k; d2 = 0.64; }
    const el = min(1.5, max(0, shot.elev || 0)), ce = Math.cos(el), se = Math.sin(el), cd = Math.cos(shot.dir), sd = Math.sin(shot.dir);
    const V = max(0, shot.speed || 0);
    let miscue = false, r2 = 0.5;
    if (allowMiscue) {
      const pr = miscueChance(shot);
      const u = shot.seed === undefined || shot.seed === null ? 0.5 : hash01(shot.seed, a, b);
      r2 = shot.seed === undefined || shot.seed === null ? 0.5 : hash01(shot.seed + 7919, b, a);
      miscue = u < pr;
    }
    // trục cơ c, phải r, lên u (hệ gắn với cơ)
    const cx = ce * cd, cy = -se, cz = ce * sd, rx = -sd, rz = cd, ux = se * cd, uy = ce, uz = se * sd;
    const Vb = (1 + eff) * V / (1 + m / M + 2.5 * d2); // J/m, va chạm đầu cơ-bi có hồi phục, kể xoáy
    // squirt: khối lượng đầu cơ hiệu dụng suy từ góc danh định tại 0.5R (Alciatore TP A.31)
    let sq = cue.squirt === undefined || cue.squirt === null ? p.cueSquirt : max(0, cue.squirt);
    sq = sq > 0.15 ? sq * Math.PI / 180 : sq; // <= 0.15 hiểu là radian
    let squirt = 0;
    if (sq > 0) {
      const K = max(1, 1.08253 / Math.tan(sq) - 1.875);
      squirt = Math.atan(2.5 * a * sqrt(1 - min(1, a * a)) / (K + 2.5 * (1 - a * a)));
    }
    let v = Vb, spin = 1, lift = 0;
    if (miscue) { // đầu cơ trượt khỏi bi: yếu, lệch về phía đối diện điểm chạm, ít xoáy
      v = Vb * (0.28 + 0.22 * r2); spin = 0.3;
      squirt += (0.14 + 0.2 * r2) * a / 0.55;
      lift = -b * (0.35 + 0.4 * r2); // chọc quá thấp thì bi nhảy lên
    }
    const cs = Math.cos(squirt), ss = Math.sin(squirt);
    let vx = v * (cx * cs - rx * ss), vy = v * (cy * cs + lift), vz = v * (cz * cs - rz * ss);
    S[o + VX] = vx; S[o + VY] = vy; S[o + VZ] = vz;
    // w = (5/2)(v/R) * (a r + b u) x c ; r x c = u, u x c = -r
    const k = 2.5 * v * spin / R;
    S[o + WX] = k * (a * ux - b * rx); S[o + WY] = k * a * uy; S[o + WZ] = k * (a * uz - b * rz);
    this.st[i] = SLIDE;
    // Bi bị ép xuống đá. Cơ thấp: nỉ nuốt gần hết cú nảy; ~20-60 độ: nảy thật (jump); gần thẳng đứng: đầu cơ giữ bi (massé).
    // Cơ nặng còn chạy tới sau va chạm (V' = V - m vb/M: 540 g còn ~57%, 250 g chỉ ~25%) nên đè/chạm đúp bi sớm hơn nhiều:
    // cơ 540 g bắt đầu bị giữ từ ~28 độ, cơ nhảy 250 g tới ~54 độ.
    const light = smooth(0.54 - M, 0.04, 0.27), hold = 0.35 + 0.6 * light;
    const eb = miscue ? 0.4 : p.eBed * (0.2 + 0.8 * smooth(el, 0.10, 0.40)) * (1 - 0.92 * smooth(el, hold, hold + 0.7 - 0.15 * light)) * (1 + 0.25 * light);
    // Khi cơ gần thẳng đứng, đầu cơ kẹp bi vào nỉ trong ~1 ms: nếu cho ma sát Coulomb đủ thì xung này nuốt 2/3 xoáy ngay lập tức
    // và massé gần như chạy thẳng, trái với thực tế; giảm theo độ nâng (hệ số hiệu chỉnh, không đổi hướng cuối theo Coriolis).
    this._settle(i, eb, 1 - 0.7 * smooth(el, 0.7, 1.1));
    const w = sqrt(max(0, 1 - d2));
    return { miscue, squirt, ballSpeed: Math.hypot(S[o + VX], S[o + VZ]),
      x: S[o] + R * (a * rx + b * ux - w * cx), y: S[o + 1] + R * (b * uy - w * cy), z: S[o + 2] + R * (a * rz + b * uz - w * cz) };
  };
  P.strike = function (shot) {
    this._read();
    const i = this._index(0);
    if (i < 0 || this.st[i] >= POCKETED) return { miscue: false, ballSpeed: 0, squirt: 0 };
    this._tc = this._tp = this._now = this.time; this._ri = i; this._reach = this.S[i * N];
    const keep = this.events; this.events = [];
    const r = this._strikeCore(i, shot, true), late = this.events; this.events = keep;
    this._emit({ t: this.time, type: 'cue', speed: shot.speed, miscue: r.miscue, a: shot.a || 0, b: shot.b || 0, x: r.x, y: r.y, z: r.z });
    for (const e of late) this.events.push(e);
    this._write(1);
    return { miscue: r.miscue, ballSpeed: r.ballSpeed, squirt: r.squirt };
  };

  // ---------- đường ngắm ----------
  function track(list, x, z, st, force) { // polyline thưa: thêm điểm khi đổi hướng hoặc đủ xa
    const n = list.length;
    if (n === 0) { list.push({ x, z }); st.x = x; st.z = z; st.len = 0; return; }
    const dx = x - st.x, dz = z - st.z, d = sqrt(dx * dx + dz * dz);
    if (d < 1e-5) return;
    st.len += d; st.x = x; st.z = z;
    const p = list[n - 1], ex = x - p.x, ez = z - p.z, e = sqrt(ex * ex + ez * ez);
    if (n > 1) {
      const q = list[n - 2], hx = p.x - q.x, hz = p.z - q.z, l = sqrt(hx * hx + hz * hz);
      // p là điểm tạm: dời nó nếu vẫn thẳng hàng và chưa quá dài
      if (st.soft && abs(hx * dz - hz * dx) < 0.012 * l * d && hx * dx + hz * dz > 0 && l < 0.25) { p.x = x; p.z = z; st.soft = !force; return; }
    }
    if (e > 1e-5) { list.push({ x, z }); st.soft = !force; }
  }
  // Nếu bi chạm nằm trong cụm > 3 bi thì các đường sau va chạm dừng ở 0.45 s.
  // opts: cueLen (m, mặc định 6: đường bi cái trước khi chạm), afterLen (1.2), objLen (2.2), maxT (6), miscue (false)
  P.predict = function (shot, opts) {
    this._read();
    opts = opts || {};
    const res = { cue: [], hit: null, obj: [], cueAfter: [], cushionFirst: false };
    const ci = this._index(0);
    if (ci < 0 || this.st[ci] >= POCKETED) return res;
    let w = this._scratch;
    if (!w) { w = this._scratch = new World(); w.n = -1; }
    w._copyFrom(this); w._src = this; w._quiet = true; w._noQ = true; w._now = w._tc;
    const S = w.S, st = w.st, o = ci * N;
    const cueLen = opts.cueLen || 6, afterLen = opts.afterLen === undefined ? 1.2 : opts.afterLen, objLen = opts.objLen === undefined ? 2.2 : opts.objLen;
    let end = w._tc + (opts.maxT || 6);
    const T1 = {}, T2 = {}, T3 = {};
    let hit = -1;
    track(res.cue, S[o], S[o + 2], T1, true);
    w._onRail = i => {
      if (hit < 0) { if (i === ci) { res.cushionFirst = true; track(res.cue, S[o], S[o + 2], T1, true); } }
      else if (i === ci) track(res.cueAfter, S[o], S[o + 2], T3, true);
      else if (i === hit) track(res.obj, S[i * N], S[i * N + 2], T2, true);
    };
    w._onHit = (i, j) => {
      if (hit >= 0) {
        if (i === hit || j === hit) track(res.obj, S[hit * N], S[hit * N + 2], T2, true);
        if (i === ci || j === ci) track(res.cueAfter, S[o], S[o + 2], T3, true);
        return;
      }
      if (i !== ci && j !== ci) return;
      hit = i === ci ? j : i;
      // chạm vào cụm: 15 bi tung toé, đường sau đó hỗn loạn nên chỉ mô phỏng thêm 0.45 s
      if (w._gather(i, j) > 3) end = min(end, w._tc + 0.45);
      const b = hit * N, dx = S[b] - S[o], dz = S[b + 2] - S[o + 2], l = Math.hypot(dx, dz), v = Math.hypot(S[o + VX], S[o + VZ]);
      track(res.cue, S[o], S[o + 2], T1, true);
      const c = v > 0 && l > 0 ? (dx * S[o + VX] + dz * S[o + VZ]) / (l * v) : 1;
      res.hit = { ballId: this.balls[hit].id, x: S[o], z: S[o + 2], cut: Math.acos(max(-1, min(1, c))) };
      track(res.obj, S[b], S[b + 2], T2, true); track(res.cueAfter, S[o], S[o + 2], T3, true);
    };
    w._strikeCore(ci, shot, !!opts.miscue);
    const live = i => st[i] !== REST && st[i] < FALL;
    while (w._tc < end) {
      w._coreStep();
      if (hit < 0) {
        track(res.cue, S[o], S[o + 2], T1);
        if (!live(ci) || T1.len > cueLen) break;
      } else {
        const a = T3.len < afterLen && live(ci), b = T2.len < objLen && live(hit);
        if (T3.len < afterLen) track(res.cueAfter, S[o], S[o + 2], T3);
        if (T2.len < objLen) track(res.obj, S[hit * N], S[hit * N + 2], T2);
        if (!a && !b) break;
      }
    }
    w._onHit = w._onRail = null;
    return res;
  };

  // Tổng động năng (kèm thế năng), tiện cho kiểm thử
  P.energy = function () {
    this._read();
    let e = 0; const m = this.m, I = 0.4 * m * this.R * this.R;
    for (const b of this.balls) if (b.state !== 'pocketed' && b.state !== 'off')
      e += 0.5 * m * (b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2) + 0.5 * I * (b.w.x ** 2 + b.w.y ** 2 + b.w.z ** 2) + m * this.params.g * (b.pos.y - this.R);
    return e;
  };

  B.Physics = { DEFAULTS, CLOTHS, createWorld: o => new World(o || {}), miscueLimit, safeOffset, miscueChance };
})(globalThis.Bida = globalThis.Bida || {});
