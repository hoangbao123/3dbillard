// Kiểm thử vật lý: node test/physics.test.js
'use strict';
require('../js/table.js'); require('../js/physics.js');
const B = globalThis.Bida, Ph = B.Physics, T = B.Table.make({ size: '9ft', pocket: 'standard' }), R = T.R, DEG = 180 / Math.PI;
let fail = 0, count = 0;
const ok = (name, cond, info) => { count++; if (!cond) fail++; console.log((cond ? '  ok   ' : '  SAI  ') + name + (info !== undefined ? '  [' + info + ']' : '')); };
const near = (name, v, lo, hi, d = 2) => ok(name, v >= lo && v <= hi, v.toFixed(d) + ' trong ' + lo + '..' + hi);
const head = s => console.log('\n' + s);
const mk = (balls, o) => { const w = Ph.createWorld(Object.assign({ table: T, cloth: 'fast' }, o)); w.setBalls(balls); return w; };
const sp = b => Math.hypot(b.vel.x, b.vel.z);
const ang = b => Math.atan2(b.vel.z, b.vel.x) * DEG;
const wrap = a => { a %= 360; return a > 180 ? a - 360 : a < -180 ? a + 360 : a; };
// bàn ảo rất rộng để đo riêng va chạm bi, không vướng băng
const BIG = Object.assign({}, T, { a: 50, b: 50, segments: [], cushions: [], pockets: [] });
const big = balls => mk(balls, { table: BIG });
const run = (w, t) => { for (let i = 0; i < Math.round(t * 240); i++) w.step(1 / 240); return w; };
function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function rack(n, seed) { // 15 = tam giác, 9 = kim cương
  const r = rng(seed), out = [{ id: 0, x: -0.75, z: 0.12 }], d = 2 * R + 2.5e-5;
  const rows = n === 15 ? [1, 2, 3, 4, 5] : [1, 2, 3, 2, 1]; let id = 1;
  rows.forEach((k, i) => { for (let j = 0; j < k; j++) out.push({ id: id++, x: T.footX + i * d * Math.sqrt(3) / 2 + (r() - .5) * 1.2e-5, z: (j - (k - 1) / 2) * d + (r() - .5) * 1.2e-5 }); });
  return out;
}
function overlap(w) { let m = 0; const a = w.balls.filter(b => b.state !== 'pocketed' && b.state !== 'off'); for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) m = Math.max(m, 2 * R - Math.hypot(a[i].pos.x - a[j].pos.x, a[i].pos.y - a[j].pos.y, a[i].pos.z - a[j].pos.z)); return m; }
const finite = w => w.balls.every(b => [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.w.x, b.w.y, b.w.z, b.q.x, b.q.y, b.q.z, b.q.w].every(Number.isFinite));

head('1. Trượt, lăn, đứng');
{
  const w = big([{ id: 0, x: 0, z: 0 }]), b = w.getBall(0); b.vel.x = 2;
  let t = 0; while (b.state !== 'roll' && t < 3) { w.step(1 / 1000); t += 1 / 1000; }
  near('bi trượt 2 m/s khi hết trượt còn 5/7 v', sp(b) / 2, 5 / 7 - .003, 5 / 7 + .003, 4);
  near('thời gian trượt = 2v/(7 mu g)', t, 4 / (7 * .2 * 9.81) - .004, 4 / (7 * .2 * 9.81) + .004, 4);
  ok('lăn theo +x thì w.z < 0', Math.abs(b.w.z + b.vel.x / R) < 1e-6);
  w.simulate(60); ok('cuối cùng đứng yên', b.state === 'rest' && !w.isMoving());
  const c = big([{ id: 0, x: 0, z: 0 }]); c.getBall(0).w.y = 50; let n = 0; while (c.isMoving() && n < 3000) { c.step(.01); n++; }
  near('xoáy đứng 50 rad/s tắt sau (s)', n * .01, 3.5, 7);
}

head('2. Đầu cơ');
{
  const w = big([{ id: 0, x: 0, z: 0 }]);
  let r = w.strike({ dir: 0, elev: 0, speed: 3, a: 0, b: 0 }); near('tốc độ bi / tốc độ cơ khi đánh tâm', r.ballSpeed / 3, 1.25, 1.5);
  w.setBalls([{ id: 0, x: 0, z: 0 }]); w.strike({ dir: 0, elev: 0, speed: 3, a: 0, b: 0.4 }); const b = w.getBall(0);
  near('chạm 0.4R phía trên: lăn ngay (R w / v)', -b.w.z * R / b.vel.x, .99, 1.01, 3);
  w.setBalls([{ id: 0, x: 0, z: 0 }]); w.strike({ dir: 0, elev: 0, speed: 3, a: 0, b: -0.4 }); ok('b < 0: xoáy ngược', w.getBall(0).w.z > 0);
  w.setBalls([{ id: 0, x: 0, z: 0 }]); r = w.strike({ dir: 0, elev: 0, speed: 3, a: 0.5, b: 0 }); const c = w.getBall(0);
  ok('a > 0: w.y > 0, squirt sang trái', c.w.y > 0 && c.vel.z < 0); near('squirt tại 0.5R (độ)', -ang(c), 1.5, 2.5);
  const miss = (a, b, chalk) => { let k = 0; for (let s = 0; s < 200; s++) { w.setBalls([{ id: 0, x: 0, z: 0 }]); if (w.strike({ dir: 0, elev: .05, speed: 3, a, b, chalk, seed: s }).miscue) k++; } return k / 200; };
  ok('0.5R, lơ tốt: không trượt cơ', miss(.35, -.355, 1) === 0); near('0.56R, lơ tốt: đôi khi trượt', miss(0, .56, 1), .1, .95);
  ok('0.6R: luôn trượt', miss(0, -.6, 1) === 1); near('0.48R, không lơ: hay trượt', miss(0, -.48, 0), .8, 1);
  w.setBalls([{ id: 0, x: 0, z: 0 }]); const mc = w.strike({ dir: 0, elev: .05, speed: 3, a: .6, b: 0, seed: 3 }); ok('trượt cơ: yếu và lệch trái', mc.miscue && mc.ballSpeed < 2.2 && w.getBall(0).vel.z < -.1, mc.ballSpeed.toFixed(2) + ' m/s ' + ang(w.getBall(0)).toFixed(0) + ' độ');
}

