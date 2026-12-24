// node test/drills.test.js          : xác nhận mọi bài đạt >= 2 sao bằng vật lý thật, với nhiều cây cơ.
// node test/drills.test.js --tune [id...] : tìm lại cú mẫu và ghi vào js/drills.js (chạy lại khi đổi hằng số vật lý).
'use strict';
for (const f of ['table', 'physics', 'rules', 'career', 'ai', 'drills']) require('../js/' + f + '.js');
const assert = require('assert'), fs = require('fs'), path = require('path'), B = globalThis.Bida, D = B.Drills;
let sd = 12345; const rnd = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647; }, g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2832 * rnd());
const spec = id => { const c = B.Career.cueOf(id); return { mass: c.mass, squirt: c.squirt, tipFriction: c.tipFriction, eff: c.eff }; };
const cuesFor = d => d.cue ? [D.CUE[d.cue]] : [undefined, spec('quan'), spec('ghep'), spec('rong')];
// Nâng cán tới mức không cắt thành bàn (cùng công thức với scene.clearElev), như khi người chơi tự kéo lực
const lift = (w0, s) => { s.elev = Math.max(s.elev, Math.ceil(B.AI.minElev(w0, s.dir, s.b, s.a) * 1000) / 1000); return s; };
const worldOf = d => { const w = B.Physics.createWorld({ table: B.Table.make(d.table), cloth: d.table.cloth }); w.setBalls(d.balls); return w; };
// Bài massé: đường bi cái nhìn từ trên phải vòng quanh bi 2 chứ không bay qua đầu nó
function curved(d, w0, s, cue) {
  const w = w0.clone(), o = w.getBall(2).pos, x = o.x, z = o.z; w.strike(Object.assign({}, s, { cue }));
  for (let i = 0; i < 1200 && w.isMoving(); i++) { w.step(1 / 240); if (Math.hypot(w.getBall(0).pos.x - x, w.getBall(0).pos.z - z) < 2 * w.table.R - 1e-4) return false; if (w.events.some(e => e.type === 'ball')) break; }
  return true;
}
function run(d, w0, s, cue) { const w = w0.clone(); w.strike(Object.assign({}, s, { cue })); const ev = w.simulate(25), r = d.check(w, ev); r.w = w; if (d.group === 'Massé' && r.stars > 1 && !curved(d, w0, s, cue)) { r.stars = 1; r.text = '(bay qua đầu bi cản)'; } return r; }

