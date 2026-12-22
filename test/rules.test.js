// node test/rules.test.js : kiểm từng luật bằng sự kiện giả, không cần physics.
'use strict';
require('../js/table.js'); require('../js/rules.js');
const assert = require('assert'), B = globalThis.Bida, R = B.Rules, T = B.Table.make();
let n = 0; const test = (name, f) => { try { f(); n++; } catch (e) { console.error('HỎNG:', name); throw e; } };

function mk(ids, pos) { // thế giới giả
  const balls = [0].concat(ids).map((id, i) => ({ id, state: 'rest', pos: { x: pos && pos[id] ? pos[id][0] : 0.1 + i * 0.07, y: T.R, z: pos && pos[id] ? pos[id][1] : 0.3 } }));
  return { table: T, balls, getBall: id => balls.find(b => b.id === id),
    setBalls(a) { this.balls = a.map(o => ({ id: o.id, state: 'rest', pos: { x: o.x, y: T.R, z: o.z } })); },
    placeBall(id, x, z) { let b = this.balls.find(o => o.id === id); if (!b) this.balls.push(b = { id, pos: {} }); b.state = 'rest'; b.pos = { x, y: T.R, z }; } };
}
// cú đánh giả: hit = bi chạm trước, pots = {bi: lỗ}, rails = số bi mục tiêu chạm băng
function shot(w, o) {
  const ev = [{ t: 0, type: 'cue', speed: 3, a: 0, b: 0, x: 0, y: T.R, z: 0 }];
  if (o.hit != null) ev.push({ t: 0.1, type: 'ball', a: 0, b: o.hit, v: 2, x: o.hx == null ? 0.5 : o.hx, z: 0.1 });
  (o.rails || []).forEach((b, i) => ev.push({ t: 0.2 + i / 100, type: 'cushion', ball: b, cushion: 0, kind: 'rail', v: 1, x: 0, z: 0.6 }));
  for (const k in o.pots || {}) { ev.push({ t: 1, type: 'pocket', ball: +k, pocket: o.pots[k], v: 1 }); const b = w.getBall(+k); if (b) b.state = 'pocketed'; }
  (o.off || []).forEach(k => { ev.push({ t: 1, type: 'off', ball: k }); w.balls.find(b => b.id === k).state = 'off'; });
  return ev;
}
const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const start = (game, o) => R.create(game, Object.assign({ players: [{ name: 'An' }, { name: 'Bình' }], raceTo: 2, breakRule: 'winner', breaker: 0 }, o));
const all = { 8: seq(1, 15), 9: seq(1, 9), 10: seq(1, 10) };
// ván đã qua cú phá (phá ăn 1 bi `ball`)
function played(game, ids, o) {
  const g = start(game, o), w = mk(all[game]);
  g.evaluate(w, shot(w, { hit: 1, rails: [2, 3, 4, 5] }), {}); // không ăn: tới lượt 1
  g.turn = 0; g.canPushOut = false; g.visits = 1;
  const w2 = mk(ids); g._refresh(ids);
  return { g, w: w2 };
}
const ev = (g, w, o, c) => g.evaluate(w, shot(w, o), c || {});