// Bi cái chạm bi 1 với góc cắt cut (độ), vận tốc v, xoáy lăn/stun/lùi: spin = R w / v
function collide(cutDeg, v, spin, side, after) {
  const c = cutDeg / DEG, w = big([{ id: 0, x: 0, z: 0 }, { id: 1, x: (2 * R + 1e-7) * Math.cos(c), z: (2 * R + 1e-7) * Math.sin(c) }]);
  const b = w.getBall(0); b.vel.x = v; b.w.z = -spin * v / R; b.w.y = (side || 0) * v / R;
  run(w, after || .004); return w;
}
head('3. Bi - bi');
{
  let w = collide(30, 3, 0); let a = w.getBall(0), o = w.getBall(1);
  near('stun cắt 30: hai bi tách nhau (độ)', Math.abs(wrap(ang(o) - ang(a))), 85, 91.5, 1);
  for (const [cut, lo, hi] of [[30, 31, 36], [14.5, 24, 31], [48.6, 25, 31]]) { w = collide(cut, 3, 1, 0, 1.0); near('bi cái lăn, cắt ' + cut + ' độ: lệch cuối (quy tắc 30)', Math.abs(ang(w.getBall(0))), lo, hi, 1); }
  w = collide(30, 3, -1, 0, 1.0); near('trô cắt 30: bi cái lùi quá 90 độ', Math.abs(ang(w.getBall(0))), 95, 160, 1);
  w = collide(0, 3, 0); near('đối đầu stun: bi mục tiêu nhận (1+e)/2', sp(w.getBall(1)) / 3, .955, .98, 3);
  const thr = (cut, v, spin, side) => { const w = collide(cut, v, spin, side); return cut - ang(w.getBall(1)); }; // + = lệch theo chiều đi tới của bi cái
  const slow = thr(30, .8, 0), fast = thr(30, 6, 0), roll = thr(30, .8, 1);
  near('throw cắt 30 chậm, stun (độ)', slow, 3.5, 6); near('throw nhanh', fast, .3, 3.2); ok('nhanh ít throw hơn, lăn ít hơn stun', fast < slow - 1.5 && roll < slow, roll.toFixed(2));
  w = collide(0, 1, 0, .5); near('áp phê phải đánh thẳng: bi mục tiêu bị ném sang TRÁI (z<0)', ang(w.getBall(1)), -6, -1.5);
  ok('truyền xoáy ngược chiều', w.getBall(1).w.y < 0 && w.getBall(0).w.y > 0, w.getBall(1).w.y.toFixed(1) + ' / ' + w.getBall(0).w.y.toFixed(1));
  // bi 1 bên phải (z>0): cắt bi 1 sang phải, outside english = áp phê trái (a<0, w.y<0)
  ok('áp phê ngoài khử throw, áp phê trong giữ/tăng', Math.abs(thr(30, 1.5, 0, -.5)) < .8 && thr(30, 1.5, 0, .3) > 1.5, thr(30, 1.5, 0, -.5).toFixed(2) + ' / ' + thr(30, 1.5, 0, .3).toFixed(2));
}

head('4. Trô, cule theo khoảng cách (đối đầu, cách 0.5 m, nỉ nhanh)');
{
  const go = (b, v, elev = .06) => { const w = big([{ id: 0, x: 0, z: 0 }, { id: 1, x: .5 + 2 * R, z: 0 }]); w.strike({ dir: 0, elev, speed: v, a: 0, b }); w.simulate(60); return w.getBall(0).pos.x - .5; };
  const d1 = go(-.45, 2), d2 = go(-.45, 3.5), f1 = go(.4, 2), f2 = go(.4, 3.5), st = go(-.12, 3);
  near('trô nhẹ, mất xoáy dọc đường (m)', -d1, .02, .6); near('trô mạnh kéo về (m)', -d2, 1.2, 4.5); ok('trô: bi cái lùi', d1 < 0 && d2 < d1);
  // lý thuyết: v = 2/7 v0 + phần dư, s = v^2 / (2 mu_r g)
  near('cule vừa (m, bàn vô hạn)', f1, 1.5, 2.6); near('cule mạnh (m, bàn vô hạn)', f2, 4.5, 8); near('stun gần như đứng (m)', Math.abs(st), 0, .3);
}

head('5. Băng');
{
  const hitRail = (vx, vz, wy, roll) => { const w = mk([{ id: 0, x: .3, z: T.b - R - .02 }]), b = w.getBall(0); b.vel.x = vx; b.vel.z = vz; b.w.y = wy; if (roll) { b.w.x = vz / R; b.w.z = -vx / R; } run(w, .02 / vz + .02); return w; };
  const out = b => Math.atan2(b.vel.x, -b.vel.z) * DEG, k = 1.5 * Math.SQRT1_2;
  const late = wy => { const w = hitRail(k, k, wy, true); run(w, .35); return out(w.getBall(0)); };
  // đi +x tới băng +z: thuận = xoáy đẩy bi đi tiếp +x = w.y < 0 (áp phê trái)
  const nat = late(0), run1 = late(-.5 * 1.5 / R), rev = late(.5 * 1.5 / R);
  near('45 độ lăn không áp phê, ra (độ, từ pháp tuyến)', nat, 44, 55, 1); ok('thuận mở góc, nghịch khép góc', run1 > nat + 3 && rev < nat - 2, 'thuận ' + run1.toFixed(1) + ' nghịch ' + rev.toFixed(1));
  const s1 = sp(hitRail(k, k, -.5 * 1.5 / R, true).getBall(0)), s2 = sp(hitRail(k, k, .5 * 1.5 / R, true).getBall(0)); ok('thuận chạy nhanh hơn nghịch', s1 > s2 + .1, s1.toFixed(2) + ' / ' + s2.toFixed(2));
  near('vuông góc 2 m/s: tỉ lệ nảy', -hitRail(0, 2, 0, true).getBall(0).vel.z / 2, .65, .9);
  const w = mk([{ id: 0, x: .8, z: 0 }]); w.strike({ dir: 0, elev: .05, speed: 1.5, a: .5, b: 0 }); run(w, .6); const b = w.getBall(0);
  ok('áp phê PHẢI đập băng vuông góc: bật lệch PHẢI người đánh (z>0)', b.vel.x < 0 && b.vel.z > 0); near('  góc bật áp phê tối đa', Math.atan2(b.vel.z, -b.vel.x) * DEG, 20, 45, 1);
  const lap = v => { const w = mk([{ id: 0, x: -1.2, z: 0 }]); let L = 0, p = -1.2; w.strike({ dir: 0, elev: .05, speed: v, a: 0, b: 0 }); while (w.isMoving()) { w.step(1 / 60); L += Math.abs(w.getBall(0).pos.x - p); p = w.getBall(0).pos.x; } return L / (2 * T.a); };
  near('cơ 6 m/s: số lượt dọc bàn', lap(6), 3.8, 5.5); near('cơ 2 m/s', lap(2), 1.8, 3);
}

