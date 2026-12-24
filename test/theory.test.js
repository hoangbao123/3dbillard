// Kiểm thử mục Vật lý: node test/theory.test.js
// Số trong bài phải khớp công thức in trong bài (sai số ghi ở từng dòng), và đổi hằng số vật lý thì bài đổi theo.
'use strict';
for (const f of ['table', 'physics', 'rules', 'ai', 'career', 'theory']) require('../js/' + f + '.js');
const B = globalThis.Bida, T = B.Theory, D = B.Physics.DEFAULTS, C = B.Physics.CLOTHS, DEG = Math.PI / 180, R = B.Table.R, M = B.Table.MASS;
let fail = 0, count = 0;
const ok = (n, c, i) => { count++; if (!c) fail++; console.log((c ? '  ok   ' : '  SAI  ') + n + (i !== undefined ? '  [' + i + ']' : '')); };
const near = (n, v, want, tol) => ok(`${n} (±${tol})`, Math.abs(v - want) <= tol, v.toFixed(3) + ' so với ' + want.toFixed(3));
const cue = B.Career.CUES[0], speedOf = p => 5 * p, m = (id, v, o) => T.model(id, v, Object.assign({ cue, speedOf }, o)), N = (q, l) => q.nums.find(x => x.label === l);
const l0 = v => T.get('cong').model(Object.assign({ e: 0 }, v), T.envOf({ cue, speedOf })); // bỏ qua giới hạn thanh trượt
const head = s => console.log('\n' + s);

head('Chung: mọi bài chạy được ở mọi đầu thanh trượt, với mọi cơ');
for (const l of T.LESSONS) {
  let bad = '', worst = 0, n = 0;
  const vals = l.ctl.map(c => [c.min, c.def, c.max]), opts = l.opt ? l.opt.list.map(x => x[0]) : [0];
  for (const c of [B.Career.CUES[0], B.Career.CUES[7], B.Career.CUES[9]]) for (const o of opts) for (const a of vals[0]) for (const b of vals[1] || [0]) {
    const v = { [l.ctl[0].k]: a }; if (l.ctl[1]) v[l.ctl[1].k] = b; if (l.opt) v[l.opt.k] = o; const t = process.hrtime.bigint(), q = T.model(l.id, v, { cue: c, speedOf }); worst = Math.max(worst, Number(process.hrtime.bigint() - t) / 1e6); n++;
    const w = q && B.Physics.createWorld({ table: B.Table.make({}) });
    if (!q || q.F.length < 5 || !q.say || /NaN|undefined|Infinity/.test(q.say + JSON.stringify(q.nums.map(x => [String(x.game), String(x.ideal)])))) bad += JSON.stringify(v) + ' ';
    else { w.setBalls(q.go.balls); if (!q.go.balls.every(x => w.canPlace(x.id, x.x, x.z)) || !(q.go.p > 0 && q.go.p <= 1) || Math.abs(q.go.shot.speed - speedOf(q.go.p)) > 1e-9) bad += 'bàn ' + JSON.stringify(v) + ' '; }
  }
  ok(`${l.id}: ${n} thế, đủ khung hình, thế thử đặt được trên bàn`, !bad, bad || worst.toFixed(0) + ' ms chậm nhất');
}
ok('mỗi bài đủ hình, chữ, mẹo, công thức, chú thích', T.LESSONS.length === 8 && T.LESSONS.every(l => l.draw && l.text && l.tip && l.eq.length && l.ctl.length <= 2 && l.sym(Object.assign(T.envOf(), { pr: D })).length));

