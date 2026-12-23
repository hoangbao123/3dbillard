// Đối thủ máy: liệt kê cú, ngắm bi ma có bù throw/squirt bằng mô phỏng, chấm điểm bằng chính luật + vật lý thật,
// thử lại với sai số của trình để chọn cú chắc ăn, rồi mới thêm sai số tay vào cú cuối.
(function (B) {
  'use strict';
  // aimErr: sai số hướng (rad); powErr: sai số lực (tỉ lệ); spinErr: sai số điểm chạm (R)
  // targets: số cú ăn được xét kỹ; mc: số lần thử nhiễu mỗi cú; whim: độ "nhìn nhầm" khi so cú; budget: ms nghĩ tối đa
  const LEVELS = [
    { id: 'tap', name: 'Tập tễnh', desc: 'Mới cầm cơ, thấy bi là đánh.', aimErr: 0.0160, powErr: 0.20, spinErr: 0.08, lookahead: 0, targets: 2, mc: 1, whim: 0.35, safe: false, maxSpin: 0.15, breakSpeed: 4.4, budget: 500, cue: 'quan', breakCue: 'quan' },
    { id: 'quan', name: 'Dân quán', desc: 'Ăn được bi dễ, chưa biết đi vị trí.', aimErr: 0.0085, powErr: 0.15, spinErr: 0.062, lookahead: 0, targets: 3, mc: 2, whim: 0.18, safe: false, maxSpin: 0.25, breakSpeed: 5.2, budget: 700, cue: 'phong', breakCue: 'phong' },
    { id: 'kha', name: 'Tay khá', desc: 'Biết trô, cule và bắt đầu tính bi kế.', aimErr: 0.0054, powErr: 0.11, spinErr: 0.048, lookahead: 1, targets: 3, mc: 3, whim: 0.09, safe: true, maxSpin: 0.35, breakSpeed: 6.0, budget: 1000, cue: 'mem', breakCue: 'phacung' },
    { id: 'tinh', name: 'Cao thủ tỉnh', desc: 'Ăn chắc, thủ kín, ít khi biếu bàn.', aimErr: 0.0035, powErr: 0.08, spinErr: 0.036, lookahead: 1, targets: 4, mc: 4, whim: 0.04, safe: true, maxSpin: 0.42, breakSpeed: 6.7, budget: 1300, cue: 'ghep', breakCue: 'phacung' },
    { id: 'quocgia', name: 'Kiện tướng quốc gia', desc: 'Dọn bàn thường xuyên.', aimErr: 0.0023, powErr: 0.058, spinErr: 0.027, lookahead: 2, targets: 4, mc: 5, whim: 0.015, safe: true, maxSpin: 0.46, breakSpeed: 7.2, budget: 1600, cue: 'carbon', breakCue: 'phacarbon' },
    { id: 'pro', name: 'Chuyên nghiệp quốc tế', desc: 'Một lỗi của bạn là một ván của họ.', aimErr: 0.0016, powErr: 0.044, spinErr: 0.02, lookahead: 2, targets: 5, mc: 6, whim: 0.006, safe: true, maxSpin: 0.48, breakSpeed: 7.6, budget: 1900, cue: 'carbon', breakCue: 'phacarbon' },
    { id: 'vodich', name: 'Vô địch thế giới', desc: 'Gần như không trượt.', aimErr: 0.00065, powErr: 0.024, spinErr: 0.011, lookahead: 2, targets: 6, mc: 7, whim: 0, safe: true, maxSpin: 0.48, breakSpeed: 8.0, budget: 2200, cue: 'rong', breakCue: 'phacarbon' }
  ];
  const levelOf = id => LEVELS.find(l => l.id === id) || LEVELS[2];
  const now = () => (globalThis.performance ? performance.now() : Date.now());
  const isActive = b => b.state !== 'pocketed' && b.state !== 'off' && b.state !== 'fall';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const pick = (a, r) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
  function gauss(r) { let u = 0; while (u < 1e-9) u = r(); return clamp(Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * r()), -2.8, 2.8); }
  function erf(x) { const t = 1 / (1 + 0.3275911 * x); return 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); }
  const SLICE = 4; // ms chạy liền tối đa trước khi nhường luồng
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // Nhường luồng chính. setTimeout lồng nhau bị trình duyệt kẹp 4 ms nên dùng MessageChannel khi có.
  const tick = (function () {
    if (typeof setImmediate === 'function') return () => new Promise(r => setImmediate(r));
    if (typeof MessageChannel === 'function') {
      const ch = new MessageChannel(), q = [];
      ch.port1.onmessage = () => { const f = q.shift(); if (f) f(); };
      return () => new Promise(r => { q.push(r); ch.port2.postMessage(0); });
    }
    return () => new Promise(r => setTimeout(r, 0));
  })();

  // Góc nâng cán nhỏ nhất để cán cơ không cắt thành bàn và bi phía sau. CÙNG công thức với clearElev trong scene.js,
  // nhờ vậy cú máy chọn và cú mẫu bài tập đúng bằng cú người chơi nhìn thấy.
  const PROF = [[0, 0.006375], [0.03, 0.00645], [0.30, 0.0069], [0.50, 0.0083], [0.735, 0.0106], [1.05, 0.0126], [1.36, 0.0141], [1.455, 0.0146]], CUE_L = 1.47;
  const cueR = t => { for (let i = 1; i < PROF.length; i++) if (t <= PROF[i][0]) { const p = PROF[i - 1], q = PROF[i]; return p[1] + (q[1] - p[1]) * clamp((t - p[0]) / (q[0] - p[0]), 0, 1); } return 0.0146; };
  function minElev(world, dir, b, a) {
    const T = world.table, c = world.getBall(0), R = T.R, dx = -Math.cos(dir), dz = -Math.sin(dir), rx = dz, rz = -dx;
    const sx = c.pos.x + rx * (a || 0) * R, sz = c.pos.z + rz * (a || 0) * R, y0 = R + (b || 0) * R; let e = 0;
    const tx = dx > 1e-6 ? (T.a - sx) / dx : dx < -1e-6 ? (-T.a - sx) / dx : 9, tz = dz > 1e-6 ? (T.b - sz) / dz : dz < -1e-6 ? (-T.b - sz) / dz : 9, t = Math.max(0.02, Math.min(tx, tz));
    if (t < CUE_L) e = Math.max(e, Math.atan2(T.railTop + 0.003 + cueR(t) - y0, t));
    for (const o of world.balls) if (o.id !== 0 && isActive(o)) {
      const qx = o.pos.x - sx, qz = o.pos.z - sz, u = qx * dx + qz * dz; if (u < R || u > CUE_L) continue;
      const s = Math.abs(qx * rx + qz * rz), rr = R + cueR(u) + 0.0015;
      if (s < rr) e = Math.max(e, Math.atan2(R + Math.sqrt(rr * rr - s * s) - y0, Math.max(0.03, u - R * 0.3)));
    }
    return clamp(e + 0.001, 0.02, 1.4);
  }

  // ---------- hình học nhanh ----------
  function clear(balls, x1, z1, x2, z2, skip1, skip2, gap) {
    const dx = x2 - x1, dz = z2 - z1, L2 = dx * dx + dz * dz, g2 = gap * gap;
    for (const o of balls) {
      if (o.id === 0 || o.id === skip1 || o.id === skip2) continue;
      const px = o.x - x1, pz = o.z - z1, t = L2 > 0 ? clamp((px * dx + pz * dz) / L2, 0, 1) : 0, ex = px - t * dx, ez = pz - t * dz;
      if (ex * ex + ez * ez < g2) return false;
    }
    return true;
  }
  // Điểm ngắm vào lỗ. Bi sát băng cùng phía với lỗ góc thì đi song song băng (băng dẫn bi vào), không ngắm chéo ra.
  function aimAt(T, p, x, z) {
    let ax = p.aimX, az = p.aimZ;
    const n = p.kind === 'corner' ? Math.SQRT1_2 : 1;
    if (((x - ax) * p.sx + (z - az) * p.sz) * n > -0.015) return { x: p.x, z: p.z, deep: true }; // bi nằm ngay miệng lỗ: chỉ cần đẩy vào tâm hố
    if (p.kind === 'corner') {
      if (z * p.sz > Math.abs(az) && Math.abs(p.aimX - x) > Math.abs(az - z)) az = z;
      else if (x * p.sx > Math.abs(ax) && Math.abs(p.aimZ - z) > Math.abs(ax - x)) ax = x;
    }
    return { x: ax, z: az };
  }
  // Nửa bề rộng còn dư của miệng lỗ khi bi tới từ (x,z)
  function slack(T, p, x, z) {
    const q = aimAt(T, p, x, z); let ux = q.x - x, uz = q.z - z; const d = Math.hypot(ux, uz) || 1e-6; ux /= d; uz /= d;
    const n = p.kind === 'corner' ? Math.SQRT1_2 : 1, c = ux * p.sx * n + uz * p.sz * n;
    if (q.deep) return { half: 0.02 * Math.max(0, c), d, x: q.x, z: q.z };
    if (c <= 0.2) return { half: 0, d, x: q.x, z: q.z };
    return { half: p.kind === 'corner' ? p.mouth / 2 * Math.min(1, c * 1.12) - T.R * 0.98 : p.mouth / 2 * c - T.R * 0.98, d, x: q.x, z: q.z };
  }
  const probOf = (tol, sigma) => tol <= 0 ? 0 : erf(tol / (Math.SQRT2 * Math.hypot(sigma, 0.0003)));

  // Mọi cú cắt thẳng và combo từ vị trí bi cái (cx, cz). balls: [{id,x,z}] (không cần bi cái)
  function listPots(T, balls, cx, cz, targets, callable, sigma, combos) {
    const R = T.R, out = [], D2 = 2 * R, by = {}, nose = Math.sqrt(R * R - (T.noseH - R) * (T.noseH - R)); // bi áp băng tới khi chạm mũi băng
    for (const b of balls) by[b.id] = b;
    const near = Math.min(T.a - Math.abs(cx), T.b - Math.abs(cz)) < R * 1.8 ? 0.85 : 1;
    const add = (t, tx, tz, tol, extra) => { // đánh bi t đi tới điểm (tx,tz)
      const ux = tx - t.x, uz = tz - t.z, d = Math.hypot(ux, uz); if (d < 1e-6) return;
      const gx = t.x - ux / d * D2, gz = t.z - uz / d * D2, ex = gx - cx, ez = gz - cz, L = Math.hypot(ex, ez);
      if (Math.abs(gx) > T.a - nose + 1e-4 || Math.abs(gz) > T.b - nose + 1e-4) return;
      const cos = L < 1e-4 ? 1 : (ex * ux + ez * uz) / (L * d);
      if (cos < 0.17) return;
      if (!clear(balls, cx, cz, gx, gz, t.id, -1, D2 - 0.0002)) return;
      const tolC = tol * D2 * cos / Math.max(L, 0.03), p = probOf(tolC, sigma) * near;
      if (p > 0.004) out.push(Object.assign({ first: t.id, gx, gz, tx, tz, dir: Math.atan2(ez, ex), L, d, cut: Math.acos(Math.min(1, cos)), p }, extra));
    };
    for (const id of callable) {
      const c = by[id]; if (!c) continue;
      for (const pk of T.pockets) {
        const s = slack(T, pk, c.x, c.z); if (s.half < 0.0015) continue;
        if (!clear(balls, c.x, c.z, s.x, s.z, id, -1, D2 - 0.0005)) continue;
        const tol = s.half / Math.max(s.d, 0.02);
        if (targets.indexOf(id) >= 0) add(c, s.x, s.z, tol, { ball: id, pocket: pk.id, kind: 'pot' });
        if (!combos) continue;
        const ux = (s.x - c.x) / s.d, uz = (s.z - c.z) / s.d, gx = c.x - ux * D2, gz = c.z - uz * D2;
        for (const f of targets) {
          const o = by[f]; if (!o || f === id) continue;
          const ex = gx - o.x, ez = gz - o.z, e = Math.hypot(ex, ez), cos = e < 0.002 ? 1 : (ex * ux + ez * uz) / e;
          if (cos < 0.45 || e > 0.9 || !clear(balls, o.x, o.z, gx, gz, f, id, D2 - 0.0005)) continue;
          add(o, gx, gz, tol * D2 * cos / Math.max(e, 0.02), { ball: id, pocket: pk.id, kind: 'combo' });
        }
      }
    }
    return out.sort((a, b) => b.p - a.p);
  }

  const layout = w => { const r = []; for (const b of w.balls) if (isActive(b) && b.id !== 0) r.push({ id: b.id, x: b.pos.x, z: b.pos.z }); return r; };

  // Độ dễ chịu của thế bi cho người đang tới lượt (0..1)
  function ease(T, balls, cx, cz, targets, sigma, look) {
    const L = listPots(T, balls, cx, cz, targets, targets, sigma, false);
    if (!L.length) return 0;
    let best = 0, second = 0, bb = 0;
    const others = balls.length - 1;
    for (const c of L) {
      let q = c.p;
      if (look && others > 0) { // có góc vừa phải thì dễ đi vị trí tiếp; thẳng băng hoặc quá mỏng thì khó
        const deg = c.cut * 57.3; q *= deg < 5 ? 0.90 : deg < 40 ? 1 : deg < 55 ? 0.93 : 0.8;
        if (c.L > 1.2) q *= 0.96;
        if (look > 1 && targets.length === 1 && best < 1) { // bi kế của bi kế: khoảng cách và góc tới nó
          const nx = balls.reduce((m, b) => b.id > c.ball && (!m || b.id < m.id) ? b : m, null);
          if (nx) q *= Math.hypot(nx.x - c.gx, nx.z - c.gz) > 1.5 ? 0.96 : 1;
        }
      }
      if (q > best) { if (c.ball !== bb) second = best; best = q; bb = c.ball; } else if (c.ball !== bb && q > second) second = q;
    }
    return best + (1 - best) * 0.35 * second;
  }

  // ---------- bộ não ----------
  function Brain(world, g, lvl, rng, opts) {
    this.T = world.table; this.g = g; this.gs = JSON.stringify(g.serialize()); this.me = g.turn; this.lvl = lvl; this.rng = rng;
    this.sigma = lvl.aimErr;
    const o = g.players[1 - this.me]; this.oppSigma = o.ai ? levelOf(o.ai).aimErr : 0.003;
    this.t0 = now(); this.slice = this.t0; this.limit = opts.budget || lvl.budget;
    this.sims = 0; this.onProgress = opts.onProgress;
  }
  Brain.prototype = {
    left() { return this.limit - (now() - this.t0); },
    async breathe() {
      if (now() - this.slice < SLICE) return;
      if (this.onProgress) { try { this.onProgress(clamp((now() - this.t0) / this.limit, 0, 1)); } catch (e) { /* bỏ qua */ } }
      await tick(); this.slice = now();
    },
    state() { return B.Rules.restore(JSON.parse(this.gs)); },
    // Đánh thử một cú, cho luật xử, trả về giá trị trong [-1, 1] theo góc nhìn của mình.
    async run(base, shot, call, pushOut) {
      this.sims++;
      const w = base.clone(), before = B.Rules.snapshot(base), h = this.state();
      w.strike(shot);
      let ev = [], n = 0; const opt = { noQ: true, until: () => (++n & 7) === 0 && now() - this.slice > SLICE };
      for (;;) { ev = ev.concat(w.simulate(20, opt)); if (!w.isMoving() || w.time - base.time > 25) break; await this.breathe(); } // cú dài (phá bi) cũng bị cắt lát
      const out = h.evaluate(w, ev, { call, pushOut, before });
      for (const id of out.spot) { const s = h.spotPosition(w, id); w.placeBall(id, s.x, s.z); }
      return { v: this.value(h, w, out), out, w, h };
    },
    value(h, w, out) {
      if (out.rackOver) return out.rackWinner === this.me ? 1.15 : -1.15;
      const mine = h.turn === this.me, lvl = this.lvl;
      if (h.phase === 'breakDecision') return out.decision.type === 'eightOnBreak' ? (mine ? 0.6 : -0.6) : -0.7;
      const balls = layout(w), sig = mine ? this.sigma : this.oppSigma;
      let q;
      if (h.ballInHand) q = 0.92;
      else { const c = w.getBall(0); q = ease(this.T, balls, c.pos.x, c.pos.z, h.legalTargets(w), sig, mine ? lvl.lookahead : 1); }
      // càng ít bi còn lại thì cơ hội này càng gần với thắng ván
      const n = h.game === '8' ? (h.groups[h.turn] ? balls.filter(b => B.Rules.groupOf(b.id) === h.groups[h.turn]).length + 1 : 8) : balls.length;
      const run = 0.72 + 0.28 * Math.pow(0.9, n);
      let v = 0.08 + 0.9 * q * run;
      if (!mine && h.game !== '8' && h.fouls[this.me] === 2) v += 0.08;
      if (mine && h.fouls[1 - this.me] === 2) v += 0.04;
      return mine ? v : -v;
    },
    noisy(shot, k) {
      const l = this.lvl, r = this.rng, s = Object.assign({}, shot);
      k = k === undefined ? 1 : k;
      s.dir += gauss(r) * l.aimErr * k; s.speed = Math.max(0.15, s.speed * (1 + gauss(r) * l.powErr * k));
      s.a = clamp(s.a + gauss(r) * l.spinErr * k, -0.5, 0.5); s.b = clamp(s.b + gauss(r) * l.spinErr * k, -0.5, 0.5);
      return s;
    },
    mk(base, dir, speed, a, b, brk) {
      const l = this.lvl, C = B.Career && B.Career.cueOf ? B.Career.cueOf(brk ? l.breakCue : l.cue) : null;
      const s = { dir, elev: minElev(base, dir, b, a), speed: Math.min(speed, C ? C.maxSpeed : 9), a, b };
      if (C) { s.cue = { mass: C.mass, squirt: C.squirt, tipFriction: C.tipFriction, eff: C.eff }; s.cueId = C.id; }
      return s;
    },
    // Chỉnh dir để bi mục tiêu đi đúng về (tx,tz), kể cả throw, squirt, swerve.
    async refine(base, c, shot, n) {
      const g0 = 2 * this.T.R * Math.max(0.2, Math.cos(c.cut)) / Math.max(0.03, c.L); // rad hướng cơ trên mỗi rad hướng bi
      let pd = 0, pe = null, bestE = 9, bestDir = shot.dir;
      for (let i = 0; i < n; i++) {
        this.sims++; await this.breathe();
        const r = base.predict(shot, { afterLen: 0, objLen: clamp(c.d * 0.8, 0.05, 0.45), maxT: 5 });
        if (!r.hit || r.hit.ballId !== c.first || r.obj.length < 2) { if (pe !== null) break; shot.dir += (i % 2 ? -1 : 1) * 0.004 * (i + 1); continue; }
        const o = r.obj[0], e1 = r.obj[1], err = wrap(Math.atan2(e1.z - o.z, e1.x - o.x) - Math.atan2(c.tz - o.z, c.tx - o.x));
        if (Math.abs(err) < Math.abs(bestE)) { bestE = err; bestDir = shot.dir; }
        if (Math.abs(err) < 0.0006) break;
        let k = g0;
        if (pe !== null && Math.abs(err - pe) > 1e-6) { const m = -(shot.dir - pd) / (err - pe); if (m > g0 * 0.2 && m < g0 * 5) k = m; }
        pd = shot.dir; pe = err; shot.dir += clamp(k * err, -0.05, 0.05);
      }
      shot.dir = bestDir;
      return Math.abs(bestE) < 0.02;
    },

    async mc(base, list, n) { // trung bình trên n lần có sai số tay
      for (const o of list) {
        let s = 0, k = 0, made = 0;
        for (; k < n; k++) {
          const r = await this.run(base, this.noisy(o.shot), o.call, o.pushOut); s += r.v; if (r.out.stats.made) made++;
          await this.breathe(); if (this.left() < 0 && k > 0) { k++; break; }
        }
        o.v = (s + o.v * 0.5) / (k + 0.5); o.made = made / k;
      }
      return list.sort((a, b) => b.v - a.v);
    },

    async pots(base, share) { // các cú ăn tốt nhất từ thế này
      const l = this.lvl, c0 = base.getBall(0), h = this.state(), balls = layout(base), res = [], tEnd = this.left() * (1 - share);
      const cands = listPots(this.T, balls, c0.pos.x, c0.pos.z, h.legalTargets(base), h.callable(base), Math.max(this.sigma, 0.0008), l.lookahead > 0);
      const spins = [0, -0.22, 0.22, -0.42, 0.42].filter(b => Math.abs(b) <= l.maxSpin), speeds = l.lookahead ? [0.8, 1.2, 1.7, 2.4, 3.3, 4.6] : [1.5, 2.3];
      let used = 0;
      for (const c of cands) {
        if (used >= l.targets || (used > 0 && c.p < cands[0].p * 0.25)) break;
        used++;
        for (const b of spins) {
          let dir = c.dir, okDir = false;
          for (const v of speeds) {
            if (this.left() < tEnd) break;
            const s = this.mk(base, dir, v, 0, b);
            if (!await this.refine(base, c, s, okDir ? 2 : 4)) continue;
            dir = s.dir; okDir = true;
            const call = { ball: c.ball, pocket: c.pocket, safety: false }, r = await this.run(base, s, call);
            res.push({ shot: s, call, v: r.v + gauss(this.rng) * l.whim, c, made0: r.out.stats.made });
            await this.breathe();
          }
        }
      }
      res.sort((a, b) => b.v - a.v);
      if (l.lookahead > 0) { // tinh chỉnh quanh các cú tốt: thêm áp phê, đổi lực, đổi điểm chạm
        const seeds = res.slice(0, l.lookahead > 1 ? 5 : 3);
        for (const o of seeds) for (const [da, db, kv] of [[-0.3, 0, 1], [0.3, 0, 1], [0, 0, 0.86], [0, 0, 1.16], [0, 0.11, 1], [0, -0.11, 1], [0.18, 0, 1.1], [-0.18, 0, 1.1]]) {
          if (this.left() < tEnd) break;
          const m = l.maxSpin, s = this.mk(base, o.shot.dir, o.shot.speed * kv, clamp(da, -m, m), clamp(o.shot.b + db, -m, m));
          if (Math.hypot(s.a, s.b) > 0.49) { const k = 0.49 / Math.hypot(s.a, s.b); s.a *= k; s.b *= k; }
          if (!await this.refine(base, o.c, s, 3)) continue;
          const r = await this.run(base, s, o.call);
          res.push({ shot: s, call: o.call, v: r.v + gauss(this.rng) * l.whim, c: o.c, made0: r.out.stats.made });
          await this.breathe();
        }
        res.sort((a, b) => b.v - a.v);
      }
      return this.mc(base, res.slice(0, l.lookahead > 1 ? 8 : l.lookahead ? 5 : 3), l.mc);
    },

    async banks(base) { // ăn băng: soi gương lỗ qua băng rồi quét hướng quanh nghiệm hình học
      const T = this.T, R = T.R, c0 = base.getBall(0).pos, balls = layout(base), h = this.state(), tg = h.legalTargets(base), can = h.callable(base), L = [];
      for (const t of balls) if (tg.indexOf(t.id) >= 0 && can.indexOf(t.id) >= 0) for (const pk of T.pockets) for (const [ax, sg] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
        const lim = sg * ((ax === 'x' ? T.a : T.b) - R), mx = ax === 'x' ? 2 * lim - pk.aimX : pk.aimX, mz = ax === 'z' ? 2 * lim - pk.aimZ : pk.aimZ;
        if ((ax === 'x' ? pk.sx : pk.sz) === sg) continue;
        const ux = mx - t.x, uz = mz - t.z, d = Math.hypot(ux, uz), f = (lim - t[ax]) / (ax === 'x' ? ux : uz);
        if (!(f > 0.02 && f < 1)) continue;
        const rx = t.x + ux * f, rz = t.z + uz * f;
        if (T.pockets.some(q => Math.hypot(q.aimX - rx, q.aimZ - rz) < q.mouth * 0.75)) continue;
        if (!clear(balls, t.x, t.z, rx, rz, t.id, -1, 2 * R) || !clear(balls, rx, rz, pk.aimX, pk.aimZ, t.id, -1, 2 * R)) continue;
        const gx = t.x - ux / d * 2 * R, gz = t.z - uz / d * 2 * R, ex = gx - c0.x, ez = gz - c0.z, l = Math.hypot(ex, ez), cos = (ex * ux + ez * uz) / (l * d);
        if (cos < 0.45 || !clear(balls, c0.x, c0.z, gx, gz, t.id, -1, 2 * R)) continue;
        L.push({ first: t.id, ball: t.id, pocket: pk.id, dir: Math.atan2(ez, ex), L: l, d, cut: Math.acos(Math.min(1, cos)), score: d + l * 0.5 + (1 - cos), kind: 'bank' });
      }
      L.sort((a, b) => a.score - b.score);
      const res = [];
      for (const c of L.slice(0, 4)) for (const v of [2.4, 3.6]) {
        const step = 0.02 * 2 * R * Math.cos(c.cut) / c.L;
        for (let i = -6; i <= 6 && this.left() > this.limit * 0.25; i++) {
          const s = this.mk(base, c.dir + i * step, v, 0, 0), call = { ball: c.ball, pocket: c.pocket, safety: false }, r = await this.run(base, s, call);
          if (r.out.stats.made) res.push({ shot: s, call, v: r.v, c });
          await this.breathe();
        }
      }
      return this.mc(base, res.sort((a, b) => b.v - a.v).slice(0, 4), Math.max(3, this.lvl.mc));
    },

    async safeties(base, n) { // thủ: chạm hợp lệ rồi giấu bi; không thấy bi thì kick băng
      const c0 = base.getBall(0).pos, R = this.T.R, balls = layout(base), h = this.state(), tg = h.legalTargets(base), res = [], r = this.rng, l = this.lvl;
      const need = this.g.needsCall, call = need ? { ball: null, pocket: null, safety: true } : null;
      const arcs = [];
      for (const b of balls) if (tg.indexOf(b.id) >= 0) {
        const d = Math.hypot(b.x - c0.x, b.z - c0.z), mid = Math.atan2(b.z - c0.z, b.x - c0.x), half = Math.asin(Math.min(1, 2 * R / d));
        for (let i = -9; i <= 9; i++) {
          const dir = mid + half * i / 9.4, D = d - R;
          if (clear(balls, c0.x, c0.z, c0.x + Math.cos(dir) * D, c0.z + Math.sin(dir) * D, b.id, -1, 2 * R)) arcs.push(dir);
        }
      }
      const tryShot = async (dir, v, a, b) => {
        const s = this.mk(base, dir, v, a, b), q = await this.run(base, s, call);
        res.push({ shot: s, call, v: q.v + gauss(r) * l.whim, c: null, foul: !!q.out.foul, kick: q.out.stats.kick });
        await this.breathe();
      };
      if (arcs.length) for (let i = 0; i < n && this.left() > this.limit * 0.12; i++)
        await tryShot(pick(arcs, r), pick([0.45, 0.7, 1, 1.4, 1.9, 2.6, 3.4], r), pick([0, 0, 0, -0.25, 0.25], r), pick([0, -0.3, 0.3], r));
      if (!res.some(o => !o.foul && o.v > -0.75)) { // quét kick cả vòng bàn
        const off = r() * 0.1, N = 150;
        for (let i = 0; i < N && this.left() > this.limit * 0.10; i++) await tryShot(off + ((i * 97) % N) * 2 * Math.PI / N, i % 3 ? 2.6 : 3.8, 0, 0);
        const ok = res.filter(o => !o.foul).sort((a, b) => b.v - a.v).slice(0, 5);
        for (const o of ok) for (const dd of [-0.012, -0.005, 0.005, 0.012]) if (this.left() > this.limit * 0.05) await tryShot(o.shot.dir + dd, o.shot.speed, 0, 0);
      }
      res.sort((a, b) => b.v - a.v);
      return this.mc(base, res.slice(0, 6), Math.max(2, l.mc));
    },

    // Các chỗ đặt bi cái đáng thử, tốt trước
    async spots(world, kitchen) {
      const T = this.T, R = T.R, balls = layout(world), h = this.state(), tg = h.legalTargets(world), can = h.callable(world), L = [];
      const maxX = kitchen ? T.headX - 0.004 : T.a;
      const test = (x, z) => {
        if (x > maxX || Math.abs(x) > T.a - R * 1.5 || Math.abs(z) > T.b - R * 1.5 || !world.canPlace(0, x, z)) return;
        const e = ease(T, balls, x, z, tg, Math.max(this.sigma, 0.0015), this.lvl.lookahead);
        L.push({ x, z, e: e + this.rng() * 0.01 });
      };
      for (const id of tg) { const t = balls.find(b => b.id === id); if (!t || can.indexOf(id) < 0) continue;
        for (const pk of T.pockets) {
          await this.breathe();
          const s = slack(T, pk, t.x, t.z); if (s.half < 0.002 || !clear(balls, t.x, t.z, s.x, s.z, id, -1, 2 * R)) continue;
          const u = Math.atan2(t.z - s.z, t.x - s.x), gx = t.x + Math.cos(u) * 2 * R, gz = t.z + Math.sin(u) * 2 * R;
          for (const da of kitchen ? [-1, -0.7, -0.4, -0.2, 0, 0.2, 0.4, 0.7, 1] : [-0.6, -0.35, -0.15, 0.15, 0.35, 0.6]) for (const d of kitchen ? [0.3, 0.6, 0.9, 1.2, 1.5, 1.8] : [0.18, 0.32, 0.5])
            test(gx + Math.cos(u + da) * d, gz + Math.sin(u + da) * d);
        } }
      if (L.length < 6) for (let i = 0; i < 60; i++) test(kitchen ? -T.a + R * 2 + this.rng() * (T.a + T.headX - R * 3) : (this.rng() * 2 - 1) * (T.a - 2 * R), (this.rng() * 2 - 1) * (T.b - 2 * R));
      L.sort((a, b) => b.e - a.e);
      const out = [];
      for (const s of L) { if (out.every(o => Math.hypot(o.x - s.x, o.z - s.z) > 0.12)) out.push(s); if (out.length >= 5) break; }
      return out;
    },

    // Người thật không biết khe hở trong khối bi: mỗi lần thử phá trên một rack xáo khác, không "đọc trước" kết quả.
    rerack(world, pos) {
      const w = world.clone(); w.setBalls(B.Rules.rack(this.g.game, this.T, this.rng)); w.placeBall(0, pos.x, pos.z); return w;
    },
    async breakShot(world) {
      const T = this.T, l = this.lvl, R = T.R, res = [], smart = l.lookahead > 0;
      const apex = world.balls.filter(b => b.id !== 0 && isActive(b)).reduce((m, b) => b.pos.x < m.pos.x ? b : m);
      const side = Math.min(0.45, T.b - 0.1); // 9/10 bi: phá lệch gần băng bên ăn bi nhiều hơn hẳn phá giữa
      const zs = smart ? (this.g.game === '8' ? [0, 0.12, -0.12, 0.3, -0.3, side, -side] : [side, -side, side * 0.85, -side * 0.85, 0.25, -0.25]) : [(this.rng() - 0.5) * 0.3];
      let place = null;
      for (const z of zs) {
        const x = T.headX - 0.03; if (!world.canPlace(0, x, z)) continue;
        const pos = { x, z }, base = this.rerack(world, pos);
        for (const off of smart && this.g.game === '8' ? [0, 0.35] : [0]) for (const b of smart ? [0, 0.12, -0.15] : [0]) for (const k of smart ? [1, 0.86] : [1]) {
          if (this.left() < this.limit * 0.45 && res.length) break;
          const dx = apex.pos.x - x, dz = apex.pos.z - z, D = Math.hypot(dx, dz), s = this.mk(base, Math.atan2(dz, dx) + Math.asin(off * 2 * R / D), l.breakSpeed * k, 0, b, true);
          const r = await this.run(this.rerack(world, pos), this.noisy(s), null); res.push({ shot: s, call: null, v: r.v, pos });
          await this.breathe();
        }
      }
      res.sort((a, b) => b.v - a.v);
      const top = res.slice(0, smart ? 5 : 1);
      for (const o of top) { let s = o.v * 0.3, k = 0; for (; k < 6 && this.left() > 0 && smart; k++) { s += (await this.run(this.rerack(world, o.pos), this.noisy(o.shot), null)).v; await this.breathe(); } o.v = s / (k + 0.3); }
      top.sort((a, b) => b.v - a.v);
      place = top[0].pos;
      return { shot: top[0].shot, call: null, pushOut: false, placeCue: place, desc: 'Phá bi' };
    },

    // Đẩy bi: để lại thế lưng chừng, ai nhận cũng không ngon
    async push(base) {
      const r = this.rng; let best = null;
      for (let i = 0; i < 50 && this.left() > this.limit * 0.15; i++) {
        const s = this.mk(base, r() * 6.2832, 0.25 + r() * 1.3, 0, 0), q = await this.run(base, s, null, true); await this.breathe();
        if (q.out.foul) continue;
        const c = q.w.getBall(0).pos, e = ease(this.T, layout(q.w), c.x, c.z, q.h.legalTargets(q.w), 0.0025, 1), v = -Math.abs(e - 0.42);
        if (!best || v > best.v) best = { shot: s, v };
      }
      return best && best.v > -0.25 ? best : null;
    }
  };

  const pocketName = (T, id) => { const p = T.pockets[id]; return p.kind === 'side' ? 'lỗ giữa' : p.sx > 0 ? 'lỗ góc cuối bàn' : 'lỗ góc đầu bàn'; };
  function describe(T, o) {
    if (o.pushOut) return 'Đẩy bi (push-out)';
    if (!o.c) return o.kick ? 'Đánh băng tìm bi' : 'Đánh thủ';
    const s = o.shot, spin = [s.b > 0.15 ? 'cule' : s.b < -0.15 ? 'trô' : '', s.a > 0.12 ? 'áp phê phải' : s.a < -0.12 ? 'áp phê trái' : ''].filter(Boolean).join(', ');
    const head = o.c.kind === 'bank' ? 'Bank bi ' : o.c.kind === 'combo' ? 'Combo bi ' + o.c.first + ' vào bi ' : 'Ăn bi ';
    return head + o.c.ball + ' vào ' + pocketName(T, o.c.pocket) + (spin ? ' (' + spin + ')' : '');
  }

  // Cú dự phòng thuần hình học, không bao giờ lỗi: nhắm thẳng bi hợp lệ gần nhất.
  function fallback(world, g, lvl) {
    const T = world.table; let place = null, w = world, c = world.getBall(0);
    if (g.ballInHand || !c || !isActive(c)) {
      const kitchen = g.ballInHand === 'kitchen';
      for (let i = 0; i < 400 && !place; i++) {
        const x = kitchen ? T.headX - 0.03 - (i % 7) * 0.07 : -T.a * 0.5 + (i % 20) * 0.06, z = ((i * 37) % 19 - 9) / 10 * (T.b - 0.05);
        if (Math.abs(x) < T.a - T.R && world.canPlace(0, x, z)) place = { x, z };
      }
      if (place) { w = world.clone(); w.placeBall(0, place.x, place.z); c = w.getBall(0); }
    }
    const tg = g.legalTargets(w); let best = null;
    for (const b of w.balls) if (b.id !== 0 && isActive(b) && (tg.indexOf(b.id) >= 0 || !tg.length)) {
      const d = Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) + (clear(layout(w), c.pos.x, c.pos.z, b.pos.x, b.pos.z, b.id, -1, 2 * T.R) ? 0 : 10);
      if (!best || d < best.d) best = { d, b };
    }
    const dir = best ? Math.atan2(best.b.pos.z - c.pos.z, best.b.pos.x - c.pos.x) : 0;
    return { shot: { dir, elev: minElev(w, dir, 0), speed: g.phase === 'break' ? lvl.breakSpeed : 2.4, a: 0, b: 0 },
      call: g.needsCall ? { ball: null, pocket: null, safety: true } : null, pushOut: false, placeCue: place, desc: g.phase === 'break' ? 'Phá bi' : 'Đánh thủ' };
  }

  async function plan(br, world, g, lvl) {
    if (g.phase === 'break') return br.breakShot(world);
    const T = br.T; let bases = [];
    if (g.ballInHand) {
      const S = (await br.spots(world, g.ballInHand === 'kitchen')).slice(0, lvl.lookahead > 1 ? 3 : lvl.lookahead ? 2 : 1);
      for (const s of S) { const w = world.clone(); w.placeBall(0, s.x, s.z); bases.push({ w, pos: { x: s.x, z: s.z } }); }
      if (!bases.length) return null;
    } else bases = [{ w: world, pos: null }];
    let best = null;
    for (let i = 0; i < bases.length; i++) {
      const b = bases[i], L = await br.pots(b.w, 0.7 / (bases.length - i));
      if (L.length && (!best || L[0].v > best.v)) best = Object.assign({ base: b }, L[0]);
    }
    const base = (best ? best.base : bases[0]);
    const low = lvl.safe ? 0.28 : -0.05;
    if (!best || best.v < low) {
      if (g.canPushOut && lvl.lookahead > 0 && (!best || best.v < 0)) { const p = await br.push(world); if (p) return { shot: p.shot, call: null, pushOut: true, placeCue: null, desc: 'Đẩy bi (push-out)' }; }
      if (lvl.lookahead > 0 || !best) { const k = await br.banks(base.w); if (k.length && (!best || k[0].v > best.v)) best = Object.assign({ base }, k[0]); }
      if (lvl.safe || !best) { const s = await br.safeties(base.w, lvl.safe ? 60 + 50 * lvl.lookahead : 25); if (s.length && (!best || s[0].v > best.v)) best = Object.assign({ base }, s[0]); }
    }
    if (!best) return null;
    return { shot: best.shot, call: best.call && !g.needsCall ? (best.call.safety ? null : best.call) : best.call, pushOut: false, placeCue: base.pos, desc: describe(T, best), value: best.v };
  }

  // opts: { rng, onProgress, budget: ms, exact: true = không thêm sai số tay }
  async function think(world, g, levelId, opts) {
    opts = opts || {};
    const lvl = levelOf(levelId), rng = opts.rng || Math.random, t0 = now();
    let res = null, br = null;
    try { br = new Brain(world, g, lvl, rng, opts); await tick(); br.slice = now(); res = await plan(br, world, g, lvl); }
    catch (e) { if (globalThis.console) console.warn('AI lỗi, dùng cú dự phòng:', e && e.message); }
    if (!res) res = fallback(world, g, lvl);
    if (!opts.exact) {
      const n = Brain.prototype.noisy.call({ lvl, rng }, res.shot); res.shot = n;
    }
    res.shot.seed = Math.floor(rng() * 1e9);
    res.stats = { ms: now() - t0, sims: br ? br.sims : 0 };
    return res;
  }

  function decide(world, g, levelId) {
    const D = g.decision, lvl = levelOf(levelId); if (!D) return null;
    const has = id => D.options.some(o => o.id === id), c = world.getBall(0);
    const e = c && isActive(c) ? ease(world.table, layout(world), c.pos.x, c.pos.z, g.legalTargets(world), lvl.aimErr, 0) : 0;
    if (D.type === 'push' || D.type === 'wrongPot') return e >= (D.type === 'push' ? 0.42 : 0.3) ? 'play' : 'pass';
    if (D.type === 'illegalBreak') return D.data && D.data.hand ? 'rerack' : e > 0.55 ? 'accept' : 'rerack';
    if (D.type === 'breakFoul') return e > 0.7 ? 'accept' : 'kitchen';
    if (has('spot8')) return 'spot8';
    return D.options[0].id;
  }

  // Máy đồng ý xếp lại khi bàn bế tắc thật (g.canRerack), trừ khi nó còn ít bi hơn (8 bi) hoặc bi của nó đang có cú ăn rõ.
  const CLEAR = { sigma: 0.0054, p: 0.7 }; // "rõ": tay khá ăn được từ 70%; dùng chung mọi trình để máy yếu không bỏ phí cú dễ
  function agreeRerack(world, g) {
    if (!g.canRerack) return false;
    const opp = 1 - g.turn, me = g.players[opp].ai != null ? opp : g.turn, balls = layout(world), ids = balls.map(b => b.id);
    if (g.game === '8' && g.groups[me]) {
      const left = k => ids.filter(i => B.Rules.groupOf(i) === g.groups[k]).length;
      if (left(me) < left(1 - me)) return false;
    }
    if (g.ballInHand) return me !== g.turn; // đang cầm bi cái trên tay thì không xếp lại
    const c = world.getBall(0), t = g._targets(ids, me);
    return !listPots(world.table, balls, c.pos.x, c.pos.z, t, t, CLEAR.sigma, false).some(q => q.p >= CLEAR.p);
  }

  B.AI = { agreeRerack, LEVELS, levelOf, think, decide, minElev, listPots, fallback };
})(globalThis.Bida = globalThis.Bida || {});
