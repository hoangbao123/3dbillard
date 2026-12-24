'use strict';
require('../js/table.js'); require('../js/physics.js'); require('../js/rules.js'); require('../js/career.js');
const assert = require('assert'), B = globalThis.Bida, C = B.Career;
let n = 0; const test = (name, f) => { try { f(); n++; } catch (e) { console.error('HỎNG:', name); throw e; } };
let seed = 7; const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const store = v => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });

test('dữ liệu cửa hàng', () => {
  assert(C.CUES.length >= 8); const uniq = a => assert.equal(new Set(a).size, a.length);
  uniq(C.CUES.map(c => c.id)); uniq(C.CLOTHS.concat(C.TABLES).map(c => c.id));
  for (const c of C.CUES) { for (const k of ['mass', 'squirt', 'tipFriction', 'eff', 'maxSpeed', 'price', 'level']) assert(isFinite(c[k]), c.id + k);
    for (const k of ['shaft', 'forearm', 'wrap', 'butt', 'ring', 'tip']) assert(/^#[0-9a-f]{6}$/.test(c.look[k])); if (c.kind !== 'jump') assert(c.mass >= 0.51 && c.mass <= 0.6); }
  const k = id => C.cueOf(id); assert(k('carbon').squirt < k('ghep').squirt && k('ghep').squirt < k('quan').squirt); assert(k('phacung').maxSpeed > k('rong').maxSpeed);
});
test('dữ liệu giải', () => {
  assert(C.TOURNAMENTS.length >= 7); assert.deepEqual([...new Set(C.TOURNAMENTS.map(t => t.game))].sort(), ['10', '8', '9']);
  for (const t of C.TOURNAMENTS) { assert.equal(t.field.length, t.size - 1, t.id); assert.equal(t.prizes.length, Math.log2(t.size)); assert.equal(new Set(t.field.map(o => o.name)).size, t.size - 1, t.id);
    for (const o of t.field) assert(o.level in C.RATING); assert(B.Table.SIZES[t.tableSize] && B.Table.MOUTHS[t.pocket]); assert(t.prizes[t.prizes.length - 1] > t.entry * 3); }
});
test('cấp độ', () => { assert.equal(C.levelOf(0).level, 1); assert.equal(C.levelOf(99).level, 1); assert.deepEqual([C.levelOf(100).level, C.levelOf(100).into], [2, 0]); assert(C.levelOf(NaN).level === 1 && C.levelOf(1e9).title === 'Bất tử trên nỉ xanh'); });
test('lưu khi localStorage ném lỗi, hỏng hoặc thiếu trường', () => {
  store({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } });
  const p = C.fresh(); p.coins = 777; assert.equal(C.save(p), false); assert.equal(C.load().coins, 777);
  const m = {}; store({ getItem: k => m[k] || null, setItem: (k, v) => { m[k] = v; } });
  assert.equal(C.save(p), true); assert.deepEqual(C.load(), p);
  m[C.KEY] = '{hỏng'; assert.deepEqual(C.load(), C.fresh());
  m[C.KEY] = JSON.stringify({ v: 1, coins: 'abc', xp: 250, cues: ['carbon', 'ma'], cue: 'carbon', breakCue: 'ma', stats: { pots: 5 }, tour: { id: 'hem8' } });
  const q = C.load(); assert.equal(q.coins, 350); /* 300 mặc định + hoàn lệ phí giải hỏng */ assert.deepEqual(q.cues, ['quan', 'carbon']); assert(q.cue === 'carbon' && q.breakCue === 'quan' && q.stats.pots === 5 && q.stats.balls === 0 && q.tour === null && q.settings);
});
test('mua và dùng', () => {
  const p = C.fresh(); assert(!C.buy(p, 'cue', 'phong').ok); p.coins = 2000; assert(C.buy(p, 'cue', 'phong').ok); assert.equal(p.coins, 1550); assert(!C.buy(p, 'cue', 'phong').ok);
  assert(!C.buy(p, 'cue', 'phacung').ok); p.xp = 500; assert(C.buy(p, 'cue', 'phacung').ok); assert(C.equip(p, 'cue', 'phacung').ok); assert(p.cue === 'quan' && p.breakCue === 'phacung');
  assert(C.equip(p, 'cue', 'phong').ok && p.cue === 'phong'); assert(!C.equip(p, 'cue', 'carbon').ok);
  assert(C.buy(p, 'cloth', 'xanhdem').ok && C.equip(p, 'cloth', 'xanhdem').ok); assert.equal(p.theme.cloth, '#1c3557'); assert(!C.buy(p, 'cloth', 'zzz').ok);
});
const cfgG = (ai, race, sc, w) => ({ players: [{ name: 'a', ai: null }, { name: 'b', ai }], raceTo: race, score: sc, matchWinner: w });
test('thưởng cú và thống kê', () => {
  const p = C.fresh(), o = { rackOver: false, stats: { player: 0, made: true, attempt: true, potCount: 1, cut: 60, dist: 1, bank: 0, kick: 0, english: 0, run: 1 } };
  const r = C.rewardShot(p, o); assert(r.some(x => x.label === 'Cắt mỏng')); assert.equal(p.coins, 300 + r.reduce((t, x) => t + x.coins, 0));
  C.rewardShot(p, { stats: { player: 0, attempt: true, made: false, run: 0 } }); assert.equal(p.stats.attempts, 2); assert.equal(p.stats.pots, 1);
  assert.deepEqual(C.rewardShot(p, { stats: { player: 1, made: true, attempt: true, potCount: 1 } }), []); assert.equal(p.stats.attempts, 2);
  C.rewardShot(p, { rackOver: true, rackWinner: 0, stats: { player: 0, made: true, attempt: true, potCount: 1, run: 8, breakAndRun: true, runOut: true } }); assert(p.stats.runOuts === 1 && p.stats.breakAndRuns === 1 && p.stats.racksWon === 1);
  const got = C.checkAchievements(p).map(a => a.id); assert(got.includes('pot1') && got.includes('bnr')); assert.deepEqual(C.checkAchievements(p), []); assert(C.summary(p).length >= 10);
});
test('thưởng trận', () => {
  const p = C.fresh(); const r = C.rewardMatch(p, cfgG('kha', 3, [3, 0], 0)); assert(r.won && r.coins > 0 && p.stats.streak === 1 && r.levelUp); C.rewardMatch(p, cfgG('kha', 3, [1, 3], 1)); assert.equal(p.stats.streak, 0);
  const c = p.coins; C.rewardMatch(p, cfgG(null, 3, [3, 0], 0)); assert.equal(p.coins, c); assert(C.ACHIEVEMENTS.length >= 15);
  const d = C.recordDrill(p, 'x', 2); assert.equal(d.coins, 20); assert.equal(C.recordDrill(p, 'x', 1).coins, 0); assert.equal(C.recordDrill(p, 'x', 3).coins, 10);
});
test('người mới vào được giải đầu; đánh hết mọi giải; lưu giữa chừng', () => {
  let p = C.fresh(); assert(C.startTournament(p, 'hem8', rng).ok); assert(!C.startTournament(p, 'hem8', rng).ok); assert(!C.startTournament(C.fresh(), 'thienha').ok);
  for (const T of C.TOURNAMENTS) {
    p = C.fresh(); p.coins = 1e5; p.xp = 1e5; assert(C.startTournament(p, T.id, rng).ok); let k = 0, m;
    while ((m = C.currentMatch(p))) {
      assert.equal(m.cfg.game, T.game); assert(m.opponent.name && m.opponent.level); const b = C.bracket(p); assert.equal(b.length, Math.log2(T.size)); assert.equal(b[b.length - 1].length, 1);
      p = C.migrate(JSON.parse(JSON.stringify(p))); assert.deepEqual(C.currentMatch(p).opponent, m.opponent);
      const r = C.reportMatch(p, true, [T.raceTo, 1], rng); assert(r.roundWon && r.prize === T.prizes[k]); k++; assert(k < 6); if (!C.currentMatch(p)) assert(r.champion);
    }
    assert.equal(k, Math.log2(T.size)); assert(p.tour === null && p.stats.tourWon === 1 && p.trophies[T.id] === 1);
    C.startTournament(p, T.id, rng); const r = C.reportMatch(p, false, [0, T.raceTo], rng); assert(r.eliminated && !p.tour && r.winnerName); const b = C.bracket(p); assert(b.every(R => R.every(m => m.winner)));
  }
});
test('kinh tế: thắng nửa số trận vẫn mở được giải kế', () => {
  // mô phỏng người mới thắng 60% trận: không cháy túi và lên cấp 4 trong hợp lý
  let sum = 0;
  for (let i = 0; i < 200; i++) { const p = C.fresh(); let m = 0;
    while (C.levelOf(p.xp).level < 4 && m < 200) {
      if (!p.tour && !C.startTournament(p, C.levelOf(p.xp).level >= 2 && p.coins > 300 ? 'bendo' : 'hem8', rng).ok) { C.rewardMatch(p, cfgG('tap', 2, [2, 1], rng() < 0.6 ? 0 : 1)); m++; continue; }
      const w = rng() < 0.6, sc = w ? [2, 1] : [1, 2]; const cm = C.currentMatch(p); C.rewardMatch(p, cfgG(cm.opponent.level, 2, sc, w ? 0 : 1)); C.reportMatch(p, w, sc, rng); m++; }
    assert(m < 200); sum += m; }
  assert(sum / 200 < 25, 'lên cấp 4 quá chậm: ' + sum / 200);
});
test('save giải đấu hỏng: bỏ giải, hoàn lệ phí, không sập', () => {
  const p = C.fresh(); p.coins = 1000; p.xp = 5000; C.startTournament(p, 'bendo', rng); C.reportMatch(p, true, [3, 1], rng);
  const J = JSON.stringify(p), T = C.TOURNAMENTS.find(t => t.id === 'bendo'), c = p.coins; assert(C.currentMatch(C.migrate(JSON.parse(J))));
  const muts = [t => t.round = 0.5, t => t.round = 9, t => t.rounds = [], t => t.rounds = [[]], t => t.rounds[0][1].winner = 99, t => t.rounds[1][0].winner = 0, t => t.rounds[1][0].a = 1, t => t.rounds[0][0].winner = null,
    t => t.players[1] = {}, t => t.players[2].level = 'x', t => t.rounds[1][0].sa = 'x', t => t.rounds[1] = [{ a: 2, b: 4, sa: 0, sb: 0, winner: null }]];
  muts.forEach((f, i) => { const o = JSON.parse(J); f(o.tour); const q = C.migrate(o); assert.equal(q.tour, null, 'mut ' + i); assert.equal(q.coins, c + T.entry); C.bracket(q); });
  const o = JSON.parse(J); o.tour.prize = 'x'; const q = C.migrate(o); assert.equal(q.tour.prize, T.prizes[0]); assert.equal(C.reportMatch(q, true, [3, 0], rng).total, T.prizes[0] + T.prizes[1]);
  C.reportMatch(q, false, [0, 3], rng); assert(C.migrate(JSON.parse(JSON.stringify(q))).lastTour); // giải đã xong vẫn đọc lại được
  // ngẫu nhiên phá từng trường
  for (let i = 0; i < 4000; i++) { const x = JSON.parse(J); let cur = x; for (;;) { const ks = Object.keys(cur); if (!ks.length) break; const k = ks[Math.floor(rng() * ks.length) % ks.length]; if (cur[k] && typeof cur[k] === 'object' && rng() < 0.8) { cur = cur[k]; continue; } cur[k] = [null, 'x', -1, 1e9, {}, [], true, 0.5][Math.floor(rng() * 7.99)]; break; }
    const r = C.migrate(x); C.bracket(r); C.summary(r); C.checkAchievements(r); if (r.tour) { assert(C.currentMatch(r)); C.reportMatch(r, rng() < 0.5, null, rng); } assert(isFinite(r.coins) && isFinite(r.xp)); }
});
test('cố thua không ra xu; thua sát có chút thưởng', () => {
  const p = C.fresh(), r = C.rewardMatch(p, cfgG('vodich', 1, [0, 1], 1)); assert(r.coins === 0 && r.xp === 0 && p.coins === 300);
  const s = C.rewardMatch(p, cfgG('vodich', 5, [4, 5], 1)); assert(s.coins > 0 && s.coins < C.rewardMatch(p, cfgG('vodich', 5, [5, 4], 0)).coins / 4);
});
test('sao bài tập luôn là số nguyên 0..3', () => {
  const p = C.migrate({ drills: { a: 3e9, b: -5, c: 'x', d: 2.7, e: null } }); assert.deepEqual(p.drills, { a: 3, d: 2 });
  assert.equal(C.recordDrill(p, 'z', 99).stars, 3); assert.equal(C.recordDrill(p, 'y', 1.9).stars, 1); assert.equal(C.recordDrill(p, 'w', NaN).coins, 0);
});
test('danh hiệu còn mới tới tận cấp cao, cấp cũ không đổi', () => {
  let xp = 0; const t = {}; for (let l = 1; l <= 95; l++) { const q = C.levelOf(xp); assert.equal(q.level, l); (t[q.title] = t[q.title] || []).push(l); xp += q.need; }
  for (const k in t) if (t[k][0] < 75) assert(t[k].length <= 15, k); assert(Object.keys(t).length >= 15); assert.equal(C.levelOf(9450).level, 19);
});
test('cơ khác nhau thấy được; số trong cửa hàng đúng với vật lý', () => {
  const P = B.Physics, T = B.Table.make(), k = C.cueOf;
  for (const c of C.CUES) {
    const w = P.createWorld({ table: T }), go = a => { w.setBalls([{ id: 0, x: 0, z: 0 }]); return w.strike({ dir: 0, elev: 0, speed: c.maxSpeed, a, b: 0, cue: c }); };
    const v = go(0).ballSpeed; assert(Math.abs(v - C.ballSpeed(c)) < 0.02, c.id + ' ' + v + ' ' + C.ballSpeed(c)); assert(Math.abs(Math.abs(go(0.5).squirt) * 180 / Math.PI - c.squirt) < 0.05, c.id + ' squirt');
    if (c.kind === 'break') assert(v >= 12 && v <= 13, c.id + v); else assert(v >= 8.8 && v <= 10.6, c.id + v);
    const f = C.cueFacts(c); assert(f.length >= 5 && f.every(o => o.label && typeof o.value === 'string' && !/NaN|undefined/.test(o.value))); assert(c.chalkUse > 0);
  }
  for (const c of C.CUES) assert(c.squirt >= 1.5 && c.squirt <= 3, c.id + ': squirt ngoài khoảng đo thật');
  const order = ['quan', 'phong', 'ghep', 'carbon', 'rong'].map(k); for (let i = 1; i < order.length; i++) assert(order[i].squirt < order[i - 1].squirt && order[i].tipFriction > order[i - 1].tipFriction && C.ballSpeed(order[i]) > C.ballSpeed(order[i - 1]) && order[i].chalkUse <= order[i - 1].chalkUse, 'cơ đắt hơn phải tốt hơn: ' + order[i].id);
  assert(k('quan').squirt - k('rong').squirt >= 1); assert(P.safeOffset(k('mem'), 0) - P.safeOffset(k('quan'), 0) > 0.1); assert(C.ballSpeed(k('rong')) - C.ballSpeed(k('quan')) > 1.2);
});
console.log('career: ' + n + ' bài test đạt');
