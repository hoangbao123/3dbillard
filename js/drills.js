// Bài luyện tập. Thế bi đặt theo hình học bàn 9 ft; cú mẫu (SUGGEST) do test/drills.test.js --tune tìm bằng vật lý thật.
(function (B) {
  'use strict';
  const T = B.Table.make({ size: '9ft', pocket: 'standard' }), R = T.R, rad = Math.PI / 180;
  const TABLE = { size: '9ft', pocket: 'standard', cloth: 'fast' };
  const r4 = v => Math.round(v * 1e4) / 1e4;

  // Bi cái đứng cách bi ma `dist` mét, đánh bi ở (x,z) vào lỗ pid với góc cắt `cut` độ (dấu = bên nào)
  function shotTo(pid, x, z, cut, dist) {
    const p = T.pockets[pid], u = Math.atan2(p.aimZ - z, p.aimX - x), t = u + cut * rad;
    return { id: 0, x: r4(x - 2 * R * Math.cos(u) - dist * Math.cos(t)), z: r4(z - 2 * R * Math.sin(u) - dist * Math.sin(t)) };
  }
  // Điểm trên đường bi mục tiêu -> lỗ, tính từ vị trí bi ma; along âm là phía sau
  function onLine(pid, x, z, along) {
    const p = T.pockets[pid], u = Math.atan2(p.aimZ - z, p.aimX - x);
    return { x: r4(x + (along - 2 * R) * Math.cos(u)), z: r4(z + (along - 2 * R) * Math.sin(u)) };
  }
  const zone = (p, r) => ({ x: p.x, z: p.z, r });

  // ---- Chấm bài ----
  function read(world, events) {
    const c = world.getBall(0), s = { first: null, before: 0, cueRails: 0, pots: {}, rails: {}, touched: {}, scratch: c.state === 'pocketed' || c.state === 'off' || c.state === 'fall', off: false, cue: null, driven: {} };
    for (const e of events) {
      if (e.type === 'cue') s.cue = e;
      else if (e.type === 'ball') {
        if (e.a === 0 || e.b === 0) { const o = e.a || e.b; s.touched[o] = true; if (s.first === null) s.first = o; }
      } else if (e.type === 'cushion') {
        if (e.ball === 0) { s.cueRails++; if (s.first === null) s.before++; } else { s.driven[e.ball] = 1; if (e.kind === 'rail' && e.v > 0.2) s.rails[e.ball] = (s.rails[e.ball] || 0) + 1; }
      } else if (e.type === 'pocket') s.pots[e.ball] = e.pocket;
      else if (e.type === 'off') s.off = true;
    }
    s.x = c.pos.x; s.z = c.pos.z; s.n = Object.keys(s.pots).filter(k => k !== '0').length;
    return s;
  }
  const no = text => ({ ok: false, stars: 0, text });
  const yes = (stars, text) => ({ ok: stars > 0, stars, text });
  const cm = d => Math.round(d * 100) + ' cm';
  function byZone(s, t, r) {
    const d = Math.hypot(s.x - t.x, s.z - t.z);
    if (d <= r) return yes(3, 'Bi cái dừng ngay trong vòng. Chuẩn!');
    if (d <= r * 1.7) return yes(2, 'Tốt, chỉ lệch tâm vòng ' + cm(d) + '.');
    if (d <= r * 3) return yes(1, 'Ăn bi rồi, nhưng bi cái còn cách tâm vòng ' + cm(d) + '.');
    return no('Bi cái dừng cách tâm vòng ' + cm(d) + '. Chỉnh lực và điểm chạm.');
  }
  // Ăn bi `ball` vào lỗ `pocket` rồi đưa bi cái vào vòng
  const potZone = (ball, pocket, extra) => function (world, events) {
    const s = read(world, events);
    if (s.scratch) return no(s.off ? 'Bi cái văng khỏi bàn.' : 'Bi cái rơi lỗ. Coi chừng lực.');
    if (s.first !== null && s.first !== ball) return no('Phải chạm bi ' + ball + ' trước.');
    if (s.pots[ball] === undefined) return no('Bi ' + ball + ' chưa vào lỗ. Ngắm lại đã.');
    if (pocket != null && s.pots[ball] !== pocket) return no('Bi ' + ball + ' vào nhầm lỗ.');
    const bad = extra && extra(s); if (bad) return yes(1, bad);
    return byZone(s, this.target, this.target.r);
  };
  const side = (sign, name) => s => s.cue && s.cue.a * sign < 0.15 ? 'Ăn được, nhưng bài này phải dùng ' + name + '.' : null;
  const kick = n => function (world, events) {
    const s = read(world, events);
    if (s.scratch) return no('Bi cái rơi lỗ.');
    if (s.touched[2] && s.first === 2) return no('Chạm bi cản mất rồi.');
    if (s.first !== 1) return no('Chưa chạm được bi 1.');
    if (s.before < n) return yes(1, 'Có chạm bi 1 nhưng mới qua ' + s.before + ' băng, bài yêu cầu ' + n + ' băng.');
    if (s.before > n && s.pots[1] !== undefined) return yes(2, 'Ăn được nhưng đi tới ' + s.before + ' băng, bài yêu cầu ' + n + '.');
    return s.pots[1] !== undefined ? yes(3, 'Chạm ' + s.before + ' băng rồi ăn luôn bi 1. Đẹp!') : yes(2, 'Đủ băng và chạm bi 1. Thêm chút nữa là ăn.');
  };
  const bank = function (world, events) {
    const s = read(world, events);
    if (s.first !== 1) return no('Chưa chạm bi 1.');
    if (s.pots[1] === undefined) return s.rails[1] ? no('Bi 1 đã ra băng nhưng chưa vào lỗ. Chỉnh độ dày.') : no('Bi 1 chưa chạm băng.');
    if (!s.rails[1]) return yes(1, 'Ăn được nhưng không qua băng.');
    if (s.scratch) return yes(1, 'Bank vào rồi, tiếc là bi cái cũng rơi.');
    return yes(s.pots[1] === this.pocket ? 3 : 2, s.pots[1] === this.pocket ? 'Bank đúng lỗ. Tuyệt!' : 'Bank vào, nhưng sang lỗ khác.');
  };
  const breaking = function (world, events) {
    const s = read(world, events), driven = Object.keys(s.driven).length;
    if (s.scratch) return no('Bi cái rơi lỗ khi phá.');
    if (this.lead && s.first !== this.lead) return no('Phải chạm bi ' + this.lead + ' trước.');
    if (!s.n && driven < 4) return no('Phá không đạt: chỉ ' + driven + ' bi chạm băng.');
    if (!s.n) return yes(1, 'Phá hợp lệ nhưng chưa có bi rơi.');
    const mid = Math.abs(s.x) < 0.75 && Math.abs(s.z) < 0.45;
    return s.n >= 2 || mid ? yes(3, 'Rơi ' + s.n + ' bi' + (mid ? ', bi cái giữ giữa bàn' : '') + '. Cú phá hay!') : yes(2, 'Rơi 1 bi. Giữ bi cái giữa bàn nữa là trọn vẹn.');
  };

  // Rack cố định để bài phá luôn giống nhau
  function fixedRack(game, seed) {
    let s = seed; const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return B.Rules.rack(game, T, rng).filter(b => b.id !== 0).map(b => ({ id: b.id, x: Math.round(b.x * 1e7) / 1e7, z: Math.round(b.z * 1e7) / 1e7 }));
  }
  const ob = (id, x, z) => ({ id, x, z });

  const LIST = [
    { id: 'stun-ngan', group: 'Stun', name: 'Dừng tại chỗ', target: zone(onLine(3, 0.75, 0.25, 0), 0.05),
      balls: [shotTo(3, 0.75, 0.25, 0, 0.4), ob(1, 0.75, 0.25)], check: potZone(1, 3),
      desc: 'Đánh thẳng bi 1 vào lỗ góc và cho bi cái đứng im ngay chỗ chạm.',
      tip: 'Chạm hơi dưới tâm một chút. Bi cái phải còn trượt, chưa kịp lăn, đúng lúc chạm bi 1.' },
    { id: 'stun-xa', group: 'Stun', name: 'Dừng từ xa', target: zone(onLine(3, 0.75, 0.25, 0), 0.07),
      balls: [shotTo(3, 0.75, 0.25, 0, 0.95), ob(1, 0.75, 0.25)], check: potZone(1, 3),
      desc: 'Cũng dừng tại chỗ nhưng bi cái đứng xa gần một mét.',
      tip: 'Càng xa, nỉ càng ăn mất xoáy dưới. Hạ điểm chạm xuống hoặc đánh mạnh hơn, đừng làm cả hai cùng lúc.' },
    { id: 'stun-goc', group: 'Stun', name: 'Đi theo tiếp tuyến', target: zone({ x: 0.967, z: -0.148 }, 0.1),
      balls: [shotTo(3, 0.75, 0.25, -30, 0.22), ob(1, 0.75, 0.25)], check: potZone(1, 3, s => s.cueRails ? 'Ăn được, nhưng bi cái phải tới vòng mà không chạm băng.' : null),
      desc: 'Cắt bi 1 vào lỗ góc, bi cái tách ra vuông góc và dừng trong vòng.',
      tip: 'Bi cái không xoáy khi chạm sẽ đi vuông góc với đường bi mục tiêu. Nhớ đường này, mọi cú đi vị trí bắt đầu từ đó. Đánh nhẹ thì phải chạm thấp để kịp giữ bi trượt.' },
    { id: 'cule-ngan', group: 'Cule', name: 'Cule ngắn', target: zone(onLine(3, 0.6, 0.15, 0.30), 0.08),
      balls: [shotTo(3, 0.6, 0.15, 0, 0.4), ob(1, 0.6, 0.15)], check: potZone(1, 3),
      desc: 'Ăn bi 1 rồi cho bi cái chạy theo khoảng một gang tay rưỡi.',
      tip: 'Chạm trên tâm, đẩy cơ mềm và ra cơ dài. Cán cơ giữ thật ngang.' },
    { id: 'cule-dai', group: 'Cule', name: 'Cule dài', target: zone(onLine(3, 0.1, -0.1, 0.80), 0.14),
      balls: [shotTo(3, 0.1, -0.1, 0, 0.35), ob(1, 0.1, -0.1)], check: potZone(1, 3),
      desc: 'Bi cái đuổi theo bi 1 tám mươi phân rồi dừng, không được rơi theo.',
      tip: 'Xoáy trên quyết định quãng chạy, không phải lực tay. Chạm cao gần nửa bán kính, lực vừa phải.' },
    { id: 'tro-ngan', group: 'Trô', name: 'Trô ngắn', target: zone(onLine(3, 0.75, 0.25, -0.30), 0.08),
      balls: [shotTo(3, 0.75, 0.25, 0, 0.55), ob(1, 0.75, 0.25)], check: potZone(1, 3),
      desc: 'Ăn bi 1 rồi kéo bi cái lùi về ba mươi phân.',
      tip: 'Chạm dưới tâm, cổ tay thả lỏng, đưa cơ xuyên qua bi chứ đừng giật cơ lại.' },
    { id: 'tro-dai', group: 'Trô', name: 'Trô dài', target: zone(onLine(3, 0.85, 0.3, -0.95), 0.16),
      balls: [shotTo(3, 0.85, 0.3, 0, 0.45), ob(1, 0.85, 0.3)], check: potZone(1, 3),
      desc: 'Kéo bi cái lùi gần một mét sau khi ăn bi 1.',
      tip: 'Lơ đầu cơ trước đã. Chạm thấp gần nửa bán kính, tăng tốc đều tới lúc chạm; nghiến răng gồng tay là hỏng.' },
    { id: 'apphe-thuan', group: 'Áp phê', name: 'Áp phê thuận ra băng', target: zone({ x: -0.15, z: -0.57 }, 0.16), aSign: 1,
      balls: [shotTo(3, 0.95, 0.4, 30, 0.6), ob(1, 0.95, 0.4)], check: potZone(1, 3, side(1, 'áp phê phải')),
      desc: 'Ăn bi 1, bi cái chạm băng cuối rồi chạy dài về phía lỗ giữa.',
      tip: 'Áp phê thuận làm bi bám băng mà lăn, ra góc rộng và nhanh hơn. Nhớ bù hướng ngắm vì bi cái lệch ngược phía áp phê.' },
    { id: 'apphe-nghich', group: 'Áp phê', name: 'Áp phê nghịch hãm bi', target: zone({ x: 1.12, z: -0.32 }, 0.14), aSign: -1,
      balls: [shotTo(3, 0.95, 0.4, 30, 0.6), ob(1, 0.95, 0.4)], check: potZone(1, 3, side(-1, 'áp phê trái')),
      desc: 'Cùng thế bi bài trước, giờ giữ bi cái lại gần băng cuối.',
      tip: 'Áp phê nghịch cắn ngược băng nên bi ra gắt và chậm hẳn. So với bài thuận để thấy băng nghe lời xoáy thế nào.' },
    { id: 'lay-de', group: 'Băng', name: 'Đánh đề (1 băng về)', target: zone({ x: -1.165, z: 0.25 }, 0.075),
      balls: [{ id: 0, x: -0.7, z: 0.25 }],
      check(world, events) {
        const s = read(world, events), d = s.x + T.a - R;
        if (s.scratch) return no('Bi cái rơi lỗ.');
        if (!s.cueRails) return no('Bi chưa tới băng cuối.');
        if (d < 0.15) return yes(3, 'Cách băng đầu ' + cm(d) + '. Lực tay rất chuẩn!');
        if (d < 0.30) return yes(2, 'Cách băng đầu ' + cm(d) + '. Khá tốt.');
        return d < 0.55 ? yes(1, 'Còn cách băng đầu ' + cm(d) + '.') : no('Cách băng đầu ' + cm(d) + ', chưa đúng lực.');
      },
      desc: 'Đánh bi cái chạm băng cuối rồi về sát băng đầu bàn, càng sát càng nhiều sao.',
      tip: 'Đây là bài giành quyền phá. Chạm giữa bi, đánh thẳng, chỉ tập trung cảm lực.' },
    { id: 'kick-1', group: 'Băng', name: 'Kick 1 băng', balls: [{ id: 0, x: -0.5, z: 0.3 }, ob(1, 1.195, 0.565), ob(2, 0.4, 0.444)], check: kick(1), wide: 'kick',
      desc: 'Bi 2 chắn đường. Cho bi cái chạm một băng rồi vào bi 1 trước miệng lỗ.',
      tip: 'Soi gương: tưởng tượng bi 1 nằm đối xứng bên kia băng rồi ngắm vào ảnh đó. Chạm giữa bi, lực vừa.' },
    { id: 'kick-2', group: 'Băng', name: 'Kick 2 băng', balls: [{ id: 0, x: 0.2, z: 0.1 }, ob(1, -1.195, 0.565), ob(2, -0.35, 0.283)], check: kick(2), wide: 'kick',
      desc: 'Bi cái chạm đủ hai băng rồi mới chạm bi 1.',
      tip: 'Hai băng kề nhau trả bi về gần song song với đường đi. Chọn đường đi trước, rồi tịnh tiến sang.' },
    { id: 'kick-3', group: 'Băng', name: 'Vòng 3 băng', balls: [{ id: 0, x: -0.75, z: 0.4 }, ob(1, 1.195, -0.565)], check: kick(3), wide: 'kick',
      desc: 'Cho bi cái chạy ba băng rồi chạm bi 1 ở góc.',
      tip: 'Chạm trên tâm cho bi lăn khoẻ qua từng băng; thiếu góc thì thêm chút áp phê thuận. Đếm chấm kim cương để nhớ đường.' },
    { id: 'bank-ngang', group: 'Băng', name: 'Bank ngang vào lỗ giữa', pocket: 4, balls: [{ id: 0, x: 0.62, z: -0.35 }, ob(1, 0.3, 0.12)], check: bank, wide: 'bank', target: null,
      desc: 'Đánh bi 1 đập băng dài rồi quay về lỗ giữa đối diện.',
      tip: 'Góc tới gần bằng góc ra khi đánh vừa lực. Đánh mạnh góc ra hẹp lại, đánh nhẹ thì mở ra.' },
    { id: 'bank-doc', group: 'Băng', name: 'Bank dọc bàn', pocket: 1, balls: [{ id: 0, x: 0.15, z: -0.1 }, ob(1, 0.65, 0.1)], check: bank, wide: 'bank',
      desc: 'Đưa bi 1 đập băng cuối rồi chạy suốt bàn về lỗ góc đầu bàn.',
      tip: 'Đường dài nên sai một ly đi cả gang. Đánh chắc tay và đừng pha áp phê, kẻo xoáy lạ truyền sang bi 1.' },
    { id: 'luon', group: 'Massé', name: 'Lượn qua bi cản', balls: [{ id: 0, x: 0.2, z: 0.0 }, ob(1, 1.19, 0.56), ob(2, 0.62, 0.21)], wide: 'swerve',
      check(world, events) { return curve(read(world, events)); },
      desc: 'Bi 2 che nửa đường. Nâng cơ một chút, cho bi cái vẽ đường cong lách qua để chạm bi 1.',
      tip: 'Nâng cán chừng 20–35 độ và đánh áp phê về phía muốn bi cong tới. Đánh nhẹ thì cong sớm, mạnh thì cong muộn.' },
    { id: 'masse', group: 'Massé', name: 'Massé vòng gắt', balls: [{ id: 0, x: 0.55, z: 0.22 }, ob(1, 1.19, 0.56), ob(2, 0.76, 0.332)], wide: 'masse',
      check(world, events) { return curve(read(world, events)); },
      desc: 'Bi cản đứng sát trước mặt. Dựng cơ lên, cho bi cái vòng qua rồi chạm bi 1.',
      tip: 'Dựng cơ 60–70 độ, tay cầu chống cao và vững. Chọc xuống dứt khoát ở mép bi, thả cơ rơi chứ đừng ấn.' },
    { id: 'nhay-gan', group: 'Nhảy bi', name: 'Nhảy qua bi cản', cue: 'nhay', balls: [shotTo(3, 1.05, 0.46, 0, 0.95), ob(1, 1.05, 0.46), ob(2, 0.63, 0.158)], wide: 'jump',
      check(world, events) { return hop(read(world, events), B.Rules.jumpedOver(events, this.balls, world.table.R) === 2); },
      desc: 'Bi 2 chắn ngang đường ngắm. Cho bi cái nhảy qua đầu nó rồi ăn bi 1.',
      tip: 'Dựng cơ từ 40 độ, chạm đúng tâm bi, đánh gọn như phóng lao. Bi nảy lên nhờ mặt đá, không phải nhờ hất cơ.' },
    { id: 'nhay-xa', group: 'Nhảy bi', name: 'Nhảy xa', cue: 'nhay', balls: [shotTo(2, 0.95, -0.36, 0, 1.25), ob(1, 0.95, -0.36), ob(2, 0.42, 0.02)], wide: 'jump',
      check(world, events) { return hop(read(world, events), B.Rules.jumpedOver(events, this.balls, world.table.R) === 2); },
      desc: 'Bi cản nằm giữa đường, bi 1 còn xa. Nhảy qua, đáp xuống rồi lăn tới ăn.',
      tip: 'Vẫn dựng cơ từ 40 độ, đánh mạnh hơn bài trước để bi bay dài. Ngắm bi 1, quên bi cản đi.' },
    { id: 'combo', group: 'Combo', name: 'Bi đẩy bi', balls: [shotTo(3, 0.62, 0.17, 0, 0.45), ob(1, 0.66, 0.19), ob(9, 0.93, 0.385)], wide: 'combo',
      check(world, events) {
        const s = read(world, events);
        if (s.first !== 1) return no('Phải chạm bi 1 trước.');
        if (s.pots[9] === undefined) return no('Bi 9 chưa vào lỗ.');
        if (s.scratch) return yes(1, 'Bi 9 vào nhưng bi cái cũng rơi.');
        return s.pots[9] === 3 ? yes(3, 'Combo ăn bi 9!') : yes(2, 'Bi 9 vào lỗ khác, vẫn tính.');
      },
      desc: 'Đánh bi 1 đẩy bi 9 vào lỗ góc.',
      tip: 'Ngắm ngược từ lỗ: bi 9 cần chạm ở đâu, rồi bi 1 phải tới điểm nào. Đánh vừa lực cho đường thẳng.' },
    { id: 'carom', group: 'Combo', name: 'Carom ăn bi 9', balls: [{ id: 0, x: 0.35, z: -0.25 }, ob(1, 0.86, 0.1), ob(9, 1.195, 0.565)], wide: 'carom',
      check(world, events) {
        const s = read(world, events);
        if (s.first !== 1) return no('Phải chạm bi 1 trước.');
        if (s.pots[9] === undefined) return s.touched[9] ? yes(1, 'Đã chạm bi 9 nhưng chưa vào.') : no('Bi cái chưa tới bi 9.');
        return s.scratch ? yes(1, 'Bi 9 vào nhưng bi cái rơi theo.') : yes(3, 'Mượn bi 1 ăn bi 9. Quá đẹp!');
      },
      desc: 'Bi cái chạm bi 1 rồi văng sang ăn bi 9 đang nằm miệng lỗ.',
      tip: 'Vẽ đường tiếp tuyến tại điểm chạm bi 1. Thêm cule thì bi cái cong về trước, thêm trô thì cong về sau.' },
    { id: 'pha-9', group: 'Phá bi', name: 'Phá 9 bi', cue: 'phacung', lead: 1, balls: [{ id: 0, x: -0.7, z: 0.45 }].concat(fixedRack('9', 4242)), check: breaking, wide: 'break',
      desc: 'Đặt bi cái lệch hẳn về phía băng bên rồi phá: chạm bi 1 trước, có bi rơi, bi cái không rơi.',
      tip: 'Phá 9 bi đừng đặt giữa bàn: đặt cách băng bên chừng một gang, bi cánh dễ vào lỗ góc hơn nhiều. Chạm bi 1 thật dày, thà nhẹ mà trúng.' },
    { id: 'pha-8', group: 'Phá bi', name: 'Phá 8 bi', cue: 'phacung', balls: [{ id: 0, x: -0.7, z: 0.05 }].concat(fixedRack('8', 777)), check: breaking, wide: 'break',
      desc: 'Phá tung khối 15 bi, ít nhất một bi rơi, bi cái không rơi.',
      tip: 'Đánh thẳng mặt bi đầu, chạm giữa hoặc hơi dưới tâm để bi cái bật nhẹ về giữa bàn.' },
    { id: 'vitri-1', group: 'Đi vị trí', name: 'Một băng lấy bi 2', target: zone({ x: 0.72, z: 0.13 }, 0.15), balls: [shotTo(2, 0.7, -0.45, -25, 0.5), ob(1, 0.7, -0.45), ob(2, 1.05, 0.45)], check: potZone(1, 2, s => s.cueRails ? null : 'Ăn được, nhưng bi cái chưa dội băng.'),
      desc: 'Ăn bi 1, cho bi cái dội băng về vòng tròn để có góc đẹp ăn bi 2.',
      tip: 'Nghĩ bi 2 trước khi đánh bi 1. Đi vào vùng dọc theo đường ngắm bi kế thì sai lực vẫn còn ăn được.' },
    { id: 'vitri-2', group: 'Đi vị trí', name: 'Hai băng qua bàn', target: zone({ x: -0.45, z: -0.05 }, 0.18), balls: [shotTo(3, 0.95, 0.4, 30, 0.6), ob(1, 0.95, 0.4), ob(2, -0.95, -0.35)], check: potZone(1, 3, s => s.cueRails >= 2 ? null : 'Ăn được, nhưng bi cái chưa qua đủ hai băng.'),
      desc: 'Ăn bi 1 ở cuối bàn rồi đưa bi cái qua hai băng về nửa bàn bên kia.',
      tip: 'Dùng áp phê thuận cho bi chạy băng tự nhiên. Tránh cho đường đi cắt ngang miệng lỗ giữa.' },
    { id: 'cat-mong', group: 'Đi vị trí', name: 'Cắt bi sát băng', target: zone({ x: 0.85, z: 0.0 }, 0.2), balls: [{ id: 0, x: 0.15, z: 0.08 }, ob(1, 0.6, 0.604)], check: potZone(1, 3),
      desc: 'Bi 1 dính gần băng. Cắt nó chạy dọc băng vào lỗ góc, bi cái về giữa bàn.',
      tip: 'Chạm bi và băng gần như cùng lúc. Lực vừa phải, đánh mạnh là lỗ nhả bi ra.' }
  ];
  function curve(s) {
    if (s.scratch) return no('Bi cái rơi lỗ hoặc văng.');
    if (s.touched[2] && s.first === 2) return no('Chạm bi cản rồi. Cho cong nhiều hơn hoặc mở hướng ra.');
    if (s.first !== 1) return no('Chưa chạm bi 1.');
    if (s.cue && Math.abs(s.cue.a) < 0.15) return yes(1, 'Chạm được bi 1, nhưng bài này phải cong bằng áp phê.');
    if (s.before) return yes(1, 'Chạm bi 1 nhờ băng, chưa phải nhờ đường cong.');
    return s.pots[1] !== undefined ? yes(3, 'Vòng qua bi cản và ăn luôn. Đẳng cấp!') : yes(2, 'Đã vòng qua bi cản và chạm bi 1.');
  }
  function hop(s, over) {
    if (s.off) return no('Có bi văng khỏi bàn. Bớt lực hoặc hạ cơ.');
    if (s.first === 2) return no('Chưa qua được bi cản. Dựng cơ cao hơn hoặc đánh gọn hơn.');
    if (s.first !== 1) return no('Chưa chạm bi 1.');
    if (!over) return yes(1, 'Chạm bi 1 nhưng không phải cú nhảy.');
    if (s.scratch) return yes(1, 'Nhảy qua được nhưng bi cái rơi lỗ.');
    return s.pots[1] !== undefined ? yes(3, 'Nhảy qua và ăn bi. Tuyệt vời!') : yes(2, 'Nhảy sạch và chạm bi 1.');
  }

  // id: [dir, elev, speed, a, b]
  const SUGGEST = {/*TUNE*/
    'stun-ngan': [0.6228, 0.034, 1.73, 0, -0.25],
    'stun-xa': [0.6227, 0.059, 2.83, 0, -0.23],
    'stun-goc': [0.0873, 0.02, 1.2, 0, -0.38],
    'cule-ngan': [0.6146, 0.021, 0.83, 0, 0.29],
    'cule-dai': [0.5511, 0.02, 1.34, 0, 0.45],
    'tro-ngan': [0.6232, 0.04, 2.62, 0, -0.3],
    'tro-dai': [0.6597, 0.039, 2.58, 0, -0.41],
    'apphe-thuan': [1.1425, 0.034, 1.66, 0.3, 0.22],
    'apphe-nghich': [1.1214, 0.025, 1.45, -0.29, 0.38],
    'lay-de': [0.0004, 0.044, 1.5, 0, -0.02],
    'kick-1': [-0.9255, 0.052, 2.05, 0, 0.03],
    'kick-2': [0.0283, 0.02, 2.96, 0.19, 0.19],
    'kick-3': [-0.1306, 0.034, 3.49, -0.02, 0.2],
    'bank-ngang': [2.2157, 0.027, 2.84, 0, 0.44],
    'bank-doc': [0.4072, 0.02, 3.01, 0, 0.44],
    'luon': [0.6643, 0.587, 2.8, -0.3, -0.38],
    'masse': [0.9848, 1.196, 3.71, -0.45, -0.01],
    'nhay-gan': [0.6349, 0.701, 3.24, 0, 0.16],
    'nhay-xa': [-0.7003, 0.846, 3.73, 0, -0.04],
    'combo': [0.5926, 0.032, 3.67, 0, -0.06],
    'carom': [0.5595, 0.034, 1.53, -0.03, 0.04],
    'pha-9': [-0.327, 0.037, 7.98, 0, 0.1],
    'pha-8': [0.0058, 0.036, 8.17, 0, 0.13],
    'vitri-1': [-0.7063, 0.027, 1.67, 0.01, -0.08],
    'vitri-2': [1.1409, 0.034, 2.25, 0.2, 0.23],
    'cat-mong': [0.9282, 0.031, 1.83, 0.03, -0.02]
  /*END*/};
  const CUE = {
    nhay: { mass: 0.250, squirt: 1.6, tipFriction: 0.50, eff: 0.87 }, phacung: { mass: 0.565, squirt: 2.6, tipFriction: 0.46, eff: 0.86 }
  };
  for (const d of LIST) {
    const s = SUGGEST[d.id];
    d.table = TABLE;                             // bàn 9 ft, lỗ tiêu chuẩn, nỉ nhanh
    if (!d.target) d.target = undefined;
    d.suggest = s ? { dir: s[0], elev: s[1], speed: s[2], a: s[3], b: s[4] } : null;
    if (d.suggest && d.cue) { d.suggest.cue = CUE[d.cue]; d.suggest.cueId = d.cue; }
  }
  B.Drills = { LIST, TABLE, CUE, get: id => LIST.find(d => d.id === id) || null };
})(globalThis.Bida = globalThis.Bida || {});
