# Bida 3D: hợp đồng giữa các module

Game bida pool (8, 9, 10 bi) chạy trên trình duyệt, three.js r160 UMD (`vendor/three.min.js`, global `THREE`).
Mọi chữ hiển thị: tiếng Việt có dấu. Mục tiêu số 1: vật lý giống đời thật nhất.

## Quy ước chung
- Script thường (KHÔNG ES module, không bundler, không minify), mỗi file: `(function (B) { 'use strict'; ... })(globalThis.Bida = globalThis.Bida || {});`
- Thứ tự nạp: three, table, physics, rules, ai, drills, career, audio, scene, theory, ui, main.
- `table, physics, rules, ai, drills, career` phải chạy được trong Node (không đụng DOM/THREE lúc nạp; localStorage phải try/catch).
- SI: mét, giây, kg, radian. Trục như three.js: x dọc bàn, y lên, z ngang bàn. Mặt nỉ y=0. Bi nằm ở y=R. Phá bi từ -x sang +x.
- Góc hướng `dir`: vector (cos dir, 0, sin dir). "Bên phải người đánh" = (-sin dir, 0, cos dir) (= dir × up).
- `js/table.js` đã xong, là nguồn hình học DUY NHẤT; đọc nó. Chỉ điều phối sửa nó. Mỗi agent chỉ sửa file của mình; thấy lỗi ở file khác thì báo lại.
- Bi: id 0 = bi cái, 1..15 = số bi.
- Không gọi mạng, trừ phông chữ Google Fonts (Barlow Condensed, Be Vietnam Pro) nạp bằng `<link>` trong index.html; luôn có phông hệ thống dự phòng trong `--head`, `--body` nên bị chặn mạng vẫn chơi được. Không dùng alert/confirm/prompt, không download, không ảnh/âm thanh ngoài (texture vẽ bằng canvas, âm tổng hợp WebAudio).
- Trang chạy trong iframe sandbox: pointer lock/fullscreen/audio chỉ gọi trong click và phải bắt lỗi. localStorage có thể ném lỗi.

## physics.js → `B.Physics`
```
B.Physics.DEFAULTS                       // mọi hằng số (ma sát, hệ số nảy...), có chú thích nguồn
B.Physics.CLOTHS = { fast|medium|slow: {name, muSlide, muRoll, muSpin} }
world = B.Physics.createWorld({ table, cloth:'fast', params? })
world.table, world.time, world.balls     // mảng ball
ball = { id, pos:{x,y,z}, vel:{x,y,z}, w:{x,y,z}, q:{x,y,z,w}, state, pocket }
   state: 'rest'|'slide'|'roll'|'spin'|'air'|'fall'|'pocketed'|'off'   (pocketed/off = ngoài cuộc; pocket = id lỗ)
   w: vận tốc góc (rad/s, hệ thế giới); q: hướng để vẽ, tích phân từ w
world.setBalls([{id,x,z}])               // thay toàn bộ, tất cả đứng yên, q tuỳ ý xác định
world.placeBall(id,x,z)                  // đặt lại / hồi sinh 1 bi
world.canPlace(id,x,z) -> bool           // trong mặt bàn và không chồng bi khác
world.getBall(id)
world.strike(shot) -> { miscue, ballSpeed, squirt }   // đánh bi cái, phát event 'cue'
   shot = { dir, elev, speed, a, b, cue?, chalk?, seed? }
     elev: độ nâng cán cơ (rad, 0..~1.45); speed: tốc độ đầu cơ (m/s, 0..~13)
     a: lệch ngang theo đơn vị R (+ = áp phê phải), b: lệch dọc (+ = trên/cule, - = dưới/trô); |(a,b)| <= 0.6, thật ra ~0.55 là trượt cơ
     cue = { mass, squirt, tipFriction, eff }  // xem career.js; chalk 0..1
world.step(dt)                           // tiến dt giây thật; bên trong tự chia bước con, bắt đúng thời điểm va chạm; tất định
world.isMoving(); world.drainEvents() -> [event]; world.events // tích luỹ tới khi drain
  // sự kiện 'ball' đầu tiên của bi cái sau mỗi strike có thêm reachX: x lớn nhất của tâm bi cái từ lúc đánh tới lúc chạm (luật vạch)
world.clone()                            // độc lập, không chép event
world.simulate(maxT=20, opts?) -> events // chạy nhanh tới khi đứng yên (cho AI): mục tiêu < 15 ms/cú thường
world.predict(shot, opts?) -> { cue:[{x,z}..], hit:null|{ballId, x, z /*bi ma*/, cut}, obj:[{x,z}..], cueAfter:[{x,z}..] , cushionFirst }
   // đường ngắm, tính bằng chính mô phỏng thật (kể cả squirt, swerve, massé, throw), polyline thưa; < 4 ms
```
Event: `{ t, type, ... }`
- `cue` {speed, miscue, a, b, x, y, z}; `ball` {a, b (id), v (tốc độ pháp tuyến tiếp cận), x, y, z}
- `cushion` {ball, cushion, kind:'rail'|'jaw', v, x, z}; `pocket` {ball, pocket, v}; `bounce` {ball, v} (nảy trên mặt đá); `off` {ball}; `rim` {ball,v} (chạm thành lỗ)

