// Luật pool 8, 9, 10 bi theo WPA. Thuần logic: nhận sự kiện vật lý của một cú đánh, trả về phán quyết.
(function (B) {
  'use strict';
  const seq = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
  const GAMES = {
    '8': { id: '8', name: '8 bi', balls: seq(1, 15), money: 8, callShot: true, desc: 'Ăn hết nhóm trơn (1–7) hoặc sọc (9–15) rồi gọi lỗ ăn bi 8.' },
    '9': { id: '9', name: '9 bi', balls: seq(1, 9), money: 9, callShot: false, desc: 'Luôn chạm bi nhỏ nhất trước; ai ăn bi 9 hợp lệ thì thắng ván.' },
    '10': { id: '10', name: '10 bi', balls: seq(1, 10), money: 10, callShot: true, desc: 'Như 9 bi nhưng phải gọi bi và lỗ; ăn bi 10 đã gọi là thắng ván.' }
  };
  const GROUP_NAME = { solid: 'bi trơn (1–7)', stripe: 'bi sọc (9–15)' };
  const groupOf = id => id === 8 || id === 0 ? null : id < 8 ? 'solid' : 'stripe';
  const other = i => 1 - i;
  const isActive = b => b.state !== 'pocketed' && b.state !== 'off' && b.state !== 'fall';
  const active = world => world.balls.filter(b => b.id !== 0 && isActive(b)).map(b => b.id);
  const minOf = ids => ids.reduce((m, i) => Math.min(m, i), Infinity);

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }

  // Xếp bi: đỉnh nằm trên chấm chân bàn, hướng về đầu bàn (-x). Khe giữa các bi 0..0.2 mm, như xếp bằng khung tam giác thật (khít tuyệt đối làm bi cánh vào lỗ quá đều).
  function rack(game, table, rng) {
    game = String(game); rng = rng || Math.random;
    const R = table.R, rows = game === '8' ? [1, 2, 3, 4, 5] : game === '9' ? [1, 2, 3, 2, 1] : [1, 2, 3, 4];
    const slots = [];
    const GAP = 0.0002, d = 2 * R, dx = d * Math.sqrt(3) / 2;
    rows.forEach((n, r) => { for (let i = 0; i < n; i++) slots.push({ x: table.footX + r * dx, z: (i - (n - 1) / 2) * d, r, i }); });
    const ids = new Array(slots.length).fill(0);
    const at = (r, i) => slots.findIndex(s => s.r === r && s.i === i);
    let rest;
    if (game === '8') {
      ids[at(2, 1)] = 8;
      const sol = shuffle(seq(1, 7), rng), str = shuffle(seq(9, 15), rng), flip = rng() < 0.5;
      ids[at(4, 0)] = flip ? sol.pop() : str.pop();
      ids[at(4, 4)] = flip ? str.pop() : sol.pop();
      rest = shuffle(sol.concat(str), rng);
    } else {
      ids[0] = 1; ids[at(2, 1)] = +game;
      rest = shuffle(seq(2, +game - 1), rng);
    }
    for (let i = 0; i < ids.length; i++) if (!ids[i]) ids[i] = rest.pop();
    const out = [{ id: 0, x: table.headX - 0.06, z: 0 }];
    // Xếp bằng khung thật: chỗ chạm nhau, chỗ hở tới ~0,2 mm, mỗi lần một khác.
    slots.forEach((s, i) => { if (i) { s.x += rng() * GAP; s.z += (rng() - 0.5) * GAP; } });
    const D = 2 * R + 1e-7;
    for (let k = 0; k < 60; k++) for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
      const p = slots[i], q = slots[j], ex = q.x - p.x, ez = q.z - p.z, l = Math.hypot(ex, ez);
      if (l < D) { const u = (D - l) / 2 / l; p.x -= ex * u; p.z -= ez * u; q.x += ex * u; q.z += ez * u; }
    }
    let near = Infinity; // nới đều phần dư (cỡ nanomét) để chắc chắn không chồng
    for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) near = Math.min(near, Math.hypot(slots[i].x - slots[j].x, slots[i].z - slots[j].z));
    const k = Math.max(1, D / near), x0 = slots[0].x, z0 = slots[0].z;
    slots.forEach((s, i) => out.push({ id: ids[i], x: table.footX + (s.x - x0) * k, z: (s.z - z0) * k }));
    return out;
  }

  // Ảnh chụp vị trí trước cú đánh; truyền vào evaluate({before}) để xử đúng bi dính băng và bi trong vạch.
  const snapshot = world => world.balls.filter(isActive).map(b => ({ id: b.id, x: b.pos.x, z: b.pos.z }));

  // Tóm tắt một cú đánh từ chuỗi sự kiện.
  function analyze(world, events, before) {
    const A = { first: null, firsts: [], tHit: Infinity, potted: [], off: [], cueScratch: false, cueOff: false, rail: false, driven: 0,
      cueRailsBefore: 0, cueRails: 0, cue: null, miscue: false, pots: [], reach: -Infinity };
    // Bi cái đã qua vạch trước va chạm đầu chưa: xét điểm xa nhất đã biết của tâm bi. Nguồn: các lần chạm băng, và `reachX` trên sự kiện
    // 'ball' đầu tiên của bi cái (x lớn nhất của tâm bi từ lúc đánh, physics.js cấp) để thấy cả đường cong massé không chạm băng.
    A.crossed = line => A.reach > line + 1e-6;
    const frozen = {};
    if (before && world.table) {
      const T = world.table, e = 0.0004;
      for (const p of before) if (T.a - Math.abs(p.x) - T.R < e || T.b - Math.abs(p.z) - T.R < e) frozen[p.id] = true;
    }
    const drivenSet = {}, rails = {}, hitBy = {};
    for (const e of events) {
      if (e.type === 'cue') { A.cue = e; A.miscue = !!e.miscue; }
      else if (e.type === 'ball') {
        if (e.a === 0 || e.b === 0) {
          const o = e.a === 0 ? e.b : e.a;
          if (A.first === null) { A.first = o; A.firsts.push(o); A.tHit = e.t; A.hitEvent = e; if (typeof e.reachX === 'number') A.reach = Math.max(A.reach, e.reachX); }
          else if (e.t - A.tHit < 1e-6 && A.firsts.indexOf(o) < 0) A.firsts.push(o);
          if (!hitBy[o]) hitBy[o] = 'cue';
        } else {
          for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) if (!hitBy[x] && hitBy[y]) hitBy[x] = 'ball';
        }
      } else if (e.type === 'cushion') {
        if (e.ball === 0) { A.cueRails++; if (A.first === null) { A.cueRailsBefore++; A.reach = Math.max(A.reach, typeof e.x === 'number' ? e.x : Infinity); } }
        if (e.kind !== 'jaw' && !(e.v < 0.25)) rails[e.ball] = (rails[e.ball] || 0) + 1;
        // bi vốn dính băng bị ép vào chính băng đó ngay sau va chạm thì không tính; rời ra rồi chạm băng thì tính
        if (frozen[e.ball] && e.ball !== 0 && e.t - A.tHit < 0.05) { frozen[e.ball] = false; continue; }
        if (A.first !== null && e.t >= A.tHit) A.rail = true;
        if (e.ball !== 0) drivenSet[e.ball] = true;
      } else if (e.type === 'pocket') {
        if (e.ball === 0) A.cueScratch = true;
        else if (A.potted.indexOf(e.ball) < 0) {
          A.potted.push(e.ball);
          A.pots.push({ ball: e.ball, pocket: e.pocket, bank: rails[e.ball] || 0, combo: hitBy[e.ball] === 'ball' });
        }
        if (A.first !== null) A.rail = true;
      } else if (e.type === 'off') {
        if (A.first !== null) A.rail = true; // văng bàn cũng tính là đã chạm băng
        if (e.ball !== 0) drivenSet[e.ball] = true;
        if (e.ball === 0) A.cueScratch = A.cueOff = true;
        else if (A.off.indexOf(e.ball) < 0) A.off.push(e.ball);
      }
    }
    A.driven = Object.keys(drivenSet).length;
    return A;
  }

  // Bi cái có thật sự bay QUA một bi đang nằm trước va chạm đầu không. strike() luôn phát 'bounce' ở t = 0 (cơ nào cũng hơi ép bi xuống đá),
  // nên không thể chỉ nhìn có 'bounce'. Điều kiện: đường thẳng từ chỗ đánh tới chỗ chạm đầu tiên (bi hoặc băng) VÀ hướng cơ đều cắt qua
  // thân một bi mà không chạm nó (loại massé đi vòng), và có một quãng bay đủ lâu để lên cao hơn bi đó (lên h rồi rơi về: t = 2*sqrt(2h/g)).
  function jumpedOver(events, before, R) {
    const c = before && before.find(b => b.id === 0), cue = events.find(e => e.type === 'cue');
    if (!c || !cue || typeof cue.x !== 'number') return null;
    let end = null, fly = 0, last = null;
    for (const e of events) {
      if (e.type === 'bounce' && e.ball === 0) { if (last !== null) fly = Math.max(fly, e.t - last); last = e.t; }
      else if (e.type === 'cushion' && e.ball === 0) { end = { t: e.t, x: e.x, z: e.z, id: null }; break; }
      else if (e.type === 'ball' && (e.a === 0 || e.b === 0)) {
        const id = e.a || e.b, o = before.find(b => b.id === id);
        if (o) end = { t: e.t, x: 2 * e.x - o.x, z: 2 * e.z - o.z, id }; // điểm chạm là trung điểm hai tâm
        break;
      }
    }
    if (!end || typeof end.x !== 'number' || last === null) return null;
    const ex = end.x - c.x, ez = end.z - c.z, L = Math.hypot(ex, ez);
    if (L < 2 * R) return null;
    // hướng cơ suy từ điểm đầu cơ chạm mặt bi
    const nx = (cue.x - c.x) / R, ny = (cue.y - R) / R, nz = (cue.z - c.z) / R, a = cue.a || 0, b = cue.b || 0, w = Math.sqrt(Math.max(0, 1 - a * a - b * b));
    const el = Math.asin(clamp1(ny / Math.max(1e-6, Math.hypot(b, w)))) - Math.atan2(b, w);
    const dir = Math.atan2(nz, nx) - Math.atan2(a, b * Math.sin(el) - w * Math.cos(el)), dx = Math.cos(dir), dz = Math.sin(dir);
    // quãng bay bị cắt ngang bởi cú chạm: chưa kịp rơi hết nên tính dư ra
    fly = Math.max(fly, (end.t - last) / 0.7);
    for (const o of before) {
      if (o.id === 0 || o.id === end.id) continue;
      const px = o.x - c.x, pz = o.z - c.z, u = (px * ex + pz * ez) / L, s = Math.abs(px * ez - pz * ex) / L;
      if (u <= 0 || u >= L - R || s > 1.7 * R || Math.abs(px * dz - pz * dx) > 1.7 * R + 0.05 * u) continue;
      if (fly >= 1.96 * Math.sqrt(2 * Math.sqrt(4 * R * R - s * s) / 9.81)) return o.id;
    }
    return null;
  }
  const clamp1 = v => Math.max(-1, Math.min(1, v));

  function Game(game, o) {
    game = String(game);
    if (!GAMES[game]) throw new Error('Không có luật chơi: ' + game);
    o = o || {};
    const ps = o.players || [{ name: 'Người chơi 1', ai: null }, { name: 'Người chơi 2', ai: null }];
    this.game = game;
    this.players = ps.map(p => ({ name: p.name, ai: p.ai == null ? null : p.ai }));
    this.raceTo = Math.max(1, o.raceTo || 1);
    this.breakRule = o.breakRule === 'alternate' ? 'alternate' : 'winner';
    this.callShot = o.callShot == null ? GAMES[game].callShot : !!o.callShot;
    this.score = [0, 0];
    this.breaker = o.breaker === 1 ? 1 : 0;
    this.rackNo = 0;
    this.matchWinner = null;
    this._startRack(this.breaker);
  }

  Game.prototype = {
    constructor: Game,
    _startRack(breaker) {
      this.breaker = this.turn = breaker;
      this.rackNo++;
      this.phase = 'break';
      this.groups = [null, null];
      this.fouls = [0, 0];
      this.ballInHand = 'kitchen';
      this.kitchenShot = false; // sau phá: cú này phải ra khỏi vạch đầu bàn trước. Giữ tới khi evaluate xong, dù ballInHand đã tắt
      this.dry = [0, 0];        // số lượt hợp lệ liên tiếp mỗi bên không có bi nào rơi (xét thế bế tắc)
      this.canPushOut = false;
      this.needsCall = false;
      this.winner = null;
      this.decision = null;
      this.run = 0;            // số bi ăn trong lượt cơ hiện tại
      this.visits = 1;         // số lượt cơ đã dùng trong ván
      this.shots = 0;
    },
    _name(i) { return this.players[i].name; },
    // Bi người `p` phải chạm đầu tiên, tính trên tập bi `ids` còn trên bàn trước cú đánh.
    _targets(ids, p) {
      if (this.game !== '8') return ids.length ? [minOf(ids)] : [];
      const grp = this.groups[p];
      if (!grp) { const r = ids.filter(i => i !== 8); return r.length ? r : ids.slice(); }
      const mine = ids.filter(i => groupOf(i) === grp);
      return mine.length ? mine : ids.filter(i => i === 8);
    },
    _behindLine(world, id) { const b = world.getBall ? world.getBall(id) : world.balls.find(o => o.id === id); return b && b.pos.x < world.table.headX; },
    _hand(v) { this.ballInHand = v; this.kitchenShot = v === 'kitchen'; },
    _inKitchen() { return this.phase === 'play' && (this.kitchenShot || this.ballInHand === 'kitchen'); },
    _outside(world, ids) { // bỏ bi còn sau vạch; nếu tất cả đều sau vạch thì giữ nguyên, phải đánh băng ra khỏi vạch rồi quay về
      if (!this._inKitchen() || !world.table) return ids;
      const out = ids.filter(i => !this._behindLine(world, i));
      return out.length ? out : ids;
    },
    legalTargets(world) {
      const ids = active(world);
      if (this.phase === 'break' && this.game === '8') return ids;
      return this._outside(world, this._targets(ids, this.turn));
    },
    callable(world) {
      const ids = active(world);
      return this._outside(world, this.game === '8' ? this._targets(ids, this.turn) : ids);
    },
    canPlaceCue(world, x, z) {
      if (!this.ballInHand) return false;
      if (this.ballInHand === 'kitchen' && x >= world.table.headX) return false;
      return world.canPlace(0, x, z);
    },
    _refresh(ids) {
      const on8 = this.game === '8' && this._targets(ids, this.turn).indexOf(8) >= 0;
      this.needsCall = this.phase === 'play' && (this.callShot || on8);
    },
    _outcome(A) {
      return { foul: null, potted: A ? A.potted.slice() : [], wrongPotted: [], cueScratch: A ? A.cueScratch : false, spot: [],
        continues: false, turn: this.turn, message: '', rackOver: false, rackWinner: null, matchOver: false, matchWinner: null,
        decision: null, rerack: false, stats: {} };
    },
    _pass() { this.turn = other(this.turn); this.run = 0; this.visits++; },
    _decide(out, type, text, options, data) {
      this.phase = type === 'push' || type === 'wrongPot' ? 'pushDecision' : 'breakDecision';
      this.decision = { type, text, options, by: this.turn, data: data || {} };
      out.decision = { type, text, options: options.map(o => Object.assign({}, o)), by: this.turn };
    },
    _win(out, w, why) {
      this.winner = w; this.score[w]++;
      this.phase = 'rackOver'; this._hand(null); this.canPushOut = false; this.needsCall = false;
      out.rackOver = true; out.rackWinner = w; out.continues = false;
      out.message = why + ' ' + this._name(w) + ' thắng ván.';
      if (this.score[w] >= this.raceTo) {
        this.phase = 'matchOver'; this.matchWinner = w;
        out.matchOver = true; out.matchWinner = w;
        out.message = why + ' ' + this._name(w) + ' thắng trận ' + this.score[w] + '–' + this.score[other(w)] + '!';
      }
    },

    evaluate(world, events, ctx) {
      ctx = ctx || {};
      if (this.phase !== 'break' && this.phase !== 'play') throw new Error('Không thể xét cú đánh ở giai đoạn ' + this.phase);
      const isBreak = this.phase === 'break', p = this.turn, opp = other(p), G = GAMES[this.game], money = G.money;
      const A = analyze(world, events, ctx.before);
      const out = this._outcome(A);
      const now = active(world).filter(i => A.potted.indexOf(i) < 0 && A.off.indexOf(i) < 0);
      const start = now.concat(A.potted, A.off);           // bi trên bàn trước cú đánh
      const pushOut = !!ctx.pushOut && this.canPushOut && !isBreak;
      const wasCall = this.phase === 'play' && !pushOut &&
        (this.callShot || (this.game === '8' && this._targets(start, p).indexOf(8) >= 0));
      const call = !isBreak && !pushOut ? (ctx.call || null) : null;
      const safety = !!(call && call.safety) && wasCall;
      const need = isBreak && this.game === '8' ? start : this._targets(start, p);
      const visit = this.visits;
      this.shots++;

      // ---- Lỗi ----
      const fouls = [], add = (code, text) => fouls.push({ code, text });
      if (!pushOut) {
        if (A.first === null) add('noHit', need.length === 1 ? 'không chạm bi ' + need[0] : 'không chạm bi nào');
        else if (!A.firsts.some(i => need.indexOf(i) >= 0)) {
          if (this.game !== '8') add('wrongBall', 'không chạm bi ' + need[0] + ' trước (chạm bi ' + A.first + ')');
          else if (need.length === 1 && need[0] === 8) add('wrongBall', 'phải chạm bi 8 trước (chạm bi ' + A.first + ')');
          else if (A.first === 8) add('wrongBall', 'chạm bi 8 trước');
          else add('wrongBall', 'chạm bi ' + A.first + ' trước, trong khi nhóm của mình là ' + GROUP_NAME[this.groups[p]]);
        } else if (this._inKitchen() && world.table && !A.crossed(world.table.headX)) {
          const b0 = ctx.before && ctx.before.find(o => o.id === A.first);
          const hx = b0 ? b0.x : A.hitEvent.x; // không có ảnh chụp thì dùng điểm chạm, nới nửa bi
          if (typeof hx === 'number' && hx < world.table.headX - (b0 ? 0 : world.table.R)) add('kitchen', 'bi ' + A.first + ' nằm sau vạch đầu bàn, bi cái phải ra khỏi vạch trước');
        }
        if (!isBreak && A.first !== null && !A.rail) add('noRail', 'sau khi chạm bi không có bi nào chạm băng hoặc rơi lỗ');
      }
      if (A.cueOff) add('scratch', 'bi cái văng khỏi bàn');
      else if (A.cueScratch) add('scratch', 'bi cái rơi lỗ');
      if (A.off.length) add('offTable', 'bi ' + A.off.join(', ') + ' văng khỏi bàn');
      const illegalBreak = isBreak && !A.potted.length && A.driven < 4;
      if (illegalBreak && this.game !== '8') add('badBreak', 'phá không đạt (chỉ ' + A.driven + ' bi chạm băng, cần ít nhất 4)');
      if (fouls.length) out.foul = { code: fouls[0].code, text: 'Lỗi: ' + fouls.map(f => f.text).join('; '), codes: fouls.map(f => f.code) };
      const foul = out.foul;

      // ---- Thống kê ----
      const calledPot = call && !call.safety ? A.pots.find(q => q.ball === call.ball && (call.pocket == null || q.pocket === call.pocket)) : null;
      let good = !foul && !pushOut && !safety && A.potted.length > 0;
      if (good && !isBreak && wasCall) good = !!calledPot && (this.game !== '8' || !this.groups[p] || call.ball === 8 || groupOf(call.ball) === this.groups[p]);
      if (good && !isBreak && this.game === '8' && !wasCall) {
        const grp = this.groups[p]; good = A.potted.some(i => i !== 8 && (!grp || groupOf(i) === grp));
      }
      const main = calledPot || A.pots[0] || null;
      const st = out.stats = { player: p, breakShot: isBreak, pushOut, safety, foul: foul ? foul.code : null, made: good, potCount: good ? A.potted.length : 0,
        attempt: !isBreak && !pushOut && !safety, driven: A.driven, cueRails: A.cueRails, kick: A.cueRailsBefore, miscue: A.miscue,
        bank: 0, combo: false, cut: 0, dist: 0, english: 0, follow: 0, draw: 0, jump: false, breakSpeed: isBreak && A.cue ? A.cue.speed : 0,
        golden: false, breakAndRun: false, runOut: false, run: 0 };
      if (A.cue) { st.english = A.cue.a || 0; st.follow = Math.max(0, A.cue.b || 0); st.draw = Math.max(0, -(A.cue.b || 0)); }
      if (main && good && !isBreak) {
        st.bank = main.bank; st.combo = main.combo;
        const pk = world.table && world.table.pockets[main.pocket], h = A.hitEvent;
        if (pk && h && A.cue && typeof h.x === 'number' && typeof A.cue.x === 'number') {
          const x1 = h.x - A.cue.x, z1 = h.z - A.cue.z, x2 = pk.aimX - h.x, z2 = pk.aimZ - h.z, l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2);
          st.dist = l1 + l2;
          if (!st.kick && !st.bank && !st.combo && l1 > 0 && l2 > 0) st.cut = Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + z1 * z2) / (l1 * l2)))) * 180 / Math.PI;
        }
        st.jump = world.table ? jumpedOver(events, ctx.before, world.table.R) !== null : false;
      }
      if (good) this.run += A.potted.length;
      st.run = this.run;

      // ---- Phán quyết ----
      this._hand(null); this.canPushOut = false;
      // Bế tắc là cả hai chơi đúng luật mà bàn không nhúc nhích. Cú lỗi và đẩy bi không được cộng (đánh kém không phải bế tắc),
      // nhưng cũng không xóa chuỗi: nếu xóa, một lần lỡ tay hay cố ý lỗi giữa cuộc đấu thủ sẽ bắt đếm lại từ đầu dù thế bi vẫn y nguyên.
      if (A.potted.length || A.off.length) this.dry = [0, 0]; else if (!isBreak && !foul && !pushOut) this.dry[p]++;
      if (foul) this.fouls[p]++; else if (!pushOut) this.fouls[p] = 0;
      const lostMoney = A.potted.indexOf(money) >= 0 || A.off.indexOf(money) >= 0;
      const pottedText = A.potted.length ? 'bi ' + A.potted.join(', ') : '';
      const finish = () => { out.turn = this.turn; this._refresh(now.concat(out.spot)); return out; };
      const winStats = () => { st.breakAndRun = visit === 1 && p === this.breaker && !isBreak; st.runOut = this.run >= (this.game === '8' ? 8 : 6); st.golden = isBreak; };

      if (this.game === '8') {
        if (isBreak) return this._break8(world, A, out, foul, illegalBreak, finish, pottedText);
        // Bi 8 rơi / văng khi đang chơi: thắng hoặc thua ngay
        if (lostMoney) {
          const on8 = need.length === 1 && need[0] === 8; // kể cả bàn mở mà chỉ còn bi 8
          const why = A.off.indexOf(8) >= 0 ? 'Bi 8 văng khỏi bàn.' : foul ? 'Ăn bi 8 nhưng phạm lỗi (' + fouls[0].text + ').'
            : !on8 ? 'Bi 8 rơi khi chưa hết nhóm.' : safety ? 'Bi 8 rơi khi đã gọi thủ.' : !calledPot ? 'Bi 8 rơi sai lỗ đã gọi.' : null;
          if (why) { st.made = false; this._win(out, opp, why); } else { winStats(); this._win(out, p, 'Ăn bi 8 đúng lỗ!'); }
          return finish();
        }
        if (foul) {
          this._pass(); this.phase = 'play'; this.ballInHand = 'anywhere';
          out.wrongPotted = A.potted.slice();
          out.message = foul.text + '. ' + this._name(opp) + ' được đặt bi cái tự do.';
          return finish();
        }
        if (good && !this.groups[p]) {
          const b = calledPot ? calledPot.ball : A.potted.find(i => i !== 8);
          this.groups[p] = groupOf(b); this.groups[opp] = this.groups[p] === 'solid' ? 'stripe' : 'solid';
          out.message = this._name(p) + ' nhận nhóm ' + GROUP_NAME[this.groups[p]] + '. ';
        }
        out.wrongPotted = A.potted.filter(i => !good || (this.groups[p] && groupOf(i) !== this.groups[p]));
        this.phase = 'play';
        if (good) {
          out.continues = true;
          const left = this._targets(now, p);
          out.message += 'Ăn ' + pottedText + '. ' + this._name(p) + (left.length === 1 && left[0] === 8 ? ' còn bi 8, nhớ gọi lỗ.' : ' đánh tiếp.');
        } else {
          this._pass();
          out.message = (safety ? 'Đánh thủ hợp lệ. ' : A.potted.length ? 'Bi rơi không đúng cú đã gọi (' + pottedText + '). ' : 'Không ăn bi. ') + 'Tới lượt ' + this._name(opp) + '.';
        }
        return finish();
      }

      // ---- 9 và 10 bi ----
      if (lostMoney && (foul || pushOut || !good || (isBreak && this.game === '10') || (wasCall && calledPot.ball !== money))) out.spot.push(money);
      const spotText = out.spot.length ? ' Bi ' + money + ' được đặt lại.' : '';
      this.phase = 'play';
      if (foul) {
        out.wrongPotted = A.potted.slice();
        if (this.fouls[p] >= 3) { this._win(out, opp, foul.text + '. ' + this._name(p) + ' phạm 3 lỗi liên tiếp, mất ván.'); return finish(); }
        this._pass(); this.ballInHand = 'anywhere';
        out.message = foul.text + '.' + spotText + ' ' + this._name(opp) + ' được đặt bi cái tự do.' +
          (this.fouls[p] === 2 ? ' Cảnh báo: ' + this._name(p) + ' đã 2 lỗi liên tiếp, thêm 1 lỗi là mất ván.' : '');
        return finish();
      }
      if (pushOut) {
        this._pass();
        out.message = this._name(p) + ' đẩy bi (push-out).' + spotText + ' ' + this._name(opp) + ' chọn đánh hay trả lại.';
        this._decide(out, 'push', 'Đối thủ vừa đẩy bi (push-out)', [{ id: 'play', label: 'Tôi đánh' }, { id: 'pass', label: 'Trả lại cho ' + this._name(p) }]);
        return finish();
      }
      if (isBreak) {
        this.canPushOut = true;
        if (this.game === '9' && A.potted.indexOf(9) >= 0) { winStats(); this._win(out, p, 'Bi 9 rơi ngay cú phá!'); return finish(); }
        if (A.potted.length) { out.continues = true; out.message = 'Phá ăn ' + pottedText + '.' + spotText + ' ' + this._name(p) + ' đánh tiếp, được quyền đẩy bi.'; }
        else { this._pass(); out.message = 'Phá hợp lệ, không có bi rơi. ' + this._name(opp) + ' vào bàn, được quyền đẩy bi.'; }
        return finish();
      }
      if (good && lostMoney && !out.spot.length) { winStats(); this._win(out, p, 'Ăn bi ' + money + ' hợp lệ!'); return finish(); }
      if (good) {
        out.wrongPotted = out.spot.slice();
        out.continues = true;
        out.message = 'Ăn ' + pottedText + '.' + spotText + ' ' + this._name(p) + ' đánh tiếp.';
        return finish();
      }
      out.wrongPotted = A.potted.slice();
      this._pass();
      if (A.potted.length && this.game === '10') { // rơi không gọi: người vào bàn có quyền trả lại
        out.message = (safety ? 'Đánh thủ có bi rơi' : 'Bi rơi không đúng cú đã gọi') + ' (' + pottedText + ').' + spotText + ' ' + this._name(opp) + ' chọn đánh hay trả lại.';
        this._decide(out, 'wrongPot', 'Bi rơi không đúng cú đã gọi', [{ id: 'play', label: 'Tôi đánh' }, { id: 'pass', label: 'Trả lại cho ' + this._name(p) }]);
        return finish();
      }
      out.message = (safety ? 'Đánh thủ hợp lệ. ' : A.potted.length ? 'Bi rơi không đúng cú đã gọi (' + pottedText + ').' + spotText + ' ' : 'Không ăn bi. ') + 'Tới lượt ' + this._name(opp) + '.';
      return finish();
    },

    _break8(world, A, out, foul, illegal, finish, pottedText) {
      const p = this.turn, opp = other(p), eight = A.potted.indexOf(8) >= 0, eightOff = A.off.indexOf(8) >= 0;
      this.phase = 'play';
      if (foul) out.wrongPotted = A.potted.slice();
      const hand = A.cueScratch ? 'kitchen' : null;
      if (eight && !foul) {
        out.message = 'Bi 8 rơi khi phá! ' + this._name(p) + ' chọn đặt lại bi 8 hoặc phá lại.';
        this._decide(out, 'eightOnBreak', 'Bi 8 rơi khi phá', [{ id: 'spot8', label: 'Đặt lại bi 8, đánh tiếp' }, { id: 'rerack', label: 'Xếp lại, phá lại' }]);
      } else if (foul && (eight || eightOff)) {
        this._pass();
        out.message = foul.text + '. Bi 8 cũng ra khỏi bàn: ' + this._name(opp) + ' chọn đặt lại bi 8 (bi cái sau vạch) hoặc xếp lại để phá.';
        this._decide(out, 'eightOnBreakFoul', 'Đối thủ phạm lỗi và bi 8 ra khỏi bàn', [{ id: 'spot8', label: 'Đặt lại bi 8, bi cái sau vạch' }, { id: 'rerack', label: 'Xếp lại, tôi phá' }]);
      } else if (illegal) {
        this._pass();
        out.foul = foul || { code: 'badBreak', text: 'Phá không đạt: chỉ ' + A.driven + ' bi chạm băng, cần ít nhất 4', codes: ['badBreak'] };
        out.stats.foul = out.foul.code;
        out.message = out.foul.text + (foul ? '; phá cũng không đạt' : '') + '. ' + this._name(opp) + ' chọn cách chơi tiếp.';
        this._decide(out, 'illegalBreak', 'Đối thủ phá không đạt', [
          { id: 'accept', label: hand ? 'Nhận bàn, bi cái sau vạch' : 'Nhận bàn, đánh tiếp' },
          { id: 'rerack', label: 'Xếp lại, tôi phá' }, { id: 'rebreak', label: 'Xếp lại, bắt ' + this._name(p) + ' phá lại' }], { hand });
      } else if (foul && !hand) {                                  // văng bi / không chạm: nhận bàn hoặc bi cái sau vạch
        this._pass();
        out.message = foul.text + '. ' + this._name(opp) + ' chọn nhận bàn hoặc đặt bi cái sau vạch.';
        this._decide(out, 'breakFoul', 'Đối thủ phạm lỗi khi phá', [{ id: 'accept', label: 'Nhận bàn như hiện tại' }, { id: 'kitchen', label: 'Đặt bi cái sau vạch' }]);
      } else if (foul) {
        this._pass(); this._hand('kitchen');
        out.message = foul.text + ' khi phá. ' + this._name(opp) + ' đặt bi cái sau vạch đầu bàn, bàn vẫn mở.';
      } else if (A.potted.length) {
        out.continues = true;
        out.message = 'Phá ăn ' + pottedText + '. Bàn mở, ' + this._name(p) + ' đánh tiếp.';
      } else {
        this._pass();
        out.message = 'Phá hợp lệ, không có bi rơi. Bàn mở, tới lượt ' + this._name(opp) + '.';
      }
      return finish();
    },

    decide(world, optionId) {
      const D = this.decision;
      if (!D) throw new Error('Không có gì để chọn');
      const opt = D.options.find(o => o.id === optionId) || D.options[0];
      const p = this.turn, opp = other(p), out = this._outcome(null);
      this.decision = null; this.phase = 'play'; this._hand(null); this.canPushOut = false;
      const re = who => this._rerack(world, who, out);
      switch (opt.id) {
        case 'play': out.message = this._name(p) + ' nhận bàn và đánh.'; break;
        case 'pass': this._pass(); out.message = this._name(p) + ' trả lại, ' + this._name(opp) + ' phải đánh.'; break;
        case 'accept': this._hand(D.data.hand || null); out.message = this._name(p) + ' nhận bàn' + (this.ballInHand ? ', đặt bi cái sau vạch.' : '.'); break;
        case 'kitchen': this._hand('kitchen'); out.message = this._name(p) + ' đặt bi cái sau vạch.'; break;
        case 'spot8':
          out.spot = [8];
          if (D.type === 'eightOnBreakFoul') this._hand('kitchen');
          if (world && world.placeBall) { const s = this.spotPosition(world, 8); world.placeBall(8, s.x, s.z); }
          out.message = 'Bi 8 được đặt lại. ' + this._name(p) + ' đánh' + (this.ballInHand ? ', bi cái sau vạch.' : ' tiếp.');
          break;
        case 'rerack': re(p); break;
        case 'rebreak': re(opp); break;
      }
      out.turn = this.turn; out.continues = this.turn === p;
      this._refresh(world ? active(world).concat(out.spot.filter(i => active(world).indexOf(i) < 0)) : []);
      return out;
    },

    _rerack(world, who, out) {
      const n = this.rackNo; this._startRack(who); this.rackNo = n;
      out.rerack = true;
      if (world && world.setBalls) world.setBalls(rack(this.game, world.table));
      out.message = 'Xếp lại bi. ' + this._name(who) + ' phá.';
    },
    // Bế tắc: mỗi bên đã qua ít nhất 5 lượt hợp lệ liên tiếp mà không có bi nào rơi. Khi đó hai bên có thể đồng ý xếp lại.
    get canRerack() { return this.phase === 'play' && Math.min(this.dry[0], this.dry[1]) >= 5; },
    // Gọi khi CẢ HAI đã đồng ý. Ván không tính, người phá ban đầu phá lại. Trả về null nếu chưa phải thế bế tắc.
    rerackStalemate(world) {
      if (!this.canRerack) return null;
      const out = this._outcome(null);
      this._rerack(world, this.breaker, out);
      out.message = 'Thế bế tắc, hai bên đồng ý xếp lại. ' + this._name(this.breaker) + ' phá lại, ván này không tính.';
      out.turn = this.turn;
      return out;
    },

    nextRack() {
      if (this.phase !== 'rackOver') return false;
      this._startRack(this.breakRule === 'alternate' ? other(this.breaker) : this.winner);
      return true;
    },

    // Chấm chân bàn, vướng thì lùi dần về băng cuối, hết chỗ thì tiến về giữa bàn.
    spotPosition(world, id) {
      const T = world.table, R = T.R, bl = world.balls.filter(b => b.id !== id && isActive(b)), e = 2e-5;
      const span = [];
      for (const b of bl) if (Math.abs(b.pos.z) < 2 * R + e) {
        const D = 2 * R + (b.id === 0 ? 0.002 : e), h = Math.sqrt(Math.max(0, D * D - b.pos.z * b.pos.z));
        span.push([b.pos.x - h, b.pos.x + h]);
      }
      for (const dir of [1, -1]) {
        let x = T.footX;
        for (let k = 0; k < 40; k++) {
          const hit = span.find(s => x > s[0] + 1e-9 && x < s[1] - 1e-9);
          if (!hit) break;
          x = dir > 0 ? hit[1] : hit[0];
        }
        if (Math.abs(x) <= T.a - R - 1e-4) return { x, z: 0 };
      }
      return { x: T.footX, z: 0 };
    },

    serialize() { return JSON.parse(JSON.stringify(this)); }
  };

  function restore(obj) {
    const g = new Game(obj.game, { players: obj.players, raceTo: obj.raceTo });
    Object.assign(g, JSON.parse(JSON.stringify(obj)));
    if (obj.kitchenShot === undefined) g.kitchenShot = g.phase === 'play' && g.ballInHand === 'kitchen'; // bản lưu cũ
    if (!Array.isArray(g.dry)) g.dry = [0, 0];
    return g;
  }

  B.Rules = { GAMES, GROUP_NAME, groupOf, rack, snapshot, analyze, jumpedOver, create: (game, opts) => new Game(game, opts), restore };
})(globalThis.Bida = globalThis.Bida || {});