function fitness(d, w0, s, deep) {
  let f = 0, lo = 3, n = 0; const cs = cuesFor(d);
  for (const c of cs) { const r = run(d, w0, s, c); lo = Math.min(lo, r.stars); f += r.stars; n++;
    if (d.target && d.target.x !== undefined && r.stars) f -= Math.min(1, Math.hypot(r.w.getBall(0).pos.x - d.target.x, r.w.getBall(0).pos.z - d.target.z)); if (lo === 0 && !deep) return -1; }
  let v = f / n + lo;
  if (deep) { let t = 0; const m = 9; for (let i = 0; i < m; i++) t += run(d, w0, { dir: s.dir + [0, 1, -1][i % 3] * 0.0012, elev: s.elev, speed: s.speed * (1 + [0, 1, -1][(i / 3) % 3 | 0] * 0.03), a: s.a, b: s.b }, cs[i % cs.length]).stars; v += 1.5 * t / m; }
  return v;
}
function tune(d) {
  const w0 = worldOf(d), c0 = d.balls[0], T = w0.table, o = d.balls.find(b => b.id === 1), k = d.wide;
  let mid = 0, wd = 0.02; const pid = { 'vitri-1': 2 }[d.id] || 3;
  if (o) { const p = T.pockets[pid], u = Math.atan2(p.aimZ - o.z, p.aimX - o.x); mid = Math.atan2(o.z - 2 * T.R * Math.sin(u) - c0.z, o.x - 2 * T.R * Math.cos(u) - c0.x); }
  if (k) mid = Math.atan2(o.z - c0.z, o.x - c0.x);
  if (k) wd = { kick: Math.PI, bank: 0.5, swerve: 0.35, masse: 0.9, jump: 0.02, combo: 0.12, carom: 0.12, break: 0.03 }[k];
  const span = { lo: [k === 'jump' ? 0.45 : k === 'masse' ? 0.85 : k === 'swerve' ? 0.3 : 0.02, k === 'break' ? 6 : 0.8, -0.45, -0.45], hi: [k === 'jump' ? 1.0 : k === 'masse' ? 1.2 : k === 'swerve' ? 0.7 : 0.02, k === 'break' ? 11 : k === 'jump' ? 6 : 4, 0.45, 0.45] };
  if (!k) { span.lo[2] = d.aSign > 0 ? 0.3 : d.aSign < 0 ? -0.45 : d.group === 'Đi vị trí' ? -0.35 : 0; span.hi[2] = d.aSign > 0 ? 0.45 : d.aSign < 0 ? -0.3 : d.group === 'Đi vị trí' ? 0.35 : 0; }
  if (d.group === 'Cule') span.lo[3] = 0.2; if (d.group === 'Trô') span.hi[3] = -0.2; if (d.id === 'lay-de') { span.lo[2] = span.hi[2] = 0; span.lo[3] = -0.05; span.hi[3] = 0.1; }
  if (k === 'jump') { span.lo[2] = span.hi[2] = 0; span.lo[3] = -0.05; span.hi[3] = 0.2; } if (k === 'break') { span.lo[2] = span.hi[2] = 0; span.lo[3] = -0.2; span.hi[3] = 0.2; }
  if (k === 'combo' || k === 'bank' || d.id === 'kick-1') { span.lo[2] = span.hi[2] = 0; } if (k === 'kick') { span.lo[3] = 0; span.hi[3] = 0.25; } if (d.id === 'kick-3') { span.lo[2] = -0.2; span.hi[2] = 0.2; span.lo[3] = 0.12; } if (d.id === 'cat-mong') span.hi[1] = 2.1; if (d.id === 'vitri-2') span.hi[1] = 2.8; // lời dặn: lực vừa phải, chạy băng tự nhiên
  const X = { 'stun-goc': [3, -0.45, -0.1], 'cule-dai': [3, 0.38, 0.48], 'tro-ngan': [3, -0.45, -0.3], 'tro-dai': [3, -0.47, -0.4], luon: [0, 0.3, 0.6], masse: [0, 1.0, 1.25], 'nhay-gan': [0, 0.70, 0.95], 'nhay-xa': [0, 0.70, 0.90], combo: [3, -0.12, 0.12], 'vitri-2': [2, 0.15, 0.4], 'pha-9': [1, 6, 8.3], 'pha-8': [1, 6, 8.3] }[d.id];
  if (X) { span.lo[X[0]] = X[1]; span.hi[X[0]] = X[2]; } // giữ cú mẫu đúng với lời dặn của bài
  const lim = s => { const h = Math.hypot(s.a, s.b); if (h > 0.48) { s.a *= 0.48 / h; s.b *= 0.48 / h; } return s; };
  const U = i => span.lo[i] + (span.hi[i] - span.lo[i]) * rnd(), cl = (v, i) => Math.min(span.hi[i], Math.max(span.lo[i], v));
  let pool = []; const add = (s, deep) => { s = lift(w0, lim(s)); const f = fitness(d, w0, s, deep); pool.push({ s, f }); };
  const t0 = Date.now(), T1 = k ? 15000 : 7000;
  while (Date.now() - t0 < T1) add({ dir: mid + (rnd() * 2 - 1) * wd, elev: U(0), speed: U(1), a: U(2), b: U(3) });
  pool.sort((a, b) => b.f - a.f); pool = pool.slice(0, 12).map(p => ({ s: p.s, f: fitness(d, w0, p.s, true) }));
  for (let r = 0; r < 9; r++) { const e = Math.pow(0.7, r), top = pool.slice();
    for (const p of top) for (let i = 0; i < 6; i++) add({ dir: p.s.dir + g() * 0.01 * e * (k === 'kick' ? 3 : 1), elev: cl(p.s.elev + g() * 0.08 * e, 0), speed: cl(p.s.speed * (1 + g() * 0.12 * e), 1), a: cl(p.s.a + g() * 0.08 * e, 2), b: cl(p.s.b + g() * 0.08 * e, 3) }, true);
    pool.sort((a, b) => b.f - a.f); pool = pool.slice(0, 12); }
  // làm tròn rồi chấm lại, lấy bộ số tốt nhất SAU khi làm tròn
  const rounded = pool.map(p => lift(w0, { dir: +Math.atan2(Math.sin(p.s.dir), Math.cos(p.s.dir)).toFixed(4), elev: +p.s.elev.toFixed(3), speed: +p.s.speed.toFixed(2), a: +p.s.a.toFixed(2), b: +p.s.b.toFixed(2) }));
  const s = rounded.map(q => ({ q, f: fitness(d, w0, q, true) })).sort((a, b) => b.f - a.f)[0].q;
  return [s.dir, s.elev, s.speed, s.a, s.b];
}