Yêu cầu vật lý: trượt → lăn → đứng tính giải tích; xoáy đứng tắt dần riêng; swerve/massé từ vector xoáy đầy đủ 3D; nhảy bi (jump) có trọng lực và nảy mặt đá;
va chạm bi–bi có đàn hồi + ma sát Coulomb phụ thuộc tốc độ trượt (throw do cắt, throw do áp phê, truyền xoáy), đúng cả khi cụm bi dính nhau (rack);
băng theo mô hình Mathavan 2010 (hoặc Han 2005) với mũi băng cao hơn tâm bi, áp phê thuận/nghịch đổi góc và tốc độ;
đầu cơ: động lượng, squirt, trượt cơ (miscue), giới hạn lơ; hàm lỗ có rung (rattle), bi rơi khi tâm qua mép hố.

## rules.js → `B.Rules`
```
B.Rules.GAMES = { '8': {name, balls:[ids], ...}, '9':..., '10':... }
B.Rules.rack(game, table, rng) -> [{id,x,z}]    // gồm cả bi cái; bi khít nhau có khe hở ngẫu nhiên siêu nhỏ (0..0.05 mm)
g = B.Rules.create(game, { players:[{name, ai:null|levelId},{...}] , raceTo, breakRule:'winner'|'alternate', callShot:bool, breaker:0|1 })
g.game, g.players, g.score:[n,n], g.raceTo, g.turn (0|1), g.rackNo, g.phase:
   'break'|'play'|'pushDecision'|'breakDecision'|'rackOver'|'matchOver'
g.groups: [null|'solid'|'stripe', ...] ; g.fouls:[n,n] (lỗi liên tiếp; 9/10 bi 3 lỗi thua ván)
g.ballInHand: null|'kitchen'|'anywhere'
g.canPushOut ; g.needsCall ; g.winner (ván), g.matchWinner
g.legalTargets(world) -> [ids]              // bi được chạm đầu tiên
g.callable(world) -> [ids]                  // bi được chỉ định ăn
g.evaluate(world, events, { call:{ball,pocket,safety}|null, pushOut }) -> outcome     // gọi khi bi dừng hết; tự cập nhật g
outcome = { foul:null|{code,text}, potted:[ids], wrongPotted:[ids], cueScratch, spot:[ids cần đặt lại],
            continues, turn, message, rackOver, rackWinner, matchOver, matchWinner, decision:null|{type, options:[{id,label}]}, stats:{...} }
g.decide(world, optionId) -> outcome        // nhận push-out / phá lại / nhận bàn...
g.nextRack()                                // sang ván mới, phase 'break'
g.spotPosition(world, id) -> {x,z}          // vị trí đặt lại trên chấm chân bàn
g.serialize() / B.Rules.restore(obj)
```
Luật theo WPA: 9 bi (chạm bi nhỏ nhất trước, push-out sau phá, 3 lỗi, 9 rơi hợp lệ là thắng, 9 rơi khi lỗi đặt lại), 8 bi (bàn mở, chia nhóm sau phá, gọi lỗ, 8 rơi sai/khi lỗi là thua, 8 rơi lúc phá thì chọn), 10 bi (gọi bi + lỗ, 10 rơi lúc phá đặt lại). Phá: ≥4 bi chạm băng hoặc có bi rơi. Sau chạm phải có bi chạm băng hoặc rơi. Bi cái rơi / bi văng bàn = lỗi, bi cái trên tay.

