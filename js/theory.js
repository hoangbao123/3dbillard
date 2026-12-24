// Mục Vật lý: tám bài ngắn, mỗi bài một hình động. Đường đi và con số trong hình đều do B.Physics tính lúc xem,
// đọc hằng số từ world.params, CLOTHS và cây cơ đang cầm; không ghi cứng số nào của vật lý ở đây.
// model(v, env) chạy được trong Node. Phần vẽ và DOM nằm ở nửa dưới, chỉ chạy khi có trang.
(function (B) {
  'use strict';
  const DEG = Math.PI / 180, TAU = Math.PI * 2, R = B.Table.R, M = B.Table.MASS, KMH = 3.6;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot, len = v => hyp(v.x, v.z), ang = v => Math.atan2(v.z, v.x);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const vn = (n, d) => { const s = (n || 0).toFixed(d == null ? 1 : d).replace('.', ','); return /^-[0,]+$/.test(s) ? s.slice(1) : s.replace('-', '−'); };

  // ---------- môi trường: nỉ, băng, cơ của người chơi (main.js đưa vào, khớp với Bàn tự do) ----------
  const DEF = { cloth: 'fast', params: {}, cue: null, cueName: '', speedOf: null };
  let host = () => ({});
  function envOf(o) {
    const e = Object.assign({}, DEF, host(), o), c = e.cue || (B.Career ? B.Career.CUES[0] : { mass: B.Physics.DEFAULTS.cueMass, eff: B.Physics.DEFAULTS.cueEff, squirt: B.Physics.DEFAULTS.cueSquirt, tipFriction: B.Physics.DEFAULTS.tipFriction, maxSpeed: 7 });
    e.table = e.table || B.Table.make({}); e.cue = c; e.spec = { mass: c.mass, squirt: c.squirt, tipFriction: c.tipFriction, eff: c.eff };
    e.speedOf = e.speedOf || (p => p * c.maxSpeed); return e;
  }
  // bàn rộng không băng, không lỗ: để chỉ thấy đúng điều đang nói
  const open = T => Object.assign({}, T, { a: 50, b: 50, segments: [], cushions: [], pockets: [] });
  const world = (e, balls, real) => { const w = B.Physics.createWorld({ table: real ? e.table : open(e.table), cloth: e.cloth, params: e.params }); w.setBalls(balls); return w; };
  const strike = (e, w, s) => w.strike(Object.assign({ dir: 0, elev: 0, a: 0, b: 0, cue: e.spec, chalk: 1 }, s));
  const isHit = w => w.events.some(q => q.type === 'ball');
  const spinX = b => { const v = len(b.vel) || 1e-9; return (-b.w.z * b.vel.x + b.w.x * b.vel.z) * R / (v * v); }; // xoáy theo hướng chạy: 1 = lăn đều, 0 = trượt không xoáy, âm = xoáy ngược

  // Ghi lại chuyển động thật theo bước đều dt
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const q4 = b => [b.q.x, b.q.y, b.q.z, b.q.w];
  function record(w, q0, o) {
    o = o || {}; const dt = 1 / 120, F = [], ev = [], n = Math.round((o.maxT || 30) / dt);
    const take = () => F.push(w.balls.map((b, i) => ({ x: b.pos.x, y: b.pos.y, z: b.pos.z, vx: b.vel.x, vz: b.vel.z, s: b.state, k: b.state === 'roll' || b.state === 'slide' ? spinX(b) : 0, q: qm(q4(b), [-q0[i][0], -q0[i][1], -q0[i][2], q0[i][3]]) })));
    take(); for (let i = 0; i < n && w.isMoving(); i++) { w.step(dt); ev.push(...w.drainEvents()); take(); if (o.stop && o.stop(w, ev)) break; }
    return { dt, F, ev, T: (F.length - 1) * dt };
  }
  const shoot = (e, balls, s, real, o) => { const w = world(e, balls, real), q0 = w.balls.map(q4), r = strike(e, w, s), v0 = len(w.getBall(0).vel); w.drainEvents(); const rec = record(w, q0, o); return Object.assign(rec, { r, v0, w }); };
  // Vận tốc hai bi ngay sau khi chạm và hướng nối tâm thật (điểm chạm nằm giữa hai tâm)
  function impact(e, balls, s) {
    const w = world(e, balls); strike(e, w, s); const o = Object.assign({}, w.getBall(1).pos), free = world(e, [balls[0]]); strike(e, free, s);
    const h = w.simulate(20, { until: isHit }).find(q => q.type === 'ball'); if (!h) return null;
    free.step(h.t); const f = free.getBall(0), line = Math.atan2(o.z - h.z, o.x - h.x);
    return { t: h.t, line, c: Object.assign({}, w.getBall(0).vel), o: Object.assign({}, w.getBall(1).vel), before: Object.assign({}, f.vel), w: Object.assign({}, f.w), k: spinX(f), x: o.x - 2 * R * Math.cos(line), z: o.z - 2 * R * Math.sin(line) };
  }
  // Điểm chạm cho cú đứng: bi cái tới nơi mà hết xoáy. Dò bằng chính vật lý.
  function stunAt(e, d, speed, a) {
    const k = b => { const w = world(e, [{ id: 0, x: 0, z: 0 }]); strike(e, w, { speed, a, b }); const c = w.getBall(0); while (w.isMoving() && c.pos.x < d) w.step(1 / 240); return spinX(c); };
    let lo = -Math.sqrt(Math.max(0, .24 - a * a)), hi = .3; if (k(lo) > 0) return lo; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (k(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2;
  }
  // Đâm thẳng vào băng thì còn mấy phần tốc độ: đo trong mô phỏng, vì ngoài cao su còn mất do mũi băng ép bi xuống nỉ
  function railKeep(e) { const w = world(e, [{ id: 0, x: e.table.a * .42, z: -e.table.b + .3 }], true), c = w.getBall(0); strike(e, w, { dir: -Math.PI / 2, speed: 2 * (1 + M / e.spec.mass) / (1 + e.spec.eff) }); let v = 0; while (w.isMoving()) { const u = len(c.vel); if (w.simulate(1 / 480).some(q => q.type === 'cushion')) return len(c.vel) / u; v = u; } return v; }
  const railSym = e => `${vn(railKeep(e), 2)} khi bi tới ở khoảng 2 m/s (đo trong game). Riêng cao su nảy ${vn(e.pr.eCushion, 2)}, phần còn lại mất vì mũi băng ép bi xuống nỉ; đập càng mạnh nảy càng kém`;
  // Bài làm trên bàn rộng, đem ra bàn thật: xoay và dời cả thế bi
  function place(balls, s, rot, id, x, z) { const p = balls.find(b => b.id === id), c = Math.cos(rot), d = Math.sin(rot); return { balls: balls.map(b => ({ id: b.id, x: x + (b.x - p.x) * c - (b.z - p.z) * d, z: z + (b.x - p.x) * d + (b.z - p.z) * c })), shot: Object.assign({}, s, { dir: wrap((s.dir || 0) + rot) }) }; }
  // Đưa bi mục tiêu ra trước lỗ góc phải, cách d, sao cho hướng h (trong hình) chỉ vào giữa lỗ
  function toCorner(e, balls, s, h, d) { const p = e.table.pockets.find(q => q.kind === 'corner' && q.sx > 0 && q.sz > 0), g = Math.atan2(e.table.b, e.table.a) * 1.05; return place(balls, s, g - h, 1, p.aimX - d * Math.cos(g), p.aimZ - d * Math.sin(g)); }
  // Góc nâng cán nhỏ nhất mà bàn cho phép ở thế này: cùng luật với cây cơ trên bàn (B.AI.minElev, scene.clearElev)
  const lift = (e, balls, s) => { if (!B.AI) return s.elev || 0; const w = world(e, balls, true); return Math.max(s.elev || 0, B.AI.minElev(w, s.dir || 0, s.b || 0, s.a || 0)); };
  // Đặt cú của bài 4 lên bàn thật sao cho bi cái có chỗ chạy hết quãng: bi mục tiêu hướng vào băng, đường bi xiên để nó không dội ngược lại.
  // Thử lần lượt vài chỗ đặt, lấy chỗ đầu tiên bi cái dừng mà không chạm gì; không có thì lấy chỗ chạy được xa nhất trước khi tới băng.
  function layout(e, bs, s, want, half) {
    const A = e.table.a, Z = e.table.b, D = bs[1].x, back = want < 0 && !half, U = back ? [1.02 - D, .8 - D, .55 - D, -.2] : [clamp(.95 - D - want, -1.12, -.3), -1.12, -.95, -.7, -.4], L = []; let best = null;
    if (half) L.push(toCorner(e, bs, s, half, .55));
    // cú không cần nhiều chỗ thì đứng xa băng sau, cán cơ đỡ phải nâng
    for (const z0 of [0, .14, -.14]) for (const t of [10, 15, 20, 6]) for (const u of U) { const r = t * DEG; L.push(place(bs, s, r, 0, Math.max(-1.12, u) * Math.cos(r), z0 + Math.max(-1.12, u) * Math.sin(r))); }
    for (const q of L) {
      const w = world(e, q.balls, true); if (!q.balls.every(b => Math.abs(b.x) < A - R - .01 && Math.abs(b.z) < Z - R - .01 && w.canPlace(b.id, b.x, b.z))) continue;
      const g = Object.assign({}, q.shot, { elev: lift(e, q.balls, q.shot) }), m = shoot(e, q.balls, g, true, { maxT: 40 }), hit = m.ev.findIndex(x => x.type === 'ball'); if (hit < 0) continue;
      const c = m.F[m.F.length - 1][0], p = m.ev[hit], o = q.balls[1], n = Math.atan2(o.z - p.z, o.x - p.x), at = { x: o.x - 2 * R * Math.cos(n), z: o.z - 2 * R * Math.sin(n) };
      const next = m.ev.slice(hit + 1).find(x => x.type === 'cushion' ? x.ball === 0 : x.type === 'ball'); // việc đầu tiên xảy ra với bi cái sau khi chạm bi mục tiêu
      if (c.s === 'pocketed' || c.s === 'off' || next && next.type === 'ball' || next && next.kind !== 'rail' || m.ev.slice(0, hit).some(x => x.type === 'cushion')) continue;
      const end = next ? m.F[Math.min(m.F.length - 1, Math.max(0, Math.round(next.t / m.dt)))][0] : c, run = hyp(end.x - at.x, end.z - at.z), r = { q, g, m, at, rail: next || null, run, rot: wrap(g.dir - (s.dir || 0)) };
      if (next && half) { const k = m.F.findIndex((f, i) => i * m.dt > p.t + .01 && f[0].s === 'roll'); if (k < 0 || k * m.dt > next.t) continue; } // phải kịp lăn đều thì mới thấy được góc lệch
      if (!next) return r; if (!best || run > best.run + .02) best = r; if (run > (half ? .9 : back ? 1.9 : 2.1 - D)) return best;
    }
    return best;
  }
  // Đưa khung hình ghi trên bàn thật về hệ của hình trong bài (bi cái đánh sang phải)
  function toLesson(F, r, b0) { const c = Math.cos(r.rot), d = Math.sin(r.rot), y = [0, Math.sin(r.rot / 2), 0, Math.cos(r.rot / 2)], o = r.q.balls[0], P = (x, z) => ({ x: b0.x + (x - o.x) * c + (z - o.z) * d, z: b0.z - (x - o.x) * d + (z - o.z) * c }); return { P, F: F.map(f => f.map(b => Object.assign({}, b, P(b.x, b.z), { vx: b.vx * c + b.vz * d, vz: -b.vx * d + b.vz * c, q: qm(y, b.q) }))) }; }
  const num = (label, game, ideal, unit, d, why, idl) => ({ label, game, ideal, unit, d: d == null ? 1 : d, why, idl });
  // Trượt tới khi lăn đều: công thức chung cho bi có tốc độ v và xoáy k (k = ωR/v)
  const rollSpeed = (v, k) => v * (5 + 2 * k) / 7;
  const slideDist = (v, k, mu) => { const u = Math.abs(1 - k) * v, t = 2 * u / (7 * mu); return v * t - Math.sign(1 - k) * mu * t * t / 2; };

  const P = (k, label, min, max, step, def, fmt) => ({ k, label, min, max, step, def, fmt });
  const pct = v => Math.round(v) + '%', thick = v => v >= 100 ? 'chạm đầy bi' : v === 50 ? 'nửa bi' : v + '% bi';
  const hi = v => Math.abs(v) < 1 ? 'giữa bi' : (v > 0 ? 'cule ' : 'trô ') + Math.abs(v) + '%', side = (v, p, n) => Math.abs(v) < 1 ? 'không' : (v > 0 ? p : n) + ' ' + Math.abs(v) + '%';

  const L = [];
  // ---------- 1 ----------
  L.push({
    id: 'luc', name: 'Lực đánh và quãng chạy', q: 'Cơ đập vào bi mạnh thế nào thì bi chạy bao xa?',
    ctl: [P('p', 'Lực', 5, 100, 1, 40, pct)], seen: 'Bàn thật, bi cái chạy tới khi dừng.',
    model(v, e) {
      const p = v.p / 100, speed = e.speedOf(p), start = { id: 0, x: -e.table.a * .6, z: -e.table.b * .4 }, s = { dir: 1.6 * DEG, speed }, m = shoot(e, [start], s, true, { maxT: 60 }), c = e.spec, pr = m.w.params;
      let d = 0; for (let i = 1; i < m.F.length; i++) d += hyp(m.F[i][0].x - m.F[i - 1][0].x, m.F[i][0].z - m.F[i - 1][0].z);
      const vi = speed * (1 + c.eff) / (1 + M / c.mass), g = pr.g, di = slideDist(vi, 0, pr.muSlide * g) + rollSpeed(vi, 0) ** 2 / (2 * pr.muRoll * g), rails = m.ev.filter(q => q.type === 'cushion').length, lap = 2 * (e.table.a - R);
      return Object.assign(m, { d, rails, lap, speed, nums: [num('Đầu cơ', speed * KMH, null, 'km/h'), num('Bi cái', m.v0 * KMH, vi * KMH, 'km/h', 1, 'Đánh lệch tâm thì một phần lực thành xoáy, bi chạy chậm hơn.'),
        num('Quãng chạy', d, di, 'm', d < 1 ? 2 : 1, rails ? `Công thức coi mặt bàn dài vô tận. Trên bàn thật bi đã chạm băng ${rails} lần, mỗi lần mất một phần tốc độ.` : 'Khác nhau chút ít vì bi rời cơ hơi nảy trên nỉ.')],
        say: `Bi cái đi ${vn(m.v0 * KMH)} km/h, chạy ${d < 1 ? vn(d * 100, 0) + ' cm' : vn(d) + ' m'}${d > lap * .8 ? `, bằng ${vn(d / lap)} lượt dọc bàn` : ''}.`, go: { balls: [start], shot: s, p } });
    },
    text: 'Đầu cơ nặng hơn bi nhiều nên bi văng ra nhanh hơn chính đầu cơ. Sau đó nỉ và băng ăn dần tốc độ cho tới khi bi dừng.',
    tip: 'Muốn bi cái dừng đúng chỗ, hãy nhớ quãng chạy của vài mức lực quen tay, như 20, 40 và 60%. Trên quãng không chạm băng, nhanh gấp đôi là xa gấp bốn.',
    eq: [['<i>v</i> = <i>V</i> · (1 + <i>e</i>) / (1 + <i>m</i>/<i>M</i>)', 'Tốc độ bi cái khi đánh giữa bi.'], ['<i>s</i> ≈ 12<i>v</i>²/(49<i>μ</i><sub>t</sub><i>g</i>) + (5<i>v</i>/7)²/(2<i>μ</i><sub>l</sub><i>g</i>)', 'Quãng chạy không chạm băng: đoạn trượt cộng đoạn lăn.']],
    sym: e => [['V', 'tốc độ đầu cơ lúc chạm bi'], ['e', `độ nảy của đầu cơ, cơ này là ${vn(e.spec.eff, 2)}`], ['m, M', `khối lượng bi (${Math.round(M * 1000)} g) và cơ (${Math.round(e.spec.mass * 1000)} g)`], ['μ<sub>t</sub>, μ<sub>l</sub>', `ma sát trượt (${vn(e.pr.muSlide, 2)}) và cản lăn (${vn(e.pr.muRoll, 4)}) của nỉ`], ['g', 'gia tốc rơi tự do, 9,81 m/s²']],
    asp: .56, draw(G, m, i) { const V = tableView(G, G.env.table); trail(G, V, m, 0, i, C.cue); ball(G, V, m.F[i][0], 0); }
  });
  // ---------- 2 ----------
  L.push({
    id: 'lan', name: 'Trượt rồi mới lăn', q: 'Vì sao bi cái vừa rời cơ chưa lăn ngay?',
    ctl: [P('b', 'Điểm chạm', -50, 50, 5, 0, hi), P('p', 'Lực', 15, 60, 1, 35, pct)], seen: 'Nhìn ngang mặt bàn. Bi lớn là bi cái được phóng to.', rate: .6,
    model(v, e) {
      const speed = e.speedOf(v.p / 100), s = { dir: 0, speed, b: v.b / 100 }, b0 = [{ id: 0, x: 0, z: 0 }], W = world(e, b0), mu = W.params.muSlide * W.params.g; strike(e, W, s); const c = W.getBall(0), v0 = len(c.vel), k = spinX(c), sd = slideDist(v0, k, mu);
      let n = 0; while (c.state === 'slide' && n++ < 9000) W.step(1 / 1000); const slide = c.pos.x, vr = len(c.vel);
      const span = Math.max(.35, slide * 1.7), m = shoot(e, b0, s, false, { maxT: 8, stop: w => w.getBall(0).pos.x > span * .985 }), at = m.F.findIndex(f => f[0].x >= slide - 1e-4), now = Math.abs(1 - k) < .06;
      return Object.assign(m, { slide, span, k, at: at < 0 ? m.F.length - 1 : at, nums: [num('Lúc rời cơ', v0 * KMH, null, 'km/h'), num('Lúc lăn đều', vr * KMH, rollSpeed(v0, k) * KMH, 'km/h', 1, 'Khác nhau vì bi nảy nhẹ trên nỉ.'), num('Tốc độ còn', 100 * vr / v0, 100 * rollSpeed(1, k), '%', 0, 'Khác nhau vì bi nảy nhẹ trên nỉ.'), num('Quãng trượt', slide * 100, sd * 100, 'cm', 0, 'Khác nhau vì bi nảy nhẹ trên nỉ.')],
        say: now ? 'Chạm cao đúng chừng này thì bi lăn đều ngay từ đầu, không trượt.' : `Bi trượt ${vn(slide * 100, 0)} cm rồi mới lăn đều. ${k > 1 ? 'Xoáy thừa đẩy bi nhanh thêm.' : k < 0 ? 'Xoáy ngược bị nỉ mài hết rồi mới đổi chiều.' : 'Nỉ vừa hãm bi vừa làm nó quay.'}`, go: { balls: [{ id: 0, x: -e.table.a * .55, z: 0 }], shot: s, p: v.p / 100 } });
    },
    text: 'Đánh giữa bi, bi cái lao đi mà chưa quay. Chỗ chạm nỉ bị kéo ngược lại nên bi chậm dần và bắt đầu quay, tới khi vừa khớp thì lăn đều.',
    tip: 'Cú nhẹ thì bi lăn rất sớm, nên muốn giữ bi cái trượt hoặc xoáy ngược tới bi mục tiêu phải đánh đủ mạnh, hoặc đứng gần.',
    eq: [['<i>v</i> = <i>ω</i><i>R</i>', 'Điều kiện lăn đều: chỗ chạm nỉ đứng yên so với mặt bàn.'], ['<i>v</i><sub>lăn</sub> = 5<i>v</i>/7', 'Đánh giữa bi thì khi lăn đều bi còn 5/7, khoảng 71% tốc độ đầu.'], ['<i>s</i> = 12<i>v</i>²/(49<i>μ</i><i>g</i>)', 'Quãng trượt khi đánh giữa bi.'], ['<i>h</i> = 2<i>R</i>/5', 'Chạm cao hơn tâm 40% bán kính thì lăn ngay.'], ['<i>v</i><sub>lăn</sub> = (5<i>v</i> + 2<i>ω</i><sub>0</sub><i>R</i>)/7', 'Trường hợp chung, bi rời cơ đã có sẵn xoáy ω₀.']],
    sym: e => [['v', 'tốc độ bi lúc rời cơ'], ['ω, ω<sub>0</sub>', 'tốc độ quay của bi, và lúc rời cơ'], ['R', `bán kính bi, ${vn(R * 100, 2)} cm`], ['μ', `ma sát trượt của nỉ, ${vn(e.pr.muSlide, 2)}`], ['g', 'gia tốc rơi tự do']],
    asp: .62, draw: drawSlide
  });
  // ---------- 3 ----------
  L.push({
    id: 'goccat', name: 'Va chạm và góc cắt', q: 'Chạm mỏng hay dày thì hai bi tách ra thế nào?',
    ctl: [P('f', 'Độ dày', 10, 100, 5, 50, thick), P('p', 'Lực', 35, 70, 1, 45, pct)], seen: 'Cú đứng: bi cái tới nơi thì đang trượt, không xoáy.', rate: .35,
    model(v, e) {
      const q = 1 - v.f / 100, cut = Math.asin(q), speed = e.speedOf(v.p / 100), d = .16, s = { speed, b: stunAt(e, d, speed, 0) }, bs = [{ id: 0, x: 0, z: 0 }, { id: 1, x: d + 2 * R * Math.cos(cut), z: 2 * R * q }], h = impact(e, bs, s), m = shoot(e, bs, s, false, { maxT: 1.2, stop: w => w.balls.every(b => hyp(b.pos.x - bs[1].x, b.pos.z - bs[1].z) > .36) });
      const ob = ang(h.o), sep = Math.abs(wrap(ob - ang(h.c))), v1 = len(h.before), full = q < .01, er = m.w.params.eBall;
      return Object.assign(m, { h, cut, full, nums: [num('Góc cắt', cut / DEG, null, '°'), num('Bi mục tiêu đi', ob / DEG, cut / DEG, '°', 1, 'Mặt hai bi cọ nhau kéo bi mục tiêu lệch khỏi đường nối tâm, xem bài Bi kéo bi.'),
        num('Bi mục tiêu', len(h.o) * KMH, v1 * Math.cos(cut) * (1 + er) / 2 * KMH, 'km/h', 1, 'Khác nhau vì ma sát giữa hai bi.'), full ? num('Bi cái còn', len(h.c) * KMH, v1 * (1 - er) / 2 * KMH, 'km/h', 1, 'Khác nhau vì bi cái chưa hết xoáy hẳn.') : num('Hai bi tách', sep / DEG, 90, '°', 0, 'Hai bi chạm nhau có hao một chút và mặt bi cọ vào nhau, nên góc tách nhỏ hơn 90° một chút.')],
        say: full ? 'Chạm đầy: bi cái trao gần hết tốc độ rồi đứng lại.' : `Chạm ${thick(v.f)}: cắt ${vn(cut / DEG, 0)}°, hai bi tách nhau ${vn(sep / DEG, 0)}°.`, go: Object.assign(toCorner(e, bs, s, ob, .75), { p: v.p / 100 }) });
    },
    text: 'Lúc chạm, tốc độ bi cái chia làm hai phần. Phần đẩy thẳng vào bi mục tiêu thì trao cho nó, phần lướt ngang qua thì bi cái giữ lại. Vì thế hai bi tách nhau gần 90°. Đường nối tâm là đường thẳng qua tâm hai bi lúc chạm, bi mục tiêu đi theo đường này.',
    tip: 'Ngắm sao cho đường nối tâm chỉ vào lỗ. Muốn đoán bi cái đi đâu ở cú đứng, vẽ đường vuông góc với đường của bi mục tiêu.',
    eq: [['sin <i>φ</i> = <i>d</i>/(2<i>R</i>) = 1 − độ dày', 'Góc cắt. Chạm nửa bi là đúng 30°.'], ['<i>v</i><sub>mục tiêu</sub> = <i>v</i> cos <i>φ</i> · (1 + <i>e</i>)/2', 'Phần tốc độ dọc đường nối tâm.'], ['<i>v</i><sub>bi cái</sub> = <i>v</i> sin <i>φ</i>', 'Phần tốc độ vuông góc, bi cái giữ lại.']],
    sym: e => [['φ', 'góc cắt, giữa hướng bi cái tới và đường nối tâm'], ['d', 'khoảng lệch giữa đường bi cái và tâm bi mục tiêu'], ['R', 'bán kính bi'], ['v', 'tốc độ bi cái ngay trước khi chạm'], ['e', `độ nảy giữa hai bi, ${vn(e.pr.eBall, 2)} (1 là nảy tuyệt đối)`]],
    asp: .72, draw: drawCut
  });
  // ---------- 4 ----------
  L.push({
    id: 'cule', name: 'Cule, trô và đường bi cái', q: 'Sau khi chạm, bi cái đi tiếp, dừng hay lùi về?',
    ctl: [P('b', 'Điểm chạm', -50, 50, 5, -45, hi), P('d', 'Khoảng cách', 20, 160, 5, 60, v => v + ' cm')], opt: { k: 'n', label: 'Kiểu chạm', list: [[0, 'Đầy bi'], [1, 'Nửa bi']], def: 0 }, seen: 'Lực 60%, cú này chạy trên bàn thật. Hình được xoay cho bi cái đánh sang phải.', rate: .7,
    model(v, e) {
      const q = v.n ? .5 : 0, cut = Math.asin(q), D = v.d / 100, p = .6, s = { speed: e.speedOf(p), b: v.b / 100 }, bs = [{ id: 0, x: 0, z: 0 }, { id: 1, x: D + 2 * R * Math.cos(cut), z: 2 * R * q }], h = impact(e, bs, s);
      if (!h) return null; const far = shoot(e, bs, s, false, { maxT: 25 }), Y = layout(e, bs, s, far.F[far.F.length - 1][0].x - h.x, v.n ? ang(h.o) : 0); if (!Y) return null;
      const m = Y.m, tr = toLesson(m.F, Y, bs[0]), rail = Y.rail, hi0 = Math.ceil(m.ev.find(x => x.type === 'ball').t / m.dt); m.F = tr.F; s.elev = Y.g.elev; Object.assign(h, impact(e, bs, s));
      const c = m.F.map(f => f[0]), stop = rail ? Math.max(hi0, Math.round(rail.t / m.dt)) : c.length - 1, end = c[stop], pr = m.w.params;
      let j = hi0 + 1; while (j < c.length - 1 && c[j].s !== 'roll') j++; const vv = c[Math.min(j, c.length - 1)], sp = hyp(vv.vx, vv.vz), go = end.x - h.x, run = Y.run;
      // theo công thức: sau chạm giữ nguyên xoáy, rồi lăn đều với 5/7 tốc độ còn lại + 2/7 xoáy
      const v1 = len(h.before), n = v1 * Math.cos(cut) * (1 - pr.eBall) / 2, t = v1 * Math.sin(cut), wx = -h.w.z * R, ix = (5 * (n * Math.cos(cut) + t * Math.sin(cut)) + 2 * wx) / 7, iz = 5 * (n * Math.sin(cut) - t * Math.cos(cut)) / 7;
      const curve = [], w = world(e, [bs[0]]); strike(e, w, s); const b = w.getBall(0); while (w.isMoving() && b.pos.x < 1.62) { curve.push([b.pos.x, spinX(b)]); w.step(1 / 120); }
      const K = h.k, dir = Math.atan2(vv.vz, vv.vx), why = 'Công thức bỏ qua ma sát giữa hai bi. Trong game, lúc chạm hai mặt bi cọ nhau, lấy bớt chút xoáy.';
      const word = K > 1.1 ? 'đang quay nhanh hơn mức lăn đều' : K > .9 ? 'đang lăn đều' : K > .12 ? 'đang quay tới nhưng chưa đủ để lăn đều' : K > -.12 ? 'gần như không xoáy' : 'còn xoáy ngược';
      // khung hình vừa đủ thấy bi cái dừng hoặc tới băng; bi ra khỏi khung, tới băng hoặc đứng lại thì hết hình
      const vx = [Math.min(-.5, go - .12), Math.max(.62, v.n ? 0 : go + .12)]; let z = stop; while (z > hi0 && hyp(c[z - 1].x - end.x, c[z - 1].z - end.z) < .002) z--; for (let i = hi0; i < z; i++) if (c[i].x - h.x > vx[1] + .05 || c[i].x - h.x < vx[0] - .05 || Math.abs(c[i].z - h.z) > .75) z = i; m.F = m.F.slice(0, z + 1); m.T = z * m.dt;
      return Object.assign(m, { h, cut, curve, run, rail: rail && { p: tr.P(rail.x, rail.z), a: (Math.abs(rail.x) > e.table.a - .02 ? Math.PI / 2 : 0) - Y.rot }, D, K, vx, dirF: dir, nums: [num('Xoáy lúc chạm', K * 100, null, '%', 0), v.n ? num('Bi cái đi lệch', Math.abs(dir) / DEG, Math.abs(Math.atan2(iz, ix)) / DEG, '°', 0, why) : num('Tốc độ sau đó', Math.sign(vv.vx) * sp * KMH, ix * KMH, 'km/h', 1, why), num(rail ? 'Bi cái chạy tới băng' : 'Bi cái dừng cách', run * 100, null, 'cm', 0)],
        say: `Tới nơi bi cái ${word}. ` + (v.n ? `Nó đi lệch ${vn(Math.abs(dir) / DEG, 0)}° so với hướng cũ` + (rail ? `, chạy ${vn(run * 100, 0)} cm thì chạm băng.` : `, rồi dừng cách chỗ chạm ${vn(run * 100, 0)} cm.`) : rail ? `Nó ${go > 0 ? 'chạy tiếp' : 'lùi về'} ${vn(run * 100, 0)} cm thì chạm băng rồi bật ra.` : go > .03 ? `Nó chạy tiếp ${vn(go * 100, 0)} cm.` : go < -.03 ? `Nó lùi về ${vn(-go * 100, 0)} cm.` : 'Nó dừng gần như tại chỗ.'), go: { balls: Y.q.balls, shot: Y.g, p, noPot: true } }); // noPot: bi mục tiêu cố ý vào băng, đừng khuyên cách ăn nó
    },
    text: 'Chạm đầy bi thì bi cái mất gần hết tốc độ, nhưng xoáy vẫn còn. Còn xoáy tới thì nó chạy tiếp, còn xoáy ngược thì nó lùi về. Xoáy 100% là lăn đều, 0% là trượt mà không quay.',
    tip: 'Trô mòn dần trên đường đi: bi mục tiêu càng xa càng phải đánh thấp và mạnh. Khi bi cái lăn đều, chạm từ một phần tư tới ba phần tư bi thì nó lệch chừng 30° so với hướng cũ.',
    eq: [['<i>v</i><sub>sau</sub> = 5<i>v</i>′/7 + 2<i>ω</i><i>R</i>/7', 'Tốc độ bi cái khi lăn đều trở lại. Chạm đầy bi thì v′ gần bằng 0, chỉ còn phần xoáy.'], ['tan <i>θ</i> = sin <i>φ</i> cos <i>φ</i> / (sin² <i>φ</i> + 2/5)', 'Góc lệch của bi cái đang lăn đều. Chạm nửa bi ra 34°, chạm một phần tư hoặc ba phần tư ra 27°.']],
    sym: () => [['v′', 'tốc độ bi cái ngay sau va chạm'], ['ωR', 'tốc độ mặt bi do xoáy, dương là cule, âm là trô'], ['θ', 'góc giữa hướng cũ và hướng mới của bi cái'], ['φ', 'góc cắt']],
    asp: .95, draw: drawSpin
  });
  // ---------- 5 ----------
  L.push({
    id: 'bang', name: 'Áp phê và băng', q: 'Vì sao áp phê làm bi bật khỏi băng khác hẳn?',
    ctl: [P('a', 'Áp phê', -50, 50, 5, 40, v => side(v, 'thuận', 'nghịch')), P('g', 'Góc vào', 10, 65, 5, 35, v => v + '°')], seen: 'Lực 40%. Vạch mờ là khi không áp phê. Góc đo từ đường vuông góc với băng. Góc ra và tốc độ còn đo lúc bi đã lăn đều sau băng.', rate: .6,
    model(v, e) {
      const T = e.table, g = v.g * DEG, p = .4, D = .5, hx = T.a * .42, z1 = -T.b + R, start = { id: 0, x: hx - Math.tan(g) * D, z: z1 + D }, dir = g - Math.PI / 2;
      const one = a => {
        const s = { speed: e.speedOf(p), a }, r = strike(e, world(e, [start]), Object.assign({ dir }, s)); s.dir = dir + r.squirt; // bù độ lệch để mọi cú tới băng cùng một góc
        const m = shoot(e, [start], s, true, { maxT: 6, stop: (w, ev) => ev.filter(q => q.type === 'cushion').length > 1 }), w = world(e, [start], true); strike(e, w, s); const c = w.getBall(0); let b4 = null, f = 0;
        while (!f && w.isMoving()) { b4 = { x: c.vel.x, z: c.vel.z }; f = w.simulate(1 / 480).some(q => q.type === 'cushion'); }
        const af = { x: c.vel.x, z: c.vel.z }; while (w.isMoving() && c.state === 'slide' && !w.simulate(1 / 480).some(q => q.type === 'cushion')); // hết trượt mới là đường người chơi thấy
        const last = { x: c.vel.x, z: c.vel.z }, F = m.F.slice(0, -1); return Object.assign(m, { s, F, T: (F.length - 1) * m.dt, in: Math.atan2(b4.x, -b4.z), out: Math.atan2(last.x, last.z), now: Math.atan2(af.x, af.z), keep: len(last) / len(b4), hx: hx, z1 });
      };
      const m = one(v.a / 100), z = v.a ? one(0) : m, dif = (m.out - z.out) / DEG, rev = m.out < -.5 * DEG, nm = v.a > 0 ? 'thuận' : 'nghịch', left = `bi còn ${vn(m.keep * 100, 0)}% tốc độ (không áp phê: ${vn(z.keep * 100, 0)}%)`;
      return Object.assign(m, { ref: z, g, dif, nums: [num('Góc vào', m.in / DEG, null, '°', 0), Object.assign(num('Góc ra', Math.abs(m.out) / DEG, m.in / DEG, '°', 0, 'Vào bao nhiêu ra bấy nhiêu chỉ đúng với gương. Cao su lún rồi nảy yếu hơn, băng cọ vào bi, và sau khi bật bi còn trượt cong trên nỉ.', 'như gương'), { gnote: rev ? 'ngược về phía bi tới' : '' }), num('Tốc độ còn', m.keep * 100, null, '%', 0), num('Không áp phê', z.out / DEG, null, '°', 0)],
        say: !v.a ? `Không áp phê: vào ${vn(m.in / DEG, 0)}°, ra ${vn(m.out / DEG, 0)}°, bi còn ${vn(m.keep * 100, 0)}% tốc độ.` : rev ? `Áp phê nghịch mạnh làm bi bật ngược về phía bi tới, ${vn(-m.out / DEG, 0)}°, ${left}.` : Math.abs(dif) < 1 ? `Áp phê ${nm} ở đây gần như không đổi góc ra (${vn(m.out / DEG, 0)}°), ${left}.` : v.a < 0 && dif > 0 ? `Vào xiên thế này, áp phê nghịch không khép được góc: ra ${vn(m.out / DEG, 0)}° (không áp phê: ${vn(z.out / DEG, 0)}°), ${left}.` : `Áp phê ${nm} làm góc ra ${dif > 0 ? 'mở thêm' : 'khép lại'} ${vn(Math.abs(dif), 0)}°, ${left}.`, go: { balls: [start], shot: m.s, p } });
    },
    text: 'Bi quay ngang thì mặt bi cọ vào băng như bánh xe. Áp phê thuận quay theo chiều bi đang chạy nên đẩy bi đi thêm: một phần xoáy đổi thành tốc độ, bi giữ được nhiều hơn. Áp phê nghịch thì thường hãm lại.',
    tip: 'Áp phê thuận giữ tốc độ và mở góc, hợp khi cần bi cái chạy xa qua băng. Áp phê nghịch bó góc, hợp khi cần bi cái chậm lại. Bi sẽ bật sang bên phải bạn thì áp phê phải là thuận, bật sang trái thì áp phê trái là thuận.',
    eq: [['<i>v</i><sub>⊥</sub>′ = −<i>e</i> · <i>v</i><sub>⊥</sub>', 'Phần tốc độ đâm vào băng bật lại yếu hơn.'], ['<i>u</i> = <i>v</i><sub>∥</sub> − <i>ω</i><sub>z</sub><i>R</i>', 'Tốc độ cọ giữa mặt bi và băng. Áp phê thuận làm u nhỏ đi, hoặc đổi dấu để đẩy bi tới.'], ['|Δ<i>v</i><sub>∥</sub>| ≤ <i>μ</i>(1 + <i>e</i>)<i>v</i><sub>⊥</sub>', 'Ma sát chỉ đổi được chừng ấy tốc độ dọc băng.']],
    sym: e => [['v<sub>⊥</sub>, v<sub>∥</sub>', 'phần tốc độ vuông góc và dọc theo băng'], ['e', `độ nảy của băng, ${railSym(e)}`], ['ω<sub>z</sub>R', 'tốc độ mặt bi do áp phê'], ['μ', `ma sát giữa bi và băng, ${vn(e.pr.muCushion, 2)}`]],
    asp: .62, draw: drawRail
  });
  // ---------- 6 ----------
  const BACK = .72, low = () => { const e = envOf({ cloth: 'fast', params: {} }); return Math.ceil(lift(e, [{ id: 0, x: -e.table.a * BACK, z: 0 }], {}) / DEG - 1e-6); }; // chỗ đặt bi cái khi thử trên bàn, và mức nâng cơ thấp nhất ở đó
  L.push({
    id: 'cong', name: 'Lệch cơ, đường cong, massé', q: 'Vì sao đánh áp phê thì bi không đi đúng hướng cơ?',
    ctl: [P('a', 'Áp phê', -50, 50, 5, 40, v => side(v, 'phải', 'trái')), Object.defineProperties(P('e', 'Nâng cơ', 0, 70, 1, 3, v => v + '°'), { min: { get: low, enumerable: true }, def: { get: () => Math.max(3, low()), enumerable: true } })], get seen() { return `Lực 35%. Vạch trắng đứt là hướng cơ. Bi cái cách băng sau ${Math.round((1 - BACK) * B.Table.make({}).a * 100)} cm, nên cán cơ phải nâng ít nhất ${low()}° mới không chạm thành bàn.`; }, rate: .7,
    model(v, e) {
      const a = v.a / 100, el = v.e * DEG, p = .35, s = { dir: 0, speed: e.speedOf(p), a, elev: el }, b0 = [{ id: 0, x: 0, z: 0 }], m = shoot(e, b0, s, false, { maxT: 5, stop: w => w.getBall(0).pos.x > 1.45 }), F = m.F, i = F.findIndex(f => f[0].x >= 1);
      let z1 = null; if (i > 0) { const p0 = F[i - 1][0], p1 = F[i][0]; z1 = p0.z + (p1.z - p0.z) * (1 - p0.x) / (p1.x - p0.x || 1); }
      const w = world(e, b0); strike(e, w, s); const c = w.getBall(0); let n = 0; while (c.state !== 'roll' && w.isMoving() && n++ < 4000) w.step(1 / 240);
      const fin = len(c.vel) > .01 ? ang(c.vel) : null, sq = m.r.squirt, cor = Math.atan2(a * Math.sin(el) - Math.sin(sq), Math.cos(el) * Math.cos(sq)), lr = z => z > 0 ? 'phải' : 'trái';
      const N = [num('Bi lệch lúc rời cơ', Math.abs(sq) / DEG, null, '°'), num('Lệch ở 1 m', z1 == null ? null : Math.abs(z1) * 100, Math.tan(Math.abs(sq)) * 100, 'cm', 1, 'Số thứ hai coi như bi đi thẳng mãi. Thật ra cơ nâng lên thì xoáy bẻ đường bi cong ngược về phía áp phê.', 'nếu đi thẳng')];
      N.push(num('Hướng cuối', fin == null ? null : Math.abs(fin) / DEG, Math.abs(cor) / DEG, '°', 1, 'Khác nhau chút ít vì máy tính đường bi từng bước nhỏ.'));
      const big = z1 != null && Math.abs(z1) > .004;
      return Object.assign(m, { z1, sq, fin, nums: N, say: !a ? 'Không áp phê thì bi đi đúng hướng cơ, nâng cơ cũng vậy.' : z1 == null ? 'Bi cong gắt, không tới được mốc 1 m.' : !big ? 'Ở mốc 1 m, lệch lúc đầu và đường cong vừa bù cho nhau.' : `Ở mốc 1 m, bi lệch sang ${lr(z1)} ${vn(Math.abs(z1) * 100)} cm. ` + (z1 * a < 0 ? 'Lệch lúc rời cơ đang thắng.' : 'Đường cong đang thắng.'), go: { balls: [{ id: 0, x: -e.table.a * BACK, z: 0 }, { id: 1, x: -e.table.a * BACK + 1, z: 0 }], shot: s, p } });
    },
    text: 'Đầu cơ chạm bên phải thì đẩy bi hơi lệch sang trái, và ngược lại. Khi cán cơ nâng lên, xoáy cọ vào nỉ kéo bi cong trở về phía áp phê. Dựng cơ thật cao cho bi vòng hẳn gọi là massé.',
    tip: 'Đánh áp phê thì giữ cán cơ thấp nhất có thể và chỉnh hướng bù phần lệch. Cơ ít lệch ghi rõ độ lệch trong Tủ cơ.',
    eq: [['tan <i>α</i> = 2,5<i>a</i>√(1 − <i>a</i>²) / (<i>K</i> + 2,5(1 − <i>a</i>²))', 'Góc lệch lúc rời cơ.'], ['tan <i>β</i> = (<i>a</i> sin <i>θ</i> − sin <i>α</i>) / (cos <i>θ</i> + <i>b</i>)', 'Hướng cuối của đường cong so với hướng cơ (Coriolis, 1835, thêm phần lệch α).']],
    sym: e => [['a, b', 'điểm chạm lệch ngang và lệch cao, tính theo bán kính bi'], ['θ', 'độ nâng của cán cơ'], ['K', `khối lượng bi so với phần đầu cơ tham gia va chạm. Cơ này lệch ${vn(e.spec.squirt)}° khi chạm lệch nửa bán kính, suy ra K ≈ ${vn(1.08253 / Math.tan(e.spec.squirt * DEG) - 1.875, 0)}`]],
    asp: .6, draw: drawCurve
  });
  // ---------- 7 ----------
  L.push({
    id: 'keo', name: 'Bi kéo bi', q: 'Ngắm đúng mà bi vẫn trượt lỗ một chút, vì sao?',
    ctl: [P('f', 'Độ dày', 15, 100, 5, 50, thick), P('a', 'Áp phê', -35, 35, 5, 0, v => side(v, 'ngoài', 'trong'))], seen: 'Cú đứng, lực 35%. Phía dưới là miệng lỗ cách 1 m, nhìn từ bi mục tiêu.', rate: .3,
    model(v, e) {
      const q = 1 - v.f / 100, cut = Math.asin(q), p = .35, a = -v.a / 100 || 0, speed = e.speedOf(p), d = .12, bs = [{ id: 0, x: 0, z: 0 }, { id: 1, x: d + 2 * R * Math.cos(cut), z: 2 * R * q }], s = { speed, a, b: stunAt(e, d, speed, a) };
      s.dir = strike(e, world(e, bs), s).squirt; for (let i = 0; i < 2; i++) { const t = impact(e, bs, s); s.dir += Math.asin(clamp((t ? Math.sin(cut) * Math.cos(cut) - Math.sin(t.line) * Math.cos(cut) : 0) * 2 * R / d / Math.max(.2, Math.cos(cut)), -.1, .1)); }
      const h = impact(e, bs, s), m = shoot(e, bs, s, false, { maxT: 1.6, stop: w => w.balls.every(b => hyp(b.pos.x - bs[1].x, b.pos.z - bs[1].z) > .36) }), thr = wrap(ang(h.o) - h.line), pr = m.w.params, off = Math.tan(thr); // hướng bi mục tiêu so với đường nối tâm
      const nx = Math.cos(h.line), nz = Math.sin(h.line), vnn = h.before.x * nx + h.before.z * nz, ut = -h.before.x * nz + h.before.z * nx - R * h.w.y, uy = R * (h.w.x * nz - h.w.z * nx), u = hyp(ut, uy), mu = pr.muB0 + pr.muB1 * Math.exp(-pr.muB2 * u), f = Math.min(mu, 2 * u / (7 * (1 + pr.eBall) * vnn));
      const ideal = u > 1e-6 ? Math.atan(f * ut / u) : 0, half = e.table.pockets.find(x => x.kind === 'corner').mouth / 2, miss = Math.abs(off) > half - R, dirW = v.f >= 99 ? (thr < 0 ? 'sang trái' : 'sang phải') : thr < 0 ? 'cắt thiếu: đi dày hơn chỗ ngắm' : 'cắt quá: đi mỏng hơn chỗ ngắm', tiny = Math.abs(thr) < .25 * DEG;
      return Object.assign(m, { h, cut, thr, off, half, nums: [num('Lệch khỏi nối tâm', Math.abs(thr) / DEG, Math.abs(ideal) / DEG, '°', 1, 'Công thức coi hai bi chạm nhau trong tích tắc. Trong game, bi cái còn sót một chút xoáy tới hoặc xoáy ngược.'), num('Lệch sau 1 m', Math.abs(off) * 100, null, 'cm'), num('Lỗ cho phép', (half - R) * 100, null, 'cm')],
        say: tiny ? (v.a ? 'Áp phê vừa đủ: mặt bi cái lăn theo mặt bi kia, gần như không kéo lệch.' : 'Chạm đầy, không áp phê: không có gì kéo lệch.') : `Bi mục tiêu đi lệch ${vn(Math.abs(thr) / DEG)}° (${dirW}), sau 1 m là ${vn(Math.abs(off) * 100)} cm. ` + (miss ? 'Chừng đó đủ trượt lỗ góc.' : 'Lỗ góc còn nhận được.'), go: Object.assign(toCorner(e, bs, s, h.line, 1), { p }) });
    },
    text: 'Lúc chạm, mặt bi cái quệt ngang mặt bi mục tiêu và kéo nó theo. Vì thế bi mục tiêu lệch vài độ khỏi đường nối tâm, thường thành cắt thiếu, tức là bi đi dày hơn chỗ ngắm.',
    tip: 'Cú cắt chậm thì ngắm mỏng hơn một chút để bù. Áp phê ngoài vừa đủ thì mặt bi hết quệt và bi đi thẳng. Chưa đủ thì vẫn bị kéo, ở cú mỏng còn kéo mạnh hơn; quá tay thì bi lệch sang phía kia. Thử kéo thanh Áp phê để tìm mức vừa.',
    eq: [['tan <i>δ</i> = min(<i>μ</i>, 2<i>u</i> / (7(1 + <i>e</i>)<i>v</i><sub>n</sub>))', 'Độ lệch: ma sát kéo được tối đa μ, hoặc tới khi hai mặt bi hết trượt lên nhau.'], ['<i>u</i> = <i>v</i> sin <i>φ</i> − <i>ω</i><sub>z</sub><i>R</i>', 'Tốc độ quệt ngang. Áp phê ngoài vừa đủ làm u = 0.'], ['<i>μ</i> = <i>b</i><sub>0</sub> + <i>b</i><sub>1</sub>e<sup>−<i>b</i><sub>2</sub><i>u</i></sup>', 'Quệt càng nhanh thì ma sát càng nhỏ, nên cú chậm bị kéo nhiều hơn.']],
    sym: e => [['δ', 'góc lệch của bi mục tiêu khỏi đường nối tâm'], ['v<sub>n</sub>', 'phần tốc độ bi cái dọc đường nối tâm'], ['φ', 'góc cắt'], ['ω<sub>z</sub>R', 'tốc độ mặt bi do áp phê'], ['e', `độ nảy giữa hai bi, ${vn(e.pr.eBall, 2)}`], ['b<sub>0</sub>, b<sub>1</sub>, b<sub>2</sub>', `số đo của bi nhựa: ${vn(e.pr.muB0, 3)}; ${vn(e.pr.muB1, 3)}; ${vn(e.pr.muB2, 2)}`]],
    asp: .95, draw: drawThrow
  });
  // ---------- 8 ----------
  const EK = [['truot', 'Nỉ, lúc trượt'], ['lan', 'Nỉ, lúc lăn'], ['bi', 'Bi chạm bi'], ['bang', 'Băng'], ['lo', 'Rơi lỗ']];
  const energy = b => .5 * M * (b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2) + .2 * M * R * R * (b.w.x ** 2 + b.w.y ** 2 + b.w.z ** 2);
  L.push({
    id: 'nangluong', name: 'Năng lượng đi đâu', q: 'Bi dừng lại vì cái gì lấy mất năng lượng?',
    ctl: [P('p', 'Lực', 15, 90, 1, 50, pct), P('f', 'Độ dày', 20, 100, 5, 70, thick)], seen: 'Một cú thật trên bàn: chạm bi rồi chạm băng.',
    model(v, e) {
      const T = e.table, q = 1 - v.f / 100, p = v.p / 100, C0 = { x: -T.a * .45, z: T.b * .15 }, d = .6, r = -14 * DEG, cut = Math.asin(q), lx = d + 2 * R * Math.cos(cut), lz = 2 * R * q, bs = [{ id: 0, x: C0.x, z: C0.z }, { id: 1, x: C0.x + lx * Math.cos(r) - lz * Math.sin(r), z: C0.z + lx * Math.sin(r) + lz * Math.cos(r) }], s = { dir: r, speed: e.speedOf(p) };
      const m = shoot(e, bs, s, true, { maxT: 40 }), w = world(e, bs, true); strike(e, w, s); w.drainEvents();
      const E = () => w.balls.map(b => b.state === 'pocketed' || b.state === 'off' ? 0 : energy(b)), out = { truot: 0, lan: 0, bi: 0, bang: 0, lo: 0 }, h = 1 / 480; let a = E(), n = 0; const E0 = a[0] + a[1], S = [[0, 0, 0, 0, 0, 0]];
      while (w.isMoving() && n < 40 / h) { // mỗi nhịp: phần năng lượng mất đi thuộc về việc vừa xảy ra
        const st = w.balls.map(b => b.state), ev = w.simulate(h), c = E(), L1 = a[0] + a[1] - c[0] - c[1], has = t => ev.some(x => x.type === t); n++;
        if (has('pocket') || has('rim') || st.includes('fall')) out.lo += L1; else if (has('ball')) out.bi += L1; else if (has('cushion')) out.bang += L1; else c.forEach((x, i) => { out[st[i] === 'slide' || st[i] === 'air' ? 'truot' : 'lan'] += a[i] - x; });
        a = c; if (n % 8 === 0 || !w.isMoving()) S.push([n * h, ...EK.map(k => out[k[0]] / E0)]);
      }
      const N = EK.filter(k => k[0] !== 'lo' || out.lo > E0 * .002).map(k => Object.assign(num(k[1], 100 * out[k[0]] / E0, null, '%', 0), { key: k[0] })), top = N.slice().sort((x, y) => y.game - x.game);
      return Object.assign(m, { S, out, E0, nums: N, say: `Cú này bi cái mang ${vn(E0, 2)} jun (đơn vị năng lượng). Mất nhiều nhất vào: ${top[0].label.toLowerCase()} ${vn(top[0].game, 0)}%, rồi tới ${top[1].label.toLowerCase()} ${vn(top[1].game, 0)}%.`, go: { balls: bs, shot: s, p } });
    },
    text: 'Bi chỉ có năng lượng từ cú đánh. Nỉ lấy dần suốt đường đi, còn mỗi lần chạm bi hay chạm băng thì mất hẳn một phần trong nháy mắt.',
    tip: 'Cú mạnh tốn phần lớn năng lượng vào băng và lúc trượt, cú nhẹ thì lăn hết trên nỉ. Vì vậy trên bàn thật, bi nhanh gấp đôi không chạy được xa gấp bốn.',
    eq: [['<i>E</i> = ½<i>m</i><i>v</i>² + ½<i>I</i><i>ω</i>², với <i>I</i> = 2<i>m</i><i>R</i>²/5', 'Năng lượng của bi: phần chạy cộng phần quay.'], ['mất 2/7 (khoảng 29%)', 'Phần nỉ lấy khi bi đánh giữa tâm trượt cho tới lúc lăn đều.'], ['(1 − <i>e</i>²)/2 · ½<i>m</i><i>v</i>²', 'Phần mất khi hai bi chạm đầy.'], ['(1 − <i>e</i>²) · ½<i>m</i><i>v</i><sub>⊥</sub>²', 'Phần mất khi đâm thẳng vào băng.']],
    sym: e => [['m, R', `khối lượng (${Math.round(M * 1000)} g) và bán kính bi`], ['v, ω', 'tốc độ chạy và tốc độ quay'], ['I', 'sức ì khi quay của bi đặc'], ['e', `độ nảy: hai bi ${vn(e.pr.eBall, 2)}; băng ${railSym(e)}`]],
    asp: 1.02, draw: drawEnergy
  });

  const T = B.Theory = { LESSONS: L, EK, envOf, cur: null, vals: {}, from: null };
  T.get = id => L.find(l => l.id === id) || null;
  T.defaults = l => { const o = {}; for (const c of l.ctl) o[c.k] = c.def; if (l.opt) o[l.opt.k] = l.opt.def; return o; };
  T.fit = (l, v) => { const o = Object.assign(T.defaults(l), v); for (const c of l.ctl) o[c.k] = clamp(+o[c.k] || 0, c.min, c.max); return o; }; // giá trị cũ ngoài thanh trượt thì kéo về trong thanh
  T.model = (id, v, o) => { const l = T.get(id), e = envOf(o); return l.model(T.fit(l, v), e); };
  T.params = e => world(e, []).params;

  // ============================== vẽ ==============================
  const C = { felt: '#12493f', edge: '#4a2618', ivory: '#f3ead6', mute: '#b3c4b8', cue: '#f3ead6', obj: '#efb526', cut: '#7cc0e6', slide: '#e2654c', roll: '#a9d27f', line: '#2c655d', dark: '#08282a' };
  const EC = { truot: '#3d8fc0', lan: '#b9851c', bi: '#c0568c', bang: '#5b9a52', lo: '#8b8f98' };
  const FONT = '"Be Vietnam Pro","Segoe UI",Roboto,system-ui,sans-serif';
  function view(G, x0, x1, z0, z1, box) { const b = box || [0, 0, G.w, G.h], s = Math.min(b[2] / (x1 - x0), b[3] / (z1 - z0)), ox = b[0] + (b[2] - s * (x1 - x0)) / 2 - s * x0, oy = b[1] + (b[3] - s * (z1 - z0)) / 2 - s * z0; return { s, X: x => ox + s * x, Y: z => oy + s * z }; }
  const line = (G, x0, y0, x1, y1, c, w, dash) => { const g = G.g; g.strokeStyle = c; g.lineWidth = w || 2; g.setLineDash(dash || []); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); };
  function arrow(G, x0, y0, x1, y1, c, w) { const g = G.g, L0 = hyp(x1 - x0, y1 - y0); if (L0 < 5) return; const u = (x1 - x0) / L0, v = (y1 - y0) / L0, h = Math.min(10, L0 * .6); line(G, x0, y0, x1 - u * h * .8, y1 - v * h * .8, c, w || 3); g.fillStyle = c; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - u * h - v * h * .5, y1 - v * h + u * h * .5); g.lineTo(x1 - u * h + v * h * .5, y1 - v * h - u * h * .5); g.fill(); }
  // chữ luôn nằm trọn trong khung, có viền nền cho dễ đọc
  function text(G, s, x, y, o) { o = o || {}; const g = G.g; g.font = `${o.b ? 600 : 400} ${(o.z || 13) + (G.w > 520 ? 2 : 0)}px ${FONT}`; const w = g.measureText(s).width, k = o.al === 'center' ? .5 : o.al === 'right' ? 1 : 0; x = clamp(x - w * k, 4, Math.max(4, G.w - w - 4)); y = clamp(y, 15, G.h - 6); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; if (o.halo !== 0) { g.strokeStyle = o.bg || C.felt; g.lineWidth = 4; g.strokeText(s, x, y); } g.fillStyle = o.c || C.ivory; g.fillText(s, x, y); return w; }
  const rot = (q, v) => { const t = [2 * (q[1] * v[2] - q[2] * v[1]), 2 * (q[2] * v[0] - q[0] * v[2]), 2 * (q[0] * v[1] - q[1] * v[0])]; return [v[0] + q[3] * t[0] + q[1] * t[2] - q[2] * t[1], v[1] + q[3] * t[1] + q[2] * t[0] - q[0] * t[2], v[2] + q[3] * t[2] + q[0] * t[1] - q[1] * t[0]]; };
  const DOTS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  function disc(G, x, y, r, id, a) { const g = G.g; g.globalAlpha = a == null ? 1 : a; g.fillStyle = id ? C.obj : C.cue; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha = 1; }
  function ring(G, x, y, r, c, dash) { const g = G.g; g.strokeStyle = c || C.ivory; g.lineWidth = 1.5; g.setLineDash(dash || [4, 3]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.setLineDash([]); }
  // Nhìn từ trên: sáu chấm trên bi quay theo hướng thật của bi trong mô phỏng
  function ball(G, V, b, id) { if (b.s === 'pocketed' || b.s === 'off') return; const x = V.X(b.x), y = V.Y(b.z), r = Math.max(4, V.s * R), g = G.g; disc(G, x, y, r, id); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = id ? '#7a5406' : '#cf3a2c'; for (const d of DOTS) { const p = rot(b.q, d); if (p[1] > 0) { g.beginPath(); g.arc(x + p[0] * r, y + p[2] * r, Math.max(1.3, r * .2), 0, TAU); g.fill(); } } g.restore(); }
  function trail(G, V, m, id, i, c, o) { o = o || {}; const g = G.g; g.strokeStyle = c; g.lineWidth = o.w || 2; g.globalAlpha = o.a || .85; g.setLineDash(o.dash || []); g.lineJoin = 'round'; g.beginPath(); for (let k = o.from || 0; k <= i; k++) { const f = m.F[k][id]; if (f.s === 'pocketed' || f.s === 'off') break; k === (o.from || 0) ? g.moveTo(V.X(f.x), V.Y(f.z)) : g.lineTo(V.X(f.x), V.Y(f.z)); } g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  function felt(G) { const g = G.g; g.fillStyle = C.felt; g.fillRect(0, 0, G.w, G.h); }
  function tableView(G, t, box) {
    const m = .1, V = view(G, -t.a - m, t.a + m, -t.b - m, t.b + m, box), g = G.g; g.fillStyle = C.edge; g.beginPath(); g.rect(V.X(-t.a - m), V.Y(-t.b - m), V.s * 2 * (t.a + m), V.s * 2 * (t.b + m)); g.fill();
    g.fillStyle = C.felt; g.fillRect(V.X(-t.a - .05), V.Y(-t.b - .05), V.s * 2 * (t.a + .05), V.s * 2 * (t.b + .05)); g.fillStyle = '#1d6457'; for (const c of t.cushions) { g.beginPath(); c.pts.forEach((p, i) => i ? g.lineTo(V.X(p.x), V.Y(p.z)) : g.moveTo(V.X(p.x), V.Y(p.z))); g.fill(); }
    g.fillStyle = '#0b1412'; for (const p of t.pockets) { g.beginPath(); g.arc(V.X(p.x), V.Y(p.z), V.s * p.r, 0, TAU); g.fill(); } return V;
  }
  const arc = (G, x, y, r, a0, a1, c) => { const g = G.g; g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, a0, a1, a1 < a0); g.stroke(); };

  // bài 2: nhìn ngang. Đường màu cam là đoạn trượt, xanh lá là đoạn lăn; vạch trên bi quay đúng như mô phỏng
  function drawSlide(G, m, i) {
    felt(G); const g = G.g, f = m.F[i][0], big = Math.min(G.h * .25, G.w * .16, 74), gy = G.h - 58, x0 = 26, w = G.w - 52, X = x => x0 + clamp(x / m.span, 0, 1) * w;
    const stripe = (x, y, r, a) => { disc(G, x, y, r, 0, a); g.save(); g.globalAlpha = a == null ? 1 : a; g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); const p = rot(f.q, [0, 1, 0]); g.strokeStyle = '#cf3a2c'; g.lineWidth = Math.max(2, r * .16); g.beginPath(); g.moveTo(x - p[0] * r, y + p[1] * r); g.lineTo(x + p[0] * r, y - p[1] * r); g.stroke(); g.fillStyle = '#cf3a2c'; g.beginPath(); g.arc(x + p[0] * r * .72, y - p[1] * r * .72, r * .2, 0, TAU); g.fill(); g.restore(); };
    line(G, 0, gy, G.w, gy, C.line, 3); const sx = X(m.slide), cx = X(f.x);
    line(G, x0, gy + 9, sx, gy + 9, C.slide, 6); line(G, sx, gy + 9, x0 + w, gy + 9, C.roll, 6);
    if (m.slide / m.span > .2) text(G, 'trượt', (x0 + sx) / 2, gy + 32, { al: 'center' }); text(G, 'lăn đều', (sx + x0 + w) / 2, gy + 32, { al: 'center' });
    const u = m.span > 1.2 ? .5 : m.span > .6 ? .2 : .1; for (let x = 0; x <= m.span + 1e-6; x += u) { line(G, X(x), gy - 1, X(x), gy + 5, C.mute, 1); } text(G, `mỗi vạch ${Math.round(u * 100)} cm`, G.w - 8, gy + 50, { al: 'right', c: C.mute });
    const r = Math.max(6, w / m.span * R); stripe(cx, gy - r, r);
    const bx = clamp(G.w * .3, big + 12, G.w / 2), by = 22 + big; line(G, bx - big * 1.35, by + big, bx + big * 1.35, by + big, C.line, 3); stripe(bx, by, big);
    const vv = hyp(f.vx, f.vz), ks = big * 1.25 / (m.v0 || 1), sl = Math.abs(1 - f.k) > .02 && f.s === 'slide', tx = bx + big * 1.5 + 8;
    arrow(G, bx, by, bx + vv * ks, by, C.dark, 4); const slip = vv * (1 - f.k); if (sl) arrow(G, bx, by + big + 7, bx - slip * ks * .8, by + big + 7, C.slide, 4);
    text(G, vn(vv * KMH) + ' km/h', tx, by - big * .45, { b: 1, z: 17 }); text(G, sl ? 'đang trượt' : f.s === 'rest' ? 'dừng' : 'lăn đều', tx, by - big * .45 + 22, { c: sl ? '#f3a08c' : C.roll, b: 1, z: 15 }); text(G, `mặt bi quay ${vn(vv * f.k * KMH)} km/h`, tx, by - big * .45 + 43, { c: C.mute }); if (sl) text(G, 'mũi tên cam: nỉ kéo', tx, by - big * .45 + 62, { c: C.mute });
  }
  function drawCut(G, m, i) {
    felt(G); const h = m.h, V = view(G, h.x - .19, h.x + .27, h.z - .17, h.z + .16), o = m.F[0][1], gx = V.X(h.x), gy = V.Y(h.z), ox = V.X(o.x), oy = V.Y(o.z), r = V.s * R, k = r * 2.6 / len(h.before), hit = i * m.dt >= h.t;
    line(G, 0, gy, gx, gy, C.mute, 1.5, [6, 5]); const nx = Math.cos(h.line), nz = Math.sin(h.line); line(G, gx - nx * r * 1.6, gy - nz * r * 1.6, gx + nx * r * 7, gy + nz * r * 7, C.obj, 1.5, [6, 5]); if (!m.full) line(G, gx + nz * -r * 1.4, gy + nx * r * 1.4, gx + nz * r * 6, gy - nx * r * 6, C.cut, 1.5, [6, 5]);
    trail(G, V, m, 0, i, C.cue, { a: .5 }); trail(G, V, m, 1, i, C.obj, { a: .7 }); ring(G, gx, gy, r); if (hit) ring(G, ox, oy, r, C.obj);
    ball(G, V, m.F[i][1], 1); ball(G, V, m.F[i][0], 0);
    if (hit) { arrow(G, ox, oy, ox + h.o.x * k, oy + h.o.z * k, C.obj, 4); if (len(h.c) * k > 8) arrow(G, gx, gy, gx + h.c.x * k, gy + h.c.z * k, C.cut, 4); }
    else arrow(G, gx, gy, gx + h.before.x * k, gy + h.before.z * k, C.dark, 4);
    if (m.cut > .1) { arc(G, gx, gy, r * 3.1, 0, h.line, C.ivory); text(G, vn(m.cut / DEG, 0) + '°', gx + r * 3.4 * Math.cos(h.line / 2) + 2, gy + r * 3.4 * Math.sin(h.line / 2) + 5, { b: 1, z: 15 }); }
    text(G, 'đường nối tâm', gx + nx * r * 5 - nz * 22, gy + nz * r * 5 + 22 * nx, { c: '#f4cf74', al: m.full ? 'left' : 'right' }); if (!m.full) text(G, 'bi cái giữ phần này', gx + nz * r * 4.6 + 18, gy - nx * r * 4.6, { c: C.cut });
    text(G, 'bi cái tới', 8, gy - 8, { c: C.mute });
  }
  function drawSpin(G, m, i) {
    felt(G); const cut = Math.round(G.h * .54), h = m.h, half = m.cut > .1, V = view(G, h.x + m.vx[0], h.x + m.vx[1], half ? -.42 : -.2, half ? .2 : .2, [0, 0, G.w, cut]), g = G.g, o = m.F[0][1], r = V.s * R;
    g.save(); g.beginPath(); g.rect(0, 0, G.w, cut); g.clip(); line(G, 0, V.Y(0), G.w, V.Y(0), C.mute, 1, [5, 6]); const gx = V.X(h.x), gy = V.Y(h.z);
    if (half) { const q = r * 14; line(G, gx, gy, gx + Math.sin(h.line) * q, gy - Math.cos(h.line) * q, C.cut, 1.5, [5, 5]); line(G, gx, gy, gx + Math.cos(-30 * DEG) * q * 1.3, gy + Math.sin(-30 * DEG) * q * 1.3, C.roll, 1.5, [5, 5]); }
    trail(G, V, m, 0, i, C.cue, { w: 2.5 }); trail(G, V, m, 1, i, C.obj, { a: .6 }); ring(G, gx, gy, r); if (i * m.dt >= h.t) ring(G, V.X(o.x), V.Y(o.z), r, C.obj);
    if (half) { text(G, 'cú đứng, vuông góc', gx + Math.sin(h.line) * r * 9 - 8, gy - Math.cos(h.line) * r * 11, { al: 'right', c: C.cut }); text(G, '30°', gx + r * 14, gy - r * 7.2, { c: C.roll, b: 1 }); }
    if (m.rail) { const p = m.rail.p, x = V.X(p.x), y = V.Y(p.z), u = Math.cos(m.rail.a) * 900, v = Math.sin(m.rail.a) * 900; if (x > 0 && x < G.w && y > 0 && y < cut) { line(G, x - u, y - v, x + u, y + v, '#8a4a2e', 5); text(G, 'băng', clamp(x + (x > G.w / 2 ? -10 : 10), 4, G.w), cut - 10, { al: x > G.w / 2 ? 'right' : 'left', c: '#e0b59c' }); } else text(G, `băng cách chỗ chạm ${vn(m.run * 100, 0)} cm, ngoài hình`, 8, half ? 19 : cut - 10, { c: '#e0b59c' }); }
    ball(G, V, m.F[i][1], 1); ball(G, V, m.F[i][0], 0); g.restore();
    // xoáy còn lại theo quãng đường: cùng một cú, không có bi cản
    g.fillStyle = C.dark; g.fillRect(0, cut, G.w, G.h - cut); const x0 = G.w > 520 ? 106 : 88, x1 = G.w - 14, y0 = cut + 24, y1 = G.h - 28, X = d => x0 + (x1 - x0) * d / 1.6, Y = k => y1 - (y1 - y0) * (clamp(k, -1.3, 1.3) + 1.3) / 2.6, o2 = { bg: C.dark };
    for (const [k, s] of [[1, 'lăn đều'], [0, 'không xoáy'], [-1, 'xoáy ngược']]) { line(G, x0, Y(k), x1, Y(k), C.line, 1); text(G, s, x0 - 6, Y(k) + 4, Object.assign({ al: 'right', c: C.mute }, o2)); }
    g.strokeStyle = C.ivory; g.lineWidth = 2; g.beginPath(); m.curve.forEach((p, n) => n ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke();
    line(G, X(m.D), y0 - 6, X(m.D), y1, C.obj, 2, [4, 4]); g.fillStyle = C.obj; g.strokeStyle = C.dark; g.beginPath(); g.arc(X(m.D), Y(m.K), 6, 0, TAU); g.fill(); g.stroke();
    text(G, 'chạm bi ở đây', X(m.D), y0 - 9, Object.assign({ al: 'center', c: '#f4cf74' }, o2)); text(G, G.w < 345 ? 'xoáy còn lại dọc đường' : 'xoáy còn lại theo quãng đường', x0, G.h - 9, Object.assign({ c: C.mute }, o2)); text(G, '1,6 m', x1, G.h - 9, Object.assign({ al: 'right', c: C.mute }, o2));
    const f = m.F[i][0]; if (i * m.dt < h.t) { g.fillStyle = C.cue; g.beginPath(); g.arc(X(clamp(f.x, 0, 1.6)), Y(f.k), 5, 0, TAU); g.fill(); }
  }
  function drawRail(G, m, i) {
    felt(G); const t = G.env.table, g = G.g, w = .5 * Math.max(1.15, Math.tan(m.g) * 1.05 + .4), cx = m.hx, V = view(G, cx - w, cx + w, -t.b - .07, -t.b + .56), hx = V.X(m.hx), hy = V.Y(m.z1), ny = V.Y(-t.b);
    g.fillStyle = C.edge; g.fillRect(0, 0, G.w, ny); g.fillStyle = '#1d6457'; g.fillRect(0, Math.max(0, ny - V.s * .05), G.w, Math.min(ny, V.s * .05)); line(G, 0, ny, G.w, ny, C.line, 2);
    line(G, hx, hy, hx, G.h - 8, C.mute, 1.5, [5, 5]); const q = Math.min(G.h * .4, 90); line(G, hx, hy, hx + Math.sin(m.in) * q * 1.6, hy + Math.cos(m.in) * q * 1.6, C.cut, 1.5, [5, 5]);
    if (m.ref !== m) trail(G, V, m.ref, 0, m.ref.F.length - 1, C.mute, { a: .55, dash: [2, 5] }); trail(G, V, m, 0, i, C.cue, { w: 2.5 }); ball(G, V, m.F[i][0], 0);
    arc(G, hx, hy, q * .7, Math.PI / 2, Math.PI / 2 + m.in, C.ivory); arc(G, hx, hy, q * .7, Math.PI / 2, Math.PI / 2 - m.out, C.obj);
    text(G, 'vào ' + vn(m.in / DEG, 0) + '°', hx - 8, G.h - 14, { al: 'right', b: 1, z: 15 }); m.out < -.5 * DEG ? text(G, `bật ngược ${vn(-m.out / DEG, 0)}°`, hx - 8, G.h - 36, { al: 'right', b: 1, z: 15, c: '#f4cf74' }) : text(G, 'ra ' + vn(m.out / DEG, 0) + '°', hx + 8, G.h - 14, { b: 1, z: 15, c: '#f4cf74' }); text(G, 'vạch xanh: nếu là gương', G.w - 6, Math.max(17, ny * .62), { al: 'right', bg: C.edge, c: C.cut });
  }
  function drawCurve(G, m, i) {
    felt(G); const g = G.g, x0 = 24, w = G.w - 44, mx = m.F.reduce((s, f) => Math.max(s, Math.abs(f[0].z)), .03), S = w / 1.45, k = clamp(Math.floor(Math.min(4, (G.h / 2 - 34) / (mx * S))), 1, 4), sk = Math.min(1, (G.h / 2 - 26) / (mx * S)), s = S * sk, cy = G.h / 2, V = { s, X: x => x0 + s * x, Y: z => cy + s * k * z };
    line(G, 0, cy, G.w, cy, C.ivory, 1.5, [8, 6]); const a = m.sq, q = 1.45; line(G, x0, cy, V.X(q), V.Y(-Math.tan(a) * q), C.cut, 1.5, [4, 5]);
    line(G, V.X(1), 24, V.X(1), G.h - 22, C.line, 2); text(G, '1 m', V.X(1), G.h - 8, { al: 'center', c: C.mute }); ring(G, V.X(1), cy, V.s * R, C.obj); trail(G, V, m, 0, i, C.cue, { w: 2.5 }); ball(G, V, m.F[i][0], 0);
    if (m.z1 != null && i * m.dt > .01) { const y = V.Y(m.z1); if (Math.abs(y - cy) > 7) { arrow(G, V.X(1) + 12, cy, V.X(1) + 12, y, C.obj, 2.5); text(G, vn(Math.abs(m.z1) * 100) + ' cm', V.X(1) + 20, (y + cy) / 2 + 5, { b: 1 }); } }
    text(G, 'vạch xanh: nếu bi đi thẳng', 8, G.h - 26, { c: C.cut }); text(G, k > 1 ? `bề ngang phóng to ${k} lần` : 'đúng tỉ lệ', G.w - 6, 19, { al: 'right', c: C.mute }); text(G, 'hướng cơ', 8, cy - 8 * Math.sign(a || 1) * -1 + (a >= 0 ? 10 : -4), { c: C.mute });
  }
  function drawThrow(G, m, i) {
    felt(G); const g = G.g, cut = Math.round(G.h * .64), h = m.h, V = view(G, h.x - .13, h.x + .3, h.z - .1, h.z + .17, [0, 0, G.w, cut]), r = V.s * R, gx = V.X(h.x), gy = V.Y(h.z), o = m.F[0][1], ox = V.X(o.x), oy = V.Y(o.z), Lr = r * 9, d = h.line, a = d + m.thr;
    g.save(); g.beginPath(); g.rect(0, 0, G.w, cut); g.clip(); line(G, gx - Math.cos(d) * r * 1.5, gy - Math.sin(d) * r * 1.5, ox + Math.cos(d) * Lr, oy + Math.sin(d) * Lr, C.cut, 1.5, [6, 5]); line(G, ox, oy, ox + Math.cos(a) * Lr, oy + Math.sin(a) * Lr, C.obj, 2);
    trail(G, V, m, 0, i, C.cue, { a: .5 }); ring(G, gx, gy, r); ball(G, V, m.F[i][1], 1); ball(G, V, m.F[i][0], 0);
    if (Math.abs(m.thr) > .004) { const px = gx + Math.cos(d) * r, py = gy + Math.sin(d) * r, s = Math.sign(m.thr); arrow(G, px + Math.sin(d) * s * r * 1.1, py - Math.cos(d) * s * r * 1.1, px - Math.sin(d) * s * r * 1.1, py + Math.cos(d) * s * r * 1.1, C.slide, 4); }
    text(G, 'vạch xanh: đường nối tâm', G.w - 6, 19, { al: 'right', c: C.cut }); text(G, `lệch ${vn(Math.abs(m.thr) / DEG)}°`, G.w - 6, 39, { al: 'right', b: 1, z: 15 }); g.restore();
    // miệng lỗ góc cách 1 m, đúng tỉ lệ
    g.fillStyle = C.dark; g.fillRect(0, cut, G.w, G.h - cut); const s = Math.min(G.w * .34, 150) / m.half, cx = G.w / 2, top = cut + 28, base = G.h - 12, br = Math.min(s * R, (base - top) / 2), ss = br / R; g.fillStyle = '#0b1412'; g.fillRect(cx - m.half * ss, top - 4, 2 * m.half * ss, base - top + 8);
    g.fillStyle = C.edge; g.fillRect(cx - m.half * ss - 26, top - 4, 26, base - top + 8); g.fillRect(cx + m.half * ss, top - 4, 26, base - top + 8); line(G, cx, top - 6, cx, base + 4, C.cut, 1.5, [5, 5]); ring(G, cx, base - br, br, C.cut); disc(G, cx + m.off * ss, base - br, br, 1);
    text(G, 'miệng lỗ góc cách 1 m', cx, cut + 17, { al: 'center', bg: C.dark, c: C.mute });
  }
  function drawEnergy(G, m, i) {
    const g = G.g, t = G.env.table, wide = G.w > 520 || G.w > 1.7 * G.h, th = wide ? 0 : Math.min(G.h * .56, G.w * (t.b + .1) / (t.a + .1)); g.fillStyle = C.dark; g.fillRect(0, 0, G.w, G.h); const V = tableView(G, t, wide ? [0, 0, G.w * .5, G.h] : [0, 0, G.w, th]); trail(G, V, m, 1, i, C.obj); trail(G, V, m, 0, i, C.cue); ball(G, V, m.F[i][1], 1); ball(G, V, m.F[i][0], 0);
    const S = m.S, Tm = S[S.length - 1][0] || 1, now = i * m.dt, x0 = wide ? G.w * .5 + 68 : 44, x1 = G.w - 12, y0 = th + (wide ? 34 : 28), y1 = G.h - 24, X = q => x0 + (x1 - x0) * q / Tm, Y = v => y0 + (y1 - y0) * v, n = Math.max(1, S.filter(s => s[0] <= now + 1e-6).length), o2 = { bg: C.dark, c: C.mute };
    text(G, 'năng lượng đã mất (phần trống: bi còn giữ)', wide ? G.w * .5 + 16 : x0, th + (wide ? 20 : 18), o2); text(G, '100%', x0 - 6, y1 + 4, Object.assign({ al: 'right' }, o2)); text(G, '0', x0 - 6, y0 + 8, Object.assign({ al: 'right' }, o2));
    g.fillStyle = '#0f3a36'; g.fillRect(x0, y0, x1 - x0, y1 - y0); let lo = S.map(() => 0); // chồng từ trên xuống: phần còn trống là năng lượng bi còn giữ
    EK.forEach((k, j) => { const up = S.map((s, q) => lo[q] + Math.max(0, s[j + 1])); g.fillStyle = EC[k[0]]; g.beginPath(); for (let q = 0; q < n; q++) g.lineTo(X(S[q][0]), Y(lo[q])); for (let q = n - 1; q >= 0; q--) g.lineTo(X(S[q][0]), Y(Math.min(1, up[q]))); g.fill(); g.strokeStyle = C.dark; g.lineWidth = 1.5; g.beginPath(); for (let q = 0; q < n; q++) g.lineTo(X(S[q][0]), Y(Math.min(1, up[q]))); g.stroke(); lo = up; });
    line(G, X(Math.min(now, Tm)), y0, X(Math.min(now, Tm)), y1, C.ivory, 1.5); text(G, vn(Math.min(now, Tm)) + ' giây', X(Math.min(now, Tm)), G.h - 8, { al: 'center', bg: C.dark });
  }

  // ============================== trang ==============================
  T.setHost = f => { host = f; };
  T.valsOf = id => T.vals[id] || (T.vals[id] = T.defaults(T.get(id)));
  T.listHtml = ball => `<p class="thlead">Mỗi bài là một hình chạy bằng chính vật lý của game. Kéo thanh trượt để đổi và xem ngay kết quả. Cột “Theo công thức” là kết quả của công thức đơn giản, bỏ qua băng và các ma sát phụ.</p><div class="thlist">${L.map((l, i) => `<button class="mi" data-act="lesson" data-arg="${l.id}">${ball(i + 1)}<span>${l.name}<small>${l.q}</small></span></button>`).join('')}</div>`;
  const symHtml = (s, e) => `<dl class="thsym">${s(e).map(x => `<dt><i>${x[0]}</i></dt><dd>${x[1]}.</dd>`).join('')}</dl>`;
  T.lessonHtml = function (id, H) {
    const l = T.get(id), v = T.valsOf(id), e = envOf(); e.pr = T.params(e);
    const row = c => `<div class="thc"><label for="th-${c.k}">${c.label}</label><output id="tho-${c.k}" for="th-${c.k}">${c.fmt(v[c.k])}</output><input type="range" id="th-${c.k}" data-k="t.${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${v[c.k]}" aria-valuetext="${c.fmt(v[c.k])}"></div>`;
    return `<div class="thl"><div class="thfig"><canvas id="thcv" role="img"></canvas><div class="thbar"><button class="btn sq" id="thplay" data-act="thPlay"></button><p id="thsay"></p></div></div>
      <div class="thside">${l.ctl.map(row).join('')}${l.opt ? `<div class="thopt"><span>${l.opt.label}</span>${H.seg('t.' + l.opt.k, l.opt.list, v[l.opt.k])}</div>` : ''}<div id="thnum"></div></div>
      <div class="thtxt"><p>${l.text}</p><p class="thtip"><b>Khi chơi</b> ${l.tip}</p><details><summary>Công thức</summary>${l.eq.map(q => `<div class="theq"><span>${q[0]}</span><p>${q[1]}</p></div>`).join('')}${symHtml(l.sym, e)}</details><p class="mute thsrc">${l.seen} Hình tính với ${B.Physics.CLOTHS[e.cloth].name.toLowerCase()}${e.cueName ? ', ' + e.cueName : ''}, giống Bàn tự do.</p></div></div>`;
  };
  T.footHtml = id => { const i = L.findIndex(l => l.id === id), a = L[i - 1], b = L[i + 1]; return `<button class="btn pri" id="thtry" data-act="thTry">Thử trên bàn</button>${T.from ? '<button class="btn" id="thback" data-act="thBack">' + (T.from === 'free' ? 'Về bàn tự do' : T.from === 'drill' ? 'Về bài tập' : 'Về ván đang dở') + '</button>' : ''}<span class="thnav"><button class="btn sq" data-act="lesson" data-arg="${a ? a.id : ''}" id="thprev" aria-label="Bài trước${a ? ': ' + a.name : ''}" ${a ? '' : 'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button class="btn sq" data-act="lesson" data-arg="${b ? b.id : ''}" id="thnext" aria-label="Bài sau${b ? ': ' + b.name : ''}" ${b ? '' : 'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></span>`; };
  function numsHtml(N) {
    const ok = n => n.game != null, dif = n => ok(n) && n.ideal != null && vn(n.game, n.d) !== vn(n.ideal, n.d), why = [...new Set(N.filter(n => dif(n) && n.why).map(n => n.why))];
    return `<table class="thn"><thead><tr><th></th><th>Trong game</th><th>Theo công thức</th></tr></thead><tbody>${N.map(n => `<tr><th scope="row">${n.key ? `<i style="background:${EC[n.key]}"></i>` : ''}${n.label}</th><td>${ok(n) ? vn(n.game, n.d) + (n.unit === '°' || n.unit === '%' ? n.unit : ' ' + n.unit) + (n.gnote ? `<small>${n.gnote}</small>` : '') : 'không tới'}</td><td>${n.ideal == null ? '' : vn(n.ideal, n.d) + (n.unit === '°' || n.unit === '%' ? n.unit : ' ' + n.unit) + (n.idl ? `<small>${n.idl}</small>` : '')}</td></tr>`).join('')}</tbody></table>${why.map(w => `<p class="thwhy">${w}</p>`).join('')}`.replace(/<thead>.*<\/thead>/, h => N.some(n => n.ideal != null) ? h : '');
  }

  // Hình chỉ chạy khi trang đang mở và khung vẽ nằm trong tầm nhìn; giảm chuyển động thì đứng ở khung cuối, bấm nút mới chạy.
  let A = null;
  const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>', STOP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
  T.unmount = () => { if (!A) return; cancelAnimationFrame(A.raf); A.io.disconnect(); A.ro.disconnect(); document.removeEventListener('visibilitychange', A.vis); A = null; };
  T.mount = function (id) {
    T.unmount(); const cv = document.getElementById('thcv'), l = T.get(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (!cv) return;
    A = { id, l, cv, g: cv.getContext('2d'), t: 0, last: 0, hold: 0, play: !calm, calm, seen: false, raf: 0, dirty: true, ticks: 0, env: envOf() };
    const kick = () => { if (A && !A.raf && A.seen && !document.hidden) { A.last = 0; A.raf = requestAnimationFrame(tick); } }; A.kick = kick; A.vis = kick;
    A.io = new IntersectionObserver(e => { if (!A) return; A.seen = e[e.length - 1].isIntersecting; kick(); }); A.io.observe(cv); A.ro = new ResizeObserver(() => { size(); draw(); }); A.ro.observe(cv.parentNode); document.addEventListener('visibilitychange', A.vis);
    size(); compute(); if (calm) A.t = A.m.T; draw(); btn();
  };
  function size() { if (!A) return; const b = A.cv.parentNode.clientWidth, low = innerHeight < 521, mh = innerHeight * (low ? .56 : innerWidth > 900 ? .43 : .5), h = Math.round(Math.min(b * A.l.asp, mh, 430)), k = Math.min(2.5, devicePixelRatio || 1); A.w = b; A.h = Math.max(150, h); A.cv.style.height = A.h + 'px'; const W = Math.round(b * k), H = Math.round(A.h * k); if (A.cv.width !== W || A.cv.height !== H) { A.cv.width = W; A.cv.height = H; } A.k = k; }
  function compute() {
    const m = A.l.model(Object.assign({}, T.valsOf(A.id)), A.env); if (!m) return; A.m = m; A.dirty = false; A.rate = Math.max(A.l.rate || 1, m.T / 9); // cú dài thì tua để không quá 9 giây
    document.getElementById('thsay').textContent = m.say; document.getElementById('thnum').innerHTML = numsHtml(m.nums); A.cv.setAttribute('aria-label', `Hình động ${A.l.name}. ${m.say}`);
  }
  function draw() { if (!A || !A.m) return; A.g.setTransform(A.k, 0, 0, A.k, 0, 0); const G = { g: A.g, w: A.w, h: A.h, env: A.env }; A.l.draw(G, A.m, clamp(Math.floor(A.t / A.m.dt + 1e-6), 0, A.m.F.length - 1)); }
  function btn() { const b = document.getElementById('thplay'); if (b) { b.innerHTML = A.play ? STOP : PLAY; b.setAttribute('aria-label', A.play ? 'Dừng hình' : 'Chạy hình'); } }
  function tick(now) {
    A.raf = 0; if (document.hidden || !A.seen) return; const dt = A.last ? Math.min(.05, (now - A.last) / 1000) : 0; A.last = now; A.ticks++;
    if (A.dirty) { compute(); A.t = A.play ? 0 : A.m.T; A.hold = 0; }
    if (A.play) { if (A.t < A.m.T) A.t = Math.min(A.m.T, A.t + dt * A.rate); else if ((A.hold += dt) > 1.6) { A.hold = 0; if (A.calm) { A.play = false; btn(); } else A.t = 0; } }
    draw(); if (A.play || A.dirty) A.raf = requestAnimationFrame(tick);
  }
  T.set = function (k, val) { if (!A) return; const c = A.l.ctl.find(q => q.k === k), v = T.valsOf(A.id); v[k] = +val; if (c) { const s = c.fmt(+val), i = document.getElementById('th-' + k); document.getElementById('tho-' + k).textContent = s; i.setAttribute('aria-valuetext', s); } A.dirty = true; if (!A.seen || document.hidden) { compute(); A.t = A.play ? 0 : A.m.T; draw(); } else A.kick(); };
  T.toggle = () => { if (!A) return; A.play = !A.play; if (A.play && A.t >= A.m.T) A.t = 0; btn(); A.kick(); };
  T.go = id => { const m = T.get(id).model(Object.assign({}, T.valsOf(id)), envOf()); return m && m.go; };
  T.peek = () => A && { id: A.id, t: A.t, T: A.m.T, play: A.play, ticks: A.ticks, seen: A.seen, nums: A.m.nums, say: A.m.say };
})(globalThis.Bida = globalThis.Bida || {});