head('5b. Mốc so với bàn thật (nguồn là ƯỚC LƯỢNG: tốc độ/lượt theo Jewett, tỉ số quãng theo Alciatore; không phải số đo chính xác)');
{
  const L1 = 2 * (T.a - R); // một lượt: tâm bi đi từ băng này tới băng kia
  const roll = (v, cloth) => { const w = mk([{ id: 0, x: -1.2, z: .3 }], { cloth }), b = w.getBall(0); b.vel.x = v; b.w.z = -v / R; w.isMoving(); return w; };
  const dist = w => { let L = 0, p = w.S[0]; w.simulate(60, { until: q => { L += Math.abs(q.S[0] - p); p = q.S[0]; } }); return L / L1; };
  const need = (n, cloth) => { let lo = .1, hi = 14; for (let i = 0; i < 13; i++) { const v = (lo + hi) / 2; if (dist(roll(v, cloth)) < n) lo = v; else hi = v; } return lo / .44704; };
  [1.36, 2.86, 5.39, 9.89, 20].forEach((q, i) => { const e = i < 4 ? .08 : .1; near(`nỉ nhanh, tốc độ lăn để chạy ${i + 1} lượt (mph; ước lượng ${q})`, need(i + 1, 'fast'), q * (1 - e), q * (1 + e)); });
  const m = need(3, 'medium'), s = need(3, 'slow'), f = need(3, 'fast'); ok('3 lượt: nỉ nhanh < vừa < chậm, chậm không quá 1.5 lần nhanh', f < m && m < s && s < 1.5 * f, [f, m, s].map(x => x.toFixed(2)).join(' / '));
  const hard = mk([{ id: 0, x: -.635, z: .3 }]), k = 18 * .44704 / hard.strike({ dir: 0, elev: 0, speed: 1, a: 0, b: 0 }).ballSpeed;
  hard.setBalls([{ id: 0, x: -.635, z: .3 }]); hard.strike({ dir: 0, elev: 0, speed: k, a: 0, b: 0 }); near('bi cái 18 mph dọc bàn: số lượt', dist(hard), 4, 4.8);
  for (const v of [1, 2, 3]) { const w = mk([{ id: 0, x: .4, z: .5 }]), b = w.getBall(0); b.vel.z = v; b.w.x = v / R; w.isMoving(); let hit = false, u = 0, vin = 0; w.simulate(5, { until: q => { const c = Math.hypot(q.S[3], q.S[5]); if (!hit && q.events.length) hit = true; if (!hit) vin = c; else if (q.st[0] === 2) { u = c; return true; } } }); near(`vuông góc ${v} m/s, lăn tới lăn lại`, u / vin, .48, .60); }
  { const w = mk([{ id: 0, x: -1, z: 0 }, { id: 1, x: -1 + 2 * R + .001, z: 0 }]), b = w.getBall(0); b.vel.x = .8; b.w.z = -.8 / R; w.simulate(40); near('bi cái lăn chính diện: quãng bi đích / quãng bi cái', (w.getBall(1).pos.x + 1 - 2 * R - .001) / (w.getBall(0).pos.x + 1), 6.3, 7.5); }
  let best = null; for (let v = 1.4; v < 2.2; v += .02) { const w = mk([{ id: 0, x: -.635, z: .3 }]); w.strike({ dir: 0, elev: 0, speed: v / 1.369, a: 0, b: 0 }); const c = w.simulate(60).filter(e => e.type === 'cushion'); if (c.length === 1 && (!best || w.S[0] < best.x)) best = { x: w.S[0], t: w.time - c[0].t }; }
  near('lag nỉ nhanh, từ lúc chạm băng xa tới khi dừng sát băng gần (s)', best.t, 6.5, 8);
}

