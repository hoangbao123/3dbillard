// Vòng lặp game: nhập liệu, trạng thái ván, nối vật lý, luật, máy, đồ hoạ, âm thanh và giao diện.
(function (B) {
  'use strict';
  const UI = B.UI, T = B.Theory, $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2, DEG = Math.PI / 180, R = B.Table.R;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const live = b => b && b.state !== 'pocketed' && b.state !== 'off' && b.state !== 'fall';
  const rnd = () => (Math.random() * 0x7fffffff) | 0;
  const KEY = 'bida3d_saves';

  const S = {
    screen: 'boot', mode: 'menu', phase: 'idle', cfg: null, table: null, world: null, g: null,
    aim: { dir: 0, elev: 0, a: 0, b: 0, power: .4 }, drag: null, plan: { play: .4, brk: 1 }, pull: 0, chalk: [1, 1], cueId: null, view: 'tp', assist: 'full',
    call: null, pushOut: false, events: [], ff: false, timeScale: 1, paused: false, token: 0, dirty: true, pred: null,
    profile: null, saves: { quick: null, tour: null }, shot: null, before: null, last: null, stats: null, drill: null, sample: null
  };
  let scene, canvas, panelNow = null, shopTab = 'cue', profile, quick;

  // ---------- hồ sơ, lưu ----------
  const DEF_SET = { volume: .7, quality: 'medium', sens: 1, push: 1, view: 'tp', assist: 'full', stroke: 'set', haptic: 1, slowmo: 0, ambience: 0, realHand: 0 };
  const RAIL = { slow: { eCushion: .92 }, std: {}, live: { eCushion: .99, eCushionV: .02 } }; // độ nảy của cao su băng, ghi đè mặc định của vật lý
  const newWorld = cfg => B.Physics.createWorld({ table: S.table, cloth: cfg.cloth || 'fast', params: RAIL[cfg.rail] || {} });
  // Trình duyệt chặn bộ nhớ thì nói thật: UI.noSave đổi lời ở menu, Cài đặt, hộp Rời bàn, Thế bi.
  // Hai tab cùng mở: known giữ đúng bản tab này đọc hoặc ghi lần cuối. Kho khác known nghĩa là tab khác vừa ghi, khi đó không được ghi đè.
  // Tab đang ở menu nạp lại bản mới; tab đang đánh thì dừng, chờ người chơi chọn. TAB: tab nào vào bàn sau cùng.
  const TAB = 'bida3d_tab', known = {}, read = k => { try { return localStorage.getItem(k); } catch (e) { return undefined; } }, KEYS = () => [B.Career.KEY, KEY, FREE, TAB];
  const parse = s => { try { return JSON.parse(s || 'null'); } catch (e) { return null; } }, sig = s => { let h = 5381; for (let i = 0; i < (s || '').length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h; };
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); known[k] = read(k); return true; } catch (e) { UI.noSave = true; return false; } }
  const claim = () => put(TAB, Date.now() + '-' + performance.now() + '-' + Math.random());
  // Ván lưu dở phải đủ hình dạng mới dùng, hỏng thì bỏ riêng ván đó.
  function goodSave(v) {
    try {
      const o = x => !!x && typeof x === 'object' && !Array.isArray(x), n = Number.isFinite, g = v.g, two = a => Array.isArray(a) && a.length === 2 && a.every(n);
      if (!o(v) || !o(v.cfg) || !o(g) || !B.Rules.GAMES[v.cfg.game] || g.game !== v.cfg.game || !two(g.score) || !n(g.raceTo) || ![0, 1].includes(g.turn) || typeof g.phase !== 'string') return null;
      if (!Array.isArray(g.players) || g.players.length !== 2 || !g.players.every(p => o(p) && typeof p.name === 'string' && (p.ai == null || B.AI.LEVELS.some(l => l.id === p.ai)))) return null;
      if (!Array.isArray(v.balls) || !v.balls.length || !v.balls.every((b, i) => o(b) && Number.isInteger(b.id) && b.id >= 0 && b.id < 16 && n(b.x) && n(b.z) && ['rest', 'pocketed', 'off'].includes(b.state) && v.balls.findIndex(c => c.id === b.id) === i) || !v.balls.some(b => b.id === 0)) return null;
      if (!two(v.chalk) || !o(v.stats) || !['shots', 'potted', 'fouls', 'best', 'run', 'attempts', 'made'].every(k => two(v.stats[k]))) return null;
      if (v.run && !(o(v.run) && o(v.run.shot) && ['dir', 'speed', 'a', 'b', 'elev'].every(k => n(v.run.shot[k])))) return null;
      B.Rules.restore(g); return v;
    } catch (e) { return null; }
  }
  const goodSaves = v => { v = v && typeof v === 'object' ? v : {}; return { quick: goodSave(v.quick), tour: profile.tour ? goodSave(v.tour) : null }; };
  function reread() {
    for (const k of KEYS()) known[k] = read(k); setProfile(B.Career.load()); S.saves = goodSaves(parse(known[KEY])); S.free = parse(known[FREE]); if (scene) scene.setTheme(theme());
  }
  // true: tab này đang bị tab khác thay, đừng ghi và đừng làm tiếp
  function sync() {
    if (S.away) return true; const ch = KEYS().filter(k => read(k) !== known[k]); if (!ch.length) return false;
    if (S.screen === 'game') { S.away = { paused: S.paused }; S.paused = true; letGo(); try { B.Audio.roll(0); } catch (e) { /* */ } UI.away(takeOver); return true; }
    if (ch.every(k => k === TAB)) { known[TAB] = read(TAB); return false; }
    reread(); if (panelNow === 'theory') drawMenu(); else openPanel(panelNow); return false;
  }
  function takeOver(stay) {
    const w = S.away, k = slot(), one = r => JSON.stringify((parse(r) || {})[k] || null), was = k && one(known[KEY]), fr = known[FREE]; if (!w) return; S.away = null; UI.away(null); reread();
    if (!stay) { S.paused = false; return toMenu(null); }
    claim(); const same = k ? was === one(known[KEY]) : S.mode !== 'free' || S.lesson || fr === known[FREE] || !readFree(S.table);
    if (same) { S.paused = w.paused; hud(); return corner(); }
    UI.closeDialog(); S.paused = false;
    if (!k) startFree(); else if (S.saves[k]) startMatch(k, S.saves[k].cfg, S.saves[k]); else { toMenu(k === 'tour' ? 'tour' : null); return UI.status('Trận này đã kết thúc ở tab kia.', '', 4000); }
    UI.status('Đã lấy bản mới nhất từ tab kia.', '', 4000);
  }
  const saveProfile = () => { if (sync()) return true; let ok = false; try { ok = B.Career.save(profile) !== false; } catch (e) { /* bộ nhớ bị chặn */ } known[B.Career.KEY] = read(B.Career.KEY); UI.noSave = !ok; return ok; };
  const saveMatches = () => sync() || put(KEY, JSON.stringify(S.saves));
  const lvOf = () => B.Career.levelOf(profile.xp);
  const cueOf = id => B.Career.CUES.find(c => c.id === id) || B.Career.CUES[0];
  const slot = () => S.mode === 'tour' ? 'tour' : S.mode === 'quick' ? 'quick' : null;
  const packBalls = w => w.balls.map(b => ({ id: b.id, x: b.pos.x, z: b.pos.z, state: live(b) ? 'rest' : b.state === 'off' ? 'off' : 'pocketed', pocket: b.pocket }));
  function unpackBalls(w, list) {
    const on = list.filter(b => b.state === 'rest');
    w.setBalls(list.map((b, i) => b.state === 'rest' ? { id: b.id, x: b.x, z: b.z } : { id: b.id, x: 9 + i * .2, z: 9 }));
    for (const b of list) if (b.state !== 'rest') { const o = w.getBall(b.id); if (o) { o.state = b.state; o.pocket = b.pocket; o.pos.y = -1; } }
    return on;
  }
  function pack() {
    return { cfg: S.cfg, g: S.g ? S.g.serialize() : null, balls: S.saveBalls || packBalls(S.world), chalk: S.chalk, stats: S.stats, mode: S.mode, drill: S.drill && S.drill.id, run: null };
  }
  // Thế bi đang bày ở Bàn tự do, tự lưu để thoát hay tải lại trang vẫn còn. now: các bi lúc này, lay: thế đầu. Bài lý thuyết mượn bàn thì không lưu.
  const FREE = 'bida3d_free', DEF_FREE = [{ id: 0, x: -.55, z: .1 }, { id: 1, x: .35, z: -.18 }, { id: 2, x: .8, z: .3 }, { id: 3, x: .1, z: .42 }], flat = L => L.map(b => ({ id: b.id, x: b.x, z: b.z }));
  function goodTable(L, T) {
    if (!Array.isArray(L) || L.length > 16 || !L.some(b => b && b.id === 0)) return null;
    for (let i = 0; i < L.length; i++) { const b = L[i]; if (!b || typeof b !== 'object' || !Number.isInteger(b.id) || b.id < 0 || b.id > 15 || !Number.isFinite(b.x) || !Number.isFinite(b.z) || Math.abs(b.x) > T.a - R + 1e-4 || Math.abs(b.z) > T.b - R + 1e-4) return null; for (let j = 0; j < i; j++) if (L[j].id === b.id || Math.hypot(L[j].x - b.x, L[j].z - b.z) < 2 * R - 1e-4) return null; }
    return flat(L);
  }
  // Bi cái vừa rơi lỗ thì tính luôn chỗ nó sẽ được đặt lại
  function restNow() { const L = packBalls(S.world).filter(b => b.state === 'rest'); if (!L.some(b => b.id === 0)) L.unshift(Object.assign({ id: 0, state: 'rest', pocket: null }, findSpot())); return L; }
  function keepFree(def) {
    if (S.mode !== 'free' || S.lesson || sync()) return; S.free = def ? null : { v: 1, now: S.phase === 'edit' ? onTable() : flat(restNow()), lay: flat(S.layout || onTable()) };
    put(FREE, def ? null : JSON.stringify(S.free));
  }
  function readFree(T) { const d = S.free, now = d && typeof d === 'object' && goodTable(d.now, T); return now ? { now, lay: goodTable(d.lay, T) || now } : null; }
  function autosave() {
    const k = slot(); S.saveBalls = packBalls(S.world); S.pack = pack();
    if (k && S.g.phase !== 'matchOver') { S.saves[k] = S.pack; saveMatches(); }
  }
  // Cú vừa đánh được ghi ngay lúc đầu cơ chạm bi: thoát hay tải lại giữa chừng thì cú đó vẫn được tính nốt, không đánh lại được.
  function saveRun() {
    if (!S.g || !S.pack) return; S.pack = pack(); S.pack.balls = packBalls(S.world); S.pack.run = { shot: S.shot, call: S.callNow, pushOut: S.pushOut, paid: false, cueId: S.cueId };
    const k = slot(); if (k) { S.saves[k] = JSON.parse(JSON.stringify(S.pack)); saveMatches(); }
  }
  const dropSave = k => { S.saves[k] = null; saveMatches(); };
  const snapshot = () => ({ sig: known[B.Career.KEY] ? sig(known[B.Career.KEY]) : null, profile, saves: S.saves, free: S.free, panel: panelNow, lesson: { cur: T.cur, vals: T.vals, from: T.from, on: S.lesson && S.lesson.id },
    live: S.screen === 'game' && S.pack ? Object.assign({}, S.pack, { view: S.view, aim: S.phase === 'aim' && !S.pack.run ? Object.assign({}, S.aim) : null, plan: S.plan }) : null });
  function reaim(L) { if (L.view) setView(L.view, true); if (L.plan) S.plan = L.plan; if (L.aim && S.phase === 'aim') { Object.assign(S.aim, L.aim); refreshCtl(); changed(); } }

  // ---------- màn hình ----------
  function theme() { return UI.themeOf(profile); }
  function menuScene() {
    S.table = B.Table.make({ size: '9ft', pocket: 'standard' });
    S.world = B.Physics.createWorld({ table: S.table, cloth: 'fast' });
    const spots = [[0, -.62, .16], [1, .42, -.3], [2, -.1, .37], [3, .86, .22], [4, .12, -.05], [5, -.86, -.36], [6, .66, .42], [7, .98, -.4], [8, .3, .2], [9, -.35, -.2], [10, .55, -.02], [11, -.98, .3], [13, -.2, -.45]];
    S.world.setBalls(spots.map(b => ({ id: b[0], x: b[1], z: b[2] })));
    scene.setTable(S.table, theme()); scene.setTrail(false); scene.clearTrail(); scene.updateAim(null, { show: 'none' }); scene.setTarget(null); scene.highlight([]); scene.markPocket(null); scene.setHand({ visible: false });
    scene.updateCue({ visible: false, x: 0, y: R, z: 0, dir: 0, elev: 0, a: 0, b: 0, pull: 0 });
    scene.camera.setMode('free');
  }
  function toMenu(panel) {
    peek(false); S.token++; S.mode = 'menu'; S.phase = 'idle'; S.g = null; S.drill = null; S.paused = false; S.pack = null; S.replay = null; S.real = null;
    UI.closeDialog(); UI.tip(null); stopCoach(); UI.screen('menu'); S.screen = 'menu';
    menuScene(); insets(); scene.resize();
    openPanel(panel || null);
  }
  function drawMenu() {
    const q = S.saves.quick;
    UI.menu(profile, lvOf(), q && q.cfg ? `${B.Rules.GAMES[q.cfg.game].name}, ${q.g.players[0].name} ${q.g.score[0]}–${q.g.score[1]} ${q.g.players[1].name}` : null, panelNow);
  }
  function openPanel(name) {
    const was = panelNow, back = UI.focusMark(); panelNow = name; if (name !== 'theory') { T.unmount(); T.from = null; } drawMenu();
    if (!name) { UI.closePanel(); return UI.focusMenu(was); }
    const lv = lvOf();
    if (name === 'quick') UI.quick(quick);
    else if (name === 'tour') { const c = B.Career.currentMatch(profile); UI.tour(profile, lv, c, c ? B.Career.bracket(profile) : null, !!S.saves.tour); }
    else if (name === 'practice') UI.practice(profile);
    else if (name === 'shop') UI.shop(profile, lv, shopTab);
    else if (name === 'profile') UI.profile(profile, lv);
    else if (name === 'guide') UI.guide();
    else if (name === 'theory') UI.theory();
    else if (name === 'settings') UI.settings(profile.settings);
    UI.focusPanel(was === name ? back : null);
  }

  // ---------- bắt đầu ----------
  function enter(mode, cfg, saved) {
    claim(); { const c = S.pickCue && cueOf(S.pickCue); if (c && c.kind !== 'play') S.pickCue = null; } // cơ phá, cơ nhảy chỉ giữ trong bài đang đánh
    peek(false); S.token++; S.think = S.ghost = S.chalkAt = null; S.mode = mode; S.cfg = cfg; S.paused = false; S.replay = null; S.real = null; S.pack = null; S.saveBalls = null; S.drag = null; S.undo = null; S.sample = false; S.last = S.mine = S.before = null; S.layout = null; S.zone = null; S.lesson = null; S.again = null; S.pickHere = false; T.unmount(); stopCoach(); if (S.ownAim) { S.plan.play = S.ownAim.power; S.ownAim = null; } S.suggest = false; S.sugAim = null; S.shot = null; S.ff = false; S.pushOut = false; S.busy = false;
    S.table = B.Table.make({ size: cfg.size, pocket: cfg.pocket });
    S.world = newWorld(cfg);
    S.assist = cfg.assist || profile.settings.assist; S.view = profile.settings.view; S.cueId = profile.cue; S.chalk = saved && saved.chalk || [1, 1];
    S.stats = saved && saved.stats || { shots: [0, 0], potted: [0, 0], fouls: [0, 0], best: [0, 0], run: [0, 0], attempts: [0, 0], made: [0, 0], outcomes: [], coins: 0, xp: 0 };
    S.aim = { dir: 0, elev: 0, a: 0, b: 0, power: S.plan.play }; S.pull = 0;
    UI.screen('game'); S.screen = 'game'; panelNow = null; UI.status('');
    scene.setTable(S.table, theme()); scene.setTarget(null); scene.highlight([]); scene.markPocket(null); scene.clearTrail(); if (S.mode === 'drill' || S.mode === 'free') scene.setTrail(true); else scene.setTrail(true, { fade: true, color: '#ffffff', life: 4 }); UI.setStroke(profile.settings.stroke); UI.note('');
    scene.setCue(cueOf(S.cueId).look); insets(); scene.camera.setMode(S.view, true); scene.resize(); scene.camera.snap();
    const low = canvas.clientHeight < 420; if (low !== !!S.lowZoom) { S.lowZoom = low; const t = scene.camera.params.tp; t.dist *= low ? .72 : 1 / .72; } // màn thấp: đứng gần hơn cho bi to
  }
  // Khung vẽ đã nằm ngoài các thanh HUD; chỉ chừa chỗ cho dòng thông báo và nút nổi ở góc.
  function insets() { scene.camera.setInsets(S.screen === 'game' ? canvas.clientHeight < 420 ? { top: 14, bottom: 14, left: 6, right: 6 } : { top: 52, bottom: 64, left: 8, right: 8 } : {}); }
  const human = () => profile.name || 'Bạn';
  function startMatch(mode, cfg, saved) {
    if (!saved) return openMatch(mode, cfg); const tk = S.token;
    try { return openMatch(mode, cfg, saved); } catch (e) { console.warn('ván lưu hỏng', e); if (S.token === tk) S.token++; dropSave(mode); toMenu(mode === 'tour' ? 'tour' : null); UI.dialog({ title: 'Không mở được ván lưu', html: '<p>Bản lưu của ván này bị hỏng nên đã được bỏ. Xu, cấp và cơ của bạn vẫn còn nguyên.</p>', esc: 'ok', buttons: [{ id: 'ok', label: 'Đã hiểu', kind: 'pri' }] }); }
  }
  function openMatch(mode, cfg, saved) {
    enter(mode, cfg, saved);
    if (saved) { S.g = B.Rules.restore(saved.g); unpackBalls(S.world, saved.balls); }
    else {
      const n1 = cfg.name1 || human(), low = x => String(x).trim().toLowerCase(), n2 = low(n1) === low(cfg.name2) ? cfg.name2 + ' (2)' : cfg.name2; // trùng tên thì thêm (2) cho người sau
      S.g = B.Rules.create(cfg.game, { players: [{ name: n1, ai: null }, { name: n2, ai: cfg.level == null ? null : cfg.level }], raceTo: cfg.raceTo, breakRule: cfg.breakRule, callShot: cfg.callShot, breaker: cfg.breaker || 0 });
      rack();
    }
    if (saved && saved.run) return resumeRun(saved.run);
    if (S.g.phase === 'rackOver') { S.out = null; S.pack = pack(); return rackEnd(); }
    nextTurn();
  }
  function resumeRun(run) {
    const w = S.world; S.shot = run.shot; S.callNow = run.call; S.pushOut = run.pushOut; S.paid = run.paid; S.beforeSnap = B.Rules.snapshot(w); S.before = w.clone(); S.last = S.mine = { world: S.before, shot: run.shot, call: run.call, brk: S.g.phase === 'break', cueId: run.cueId }; if (isAI()) S.mine = null;
    S.pack = pack(); S.pack.run = run; w.drainEvents(); w.strike(run.shot); measure(null); S.events = w.simulate(45); S.phase = 'settle'; UI.alt(''); UI.enable(false); hud(); corner(); refreshCtl();
    scene.syncBalls(w); settle(); UI.status('Cú đánh dở đã được tính nốt. ' + S.out.message, S.out.foul ? 'foul' : '', 6000);
  }
  function rack() { S.world.setBalls(B.Rules.rack(S.cfg.game, S.table, Math.random)); }
  const nm = s => String(s || '').trim();
  function startQuick() {
    profile.settings.quick = quick; saveProfile();
    const q = quick, ai = q.opp === 'ai';
    startMatch('quick', { game: q.game, raceTo: +q.raceTo, size: q.size, pocket: q.pocket, cloth: q.cloth, rail: q.rail, breakRule: q.breakRule, callShot: !!q.call, assist: q.assist, level: ai ? q.level : null, name1: ai ? '' : nm(q.name1), name2: ai ? UI.levelName(q.level) : nm(q.name2) || 'Người 2' });
  }
  function startTour() {
    const c = B.Career.currentMatch(profile); if (!c) return openPanel('tour');
    if (S.saves.tour) return startMatch('tour', S.saves.tour.cfg, S.saves.tour);
    const k = c.cfg || {}, t = B.Career.TOURNAMENTS.find(x => x.id === (profile.tour.id)) || {}, v = n => k[n] !== undefined ? k[n] : t[n];
    const big = B.Career.TOURNAMENTS.indexOf(t) >= B.Career.TOURNAMENTS.length / 2;
    startMatch('tour', { game: String(v('game')), raceTo: v('raceTo'), size: v('tableSize') || '9ft', pocket: v('pocket') || 'standard', cloth: v('cloth') || 'fast', breakRule: v('breakRule') || 'winner', callShot: v('callShot'),
      assist: big && profile.settings.assist === 'full' ? 'short' : profile.settings.assist, level: c.opponent.level, name2: c.opponent.name, tour: t.name, roundName: c.roundName, breaker: Math.random() < .5 ? 0 : 1 });
  }
  function drillBalls(d) { const l = d.balls || d.setup(S.table); return l.map(b => ({ id: b.id, x: b.x, z: b.z })); }
  function startDrill(id) {
    const d = B.Drills.LIST.find(x => x.id === id), t = d.table || {};
    enter('drill', { size: t.size || '9ft', pocket: t.pocket || 'standard', cloth: d.cloth || t.cloth || 'fast', assist: profile.settings.assist });
    S.drill = d; S.g = null; S.suggest = false; S.tipped = false; S.home = null; resetDrill();
  }
  function resetDrill() {
    const d = S.drill; S.token++; S.world.setBalls(S.home || (S.home = drillBalls(d))); S.before = null; scene.clearTrail(); scene.setTarget(d.target || null); S.replay = null; S.sample = false;
    S.saveBalls = packBalls(S.world); S.pack = pack(); beginAim(); if (!S.tipped && d.tip) { S.tipped = true; UI.status(d.tip, '', 9000); }
  }
  function startFree(saved) {
    const F = freeCfg(); enter('free', { size: '9ft', pocket: 'standard', cloth: F.cloth, rail: F.rail, assist: profile.settings.assist, game: '9' }); S.g = null; S.drill = null; const old = saved ? null : readFree(S.table);
    if (saved) unpackBalls(S.world, saved.balls); else S.world.setBalls(old ? old.now : DEF_FREE);
    S.layout = saved && goodTable(saved.lay, S.table) || (old ? old.lay : onTable()); S.saveBalls = packBalls(S.world); S.pack = pack(); beginAim();
  }

  // ---------- mục Vật lý ----------
  // Bài học dùng đúng nỉ, băng và cây cơ của Bàn tự do, nên số trong hình khớp với cú thử trên bàn.
  T.setHost(() => { const F = freeCfg(), c = cueOf(freeCue()); return { cloth: F.cloth, params: RAIL[F.rail] || {}, cue: c, cueName: c.name, speedOf: p => speedOf(p, c) }; });
  function lessonAim() { const g = S.lesson.go, s = g.shot; Object.assign(S.aim, { dir: s.dir || 0, elev: s.elev || 0, a: s.a || 0, b: s.b || 0, power: g.p }); refreshCtl(); changed(); }
  function tryLesson(id, go) {
    go = go || T.go(id); if (!go) return; startFree({ balls: go.balls.map(b => Object.assign({ state: 'rest' }, b)) }); S.lesson = { id, go, lay: S.layout }; lessonAim(); hud(); corner(); UI.status('Hướng, xoáy và lực đã đặt như trong bài. Bấm Đánh để thử.', '', 5000);
  }
  function openLesson(id) {
    if (S.screen === 'game') { const k = slot(); T.cur = id; T.from = k ? S.saves[k] ? k : null : S.lesson ? null : S.mode; S.keep = S.drill ? S.drill.id : { balls: S.pack ? S.pack.balls : packBalls(S.world), lay: S.layout }; return toMenu('theory'); } // ván đang đánh đã được lưu ở đầu cú
    T.cur = T.get(id) ? id : null; openPanel('theory');
  }
  function closePanel() { const id = T.cur; if (panelNow !== 'theory' || !id) return openPanel(null); T.cur = null; openPanel('theory'); const e = $('panel').querySelector(`[data-arg="${id}"]`); if (e) e.focus(); }
  // Bài giải thích đúng chuyện vừa xảy ra trong phần Phân tích
  const lyOf = (a, q) => /thiếu lực/i.test(a.what) ? 'luc' : /Trượt cơ|Cú thủ/.test(a.what) ? null : /băng/.test(a.what) ? 'bang' : /bi cái cũng rơi/.test(a.what + a.tip) ? 'cule' : q && Math.abs(q.a) > .15 ? 'cong' : 'goccat';
  const showCoach = a => UI.coach(a && Object.assign(a, { ly: lyOf(a, S.mine && S.mine.shot) }));

  // ---------- thế bi đã lưu ----------
  const freeCfg = () => Object.assign({ cloth: 'fast', rail: 'std' }, profile.settings.free);
  const onTable = () => S.world.balls.filter(live).map(b => ({ id: b.id, x: b.pos.x, z: b.pos.z }));
  // Mã thế bi: BIDA1- rồi mỗi bi 9 ký tự: số bi (hệ 16), x và z (4 ký tự hệ 36 mỗi số, bước dưới 2 phần nghìn milimét)
  const QN = 36 ** 4 - 1, q4 = v => Math.round(clamp((v + 1.5) / 3, 0, 1) * QN).toString(36).padStart(4, '0');
  const encodeTable = L => 'BIDA1-' + L.map(b => b.id.toString(16) + q4(b.x) + q4(b.z)).join('');
  function decodeTable(s) {
    const m = /^BIDA1-((?:[0-9a-f][0-9a-z]{8}){1,16})$/i.exec(String(s).replace(/\s+/g, '')); if (!m) return null;
    const T = S.table, L = m[1].toLowerCase().match(/.{9}/g).map(c => ({ id: parseInt(c[0], 16), x: parseInt(c.slice(1, 5), 36) / QN * 3 - 1.5, z: parseInt(c.slice(5), 36) / QN * 3 - 1.5 }));
    if (!L.some(b => b.id === 0) || new Set(L.map(b => b.id)).size !== L.length) return null;
    for (let i = 0; i < L.length; i++) { if (Math.abs(L[i].x) > T.a - R + 1e-5 || Math.abs(L[i].z) > T.b - R + 1e-5) return null; for (let j = 0; j < i; j++) if (Math.hypot(L[i].x - L[j].x, L[i].z - L[j].z) < 2 * R - 1e-5) return null; }
    return L;
  }
  const tables = () => { const s = profile.settings; if (!Array.isArray(s.tables)) s.tables = []; const ok = s.tables.filter(t => t && typeof t === 'object' && typeof t.name === 'string' && typeof t.code === 'string'); if (ok.length !== s.tables.length) s.tables = ok; return s.tables; };
  function tablesDlg(msg, code) { UI.dialog({ title: 'Bàn và thế bi', wide: true, html: UI.tablesHtml(tables(), code || encodeTable(onTable()), freeCfg(), msg), esc: 'ok', buttons: [{ id: 'ok', label: 'Xong', kind: 'pri' }] }); }
  function openTable(L, def) { S.world.setBalls(L); S.layout = L; S.before = S.last = S.mine = null; scene.clearTrail(); S.saveBalls = packBalls(S.world); S.pack = pack(); UI.closeDialog(); beginAim(); keepFree(def); if (S.lesson && L === S.lesson.lay) { lessonAim(); hud(); } }
  async function tbAct(a, arg) {
    if (S.mode !== 'free' || S.phase !== 'edit' || !$('tbName')) return; // chỉ khi hộp Bàn và thế bi đang mở
    const T = tables(), t = T[+arg];
    if (a === 'tbSave') { const n = $('tbName').value.trim() || 'Thế ' + (T.length + 1); if (T.length >= 40) return tablesDlg('Đã đủ 40 thế. Hãy xoá bớt.'); T.push({ name: n, code: encodeTable(onTable()) }); return tablesDlg(saveProfile() ? 'Đã lưu “' + n + '”.' : 'Giữ được “' + n + '” tới khi đóng trang: trình duyệt này không cho lưu. Hãy bấm Lấy mã và chép lại.'); }
    if (a === 'tbDel') { if (t) T.splice(+arg, 1); saveProfile(); return tablesDlg(t ? 'Đã xoá “' + t.name + '”.' : ''); }
    if (a === 'tbReset') { openTable(flat(DEF_FREE), true); return UI.status('Đã về thế mặc định.', '', 2500); }
    if (a === 'tbShare') return t && tablesDlg('Mã của “' + t.name + '” đã hiện ở ô Mã để gửi.', t.code);
    if (a === 'tbOpen' || a === 'tbLoad') { const n = t ? t.name : 'mã vừa dán', L = decodeTable(t && a === 'tbOpen' ? t.code : $('tbIn').value); if (!L) { $('tbMsg').textContent = 'Mã không đúng: mã phải bắt đầu bằng BIDA1-, có bi cái, các bi không chồng nhau.'; return; } openTable(L); return UI.status('Đã xếp: ' + n + '.', '', 2500); }
    if (a === 'tbCopy') { const e = $('tbCode'); e.focus(); e.select(); let ok = false; try { await navigator.clipboard.writeText(e.value); ok = true; } catch (x) { try { ok = document.execCommand('copy'); } catch (y) { /* */ } } const m = $('tbMsg'); if (m) m.textContent = ok ? 'Đã sao chép mã.' : 'Trình duyệt chặn sao chép. Mã đã được bôi đen, hãy tự chép.'; }
  }

  // ---------- sao lưu hồ sơ ----------
  // Mã = BIDAHS1- + base64url(JSON) + - + tổng kiểm. Khôi phục chỉ giữ những gì game biết, trong khoảng hợp lý; phần còn lại bỏ.
  const BK = 'BIDAHS1-', BKV = 1, isO = x => !!x && typeof x === 'object' && !Array.isArray(x);
  function encodeProfile() {
    const u = unescape(encodeURIComponent(JSON.stringify({ v: BKV, t: Date.now(), p: profile, f: S.free }))), b = btoa(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return BK + b + '.' + sig(b).toString(36);
  }
  function cleanSettings(s) {
    const o = {}, C = Object.keys(B.Physics.CLOTHS || { fast: 1, medium: 1, slow: 1 }), T = B.Table, lv = B.AI.LEVELS.map(l => l.id), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : undefined, one = (v, L) => L.includes(v) ? v : undefined, num = (v, a, b) => Number.isFinite(v) ? clamp(v, a, b) : Number.isFinite(parseFloat(v)) && typeof v === 'string' ? clamp(parseFloat(v), a, b) : undefined; if (!isO(s)) return o;
    const put = (d, k, v) => { if (v !== undefined) d[k] = v; }, A = ['full', 'short', 'none'], cl = ['fast', 'medium', 'slow'].filter(x => C.includes(x) || !B.Physics.CLOTHS), rl = Object.keys(RAIL);
    put(o, 'volume', num(s.volume, 0, 1)); put(o, 'sens', num(s.sens, .3, 2.5)); put(o, 'push', num(s.push, .4, 2.5)); put(o, 'quality', one(s.quality, ['low', 'medium', 'high'])); put(o, 'view', one(s.view, UI.VIEWS.map(v => v[0]))); put(o, 'assist', one(s.assist, A)); put(o, 'stroke', one(s.stroke, ['set', 'pull']));
    for (const k of ['haptic', 'slowmo', 'ambience', 'slowPick', 'shortHint', 'realHand']) if (s[k] != null) o[k] = +s[k] ? 1 : 0;
    if (s.tut === 'off') o.tut = 'off'; else if (isO(s.tut)) { o.tut = {}; for (const k of TUT) if (s.tut[k]) o.tut[k] = 1; }
    if (isO(s.plan)) { o.plan = {}; put(o.plan, 'play', num(s.plan.play, .02, 1)); put(o.plan, 'brk', num(s.plan.brk, .02, 1)); }
    if (isO(s.free)) { o.free = {}; put(o.free, 'cloth', one(s.free.cloth, cl)); put(o.free, 'rail', one(s.free.rail, rl)); }
    if (Array.isArray(s.tables)) o.tables = s.tables.filter(t => isO(t) && typeof t.name === 'string' && typeof t.code === 'string' && t.code.length < 600 && decodeTable(t.code)).slice(0, 40).map(t => ({ name: t.name.slice(0, 28), code: t.code }));
    if (isO(s.quick)) { const q = s.quick, d = o.quick = {}; put(d, 'game', one(String(q.game), Object.keys(B.Rules.GAMES))); put(d, 'opp', one(q.opp, ['ai', 'human'])); put(d, 'level', one(q.level, lv)); put(d, 'name1', str(q.name1, 18)); put(d, 'name2', str(q.name2, 18)); put(d, 'raceTo', one(+q.raceTo, [1, 2, 3, 5, 7, 9])); put(d, 'size', one(q.size, Object.keys(T.SIZES))); put(d, 'pocket', one(q.pocket, Object.keys(T.MOUTHS))); put(d, 'cloth', one(q.cloth, cl)); put(d, 'rail', one(q.rail, rl)); put(d, 'breakRule', one(q.breakRule, ['winner', 'alternate'])); if (q.call != null) d.call = +q.call ? 1 : 0; put(d, 'assist', one(q.assist, A)); }
    return o;
  }
  // Trả về { p, f, t, skip } hoặc { err: câu giải thích }
  function decodeProfile(txt) {
    // Tin nhắn, thư, ghi chú hay chèn ký tự ẩn, dấu trích dẫn, xuống dòng và lời kèm: bỏ hết rồi tìm mã ở giữa. Biết trước tổng kiểm nên chữ dính sát sau mã không lẫn vào được.
    const s = String(txt || '').replace(/[\s\u00ad\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe0f\ufeff>]+/g, ''), bad = { err: 'Mã không đúng hoặc bị thiếu. Hãy chép lại nguyên cả mã, bắt đầu bằng ' + BK + '.' }, late = { err: 'Mã này tạo từ bản game mới hơn. Hãy tải lại trang để lấy bản mới rồi thử lại.' }; if (!s) return { err: 'Hãy dán mã sao lưu vào ô trên.' };
    let m = null, cut = false, newer = false; if (s.length > 1e6) return bad;
    for (const h of s.matchAll(/BIDAHS\d+-/g)) { // mỗi chỗ mở đầu xét riêng: mã hỏng đứng trước không nuốt mã tốt đứng sau
      const x = /^BIDAHS(\d+)-(?:([\w-]+)(?:\.([0-9a-z]*))?)?/.exec(s.slice(h.index)); if (x[1] !== '1') { newer = true; continue; } const c = x[2] ? sig(x[2]).toString(36) : '', t = x[3] || '';
      if (c && t.startsWith(c)) { m = x; break; } if (!t || c.startsWith(t)) cut = true;
    }
    if (!m) return cut ? { err: 'Mã bị cắt phần cuối. Nếu tin nhắn bị tách, hãy dán nối các phần.' } : newer ? late : /BIDA1-/.test(s) ? { err: 'Đây là mã thế bi, không phải mã hồ sơ. Mã thế bi mở trong Bàn tự do.' } : bad;
    let o; try { o = JSON.parse(decodeURIComponent(escape(atob(m[2].replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return bad; }
    if (!isO(o) || !isO(o.p)) return bad; if (!(o.v <= BKV)) return late;
    const q = o.p, lim = (v, hi) => Number.isFinite(v) && v >= 0 && v <= hi; if (!lim(q.coins, 1e9) || !lim(q.xp, 1e9)) return { err: 'Số xu hoặc điểm kinh nghiệm trong mã không hợp lệ, nên không khôi phục.' };
    let p; try {
      const F = B.Career.fresh(), z = JSON.parse(JSON.stringify(q)); for (const k of ['tour', 'lastTour']) if (isO(z[k]) && Array.isArray(z[k].players)) z[k].players = z[k].players.map(w => isO(w) && typeof w.name === 'string' ? Object.assign({ name: w.name.slice(0, 40), level: w.level }, w.me ? { me: true } : {}) : w);
      p = B.Career.migrate(z); for (const k in p) if (!(k in F)) delete p[k]; p.name = p.name.trim().slice(0, 18) || 'Bạn'; p.settings = cleanSettings(q.settings);
      const pos = v => Number.isFinite(v) && v > 0 ? Math.min(v, 1e9) : 0; for (const k in p.stats) { if (!(k in F.stats)) delete p.stats[k]; else if (k === 'beat') { const b = {}; for (const l in B.Career.RATING) if (pos(p.stats.beat[l])) b[l] = pos(p.stats.beat[l]); p.stats.beat = b; } else p.stats[k] = pos(p.stats[k]); }
      const only = (x, ids) => { for (const k in x) if (!ids.includes(k)) delete x[k]; }; only(p.drills, B.Drills.LIST.map(d => d.id)); only(p.achievements, B.Career.ACHIEVEMENTS.map(a => a.id)); only(p.trophies, B.Career.TOURNAMENTS.map(t => t.id));
      B.Career.summary(p); B.Career.currentMatch(p); B.Career.bracket(p);
    } catch (e) { return bad; }
    const T = S.table, now = isO(o.f) && goodTable(o.f.now, T), skip = Array.isArray(q.cues) ? q.cues.filter((c, i, L) => L.indexOf(c) === i && !p.cues.includes(c)).length : 0;
    return { p, f: now ? { v: 1, now, lay: goodTable(o.f.lay, T) || now } : null, t: Number.isFinite(o.t) && o.t > 1.6e12 && o.t < 4e12 ? o.t : null, skip };
  }
  let bk = null; const canFile = () => { try { return window.self === window.top && 'download' in document.createElement('a'); } catch (e) { return false; } }; // khung nhúng thường chặn tải tệp
  const say = t => { const m = $('bkMsg'); if (m) m.textContent = t; };
  async function copyFrom(e) { e.focus(); e.select(); try { await navigator.clipboard.writeText(e.value); return true; } catch (x) { try { return document.execCommand('copy'); } catch (y) { return false; } } }
  async function backupAct(a) {
    if (a === 'backup') return void UI.dialog({ title: 'Sao lưu hồ sơ', html: UI.backupHtml(encodeProfile(), canFile()), esc: 'ok', buttons: [{ id: 'ok', label: 'Xong', kind: 'pri' }] });
    if (a === 'bkCopy') { const e = $('bkCode'); if (e) say(await copyFrom(e) ? 'Đã sao chép mã. Hãy dán vào ghi chú hoặc tin nhắn cho chính mình.' : 'Trình duyệt chặn sao chép. Mã đã được bôi đen, hãy tự chép.'); return; }
    if (a === 'bkFile') { const e = $('bkCode'); if (!e) return; try { const u = URL.createObjectURL(new Blob([e.value], { type: 'text/plain' })), l = document.createElement('a'), d = new Date(), z = n => String(n).padStart(2, '0'); l.href = u; l.download = `bida3d-sao-luu-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.txt`; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); say('Đã gửi tệp cho trình duyệt. Nếu không thấy tệp, hãy dùng Sao chép mã.'); } catch (x) { say('Không tạo được tệp. Hãy dùng Sao chép mã.'); } return; }
    if (a === 'restore') { bk = null; UI.dialog({ title: 'Khôi phục hồ sơ', html: UI.restoreHtml(), esc: 'no', buttons: [{ id: 'no', label: 'Đóng' }] }); const e = $('bkIn'), f = $('bkPick'), clear = () => { bk = null; $('bkPrev').hidden = true; say(''); }; e.oninput = clear; e.focus({ preventScroll: true }); f.onchange = async () => { const x = f.files && f.files[0]; f.value = ''; if (!x) return; clear(); if (x.size > 4e5) return say('Tệp quá lớn, không phải tệp sao lưu.'); try { e.value = await x.text(); backupAct('bkCheck'); } catch (y) { say('Không đọc được tệp.'); } }; return; }
    if (a === 'bkCheck') { const e = $('bkIn'); if (!e) return; const r = decodeProfile(e.value); bk = r.err ? null : r; $('bkPrev').hidden = !bk; if (!bk) return say(r.err); say(r.skip ? `Bỏ qua ${r.skip} cây cơ mà game không có.` : ''); UI.restorePreview(profile, r.p, r.t, ['quick', 'tour'].filter(k => S.saves[k]).map(k => { const g = S.saves[k].g; return `${k === 'tour' ? 'trận giải' : 'ván chơi nhanh'} ${g.players[0].name} gặp ${g.players[1].name}, tỉ số ${g.score.join('–')}`; })); $('bkOk').scrollIntoView({ block: 'nearest' }); return; }
    if (a === 'bkApply') {
      if (!bk || S.screen === 'game') return; const r = bk; bk = null; setProfile(r.p); S.saves = { quick: null, tour: null }; S.pickCue = null; S.free = r.f; saveMatches(); put(FREE, r.f && JSON.stringify(r.f)); const ok = saveProfile(); scene.setTheme(theme()); try { setQuality(profile.settings.quality); B.Audio.setVolume(profile.settings.volume); B.Audio.ambience(!!+profile.settings.ambience); } catch (e) { /* */ } openPanel(panelNow);
      return void UI.dialog({ title: 'Đã khôi phục', html: `<p>${ok ? 'Hồ sơ đã lấy lại và lưu trong trình duyệt này.' : 'Hồ sơ đã lấy lại, nhưng trình duyệt này không cho lưu nên đóng trang là mất.'}</p>`, esc: 'ok', buttons: [{ id: 'ok', label: 'Đã hiểu', kind: 'pri' }] });
    }
  }

  // ---------- thẻ nhắc lần đầu ----------
  const TUT = ['aim', 'power', 'shoot', 'lines', 'call', 'spin'];
  function tutDone(...ks) { const s = profile.settings, d = s.tut; if (!d || d === 'off') return; let n = 0; for (const k of ks) if (!d[k]) { d[k] = 1; n = 1; } if (!n) return; if (TUT.every(k => d[k])) s.tut = 'off'; saveProfile(); tut(); }
  function tut() {
    const d = profile.settings.tut; if (!d || d === 'off' || S.phase !== 'aim' || S.replay || S.screen !== 'game') { S.tutK = null; return UI.tip(null); }
    const p = S.pred, can = { aim: true, power: true, shoot: true, lines: d.shoot && S.assist === 'full' && p && p.hit && p.cueAfter.length > 1, call: d.shoot && S.g && S.g.needsCall && S.call && !S.pushOut, spin: d.shoot }, k = S.tutK = TUT.find(x => !d[x] && can[x]);
    if (!k) return UI.tip(null); const set = profile.settings.stroke === 'set', touch = coarse();
    const C = { aim: ['Ngắm', 'Kéo ngang trên bàn để xoay cơ. Vạch trắng là đường bi cái sẽ đi.' + (touch ? '' : ' Phím ← → để chỉnh từng chút.')], power: ['Đặt lực', set ? 'Chạm thanh lực bên phải để đặt, càng xuống thấp càng mạnh. Kéo để chỉnh từng chút, hoặc bấm − và +.' : 'Thanh lực bên phải: kéo càng dài, cú càng mạnh. Chạm vào thanh để đặt mức dự định.'], shoot: ['Đánh', set ? 'Vừa ý rồi thì bấm nút Đánh.' : 'Kéo thanh lực xuống rồi thả tay là đánh.'],
      lines: ['Đọc đường ngắm', 'Muốn ăn bi thì đưa vạch vàng vào lỗ. Vạch xanh đứt cho biết bi cái chạy đi đâu sau đó.'], call: ['Gọi lỗ', 'Phải báo trước ăn bi nào, vào lỗ nào. Bấm bi hoặc tên lỗ ở dải Gọi để đổi. Không định ăn thì chọn Thủ.'], spin: ['Xoáy', 'Kéo chấm xanh trên bi cái nhỏ: lên trên thì bi cái chạy tới, xuống dưới thì lùi lại, sang bên thì bật lệch khi chạm băng.'] }[k];
    const M = { aim: 'Kéo ngang trên bàn để xoay cơ.', power: set ? 'Chạm hoặc kéo thanh lực, xuống thấp là mạnh.' : 'Kéo thanh lực càng dài, cú càng mạnh.', shoot: set ? 'Vừa ý rồi thì bấm nút Đánh.' : 'Kéo thanh lực xuống rồi thả tay.', lines: 'Đưa vạch vàng vào lỗ là ăn. Vạch xanh đứt: bi cái chạy đi đâu.', call: 'Bấm bi hoặc tên lỗ ở dải Gọi để đổi. Không định ăn thì chọn Thủ.', spin: 'Kéo chấm xanh trên bi cái nhỏ: lên thì chạy tới, xuống thì lùi.' }[k]; // bản ngắn cho điện thoại
    UI.tip({ k, mini: M, title: C[0], text: C[1], key: k === 'lines', n: (TUT.indexOf(k) + 1) + '/' + TUT.length });
  }

  // ---------- lượt ----------
  const me = () => S.g ? S.g.turn : 0;
  const isAI = i => S.g && S.g.players[i == null ? S.g.turn : i].ai != null;
  function validSpot(x, z) { const g = S.g; if (g && g.ballInHand) return g.canPlaceCue ? g.canPlaceCue(S.world, x, z) : S.world.canPlace(0, x, z); return S.world.canPlace(0, x, z); }
  function findSpot() {
    const T = S.table;
    for (let r = 0; r < 60; r++) for (let k = 0; k < 8; k++) { const x = T.headX - .06 - (r * .012) * Math.abs(Math.cos(k)), z = r * .018 * Math.sin(k * TAU / 8); if (Math.abs(x) < T.a - R && Math.abs(z) < T.b - R && validSpot(x, z)) return { x, z }; }
    return { x: T.headX - .06, z: 0 };
  }
  function nextTurn() {
    const g = S.g; S.events = []; S.shot = null; S.ff = false; S.pushOut = false; S.replay = null;
    if (g.ballInHand && !live(S.world.getBall(0))) { const p = findSpot(); S.world.placeBall(0, p.x, p.z); }
    autosave(); hud();
    if (g.phase === 'pushDecision' || g.phase === 'breakDecision') return decide();
    if (isAI()) aiTurn(); else beginAim();
  }
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  function hud() { document.body.classList.toggle('realhand', !!+profile.settings.realHand);
    const c = profile.coins;
    if (S.drill) return UI.hud({ task: { name: S.drill.name, desc: S.drill.desc, stars: profile.drills[S.drill.id] || 0 }, coins: c });
    if (S.lesson) return UI.hud({ task: { name: T.get(S.lesson.id).name, desc: 'Cú trong bài, đặt sẵn trên bàn. Đổi hướng, lực, xoáy tuỳ ý rồi so với hình.' }, coins: c });
    if (!S.g) return UI.hud({ task: { name: 'Bàn tự do', desc: coarse() ? 'Bấm Sửa bàn để đặt bi. Đánh xong, bấm Đánh lại để thử lại cú đó.' : 'Bấm Sửa bàn để kéo đặt bi, thêm hoặc bớt bi. Bấm R để đánh lại cú vừa rồi.' }, coins: c });
    const g = S.g, left = S.world.balls.filter(b => b.id && live(b)).map(b => b.id), grp = { solid: [1, 2, 3, 4, 5, 6, 7, 8], stripe: [9, 10, 11, 12, 13, 14, 15, 8] };
    UI.hud({ players: g.players.map((p, i) => ({ name: p.name, score: g.score[i], balls: g.game === '8' && g.groups[i] ? grp[g.groups[i]] : null, sub: g.game === '8' ? 'Bàn mở' : g.fouls[i] ? g.fouls[i] + ' lỗi liên tiếp' : S.stats.run[i] > 1 && g.turn === i ? 'Chuỗi ' + S.stats.run[i] + ' bi' : '' })), turn: g.turn, raceTo: g.raceTo, rackNo: g.rackNo, left, shared: g.game === '8' ? null : B.Rules.GAMES[g.game].balls, coins: c });
  }
  const mine = () => S.g ? S.g.legalTargets(S.world) : [];
  // Bi của mình nhưng đang nằm sau vạch khi phải đánh từ trong vạch ra: chưa được chạm trước
  function kitchenHeld() { const g = S.g; if (!g || g.phase !== 'play' || !g.kitchenShot && g.ballInHand !== 'kitchen') return []; const L = mine(), all = g._targets ? g._targets(S.world.balls.filter(b => b.id && live(b)).map(b => b.id), g.turn) : L; return all.filter(i => !L.includes(i)); }

  // Mọi cặp bi–lỗ, cú dễ đứng trước: góc cắt nhỏ, gần, đường bi cái tới bi và bi tới lỗ đều thoáng. ghost = hướng bi cái để ăn.
  function pairs(w, ids) {
    const c = w.getBall(0).pos, L = w.balls.filter(b => b.id && live(b)), out = [];
    const clear = (x0, z0, x1, z1, skip) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1e-9; return !L.some(b => { if (b.id === skip) return false; const px = b.pos.x - x0, pz = b.pos.z - z0, u = clamp((px * dx + pz * dz) / l, 0, l); return Math.hypot(px - dx / l * u, pz - dz / l * u) < 2 * R + .001; }); };
    for (const id of ids) {
      const b = w.getBall(id).pos, d1 = Math.hypot(b.x - c.x, b.z - c.z), at = Math.atan2(b.z - c.z, b.x - c.x), seen = clear(c.x, c.z, b.x, b.z, id);
      for (const p of w.table.pockets) {
        const vx = p.aimX - b.x, vz = p.aimZ - b.z, d2 = Math.hypot(vx, vz) || 1e-9, gx = b.x - vx / d2 * 2 * R, gz = b.z - vz / d2 * 2 * R, ghost = Math.atan2(gz - c.z, gx - c.x), cut = Math.abs(wrap(Math.atan2(vz, vx) - ghost)) / DEG;
        const slant = p.kind === 'side' ? Math.acos(clamp(vz / d2 * p.sz, -1, 1)) / DEG : 0; // bi vào lỗ giữa quá xiên thì miệng lỗ không nhận
        if (cut > 72 || slant > 52) continue; out.push({ ball: id, pocket: p.id, dir: at, ghost, cut, blocked: !clear(c.x, c.z, gx, gz, id) || !clear(b.x, b.z, p.aimX, p.aimZ, id), seen, score: cut + slant * .35 + d1 * 5 + d2 * 14 });
      }
    }
    return out.sort((a, b) => a.score - b.score);
  }
  // Cơ đã đổi bằng nút Cơ ở Bàn tự do và bài tập được giữ tới khi đổi tiếp hoặc chọn cơ khác trong Tủ cơ.
  const freeCue = () => S.pickCue && profile.cues.includes(S.pickCue) ? S.pickCue : profile.cue;
  // placed: vừa đặt xong bi cái trên tay. g.ballInHand và g.kitchenShot giữ nguyên tới khi tính cú, để luật còn biết bi nào nằm trong vạch.
  function beginAim(keepDir, placed) {
    const cb = S.world.getBall(0); S.phase = 'aim'; stopCoach(); S.real = null; S.pull = 0; S.busy = false; S.call = null; S.sug = null;
    const A = S.aim; A.a = A.b = 0; A.elev = 0; S.drag = null; S.undo = null; S.brk = !!(S.g && S.g.phase === 'break'); A.power = S.brk ? S.plan.brk : S.plan.play;
    S.cueId = S.g ? S.g.phase === 'break' && profile.breakCue && profile.cues.includes(profile.breakCue) ? profile.breakCue : profile.cue : S.drill && S.drill.cue && !S.pickHere ? S.drill.cue : freeCue(); // bài cần cơ nhảy / cơ phá thì cho mượn
    scene.setCue(cueOf(S.cueId).look); UI.setCueName(cueOf(S.cueId).name);
    if (!keepDir) {
      const t = S.g ? mine() : S.world.balls.filter(b => b.id && live(b)).map(b => b.id), g = S.g, can = g && g.needsCall ? g.callable(S.world) : null; S.sug = pairs(S.world, t).find(p => !p.blocked && p.seen && (!can || can.includes(p.ball))) || null;
      let best = S.sug && S.world.getBall(S.sug.ball), bd = 1e9; // chỉ ngắm vào tâm bi, phần cắt góc để người chơi tự lo
      if (!best) for (const id of t) { const b = S.world.getBall(id), d = Math.hypot(b.pos.x - cb.pos.x, b.pos.z - cb.pos.z); if (d < bd) { bd = d; best = b; } }
      if (S.g && S.g.phase === 'break') A.dir = Math.atan2(-cb.pos.z, S.table.footX - cb.pos.x);
      else if (best) A.dir = Math.atan2(best.pos.z - cb.pos.z, best.pos.x - cb.pos.x);
    }
    setView(S.view, true); refreshCtl(); UI.alt(''); UI.enable(true); S.dirty = true;
    if (S.g) {
      const g = S.g, L = mine(), held = kitchenHeld(); scene.highlight(g.game !== '8' || L.length === 1 || held.length ? L : []);
      if (g.phase === 'break') UI.status(who() + (profile.settings.stroke === 'set' ? ' phá bi. Kéo trên bàn để ngắm, rồi bấm Đánh.' : ' phá bi. Kéo thanh lực hết cỡ rồi thả.'), '', 6000);
      else if (g.ballInHand && !placed) return beginHand();
      else if (held.length) UI.status(`Bi ${held.join(', ')} còn sau vạch đầu bàn: không được đánh thẳng vào.`, '', 6000);
      else if (g.canPushOut) UI.status(who() + ' được quyền đẩy bi (push-out).', '', 5000);
      else if (!$('status').textContent) UI.status(who() + ' đánh.', '', 2500);
    }
    hud(); corner();
  }
  const who = () => S.g.players[S.g.turn].name;
  function setLimit() { UI.setLimit(Math.min(UI.MAXO, B.Physics.safeOffset(cueSpec(), S.chalk[me()]))); }
  function refreshCtl() { const A = S.aim; setLimit(); UI.setSpin(A.a, A.b, A.elev); showPower(); UI.setElev(Math.round(A.elev / DEG), effElev() / DEG); UI.setDir(A.dir); UI.setChalk(S.chalk[me()]); UI.setView(S.view, S.assist); }
  // Bi cái bị ép xuống đá khi cơ dốc 10–50 độ: đánh mạnh là nảy khỏi bàn (ngưỡng đo từ chính mô phỏng).
  const risky = () => { const e = effElev(), v = speedOf(S.drag != null ? S.drag : S.aim.power); return e > .17 && e < .95 && v * Math.sin(e) * Math.cos(e) ** 2 > 1.2; };
  const moved = () => { const L = onTable(); return L.length !== S.layout.length || L.some(b => !S.layout.some(q => q.id === b.id && Math.hypot(q.x - b.x, q.z - b.z) < 1e-6)); };
  function corner() {
    if (S.peek) return; // nút đang bị giữ, không được thay
    tut(); let h = '';
    if (S.replay) h = '';
    else if (S.phase === 'run' || S.phase.startsWith('ai-') || S.phase === 'stroke') h = UI.cbtn('ff', 'ff', 'Tua nhanh ×3', S.ff);
    else if (S.phase === 'aim') {
      const g = S.g;
      if (risky()) h += '<span class="warn">Dễ văng bi: hạ cơ hoặc bớt lực</span>';
      if (S.zone && S.zone.scratch) h += '<span class="warn">Coi chừng bi cái rơi lỗ</span>';
      if (S.undo) h += UI.cbtn('undoAim', 'undo', 'Hướng cũ');
      if (g && g.needsCall && !S.pushOut && S.call) h += UI.callBar(S.call);
      if (g && g.canPushOut) h += UI.cbtn('push', '', 'Đẩy bi', S.pushOut);
      if (g && g.ballInHand) h += UI.cbtn('hand', 'hand', 'Dời bi cái');
      if (S.mode === 'free') h += UI.cbtn('edit', 'edit', 'Sửa bàn') + (S.lesson ? '' : UI.cbtn('clearTrail', 'clear', 'Xoá vệt'));
      if (S.mode === 'drill') h += S.drill.suggest ? (S.suggest ? UI.cbtn('shootSuggest', 'cue', 'Đánh cú mẫu') : '') + UI.cbtn('suggest', 'help', 'Cú mẫu', S.suggest) : '';
      if (S.mode === 'free' && S.layout && (S.before || moved())) h += UI.cbtn('relayout', 'rack', 'Thế đầu');
      if (g && S.mine && !S.mine.brk) h += UI.cbtn('coach', 'help', 'Phân tích', !!S.coachOn);
      if (S.before && !g) h += UI.cbtn('retry', 'redo', 'Đánh lại');
      if (S.last) h += UI.cbtn('replay', 'replay', 'Xem lại');
    }
    if (S.lesson && !S.replay && S.phase === 'aim') h = UI.cbtn('lessonBack', 'back', 'Về bài học') + h;
    if (canPeek()) h += UI.peekBtn();
    UI.corner(h);
  }

  // ---------- bi trên tay, sửa bàn ----------
  function beginHand() {
    S.phase = 'hand'; const b = S.world.getBall(0); S.hand = { x: b.pos.x, z: b.pos.z, ok: true };
    camMode('top'); scene.updateAim(null, { show: 'none' }); scene.setHand({ visible: true, ok: true, x: b.pos.x, z: b.pos.z });
    UI.alt(`<div><h3>Bi cái trên tay</h3><p>${S.g.ballInHand === 'kitchen' ? 'Kéo bi cái tới chỗ bất kỳ sau vạch đầu bàn.' : 'Kéo bi cái tới chỗ bất kỳ trên bàn.'} Viền đỏ là chỗ không đặt được.</p></div><div class="row"><button class="btn pri" id="handOk" data-act="handOk">Đặt bi ở đây</button></div>`);
    hud(); corner();
  }
  function moveHand(p) {
    const T = S.table, m = R + .0005; let x = clamp(p.x, -T.a + m, T.a - m); const z = clamp(p.z, -T.b + m, T.b - m);
    if (S.g && S.g.ballInHand === 'kitchen') x = Math.min(x, T.headX - .001);
    const ok = validSpot(x, z); S.hand = { x, z, ok }; if (ok) S.world.placeBall(0, x, z);
    scene.setHand({ visible: true, ok, x, z }); const b = $('handOk'); if (b) b.disabled = !ok;
  }
  function handOk() { if (S.phase !== 'hand' || !S.hand.ok) return; scene.setHand({ visible: false }); S.saveBalls = packBalls(S.world); if (S.pack) S.pack.balls = S.saveBalls; const k = slot(); if (k) saveMatches(); beginAim(false, true); }
  function beginEdit() {
    stopCoach(); S.phase = 'edit'; camMode('top'); scene.updateAim(null, { show: 'none' }); editBar(); corner();
  }
  function editKeep() { const l = S.layout; S.layout = onTable(); keepFree(); S.layout = l; } // đang bày dở mà thoát thì vẫn giữ
  function editBar() {
    const on = S.world.balls.filter(b => b.id && live(b)).map(b => b.id);
    UI.alt(`<div style="flex:1">${UI.tray(on)}<p>Kéo bi trên bàn để đặt. Bấm bi ở đây để thêm hoặc bớt.</p></div><div class="row"><button class="btn" data-act="freeRack">Xếp 9 bi</button><button class="btn" data-act="freeClear">Dọn bàn</button><button class="btn" id="tbBtn" data-act="tables">Thế bi</button><button class="btn pri" id="editOk" data-act="editOk">Xong</button></div>`);
  }
  function toggleBall(id) {
    const w = S.world, list = w.balls.filter(live).map(b => ({ id: b.id, x: b.pos.x, z: b.pos.z }));
    const i = list.findIndex(b => b.id === id);
    if (i >= 0) list.splice(i, 1);
    else { let put = null; for (let k = 0; k < 400 && !put; k++) { const x = (k % 20) * .07 * (k % 2 ? 1 : -1), z = (Math.floor(k / 20) - 5) * .065; if (Math.abs(x) < S.table.a - .06 && Math.abs(z) < S.table.b - .06 && w.canPlace(id, x, z)) put = { x, z }; } if (!put) return; list.push({ id, x: put.x, z: put.z }); }
    w.setBalls(list); editBar();
  }

  // ---------- ngắm ----------
  // Thanh lực đo bằng tốc độ BI CÁI (đánh giữa bi), chung một thang cho mọi cơ: cùng phần trăm là bi chạy như nhau, dù cầm cơ nào.
  // Số mũ 1,7 làm quãng bi chạy tăng gần đều theo phần trăm. V0 nhỏ để có cú thủ sát. Phần sức hơn của cơ mạnh chỉ hiện ra ở cuối thanh:
  // 6,5 là số mũ nhỏ nhất (bước 0,5) mà mọi cơ, kể cả cơ phá, còn chênh dưới 4% ở mức 60%.
  const cueGain = c => B.Table.MASS ? c.mass * (1 + c.eff) / (c.mass + B.Table.MASS) : 1.3; // tốc độ bi / tốc độ đầu cơ
  const BASE = 8.5, V0 = .12, ballAt = (p, c) => { const top = (c.maxSpeed || 7) * cueGain(c), k = Math.min(BASE, top - V0); return V0 + k * Math.pow(p, 1.7) + (top - V0 - k) * Math.pow(p, 6.5); };
  const speedOf = (p, c) => { c = c || cueOf(S.cueId); return p <= 0 ? 0 : ballAt(Math.min(1, p), c) / cueGain(c); };
  const powerOf = (v, c) => { c = c || cueOf(S.cueId); let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (speedOf(m, c) < v) lo = m; else hi = m; } return hi; };
  // Tốc độ bi cái ngay sau khi đánh, tính bằng chính cú đánh thử (đánh lệch tâm thì bi chậm hơn): đúng con số hiện sau cú.
  const ballSpeed = shot => { try { return S.world.clone().strike(shot).ballSpeed; } catch (e) { return 0; } };
  // Cán cơ phải qua mặt băng và đầu bi nằm phía sau: cảnh 3D tính độ nâng tối thiểu, vật lý dùng đúng số đó.
  function minElev() { const c = S.world.getBall(0); return live(c) ? scene.clearElev(c.pos.x, c.pos.y, c.pos.z, S.aim.dir, S.aim.a, S.aim.b) : 0; }
  const effElev = () => Math.max(S.aim.elev, minElev());
  function cueSpec() { const c = cueOf(S.cueId); return { mass: c.mass, squirt: c.squirt, tipFriction: c.tipFriction, eff: c.eff }; }
  function makeShot(speed, seed) { const A = S.aim; return { dir: A.dir, elev: effElev(), speed, a: A.a, b: A.b, cue: cueSpec(), chalk: S.chalk[me()], seed }; }
  // Mức Ngắn vẽ theo hướng cơ, không bù độ lệch do áp phê: người chơi tự bù, nên cơ lệch ít mới có lợi thật.
  const aimShot = p => { const s = barShot(p); if (S.assist === 'short') s.cue = Object.assign({}, s.cue || cueSpec(), { squirt: 0 }); return s; };
  // Đang bày Cú mẫu mà người chơi chưa đụng vào gì: đường ngắm, số trên thanh lực và nút Đánh đều dùng đúng cú mẫu.
  const pureSuggest = p => { const q = S.suggest && S.drill && S.sugAim, A = S.aim; return !!q && S.drag == null && S.cueId === q.cueId && (p == null ? A.power : p) === q.power && A.dir === q.dir && A.a === q.a && A.b === q.b && A.elev === q.elev; };
  const barShot = p => pureSuggest(p) ? Object.assign({}, S.drill.suggest) : makeShot(speedOf(p), 1);
  function shortHint() { // nhắc đúng một lần: mức Ngắn không bù độ lệch do áp phê
    const s = profile.settings; if (S.assist !== 'short' || s.shortHint || S.suggest || Math.abs(S.aim.a) <= .15) return;
    s.shortHint = 1; saveProfile(); UI.status(`Đường ngắm Ngắn chưa bù độ lệch do áp phê: bi cái sẽ lệch sang ${S.aim.a > 0 ? 'trái' : 'phải'} so với vạch.`, '', 7000);
  }
  function updatePredict(now) {
    if (!S.dirty) return; const t0 = performance.now(), moving = S.chg !== S.chgSeen; S.chgSeen = S.chg;
    // Tay còn đang chỉnh: phép tính chỉ được chiếm khoảng một phần tư thời gian, giãn tối đa 0,3 giây. Khung nào không có chỉnh gì mới (vừa ngừng tay) thì tính ngay.
    if (!now && moving && S.predMs > 4 && t0 - (S.predT || 0) < Math.min(300, S.predMs * 4)) return;
    S.predT = t0; S.dirty = false; S.zone = null; let p = null;
    try { p = S.world.predict(aimShot(S.drag > .02 ? S.drag : S.aim.power)); } catch (e) { if (!S.warned) { S.warned = 1; console.warn('predict', e); } }
    S.pred = p; showPower(); shortHint(); scene.updateAim(p, { show: S.assist });
    UI.setDir(S.aim.dir); UI.setElev(Math.round(S.aim.elev / DEG), effElev() / DEG); autoCall(); corner(); S.predMs = performance.now() - t0; S.predN = (S.predN || 0) + 1;
  }
  // Quãng lăn: bi cái đặt ở vạch đầu bàn, đánh dọc bàn với đúng lực, xoáy, độ nâng, cơ, nỉ và băng đang có, không lỗ và không bi khác. Một lượt = một chiều dài bàn.
  // Chạy bằng chính lõi vật lý, mỗi khung hình chỉ 3 ms, kết quả nhớ theo từng phần trăm lực. Mốc 5% tính sẵn nên kéo lực là có số ngay, dừng tay thì có số đúng từng phần trăm.
  const RL = { key: '', wk: '', W: null, pts: new Map(), job: null, chg: -1, done: false, val: null };
  function lapWorld(cfg) {
    const T = S.table, a = T.a, b = T.b, seg = (x1, z1, x2, z2, nx, nz, i) => ({ x1, z1, x2, z2, len: Math.hypot(x2 - x1, z2 - z1), nx, nz, cushion: i, kind: 'rail' }), o = .1;
    const w = B.Physics.createWorld({ table: Object.assign({}, T, { pockets: [], segments: [seg(a, -b - o, a, b + o, -1, 0, 0), seg(-a, -b - o, -a, b + o, 1, 0, 1), seg(-a - o, b, a + o, b, 0, -1, 2), seg(-a - o, -b, a + o, -b, 0, 1, 3)] }), cloth: cfg.cloth || 'fast', params: RAIL[cfg.rail] || {} });
    w.setBalls([{ id: 0, x: -a / 2, z: 0 }]); return w;
  }
  function lapStart(shot) { const w = RL.W.clone(); w.strike(shot); w.drainEvents(); const p = w.getBall(0).pos; return { w, x: p.x, z: p.z, d: 0, t: 0 }; }
  function lapRun(j, ms) { // true: xong
    const w = j.w, b = w.getBall(0), t0 = performance.now(); for (let n = 1; ; n++) { if (!live(b) || !w.isMoving() || onlySpin(w) || j.t > 90) return true; w.step(1 / 120); j.t += 1 / 120; j.d += Math.hypot(b.pos.x - j.x, b.pos.z - j.z); j.x = b.pos.x; j.z = b.pos.z; if (n % 8 === 0 && performance.now() - t0 > ms) return false; }
  }
  function stepLaps(ms) {
    if (S.phase !== 'aim' || S.replay || S.screen !== 'game') { if (RL.val != null) { RL.val = null; RL.chg = -1; UI.setLaps(null); } return; }
    if (RL.chg === S.chg && RL.done) return;
    const p = S.drag != null ? S.drag : S.aim.power;
    if (RL.chg !== S.chg) {
      RL.chg = S.chg; const s = barShot(Math.max(p, .001)), c = s.cue || {}, r = v => Math.round((v || 0) * 100) / 100, el = Math.round((s.elev || 0) / DEG * 2) / 2 * DEG, wk = [S.table.a, S.cfg && S.cfg.cloth, S.cfg && S.cfg.rail].join(); RL.slip = slip(s);
      if (wk !== RL.wk) { RL.wk = wk; RL.key = ''; RL.W = lapWorld(S.cfg || {}); } const key = [r(s.a), r(s.b), el, c.mass, c.eff, c.squirt].join();
      if (key !== RL.key) { RL.key = key; RL.pts = new Map(); RL.job = null; RL.shot = { dir: 0, a: r(s.a), b: r(s.b), elev: el, cue: s.cue, chalk: 1 }; }
    }
    const P = RL.pts, u = clamp(p, 0, 1) * 100, lo = Math.floor(u + 1e-6), hi = Math.min(100, Math.ceil(u - 1e-6)), g0 = Math.floor(lo / 5) * 5, g1 = Math.min(100, g0 + 5);
    let q = !P.has(lo) ? lo : !P.has(hi) ? hi : -1; if (q < 0) for (let k = 0; k <= 100 && q < 0; k += 5) for (const g of [g0 - k, g1 + k]) if (g >= 0 && g <= 100 && !P.has(g)) { q = g; break; }
    RL.done = q < 0;
    if (q >= 0) { if (!RL.job || RL.job.q !== q && RL.job.t < .5) { RL.job = lapStart(Object.assign({ speed: speedOf(Math.max(q / 100, 1e-6)) }, RL.shot)); RL.job.q = q; } if (lapRun(RL.job, ms || 3)) { P.set(RL.job.q, RL.job.d / (2 * S.table.a)); RL.job = null; } }
    const mix = (a, b) => P.has(a) && P.has(b) ? P.get(a) + (a === b ? 0 : (P.get(b) - P.get(a)) * (u - a) / (b - a)) : null; let v = mix(lo, hi); if (v == null) v = mix(g0, g1);
    if (RL.slip || p <= 0) { RL.val = null; UI.setLaps(null); } else if (v != null && v !== RL.val) { RL.val = v; UI.setLaps(v); }
  }
  // Tay đã ngừng chỉnh 0,2 giây: vẽ hết đường bi cái và vùng dừng khi lực sai lệch ±5%. Mỗi khung chỉ chạy một phép thử để không giật.
  let zoneM = null;
  function stepZone(t) {
    if (S.phase !== 'aim' || S.replay || S.dirty || S.brk || S.assist !== 'full' || S.drag != null || !S.pred || !S.pred.hit || t - S.predT < 200 || S.zone && S.zone.done) return;
    const q = barShot(S.aim.power), z = S.zone;
    if (!z) { S.zone = { pts: [], n: 0 }; const p = S.world.predict(q, { afterLen: 14, maxT: 14 }); S.pred = p; return scene.updateAim(p, { show: S.assist }); }
    if (z.n < 5) { const w = S.world.clone(); w.strike(Object.assign({}, q, { speed: q.speed * (.95 + .025 * z.n) })); w.simulate(30); z.n++; const c = w.getBall(0); if (live(c)) z.pts.push({ x: c.pos.x, z: c.pos.z }); return; }
    z.done = true; z.scratch = z.pts.length < 3; if (z.scratch) return corner();
    const n = z.pts.length, mx = z.pts.reduce((s, p) => s + p.x, 0) / n, mz = z.pts.reduce((s, p) => s + p.z, 0) / n; let a = 0, b = 0, c = 0; for (const p of z.pts) { const x = p.x - mx, y = p.z - mz; a += x * x; b += x * y; c += y * y; }
    const th = .5 * Math.atan2(2 * b, a - c), C = Math.cos(th), D = Math.sin(th); let u = 0, v = 0; for (const p of z.pts) { const x = p.x - mx, y = p.z - mz; u = Math.max(u, Math.abs(x * C + y * D)); v = Math.max(v, Math.abs(-x * D + y * C)); }
    if (u > .5) return; // quá nhạy với lực (đụng cụm bi): không giả vờ biết
    Object.assign(z, { x: mx, z: mz, rx: u + R, rz: v + R, rot: th, show: true });
  }
  function drawZone() {
    const z = S.zone, on = !!(z && z.show && S.phase === 'aim' && !S.replay && S.screen === 'game' && S.assist === 'full'); if (!on && !zoneM) return;
    if (!zoneM) {
      const T = window.THREE, mat = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      zoneM = new T.Group(); zoneM.add(new T.Mesh(new T.CircleGeometry(1, 48).rotateX(-Math.PI / 2), mat('#bfe6ff', .22))); const e = new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new T.Vector3(Math.cos(i / 64 * TAU), 0, Math.sin(i / 64 * TAU)))), new T.LineBasicMaterial({ color: '#e8f7ff', transparent: true, opacity: .9, depthWrite: false })); zoneM.add(e); zoneM.children.forEach(m => { m.renderOrder = 5; }); scene.three.add(zoneM);
    }
    zoneM.visible = on; if (on) { zoneM.position.set(z.x, .0012, z.z); zoneM.scale.set(z.rx, 1, z.rz); zoneM.rotation.y = -z.rot; }
  }

  // ---------- phân tích cú đánh ----------
  // Tính lại đúng cú vừa đánh, so hướng bi bị đánh với hướng vào lỗ. Con số sửa hướng, sửa lực đều được đánh thử bằng mô phỏng rồi mới nói.
  function analyse(L) {
    const w0 = L.world, shot = L.shot, call = L.call, run = o => { const w = w0.clone(); w.drainEvents(); const r = w.strike(Object.assign({}, shot, o)) || {}; return { r, w, ev: w.simulate(30) }; };
    namePockets(); const k = run({}), P = w0.predict(shot, { miscue: true }), sgn = v => v > 0 ? 'phải' : 'trái', d2 = v => UI.f1(Math.abs(v), Math.abs(v) < .995 ? 2 : 1) + '°';
    const scr = k.ev.some(e => (e.type === 'pocket' || e.type === 'off') && e.ball === 0), fell = id => k.ev.find(e => e.type === 'pocket' && e.ball === id);
    if (k.r.miscue) return { what: 'Trượt cơ', tip: 'Đầu cơ trượt khỏi bi. Xoa lơ và giữ chấm xanh bên trong vòng đỏ.' };
    if (!P.hit) { // hướng đúng mà bi cái dừng giữa đường thì phải tăng lực, xoay cơ không giúp gì
      const c = cueOf(L.cueId || S.cueId), p0 = Math.round(100 * powerOf(shot.speed, c));
      for (let q = p0 + 2; q <= Math.min(100, p0 + 40); q += 2) { const h = w0.predict(Object.assign({}, shot, { speed: speedOf(q / 100, c) }), { miscue: true }).hit; if (h) return { what: `Bi cái dừng trước khi tới bi ${h.ballId}, thiếu lực`, tip: `Đặt lực ít nhất ${q}% (vừa rồi ${p0}%) mới chạm tới bi.` }; }
    }
    if (!P.hit) return { what: 'Bi cái không chạm bi nào', tip: 'Xoay cơ cho vạch trắng chạm vào bi, rồi mới đặt lực.' };
    const id = P.hit.ballId, b = w0.getBall(id).pos, c0 = w0.getBall(0).pos, G = P.hit, o = P.obj, T = S.table, lost = ev => ev.some(e => (e.type === 'pocket' || e.type === 'off') && e.ball === 0);
    if (call && call.safety) return { what: 'Cú thủ', tip: scr ? 'Bi cái rơi lỗ. Đánh nhẹ hơn hoặc thêm trô để giữ bi cái lại.' : 'Thủ tốt là để bi cái xa, hoặc nấp sau bi khác.' };
    // bi cần ăn: bi đã gọi; không gọi thì bi chạm đầu tiên, hoặc bi khác nếu nó rơi nhờ cú này
    const other = k.ev.find(e => e.type === 'pocket' && e.ball !== 0), tg = call && call.ball ? call.ball : fell(id) || !other ? id : other.ball, hot = fell(tg);
    const inTo = p => ev => ev.some(q => q.type === 'pocket' && q.ball === tg && (!p || q.pocket === p.id));
    // Tìm lời khuyên có thật, mỗi lần yield là một phép thử (coach() chia theo khung hình): chỉ xoay cơ; đổi lực; đổi lỗ. Chỉ nói điều mô phỏng xác nhận là vào và bi cái không rơi.
    const qc = cueOf(L.cueId || S.cueId), pw = v => Math.round(100 * powerOf(v, qc)), vOf = p => speedOf(p / 100, qc), now = pw(shot.speed);
    const works = (o, good, first) => { const ev = run(o).ev, h = ev.find(e => e.type === 'ball' && (e.a === 0 || e.b === 0)); return good(ev) && !lost(ev) && (first == null || h && (h.a || h.b) === first); };
    const turn = f => `xoay cơ sang ${sgn(f)} ${d2(f / DEG)}`, power = p => `đặt lực ${p}% (vừa rồi ${now}%)`, Cap = s => s[0].toUpperCase() + s.slice(1);
    const byAim = (what, good, no) => ({ what, tip: no, more: function* () {
      const first = tg === id ? id : null;
      for (const a of [.1, .2, .3, .45, .6, .8, 1, 1.3, 1.6, 2]) for (const s of [1, -1]) { yield; const f = s * a * DEG; if (works({ dir: shot.dir + f }, good, first)) return { what, tip: `Giữ nguyên lực, ${turn(f)} là vào.`, fix: f }; }
      for (const q of [now - 6, now + 6, now - 12, now + 12, now - 20, now + 20, now + 30]) if (q >= 8 && q <= 100) for (const a of [0, .15, -.15, .4, -.4, .8, -.8]) { yield; const f = a * DEG, o = { speed: vOf(q), dir: shot.dir + f }; if (works(o, good, first)) return { what, tip: `${Cap(power(q))}${a ? ', ' + turn(f) : ''} là vào.`, fix: f, set: o }; }
      const t = w0.getBall(tg).pos, from = Math.atan2(t.z - c0.z, t.x - c0.x);
      for (const p of pairs(w0, [tg]).filter(p => !p.blocked).slice(0, 3)) for (const q of [now, now - 10, now + 12, now + 25]) if (q >= 8 && q <= 100) for (const a of [0, .2, -.2, .45, -.45]) {
        yield; const dir = p.ghost + a * DEG, f = wrap(dir - shot.dir), o = { speed: vOf(q), dir }; if (Math.abs(f) > 15 * DEG || Math.abs(wrap(dir - from)) > 80 * DEG) continue;
        if (works(o, inTo(T.pockets[p.pocket]), tg)) return { what, tip: `Chọn lỗ ${UI.pocketName(p.pocket)}: ${turn(f)}, ${q === now ? 'giữ nguyên lực' : power(q)} là vào.`, fix: f, set: o, pocket: p.pocket };
      }
      return { what, tip: no };
    } });
    const before = hot ? hot.t : Infinity, rails = k.ev.filter(e => e.type === 'cushion' && e.ball === tg && e.kind !== 'jaw' && e.t < before).length, hitBy = k.ev.filter(e => e.type === 'ball' && (e.a === tg || e.b === tg) && e.a !== 0 && e.b !== 0 && e.t < before).map(e => e.a === tg ? e.b : e.a);
    const want = call && call.pocket != null ? T.pockets[call.pocket] : null, right = hot && (!want || hot.pocket === want.id);
    if (right && (rails || hitBy.length || tg !== id)) { // cú băng, cú dây chuyền: so góc thẳng tới lỗ là vô nghĩa
      const via = [...new Set(tg !== id && !hitBy.includes(id) ? [id, ...hitBy] : hitBy)], how = [via.length ? 'qua bi ' + via.join(', ') : '', rails ? `sau ${rails} băng` : ''].filter(Boolean).join(', ');
      return { what: `Bi ${tg} vào lỗ ${UI.pocketName(hot.pocket)} ${how}`, tip: scr ? 'Nhưng bi cái cũng rơi. Đổi lực hoặc thêm trô để giữ nó lại bàn.' : rails ? 'Cú băng rất nhạy với lực và xoáy. Muốn lặp lại thì giữ đúng mức lực này.' : 'Lệch chút là trượt. Có đường thẳng thì nên chọn đường thẳng.' };
    }
    if (hot && !right) return byAim(`Bi ${tg} vào lỗ ${UI.pocketName(hot.pocket)}, không phải lỗ ${UI.pocketName(want.id)} đã gọi`, inTo(want), 'Lần sau bấm đúng tên lỗ ở dải Gọi trước khi đánh.');
    if (tg !== id) return byAim(`Gọi bi ${tg} nhưng chạm bi ${id} trước`, inTo(want), `Tìm đường khác tới bi ${tg}, hoặc bấm vào nó để ngắm lại từ đầu.`);
    const LIM = 15 * DEG, cen = Math.atan2(b.z - G.z, b.x - G.x), act = o.length > 1 ? Math.atan2(o[1].z - o[0].z, o[1].x - o[0].x) : cen, to = p => Math.atan2(p.aimZ - b.z, p.aimX - b.x);
    let pk = want || (hot ? T.pockets[hot.pocket] : null);
    if (!pk) { let m = LIM; for (const p of T.pockets) { const e = Math.abs(wrap(to(p) - act)); if (e < m) { m = e; pk = p; } } }
    if (!pk) return byAim(`Bi ${id} không vào lỗ nào`, inTo(null), 'Xoay cơ cho vạch vàng chỉ vào một miệng lỗ rồi đánh lại.');
    const nm = UI.pocketName(pk.id), good = inTo(pk), need = to(pk), err = wrap(act - need), dist = Math.hypot(pk.aimX - b.x, pk.aimZ - b.z), q = P.cue, n = q.length, inD = n > 1 ? Math.atan2(q[n - 1].z - q[n - 2].z, q[n - 1].x - q[n - 2].x) : shot.dir, cutN = wrap(need - inD), cutA = wrap(act - inD);
    if (right) {
      if (scr) { const f = [now - 5, now - 10, now - 16, now + 6, now + 13].find(q => q >= 8 && q <= 100 && works({ speed: vOf(q) }, good)); return { what: `Bi ${id} vào lỗ ${nm}, nhưng bi cái cũng rơi`, tip: f ? `${Cap(power(f))} thì bi vẫn vào mà bi cái ở lại bàn.` : 'Đổi điểm chạm: thêm trô để giữ bi cái, hoặc thêm cule cho nó chạy qua khỏi lỗ.' }; }
      return { what: `Bi ${id} vào lỗ ${nm}`, tip: Math.abs(err) * dist < .008 ? 'Trúng giữa miệng lỗ. Giờ để ý xem bi cái dừng có thuận cho cú sau không.' : Math.abs(err) > LIM ? 'Vào nhờ chạm hàm lỗ. Lần sau nhắm vào giữa miệng lỗ cho chắc.' : `Lệch ${d2(err / DEG)} về bên ${sgn(err)} so với giữa lỗ. Vẫn ăn, nhưng xa hơn chút nữa là trượt.` };
    }
    const mid = k.ev.find(e => e.type === 'ball' && (e.a === id || e.b === id) && e.a !== 0 && e.b !== 0), touch = k.ev.find(e => e.type === 'cushion' && e.ball === id), tol = Math.atan(Math.max(.012, pk.mouth / 2 - R) / dist);
    if (mid && (!touch || mid.t < touch.t)) return byAim(`Bi ${id} vướng bi ${mid.a === id ? mid.b : mid.a} trên đường đi`, good, 'Đổi lực, đổi lỗ vẫn chưa vào. Chọn bi khác, hoặc dọn bi cản trước.');
    if (Math.abs(err) > LIM) return byAim(rails ? `Bi ${id} qua ${rails} băng nhưng không vào lỗ ${nm}` : `Bi ${id} không tới lỗ ${nm}`, good, rails ? 'Đổi hướng, đổi lực, đổi lỗ quanh đây đều chưa vào. Nên chọn bi khác.' : `Ngắm lại sao cho vạch vàng tới được lỗ này.`);
    if (Math.abs(err) <= tol) {
      const tryF = l => l.map(d => now + d).find(q => q >= 8 && q <= 100 && good(run({ speed: vOf(q) }).ev));
      if (!touch) { const e = k.w.getBall(id).pos, f = tryF([3, 6, 10, 15, 21, 28, 36]); return { what: `Đúng hướng lỗ ${nm} nhưng thiếu lực, dừng cách lỗ ${Math.max(1, Math.round((Math.hypot(pk.aimX - e.x, pk.aimZ - e.z)) * 100))} cm`, tip: f ? `${Cap(power(f))} là vào.` : 'Tăng lực rõ rệt hơn.' }; }
      const f = tryF([-5, -10, -15, -21, -28]); if (f) return { what: `Đúng hướng lỗ ${nm} nhưng thừa lực, bi rung ở miệng lỗ`, tip: `${Cap(power(f))} là vào: bi tới chậm thì miệng lỗ dễ nhận hơn.` };
    }
    const how = Math.abs(cutN) < 3 * DEG ? '' : Math.abs(cutA) < Math.abs(cutN) || cutA * cutN < 0 ? ', cắt dày quá' : ', cắt mỏng quá', what = `Trượt lỗ ${nm} ${d2(err / DEG)} về bên ${sgn(err)}${how}`;
    if (!P.cushionFirst && Math.abs(cutN) < 85 * DEG) {
      const at = need - wrap(act - cen), fx = wrap(Math.atan2(b.z - 2 * R * Math.sin(at) - c0.z, b.x - 2 * R * Math.cos(at) - c0.x) - Math.atan2(G.z - c0.z, G.x - c0.x)), m = [1, .92, 1.08, .84, 1.16].find(m => good(run({ dir: shot.dir + fx * m }).ev));
      if (m && Math.abs(fx * m) < LIM) return { what, tip: `Giữ nguyên lực, xoay cơ sang ${sgn(fx)} ${d2(fx * m / DEG)} là vào.`, fix: fx * m };
    }
    return byAim(what, good, P.cushionFirst ? 'Cú chạm băng trước rất nhạy. Chỉnh hướng từng chút bằng thanh Xoay tinh.' : Math.abs(cutN) > 80 * DEG ? `Đường thẳng tới lỗ này cần cắt ${Math.round(Math.abs(cutN) / DEG)} độ, quá mỏng. Nên chọn lỗ hoặc bi khác.` : 'Ngắm lại sao cho vạch vàng chỉ vào giữa miệng lỗ, rồi thử lực khác.');
  }
  function coach() {
    if (!S.mine) return; let a = null; try { a = analyse(S.mine); } catch (e) { console.warn('phân tích', e); }
    S.coachA = a; S.coachOn = !!a; S.coachIt = a && a.more ? a.more() : null; showCoach(a && a.more ? { what: a.what, tip: 'Đang đánh thử các hướng, mức lực và lỗ khác…' } : a);
  }
  // Rời thế bi đang phân tích thì bỏ luôn phép thử còn dở, kẻo lời khuyên cũ hiện ra giữa lượt khác.
  function stopCoach() { S.coachOn = false; S.coachIt = S.coachA = null; UI.coach(null); }
  function stepCoach() {
    if (!S.coachIt) return;
    if (S.phase === 'stroke' || S.phase === 'run') return; const t0 = performance.now(); // mỗi khung chỉ mượn vài mili giây
    try { do { const n = S.coachIt.next(); if (n.done) { S.coachIt = null; S.coachA = n.value; showCoach(n.value); return; } } while (performance.now() - t0 < 5); } catch (e) { console.warn('phân tích', e); S.coachIt = null; showCoach(S.coachA); }
  }
  // chạy một mạch tới lời khuyên cuối (dùng khi kiểm thử)
  function analyseFull(L) { const a = analyse(L); if (!a.more) return a; const g = a.more(); for (;;) { const n = g.next(); if (n.done) return n.value; } }

  function autoCall() {
    const g = S.g; if (!g || !g.needsCall || S.pushOut) { if (S.call) { S.call = null; scene.markPocket(null); corner(); } return; }
    const c = S.call || (S.call = { ball: null, pocket: null, safety: false, pinB: false, pinP: false }), can = g.callable(S.world), h = S.pred && S.pred.hit, ok = mine().filter(i => can.includes(i));
    if (!c.pinB) c.ball = h && ok.includes(h.ballId) ? h.ballId : ok.includes(c.ball) ? c.ball : ok.length ? ok[0] : can[0];
    if (!c.pinP && c.ball != null) {
      const o = S.pred && S.pred.obj, b = S.world.getBall(c.ball); let ang = null;
      if (h && h.ballId === c.ball) { if (o && o.length > 1) { const k = o[Math.min(o.length - 1, 1)]; ang = Math.atan2(k.z - o[0].z, k.x - o[0].x); } else ang = Math.atan2(b.pos.z - h.z, b.pos.x - h.x); }
      let bs = 1e9; for (const p of S.table.pockets) { const d = Math.atan2(p.aimZ - b.pos.z, p.aimX - b.pos.x), s0 = ang == null ? Math.hypot(p.aimX - b.pos.x, p.aimZ - b.pos.z) : Math.abs(wrap(d - ang)), s = S.sug && S.sug.ball === c.ball && S.sug.pocket === p.id && ang != null && s0 < (S.sug.cut + 4) * DEG ? -1 : s0; if (s < bs) { bs = s; c.pocket = p.id; } } // giữ lỗ gợi ý tới khi người chơi xoay hẳn đi hướng khác
    }
    scene.markPocket(c.safety ? null : c.pocket); if (!S.nameT) namePockets();
  }
  function changed() { S.dirty = true; S.chg = (S.chg || 0) + 1; }
  function turnAim(d) { if (S.phase !== 'aim' || S.replay) return; S.aim.dir = wrap(S.aim.dir + d); S.turned = (S.turned || 0) + Math.abs(d); if (S.turned > .006) tutDone('aim'); if (S.coachOn) stopCoach(); changed(); }
  function setSpin(a, b) { const m = Math.hypot(a, b); if (m > UI.MAXO) { a *= UI.MAXO / m; b *= UI.MAXO / m; } if (m < .03) a = b = 0; S.aim.a = a; S.aim.b = b; UI.setSpin(a, b, S.aim.elev); if (Math.hypot(a, b) > .15) tutDone('spin'); changed(); }
  function setElev(r) { S.aim.elev = clamp(r, 0, 85 * DEG); UI.setElev(Math.round(S.aim.elev / DEG), effElev() / DEG); UI.setSpin(S.aim.a, S.aim.b, S.aim.elev); changed(); }
  const slip = s => { try { return s.seed != null && B.Physics.miscueChance(s) > .3; } catch (e) { return false; } }; // gần như chắc trượt cơ thì con số km/h vô nghĩa
  const showPower = () => { if (S.replay) return; const p = S.drag != null ? S.drag : S.aim.power, s = barShot(p); UI.setPower(S.aim.power, S.drag, p > 0 ? ballSpeed(s) : 0, p > 0 && slip(s)); };
  const idlePull = () => profile.settings.stroke === 'set' ? .015 + S.aim.power * .1 : 0;
  // Lực dự định: nhớ riêng cho cú phá và cú thường
  function setPower(p) { S.aim.power = clamp(p, .02, 1); S.plan[S.brk ? 'brk' : 'play'] = S.aim.power; if (!S.suggest) { tutDone('power'); keepPlan(); } showPower(); changed(); }
  // Lực đã đặt được nhớ cùng Cài đặt, tải lại trang vẫn còn. Lực của Cú mẫu thì không nhớ.
  let planT = 0; const savePlan = () => { clearTimeout(planT); planT = 0; profile.settings.plan = { play: S.plan.play, brk: S.plan.brk }; saveProfile(); }, keepPlan = () => { if (S.ownAim) return; clearTimeout(planT); planT = setTimeout(savePlan, 300); };
  function setDrag(p) { S.drag = p; S.pull = p == null ? 0 : .02 + p * .3; showPower(); changed(); }
  // Giữ để nhìn cả bàn từ trên, thả ra về đúng góc cũ. Trong lúc giữ, ai đổi góc máy thì để dành tới khi thả.
  const PEEK_T = .25; // giây, vào ra nhanh hơn đổi góc thường
  function camMode(m) { if (S.peek) S.peek.to = m; else scene.camera.setMode(m); }
  const canPeek = () => S.screen === 'game' && !S.replay && !S.peek && ['aim', 'run', 'settle', 'result', 'stroke', 'ai-think', 'ai-aim'].includes(S.phase) && scene.camera.mode !== 'top';
  function peek(on, id) {
    const C = scene.camera; if (on) { if (!canPeek()) return; S.peek = { id: id == null ? 'key' : id, to: C.mode, was: C.mode, p: Object.assign({}, C.params[C.mode]), zoom: C.params.top.zoom }; C.params.top.zoom = 1; C.setMode('top', false, PEEK_T); $('stage').classList.add('peek'); return; }
    const k = S.peek; if (!k) return; S.peek = null; C.params.top.zoom = k.zoom; C.setMode(k.to, false, PEEK_T); if (k.to === k.was) Object.assign(C.params[k.was], k.p); $('stage').classList.remove('peek'); S.nameT = 0; if (S.screen === 'game') corner();
  }
  function setView(v, quiet) { S.view = v; camMode(v); UI.setView(v, S.assist); if (!quiet) UI.status(v === 'free' ? 'Góc tự do: kéo để xoay máy quay. Xoay cơ bằng thanh Xoay tinh, phím mũi tên, hoặc bấm vào bi.' : 'Góc nhìn: ' + UI.VIEWS.find(x => x[0] === v)[1].toLowerCase(), '', v === 'free' ? 5000 : 1200); }
  function chalk() { if (S.phase !== 'aim') return; S.chalk[me()] = 1; refreshCtl(); UI.status('Đã xoa lơ.', '', 1200); changed(); }

  // ---------- đánh ----------
  // Tay thật: lực và hướng lệch ngẫu nhiên theo phân phối chuẩn, cắt ở 2,5 lần độ lệch chuẩn. Đánh càng mạnh tay càng khó giữ: lực 0% lệch 2% và 0,1°, lực 100% lệch 3% và 0,15°.
  // Độ lệch nằm ngay trong cú đánh (S.shot) nên Xem lại, Đánh lại, tải lại trang giữa cú và phân tích đều dùng đúng cú thật.
  const handOn = () => !!+profile.settings.realHand && !isAI(), gauss = () => clamp(Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()), -2.5, 2.5) || 0, handSd = p => { const k = 1 + .5 * p; return { p: .02 * k, dir: .1 * DEG * k }; };
  function shake(s, p) {
    S.hand = null; if (!handOn()) return s; const d = handSd(p), q = clamp(p * (1 + d.p * gauss()), .001, 1), dd = d.dir * gauss(); S.hand = { p, q, dd };
    return Object.assign({}, s, { speed: p > 0 ? s.speed * speedOf(q) / speedOf(p) : s.speed, dir: wrap(s.dir + dd) });
  }
  const callOf = () => S.call ? { ball: S.call.ball, pocket: S.call.pocket, safety: !!S.call.safety } : null;
  function shoot(p) {
    if (S.phase !== 'aim' || S.paused || S.replay || p < .02) return;
    if (pureSuggest(p)) return shootSuggest();
    const pull = .05 + p * .28; if (S.drill && S.suggest) S.sample = true; startStroke(shotNow(p), pull, S.pull);
  }
  // Đường ngắm vẽ theo cú định đánh; góc cắt và con số trên thanh lực phải theo cú thật.
  function showHand() { if (!S.hand) return; try { S.pred = S.world.predict(S.shot); } catch (e) { /* */ } UI.setPower(powerOf(S.shot.speed), null, ballSpeed(S.shot)); }
  function startStroke(shot, pull, from) {
    if (S.phase === 'aim') { updatePredict(true); tutDone('aim', 'power', 'shoot'); } stopCoach(); // lỗ gọi và góc cắt phải theo đúng hướng lúc đánh
    S.shot = shot; S.callNow = callOf(); showHand(); S.phase = 'stroke'; S.zone = null; scene.updateAim(null, { show: 'none' }); UI.enable(false); UI.status('');
    S.drag = null; const back = from < pull - .02 ? .28 : 0; // chưa kéo cơ thì tự kéo về trước khi đẩy
    S.stroke = { t: 0, back, p0: from, from: Math.max(from, pull), dur: clamp(2 * Math.max(from, pull) / Math.max(.4, shot.speed), .045, .5) }; corner();
  }
  function measure(r) {
    const cb = S.world.getBall(0), W = cb.w, h = S.pred && S.pred.hit, cut = h ? Math.abs(h.cut || 0) : null;
    S.m = { speed: r && r.ballSpeed != null ? r.ballSpeed : Math.hypot(cb.vel.x, cb.vel.z), spin: Math.hypot(W.x, W.y, W.z) / TAU, cut: r && cut != null && !S.brk && !S.pred.cushionFirst && cut < Math.PI / 2 ? cut : null, path: 0, x: cb.pos.x, z: cb.pos.z, miscue: r && r.miscue };
  }
  const buzz = ms => { if (!+profile.settings.haptic) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* */ } };
  function doStrike() {
    stopCoach(); const w = S.world, shot = S.shot; S.before = w.clone(); S.beforeSnap = B.Rules.snapshot ? B.Rules.snapshot(w) : null; S.last = { world: S.before, shot, call: S.callNow, brk: S.brk, cueId: S.cueId, aim: Object.assign({}, S.aim), hand: isAI() ? null : S.hand }; S.hand = null; S.mine = isAI() ? S.mine : S.last;
    S.paid = false; saveRun(); { const p = w.getBall(0).pos; S.cuePos = cueHit(shot, p, w.balls, 0); scene.updateCue(Object.assign({}, S.cuePos, { visible: true, pull: -.0011 })); } scene.markPocket(null); scene.highlight([]); scene.clearTrail(); w.drainEvents(); buzz(12);
    const i = me(), r = w.strike(shot) || {}, cb = w.getBall(0), W = cb.w;
    S.chalk[i] = clamp(S.chalk[i] - (.05 + .09 * Math.hypot(shot.a, shot.b)) * (cueOf(S.cueId).chalkUse || 1), 0, 1); S.last.chalkLeft = S.chalk[i]; UI.setChalk(S.chalk[i]);
    void W; S.cuePos.v = r.ballSpeed || 0; measure(r); if (S.brk && !matchMedia('(prefers-reduced-motion: reduce)').matches) scene.camera.kick(Math.min(1, r.ballSpeed / 11));
    S.phase = 'run'; S.runT = 0; S.spinT = 0; S.slowT = 0; S.beforeTargets = S.g ? S.g.legalTargets(S.before) : []; S.events = []; S.acc = 0; UI.enable(false); pump(); corner();
    if (r.miscue) UI.status('Trượt cơ!', 'foul', 2200);
  }
  function pump() { const ev = S.world.drainEvents(); for (const e of ev) { S.events.push(e); if (e.type === 'ball' && (e.a === 0 || e.b === 0) && e.v > .4) buzz(Math.min(24, 6 + e.v * 4)); if (e.type === 'pocket') buzz(18); try { B.Audio.play(e); } catch (x) { /* */ } } }
  // Bi ăn ván (8, 9, 10) đang lăn sát miệng lỗ: quay chậm một nhịp
  function nearPot() {
    const g = S.g; if (!g || !+profile.settings.slowmo || S.ff || S.timeScale !== 1 || S.brk || S.slowT > 1.3) return false;
    const b = S.world.getBall(+g.game); if (!live(b) || g.game === '8' && !(S.beforeTargets || []).includes(8)) return false;
    return S.table.pockets.some(p => { const x = p.x - b.pos.x, z = p.z - b.pos.z, d = Math.hypot(x, z), v = Math.hypot(b.vel.x, b.vel.z); return d < .3 && v > .15 && (x * b.vel.x + z * b.vel.z) / (d * v) > .93; });
  }
  // Chỉ còn bi xoay tại chỗ (không bi nào dịch chuyển): không có gì để xem, tua ×6 sau 1,5 giây. Bước mô phỏng giữ nguyên nên kết quả y hệt.
  const SPIN_WAIT = 1.5, SPIN_FF = 6;
  const onlySpin = w => { let n = 0; for (const b of w.balls) { if (b.state === 'spin') n++; else if (b.state !== 'rest' && b.state !== 'pocketed' && b.state !== 'off') return false; } return n > 0; };
  // Thời gian trên bàn chạy đúng 1:1 với đồng hồ tới 4 khung/giây (RUN_DT). Phần chưa tính kịp trong STEP_MS thì bỏ, không dồn sang khung sau, nên máy yếu chỉ chậm lại chứ không kẹt.
  const RUN_DT = .25, STEP_MS = 100;
  function stepRun(dt) {
    const slow = nearPot(); if (slow) S.slowT += dt;
    const k = (S.spinT > SPIN_WAIT ? SPIN_FF : S.ff ? 3 : slow ? .25 : 1) * S.timeScale; let t = dt * k; const w = S.world, t0 = performance.now();
    while (t > 1e-6 && w.isMoving()) { const h = Math.min(t, 1 / 60); w.step(h); t -= h; S.runT += h; S.spinT = onlySpin(w) ? S.spinT + h : 0; if (performance.now() - t0 > STEP_MS) break; }
    pump(); let sp = 0; for (const b of w.balls) if (live(b)) sp += Math.hypot(b.vel.x, b.vel.z);
    try { B.Audio.roll(sp); } catch (e) { /* */ }
    const cb = w.getBall(0); if (live(cb)) { S.m.path += Math.hypot(cb.pos.x - S.m.x, cb.pos.z - S.m.z); S.m.x = cb.pos.x; S.m.z = cb.pos.z; }
    if (!w.isMoving() || S.runT > 45) { try { B.Audio.roll(0); } catch (e) { /* */ } S.phase = 'settle'; const tk = S.token; setTimeout(() => { if (tk === S.token) settle(); }, 260 / S.timeScale); }
  }
  const deg = c => c == null ? null : c / DEG;
  function metrics() {
    const m = S.m, n = S.events.filter(e => e.type === 'cushion' && e.ball === 0 && e.kind !== 'jaw').length, hit = S.events.some(e => e.type === 'ball' && (e.a === 0 || e.b === 0));
    const h = S.last && S.last.hand, dd = h ? UI.f1(Math.abs(h.dd / DEG), 2) : '';
    return [...(h ? [['Tay thật, lực', `${UI.f1(h.q * 100)}% (đặt ${UI.f1(h.p * 100).replace(',0', '')}%)`], ['Hướng lệch', dd === '0,00' ? '0°' : `${dd}° sang ${h.dd > 0 ? 'phải' : 'trái'}`]] : []), ['Tốc độ bi cái', UI.f1(m.speed * 3.6) + ' km/h'], ['Xoáy', UI.f1(m.spin) + ' vòng/giây'], ['Số băng', n], ...(hit && m.cut != null ? [['Góc cắt', UI.f1(deg(m.cut)) + '°']] : []), ['Quãng chạy', UI.f1(m.path, 2) + ' m']];
  }
  function settle() {
    sync(); if (S.paused) { const tk = S.token; setTimeout(() => { if (tk === S.token && S.phase === 'settle') settle(); }, 200); return; }
    if (S.drill) return settleDrill();
    if (!S.g) { S.phase = 'result'; if (!S.lesson) { keepFree(); if (S.pack) S.pack.balls = restNow(); } UI.alt(`<div><h3>${S.m.miscue ? 'Trượt cơ' : UI.spinName(S.shot.a, S.shot.b, S.shot.elev)}</h3>${UI.metrics(metrics())}</div><div class="row"><button class="btn" data-act="replay">${UI.icons.replay}Xem lại</button><button class="btn" data-act="retry">${UI.icons.redo}Đánh lại</button>${S.lesson ? '<button class="btn pri" data-act="lessonBack">Về bài học</button>' : '<button class="btn pri" id="goOn" data-act="goOn">Cú tiếp</button>'}</div>`); corner(); if (!(S.lesson && S.lesson.go.noPot)) coach(); return; }
    const g = S.g, i = g.turn, st = S.stats, out = g.evaluate(S.world, S.events, { call: S.callNow, pushOut: S.pushOut, before: S.beforeSnap });
    S.out = out;
    for (const id of out.spot || []) { const p = g.spotPosition(S.world, id); S.world.placeBall(id, p.x, p.z); }
    st.shots[i]++; const made = out.stats && out.stats.made !== undefined ? out.stats.made : out.potted.length > 0 && !out.foul;
    if (out.foul) st.fouls[i]++; if (out.stats && out.stats.attempt !== false) st.attempts[i]++; if (made && out.stats && out.stats.attempt !== false) st.made[i]++; if (made) { st.potted[i] += out.potted.length; st.run[i] += out.potted.length; } st.best[i] = Math.max(st.best[i], st.run[i]); if (!out.continues) st.run[i] = 0; st.run[1 - i] = 0;
    if (i === 0 && !isAI(0) && S.cfg.level != null && !S.paid) {
      let rw = []; try { rw = B.Career.rewardShot(profile, out, { game: g.game, g, stats: out.stats, player: 0, level: S.cfg.level, mode: S.mode, events: S.events, shot: S.shot }) || []; } catch (e) { console.warn('rewardShot', e); }
      rw.forEach((r, k) => { st.coins += r.coins || 0; st.xp += r.xp || 0; const tk = S.token; setTimeout(() => { if (tk === S.token) { UI.coins(r.label, r.coins, r.xp); if (r.coins) sound('coin'); } }, k * 350); });
      saveProfile();
    }
    if (out.foul) sound('foul');
    UI.status(out.message, out.foul ? 'foul' : made ? 'good' : '', 4600); hud();
    UI.note(`${UI.spinName(S.shot.a || 0, S.shot.b || 0, S.shot.elev)}, ${UI.f1(S.m.spin, 0)} vòng/giây, ${UI.f1(S.m.speed * 3.6)} km/h`);
    if (out.matchOver) { const k = slot(); if (k && S.saves[k] && S.saves[k].run) { S.saves[k].run.paid = true; saveMatches(); } } else autosave(); // từ đây tải lại trang sẽ vào thẳng kết quả, không thưởng hai lần
    if (out.rackOver || out.matchOver) return after(1500, rackEnd);
    after(isAI() || isAI(i) ? 900 : 350, nextTurn);
  }
  function after(ms, fn) { const tk = S.token; S.phase = 'settle'; setTimeout(() => { const go = () => { if (tk !== S.token) return; sync(); if (S.paused) return setTimeout(go, 200); fn(); }; go(); }, ms / S.timeScale); }

  function decide() {
    const g = S.g, D = g.decision || (S.out && S.out.decision); S.phase = 'decide'; UI.enable(false); corner();
    const go = id => { const o = g.decide(S.world, id); UI.status(o.message, '', 4000); if (o.matchOver || o.rackOver) return rackEnd(); after(isAI() ? 700 : 100, nextTurn); };
    S.decideGo = go;
    if (isAI()) return after(1100, () => { let id; try { id = B.AI.decide(S.world, g, g.players[g.turn].ai); } catch (e) { console.warn(e); } go(id || D.options[0].id); });
    camMode('top');
    UI.alt(`<div><h3>${UI.esc(D.text || 'Chọn cách chơi tiếp')}</h3><p>${UI.esc(who())} quyết định.</p></div><div class="row">${D.options.map((o, i) => `<button class="btn ${i ? '' : 'pri'}" data-act="decide" data-arg="${UI.esc(o.id)}">${UI.esc(o.label)}</button>`).join('')}</div>`);
  }

  // ---------- máy ----------
  // Nhịp ngắm theo trình [nghĩ (giây), xoay cơ, số lần nhấp cơ, giây mỗi lần nhấp]: tay mơ chọc vội, tay cao nhấp cơ đều.
  const PACE = [[.5, .6, 1, .45], [.7, .8, 1, .7], [.9, 1, 2, .7], [1, 1, 2, .85], [1.1, 1.1, 3, .8], [.9, 1.1, 3, .75], [.8, 1, 3, .7]];
  // Tính cách theo tên (B.AI.persona): waggles 2–6 số lần nhấp cơ, pace nhịp độ, chalk 0–1 mức chăm xoa lơ (chăm nhất: 1 trên 5 cú). Số lần nhấp đổi thì mỗi nhịp dài ngắn theo, tổng thời gian không đổi.
  const PERSONA = { waggles: 4, pace: 1, chalk: .5 };
  function personaOf(name) { let p = null; try { p = B.AI.persona && B.AI.persona(name); } catch (e) { /* */ } p = p || {}; const n = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d; return { raw: p, waggles: n(p.waggles, 0, 6, PERSONA.waggles), pace: n(p.pace, .6, 1.6, PERSONA.pace), chalk: n(p.chalk, 0, 1, PERSONA.chalk) }; }
  // Nhịp của một cú. ease (0 khó, 1 dễ) do B.AI.think trả về: thời gian nghĩ và nhấp cơ nhân 0,6 (dễ nhất) tới 1,8 (khó nhất), rồi chừng ±20%.
  // Số ngẫu nhiên gieo từ thế bi và lượt đánh nên tải lại trang giữa lượt máy vẫn ra đúng nhịp đó. x: { seed, base: PACE[i], persona, hang, hard, win, brk, chalked, place }
  const AI_MAX = 7, AI_END = .65, AI_PLACE = .5;
  function aiPace(ease, x) {
    let q = (x.seed >>> 0) % 2147483646 + 1; const u = () => (q = q * 48271 % 2147483647) / 2147483647; u(); u();
    const [th, turn, N0, per0] = x.base, P = x.persona, N = N0 + (P.waggles - 4) / 2; let h = 1 - (Number.isFinite(ease) ? clamp(ease, 0, 1) : .5);
    if (x.brk) h = .65; else { if (x.hard) h = Math.max(h, .7); if (x.win) h = Math.max(h, .75); if (x.hang) h = Math.min(h, x.win ? .4 : .1); }
    const m = (.6 + 1.2 * h * h) * (.76 + .4 * u()) * P.pace, long = clamp((th + turn + N0 * per0) / 4, .5, 1) * .9, late = (x.spent || 0) > 2.5; let chalk = !x.hang && !x.chalked && u() < P.chalk * .2 ? long : 0, re = !x.brk && h > .35 && u() < .25 * h ? long : 0; const side = u() < .5 ? -1 : 1;
    if (late) chalk = re = 0; let wag = N0 * per0 * m, think = th * m, n = clamp(Math.round(N * (.55 + .45 * m)), 1, Math.max(1, Math.floor(wag / .32))); if (late) n = Math.min(n, 2);
    const fix = turn + chalk + re + AI_END, low = (x.spent || 0) + (x.place ? AI_PLACE : 0); think = Math.max(think, low); const over = fix + think + wag - AI_MAX; // vừa đặt bi cái vừa nghĩ
    if (over > 0) { think = Math.max(low, think - over / 2); wag = AI_MAX - fix - think; } wag = Math.max(.3 * n, wag); const per = wag / n; // máy tính lâu thì bớt nhấp cơ, cả lượt vẫn trong 7 giây
    return { m, think, turn, n, per, chalk, re, side, place: x.place ? AI_PLACE : 0, total: fix + think + n * per };
  }
  function planAI(r, spent) {
    const g = S.g, T = S.table, me = g.turn, cb = S.world.getBall(0), d = r.desc || '', id = r.call && r.call.ball || mine()[0], b = id && S.world.getBall(id), at = r.placeCue;
    const pot = !r.pushOut && !(r.call && r.call.safety) && /^Ăn bi/.test(d), hang = pot && !!b && live(b) && T.pockets.some(p => Math.hypot(b.pos.x - p.aimX, b.pos.z - p.aimZ) < .1), hard = !!(r.call && r.call.safety) || /^(Đánh thủ|Đánh băng|Bank|Combo)/.test(d), win = pot && id === +g.game;
    const key = [g.rackNo, g.score, me, S.stats.shots, S.world.balls.filter(live).map(q => [q.id, q.pos.x.toFixed(3), q.pos.z.toFixed(3)])].join(), n = S.stats.shots[me];
    const p = aiPace(r.ease, { seed: sig(key), spent, base: S.pace0, persona: S.persona, hang, hard, win, brk: S.brk, chalked: S.chalkAt != null && n - S.chalkAt >= 0 && n - S.chalkAt < 3, place: !!(at && g.ballInHand && cb && Math.hypot(at.x - cb.pos.x, at.z - cb.pos.z) > .01) });
    if (p.chalk) S.chalkAt = n; return p;
  }
  // Nghĩ (tính cả thời gian máy tính thật), đặt bi cái, xoa lơ rồi mới cúi xuống ngắm. Chạy theo khung hình nên Tạm dừng, khoá tab và Tua nhanh đều có tác dụng ngay.
  function stepThink(dt) {
    const k = S.think, A = S.aim; if (!k) return; k.t += dt * (S.ff ? 3 : 1) * S.timeScale;
    if (S.aimTo != null && !(k.p && k.p.place)) A.dir = wrap(A.dir + wrap(S.aimTo - A.dir) * Math.min(1, dt * 2.2)); if (!k.p) return;
    const P = k.p, u = P.place ? clamp((k.t - k.at) / P.place, 0, 1) : 1, c = k.r.placeCue;
    if (u < 1) { const e = u * u * (3 - 2 * u); S.ghost = { x: k.from.x + (c.x - k.from.x) * e, y: R + .03 * Math.sin(Math.PI * u), z: k.from.z + (c.z - k.from.z) * e }; return; }
    if (S.ghost || P.place && !k.put) { k.put = true; S.ghost = null; S.world.placeBall(0, c.x, c.z); scene.clearTrail(); UI.status(S.waitTxt); A.dir = k.r.shot.dir + .25 * P.side; }
    const t1 = Math.max(P.think, k.at + P.place), w = k.t - t1;
    if (w > 0 && w < P.chalk) { if (!k.ch) { k.ch = true; UI.status(who() + ' xoa lơ…'); } S.pull = .03 + .2 * Math.sin(Math.PI * w / P.chalk); return; }
    if (w >= P.chalk) { S.pull = .03; const r = k.r; S.pace = P; S.think = null; aiPlay(r); }
  }
  function aiTurn() {
    UI.note(''); stopCoach(); const g = S.g, tk = S.token; S.phase = 'ai-think'; S.call = null; S.pred = null; S.aim.a = S.aim.b = S.aim.elev = 0; S.drag = null; S.undo = null; S.pull = .03; S.busy = true;
    const lv = B.AI.levelOf(g.players[g.turn].ai); S.brk = g.phase === 'break'; S.cueId = (S.brk ? lv.breakCue : lv.cue) || 'quan'; scene.setCue(cueOf(S.cueId).look); S.pace0 = PACE[Math.max(0, B.AI.LEVELS.indexOf(lv))] || PACE[2]; S.persona = personaOf(who()); S.ghost = null; const K = S.think = { t: 0, at: 0, r: null, p: null };
    UI.alt(''); UI.enable(false); scene.updateAim(null, { show: 'none' }); camMode(S.view); refreshCtl(); UI.setPower(null); corner(); scene.highlight(g.game === '8' ? [] : mine());
    const cb = S.world.getBall(0), t = S.world.getBall(mine()[0]); if (t && live(cb)) S.aimTo = Math.atan2(t.pos.z - cb.pos.z, t.pos.x - cb.pos.x);
    if (!$('status').textContent) UI.status(who() + ' đang ngắm…');
    S.waitTxt = who() + ' đang ngắm…';
    const t0 = performance.now();
    Promise.resolve().then(() => B.AI.think(S.world, g, g.players[g.turn].ai, { rng: Math.random, persona: S.persona.raw })).catch(e => { console.error('AI', e); return null; }).then(r => {
      if (tk !== S.token || S.think !== K) return; if (!r || !r.shot) r = { shot: { dir: S.aimTo || 0, elev: .03, speed: 2, a: 0, b: 0 } };
      const el = (performance.now() - t0) / 1000 * S.timeScale * (S.ff ? 3 : 1), p = planAI(r, Math.min(el, 4)), cb = S.world.getBall(0); K.t = K.at = Math.max(K.t, Math.min(p.think, el)); K.r = r; K.p = p; if (p.place) { K.from = { x: cb.pos.x, z: cb.pos.z }; UI.status(who() + ' đặt bi cái'); }
    });
  }
  function aiPlay(r) {
    if (S.paused) { const tk = S.token; return void setTimeout(() => { if (tk === S.token) aiPlay(r); }, 200); }
    if (r.placeCue && S.g.ballInHand) S.world.placeBall(0, r.placeCue.x, r.placeCue.z);
    S.pushOut = !!r.pushOut; S.call = r.call ? Object.assign({ safety: false }, r.call) : null;
    const s = liftAI(Object.assign({ cue: cueSpec(), chalk: 1, seed: rnd() }, r.shot)); S.shot = s; S.aimTo = null;
    let txt = r.pushOut ? who() + ' đẩy bi (push-out).' : r.desc ? who() + ': ' + r.desc : S.waitTxt;
    if (S.call && S.g.needsCall) { if (S.call.safety) txt = who() + ' đánh thủ.'; else { namePockets(); txt = `${who()} gọi bi ${S.call.ball}, lỗ ${UI.pocketName(S.call.pocket)}.`; scene.markPocket(S.call.pocket); } }
    UI.status(txt); UI.setPower(powerOf(s.speed), null, ballSpeed(s)); // thanh lực cho xem lực của máy, không phải lực người chơi đang để
    S.phase = 'ai-aim'; S.ai = { t: 0, d0: S.aim.dir, dd: wrap(s.dir - S.aim.dir), e: s.elev, a: s.a, b: s.b, pull: clamp(.06 + s.speed * .03, .07, .34) };
    corner();
  }
  // Máy chọn cú với cơ thấp hơn mức vướng: nâng lên cho khớp hình, nếu nâng mà kết quả không đổi. Không thì giữ nguyên cú máy chọn.
  function liftAI(s) {
    scene.syncBalls(S.world, 1); const c = S.world.getBall(0).pos, e = scene.clearElev(c.x, c.y, c.z, s.dir, s.a || 0, s.b || 0); if (e <= (s.elev || 0) + .002) return s;
    const key = x => { const w = S.world.clone(); w.strike(x); const ev = w.simulate(15), h = ev.find(q => q.type === 'ball'); return (h ? h.a + ':' + h.b : '') + ev.filter(q => q.type === 'pocket' || q.type === 'off').map(q => q.type + q.ball + '@' + q.pocket).join(); };
    const up = Object.assign({}, s, { elev: e }); return key(s) === key(up) ? up : s;
  }
  function stepAI(dt) {
    const k = S.ai, s = S.shot, A = S.aim; k.t += dt * (S.ff ? 3 : 1) * S.timeScale; const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, P = S.pace, u = sm(k.t / P.turn), nT = P.n * P.per, t = k.t - P.turn, v = P.re && t > nT ? clamp((t - nT) / P.re, 0, 1) : 0;
    A.dir = wrap(k.d0 + k.dd * u + (v ? P.side * .9 * DEG * Math.sin(Math.PI * Math.min(1, v * 1.25)) : 0)); // ngắm lại: ngừng nhấp, xê cơ rồi trả về
    A.a = k.a * u; A.b = k.b * u; A.elev = k.e * u;
    S.pull = t < 0 ? .03 : t < nT ? .03 + (k.pull * .45) * (0.5 - 0.5 * Math.cos(t / P.per * TAU)) : .03 + (k.pull - .03) * sm((t - nT - P.re) / .55);
    if (t > nT + P.re + AI_END) { A.dir = s.dir; UI.setSpin(s.a, s.b, s.elev); const call = callOf(); startStroke(s, k.pull, S.pull); S.callNow = call; }
  }

  // ---------- kết ván ----------
  async function rackEnd() {
    peek(false); stopCoach(); const g = S.g, tk = S.token; S.phase = 'over'; hud(); corner();
    if (g.phase !== 'matchOver') {
      sound(g.winner === 0 ? 'win' : 'lose');
      await UI.dialog({ title: g.players[g.winner].name + ' thắng ván ' + g.rackNo, esc: 'ok', html: `<p>${UI.esc(S.out && S.out.message || '')}</p><div class="big">${g.score[0]}–${g.score[1]}<small>chạm ${g.raceTo}</small></div>`, buttons: [{ id: 'ok', label: 'Ván tiếp theo', kind: 'pri' }] });
      if (tk !== S.token) return; g.nextRack(); rack(); S.aim.dir = 0; return nextTurn();
    }
    const won = g.matchWinner === 0, solo = S.cfg.level != null, st = S.stats, k = slot(); if (k) dropSave(k); S.pack = null; sound(won || !solo ? 'win' : 'lose');
    const lv0 = lvOf().level; let html = '', gains = [], tour = null;
    if (solo) {
      try { const r = B.Career.rewardMatch(profile, g, Object.assign({ mode: S.mode, won, player: 0, level: S.cfg.level, tour: S.mode === 'tour' }, st)); gains = r.lines.slice(); } catch (e) { console.warn('rewardMatch', e); }
      if (S.mode === 'tour') { tour = B.Career.reportMatch(profile, won, g.score.slice()); if (tour.prize || tour.xp) gains.push({ label: tour.champion ? 'Thưởng vô địch' : tour.roundWon ? 'Thưởng thắng vòng' : 'Kinh nghiệm dự giải', coins: tour.prize, xp: tour.xp }); }
      let ach = []; try { ach = B.Career.checkAchievements(profile) || []; } catch (e) { console.warn(e); }
      ach.forEach(a => gains.push({ label: 'Thành tựu: ' + (a.name || a), coins: a.coins || 0, xp: a.xp || 0 }));
      if (st.coins || st.xp) gains.unshift({ label: 'Thưởng từng cú trong trận', coins: st.coins, xp: st.xp });
      saveProfile();
    }
    const lv = lvOf(), up = lv.level > lv0, pc = i => st.attempts[i] ? Math.round(100 * st.made[i] / st.attempts[i]) + '%' : 'chưa có';
    html = `<div class="big">${g.score[0]}–${g.score[1]}<small>${UI.esc(g.players[0].name)} gặp ${UI.esc(g.players[1].name)}</small></div>`;
    if (up) html += `<p><b>Lên cấp ${lv.level}: ${UI.esc(lv.title)}.</b></p>`;
    if (tour) html += `<p>${tour.champion ? 'Bạn đã ' + UI.esc((B.Career.TOURNAMENTS.find(t => t.name === S.cfg.tour) || {}).won || 'vô địch ' + S.cfg.tour) + '!' : tour.roundWon ? 'Vào vòng trong.' : 'Bạn dừng bước ở ' + UI.esc(tour.roundName.toLowerCase()) + '. Nhà vô địch: ' + UI.esc(tour.winnerName) + '.'}</p>`;
    if (gains.length) html += `<ul class="gains">${gains.map(r => `<li><span>${UI.esc(r.label)}</span><span class="purse">${r.coins ? UI.coinIcon + '+' + UI.nf(r.coins) : ''}${r.xp ? `<span class="mute" style="font-size:18px">+${UI.nf(r.xp)} KN</span>` : ''}</span></li>`).join('')}</ul>`;
    html += `<p class="mute" style="margin:14px 0 6px">${UI.esc(g.players[0].name)} / ${UI.esc(g.players[1].name)}</p><dl class="stats">${[['Tỉ lệ ăn bi', pc(0), pc(1)], ['Chuỗi dài nhất', st.best[0], st.best[1]], ['Lỗi', st.fouls[0], st.fouls[1]]].map(r => `<div><dt>${r[0]}</dt><dd>${r[1]} <span class="mute" style="font-size:20px">/ ${r[2]}</span></dd></div>`).join('')}</dl>`;
    if (tour && tour.bracket) html += UI.bracketHtml(tour.bracket);
    const next = tour && tour.roundWon && !tour.champion;
    const r = await UI.dialog({ title: solo ? (tour && tour.champion ? 'Vô địch!' : won ? 'Thắng trận' : 'Thua trận') : g.players[g.matchWinner].name + ' thắng trận', wide: !!tour, html,
      buttons: tour ? (next ? [{ id: 'next', label: 'Trận tiếp theo', kind: 'pri' }, { id: 'menu', label: 'Nghỉ, về menu' }] : [{ id: 'menu', label: 'Về giải đấu', kind: 'pri' }]) : [{ id: 'again', label: 'Đánh lại trận mới', kind: 'pri' }, { id: 'menu', label: 'Về menu' }] });
    if (tk !== S.token) return;
    if (r === 'next') startTour(); else if (r === 'again') startMatch('quick', Object.assign({}, S.cfg, { breaker: 1 - (S.cfg.breaker || 0) })); else toMenu(tour ? 'tour' : null);
  }

  function settleDrill() {
    const d = S.drill, r = d.check(S.world, S.events) || { ok: false, stars: 0, text: '' }, old = profile.drills[d.id] || 0, demo = S.sample; S.phase = 'result';
    if (!demo && r.stars > old) { const q = B.Career.recordDrill(profile, d.id, r.stars); UI.coins('Thêm ' + (r.stars - old) + ' sao', q.coins); try { (B.Career.checkAchievements(profile) || []).forEach(a => UI.coins('Thành tựu: ' + a.name, a.coins, a.xp)); } catch (e) { console.warn(e); } saveProfile(); }
    sound(r.ok ? 'win' : 'lose'); hud();
    const L = B.Drills.LIST, nx = L[L.indexOf(d) + 1];
    UI.alt(`<div><h3 style="display:flex;gap:10px;align-items:center">${demo ? 'Cú mẫu, không tính sao' : (r.ok ? 'Đạt ' : 'Chưa đạt ') + UI.stars(r.stars)}</h3><p>${UI.esc(r.text)}</p>${UI.metrics(metrics())}</div><div class="row"><button class="btn" data-act="replay" aria-label="Xem lại">${UI.icons.replay}Xem lại</button><button class="btn ${r.ok && !demo ? '' : 'pri'}" id="retry" data-act="retry">${UI.icons.redo}${demo ? 'Tới lượt bạn' : 'Đánh lại'}</button>${nx ? `<button class="btn ${r.ok && !demo ? 'pri' : ''}" data-act="drill" data-arg="${UI.esc(nx.id)}">Bài tiếp</button>` : ''}</div>`); corner(); if (!demo) coach();
  }
  function retry() {
    if (S.replay) stopReplay();
    if (!['aim', 'result', 'run', 'settle'].includes(S.phase)) return;
    const L = S.before && S.last;
    if (S.drill) { const again = L && !S.suggest && !S.sample, own = S.ownAim; S.suggest = false; if (own) S.plan.play = own.power; resetDrill(); if (again) sameShot(L); S.ownAim = null; refreshCtl(); changed(); S.last = null; corner(); return; }
    if (S.g || !S.before) return;
    S.token++; S.world = S.before.clone(); S.before = null; S.last = null; scene.clearTrail(); S.saveBalls = packBalls(S.world); S.pack = pack(); keepFree(); beginAim(true); if (L) sameShot(L); refreshCtl(); changed(); corner();
  }
  // Bày lại đúng cú trước: cùng cây cơ, hướng, điểm chạm, độ nâng, lực và lượng lơ. Không chỉnh gì mà đánh thì kết quả y hệt.
  function sameShot(L) {
    if (L.cueId && L.cueId !== S.cueId) { S.cueId = L.cueId; scene.setCue(cueOf(S.cueId).look); UI.setCueName(cueOf(S.cueId).name); }
    const s = L.shot, A = S.aim; Object.assign(A, L.aim, { dir: s.dir, a: s.a, b: s.b }); if (speedOf(A.power) !== s.speed) A.power = clamp(powerOf(s.speed), .02, 1); // đẩy cơ thật: lực thật khác mức đã đặt
    if (s.chalk != null && S.chalk[me()] <= L.chalkLeft + 1e-9) S.chalk[me()] = s.chalk; // đã xoa lơ thêm thì giữ phần mới xoa
    S.again = { shot: s, power: A.power, elev: A.elev, hand: L.hand };
  }
  // Cú sắp đánh có y nguyên cú vừa bày lại không? Có thì dùng lại cả phần ngẫu nhiên của cú trượt cơ.
  function shotNow(p) { const s = makeShot(speedOf(p), rnd()), q = S.again; if (q && q.power === p && q.elev === S.aim.elev && s.dir === q.shot.dir && s.a === q.shot.a && s.b === q.shot.b && s.chalk === q.shot.chalk && JSON.stringify(s.cue) === JSON.stringify(q.shot.cue)) { S.hand = q.hand || null; return Object.assign({}, q.shot); } return shake(s, p); }
  function applySuggest() {
    const s = S.drill.suggest, A = S.aim; S.ownAim = Object.assign({}, A);
    A.dir = s.dir; A.a = s.a || 0; A.b = s.b || 0; A.elev = s.elev || 0; setPower(powerOf(s.speed)); S.sugAim = Object.assign({ cueId: S.cueId }, A); refreshCtl();
    UI.status('Đang bày cú mẫu, đánh lúc này không tính sao. Tắt Cú mẫu để tự ngắm.', '', 5000);
  }
  function dropSuggest() { if (S.ownAim) { const a = S.ownAim; S.ownAim = null; Object.assign(S.aim, a); setPower(a.power); refreshCtl(); changed(); } }
  function shootSuggest() { const s = S.drill && S.drill.suggest; if (!s || S.phase !== 'aim' || S.replay) return; S.sample = true; S.hand = null; startStroke(Object.assign({}, s), clamp(.06 + s.speed * .03, .07, .34), .05); }
  function goOn() { if (S.g || S.drill || !['aim', 'result'].includes(S.phase)) return; if (S.replay) stopReplay(); const w = S.world; if (!live(w.getBall(0))) { const p = findSpot(); w.placeBall(0, p.x, p.z); } S.saveBalls = packBalls(w); S.pack = pack(); keepFree(); beginAim(); }

  // ---------- cơ sau khi chạm bi ----------
  // Đầu cơ lao theo một đoạn ngắn rồi dừng, cú nhẹ thì ngắn và chậm. Luôn cách bi cái ít nhất 3 mm: bi chạy chậm thì cơ chậm theo, bi lùi về (trô, dội băng, nảy lên) thì cơ rút ra.
  // Bi khác nằm phía trước lúc đánh cũng được tránh như vậy. Hàm chỉ phụ thuộc thời gian trên bàn và vị trí bi, nên xem lại, tua nhanh hay quay chậm đều như nhau.
  const TIP = .0105, GAP = .0032, FOL = .45, onCloth = b => b.state !== 'pocketed' && b.state !== 'off';
  function cueAxis(c) {
    const ce = Math.cos(c.elev), se = Math.sin(c.elev), cd = Math.cos(c.dir), sd = Math.sin(c.dir), a = c.a || 0, b = c.b || 0, d = [cd * ce, -se, sd * ce], r = [-sd, 0, cd], u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]], k = Math.sqrt(Math.max(0, 1 - a * a - b * b));
    return { d, se, p: [c.x, c.y, c.z].map((v, i) => v + (a * r[i] + b * u[i] - k * d[i]) * (R + TIP)) }; // p: tâm vòm đầu cơ lúc chạm bi
  }
  function cueHit(shot, at, balls, v) {
    const c = { x: at.x, y: at.y, z: at.z, dir: shot.dir, elev: Math.max(shot.elev || 0, scene.clearElev(at.x, at.y, at.z, shot.dir, shot.a || 0, shot.b || 0)), a: shot.a || 0, b: shot.b || 0, v }, X = cueAxis(c);
    c.ahead = balls.filter(q => q.id && onCloth(q) && (q.pos.x - X.p[0]) * X.d[0] + (q.pos.y - X.p[1]) * X.d[1] + (q.pos.z - X.p[2]) * X.d[2] > 0).map(q => q.id); return c;
  }
  function cueAfter(c, t, balls) {
    if (t >= FOL) return { visible: false }; const X = cueAxis(c), L = clamp(.02 + .02 * c.v, .02, .14), D = R + TIP + GAP; let s = L * (1 - Math.exp(-.4 * c.v * t / L));
    if (X.se > .02) s = Math.min(s, Math.max(0, (X.p[1] - TIP - .0005) / X.se));
    for (const b of balls) { if (!onCloth(b) || b.id && !c.ahead.includes(b.id)) continue; const q = [b.pos.x - X.p[0], b.pos.y - X.p[1], b.pos.z - X.p[2]], ax = q[0] * X.d[0] + q[1] * X.d[1] + q[2] * X.d[2], h2 = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] - ax * ax; if (h2 < D * D) s = Math.min(s, ax - Math.sqrt(D * D - h2)); }
    if (s < -.15) return { visible: false }; // bi lùi quá sâu: người chơi đã nhấc cơ lên
    const k = Math.min(0, s - .002); // phải rút ra sau điểm chạm: dời cả cây cơ, vẫn báo với cảnh 3D là cú đã đánh
    return { visible: true, x: c.x + X.d[0] * k, y: c.y + X.d[1] * k, z: c.z + X.d[2] * k, dir: c.dir, elev: c.elev, a: c.a, b: c.b, pull: k - s };
  }

  // ---------- xem lại ----------
  // Chạy trước cả cú trên bản sao, ghi từng 1/60 giây, rồi phát lại: tua, đổi tốc độ, kéo thanh thời gian đều được.
  const LEAD = .3;
  function startReplay() {
    if (!S.last || S.replay || !['aim', 'result'].includes(S.phase)) return; letGo();
    const w = S.last.world.clone(), P0 = w.getBall(0).pos, at = { x: P0.x, y: P0.y, z: P0.z }, F = [], ev = [], n = w.balls.length; let still = 0;
    const grab = () => { const f = new Float32Array(n * 8); w.balls.forEach((b, i) => { f.set([b.pos.x, b.pos.y, b.pos.z, b.q.x, b.q.y, b.q.z, b.q.w, b.state === 'pocketed' ? 1 : b.state === 'off' ? 2 : b.state === 'fall' ? 3 : 0], i * 8); }); F.push(f); };
    grab(); w.drainEvents(); const v = (w.strike(S.last.shot) || {}).ballSpeed || 0, pw = powerOf(S.last.shot.speed, cueOf(S.last.cueId || S.cueId)); do { for (const e of w.drainEvents()) ev.push([F.length - 1, e]); w.step(1 / 60); grab(); if (w.isMoving() && !onlySpin(w)) still = F.length - 1; } while (w.isMoving() && F.length < 2700); for (const e of w.drainEvents()) ev.push([F.length - 1, e]);
    S.replay = { F, ev, at, balls: w.balls.map(b => ({ id: b.id, pos: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, state: 'rest', pocket: null })), shot: S.last.shot, v, t: -LEAD, i: 0, rate: .35, play: true, dur: (F.length - 1) / 60, spinAt: still / 60 + SPIN_WAIT, alt: S.phase === 'result' ? $('alt').innerHTML : '' };
    const c = S.shot && S.shot.cueId; void c; scene.updateAim(null, { show: 'none' }); scene.markPocket(null); scene.clearTrail(); UI.enable(false); UI.status(''); UI.note(''); stopCoach();
    UI.alt(UI.replayBar([['0.2', '0,2×'], ['0.35', '0,35×'], ['1', '1×']], '0.35', `Lực ${Math.round(pw * 100)}%, ${UI.f1(v * 3.6)} km/h`)); UI.setPower(pw, null, v); corner();
  }
  function stopReplay() {
    if (!S.replay) return; const alt = S.replay.alt; const L = S.last; S.replay = null; scene.clearTrail(); UI.alt(alt); if (S.phase === 'result' && !S.sample) coach(); UI.enable(S.phase === 'aim');
    camMode(S.view); UI.setView(S.view, S.assist); if (S.phase === 'aim') { refreshCtl(); S.call && scene.markPocket(S.call.pocket); } else UI.setPower(powerOf(L.shot.speed, cueOf(L.cueId || S.cueId)), null, ballSpeed(L.shot)); changed(); corner(); try { B.Audio.roll(0); } catch (e) { /* */ }
  }
  function seekReplay(u) { const r = S.replay; if (!r) return; r.t = -LEAD + u * (r.dur + LEAD); r.play = false; r.i = Math.max(0, Math.floor(r.t * 60)); scene.clearTrail(); }
  function toggleReplay() { const r = S.replay; if (!r) return; if (!r.play && r.t >= r.dur) { r.t = -LEAD; r.i = 0; scene.clearTrail(); } r.play = !r.play; }
  function stepReplay(dt) {
    const r = S.replay; if (r.play) { r.t += dt * (r.t > r.spinAt ? SPIN_FF : r.rate) * S.timeScale; if (r.t >= r.dur) { r.t = r.dur; r.play = false; } }
    const x = clamp(r.t * 60, 0, r.F.length - 1), i = Math.min(r.F.length - 2, Math.floor(x)), u = x - i, A = r.F[i], C = r.F[i + 1], s = r.shot;
    r.balls.forEach((b, k) => { const o = k * 8, m = j => A[o + j] + (C[o + j] - A[o + j]) * u; b.pos.x = m(0); b.pos.y = m(1); b.pos.z = m(2); const q = [m(3), m(4), m(5), m(6)], l = Math.hypot(...q) || 1; b.q.x = q[0] / l; b.q.y = q[1] / l; b.q.z = q[2] / l; b.q.w = q[3] / l; b.state = ['rest', 'pocketed', 'off', 'fall'][A[o + 7]]; });
    if (r.play) for (const e of r.ev) if (r.t > 0 && e[0] >= r.i && e[0] < i + 1) try { B.Audio.play(e[1]); } catch (z) { /* */ }
    if (r.t > 0) r.i = i + 1;
    const p0 = clamp(.06 + s.speed * .03, .07, .3), t = r.t;
    scene.syncBalls(r); if (!r.c) r.c = cueHit(s, r.at, r.balls, r.v); // khung đầu luôn là lúc chưa đánh
    scene.updateCue(t > 0 ? cueAfter(r.c, t, r.balls) : Object.assign({}, r.c, { visible: true, pull: p0 * (1 - Math.pow(1 + t / LEAD, 2)) })); cam(dt, r.balls.find(b => b.id === 0), s.dir, s.elev, t < 0, t >= 0); UI.replayAt((t + LEAD) / (r.dur + LEAD), Math.max(0, t), r.play);
  }

  // ---------- khung hình ----------
  // Đặt tên lỗ theo hướng máy quay: xa/gần khi nhìn ngang, trên/dưới khi nhìn từ trên xuống.
  function namePockets() {
    const e = scene.camera.three.matrixWorld.elements, top = -e[9] < -.88 || e[9] > .88, fx = top ? e[4] : -e[8], fz = top ? e[6] : -e[10], along = Math.abs(fx) >= Math.abs(fz), s = Math.sign(along ? fx : fz) || 1, far = top ? 'trên' : 'xa', near = top ? 'dưới' : 'gần';
    UI.setPocketView(S.table.pockets.map(p => { const px = Math.sign(p.sx) * 2, pz = p.sz, v = (along ? px : pz) * s, u = (along ? pz : -px) * s, lr = u > 0 ? 'phải' : 'trái', fn = v > 0 ? far : near; return { u, v, name: p.kind === 'side' ? 'giữa ' + (along ? lr : fn) : 'góc ' + fn + ' ' + lr }; }));
  }
  function cam(dt, cb, dir, elev, aiming, moving) { const p = live(cb) ? cb.pos : S.camPos || { x: 0, y: R, z: 0 }; S.camPos = { x: p.x, y: p.y, z: p.z }; scene.camera.update(dt, { cue: S.camPos, dir, elev, aiming, moving, focus: moving ? S.camPos : null }); }
  let lastT = 0, fps = 60, slow = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const raw = (t - lastT) / 1000 || 0; lastT = t; const dt = clamp(raw, 0, .1), run = clamp(raw, 0, RUN_DT); fps += ((raw ? 1 / raw : 60) - fps) * .05; void slow;
    if (document.hidden) return; stepLaps(); stepZone(t); drawZone(); stepCoach();
    if (S.mode === 'menu' && T.cur && panelNow === 'theory' && innerWidth <= 900) return; // bài học che kín bàn 3D: nhường máy cho hình
    if (S.mode === 'menu') { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) scene.camera.orbit(dt * 14, 0); cam(dt, S.world.getBall(0), 0, 0, false, false); scene.syncBalls(S.world); scene.render(); return; }
    if (S.replay) { stepReplay(S.paused ? 0 : run); scene.render(); return; }
    const A = S.aim;
    if (!S.paused) {
      if (S.phase === 'aim') { keys(dt); if (S.dirty) scene.syncBalls(S.world, 1); updatePredict(); if (S.real && !S.real.on && S.pull > 0) { S.pull = Math.max(0, S.pull - dt * .8); if (!S.pull) S.real = null; } if (!S.real && S.drag == null) S.pull = idlePull(); if (S.call && t - (S.nameT || 0) > 400) { S.nameT = t; namePockets(); corner(); } }
      else if (S.phase === 'ai-think') stepThink(dt);
      else if (S.phase === 'ai-aim') stepAI(dt);
      if (S.phase === 'stroke') { const k = S.stroke; k.t += dt * Math.min(S.timeScale, 4); const u = (k.t - k.back) / k.dur; if (u < 0) { const q = k.t / k.back; S.pull = k.p0 + (k.from - k.p0) * q * (2 - q); } else if (u >= 1) { S.pull = 0; doStrike(); } else S.pull = k.from * (1 - u * u); }
      if (S.phase === 'run') stepRun(run);
    }
    const cb = S.world.getBall(0), aiming = ['aim', 'ai-think', 'ai-aim', 'stroke'].includes(S.phase);
    if (aiming && cb) S.cuePos = { x: cb.pos.x, y: cb.pos.y, z: cb.pos.z, dir: S.phase === 'stroke' ? S.shot.dir : A.dir, elev: S.phase === 'stroke' ? S.shot.elev : S.phase === 'aim' ? effElev() : A.elev, a: A.a, b: A.b };
    if (S.ghost && S.phase !== 'ai-think') S.ghost = null; const c = S.cuePos, gh = S.ghost;
    if (gh) scene.syncBalls({ balls: S.world.balls.map(b => b.id ? b : { id: 0, pos: gh, q: b.q, vel: b.vel, w: b.w, state: 'rest', pocket: null }) }, 1), scene.clearTrail(); else scene.syncBalls(S.world, 1); // máy đang đặt bi cái: chỉ hình di chuyển, thế bi chưa đổi
    if (c) scene.updateCue(S.phase === 'run' && c.ahead ? cueAfter(c, S.runT, S.world.balls) : Object.assign({}, c, { visible: aiming && live(cb) && !gh, pull: S.pull }));
    cam(dt, cb, c ? c.dir : A.dir, c ? c.elev : 0, aiming, S.phase === 'run' || S.phase === 'settle');
    scene.render();
  }

  // ---------- nhập liệu ----------
  const down = new Set(), ptr = new Map(); let drag = null;
  function keys(dt) {
    if (UI.dialogOpen()) return;
    const f = down.has('shift') ? .25 : 1; let d = 0; if (down.has('arrowright')) d += 1; if (down.has('arrowleft')) d -= 1;
    if (d) { S.fineT = performance.now(); S.holdT = (S.holdT || 0) + dt; if (S.holdT > .35) turnAim(d * dt * (S.holdT > 1.6 ? 12 : 2.4) * DEG * f); } else S.holdT = 0;
    const s = dt * .55 * f; let a = 0, b = 0; if (down.has('d')) a += s; if (down.has('a')) a -= s; if (down.has('w')) b += s; if (down.has('s')) b -= s; if (a || b) setSpinRaw(S.aim.a + a, S.aim.b + b);
    let e = 0; if (down.has('e')) e += 1; if (down.has('q')) e -= 1; if (e) setElev(S.aim.elev + e * dt * 38 * DEG * f);
    let p = 0; if (down.has('arrowdown')) p += 1; if (down.has('arrowup')) p -= 1; if (p) setPower(S.aim.power + p * dt * .45 * f);
  }
  function setSpinRaw(a, b) { const m = Math.hypot(a, b); if (m > UI.MAXO) { a *= UI.MAXO / m; b *= UI.MAXO / m; } S.aim.a = a; S.aim.b = b; UI.setSpin(a, b, S.aim.elev); if (Math.hypot(a, b) > .15) tutDone('spin'); changed(); }
  function realStart() { if (S.phase !== 'aim' || S.paused || S.replay) return; S.real = { on: true, max: 0, y: 0, log: [] }; S.pull = .012; UI.status('Kéo chuột lùi rồi đẩy tới để đánh.', '', 3000); }
  // Tốc độ đẩy = độ dốc đường thẳng khớp nhất qua các mẫu cuối (bình phương nhỏ nhất), nên chuột rung 1 px không làm sai cú nhẹ.
  // Cửa sổ 55 ms; đẩy chậm quá (dưới 45 px trong cửa sổ) thì lấy tới 120 ms để đủ quãng đường.
  function pushSpeed(log) {
    const e = log[log.length - 1]; let L = [];
    for (const w of [55, 120]) { L = log.filter(q => e[0] - q[0] <= w); let n = 0; for (let i = 0; i < L.length; i++) if (L[i][1] >= L[n][1]) n = i; L = L.slice(n); if (L.length > 2 && L[0][1] - e[1] >= 45 * .0011) break; }
    if (L.length < 2) return 0; let t = 0, y = 0, a = 0, b = 0; for (const q of L) { t += q[0]; y += q[1]; } t /= L.length; y /= L.length; for (const q of L) { a += (q[0] - t) * (q[1] - y); b += (q[0] - t) ** 2; }
    return b > 0 ? Math.max(0, -a / b * 1000) : 0;
  }
  function realMove(dy, t) {
    const r = S.real; if (!r || !r.on || S.phase !== 'aim') return;
    const p = S.pull + dy * .0011; r.y += dy * .0011; r.log.push([t, r.y]); while (t - r.log[0][0] > 130) r.log.shift(); r.max = Math.max(r.max, p); S.pull = clamp(p, .0005, .36);
    if (p <= .001 && r.max > .025) { const mx = cueOf(S.cueId).maxSpeed || 9, sp = clamp(pushSpeed(r.log) * 2.4 * profile.settings.push, 0, mx); if (sp < .15) { S.pull = .001; return; } updatePredict(true); tutDone('aim', 'power', 'shoot'); S.shot = shake(makeShot(sp, rnd()), powerOf(sp)); S.callNow = callOf(); showHand(); S.real = null; UI.setPower(powerOf(S.shot.speed), null, ballSpeed(S.shot)); S.pull = 0; scene.updateAim(null, { show: 'none' }); doStrike(); }
  }
  const each = (e, f) => { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (L.length ? L : [e]).forEach(f); };
  function realEnd() { if (S.real) { S.real.on = false; if (S.phase !== 'aim') S.real = null; } }

  // Buông mọi thứ đang kéo dở (thanh lực, xoay cơ, chụm hai ngón, đẩy cơ thật): gọi khi tạm dừng, khoá tab, xoay màn, mất focus.
  function letGo() {
    UI.powerCancel(); if (S.drag != null) setDrag(null); const d = drag; drag = null; ptr.clear(); down.clear(); S.space = false; realEnd(); if (d && d.edit != null && S.phase === 'edit') editKeep();
  }
  function bindInput() {
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      if (S.screen !== 'game' || S.paused || S.peek) return; initAudio(); UI.spinPop(false);
      if (e.button === 2) { realStart(); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* */ } drag = { real: true, id: e.pointerId, y: e.clientY }; return; }
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size === 2) { const [p, q] = [...ptr.values()]; drag = { pinch: Math.hypot(p.x - q.x, p.y - q.y), cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2 }; return; }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, moved: false };
      const pk = scene.pick(e.clientX, e.clientY);
      if (S.phase === 'hand' && pk.point) { drag.hand = true; const touch = e.pointerType === 'touch', near = nearCue(pk); drag.touch = touch; // cảm ứng: kéo ở đâu cũng dời bi theo, ngón tay không phải che bi
        drag.off = near || touch ? { x: S.hand.x - pk.point.x, z: S.hand.z - pk.point.z } : { x: 0, z: 0 }; if (!near && !touch) moveHand(pk.point); }
      if (S.phase === 'edit') { let id = pk.ball; if (id == null && pk.point) { let bd = .07; for (const b of S.world.balls) if (live(b)) { const d = Math.hypot(b.pos.x - pk.point.x, b.pos.z - pk.point.z); if (d < bd) { bd = d; id = b.id; } } } drag.edit = id; if (id != null && pk.point) { const b = S.world.getBall(id).pos; drag.off = { x: b.x - pk.point.x, z: b.z - pk.point.z }; drag.touch = e.pointerType === 'touch'; } }
    });
    const nearCue = pk => pk.ball === 0 || pk.point && Math.hypot(pk.point.x - S.hand.x, pk.point.z - S.hand.z) < .08;
    canvas.addEventListener('pointermove', e => {
      if (S.screen !== 'game' || !drag) return;
      if (drag.real) { if (e.pointerId === drag.id) each(e, q => { if (drag.y != null) realMove(q.clientY - drag.y, q.timeStamp); drag.y = q.clientY; }); return; }
      const P = ptr.get(e.pointerId); if (P) { P.x = e.clientX; P.y = e.clientY; }
      if (drag.pinch) { if (ptr.size < 2) return; const [p, q] = [...ptr.values()], d = Math.hypot(p.x - q.x, p.y - q.y), cx = (p.x + q.x) / 2, cy = (p.y + q.y) / 2; scene.camera.zoom((d - drag.pinch) / 28); scene.camera.orbit(S.view === 'free' ? cx - drag.cx : 0, cy - drag.cy); drag.pinch = d; drag.cx = cx; drag.cy = cy; return; }
      if (e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dtm = Math.max(4, e.timeStamp - drag.t);
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return; drag.moved = true;
      const pt = drag.hand || drag.edit != null || S.view === 'top' ? scene.pick(e.clientX, e.clientY).point : null;
      if (drag.hand) { if (pt) moveHand({ x: pt.x + drag.off.x, z: pt.z + drag.off.z }); }
      else if (S.phase === 'edit') { if (drag.edit != null && pt) { const T = S.table, q = drag.touch ? scene.pick(e.clientX, e.clientY - 44).point || pt : pt, x = clamp(q.x + drag.off.x, -T.a + R + .001, T.a - R - .001), z = clamp(q.z + drag.off.z, -T.b + R + .001, T.b - R - .001); if (S.world.canPlace(drag.edit, x, z)) S.world.placeBall(drag.edit, x, z); } }
      else if (S.phase === 'aim' && !S.replay && S.view !== 'free' && !S.real) {
        const cb = S.world.getBall(0).pos, k = e.shiftKey ? .12 : 1; if (Math.abs(dx) / dtm < .25) S.fineT = performance.now();
        if (S.view === 'top' && pt) { const p0 = scene.pick(drag.x, drag.y).point; if (p0 && Math.hypot(p0.x - cb.x, p0.z - cb.z) > .05) turnAim(wrap(Math.atan2(pt.z - cb.z, pt.x - cb.x) - Math.atan2(p0.z - cb.z, p0.x - cb.x)) * k * (.12 + .88 * clamp(Math.hypot(dx, dy) / dtm / .9, 0, 1))); }
        else { const v = Math.abs(dx) / dtm, g = .00035 + .0034 * Math.min(1, v / 1.1); turnAim(dx * g * k * profile.settings.sens); if (Math.abs(dy) > Math.abs(dx) * .6) scene.camera.orbit(0, dy); }
      } else scene.camera.orbit(dx, dy);
      drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
    });
    const up = e => {
      ptr.delete(e.pointerId); if (drag && drag.real) { if (e.pointerId === drag.id) { realEnd(); drag = null; } return; }
      if (!drag) return; const d = drag; if (d.pinch) { if (!ptr.size) drag = null; return; } drag = null;
      if (S.phase === 'edit' && d.edit != null) editKeep();
      if (!d.moved && e.type === 'pointerup' && d.hand && d.touch) { const q = scene.pick(e.clientX, e.clientY).point; if (q) moveHand(q); }
      if (!d.moved && e.type === 'pointerup' && S.phase === 'aim' && !S.replay && e.timeStamp - d.t < 280) tap(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { if (S.screen === 'game') { e.preventDefault(); if (e.shiftKey) { if (S.phase === 'aim' && !S.replay) setPower(S.aim.power + clamp((e.deltaY || e.deltaX) / 100, -2, 2) * .02); return; } scene.camera.zoom(clamp(-e.deltaY / 100, -3, 3)); } }, { passive: false });
    window.addEventListener('pointermove', e => { if (S.space && S.real && !(drag && drag.real)) each(e, q => { if (S.lastY != null) realMove(q.clientY - S.lastY, q.timeStamp); S.lastY = q.clientY; }); S.lastY = e.clientY; });
    window.addEventListener('keydown', e => {
      if (S.screen !== 'game') { if (e.key === 'Escape' && panelNow && !UI.dialogOpen()) closePanel(); return; }
      if (UI.dialogOpen() || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type === 'text' || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase(), btn = e.target.tagName === 'BUTTON';
      if (S.replay) { if (k === 'escape') { e.preventDefault(); stopReplay(); } else if (!e.repeat && /^[1-4]$/.test(k)) act('viewSet', UI.VIEWS[+k - 1][0]); else if (!e.repeat && k === 'v') act('view'); return; } // đang xem lại: các phím khác không được đổi ngầm cú đang ngắm
      if (k === ' ') { if (btn && e.target.closest('dialog')) return; e.preventDefault(); if (btn) e.target.blur(); if (!e.repeat) { S.space = true; initAudio(); realStart(); } return; }
      if (btn && k === 'enter') return;
      if (/^arrow/.test(k)) { if (e.target.id === 'elev') return; e.preventDefault(); }
      const first = !down.has(k); down.add(k);
      if (first && S.phase === 'aim' && (k === 'arrowup' || k === 'arrowdown') && e.target.id !== 'fine') setPower(S.aim.power + (k === 'arrowdown' ? .01 : -.01));
      if (first && (k === 'arrowleft' || k === 'arrowright')) turnAim((k === 'arrowright' ? .05 : -.05) * (e.shiftKey ? .2 : 1) * DEG), S.fineT = performance.now();
      if (e.repeat) return;
      if (k === 'enter') { if (S.phase === 'hand') handOk(); else if (S.phase === 'edit') act('editOk'); else if (S.phase === 'result') act(S.drill || S.lesson ? 'retry' : 'goOn'); else if (S.phase === 'aim') shoot(S.aim.power); }
      else if (/^[1-4]$/.test(k)) act('viewSet', UI.VIEWS[+k - 1][0]); else if (k === 'v') act('view'); else if (k === 'h') act('assist'); else if (k === 'r') act('retry'); else if (k === 't') peek(true); else if (k === 'z') act('undoAim'); else if (k === 'c') act('chalk'); else if (k === 'x') act('spinCenter'); else if (k === 'f') act('ff');
      else if (k === 'escape') { e.preventDefault(); act('pause'); }
    });
    window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); down.delete(k); if (k === 't' && S.peek && S.peek.id === 'key') peek(false); if (k === ' ') { S.space = false; realEnd(); } });
    window.addEventListener('blur', () => { peek(false); letGo(); }); window.addEventListener('orientationchange', letGo); { const m = matchMedia('(orientation: portrait)'); if (m.addEventListener) m.addEventListener('change', letGo); }
    const wake = () => { if (audioOn && !document.hidden) initAudio(); }; for (const n of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(n, wake, { capture: true, passive: true }); document.addEventListener('visibilitychange', wake); window.addEventListener('pageshow', wake);
    const pb = e => e.target.closest && e.target.closest('#peek');
    $('stage').addEventListener('pointerdown', e => { if (!pb(e) || e.button) return; e.preventDefault(); initAudio(); peek(true, e.pointerId); });
    $('stage').addEventListener('contextmenu', e => { if (pb(e)) e.preventDefault(); }); // giữ lâu trên điện thoại
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, e => { if (S.peek && S.peek.id === e.pointerId) peek(false); }); // ngón khác chạm bàn không được tắt
    document.addEventListener('visibilitychange', () => { if (document.hidden) { peek(false); letGo(); if (planT) savePlan(); } }); window.addEventListener('pagehide', () => { if (planT) savePlan(); });
    const rs = new ResizeObserver(() => { insets(); scene.resize(); changed(); }); rs.observe($('stage'));
  }
  function keepDir() { const u = S.undo = { dir: S.aim.dir }; setTimeout(() => { if (S.undo === u) { S.undo = null; corner(); } }, 8000); }
  function undoAim() { const u = S.undo; if (!u || S.phase !== 'aim') return; S.undo = null; S.aim.dir = u.dir; changed(); UI.status('Đã trả lại hướng cũ.', '', 1200); }
  function tap(x, y) {
    const pk = scene.pick(x, y), g = S.g, held = performance.now() - (S.fineT || 0) < 900; // vừa chỉnh tinh xong: chạm nhầm không được làm nhảy hướng
    if (pk.ball && g && !S.pushOut && !mine().includes(pk.ball)) { // bi không được chạm trước: gọi nó (cú dây chuyền) nếu luật cho, không thì nói lý do, không xoay cơ
      if (S.call && g.needsCall && g.callable(S.world).includes(pk.ball)) { tutDone('call'); S.call.ball = pk.ball; S.call.pinB = true; S.call.pinP = S.call.safety = false; changed(); return UI.status(`Gọi bi ${pk.ball}. Vẫn phải chạm bi ${mine().join(', ')} trước.`, '', 2600); }
      return UI.status(kitchenHeld().includes(pk.ball) ? `Bi ${pk.ball} còn sau vạch đầu bàn, chưa được đánh thẳng vào.` : `Lượt này phải chạm bi ${mine().join(', ')} trước.`, '', 2600);
    }
    if (pk.ball) { if (held) return UI.status('Giữ hướng đang chỉnh. Bấm lại nếu muốn ngắm bi ' + pk.ball + '.', '', 1600); keepDir(); tutDone('aim'); const c = S.world.getBall(0).pos, b = S.world.getBall(pk.ball).pos; S.aim.dir = Math.atan2(b.z - c.z, b.x - c.x); if (S.call) { S.call.pinB = false; S.call.pinP = false; } changed(); return; }
    if (pk.pocket != null && g && g.needsCall) { const c = S.call; if (!c) return; tutDone('call'); c.pocket = pk.pocket; c.pinP = true; c.safety = false; changed(); namePockets(); UI.status('Gọi lỗ ' + UI.pocketName(pk.pocket) + '.', '', 1600); return; }
    if (pk.pocket == null && pk.ball == null && pk.point && S.view === 'top' && !held) { keepDir(); const c = S.world.getBall(0).pos; S.aim.dir = Math.atan2(pk.point.z - c.z, pk.point.x - c.x); changed(); }
  }
  let audioOn = false;
  // iOS dừng tiếng khi có cuộc gọi hay chuyển app (trạng thái 'interrupted'): mỗi lần chạm đều đánh thức lại.
  function initAudio() { if (audioOn) { try { B.Audio.init(); } catch (e) { /* */ } return; } audioOn = true; try { B.Audio.ambience(!!+profile.settings.ambience); B.Audio.init(); B.Audio.setVolume(profile.settings.volume); } catch (e) { /* */ } }
  function sound(n) { try { B.Audio.ui(n); } catch (e) { /* */ } }

  // ---------- hành động từ giao diện ----------
  // Lúc xem lại không việc nào dưới đây được chạy. goOn và retry thì tự thoát xem lại trước.
  const NO_REPLAY = new Set(['spinCenter', 'chalk', 'assist', 'nextCue', 'ff', 'push', 'hand', 'handOk', 'edit', 'editOk', 'toggleBall', 'freeRack', 'freeClear', 'clearTrail', 'suggest', 'coach', 'relayout', 'shoot', 'shootSuggest', 'undoAim', 'callBall', 'callPocket', 'callSafe', 'decide']);
  async function act(a, arg) {
    initAudio(); if (sync() || S.replay && NO_REPLAY.has(a)) return;
    switch (a) {
      case 'panel': if (arg === 'theory') T.cur = null; return openPanel(arg); case 'closePanel': return closePanel();
      case 'lesson': case 'coachWhy': return openLesson(arg); case 'thPlay': return T.toggle(); case 'thTry': return T.cur && tryLesson(T.cur);
      case 'thBack': return T.from === 'tour' ? startTour() : T.from === 'drill' ? startDrill(S.keep) : T.from === 'free' ? startFree(S.keep) : act('continue'); case 'lessonBack': return S.lesson && openLesson(S.lesson.id);
      case 'continue': return S.saves.quick && startMatch('quick', S.saves.quick.cfg, S.saves.quick);
      case 'startQuick': return startQuick();
      case 'joinTour': { const r = B.Career.startTournament(profile, arg); if (r && r.ok === false) { await UI.dialog({ title: 'Chưa vào được giải', html: `<p>${UI.esc(r.text)}</p>`, esc: 'ok', buttons: [{ id: 'ok', label: 'Đã hiểu', kind: 'pri' }] }); return openPanel('tour'); } dropSave('tour'); saveProfile(); return openPanel('tour'); }
      case 'playTour': return startTour();
      case 'quitTour': { const r = await UI.dialog({ title: 'Bỏ giải này?', html: '<p>Phí tham dự không được hoàn lại và nhánh đấu sẽ bị xoá.</p>', esc: 'no', buttons: [{ id: 'no', label: 'Ở lại', kind: 'pri' }, { id: 'yes', label: 'Bỏ giải', kind: 'bad' }] }); if (r === 'yes') { B.Career.abandonTournament(profile); dropSave('tour'); saveProfile(); openPanel('tour'); } return; }
      case 'free': return startFree(); case 'drill': return startDrill(arg);
      case 'buy': case 'equip': { const [k, id] = arg.split(/:(.*)/); let r; const kind = SHOPKIND(k); r = B.Career[a](profile, kind, id); if (a === 'buy' && r && r.ok !== false) B.Career.equip(profile, kind, id); if (kind === 'cue') S.pickCue = null; sound(r && r.ok === false ? 'foul' : 'coin'); saveProfile(); openPanel('shop'); scene.setTheme(theme()); return; }
      case 'backup': case 'bkCopy': case 'bkFile': case 'restore': case 'bkCheck': case 'bkApply': return backupAct(a);
      case 'resetProfile': { const r = await UI.dialog({ title: 'Xoá hồ sơ?', html: '<p>Xu, cấp, cơ, sao luyện tập và giải đang đánh sẽ mất hết, không lấy lại được.</p>', esc: 'no', buttons: [{ id: 'no', label: 'Giữ lại', kind: 'pri' }, { id: 'yes', label: 'Xoá hết', kind: 'bad' }] }); if (r === 'yes') { S.saves = { quick: null, tour: null }; saveMatches(); S.free = S.pickCue = null; put(FREE, null); setProfile(B.Career.fresh()); saveProfile(); openPanel('settings'); } return; }
      case 'spin': return S.phase === 'aim' && !S.replay && UI.spinPop(null, S.aim.a, S.aim.b, S.aim.elev);
      case 'spinCenter': return S.phase === 'aim' && setSpin(0, 0);
      case 'chalk': return chalk();
      case 'view': { const i = UI.VIEWS.findIndex(v => v[0] === S.view); return setView(UI.VIEWS[(i + 1) % 4][0]); } case 'viewSet': return setView(arg);
      case 'assist': { const L = ['full', 'short', 'none']; S.assist = L[(L.indexOf(S.assist) + 1) % 3]; if (S.cfg) S.cfg.assist = S.assist; UI.setView(S.view, S.assist); UI.status('Đường ngắm: ' + { full: 'đầy đủ', short: 'ngắn, không bù độ lệch do áp phê', none: 'tắt' }[S.assist], '', 1400); return changed(); }
      case 'nextCue': { if (S.phase !== 'aim') return; const c = profile.cues; S.cueId = c[(c.indexOf(S.cueId) + 1) % c.length]; if (!S.g) { S.pickCue = S.cueId; S.pickHere = true; } const q = cueOf(S.cueId); scene.setCue(q.look); UI.setCueName(q.name); refreshCtl(); UI.status(c.length > 1 ? 'Cầm cơ: ' + q.name : 'Bạn chỉ có một cây cơ: ' + q.name, '', 1800); showPower(); return changed(); }
      case 'ff': if (S.phase === 'run' || S.phase.startsWith('ai-')) { S.ff = !S.ff; corner(); } return;
      case 'push': if (S.phase !== 'aim' || !S.g || !S.g.canPushOut) return; S.pushOut = !S.pushOut; UI.status(S.pushOut ? 'Đẩy bi: đánh tới đâu cũng được, đối thủ chọn đánh hay trả lại.' : 'Bỏ đẩy bi.', '', 3500); changed(); return corner();
      case 'hand': return S.phase === 'aim' && S.g && S.g.ballInHand && !S.replay && beginHand(); case 'handOk': return handOk();
      case 'edit': return S.phase === 'aim' && S.mode === 'free' && !S.replay && beginEdit(); case 'editOk': if (S.phase !== 'edit') return; S.saveBalls = packBalls(S.world); S.layout = onTable(); S.pack = pack(); S.before = S.last = S.mine = null; keepFree(); return beginAim();
      case 'toggleBall': if (S.phase !== 'edit') return; toggleBall(+arg); return editKeep();
      case 'freeRack': if (S.phase !== 'edit') return; S.world.setBalls(B.Rules.rack('9', S.table, Math.random)); editKeep(); return editBar(); case 'freeClear': { if (S.phase !== 'edit') return; const c = S.world.getBall(0).pos; S.world.setBalls([{ id: 0, x: c.x, z: c.z }]); editKeep(); return editBar(); }
      case 'clearTrail': return scene.clearTrail();
      case 'suggest': if (!S.drill || !S.drill.suggest || S.phase !== 'aim' || S.replay) return; S.suggest = !S.suggest; if (S.suggest) applySuggest(); else dropSuggest(); return corner();
      case 'tutNext': return S.tutK && tutDone(S.tutK); case 'tutOff': profile.settings.tut = 'off'; saveProfile(); return tut(); case 'tutOn': profile.settings.tut = {}; S.turned = 0; saveProfile(); return startFree();
      case 'coach': if (S.coachOn) stopCoach(); else coach(); return corner(); case 'coachOff': stopCoach(); return corner();
      case 'tables': return S.phase === 'edit' && tablesDlg(); case 'tbReset': case 'tbSave': case 'tbDel': case 'tbShare': case 'tbOpen': case 'tbLoad': case 'tbCopy': return tbAct(a, arg);
      case 'relayout': if (S.mode === 'free' && S.layout && ['aim', 'result'].includes(S.phase) && !S.replay) openTable(S.layout); return;
      case 'shoot': return shoot(S.aim.power); case 'undoAim': return undoAim(); case 'rpPlay': return toggleReplay();
      case 'shootSuggest': return shootSuggest();
      case 'retry': return retry(); case 'goOn': return goOn(); case 'replay': return startReplay(); case 'stopReplay': return stopReplay();
      case 'callBall': { const c = S.call; if (!c) return; tutDone('call'); const L = S.g.callable(S.world); c.ball = L[(L.indexOf(c.ball) + 1) % L.length]; c.pinB = true; c.safety = false; return changed(); }
      case 'callPocket': { const c = S.call; if (!c) return; tutDone('call'); c.pocket = ((c.pocket == null ? -1 : c.pocket) + 1) % 6; c.pinP = true; c.safety = false; return changed(); }
      case 'callSafe': if (S.call) { tutDone('call'); S.call.safety = !S.call.safety; changed(); } return;
      case 'decide': UI.alt(''); return S.decideGo(arg);
      case 'pause': return pause();
    }
  }
  const SHOPKIND = k => k;
  // Bế tắc (g.canRerack: nhiều lượt liền không ai ăn được bi): hai bên đồng ý thì xếp lại, ván không tính.
  const canRerack = () => !!(S.g && S.g.canRerack && S.g.rerackStalemate && ['aim', 'hand'].includes(S.phase) && !isAI() && !S.replay);
  async function askRerack() {
    const g = S.g, tk = S.token, foe = g.players[1 - g.turn];
    if (foe.ai != null) { let ok = false; try { ok = B.AI.agreeRerack(S.world, g); } catch (e) { console.warn(e); } if (!ok) return UI.status(foe.name + ' chưa đồng ý xếp lại, muốn đánh tiếp.', '', 3500); }
    else { const c = await UI.dialog({ title: 'Cả hai đồng ý?', html: `<p>Xếp lại bi, ván này không tính, ${UI.esc(g.players[g.breaker].name)} phá lại. Cần cả ${UI.esc(g.players[0].name)} và ${UI.esc(g.players[1].name)} đồng ý.</p>`, esc: 'no', buttons: [{ id: 'no', label: 'Đánh tiếp', kind: 'pri' }, { id: 'yes', label: 'Đồng ý, xếp lại' }] }); if (tk !== S.token || c !== 'yes') return; }
    const o = g.rerackStalemate(S.world); if (!o) return; S.token++; S.last = S.mine = S.before = null; S.stats.run = [0, 0]; scene.setHand({ visible: false }); scene.clearTrail(); scene.markPocket(null); UI.alt(''); S.aim.dir = 0; nextTurn(); UI.status(o.message, '', 6000);
  }
  async function pause() {
    if (S.paused || S.screen !== 'game') return; peek(false); letGo(); S.paused = true; try { B.Audio.roll(0); } catch (e) { /* */ } const tk = S.token;
    const note = slot() && UI.noSave ? 'Trình duyệt này không lưu được trận. Rời bàn rồi vẫn đánh tiếp được, miễn là chưa đóng trang.' : S.mode === 'tour' ? 'Rời bàn giữa trận: trận được lưu ở cú gần nhất, vào Giải đấu để đánh tiếp.' : S.mode === 'quick' ? 'Rời bàn giữa trận: trận được lưu, bấm Chơi tiếp ở menu để quay lại.' : UI.noSave ? 'Trình duyệt này không lưu được: sao đạt được sẽ mất khi đóng trang.' : 'Sao đã đạt luôn được giữ lại.';
    const re = canRerack(), r = await UI.dialog({ title: 'Tạm dừng', html: `<p class="mute">${note}${re ? ' Ván đang bế tắc: hai bên có thể đồng ý xếp lại bi.' : ''}</p>` + UI.pauseHtml({ assist: S.assist, volume: profile.settings.volume }), esc: 'go', buttons: [{ id: 'go', label: 'Đánh tiếp', kind: 'pri' }, ...(re ? [{ id: 'rerack', label: 'Xếp lại ván' }] : []), { id: 'exit', label: S.lesson ? 'Về bài học' : S.mode === 'drill' || S.mode === 'free' ? 'Về danh sách bài' : 'Rời bàn' }] });
    S.paused = false; if (tk !== S.token) return; if (r === 'rerack') return askRerack();
    if (r === 'exit') { if (slot()) { const c = await UI.dialog({ title: 'Rời bàn?', html: `<p>${UI.noSave ? 'Trận chỉ được giữ tới khi đóng trang, vì trình duyệt này không cho lưu.' : S.mode === 'tour' ? 'Trận giải đang dở được lưu nguyên thế bi và tỉ số ở đầu cú gần nhất. Khi quay lại, bạn đánh tiếp từ đó.' : 'Trận được lưu nguyên thế bi và tỉ số để chơi tiếp sau.'}</p>`, esc: 'no', buttons: [{ id: 'no', label: 'Ở lại', kind: 'pri' }, { id: 'yes', label: UI.noSave ? 'Rời bàn' : 'Lưu và rời bàn' }] }); if (tk !== S.token) return; if (c !== 'yes') return; toMenu(S.mode === 'tour' ? 'tour' : null); } else if (S.lesson) openLesson(S.lesson.id); else toMenu('practice'); }
  }
  function pick(k, v) {
    if (sync()) return;
    const s = profile.settings;
    if (k === 'rpT') return seekReplay(v / 1000); if (k === 'rpRate') { if (S.replay) S.replay.rate = +v; return; }
    if (k.startsWith('t.')) return T.set(k.slice(2), v);
    if (k === 'elev') return S.phase === 'aim' && !S.replay && setElev(v * DEG);
    if (k === 'assistNow') { S.assist = v; if (S.cfg) S.cfg.assist = v; UI.setView(S.view, v); return changed(); }
    if (k === 'shopTab') { shopTab = v; return openPanel('shop'); }
    if (k === 'name') { profile.name = v.trim() || 'Bạn'; saveProfile(); return drawMenu(); }
    if (k[0] === 'f') { const f = s.free = freeCfg(); f[k.slice(2)] = v; saveProfile(); if (S.mode === 'free') { const b = packBalls(S.world); Object.assign(S.cfg, f); S.world = newWorld(S.cfg); unpackBalls(S.world, b); } return; }
    if (k[0] === 'q') { const n = k.slice(2); quick[n] = n === 'call' ? +v : n === 'raceTo' ? +v : v; if (n === 'game') quick.call = v === '9' ? 0 : 1; profile.settings.quick = quick; saveProfile(); if (n === 'game' || n === 'opp' || n === 'level') { UI.quick(quick); const b = document.querySelector(`[data-k="${k}"] [aria-checked=true]`); if (b) b.focus({ preventScroll: true }); } return; }
    if (k[0] === 's') { const n = k.slice(2); if (n === 'slowmo') s.slowPick = 1; s[n] = n === 'haptic' || n === 'slowmo' || n === 'ambience' || n === 'realHand' ? +v : v; saveProfile(); if (n === 'haptic' && +v) buzz(20); if (n === 'ambience') { initAudio(); try { B.Audio.ambience(!!+v); } catch (e) { /* */ } } if (n === 'volume') { initAudio(); try { B.Audio.setVolume(v); } catch (e) { /* */ } } if (n === 'quality') setQuality(v); }
  }
  function setQuality(q) { if (scene.setQuality) return scene.setQuality(q); $('panel').querySelector('.body').insertAdjacentHTML('afterbegin', '<p id="qnote" style="padding:10px 0">Mức đồ hoạ mới có hiệu lực khi tải lại trang.</p>'); }

  function setProfile(p) {
    profile = S.profile = p; p.settings = Object.assign({}, DEF_SET, p.settings); if (!p.settings.slowPick) p.settings.slowmo = 0; /* bản cũ lưu sẵn mức mặc định là bật */ if (p.settings.tut == null) p.settings.tut = p.xp > 0 ? 'off' : {}; { const q = p.settings.plan || {}, f = (v, d) => v >= .02 && v <= 1 ? +v : d; S.plan = { play: f(q.play, .4), brk: f(q.brk, 1) }; } p.drills = p.drills || {}; p.achievements = p.achievements || {};
    quick = Object.assign({ game: '8', opp: 'ai', level: B.AI.LEVELS[Math.min(1, B.AI.LEVELS.length - 1)].id, name2: 'Người 2', raceTo: 3, size: '9ft', pocket: 'standard', cloth: 'fast', rail: 'std', breakRule: 'winner', call: 1, assist: p.settings.assist }, p.settings.quick);
    if (!B.AI.LEVELS.some(l => l.id === quick.level)) quick.level = B.AI.LEVELS[0].id;
  }

  // ---------- khởi động ----------
  function start(data) {
    data = data || {}; canvas = $('cv');
    for (const k of KEYS()) known[k] = read(k);
    if (data.profile && data.sig != null && known[B.Career.KEY] && sig(known[B.Career.KEY]) !== data.sig) data = { panel: data.panel }; // tab khác đã lưu bản mới hơn ảnh chụp này
    S.free = parse(known[FREE]); if (data.free) S.free = data.free;
    let p; try { p = B.Career.load(); } catch (e) { /* */ } p = data.profile || p || B.Career.fresh(); setProfile(p); S.saves = goodSaves(data.saves || parse(known[KEY]));
    if (known[B.Career.KEY] && !data.profile) UI.noSave = !(put('bida3d_probe', '1') && put('bida3d_probe', null)); else saveProfile(); // chỉ mở trang thì không ghi gì, khỏi làm phiền tab đang đánh
    let gl = false; try { const t = document.createElement('canvas'), x = t.getContext('webgl2') || t.getContext('webgl'); gl = !!x; const l = x && x.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { /* */ }
    if (!gl) return UI.fatal('Trình duyệt chưa bật WebGL', 'Bida 3D cần WebGL để vẽ bàn. Hãy bật tăng tốc phần cứng trong cài đặt trình duyệt, hoặc mở trang bằng Chrome, Edge, Firefox hay Safari bản mới.');
    S.table = B.Table.make({});
    try { scene = B.Scene.create(canvas, { table: S.table, quality: profile.settings.quality }); } catch (e) { console.error(e); return UI.fatal('Không dựng được bàn 3D', 'Card đồ hoạ không tạo được cảnh. Hãy đóng bớt thẻ đang mở rồi tải lại trang.'); }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); UI.status('Mất kết nối với card đồ hoạ. Hãy tải lại trang' + (UI.noSave ? '.' : ', ván đang chơi đã được lưu.'), 'foul'); });
    canvas.addEventListener('webglcontextrestored', () => { changed(); UI.status('Đã nối lại với card đồ hoạ.', 'good', 4000); });
    UI.init({ act, pick, sound, spin: setSpin, fine: d => { S.fineT = performance.now(); turnAim(d * .00012); }, statusDone: () => { if (S.phase && S.phase.startsWith('ai-') && S.waitTxt) UI.status(S.waitTxt); },
      spinNow: () => S.aim, myName: () => human(), power: (k, v) => { if (k === 'start') { initAudio(); return S.phase === 'aim' && !S.paused && !S.replay; } if (S.phase !== 'aim' || S.paused || S.replay) return; if (k === 'plan') setPower(v); else if (k === 'step') setPower((Math.round(S.aim.power * 100) + v) / 100); else if (k === 'move') setDrag(v); else if (k === 'cancel') setDrag(null); else if (v > .03) { setPower(v); shoot(v); } else setDrag(null); } });
    if (data.lesson) { const q = data.lesson; T.cur = T.get(q.cur) ? q.cur : null; T.from = q.from && S.saves[q.from] ? q.from : null; for (const l of T.LESSONS) if (q.vals && q.vals[l.id]) T.vals[l.id] = T.fit(l, q.vals[l.id]); }
    window.addEventListener('storage', e => { if (e.key === null || KEYS().includes(e.key)) sync(); }); window.addEventListener('pageshow', () => sync()); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    bindInput(); toMenu(data.live ? null : data.panel);
    if (data.live) { const L = data.live; if (L.mode === 'free') { const id = data.lesson && T.get(data.lesson.on) && data.lesson.on; if (id) tryLesson(id); if (!id) startFree(Object.assign({ lay: S.free && S.free.lay }, L)); else unpackBalls(S.world, L.balls); } else if (L.mode === 'drill' && B.Drills.LIST.some(d => d.id === L.drill)) startDrill(L.drill); else if (L.g) startMatch(L.mode, L.cfg, L); if (S.screen === 'game') reaim(L); }
    requestAnimationFrame(frame);
    try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(snapshot); } catch (e) { /* */ }
  }
  window.__bida = { S, act, shoot, setPower, speedOf, powerOf, nextTurn, namePockets, analyse: analyseFull, pairs, peek, encodeTable, decodeTable, encodeProfile, decodeProfile, sig, letGo, hud: () => hud(), aiPace, planAI, PACE, personaOf, RL, stepLaps, lapWorld, shake, handSd, realStart, realMove, makeShot: p => makeShot(speedOf(p), 1), tapBall: id => { const b = S.world.getBall(id).pos, v = scene.project(b.x, b.y, b.z), c = canvas.getBoundingClientRect(); tap(v.x + c.left, v.y + c.top); }, setSpin, setElev, snapshot, sync, get scene() { return scene; }, get world() { return S.world; }, get g() { return S.g; }, get profile() { return profile; }, get fps() { return fps; }, live, changed, saveProfile };
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start); else start(window.claude && window.claude.hot && window.claude.hot.data || {});
})(globalThis.Bida = globalThis.Bida || {});
