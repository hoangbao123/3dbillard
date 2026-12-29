// node test/ai.test.js [số ván mỗi cặp] : AI thật + physics thật. Mất khoảng 2 phút trên máy 4 nhân.
'use strict';
for (const f of ['table', 'physics', 'rules', 'career', 'ai']) require('../js/' + f + '.js');
const assert = require('assert'), B = globalThis.Bida, RACKS = +process.argv[2] || 12, KICKS = +process.env.KICKS || 100, KICK_MIN = Math.ceil(KICKS * 0.69);
function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const okShot = r => { for (const k of ['dir', 'elev', 'speed', 'a', 'b']) assert(isFinite(r.shot[k]), k); assert(r.shot.speed > 0 && r.shot.speed <= 13 && r.shot.elev >= 0 && r.shot.elev < 1.5 && Math.hypot(r.shot.a, r.shot.b) < 0.75 && r.desc); };

async function match(game, a, b, race, seed) {
  const rng = rngOf(seed), T = B.Table.make(), w = B.Physics.createWorld({ table: T });
  let g = B.Rules.create(game, { players: [{ name: 'A', ai: a }, { name: 'B', ai: b }], raceTo: race, breakRule: 'alternate', breaker: seed & 1 });
  const st = { shots: 0, max: 0, ms: 0, att: [0, 0], made: [0, 0] };
  w.setBalls(B.Rules.rack(game, T, rng));
  while (g.phase !== 'matchOver') {
    assert(st.shots < 300 * race, 'ván kéo quá dài');
    if (g.phase === 'rackOver') { g.nextRack(); w.setBalls(B.Rules.rack(game, T, rng)); continue; }
    const lv = g.players[g.turn].ai;
    if (g.decision) { const id = B.AI.decide(w, g, lv); assert(g.decision.options.some(o => o.id === id)); g.decide(w, id); continue; }
    const hand = g.ballInHand, r = await B.AI.think(w, g, lv, { rng, budget: 1200 });
    okShot(r); st.max = Math.max(st.max, r.stats.ms); st.ms += r.stats.ms; st.shots++;
    if (hand) { assert(r.placeCue, 'phải đặt bi cái'); assert(g.canPlaceCue(w, r.placeCue.x, r.placeCue.z), 'chỗ đặt bi cái sai'); w.placeBall(0, r.placeCue.x, r.placeCue.z); } else assert(!r.placeCue);
    if (g.needsCall && !r.pushOut) assert(r.call); if (r.pushOut) assert(g.canPushOut);
    const before = B.Rules.snapshot(w), me = g.turn; w.strike(r.shot);
    const out = g.evaluate(w, w.simulate(25), { call: r.call, pushOut: r.pushOut, before });
    if (/^(Ăn|Bank|Combo)/.test(r.desc)) { st.att[me]++; if (out.stats.made) st.made[me]++; }
    for (const id of out.spot) { const p = g.spotPosition(w, id); assert(w.canPlace(id, p.x, p.z), 'chỗ đặt lại bi bị chồng'); w.placeBall(id, p.x, p.z); }
    if (st.shots % 7 === 0) g = B.Rules.restore(JSON.parse(JSON.stringify(g.serialize())));   // lưu/khôi phục giữa ván
    assert.equal(w.balls.filter(b => b.id && b.state !== 'pocketed' && b.state !== 'off').length > 0 || g.phase !== 'play', true);
  }
  return { w: g.matchWinner, st };
}