head('6. Massé, swerve, jump');
{
  const go = (a, b, el, v, t) => { const w = big([{ id: 0, x: 0, z: 0 }]); w.strike({ dir: 0, elev: el / DEG, speed: v, a, b }); run(w, t); return w; };
  let w = go(.4, 0, 65, 3.5, 1.2), b = w.getBall(0); ok('massé áp phê phải cong sang phải', b.pos.z > .15 && ang(b) > 25, 'z=' + b.pos.z.toFixed(2) + ' hướng ' + ang(b).toFixed(0));
  w = go(-.4, 0, 65, 3.5, 1.2); ok('đối xứng trái', Math.abs(w.getBall(0).pos.z + b.pos.z) < 1e-6);
  w = go(0, -.45, 75, 3.5, 2); ok('massé kéo lùi', w.getBall(0).vel.x < 0 || w.getBall(0).pos.x < 0, w.getBall(0).pos.x.toFixed(2));
  w = go(.45, 0, 5, 1.5, .02); const a0 = ang(w.getBall(0)); run(w, .8); const sw = ang(w.getBall(0)) - a0; near('swerve cơ 5 độ, chậm: cong phải (độ)', sw, .3, 6);
  // jump qua bi chắn cách 0.3 m
  const JC = { mass: .25, squirt: 1.6, tipFriction: .5, eff: .87 }, PC = { mass: .54, squirt: 2, tipFriction: .66, eff: .77 };
  const jump = (cue, el, V, dist) => { const w = mk([{ id: 0, x: -.6, z: 0 }, { id: 1, x: -.6 + dist, z: 0 }]); w.strike({ dir: 0, elev: el / DEG, speed: V, a: 0, b: 0, cue }); const e = w.simulate(.8); return !e.some(q => q.type === 'ball') && w.getBall(0).pos.x > -.57 + dist; };
  const minV = (cue, el, dist) => { for (let V = 1; V <= 9; V += .1) if (jump(cue, el, V, dist)) return V; return 99; };
  near('cơ nhảy 40 độ qua bi chắn cách 0.3 m: lực tối thiểu (m/s)', minV(JC, 40, .3), 2, 4);
  for (const [el, d] of [[30, .3], [35, .3], [40, .3], [45, .3], [50, .3], [55, .3], [45, .2]]) { const j = minV(JC, el, d), n = minV(PC, el, d); ok(`cơ nhảy dễ hơn cơ 540 g ít nhất 15% (${el} độ, ${d} m)`, j < .85 * n, j.toFixed(1) + ' / ' + (n > 9 ? 'không qua' : n.toFixed(1))); }
  ok('cơ thường vẫn nhảy được khi nâng vừa', minV(PC, 35, .3) < 5, minV(PC, 35, .3).toFixed(1));
  w = mk([{ id: 0, x: -.5, z: 0 }, { id: 1, x: -.2, z: 0 }]); w.strike({ dir: 0, elev: 4 / DEG, speed: 3.2, a: 0, b: 0 }); run(w, .3); ok('cơ thấp thì chạm', w.drainEvents().some(e => e.type === 'ball'));
}

head('7. Cụm bi, bảo toàn');
{
  let w = big([{ id: 0, x: 0, z: 0 }, { id: 1, x: .3, z: 0 }, { id: 2, x: .3 + 2 * R, z: 0 }, { id: 3, x: .3 + 4 * R, z: 0 }]); w.getBall(0).vel.x = 3;
  run(w, .11); const v = [0, 1, 2, 3].map(i => w.getBall(i).vel.x); ok('con lắc Newton: bi cuối nhận gần hết', v[3] > 2.1 && v[1] < .6 && v[2] < .7, v.map(x => x.toFixed(2)));
  // bi dính, bi cái đánh vuông góc với đường nối -> hai bi toả đối xứng
  const d = 2 * R; w = big([{ id: 0, x: 0, z: 0 }, { id: 1, x: d * Math.cos(Math.PI / 6) + 1e-7, z: -R }, { id: 2, x: d * Math.cos(Math.PI / 6) + 1e-7, z: R }]); w.getBall(0).vel.x = 4; run(w, .01);
  ok('đập giữa hai bi dính: đối xứng', Math.abs(w.getBall(1).vel.z + w.getBall(2).vel.z) < 1e-6 && Math.abs(w.getBall(0).vel.z) < 1e-6 && w.getBall(1).vel.x > 1);
  let worst = 0, gain = -1; const r = rng(5);
  for (let k = 0; k < 400; k++) {
    const n = 2 + Math.floor(r() * 5), bl = [{ id: 0, x: 0, z: 0 }]; let c = r() * 6.28;
    for (let i = 1; i < n; i++) { bl.push({ id: i, x: bl[i - 1].x + (d + r() * 4e-5) * Math.cos(c), z: bl[i - 1].z + (d + r() * 4e-5) * Math.sin(c) }); c += (r() - .5) * 1.6; }
    w = Ph.createWorld({ table: BIG, params: { muSlide: 0, muRoll: 0, muSpin: 0 } }); w.setBalls(bl); if (overlap(w) > 1e-9) continue; const b = w.getBall(0); const s = Math.atan2(bl[1].z, bl[1].x) + (r() - .5); const V = .1 + r() * 10; b.vel.x = V * Math.cos(s); b.vel.z = V * Math.sin(s); b.w.x = (r() - .5) * 200; b.w.y = (r() - .5) * 200; b.w.z = (r() - .5) * 200;
    const e0 = w.energy(); w.step(1 / 480); let px = 0, pz = 0; for (const q of w.balls) { px += q.vel.x; pz += q.vel.z; }
    if (w.balls.every(q => q.pos.y === R)) worst = Math.max(worst, Math.hypot(px - V * Math.cos(s), pz - V * Math.sin(s)) / V); gain = Math.max(gain, w.energy() / e0 - 1);
  }
  ok('động lượng ngang bảo toàn (tương đối)', worst < 1e-9, worst.toExponential(1)); ok('năng lượng không tăng', gain < 1e-6, gain.toExponential(1));
}