const arg = process.argv.indexOf('--tune');
if (arg > 0) {
  const only = process.argv.slice(arg + 1), file = path.join(__dirname, '../js/drills.js');
  for (const d of D.LIST) if (!only.length || only.includes(d.id)) {
    const v = tune(d), s = { dir: v[0], elev: v[1], speed: v[2], a: v[3], b: v[4] }, w = worldOf(d); console.log(d.id, JSON.stringify(v), cuesFor(d).map(c => run(d, w, s, c).stars).join(''));
    // chỉ thay đúng dòng của bài này trên bản mới nhất của file, nên dò song song nhiều bài được
    const src = fs.readFileSync(file, 'utf8'), out = src.replace(new RegExp("(    '" + d.id + "': )\\[[^\\]]*\\]"), (m, k) => k + '[' + v.join(', ') + ']'); assert(src.includes("'" + d.id + "': ["), 'chưa có dòng cú mẫu cho ' + d.id); fs.writeFileSync(file, out);
  }
  return;
}

assert(D.LIST.length >= 16); assert.equal(new Set(D.LIST.map(d => d.id)).size, D.LIST.length);
for (const gr of ['Cule', 'Trô', 'Stun', 'Áp phê', 'Băng', 'Massé', 'Nhảy bi', 'Combo', 'Phá bi', 'Đi vị trí']) assert(D.LIST.some(d => d.group === gr), gr);
let bad = 0;
for (const d of D.LIST) {
  for (const k of ['id', 'group', 'name', 'desc', 'tip', 'check', 'suggest']) assert(d[k], d.id + ' thiếu ' + k);
  if (d.group === 'Nhảy bi') assert(d.suggest.elev >= 0.698, d.id + ': tip dặn từ 40 độ');
  if (d.cue) for (const k in D.CUE[d.cue]) assert.equal(D.CUE[d.cue][k], B.Career.cueOf(d.cue)[k], 'cơ mẫu lệch career.js');
  const w0 = worldOf(d); for (const b of d.balls) { const w = w0.clone(); assert(w.canPlace(b.id, b.x, b.z) || d.group === 'Phá bi', d.id + ' bi ' + b.id + ' đặt sai chỗ'); }
  assert(d.suggest.elev >= B.AI.minElev(w0, d.suggest.dir, d.suggest.b, d.suggest.a) - 1e-3, d.id + ': cán cơ cắt thành bàn');
  assert(d.suggest.speed <= (d.cue ? B.Career.cueOf(d.cue) : B.Career.cueOf('quan')).maxSpeed, d.id + ': quá sức cơ');
  const rs = cuesFor(d).map(c => run(d, w0, d.suggest, c)), st = rs.map(r => r.stars);
  // bước 1/60 s như trong game phải cho cùng kết quả
  const w = w0.clone(); w.strike(Object.assign({}, d.suggest)); for (let i = 0; i < 1800 && w.isMoving(); i++) w.step(1 / 60);
  const live = d.check(w, w.drainEvents()); let avg = 0; const N = 20;
  for (let i = 0; i < N; i++) avg += run(d, w0, Object.assign({}, d.suggest, { dir: d.suggest.dir + g() * 0.0015, speed: d.suggest.speed * (1 + g() * 0.03) }), cuesFor(d)[0]).stars / N;
  const idle = w0.clone(), z = d.check(idle, []); assert.equal(z.stars, 0, d.id + ' chưa đánh đã có sao'); assert(typeof z.text === 'string' && z.text);
  const ok = Math.min(...st, live.stars) >= 2 && live.ok; if (!ok) bad++;
  console.log((ok ? 'đạt ' : 'HỎNG') + ' ' + d.id.padEnd(13) + ' sao theo cơ: ' + st.join(' ') + ' | bước 1/60: ' + live.stars + ' | có rung tay: ' + avg.toFixed(1) + ' | ' + rs[0].text);
}
assert.equal(bad, 0, bad + ' bài chưa đạt'); console.log('drills: ' + D.LIST.length + ' bài đạt');