head('1. Lực');
{ const V = speedOf(.4), v = V * (1 + cue.eff) / (1 + M / cue.mass), q = m('luc', { p: 40 }); near('tốc độ bi, km/h', N(q, 'Bi cái').game, v * 3.6, .001); ok('bàn thật chạy ngắn hơn công thức không băng', q.rails > 0 && N(q, 'Quãng chạy').game < N(q, 'Quãng chạy').ideal); const s = m('luc', { p: 8 }); ok('cú nhẹ không chạm băng', !s.rails); near('khi đó quãng chạy khớp công thức, m', N(s, 'Quãng chạy').game, N(s, 'Quãng chạy').ideal, .01); }
head('2. Trượt rồi lăn');
{ const q = m('lan', { b: 0, p: 40 }), v = q.v0; near('còn 5/7, %', N(q, 'Tốc độ còn').game, 500 / 7, .1); near('quãng trượt 12v²/49μg, cm', N(q, 'Quãng trượt').game, 1200 * v * v / (49 * C.fast.muSlide * D.g), .5); near('chạm 2/5 R thì lăn ngay, cm', N(m('lan', { b: 40 }), 'Quãng trượt').game, 0, .1); for (const b of [-50, 20, 50]) { const x = m('lan', { b, p: 40 }); near(`b = ${b}%: tốc độ lăn, km/h`, N(x, 'Lúc lăn đều').game, N(x, 'Lúc lăn đều').ideal, .02); } }
head('3. Góc cắt');
for (const f of [75, 50, 25]) { const q = m('goccat', { f }), z = m('goccat', { f }, { params: { muB0: 0, muB1: 0, eBall: 1 } }); near(`${f}%: góc cắt = asin(1 − độ dày), độ`, N(q, 'Góc cắt').game, Math.asin(1 - f / 100) / DEG, 1e-6); near('  hướng bi mục tiêu gần đường nối tâm, độ', N(q, 'Bi mục tiêu đi').game, N(q, 'Góc cắt').game, 5.5); ok('  tách nhỏ hơn 90° nhưng gần 90°', N(q, 'Hai bi tách').game < 90 && N(q, 'Hai bi tách').game > 78, N(q, 'Hai bi tách').game.toFixed(1)); near('  bi trơn, nảy tuyệt đối thì đúng 90°', N(z, 'Hai bi tách').game, 90, .6); }
ok('chạm đầy: bi cái còn dưới 5% tốc độ', N(m('goccat', { f: 100 }), 'Bi cái còn').game < .05 * N(m('goccat', { f: 100 }), 'Bi mục tiêu').game);
head('4. Cule, trô');
{ const dry = { params: { muB0: 0, muB1: 0 } }; for (const b of [-45, 0, 40]) { near(`đầy bi, b = ${b}%: tốc độ sau, km/h`, N(m('cule', { b }), 'Tốc độ sau đó').game, N(m('cule', { b }), 'Tốc độ sau đó').ideal, .35); near('  bỏ ma sát hai bi thì khớp', N(m('cule', { b }, dry), 'Tốc độ sau đó').game, N(m('cule', { b }, dry), 'Tốc độ sau đó').ideal, .04); }
  const roll = m('cule', { b: 40, n: 1 }); near('bi lăn, nửa bi: tan θ = sinφcosφ/(sin²φ+2/5), độ', N(roll, 'Bi cái đi lệch').game, Math.atan2(.5 * Math.cos(30 * DEG), .25 + .4) / DEG, 2.5);
  const K = [30, 60, 100, 160].map(d => m('cule', { b: -45, d }).K); ok('trô mòn dần theo khoảng cách', K.every((k, i) => !i || k > K[i - 1]), K.map(k => k.toFixed(2)).join(' ')); ok('gần thì lùi, xa thì không', /lùi/.test(m('cule', { b: -45, d: 30 }).say) && !/lùi/.test(m('cule', { b: -15, d: 160 }).say)); }
// Đem ra bàn thật: bi cái không rơi lỗ, chạy đúng quãng đã ghi trong bài (sai số 1 cm) tới lúc dừng hoặc tới băng đầu tiên
{ const mk = c => { const g = c.mass * (1 + c.eff) / (c.mass + M); return p => { const top = c.maxSpeed * g, k = Math.min(8.5, top - .12); return (.12 + k * p ** 1.7 + (top - .12 - k) * p ** 6.5) / g; }; };
  for (const [ci, cloth, params, name] of [[0, 'fast', {}, 'nỉ nhanh'], [9, 'fast', { eCushion: .99, eCushionV: .02 }, 'cơ khoẻ, băng nảy'], [0, 'slow', { eCushion: .92 }, 'nỉ chậm, băng lì']]) {
    const c = B.Career.CUES[ci], o = { cue: c, cloth, params, speedOf: mk(c) }; let n = 0, worst = 0, bad = '', rails = 0;
    for (const h of [0, 1]) for (let b = -50; b <= 50; b += 10) for (let d = 20; d <= 160; d += 10) {
      const q = T.model('cule', { b, d, n: h }, o), w = B.Physics.createWorld({ table: B.Table.make({}), cloth, params }), s = q.go.shot; n++; w.setBalls(q.go.balls);
      w.strike({ dir: s.dir, a: 0, b: s.b, speed: s.speed, elev: Math.max(s.elev, B.AI.minElev(w, s.dir, s.b, 0)), chalk: 1, cue: { mass: c.mass, eff: c.eff, squirt: c.squirt, tipFriction: c.tipFriction } });
      const ev = w.simulate(60), i = ev.findIndex(x => x.type === 'ball'), t = q.go.balls[1], a = Math.atan2(t.z - ev[i].z, t.x - ev[i].x), x = t.x - 2 * R * Math.cos(a), z = t.z - 2 * R * Math.sin(a), nx = ev.slice(i + 1).find(y => y.type === 'ball' || y.type === 'cushion' && y.ball === 0), e = nx || w.getBall(0).pos;
      // điểm chạm băng nằm trên mặt băng, tâm bi cách đó một bán kính theo phương vuông góc
      const nX = nx && Math.abs(nx.x) > B.Table.make({}).a - .01, ex = e.x - (nX ? R * Math.sign(e.x) : 0), ez = e.z - (nx && !nX ? R * Math.sign(e.z) : 0), er = Math.abs(Math.hypot(ex - x, ez - z) - q.run); worst = Math.max(worst, er); rails += !!nx;
      if (w.getBall(0).state !== 'rest' || er > .01 || !!nx !== /chạm băng/.test(q.say)) bad += JSON.stringify([h, b, d, w.getBall(0).state, er.toFixed(3)]) + ' '; }
    ok(`thử trên bàn, ${name}: ${n} thế, bi cái không rơi, quãng chạy khớp hình trong 1 cm`, !bad, bad || `lệch nhiều nhất ${(worst * 100).toFixed(2)} cm, ${rails} thế chạm băng`); } }