head('8. Phá bi');
for (const [n, name] of [[15, '8 bi'], [9, '9 bi']]) {
  let pot = 0, sX = 0, sN = 0, rails = 0, t = 0, tm = 0, scr = 0, any = 0, off = 0, bad = 0, spd = 0, tmax = 0; const M = n === 9 ? 300 : 100, Z = [0, .12, .25, .35, .45]; // trung bình trên 5 vị trí đặt bi cái; 9 bi: 100 cú sai số ±5% là quá thô
  for (let k = 0; k < M; k++) {
    const r = rng(k + 1), L = rack(n, k); L[0].x = -.66; L[0].z = Z[k % 5]; const w = mk(L), c = w.getBall(0);
    const f = w.getBall(1).pos, dir = Math.atan2(f.z - c.pos.z, f.x - c.pos.x) + (r() - .5) * .008;
    spd += w.strike({ dir, elev: .05, speed: 7.8, a: 0, b: .05 + (r() - .5) * .1, seed: k }).ballSpeed;
    let e = w.energy(); const w2 = w.clone(); for (let i = 0; i < 60; i++) { w2.step(1 / 120); const q = w2.energy(); if (q > e * (1 + 1e-6) + 2e-4) bad++; e = q; if (overlap(w2) > 1e-5) bad++; }
    const t0 = process.hrtime.bigint(), ev = w.simulate(60), dt = Number(process.hrtime.bigint() - t0) / 1e6; t += dt; if (k > 3) tmax = Math.max(tmax, dt);
    if (!finite(w) || w.isMoving()) bad++;
    const p = ev.filter(e => e.type === 'pocket' && e.ball !== 0).length; pot += p; if (p) any++; if (ev.some(e => e.type === 'pocket' && e.ball === 0)) scr++; off += ev.filter(e => e.type === 'off').length;
    rails += new Set(ev.filter(e => e.type === 'cushion' && e.ball).map(e => e.ball)).size; tm += w.time;
    const q = w.balls.filter(b => b.id && b.state === 'rest'), mx = q.reduce((a, b) => a + b.pos.x, 0) / q.length; sX += Math.sqrt(q.reduce((a, b) => a + (b.pos.x - mx) ** 2, 0) / q.length); sN += q.filter(b => b.pos.x < 0).length / q.length;
  }
  console.log(`  ${name}: tốc độ bi cái ${(spd / M).toFixed(1)} m/s, ăn TB ${(pot / M).toFixed(2)}, có bi rơi ${(100 * any / M) | 0}%, bi cái rơi ${(100 * scr / M) | 0}%, bi chạm băng TB ${(rails / M).toFixed(1)}, văng ${off}, dừng sau ${(tm / M).toFixed(1)} s, ${(t / M).toFixed(1)} ms (max ${tmax.toFixed(1)})`);
  ok('không nổ, không chồng, dừng hết', bad === 0, bad); near('tỉ lệ có bi rơi', any / M, n === 9 ? .42 : .45, n === 9 ? .68 : .72); near('bi toả dọc bàn (độ lệch chuẩn x, m)', sX / M, .45, .85); near('tỉ lệ bi qua nửa đầu bàn', sN / M, .15, .6);
  near('số bi chạm băng TB', rails / M, n * .5, n); near('thời gian máy (ms)', t / M, 0, 60, 1); ok('hiếm khi văng bi', off <= M * .15, off); near('bi dừng sau (s)', tm / M, 4, 16, 1);
}

head('9. Lỗ');
{
  const shoot = (x, z, tx, tz, v, roll = true, tb = T) => { const w = mk([{ id: 0, x, z }], { table: tb }), b = w.getBall(0), l = Math.hypot(tx - x, tz - z); b.vel.x = v * (tx - x) / l; b.vel.z = v * (tz - z) / l; if (roll) { b.w.x = b.vel.z / R; b.w.z = -b.vel.x / R; } const ev = w.simulate(40); return { w, ev, b, pot: b.state === 'pocketed' ? b.pocket : null }; };
  let all = 0, n = 0, slow = 0, res = [];
  for (const p of T.pockets) for (const v of [.6, 1.5, 3, 6, 9]) { const o = p.kind === 'corner' ? [p.x - p.sx * .6, p.z - p.sz * .6] : [0, p.z - p.sz * .5]; const r = shoot(o[0], o[1], p.x, p.z, v); n++; if (r.pot === p.id) all++; else res.push(p.id + '@' + v); }
  ok('vào giữa lỗ mọi tốc độ 0.6-9 m/s', all === n, all + '/' + n + ' ' + res);
  // quét lệch ngang: độ rộng chấp nhận (mm) theo tốc độ
  const acc = (v, tb) => { const p = tb.pockets[3], u = Math.SQRT1_2; let c = 0; for (let k = -80; k <= 80; k++) { const o = k * .0005; if (shoot(p.x - .7 * u - o * u, p.z - .7 * u + o * u, p.x - o * u, p.z + o * u, v, true, tb).pot === 3) c++; } return c / 2; };
  const a1 = acc(1, T), a6 = acc(7, T), ap = acc(1, B.Table.make({ pocket: 'pro' })), ae = acc(1, B.Table.make({ pocket: 'easy' }));
  near('độ rộng nhận bi lỗ góc, 1 m/s (mm)', a1, 58, 80, 1); ok('mạnh thì khó vào hơn; pro < WPA < rộng', a6 < a1 && ap < a1 && a1 < ae, `7m/s:${a6} pro:${ap} rộng:${ae}`);
  // dọc băng chạm sâu hàm -> rung
  let rattle = 0, rin = 0; for (let k = 0; k < 40; k++) { const r = shoot(.2, T.b - R - .001 - k * .0008, T.a, T.b - R - .001 - k * .0008 + .004, 3.5); const j = r.ev.filter(e => e.type === 'cushion' && e.kind === 'jaw').length; if (r.pot === null && j >= 2) rattle++; if (r.pot !== null) rin++; }
  ok('bi dọc băng mạnh: có rung hàm nhả ra, có vào', rattle > 0 && rin > 0, 'rung ra ' + rattle + ', vào ' + rin);
  const sr = shoot(.2, T.b - R - .002, T.a, T.b - R - .002, 1.2); ok('bi lăn dọc băng nhẹ vẫn vào', sr.pot === 3);
  // bi nằm quanh mép
  let stuck = 0; const r = rng(9); for (let k = 0; k < 200; k++) { const p = T.pockets[k % 6], a = r() * 6.28, q = p.r + (r() - .5) * .004, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q; if (Math.abs(x) > T.a - R || Math.abs(z) > T.b - R) continue; const g = shoot(x, z, x + Math.cos(a), z + Math.sin(a), .03 * r()); const d = Math.hypot(g.b.pos.x - p.x, g.b.pos.z - p.z); if (g.w.isMoving() || (g.pot === null && d < p.r)) stuck++; }
  ok('không kẹt ở mép lỗ', stuck === 0, stuck);
}