## ai.js → `B.AI`
```
B.AI.LEVELS = [ {id, name, aimErr, powErr, spinErr, lookahead, ...} ]   // ≥6 bậc, từ tập tễnh tới vô địch
B.AI.think(world, g, levelId, { rng, onProgress, persona? }) -> Promise<{ shot, call, pushOut, placeCue:null|{x,z}, desc, ease }>   // chia nhỏ việc, không khoá khung hình > 10 ms
B.AI.decide(world, g, levelId) -> optionId
B.AI.persona(name) -> {waggles 2..6, pace 0.8..1.25, breakSide ±1, chalk 0..1, bold -1..1}   // đóng băng, tất định theo tên
```
AI chỉ lấy cú tốt nhất qua mô phỏng thật (bi ma + bù throw + vị trí cú sau), biết băng/an toàn/kick, rồi thêm sai số theo trình.
- `ease` (0..1): xác suất thành công ước tính, để giao diện định thời gian nghĩ. Ăn/bank/combo: tỉ lệ ăn; thủ 0,3–0,7; kick 0–0,4; phá 0,6; đẩy bi 0,5; cú dự phòng 0,3.
- `persona`: `bold` chỉ nghiêng nhẹ giữa tấn công và thủ; `breakSide` và `pace` chọn chỗ phá quen; `waggles`, `chalk` chỉ cho giao diện. Không truyền thì `bold = 0`, chỗ phá lấy theo tên người chơi trong `g.players`.
- Chỗ phá: mỗi người giữ một chỗ suốt trận, ba lần phá liền không có bi rơi mới đổi. Trí nhớ gắn với đối tượng `g`, nên phải dùng cùng một `g` cho cả trận; sau khi `restore` thì về lại chỗ quen.

## drills.js → `B.Drills`
`B.Drills.LIST = [{ id, group:'Cule'|'Trô'|'Áp phê'|..., name, desc, tip, table?, balls:[{id,x,z}] hoặc setup(table)->balls, suggest:shot|null, target?:{x,z,r}, check(world, events)->{ok, stars 0..3, text} }]`
≥16 bài: stun, cule ngắn/dài, trô ngắn/dài, áp phê thuận/nghịch ra băng, 1/2/3 băng, kick, bank, massé, jump, combo, phá bi, vị trí. Mỗi `suggest` phải được kiểm thử là đạt với physics thật.