head('5. Băng'); // vào xiên từ khoảng 50° trở lên, bi áp phê nghịch rời băng hẹp hơn nhưng trượt cong trên nỉ rồi rộng hơn chút: chỉ kiểm lúc rời băng
for (const g of [15, 35, 55]) { const t = m('bang', { a: 40, g }), z = m('bang', { a: 0, g }), n = m('bang', { a: -40, g }); near(`góc vào đúng ${g}°`, N(t, 'Góc vào').game, g, .5); ok('  thuận mở góc' + (g < 45 ? ', nghịch khép góc' : ', nghịch khép góc ngay lúc rời băng'), t.out > z.out && (g < 45 ? n.out < z.out : n.now < z.now), [n, z, t].map(q => (q.out / DEG).toFixed(0)).join(' < ')); ok('  thuận giữ tốc độ hơn nghịch', t.keep > z.keep && t.keep > n.keep && t.keep < 1, [n, z, t].map(q => (100 * q.keep).toFixed(0)).join(', ')); }
ok('áp phê phải khi bi bật sang phải là áp phê thuận', m('bang', { a: 40 }).s.a > 0 && m('bang', { a: 40 }).in > 0);
{ let bad = '', n = 0, back = 0, same = 0; for (let g = 10; g <= 65; g += 5) for (let a = -50; a <= 50; a += 5) { const q = m('bang', { a, g }), o = N(q, 'Góc ra'), s = q.say; n++; const rev = q.out < -.5 * DEG; back += rev; same += a && !rev && Math.abs(q.dif) < 1;
    if (o.game < 0 || q.keep > (g < 55 ? 1 : 1.05) || /[−-]\d/.test(s) || /(thêm|lại) 0°/.test(s) || rev !== /bật ngược về phía bi tới/.test(s) || a && !rev && (Math.abs(q.dif) < 1) !== /gần như không đổi góc ra/.test(s)) bad += JSON.stringify([a, g, s]) + ' '; }
  ok(`${n} thế: không số âm, không "0°", tốc độ còn dưới 100% (vào rất xiên, thuận 50%: tới 104% vì xoáy đổi thành tốc độ)`, !bad && back && same, bad || `${back} thế bật ngược, ${same} thế gần như không đổi`); }