head('9b. Hồi quy: văng bàn, bi dính băng, cụm');
{
  const r = rng(5), M = 250;
  for (const [el, V, lim] of [[.035, 10, .01], [.05, 8, .01], [.05, 12, .015]]) { let c = 0; for (let k = 0; k < M; k++) { const w = mk([]); for (let i = 0; i < 8; i++) for (;;) { const x = (r() * 2 - 1) * 1.2, z = (r() * 2 - 1) * .6; if (w.canPlace(i, x, z)) { w.placeBall(i, x, z); break; } } const a = w.getBall(0).pos, t = w.getBall(1 + k % 7).pos; w.strike({ dir: Math.atan2(t.z - a.z, t.x - a.x) + (r() - .5) * .03, elev: el, speed: V, a: 0, b: (r() - .5) * .6 }); if (w.simulate(40).some(e => e.type === 'off')) c++; } ok(`cú phẳng elev ${el} cơ ${V} m/s hiếm khi văng bàn`, c / M <= lim, (100 * c / M).toFixed(1) + '%'); }
  // hở nỉ g mm khi vào băng: độ nảy lên phải liên tục theo g, nhỏ khi g nhỏ, còn bi bay cao thì vẫn vọt
  const hop = g => { const w = mk([{ id: 0, x: .3, z: T.b - R - .004 }]), b = w.getBall(0); b.pos.y = R + g; b.vel.z = 6; b.state = 'air'; let m = 0; for (let i = 0; i < 120; i++) { w.step(1 / 480); if (i > 6) m = Math.max(m, w.getBall(0).pos.y - R); if (w.getBall(0).state === 'off') break; } return m; };
  const hs = [0, .0002, .0005, .001, .002, .003, .004, .006, .008, .01].map(hop); let jmp = 0; for (let g = 0; g < .01; g += .0002) jmp = Math.max(jmp, Math.abs(hop(g + .0002) - hop(g)));
  ok('hở < 1 mm: nảy < 1 cm', Math.max(...hs.slice(0, 4)) < .01, hs.map(h => (h * 1000).toFixed(0)).join(' ') + ' mm'); ok('chuyển tiếp mượt theo độ hở (bước 0.2 mm)', jmp < .012, (jmp * 1000).toFixed(1) + ' mm');
  const nd = Math.sqrt(R * R - (T.noseH - R) ** 2); let w = mk([{ id: 0, x: 0, z: 0 }]);
  ok('canPlace khớp chỗ bi chạm băng thật', w.canPlace(1, .4, T.b - nd) && w.canPlace(1, T.a - nd, .2) && !w.canPlace(1, .4, T.b - nd + 1e-5));
  w = mk([{ id: 0, x: .4, z: T.b - nd }]); w.strike({ dir: 0, elev: .05, speed: 1, a: 0, b: 0 }); w.simulate(.3); ok('bi dính băng chạy dọc băng không bị đẩy ra', Math.abs(w.getBall(0).pos.z - (T.b - nd)) < 2e-4, ((w.getBall(0).pos.z - T.b + nd) * 1e6).toFixed(1) + ' um');
  let t = 0; const q = mk(rack(15, 2)), f = q.getBall(1).pos, c = q.getBall(0).pos, d0 = Math.atan2(f.z - c.z, f.x - c.x); for (let i = 0; i < 80; i++) { const s = process.hrtime.bigint(); q.predict({ dir: d0 + (i % 40 - 20) * .001, elev: .05, speed: 8, a: 0, b: 0 }); if (i >= 20) t += Number(process.hrtime.bigint() - s) / 1e6 / 60; } near('predict vào cụm 15 bi TB (ms)', t, 0, 4);
}

head('9c. Hồi quy: cụm bi sát băng (xuyên băng, nổ năng lượng, treo)');
{
  // động + thế năng tại lõi, xét sau từng bước lõi (không qua nội suy hình)
  const en = w => { let e = 0; const S = w.S; for (let i = 0; i < w.n; i++) if (w.st[i] < 6) { const o = i * 13; e += .5 * w.m * (S[o + 3] ** 2 + S[o + 4] ** 2 + S[o + 5] ** 2) + .2 * w.m * R * R * (S[o + 6] ** 2 + S[o + 7] ** 2 + S[o + 8] ** 2) + w.m * 9.81 * (S[o + 1] + .3); } return e; };
  const r = rng(9), nd = mk([]).noseD, X = T.a - nd, Z = T.b - nd; let gain = 0, out = 0, hang = 0, fast = 0, far = 0, ov = 0, n = 0, mis = 0;
  for (let k = 0; k < 1500; k++) {
    const gap = [0, 5e-5, 2e-4][k % 3], dz = [0, .01, .05][(k / 3 | 0) % 3], corner = k % 7 === 0, L = [{ id: 0, x: corner ? X - .15 * r() : -.9 + 1.8 * r(), z: Z - dz * r() - (corner ? .1 : 0) }], m = 2 + Math.floor(r() * 5);
    for (let t = 0; L.length <= m && t < 300; t++) { const p = L[Math.floor(r() * L.length)], c = r() * 6.283, g = 2 * R + gap * r() + 1e-12, wall = r() < .25, x = p.x + g * Math.cos(c), z = wall ? Z : p.z + g * Math.sin(c); if (Math.abs(x) > X || Math.abs(z) > Z || T.pockets.some(q => Math.hypot(q.x - x, q.z - z) < q.r) || L.some(q => Math.hypot(q.x - x, q.z - z) < 2 * R)) continue; L.push({ id: L.length, x, z }); }
    if (T.pockets.some(q => Math.hypot(q.x - L[0].x, q.z - L[0].z) < q.r)) continue;
    n++; const w = mk(L), sh = { dir: r() * 6.283, elev: .03 + r() * .06, speed: k % 2 ? .3 + 3 * r() : 3 + 8 * r(), a: (r() - .5) * .7, b: (r() - .5) * .7, seed: k };
    w.strike(sh); const v0 = Math.sqrt(2 * en(w) / w.m), w2 = k % 25 ? null : w.clone(); let p = en(w); const P = w.S.slice(); let H0 = w.hold.slice(), t0 = w._tc;
    w.simulate(40, { until: w => { const e = en(w); gain = Math.max(gain, e - p); p = e;
      for (let i = 0; i < w.n; i++) { const o = i * 13, S = w.S, v = Math.hypot(S[o + 3], S[o + 5]); if (v > v0 + 1e-6) fast++; const d = Math.hypot(S[o] - P[o], S[o + 2] - P[o + 2]); if (w.st[i] < 4 && d > v0 * (w._tc - t0 + w.hold[i]) + .003) far++; if (w.st[i] < 4 && Math.abs(S[o]) < X - .15 && Math.abs(S[o]) > .12 && Math.abs(S[o + 2]) > Z + .004) out++; }
      P.set(w.S); t0 = w._tc; } });
    if (w.isMoving()) hang++; ov = Math.max(ov, overlap(w));
    for (const b of w.balls) if (b.state === 'rest' && (Math.abs(b.pos.x) > T.a + .03 || Math.abs(b.pos.z) > T.b + .03)) out++;
    if (w2) { while (w2.isMoving()) w2.step(1 / 60); if (w2.balls.some((b, i) => b.pos.x !== w.balls[i].pos.x || b.state !== w.balls[i].state)) mis++; }
  }
  ok('không nổ năng lượng (J)', gain < 5e-3 && fast === 0, n + ' cú, tăng tối đa ' + gain.toExponential(1)); ok('không xuyên băng', out === 0, out); ok('không treo', hang === 0, hang);
  ok('độ dời không vượt v x thời gian', far === 0, far); ok('không chồng bi sau cụm (m)', ov < 2e-5, ov.toExponential(1)); ok('step = simulate', mis === 0, mis);
}