// Bi cái bị 6 bi che kín, phải kick tìm bi 1: thế cố định, chỉ khác hạt giống tay run
const G = (game, over) => Object.assign(B.Rules.restore(Object.assign(B.Rules.create(game, { players: [{ name: 'A', ai: 'pro' }, { name: 'B', ai: 'pro' }], raceTo: 1 }).serialize(), { phase: 'play', ballInHand: null })), over);
async function kick(seed) {
  const w = B.Physics.createWorld({ table: B.Table.make() }), g = G('9');
  w.setBalls([{ id: 0, x: 0, z: 0 }].concat([4, 5, 6, 7, 8, 9].map((id, i) => ({ id, x: 0.085 * Math.cos(i * 0.72 - 1.8), z: 0.085 * Math.sin(i * 0.72 - 1.8) })), [{ id: 1, x: 0.9, z: 0.1 }]));
  const r = await B.AI.think(w, g, 'vodich', { rng: rngOf(seed) }); okShot(r); const before = B.Rules.snapshot(w); w.strike(r.shot);
  return { legal: !g.evaluate(w, w.simulate(20), { call: r.call, before }).foul, ms: r.stats.ms };
}

// Các ván so trình và loạt kick chạy song song trên nhiều luồng cho nhanh; kết quả không phụ thuộc thứ tự.
const TH = require('worker_threads');
if (!TH.isMainThread) {
  TH.parentPort.on('message', async j => { if (!j) return process.exit(0); try { const r = j.args[0] === 'kick' ? await kick(j.args[1]) : await match(...j.args); TH.parentPort.postMessage({ i: j.i, r }); } catch (e) { TH.parentPort.postMessage({ i: j.i, err: e.stack }); } });
  return;
}
function runAll(jobs) {
  const res = []; let next = 0, done = 0;
  return new Promise((ok, bad) => { for (let k = Math.max(1, Math.min(4, require('os').cpus().length, jobs.length)); k--;) {
    const wk = new TH.Worker(__filename), go = () => wk.postMessage(next < jobs.length ? { i: next, args: jobs[next++] } : null);
    wk.on('error', bad); wk.on('message', m => { if (m.err) return bad(new Error(m.err)); res[m.i] = m.r; go(); if (++done === jobs.length) ok(res); }); go();
  } });
}