test('xếp bi: đủ bi, khít tới 0.3 mm, không chồng', () => {
  for (const game of ['8', '9', '10']) for (let k = 0; k < 50; k++) {
    const r = R.rack(game, T), ids = r.map(b => b.id).sort((a, b) => a - b);
    assert.deepEqual(ids, [0].concat(all[game]));
    let touch = 0;
    for (let i = 1; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const gap = Math.hypot(r[i].x - r[j].x, r[i].z - r[j].z) - 2 * T.R;
      assert(gap >= 0, 'chồng bi ' + gap); if (gap <= 4e-4) touch++;
    }
    assert.equal(touch, { 8: 30, 9: 16, 10: 18 }[game]);
    const by = id => r.find(b => b.id === id);
    if (game !== '8') { assert(Math.abs(by(1).x - T.footX) < 1e-4); assert(Math.abs(by(+game).z) < 4e-4); }
    else {
      assert(Math.abs(by(8).z) < 4e-4);
      const back = Math.max(...r.map(b => b.x)), row = r.filter(b => b.x > back - 0.001).sort((a, b) => a.z - b.z);
      assert.equal(row.length, 5); assert.notEqual(R.groupOf(row[0].id), R.groupOf(row[4].id));
    }
    assert(by(0).x < T.headX);
  }
});
test('9 bi: phá hợp lệ, quyền push-out, đối thủ trả lại', () => {
  const g = start('9'), w = mk(all[9]);
  assert.deepEqual(g.legalTargets(w), [1]); assert.equal(g.ballInHand, 'kitchen');
  let o = ev(g, w, { hit: 1, rails: [2, 3, 4], pots: { 5: 1 } });
  assert(o.continues && !o.foul && g.canPushOut && g.turn === 0);
  o = ev(g, w, {}, { pushOut: true });
  assert(!o.foul); assert.equal(g.phase, 'pushDecision'); assert.equal(o.decision.type, 'push'); assert.equal(g.turn, 1);
  o = g.decide(w, 'pass'); assert.equal(g.turn, 0); assert.equal(g.phase, 'play'); assert(!g.canPushOut);
});
test('9 bi: phá xong đối thủ được push-out; lỗi khi phá thì không', () => {
  let g = start('9'), w = mk(all[9]); ev(g, w, { hit: 1, rails: [2, 3, 4, 5] }); assert(g.turn === 1 && g.canPushOut && !g.ballInHand);
  g = start('9'); w = mk(all[9]); const o = ev(g, w, { hit: 1, rails: [2, 3, 4, 5], pots: { 0: 1 } });
  assert(o.cueScratch && o.foul && !g.canPushOut && g.ballInHand === 'anywhere' && g.turn === 1);
});
test('9 bi: phá thiếu 4 bi chạm băng là lỗi', () => {
  const g = start('9'), w = mk(all[9]), o = ev(g, w, { hit: 1, rails: [2, 3, 3, 0] });
  assert.equal(o.foul.code, 'badBreak'); assert.equal(g.ballInHand, 'anywhere');
});
test('9 bi: phá không chạm bi 1 trước', () => { const g = start('9'), w = mk(all[9]); assert.equal(ev(g, w, { hit: 2, rails: [2, 3, 4, 5] }).foul.code, 'wrongBall'); });
test('9 rơi lúc phá: thắng; kèm lỗi thì đặt lại', () => {
  let g = start('9'), w = mk(all[9]), o = ev(g, w, { hit: 1, pots: { 9: 2 } }); assert(o.rackOver && o.rackWinner === 0 && o.stats.golden);
  g = start('9'); w = mk(all[9]); o = ev(g, w, { hit: 1, pots: { 9: 2, 0: 1 } }); assert(!o.rackOver); assert.deepEqual(o.spot, [9]);
});
test('9 rơi trong push-out thì đặt lại', () => {
  const g = start('9'), w = mk(all[9]); ev(g, w, { hit: 1, rails: [2, 3, 4, 5] });
  const o = ev(g, w, { hit: 7, pots: { 9: 0 } }, { pushOut: true }); assert.deepEqual(o.spot, [9]); assert(!o.rackOver && !o.foul && o.decision);
});
test('push-out mà bi cái rơi vẫn là lỗi, không có quyền chọn', () => {
  const g = start('9'), w = mk(all[9]); ev(g, w, { hit: 1, rails: [2, 3, 4, 5] });
  const o = ev(g, w, { pots: { 0: 0 } }, { pushOut: true }); assert(o.foul && !o.decision && g.ballInHand === 'anywhere' && g.turn === 0);
});
test('9 bi: không chạm bi nhỏ nhất trước', () => {
  const { g, w } = played('9', [3, 5, 9]); const o = ev(g, w, { hit: 5, rails: [5] });
  assert.equal(o.foul.code, 'wrongBall'); assert(o.message.includes('Lỗi: không chạm bi 3 trước')); assert.equal(g.turn, 1); assert.equal(g.ballInHand, 'anywhere');
});
test('không chạm bi / không chạm băng', () => {
  let { g, w } = played('9', [3, 9]); assert.equal(ev(g, w, { rails: [0] }).foul.code, 'noHit');
  ({ g, w } = played('9', [3, 9])); assert.equal(ev(g, w, { hit: 3 }).foul.code, 'noRail');
  ({ g, w } = played('9', [3, 9])); assert(!ev(g, w, { hit: 3, rails: [0] }).foul);
});
test('băng chạm trước khi chạm bi không tính', () => {
  const { g, w } = played('9', [3, 9]);
  const o = g.evaluate(w, [{ t: 0.05, type: 'cushion', ball: 0, kind: 'rail', v: 1 }, { t: 0.1, type: 'ball', a: 3, b: 0, v: 1, x: 0, z: 0 }], {});
  assert.equal(o.foul.code, 'noRail');
});
test('bi dính băng bị ép vào băng không tính là chạm băng', () => {
  const { g } = played('9', [3, 9]), w = mk([3, 9], { 3: [0.4, T.b - T.R] }), before = R.snapshot(w);
  const e = [{ t: 0.1, type: 'ball', a: 0, b: 3, v: 1, x: 0.4, z: 0.55 }, { t: 0.101, type: 'cushion', ball: 3, kind: 'rail', v: 1 }];
  assert.equal(g.evaluate(w, e, { before }).foul.code, 'noRail');
});
test('9 bi: ăn hợp lệ, combo ăn 9 thắng, 9 rơi khi lỗi đặt lại', () => {
  let { g, w } = played('9', [3, 5, 9]); let o = ev(g, w, { hit: 3, pots: { 5: 1 } }); assert(o.continues && o.stats.made);
  o = ev(g, w, { hit: 3, pots: { 9: 1 } }); assert(o.rackOver && o.rackWinner === 0); assert.deepEqual(g.score, [1, 0]);
  ({ g, w } = played('9', [3, 5, 9])); o = ev(g, w, { hit: 5, pots: { 9: 1 } }); assert(!o.rackOver); assert.deepEqual(o.spot, [9]);
});
test('bi văng bàn là lỗi, không đặt lại trừ bi 9', () => {
  let { g, w } = played('9', [3, 5, 9]); let o = ev(g, w, { hit: 3, off: [5] }); assert.equal(o.foul.code, 'offTable'); assert.deepEqual(o.spot, []);
  ({ g, w } = played('9', [3, 5, 9])); o = ev(g, w, { hit: 3, off: [9], rails: [3] }); assert.deepEqual(o.spot, [9]);
});
test('3 lỗi liên tiếp mất ván; cú hợp lệ xoá lỗi', () => {
  const { g, w } = played('9', [3, 5, 9]);
  for (let i = 0; i < 2; i++) { const o = ev(g, w, {}); assert(!o.rackOver); if (i) assert(o.message.includes('Cảnh báo')); ev(g, w, { hit: 3, rails: [3] }); }
  assert.equal(g.fouls[0], 2); const o = ev(g, w, {}); assert(o.rackOver && o.rackWinner === 1);
  const q = played('9', [3, 9]); ev(q.g, q.w, {}); ev(q.g, q.w, { hit: 3, rails: [3] }); ev(q.g, q.w, { hit: 3, rails: [3] }); assert.equal(q.g.fouls[0], 0);
});
test('10 bi: 10 rơi lúc phá đặt lại và đánh tiếp', () => {
  const g = start('10'), w = mk(all[10]), o = ev(g, w, { hit: 1, pots: { 10: 1 } }); assert(o.continues && !o.rackOver); assert.deepEqual(o.spot, [10]); assert(g.needsCall);
});
test('10 bi: gọi đúng / sai lỗ / không gọi', () => {
  let { g, w } = played('10', [2, 5, 10]); let o = ev(g, w, { hit: 2, pots: { 2: 3 } }, { call: { ball: 2, pocket: 3 } }); assert(o.continues);
  ({ g, w } = played('10', [2, 5, 10])); o = ev(g, w, { hit: 2, pots: { 2: 3 } }, { call: { ball: 2, pocket: 1 } });
  assert(!o.continues && !o.foul && o.decision.type === 'wrongPot' && g.turn === 1); assert.deepEqual(o.wrongPotted, [2]);
  g.decide(w, 'pass'); assert.equal(g.turn, 0); assert.deepEqual(g.legalTargets(w), [5]);
  ({ g, w } = played('10', [2, 5, 10])); o = ev(g, w, { hit: 2, pots: { 2: 3 } }); assert(!o.continues);
});
test('10 bi: ăn 10 đã gọi thắng; 10 rơi không gọi đặt lại', () => {
  let { g, w } = played('10', [2, 10]); let o = ev(g, w, { hit: 2, pots: { 10: 3 } }, { call: { ball: 10, pocket: 3 } }); assert(o.rackOver && o.rackWinner === 0);
  ({ g, w } = played('10', [2, 5, 10])); o = ev(g, w, { hit: 2, pots: { 2: 1, 10: 3 } }, { call: { ball: 2, pocket: 1 } }); assert(o.continues); assert.deepEqual(o.spot, [10]);
  ({ g, w } = played('10', [2, 5, 10])); o = ev(g, w, { hit: 2, pots: { 10: 3 } }, { call: { ball: 2, pocket: 1 } }); assert(!o.rackOver && !o.continues); assert.deepEqual(o.spot, [10]);
});
test('10 bi: gọi thủ mà bi rơi thì mất lượt', () => {
  const { g, w } = played('10', [2, 5, 10]), o = ev(g, w, { hit: 2, pots: { 2: 3 } }, { call: { safety: true } }); assert(!o.continues && !o.foul && g.turn === 1 && o.stats.safety);
});
test('8 bi: phá ăn bi, bàn vẫn mở', () => {
  const g = start('8'), w = mk(all[8]), o = ev(g, w, { hit: 5, pots: { 3: 1 } }); assert(o.continues); assert.deepEqual(g.groups, [null, null]); assert(!g.canPushOut);
});
test('8 bi: phá sai, đối thủ có 3 lựa chọn', () => {
  for (const [id, turn, phase] of [['accept', 1, 'play'], ['rerack', 1, 'break'], ['rebreak', 0, 'break']]) {
    const g = start('8'), w = mk(all[8]), o = ev(g, w, { hit: 5, rails: [1, 2] });
    assert.equal(o.decision.type, 'illegalBreak'); assert.equal(g.phase, 'breakDecision'); assert.equal(g.turn, 1); assert.equal(o.decision.options.length, 3);
    const d = g.decide(w, id); assert.equal(g.turn, turn); assert.equal(g.phase, phase); assert.equal(d.rerack, phase === 'break');
  }
});
test('8 bi: 8 rơi lúc phá: đặt lại hoặc phá lại', () => {
  let g = start('8'), w = mk(all[8]), o = ev(g, w, { hit: 5, pots: { 8: 1 } }); assert.equal(o.decision.type, 'eightOnBreak'); assert.equal(g.turn, 0); assert(!o.rackOver);
  o = g.decide(w, 'spot8'); assert.deepEqual(o.spot, [8]); assert.equal(w.getBall(8).state, 'rest'); assert(g.turn === 0 && g.phase === 'play');
  g = start('8'); w = mk(all[8]); ev(g, w, { hit: 5, pots: { 8: 1 } }); o = g.decide(w, 'rerack'); assert(o.rerack && g.phase === 'break' && g.turn === 0 && w.balls.length === 16);
  g = start('8'); w = mk(all[8]); o = ev(g, w, { hit: 5, pots: { 8: 1, 0: 2 } }); assert.equal(o.decision.type, 'eightOnBreakFoul'); assert.equal(g.turn, 1);
  g.decide(w, 'spot8'); assert.equal(g.ballInHand, 'kitchen');
});
test('8 bi: scratch khi phá thì bi cái sau vạch, bi trong vạch không đánh thẳng được', () => {
  const pos = { 1: [-1, 0], 2: [0.3, 0], 9: [-0.9, 0.2] }, g = start('8'), w = mk(all[8], pos), o = ev(g, w, { hit: 5, pots: { 3: 1, 0: 2 } });
  assert(o.foul && !o.decision && g.turn === 1); assert.equal(g.ballInHand, 'kitchen');
  const t = g.legalTargets(w); assert(!t.includes(1) && !t.includes(9) && t.includes(2));
  const before = R.snapshot(w); const o2 = g.evaluate(w, shot(w, { hit: 1, hx: -0.97, rails: [1] }), { before }); assert.equal(o2.foul.code, 'kitchen');
});
test('8 bi: văng bi khi phá, đối thủ nhận bàn hoặc đặt sau vạch', () => {
  const g = start('8'), w = mk(all[8]), o = ev(g, w, { hit: 5, off: [4], rails: [1, 2, 3, 5] }); assert.equal(o.decision.type, 'breakFoul'); g.decide(w, 'kitchen'); assert.equal(g.ballInHand, 'kitchen');
});
test('8 bi: chia nhóm theo bi đã gọi, không chia khi gọi thủ hoặc sai lỗ', () => {
  let { g, w } = played('8', all[8]); let o = ev(g, w, { hit: 1, pots: { 12: 1, 3: 0 } }, { call: { ball: 12, pocket: 1 } });
  assert.deepEqual(g.groups, ['stripe', 'solid']); assert(o.continues);
  ({ g, w } = played('8', all[8])); o = ev(g, w, { hit: 1, pots: { 3: 0 } }, { call: { ball: 3, pocket: 1 } }); assert.deepEqual(g.groups, [null, null]); assert(!o.continues && !o.foul);
  ({ g, w } = played('8', all[8])); o = ev(g, w, { hit: 1, pots: { 3: 0 } }, { call: { ball: null, pocket: null, safety: true } }); assert.deepEqual(g.groups, [null, null]); assert(!o.continues);
});
test('8 bi: chạm nhầm nhóm, chạm 8 trước khi bàn mở', () => {
  let { g, w } = played('8', all[8]); assert.equal(ev(g, w, { hit: 8, rails: [8] }).foul.code, 'wrongBall');
  ({ g, w } = played('8', all[8])); g.groups = ['solid', 'stripe']; const o = ev(g, w, { hit: 12, pots: { 3: 1 } }, { call: { ball: 3, pocket: 1 } });
  assert.equal(o.foul.code, 'wrongBall'); assert.equal(g.ballInHand, 'anywhere'); assert.deepEqual(o.spot, []);
  assert.deepEqual(g.legalTargets(w), seq(9, 15));
});
test('8 bi: kết ván đúng/sai', () => {
  const end = (ids, o, call) => { const q = played('8', ids); q.g.groups = ['solid', 'stripe']; q.g._refresh(ids); assert(q.g.needsCall); return [ev(q.g, q.w, o, { call }), q.g]; };
  assert.equal(end([8, 12], { hit: 8, pots: { 8: 2 } }, { ball: 8, pocket: 2 })[0].rackWinner, 0);
  assert.equal(end([8, 12], { hit: 8, pots: { 8: 2 } }, { ball: 8, pocket: 1 })[0].rackWinner, 1);
  assert.equal(end([8, 12], { hit: 8, pots: { 8: 2 } }, null)[0].rackWinner, 1);
  assert.equal(end([8, 12], { hit: 8, pots: { 8: 2, 0: 1 } }, { ball: 8, pocket: 2 })[0].rackWinner, 1);
  assert.equal(end([8, 12], { hit: 8, off: [8] }, { ball: 8, pocket: 2 })[0].rackWinner, 1);
  assert.equal(end([3, 8, 12], { hit: 3, pots: { 8: 2 } }, { ball: 8, pocket: 2 })[0].rackWinner, 1);
  assert.equal(end([3, 8, 12], { hit: 3, pots: { 3: 1, 8: 2 } }, { ball: 3, pocket: 1 })[0].rackWinner, 1);
  const [o, g] = end([8, 12], { hit: 8, pots: { 0: 1 } }, { ball: 8, pocket: 2 }); assert(!o.rackOver && o.foul && g.ballInHand === 'anywhere');
});
test('8 bi: gọi bi của đối thủ mà rơi thì mất lượt, bi nằm lại dưới lỗ', () => {
  const { g, w } = played('8', all[8]); g.groups = ['solid', 'stripe'];
  const o = ev(g, w, { hit: 1, pots: { 9: 2 } }, { call: { ball: 9, pocket: 2 } }); assert(!o.foul && !o.continues && !o.stats.made && g.turn === 1); assert.deepEqual(o.wrongPotted, [9]);
});
test('8 bi: bàn mở chỉ còn bi 8, ăn đúng gọi là thắng', () => {
  let { g, w } = played('8', [8]); assert(g.needsCall); assert.equal(ev(g, w, { hit: 8, pots: { 8: 2 } }, { call: { ball: 8, pocket: 2 } }).rackWinner, 0);
  ({ g, w } = played('8', [8])); assert.equal(ev(g, w, { hit: 8, pots: { 8: 2 } }, { call: { ball: 8, pocket: 1 } }).rackWinner, 1);
});
test('8 bi không gọi lỗ: bi thường khỏi gọi, bi 8 vẫn phải gọi', () => {
  const { g, w } = played('8', [3, 8, 12], { callShot: false }); assert(!g.needsCall); g.groups = ['solid', 'stripe'];
  let o = ev(g, w, { hit: 3, pots: { 3: 1 } }); assert(o.continues && g.needsCall);
  o = ev(g, w, { hit: 8, pots: { 8: 1 } }); assert.equal(o.rackWinner, 1);
});
test('race-to, phá luân phiên / thắng phá', () => {
  for (const [rule, br] of [['winner', 0], ['alternate', 1]]) {
    const g = start('9', { breakRule: rule }), w = mk(all[9]); ev(g, w, { hit: 1, pots: { 9: 1 } }); assert.equal(g.phase, 'rackOver');
    assert(g.nextRack()); assert.equal(g.breaker, br); assert.equal(g.rackNo, 2); assert.equal(g.phase, 'break'); assert.equal(g.ballInHand, 'kitchen');
    g.turn = 0; const w2 = mk(all[9]), o = ev(g, w2, { hit: 1, pots: { 9: 1 } }); assert(o.matchOver && g.phase === 'matchOver' && g.matchWinner === 0 && !g.nextRack());
  }
});
test('đặt lại bi: chấm chân bàn, tránh chồng', () => {
  const { g } = played('9', [9]); let w = mk([9], { 0: [0, 0] }); let s = g.spotPosition(w, 9); assert.deepEqual(s, { x: T.footX, z: 0 });
  const pos = { 0: [T.footX, 0.01] }; seq(1, 8).forEach((i, k) => pos[i] = [T.footX + (k + 1) * 0.06, 0]); w = mk(seq(1, 9), Object.assign(pos, { 9: [0, 0.3] }));
  s = g.spotPosition(w, 9); for (const b of w.balls) if (b.id !== 9) assert(Math.hypot(b.pos.x - s.x, b.pos.z - s.z) >= 2 * T.R);
});
test('lưu và khôi phục', () => {
  const { g, w } = played('10', [2, 5, 10]); ev(g, w, { hit: 2, pots: { 5: 3 } }, { call: { ball: 2, pocket: 1 } });
  const h = R.restore(JSON.parse(JSON.stringify(g.serialize()))); assert.deepEqual(h.serialize(), g.serialize()); h.decide(w, 'play'); assert.equal(h.turn, 1); assert.equal(g.phase, 'pushDecision');
});
console.log('rules: ' + n + ' bài test đạt');