head('9d. Hồi quy: bi bay / vừa đáp sát băng và sát bi, rơi lên mép băng');
{
  const r = rng(21), nd = mk([]).noseD, X = T.a - nd, Z = T.b - nd; let pen = 0, ov = 0, jump = 0, bad = 0, n = 0;
  const watch = (w, vmax) => { w.isMoving(); /* nạp thay đổi từ ngoài vào lõi */ const P = w.S.slice(); let t0 = w._tc; w.simulate(60, { until: w => { const S = w.S, dt = w._tc - t0; t0 = w._tc;
    for (let i = 0; i < w.n; i++) { if (w.st[i] >= 5) continue; const o = i * 13, near = T.pockets.some(q => Math.hypot(q.x - S[o], q.z - S[o + 2]) < q.r + .09);
      if (w.st[i] < 4 && !near) pen = Math.max(pen, Math.abs(S[o]) - X, Math.abs(S[o + 2]) - Z);
      jump = Math.max(jump, Math.hypot(S[o] - P[o], S[o + 2] - P[o + 2]) - vmax * 1.25 * (dt + w.hold[i]));
      for (let j = 0; j < i; j++) if (w.st[j] < 5) { const q = j * 13; ov = Math.max(ov, 2 * R - Math.hypot(S[o] - S[q], S[o + 1] - S[q + 1], S[o + 2] - S[q + 2])); } }
    P.set(S); } }); if (w.isMoving()) bad++; n++; };
  for (let k = 0; k < 500; k++) { // bi mục tiêu cách băng 0-3 bi, cú mạnh: hất nhẹ lên rồi đập băng dội lại ngay
    const z1 = Z - r() * .06, x1 = (r() - .5) * 1.4, c = r() * 6.283, x0 = x1 + .3 * Math.cos(c), z0 = z1 - .3 * Math.abs(Math.sin(c)); if (Math.abs(x1) < .12 || Math.abs(x0) > 1.1) continue;
    const w = mk([{ id: 0, x: x0, z: z0 }, { id: 1, x: x1, z: z1 }]); w.strike({ dir: Math.atan2(z1 - z0, x1 - x0) + (r() - .5) * .25, elev: k % 5 ? .03 + r() * .08 : r(), speed: 3 + r() * 8, a: (r() - .5) * .6, b: (r() - .5) * .6, seed: k }); watch(w, Math.sqrt(2 * w.energy() / w.m) + .3); }
  for (let k = 0; k < 400; k++) { // thả bi từ trên xuống quanh mũi băng, hàm và miệng lỗ
    const w = mk([{ id: 0, x: 0, z: 0 }]), b = w.getBall(0), q = T.pockets[k % 6]; b.pos.y = .09; b.state = 'air'; const v = r() * 1.5, c = r() * 6.283;
    if (k % 2) { b.pos.x = q.x + (r() - .5) * .16; b.pos.z = q.z + (r() - .5) * .16; } else { b.pos.x = (r() - .5) * 2; b.pos.z = (T.b + (r() - .5) * .05) * (r() < .5 ? 1 : -1); } b.vel.x = v * Math.cos(c); b.vel.z = v * Math.sin(c); watch(w, v + 1.6); }
  ok('lún băng tối đa < 1 mm', pen < .001, (pen * 1000).toFixed(2) + ' mm, ' + n + ' cú'); ok('chồng bi tối đa < 1 mm', ov < .001, (ov * 1000).toFixed(2) + ' mm'); ok('không bị đẩy ngang quá v x t', jump < .001, (jump * 1000).toFixed(2) + ' mm'); ok('luôn dừng', bad === 0, bad);
}

head('10. Tất định, step = simulate, clone');
{
  const start = () => { const w = mk(rack(15, 3)); w.strike({ dir: Math.atan2(-.12, T.footX + .75), elev: .05, speed: 7, a: .1, b: 0, seed: 1 }); return w; };
  const key = w => w.balls.map(b => [b.state, b.pocket, b.pos.x, b.pos.y, b.pos.z].join()).join('|');
  const a = start(), ea = a.simulate(60), b = start(); while (b.isMoving()) b.step(1 / 60); const c = start(); while (c.isMoving()) c.step(1 / 240); const d = start(), r = rng(2); while (d.isMoving()) d.step(.001 + .03 * r());
  ok('step 1/60, 1/240, dt loạn và simulate trùng từng bit', key(a) === key(b) && key(b) === key(c) && key(c) === key(d));
  ok('sự kiện trùng', JSON.stringify(ea.map(e => [e.type, e.t.toFixed(9)])) === JSON.stringify(b.drainEvents().map(e => [e.type, e.t.toFixed(9)])), ea.length);
  const p = start(), q = start(); run(p, .7); for (let i = 0; i < 42; i++) q.step(1 / 60); let m = 0; p.balls.forEach((b, i) => { m = Math.max(m, Math.hypot(b.pos.x - q.balls[i].pos.x, b.pos.z - q.balls[i].pos.z)); }); ok('giữa chừng cũng trùng', m < 1e-6, m.toExponential(1));
  const s = start(); s.step(.3); const cl = s.clone(), k0 = key(s); cl.simulate(60); ok('clone độc lập', key(s) === k0); s.simulate(60); ok('clone cho cùng kết quả', key(s) === key(cl));
}