(async () => {
  assert(B.AI.LEVELS.length >= 6);
  for (let i = 1; i < B.AI.LEVELS.length; i++) assert(B.AI.LEVELS[i].aimErr < B.AI.LEVELS[i - 1].aimErr);
  for (const l of B.AI.LEVELS) assert(l.id in B.Career.RATING && B.Career.cueOf(l.cue) && B.Career.cueOf(l.breakCue));

  const T = B.Table.make(), w = B.Physics.createWorld({ table: T });
  // Thế bi bị che kín: vẫn phải trả cú trong hạn; tay cao phải kick trúng phần lớn.
  // Đo 600 cú: vodich hợp lệ 81%; cao thủ tỉnh 55%, tay khá 33%. Với 100 cú, ngưỡng 69: AI đúng trượt oan ~0,2%, AI tụt xuống cỡ cao thủ tỉnh lọt ~0,3%.
  const ks = await runAll(Array.from({ length: KICKS }, (_, i) => ['kick', i])), hit = ks.filter(k => k.legal).length;
  assert(ks.every(k => k.ms < 2500), 'nghĩ quá lâu ' + Math.max(...ks.map(k => k.ms)));
  console.log('kick khi bị che: hợp lệ ' + hit + '/' + KICKS); assert(hit >= KICK_MIN, 'kick hợp lệ quá ít: ' + hit);

  // Không giữ luồng chính quá lâu
  let last = performance.now(), worst = 0, on = true; const spin = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (on) setImmediate(spin); }; spin();
  const wr = B.Physics.createWorld({ table: T }); wr.setBalls([{ id: 0, x: -0.6, z: 0.1 }, { id: 1, x: 0.4, z: 0.2 }, { id: 2, x: 0.8, z: -0.4 }, { id: 9, x: -0.3, z: -0.4 }]);
  const lat = []; for (let i = 0; i < 4; i++) { worst = 0; await B.AI.think(wr, G('9'), 'vodich', { rng: rngOf(i) }); lat.push(worst.toFixed(1)); } on = false;
  console.log('lát dài nhất mỗi lần nghĩ (ms):', lat.join(', '));

  assert(lat.slice(1).every(v => v < 16), 'giữ luồng quá lâu');

  // Bi dính băng vẫn phải được xét ăn dọc băng, cả băng dài lẫn băng ngắn
  const lim = Math.sqrt(T.R * T.R - (T.noseH - T.R) ** 2);
  for (const gap of [0, 0.0005, 0.001, 0.003, 0.01]) {
    assert(B.AI.listPots(T, [{ id: 1, x: 0.4, z: T.b - lim - gap }], -0.1, 0.1, [1], [1], 0.001, false).some(q => q.pocket === 3), 'băng dài, hở ' + gap);
    assert(B.AI.listPots(T, [{ id: 1, x: T.a - lim - gap, z: 0.2 }], 0.7, -0.2, [1], [1], 0.001, false).some(q => q.pocket === 3), 'băng ngắn, hở ' + gap);
  }
  // Bi treo ngay miệng lỗ (qua cả điểm ngắm): từng làm hai máy đánh trượt mãi không dứt
  for (const o of [{ x: -1.27202, z: -0.60474 }, { x: 1.24, z: 0.6 }, { x: 0.005, z: 0.64 }]) {
    wr.setBalls([{ id: 0, x: 0, z: 0 }, { id: 9, x: o.x, z: o.z }]); let k = 0;
    for (let i = 0; i < 4; i++) { const r = await B.AI.think(wr, G('9', i % 2 ? { ballInHand: 'anywhere' } : {}), 'pro', { rng: rngOf(i) }), c = wr.clone(); if (r.placeCue) c.placeBall(0, r.placeCue.x, r.placeCue.z); c.strike(r.shot); if (c.simulate(20).some(e => e.type === 'pocket' && e.ball === 9)) k++; }
    assert(k >= 3, 'không ăn được bi treo miệng lỗ ' + JSON.stringify(o) + ' ' + k);
  }
  wr.setBalls([{ id: 0, x: 0.3, z: 0.1 }, { id: 9, x: 0.8, z: T.b - lim }]);
  let rail = 0; for (let i = 0; i < 6; i++) { const r = await B.AI.think(wr, G('9'), 'vodich', { rng: rngOf(i) }), c = wr.clone(); c.strike(r.shot); if (c.simulate(20).some(e => e.type === 'pocket' && e.ball === 9)) rail++; }
  console.log('ăn bi dính băng: ' + rail + '/6'); assert(rail >= 4);

  { // Xếp lại: chỉ khi bế tắc thật, máy không còn ít bi hơn và không có cú ăn rõ. Người là 0 (tới lượt), máy là 1.
    const at = (balls, over) => { const c = B.Physics.createWorld({ table: T }); c.setBalls(balls); const g = G(over.game || '8', Object.assign({ turn: 0, dry: [5, 5], groups: ['solid', 'stripe'] }, over)); g.players[0].ai = null; return B.AI.agreeRerack(c, g); };
    const wall = [{ id: 0, x: 0, z: 0 }].concat([1, 2, 3, 4, 5, 6, 7].map((id, i) => ({ id, x: 0.075 * Math.cos(i * 0.898), z: 0.075 * Math.sin(i * 0.898) }))), far = [9, 10, 11, 12, 13, 14, 15].map((id, i) => ({ id, x: 0.5 + 0.07 * i, z: 0.3 })), e8 = [{ id: 8, x: -0.9, z: 0.3 }];
    assert(at(wall.concat(far, e8), {})); assert(!at(wall.concat(far, e8), { dry: [5, 4] }));
    assert(!at(wall.concat(far.slice(1), e8), {}), 'còn ít bi hơn'); assert(!at(wall.concat(e8), {}), 'chỉ còn bi 8');
    const open = [{ id: 0, x: 0.6, z: 0 }, { id: 9, x: 0.9, z: 0.28 }, { id: 1, x: -0.9, z: 0 }, { id: 8, x: -0.5, z: 0.3 }]; assert(!at(open, {}), 'có cú ăn rõ');
    assert(at(open, { ballInHand: 'anywhere' }) && !at(open, { ballInHand: 'anywhere', turn: 1 }));
  }

  { // Tính cách: đóng băng, tất định theo tên, đúng khoảng
    const N = Array.from({ length: 200 }, (_, i) => 'Tay cơ ' + i), P = N.map(B.AI.persona); assert.deepEqual(P, N.map(B.AI.persona));
    for (const p of P) assert(Object.isFrozen(p) && Number.isInteger(p.waggles) && p.waggles >= 2 && p.waggles <= 6 && p.pace >= 0.8 && p.pace <= 1.25 && Math.abs(p.breakSide) === 1 && p.chalk >= 0 && p.chalk <= 1 && Math.abs(p.bold) <= 1);
    assert.equal(new Set(P.map(p => p.waggles)).size, 5); const left = P.filter(p => p.breakSide < 0).length; assert(left > 70 && left < 130); B.AI.persona(); B.AI.persona(null);
  }
  { // Chỗ phá: giữ nguyên, chỉ đổi sau ba lần phá liền không có bi rơi; theo bên của persona
    const w9 = B.Physics.createWorld({ table: T }), g = B.Rules.create('9', { players: [{ name: 'A', ai: 'kha' }, { name: 'B', ai: 'kha' }], raceTo: 99, breaker: 0 }), me = B.AI.persona('A');
    const at = async (rack, potted, o) => { g.rackNo = rack; g.phase = 'break'; g.turn = 0; g.ballInHand = 'kitchen'; g.shots = 0; g.visits = 1; w9.setBalls(B.Rules.rack('9', T, rngOf(rack))); const r = await B.AI.think(w9, g, 'kha', Object.assign({ rng: rngOf(rack), budget: 60 }, o)); assert(r.ease >= 0 && r.ease <= 1);
      if (potted) { g.phase = 'play'; g.ballInHand = null; g.shots = 1; await B.AI.think(w9, g, 'kha', { rng: rngOf(1), budget: 20 }); } return r.placeCue.z; };
    const z = []; for (let i = 1; i <= 7; i++) z.push(await at(i, i === 2)); assert.equal(Math.sign(z[0]), me.breakSide); assert(z.slice(0, 5).every(v => v === z[0]), 'đổi chỗ phá quá sớm ' + z); assert(z[5] === -z[0] && z[6] === z[5], 'phải đổi bên sau 3 lần phá hụt ' + z);
    for (const s of [-1, 1]) assert.equal(Math.sign(await B.AI.think(w9, B.Rules.create('9', { raceTo: 1 }), 'tap', { rng: rngOf(3), persona: { breakSide: s, pace: 1, bold: 0 } }).then(r => r.placeCue.z)), s);
  }
  { // Tất định theo hạt giống; cú gần dễ không đánh mạnh vô ích; chọn nhóm ít bi kẹt; mọi kết quả đều có ease
    wr.setBalls([{ id: 0, x: 0.3, z: 0.1 }, { id: 1, x: 0.8, z: 0.35 }, { id: 9, x: -0.6, z: -0.2 }]); const two = []; for (let i = 0; i < 2; i++) { const r = await B.AI.think(wr, G('9'), 'quocgia', { rng: rngOf(4), budget: 60000 }); assert(r.ease > 0.6 && r.ease <= 1); two.push(r.shot); } assert.deepEqual(two[0], two[1]);
    let fast = 0, right = 0; const K = 12;
    for (let i = 0; i < K; i++) { const u = rngOf(50 + i); wr.setBalls([{ id: 0, x: 0.3 + 0.2 * u(), z: 0.05 + 0.1 * u() }, { id: 1, x: 0.85, z: 0.3 + 0.1 * u() }, { id: 2, x: -0.8 * u(), z: 0.4 * u() - 0.3 }, { id: 9, x: 0.9 * u() - 0.9, z: 0.5 }]); if ((await B.AI.think(wr, G('9'), 'kha', { rng: u, exact: true })).shot.speed > 4) fast++; }
    // hai bi dễ đối xứng, nhóm trơn (1–7) có bốn bi dính cụm sát băng
    const lay = f => [{ id: 0, x: 0.35, z: 0 }, { id: f(1), x: 0.9, z: 0.35 }, { id: f(9), x: 0.9, z: -0.35 }, { id: 8, x: -0.3, z: 0.1 }].concat([2, 3, 4, 5].map((id, i) => ({ id: f(id), x: -0.7 + 0.0573 * i, z: 0.604 })), [10, 11, 12, 13].map((id, i) => ({ id: f(id), x: -0.9 + 0.35 * i, z: -0.2 - 0.1 * (i % 2) })));
    for (let i = 0; i < K; i++) { const flip = i % 2, f = id => flip ? (id < 8 ? id + 8 : id - 8) : id; wr.setBalls(lay(id => id === 8 || id === 0 ? id : f(id))); const g = G('8', { groups: [null, null], needsCall: true }), r = await B.AI.think(wr, g, 'quocgia', { rng: rngOf(i) }); if (r.call && r.call.ball && (r.call.ball > 8) === !flip) right++; }
    console.log('cú dễ đánh quá mạnh ' + fast + '/' + K + ', chọn nhóm thoáng ' + right + '/' + K); assert(fast <= 3 && right >= 10);
  }

  // Dự phòng khi vật lý lỗi
  const bad = B.Physics.createWorld({ table: T }); bad.setBalls([{ id: 0, x: 0, z: 0 }, { id: 9, x: 0.5, z: 0 }]); bad.clone = () => { throw new Error('giả lỗi'); }; const warn = console.warn; console.warn = () => {};
  okShot(await B.AI.think(bad, G('9'), 'tap')); console.warn = warn;

  // Trình cao thắng nhiều hơn ở cả ba thể loại
  const tot = {}, pot = {}; let max = 0, ms = 0, shots = 0;
  const jobs = []; for (const game of ['8', '9', '10']) for (const [lo, hi] of [['tap', 'kha'], ['kha', 'vodich']]) for (let i = 0; i < RACKS; i++) jobs.push([game, i >> 1 & 1 ? hi : lo, i >> 1 & 1 ? lo : hi, 1, 100 + i]);
  const res = await runAll(jobs); let at = 0;
  for (const game of ['8', '9', '10']) for (const [lo, hi] of [['tap', 'kha'], ['kha', 'vodich']]) {
    let win = 0;
    for (let i = 0; i < RACKS; i++) {
      const sw = i >> 1 & 1, r = res[at++], k = sw ? 0 : 1; if (r.w === k) win++;
      for (const [l, j] of [[hi, k], [lo, 1 - k]]) { pot[l] = pot[l] || [0, 0]; pot[l][0] += r.st.made[j]; pot[l][1] += r.st.att[j]; }
      max = Math.max(max, r.st.max); ms += r.st.ms; shots += r.st.shots;
    }
    console.log(game + ' bi: ' + hi + ' thắng ' + lo + ' ' + win + '/' + RACKS); tot[hi] = (tot[hi] || 0) + win;
  }
  for (const l in pot) { pot[l] = pot[l][0] / pot[l][1]; console.log('tỉ lệ ăn bi ' + l + ': ' + (100 * pot[l]).toFixed(0) + '%'); }
  console.log('nghĩ trung bình ' + (ms / shots).toFixed(0) + ' ms, lâu nhất ' + max.toFixed(0) + ' ms');
  for (const l in tot) assert(tot[l] >= Math.ceil(RACKS * 3 * 22 / 36), l + ' thắng quá ít: ' + tot[l]); // mặc định 36 ván mỗi cặp, cần >= 22; hai trình ngang nhau chỉ qua được khoảng 12%
  assert(pot.tap < pot.kha && pot.kha < pot.vodich && pot.vodich > 0.85 && pot.tap < 0.5); assert(max < 2500);
  const m = await match('9', 'tinh', 'tinh', 3, 5); console.log('trận chạm 3 trọn vẹn: ' + m.st.shots + ' cú');
  console.log('ai: đạt');
})().catch(e => { console.error(e); process.exit(1); });