head('6. Lệch cơ và cong');
{ const l = T.get('cong'), g = m('cong', {}).go, w = B.Physics.createWorld({ table: B.Table.make({}) }); w.setBalls(g.balls); const lo = B.AI.minElev(w, 0, 0, 0) / DEG; ok('thanh Nâng cơ bắt đầu từ mức bàn cho phép', l.ctl[1].min === Math.ceil(lo) && l.ctl[1].def >= lo && l.seen.includes(l.ctl[1].min + '°'), lo.toFixed(2) + '° → ' + l.ctl[1].min + '°'); ok('mức cũ thấp hơn thì kéo về trong thanh', T.fit(l, { a: 10, e: 0 }).e === l.ctl[1].min); }
{ const q = l0({ a: 50 }); near('lệch ở nửa bán kính = số ghi của cơ, độ', N(q, 'Bi lệch lúc rời cơ').game, cue.squirt, .01); ok('áp phê phải thì lệch trái', q.z1 < 0); near('cơ nằm ngang: đi thẳng, cm', N(q, 'Lệch ở 1 m').game, N(q, 'Lệch ở 1 m').ideal, .05); for (const e of [4, 20, 45, 70]) { const x = m('cong', { a: 40, e }); near(`nâng ${e}°: hướng cuối, độ`, N(x, 'Hướng cuối').game, N(x, 'Hướng cuối').ideal, .3); } ok('nâng cơ thì cong về phía áp phê', m('cong', { a: 40, e: 45 }).z1 > 0 && m('cong', { a: -40, e: 45 }).z1 < 0); }
head('7. Bi kéo bi');
for (const f of [75, 50, 25]) for (const a of [-20, 0, 20]) { const q = m('keo', { f, a }); near(`${f}%, áp phê ${a}: độ lệch, độ`, N(q, 'Lệch khỏi nối tâm').game, N(q, 'Lệch khỏi nối tâm').ideal, .1); }
ok('không áp phê thì cắt thiếu', m('keo', { f: 50 }).thr < 0); { const a = [0, 5, 10, 15, 20, 25, 30, 35].map(x => Math.abs(m('keo', { f: 50, a: x }).thr) / DEG); ok('có một mức áp phê ngoài làm hết lệch', Math.min(...a.slice(1)) < a[0] / 2, a.map(x => x.toFixed(1)).join(' ')); }
ok('cắt thiếu có giải nghĩa', /cắt thiếu: đi dày hơn chỗ ngắm/.test(m('keo', { f: 50 }).say)); ok('đang quay tới có giải nghĩa', /quay tới nhưng chưa đủ để lăn đều/.test(m('cule', { b: 0, d: 60 }).say)); ok('jun có giải nghĩa', /jun \(đơn vị năng lượng\)/.test(m('nangluong', {}).say));
head('8. Năng lượng');
for (const p of [15, 50, 90]) { const q = m('nangluong', { p }), s = q.nums.reduce((x, n) => x + n.game, 0), S = q.S; near(`lực ${p}%: các phần cộng lại, %`, s, 100, .3); ok('  phần mất chỉ tăng theo thời gian', S.every((r, i) => !i || r.slice(1).every((x, j) => x >= S[i - 1][j + 1] - .004))); }
ok('cú mạnh mất nhiều vào băng hơn cú nhẹ', m('nangluong', { p: 90 }).out.bang / m('nangluong', { p: 90 }).E0 > m('nangluong', { p: 15 }).out.bang / m('nangluong', { p: 15 }).E0);

head('Đổi hằng số vật lý thì bài đổi theo');
const dif = (n, id, v, l, params, o) => { const a = m(id, v, o), b = m(id, v, Object.assign({}, o, { params })), x = N(a, l).game, y = N(b, l).game; ok(`${n}: ${l}`, Math.abs(x - y) > .02 * Math.abs(x) + 1e-6, x.toFixed(2) + ' → ' + y.toFixed(2)); return b; };
dif('cản lăn gấp đôi', 'luc', { p: 40 }, 'Quãng chạy', { muRoll: .02 }); { const q = dif('ma sát trượt gấp đôi', 'lan', { b: 0 }, 'Quãng trượt', { muSlide: .4 }); near('  công thức cũng đổi theo, cm', N(q, 'Quãng trượt').game, N(q, 'Quãng trượt').ideal, .5); }
dif('bi trơn', 'goccat', { f: 50 }, 'Hai bi tách', { muB0: 0, muB1: 0, eBall: 1 }); dif('nỉ bám hơn', 'cule', { b: -45 }, 'Xoáy lúc chạm', { muSlide: .4 }); dif('băng kém nảy', 'bang', { a: 0 }, 'Tốc độ còn', { eCushion: .6 }); dif('nỉ bám hơn', 'cong', { a: 40, e: 20 }, 'Lệch ở 1 m', { muSlide: .4 }); dif('bi trơn', 'keo', { f: 50 }, 'Lệch khỏi nối tâm', { muB0: 0, muB1: 0 }); dif('băng kém nảy', 'nangluong', { p: 60 }, 'Băng', { eCushion: .6 });
{ const e = Object.assign({ cue, speedOf }, { params: { eBall: .8, muSlide: .33 } }), E = T.envOf(e); E.pr = T.params(E); const s = T.LESSONS.map(l => l.sym(E).join()).join(); ok('số trong chú thích ký hiệu cũng đọc từ vật lý', /0,80/.test(s) && /0,33/.test(s)); }
ok('đổi nỉ thì đổi số', N(m('lan', {}, { cloth: 'slow' }), 'Quãng trượt').game < N(m('lan', {}), 'Quãng trượt').game); near('đổi cơ thì đổi độ lệch, độ', N(m('cong', { a: 50 }, { cue: B.Career.CUES[5] }), 'Bi lệch lúc rời cơ').game, B.Career.CUES[5].squirt, .01);
console.log(`\n${count - fail}/${count} đạt`); process.exit(fail ? 1 : 0);