head('11. 300 cú ngẫu nhiên');
{
  const r = rng(77); let bad = 0, ov = 0, gain = 0, t = 0, tp = 0, tpm = 0, offs = 0, tmax = 0, cnt = 0, gone = 0, mism = 0, mism2 = 0, hits = 0; const why = [];
  for (let k = 0; k < 300; k++) {
    const w = mk([]); for (let i = 0; i < 16; i++) { let x, z, g = 0; do { x = (r() * 2 - 1) * (T.a - R); z = (r() * 2 - 1) * (T.b - R); } while (!w.canPlace(i, x, z) && g++ < 500); w.placeBall(i, x, z); }
    const hard = r() < .3, shot = { dir: r() * 6.2832, elev: r() < .15 ? r() * 1.3 : .05 + r() * .08, speed: hard ? 6 + 7 * r() : .4 + 4 * r(), a: (r() - .5) * .7, b: (r() - .5) * .7, seed: k };
    let t0 = process.hrtime.bigint(); const pr = w.predict(shot); let dt = Number(process.hrtime.bigint() - t0) / 1e6; tp += dt; if (k > 20) tpm = Math.max(tpm, dt);
    const w1 = w.clone(); const res = w1.strike(shot), w2 = w1.clone();
    let e = w1.energy(), live = 16; for (let i = 0; i < 240; i++) { w1.step(1 / 120); if (!finite(w1)) { bad++; why.push('nan' + k); break; } ov = Math.max(ov, overlap(w1)); const q = w1.energy(), l = w1.balls.filter(b => b.state !== 'pocketed' && b.state !== 'off').length; if (l === live) gain = Math.max(gain, q - e); live = l; e = q; } // bi rời cuộc mang theo thế năng âm
    t0 = process.hrtime.bigint(); const ev = w2.simulate(40); dt = Number(process.hrtime.bigint() - t0) / 1e6; t += dt; cnt++; if (k > 20) tmax = Math.max(tmax, dt);
    if (w2.isMoving() || !finite(w2)) { bad++; why.push('move' + k); }
    offs += ev.filter(e => e.type === 'off').length;
    if (!res.miscue) { const first = ev.find(e => e.type === 'ball' && e.a === 0); if (first && pr.hit) { hits++; if (pr.hit.ballId !== first.b) mism++; } else if (!!first !== !!pr.hit) mism2++; }
    for (const b of w2.balls) if (b.state === 'rest' && (Math.abs(b.pos.x) > T.a + .03 || Math.abs(b.pos.z) > T.b + .03 || Math.abs(b.pos.y - R) > 1e-9)) { gone++; why.push('out' + k + ':' + b.id); }
  }
  ok('không NaN, luôn dừng', bad === 0, bad + ' ' + why.slice(0, 5)); ok('không chồng bi (m)', ov < 2e-5, ov.toExponential(1)); ok('năng lượng không tăng (J)', gain < 1e-3, gain.toExponential(1)); ok('không lọt băng', gone === 0, gone + ' ' + why.slice(0, 5));
  ok('predict trùng bi chạm đầu với cú thật', mism === 0 && mism2 <= 5, `${hits} cú, sai ${mism}, chỉ một bên thấy ${mism2} (quá tầm 6 m)`);
  near('simulate TB (ms)', t / cnt, 0, 15); near('predict TB (ms)', tp / 300, 0, 4); console.log(`  max simulate ${tmax.toFixed(1)} ms, max predict ${tpm.toFixed(1)} ms, bi văng ${offs}`);
}

head('12. Predict');
{
  const w = mk([{ id: 0, x: -.5, z: 0 }, { id: 1, x: .3, z: .02 }]); const p = w.predict({ dir: 0, elev: .05, speed: 2, a: 0, b: 0 });
  ok('có bi ma, các đường', p.hit && p.hit.ballId === 1 && p.cue.length >= 2 && p.obj.length >= 2 && p.cueAfter.length >= 2 && !p.cushionFirst, `cắt ${(p.hit.cut * DEG).toFixed(1)}, điểm ${p.cue.length}/${p.obj.length}/${p.cueAfter.length}`);
  near('bi ma cách bi mục tiêu 2R', Math.hypot(p.hit.x - .3, p.hit.z - .02) / (2 * R), .9999, 1.0001, 5);
  ok('không đụng thế giới gốc', !w.isMoving() && w.events.length === 0);
  const q = w.predict({ dir: Math.PI, elev: .05, speed: 3, a: 0, b: 0 }); ok('kick: băng trước', q.cushionFirst && q.cue.length >= 3);
}
head('13. Điểm xa nhất trước chạm đầu (luật vạch)');
{
  const w = mk([{ id: 0, x: -.8, z: 0 }, { id: 1, x: -1, z: .2 }, { id: 2, x: -.3, z: 0 }]);
  w.strike({ dir: 0, elev: .04, speed: 2, a: 0, b: 0 }); const c = w.clone(), e = w.simulate(20).filter(q => q.type === 'ball' && q.a === 0), f = c.simulate(20).find(q => q.type === 'ball' && q.a === 0);
  near('reachX là chỗ bi cái lúc chạm', e[0].reachX, -.3 - 2 * R - 1e-3, -.3 - 2 * R + 1e-3, 5); ok('bản sao cho cùng số, chỉ có ở lần chạm đầu', f.reachX === e[0].reachX && e.slice(1).every(q => q.reachX === undefined));
}
console.log(`\n${count - fail}/${count} đạt`);
process.exit(fail ? 1 : 0);