## career.js → `B.Career`
```
B.Career.CUES = [{ id, name, price, level, desc, mass, squirt, tipFriction, eff, maxSpeed, look:{shaft,forearm,wrap,butt,ring,tip} , kind:'play'|'break'|'jump' }]   // ≥8
B.Career.CLOTHS / TABLES (mẫu nỉ, gỗ mua được: {id,name,price,cloth:'#hex',wood:'#hex'})
B.Career.TOURNAMENTS = [{ id, name, game, raceTo, size, tableSize, pocket, cloth, entry, prizes:[...], xp, reqLevel, field:[tên đối thủ+level], desc }]  // ≥7
p = B.Career.load() ; B.Career.save(p) ; B.Career.fresh()
p = { v:1, name, coins, xp, cues:[id], cue:id, breakCue, themes, theme, stats:{...}, drills:{id:stars}, achievements:{id:ts}, tour:null|{...}, settings:{} }
B.Career.levelOf(xp) -> {level, into, need, title}
B.Career.rewardShot(p, outcome, ctx) -> [{label, coins, xp}]        // thưởng nhỏ theo cú: cắt khó, băng, combo, xoáy...
B.Career.rewardMatch(p, g, stats) -> {...} ; B.Career.ACHIEVEMENTS, checkAchievements(p) -> [mới]
B.Career.buy(p, kind, id) -> {ok, text}; B.Career.equip(p, kind, id)
T: B.Career.startTournament(p, id) ; B.Career.currentMatch(p) -> {opponent:{name,level}, round, roundName, cfg} | null
   B.Career.reportMatch(p, won, score) -> { roundWon, champion, eliminated, prize, bracket }   // tự mô phỏng các trận khác
   B.Career.bracket(p) -> [[{a,b,sa,sb,winner,me}],...]
```

## audio.js → `B.Audio`
`init()` (trong click), `setVolume(0..1)`, `play(event)` nhận event vật lý, `ui(name)` ('click','win','lose','coin','foul'), `roll(speedTổng)` tiếng lăn liên tục.

## scene.js → `B.Scene`
```
s = B.Scene.create(canvas, { table, quality:'low'|'medium'|'high' })
s.setTable(table, theme) ; s.setTheme({cloth,wood})
s.syncBalls(world, alpha?)                 // vị trí + quaternion; ẩn pocketed/off; bi rơi nhìn thấy rơi vào lỗ
s.setCue(look) ; s.updateCue({ visible, x, y, z, dir, elev, a, b, pull })   // pull: mét kéo cơ về sau (âm = xuyên qua)
s.updateAim(predict|null, {show:'full'|'short'|'none'})   // đường ngắm, bi ma
s.setTarget({x,z,r}|null) ; s.highlight([ids]) ; s.markPocket(id|null, hoverId?)  ; s.setHand({visible, ok, x,z}) // bi trên tay
s.setTrail(on) ; s.clearTrail()                   // vệt chạy bi cái cho luyện tập (nhặt điểm trong syncBalls)
s.camera.setMode('fp'|'tp'|'top'|'free')       // góc nhìn thứ nhất / thứ ba / trên cao / tự do
s.camera.update(dt, { cue:{x,y,z}, dir, elev, aiming, moving, focus }) // có làm mượt
s.camera.orbit(dx,dy) ; s.camera.zoom(d)
s.pick(clientX,clientY) -> { ball:id|null, pocket:id|null, point:{x,z}|null }
s.resize() ; s.render() ; s.stats
```
Đẹp như phòng bida thật: đèn bàn thả trên cao, nỉ có vân, băng cao su bọc nỉ, gỗ véc-ni, chấm kim cương, miệng lỗ da/nhựa đen, bi phenolic bóng có phản chiếu, bi sọc và số đúng màu, bi cái có chấm đỏ để thấy xoáy, sàn, tường tối.

## theory.js → `B.Theory` (mục Vật lý)
`LESSONS` = 8 bài `{ id, name, q, ctl:[thanh trượt ≤ 2], opt?, model(v, env), draw, text, tip, eq, sym(env), seen }`. `model(id, v, env)` chạy được trong Node, mọi đường đi và số đo lấy từ B.Physics; trả `{ F: khung hình, T, nums:[{label, game, ideal}], say, go:{balls, shot, p} }`. `setHost(() => ({cloth, params, cue, speedOf}))` do main.js đưa vào để khớp Bàn tự do. Không ghi cứng hằng số vật lý ở file này.

## ui.js + main.js + index.html + css/style.css
`B.UI`: DOM (menu, HUD, bảng chọn điểm chạm trên bi cái, thanh lực, độ nâng cơ, bảng điểm, cửa hàng, nhánh đấu, luyện tập, cài đặt, hộp thoại). `main.js`: vòng lặp game, input, trạng thái, nối tất cả.
