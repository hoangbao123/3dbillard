// Sự nghiệp: xu, kinh nghiệm, cửa hàng cơ/nỉ/gỗ, giải đấu, thành tựu, thống kê. Thuần dữ liệu, chạy được trong Node.
(function (B) {
  'use strict';
  const KEY = 'bida.career.v1';

  // ---- Cơ ----
  // mass: khối lượng cơ (kg). Nặng: bi đi mạnh hơn ở cùng tốc độ tay nhưng vung chậm hơn (maxSpeed thấp).
  // squirt: góc (độ) bi cái lệch khỏi hướng cơ khi đánh áp phê 0.5R; cơ thường khoảng 2,5, cơ ít lệch khoảng 1,8 (thấp nhất từng đo 0,5–1).
  // tipFriction: độ bám đầu cơ (ma sát đầu cơ–bi), cao thì đánh xoáy xa tâm ít trượt cơ.
  // eff: hiệu suất truyền lực của đầu cơ (hệ số nảy đầu cơ–bi), đầu cứng cao hơn đầu mềm.
  // maxSpeed: tốc độ đầu cơ lớn nhất (m/s). Đổi ra bi cái: cơ thường 9–10,5 m/s, cơ phá 12–13 m/s (28 mph, cỡ cú phá mạnh nhất ngoài đời).
  // chalkUse: tốc độ mòn lơ so với cơ chuẩn (nhân vào lượng lơ mất sau mỗi cú).
  const look = (shaft, forearm, wrap, butt, ring, tip) => ({ shaft, forearm, wrap, butt, ring, tip });
  const CUES = [
    { id: 'quan', name: 'Cơ quán', price: 0, level: 1, kind: 'play', mass: 0.540, squirt: 2.9, tipFriction: 0.52, eff: 0.72, maxSpeed: 6.8, chalkUse: 1.5,
      desc: 'Cơ treo giá ở quán, đầu cơ chai, mau mất lơ. Đánh giữa bi thì ổn, đánh áp phê là bi lệch thấy rõ.', look: look('#e3c48e', '#7a4a24', '#2b2b2b', '#5b3216', '#d8d2c0', '#5d86b0') },
    { id: 'phong', name: 'Phong Lan Trắng', price: 450, level: 1, kind: 'play', mass: 0.535, squirt: 2.5, tipFriction: 0.60, eff: 0.76, maxSpeed: 7.0, chalkUse: 1.0,
      desc: 'Ngọn gỗ phong thẳng, đầu da mới bám lơ tốt. Bước nâng cấp đầu tiên đáng tiền.', look: look('#f0dcae', '#a8713c', '#3a2b22', '#8a5528', '#e8e4d8', '#3f6d9c') },
    { id: 'mem', name: 'Mộc Miên Đầu Mềm', price: 1200, level: 3, kind: 'play', mass: 0.525, squirt: 2.4, tipFriction: 0.80, eff: 0.70, maxSpeed: 7.0, chalkUse: 0.6,
      desc: 'Đầu da mềm bám và giữ lơ rất lâu: trô, cule sát mép ít trượt cơ. Đổi lại lực đi yếu hơn.', look: look('#ecd7a8', '#7d2e2e', '#e6e0d2', '#4f1b1b', '#d9b45a', '#7a4d9c') },
    { id: 'nang', name: 'Lim Già 21', price: 1600, level: 4, kind: 'play', mass: 0.595, squirt: 2.6, tipFriction: 0.62, eff: 0.77, maxSpeed: 7.0, chalkUse: 1.0,
      desc: 'Cơ nặng, cùng một nhịp tay bi đi mạnh hơn, hợp người đánh êm. Vẫn lệch áp phê như cơ gỗ thường.', look: look('#e6cf9c', '#3b2417', '#1c1c1c', '#24140c', '#c9c1ad', '#37618f') },
    { id: 'ghep', name: 'Sáu Mảnh Tây Sơn', price: 3200, level: 6, kind: 'play', mass: 0.540, squirt: 2.0, tipFriction: 0.69, eff: 0.78, maxSpeed: 7.3, chalkUse: 0.8,
      desc: 'Ngọn ghép sáu mảnh rỗng đầu, đánh áp phê bi cái lệch ít hơn cơ gỗ. Cân bằng mọi mặt.', look: look('#f2e2ba', '#1f3a5f', '#d8d3c6', '#152741', '#cfd6dc', '#2f7f77') },
    { id: 'carbon', name: 'Hắc Long Carbon', price: 7500, level: 9, kind: 'play', mass: 0.530, squirt: 1.8, tipFriction: 0.74, eff: 0.80, maxSpeed: 7.6, chalkUse: 0.8,
      desc: 'Ngọn sợi carbon nhẹ đầu: áp phê vẫn phải bù, nhưng ít hơn cơ quán hơn một phần ba. Lực tối đa cao, đầu cơ bám.', look: look('#1d1f22', '#2a2d31', '#111214', '#15171a', '#b5232b', '#2b6fb0') },
    { id: 'rong', name: 'Thanh Long Thượng Hạng', price: 16000, level: 13, kind: 'play', mass: 0.545, squirt: 1.6, tipFriction: 0.80, eff: 0.81, maxSpeed: 7.6, chalkUse: 0.5,
      desc: 'Ngọn carbon ít lệch nhất cửa hàng, đầu da ghép lớp chọn tay bám và giữ lơ lâu nhất, lực vẫn mạnh. Cây cơ của nhà vô địch.', look: look('#202428', '#0f4c46', '#e9e2cf', '#0a332f', '#d8b04a', '#2b6fb0') },
    { id: 'phacung', name: 'Búa Tạ (cơ phá)', price: 900, level: 2, kind: 'break', mass: 0.565, squirt: 2.7, tipFriction: 0.46, eff: 0.86, maxSpeed: 8.4, chalkUse: 1.3,
      desc: 'Đầu phenolic cứng, truyền lực rất tốt để phá bi. Trơn, đừng dùng để đánh xoáy.', look: look('#dcc089', '#2d2d2d', '#8c1f1f', '#1a1a1a', '#c0c0c0', '#d9cfb4') },
    { id: 'phacarbon', name: 'Sấm Đêm Carbon (cơ phá)', price: 6000, level: 8, kind: 'break', mass: 0.530, squirt: 1.8, tipFriction: 0.50, eff: 0.88, maxSpeed: 9.1, chalkUse: 1.2,
      desc: 'Nhẹ và cứng, vung nhanh nhất cửa hàng. Phá tung bàn, lỡ lệch tâm thì chệch hướng ít hơn đầu gỗ.', look: look('#17191c', '#3d1f66', '#121212', '#241040', '#a9b4c4', '#e8dfc8') },
    { id: 'nhay', name: 'Châu Chấu (cơ nhảy)', price: 700, level: 3, kind: 'jump', mass: 0.250, squirt: 2.2, tipFriction: 0.50, eff: 0.87, maxSpeed: 9.0, chalkUse: 1.2,
      desc: 'Cơ ngắn, rất nhẹ, đầu cứng: bật lên kịp trước khi bi nảy nên nhảy dễ. Đánh thường thì yếu. Nên nâng cơ từ 40 độ.', look: look('#e8d3a0', '#2f6b33', '#2f6b33', '#1f4722', '#d6d6d6', '#d9cfb4') }
  ];

  // Số thật của cây cơ cho cửa hàng, tính bằng đúng công thức vật lý trong physics.js (strike, miscueLimit).
  const vn = (v, d) => v.toFixed(d).replace('.', ',');
  const ballSpeed = c => c.maxSpeed * (1 + c.eff) / (1 + B.Table.MASS / c.mass);
  function cueFacts(cue) {
    const c = typeof cue === 'string' ? cueOf(cue) : cue, v = ballSpeed(c), safe = k => Math.round(100 * B.Physics.safeOffset(c, k));
    return [
      { label: 'Lệch áp phê ở nửa bán kính', value: vn(c.squirt, 1) + '° (' + vn(100 * Math.tan(c.squirt * Math.PI / 180), 1) + ' cm mỗi mét)' },
      { label: 'Vùng xoáy an toàn, đủ lơ', value: safe(1) + '% bán kính' },
      { label: 'Vùng xoáy an toàn, cạn lơ', value: safe(0) + '% bán kính' },
      { label: 'Tốc độ bi tối đa', value: vn(v, 1) + ' m/s (' + Math.round(v * 3.6) + ' km/h)' },
      { label: 'Mòn lơ', value: vn(c.chalkUse, 1) + ' lần cơ chuẩn' },
      { label: 'Khối lượng', value: Math.round(c.mass * 1000) + ' g' }
    ];
  }

  const CLOTHS = [
    { id: 'xanhla', name: 'Xanh lá cổ điển', price: 0, cloth: '#1b6b45' },
    { id: 'xanhgiai', name: 'Xanh dương thi đấu', price: 0, cloth: '#1f6fa8' },
    { id: 'xanhdem', name: 'Xanh đêm', price: 500, cloth: '#1c3557' },
    { id: 'doruou', name: 'Đỏ rượu', price: 700, cloth: '#7a1f2b' },
    { id: 'xamkhoi', name: 'Xám khói', price: 900, cloth: '#565d63' },
    { id: 'lamngoc', name: 'Lam ngọc', price: 1200, cloth: '#12807d' },
    { id: 'tim', name: 'Tím hoàng hôn', price: 1500, cloth: '#533a73' },
    { id: 'camdat', name: 'Cam đất', price: 1800, cloth: '#a4572a' }
  ];
  const TABLES = [
    { id: 'oc', name: 'Gỗ óc chó', price: 0, wood: '#5a3825' },
    { id: 'soi', name: 'Gỗ sồi sáng', price: 600, wood: '#a87845' },
    { id: 'gu', name: 'Gỗ gụ đỏ', price: 1000, wood: '#6b2a1c' },
    { id: 'mun', name: 'Gỗ mun', price: 1800, wood: '#241b17' },
    { id: 'trang', name: 'Sơn trắng ngà', price: 2400, wood: '#d9d2c4' },
    { id: 'thep', name: 'Xám thép hiện đại', price: 3000, wood: '#4b5157' }
  ];

  // ---- Giải đấu ---- prizes[i] = tiền thưởng khi thắng vòng i (cộng dồn qua các vòng)
  const f = (level, ...names) => names.map(name => ({ name, level }));
  const TOURNAMENTS = [
    { id: 'hem8', name: 'Cúp Quán Hẻm Số Tám', won: 'đoạt Cúp Quán Hẻm Số Tám', tier: 'Quán xá', game: '8', raceTo: 2, size: 8, tableSize: '7ft', pocket: 'easy', cloth: 'slow', entry: 50, prizes: [60, 120, 300], xp: 150, reqLevel: 1,
      field: f('tap', 'Tí Lơ Xanh', 'Cu Bin Xóm Trọ', 'Chú Sáu Cà Phê', 'Hải Còi', 'Lành Bán Nước').concat(f('quan', 'Dũng Xe Ôm', 'Phát Sửa Khoá')),
      desc: 'Bàn nhỏ, nỉ cũ, lỗ rộng. Ai cũng vào được, nhất chầu cà phê và bao tiền.' },
    { id: 'bendo', name: 'Giải Phong Trào Phường Bến Đò', won: 'vô địch Giải Phong Trào Phường Bến Đò', tier: 'Quán xá', game: '9', raceTo: 3, size: 8, tableSize: '8ft', pocket: 'easy', cloth: 'medium', entry: 100, prizes: [120, 240, 600], xp: 250, reqLevel: 2,
      field: f('tap', 'Tư Lưới', 'Khoai Bến Cát').concat(f('quan', 'Bảy Đò Ngang', 'Quyền Tóc Xoăn', 'Lụa Chợ Chiều', 'Mẫn Tiệm Net'), f('kha', 'Út Chèo Nhanh')),
      desc: 'Chín bi nhanh gọn, nhớ luôn chạm bi nhỏ nhất trước.' },
    { id: 'dongvan', name: 'Cúp Mở Rộng Tỉnh Đồng Vân', won: 'đoạt Cúp Mở Rộng Tỉnh Đồng Vân', tier: 'Tỉnh', game: '8', raceTo: 3, size: 16, tableSize: '9ft', pocket: 'standard', cloth: 'medium', entry: 200, prizes: [200, 350, 600, 1400], xp: 450, reqLevel: 4,
      field: f('quan', 'Triệu Bá Lộc', 'Ngạn Thổ Cẩm', 'Kha Lò Rèn', 'Sử Hoài Đăng', 'Mạc Tử Khiêm', 'Vi Thảo Nguyên').concat(f('kha', 'Cầm Đại Ngàn', 'Tống Duy Mây', 'Lục Gia Bách', 'Hà Trầm Phong', 'Quách Tĩnh An'), f('tinh', 'Bế Lam Sơn', 'Ninh Cát Tường', 'Đèo Hải Vân'), f('kha', 'Phùng Chí Bền')),
      desc: 'Lên bàn chín phít tiêu chuẩn. Bắt đầu cần đánh thủ và đi vị trí.' },
    { id: 'duyenhai', name: 'Giải Các Câu Lạc Bộ Duyên Hải', won: 'vô địch Giải Các Câu Lạc Bộ Duyên Hải', tier: 'Tỉnh', game: '10', raceTo: 4, size: 8, tableSize: '9ft', pocket: 'standard', cloth: 'medium', entry: 350, prizes: [450, 800, 1800], xp: 600, reqLevel: 6,
      field: f('kha', 'Âu Dương Sóng', 'Lưu Hải Triều', 'Thạch Muối', 'Cát Vĩnh Hằng').concat(f('tinh', 'Đinh Neo', 'Thiều Buồm Trắng', 'Tạ Hải Đăng Khơi')),
      desc: 'Mười bi gọi lỗ: ăn may không được tính.' },
    { id: 'senvang', name: 'Giải Quốc Gia 9 Bi Cúp Sen Vàng', won: 'đoạt Cúp Sen Vàng', tier: 'Quốc gia', game: '9', raceTo: 5, size: 16, tableSize: '9ft', pocket: 'standard', cloth: 'fast', entry: 600, prizes: [600, 1000, 1800, 4000], xp: 1000, reqLevel: 8,
      field: f('kha', 'Bạch Khởi Minh', 'Tiêu Viễn Du', 'Khúc Thanh Tùng Lâm').concat(f('tinh', 'Nghiêm Trí Quả', 'Lã Bất Phàm', 'Doãn Kỳ Lân', 'Trà Giang Tuyết', 'Ứng Hoà Ca', 'Viên Mặc Tử'), f('quocgia', 'Hứa Chấn Vũ', 'Giáp Thiên Ân', 'Ông Ích Nhẫn', 'Đàm Bích Thuỷ Sương'), f('tinh', 'Kiều Lạc Dương', 'Mai Trúc Sinh')),
      desc: 'Nỉ nhanh, đối thủ biết dọn bàn. Phá tốt là một nửa chiến thắng.' },
    { id: 'trongdong', name: 'Giải Vô Địch Quốc Gia 8 Bi Trống Đồng', won: 'vô địch Giải Quốc Gia 8 Bi Trống Đồng', tier: 'Quốc gia', game: '8', raceTo: 5, size: 16, tableSize: '9ft', pocket: 'pro', cloth: 'fast', entry: 900, prizes: [900, 1500, 2600, 6000], xp: 1400, reqLevel: 10,
      field: f('tinh', 'Lộ Đăng Trình', 'Hầu Nghĩa Khí', 'Yên Mộc Lan', 'Ca Vĩnh Thuỵ', 'Chử Đồng Vọng', 'Văn Bỉnh Chúc').concat(f('quocgia', 'Tôn Thất Lữ Hành', 'Hứa Chấn Vũ', 'Thân Phục Hưng', 'Sầm Quang Diệu', 'Giáp Thiên Ân', 'Nhữ Đình Khoáng', 'Lại Thần Tốc'), f('pro', 'Vương Bất Bại', 'Đoàn Tuyệt Kỹ')),
      desc: 'Lỗ siết như thi đấu chuyên nghiệp, sai nửa phân là rung ra.' },
    { id: 'rongxanh', name: 'Đông Nam Á Mở Rộng Cúp Rồng Xanh', won: 'đoạt Cúp Rồng Xanh', tier: 'Quốc tế', game: '10', raceTo: 5, size: 16, tableSize: '9ft', pocket: 'pro', cloth: 'fast', entry: 1500, prizes: [1500, 2600, 4500, 10000], xp: 2000, reqLevel: 12,
      field: f('quocgia', 'Somrak Thunwela', 'Budiarno Lasmaya', 'Reynoso Dalangin', 'Khamvong Siphala', 'Hứa Chấn Vũ', 'Azlanir Hasbudi', 'Kyaw Zinmarat').concat(f('pro', 'Vương Bất Bại', 'Marivelo Tagumpay', 'Niran Phetchalad', 'Wirayudho Kencar', 'Đoàn Tuyệt Kỹ', 'Datu Salonggar', 'Chanvireak Pholsen'), f('vodich', 'Isagani Montalverde')),
      desc: 'Mười bi, bàn siết, đối thủ khắp khu vực.' },
    { id: 'phuongdong', name: 'Giải Quốc Tế Ngôi Sao Phương Đông', won: 'vô địch Giải Quốc Tế Ngôi Sao Phương Đông', tier: 'Quốc tế', game: '9', raceTo: 7, size: 16, tableSize: '9ft', pocket: 'pro', cloth: 'fast', entry: 2200, prizes: [2200, 3800, 6500, 15000], xp: 2800, reqLevel: 14,
      field: f('quocgia', 'Tadanori Kuzehira', 'Lars Vintergaard', 'Oleksan Brevchuk').concat(f('pro', 'Hae-song Mureon', 'Matteo Falcorossi', 'Jurgen Steinwalder', 'Qin Baoluo', 'Dariusz Wolnicki', 'Callum Harrowgate', 'Niran Phetchalad', 'Esteban Roquefuerte', 'Vương Bất Bại'), f('vodich', 'Isagani Montalverde', 'Shen Muyang', 'Tyrell Oakhaven')),
      desc: 'Chạm bảy ván, khán giả quốc tế. Một lỗi nhỏ có thể mất cả lượt cơ dài.' },
    { id: 'thienha', name: 'Vô Địch Thế Giới Cúp Thiên Hà', won: 'đoạt Cúp Thiên Hà', tier: 'Quốc tế', game: '10', raceTo: 7, size: 16, tableSize: '9ft', pocket: 'pro', cloth: 'fast', entry: 3500, prizes: [3500, 6000, 11000, 30000], xp: 5000, reqLevel: 17,
      field: f('pro', 'Matteo Falcorossi', 'Hae-song Mureon', 'Marivelo Tagumpay', 'Jurgen Steinwalder', 'Qin Baoluo', 'Callum Harrowgate', 'Dariusz Wolnicki', 'Vương Bất Bại').concat(f('vodich', 'Isagani Montalverde', 'Shen Muyang', 'Tyrell Oakhaven', 'Bjarne Solvheim', 'Akihito Tsurumaki', 'Luca Montefiero', 'Konstantin Vyrubov')),
      desc: 'Đỉnh cao nhất. Vô địch ở đây là thành huyền thoại.' }
  ];
  const RATING = { tap: 0, quan: 170, kha: 330, tinh: 480, quocgia: 620, pro: 750, vodich: 860 };
  const LEVEL_PAY = { tap: 15, quan: 25, kha: 40, tinh: 60, quocgia: 85, pro: 115, vodich: 150 };

  // ---- Cấp ----
  const TITLES = [[1, 'Tân binh'], [3, 'Dân quán'], [5, 'Tay cơ phường'], [7, 'Cao thủ huyện'], [9, 'Cao thủ tỉnh'], [12, 'Kiện tướng'], [15, 'Đại kiện tướng'], [18, 'Tay cơ thế giới'], [22, 'Huyền thoại'], [28, 'Kỳ nhân bàn nỉ'], [35, 'Bậc thầy khống chế'], [43, 'Đệ nhất danh thủ'], [52, 'Tông sư'], [62, 'Đại tông sư'], [75, 'Thần cơ'], [90, 'Bất tử trên nỉ xanh']];
  const needOf = l => 100 + 50 * (l - 1);
  function levelOf(xp) {
    let level = 1, into = Math.max(0, Math.floor(+xp || 0));
    while (level < 99 && into >= needOf(level)) { into -= needOf(level); level++; }
    let title = TITLES[0][1]; for (const t of TITLES) if (level >= t[0]) title = t[1];
    return { level, into, need: needOf(level), title };
  }

  const STATS = { shots: 0, attempts: 0, pots: 0, balls: 0, breaks: 0, breakPots: 0, bestRun: 0, racks: 0, racksWon: 0, matches: 0, matchesWon: 0,
    breakAndRuns: 0, runOuts: 0, goldens: 0, fouls: 0, safeties: 0, banks: 0, kicks: 0, combos: 0, jumps: 0, cuts: 0, spins: 0, streak: 0, bestStreak: 0,
    maxBreak: 0, tourPlayed: 0, tourWon: 0, earned: 0, spent: 0, beat: {} };

  function fresh() {
    return { v: 1, name: 'Bạn', coins: 300, xp: 0, cues: ['quan'], cue: 'quan', breakCue: 'quan', jumpCue: null, themes: ['xanhla', 'xanhgiai', 'oc'],
      theme: { clothId: 'xanhgiai', woodId: 'oc', cloth: '#1f6fa8', wood: '#5a3825' },
      stats: JSON.parse(JSON.stringify(STATS)), recent: [], drills: {}, achievements: {}, trophies: {}, tour: null, lastTour: null, settings: {} };
  }

  // ---- Lưu / đọc ----
  let memory = null;
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
  const cueOf = id => CUES.find(c => c.id === id) || null;
  const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;
  // Kiểm chặt nhánh đấu trong bản lưu: đúng số trận từng vòng, người thắng vòng trước mới có mặt ở vòng sau.
  function validTour(t, done) {
    const T = isObj(t) && TOURNAMENTS.find(o => o.id === t.id), int = v => Number.isInteger(v), P = t && t.players, R = t && t.rounds;
    if (!T || !Array.isArray(P) || P.length !== T.size || !Array.isArray(R) || !int(t.round) || t.round < 0 || R.length !== t.round + 1 || T.size >> R.length < 1) return false;
    if (!P.every((o, i) => isObj(o) && typeof o.name === 'string' && o.name && (i === 0 || Object.prototype.hasOwnProperty.call(RATING, o.level)))) return false;
    let mine = false;
    for (let k = 0; k < R.length; k++) {
      const r = R[k], open = !done && k === R.length - 1;
      if (!Array.isArray(r) || r.length !== T.size >> (k + 1)) return false;
      for (let i = 0; i < r.length; i++) {
        const m = r[i];
        if (!isObj(m) || !int(m.sa) || !int(m.sb) || m.sa < 0 || m.sb < 0) return false;
        if (k ? m.a !== R[k - 1][2 * i].winner || m.b !== R[k - 1][2 * i + 1].winner : m.a !== 2 * i || m.b !== 2 * i + 1) return false;
        if (open ? m.winner !== null : m.winner !== m.a && m.winner !== m.b) return false;
        if (k === R.length - 1 && (m.a === 0 || m.b === 0)) mine = true;
      }
    }
    return done ? R[R.length - 1].length === 1 : mine;
  }
  const stars3 = v => typeof v === 'number' && isFinite(v) ? Math.min(3, Math.max(0, Math.floor(v))) : 0;
  function migrate(o) {
    const p = fresh();
    if (!isObj(o)) return p;
    for (const k in o) if (!(k in p)) p[k] = o[k];                 // giữ trường lạ (bản mới hơn)
    if (typeof o.name === 'string' && o.name.trim()) p.name = o.name.slice(0, 40);
    p.coins = Math.max(0, Math.round(num(o.coins, p.coins))); p.xp = Math.max(0, Math.round(num(o.xp, 0)));
    if (Array.isArray(o.cues)) p.cues = ['quan'].concat(o.cues.filter(i => i !== 'quan' && cueOf(i))).filter((v, i, a) => a.indexOf(v) === i);
    for (const k of ['cue', 'breakCue', 'jumpCue']) if (p.cues.indexOf(o[k]) >= 0) p[k] = o[k];
    if (Array.isArray(o.themes)) o.themes.forEach(i => { if (p.themes.indexOf(i) < 0 && (CLOTHS.concat(TABLES)).some(t => t.id === i)) p.themes.push(i); });
    if (isObj(o.theme)) {
      const c = CLOTHS.find(t => t.id === o.theme.clothId), w = TABLES.find(t => t.id === o.theme.woodId);
      if (c) { p.theme.clothId = c.id; p.theme.cloth = c.cloth; } if (w) { p.theme.woodId = w.id; p.theme.wood = w.wood; }
    }
    if (isObj(o.stats)) for (const k in o.stats) {
      if (isObj(p.stats[k])) { if (isObj(o.stats[k])) for (const j in o.stats[k]) p.stats[k][j] = num(o.stats[k][j], 0); }
      else p.stats[k] = num(o.stats[k], p.stats[k] || 0);
    }
    for (const k of ['achievements', 'trophies', 'settings']) if (isObj(o[k])) p[k] = o[k];
    p.recent = Array.isArray(o.recent) ? o.recent.filter(r => isObj(r) && r.l in RATING).slice(-10).map(r => ({ l: r.l, w: r.w ? 1 : 0 })) : [];
    p.drills = {}; if (isObj(o.drills)) for (const k in o.drills) { const s = stars3(o.drills[k]); if (s) p.drills[k] = s; }
    for (const k of ['achievements', 'trophies']) for (const j in p[k]) if (!(num(p[k][j], 0) > 0)) delete p[k][j];
    if (validTour(o.tour)) {
      p.tour = o.tour; if (!isObj(p.tour.match)) p.tour.match = null;
      p.tour.prize = tourOf(p.tour.id).prizes.slice(0, p.tour.round).reduce((a, b) => a + b, 0); // tính lại, không tin bản lưu
    } else if (isObj(o.tour) && tourOf(o.tour.id)) p.coins += tourOf(o.tour.id).entry;           // giải hỏng: bỏ và hoàn lệ phí
    if (validTour(o.lastTour, true)) p.lastTour = o.lastTour;
    p.v = 1;
    return p;
  }
  function load() {
    let raw = memory;
    try { raw = globalThis.localStorage.getItem(KEY) || memory; } catch (e) { /* bị chặn: dùng bản trong bộ nhớ */ }
    try { return migrate(raw ? JSON.parse(raw) : null); } catch (e) { return fresh(); }
  }
  function save(p) {
    try { memory = JSON.stringify(p); } catch (e) { return false; }
    try { globalThis.localStorage.setItem(KEY, memory); return true; } catch (e) { return false; }
  }

  // ---- Thưởng ----  Cả hai hàm tự cộng xu/XP và thống kê vào p; giá trị trả về chỉ để hiển thị.
  function give(p, coins, xp) { p.coins += coins; p.xp += xp; p.stats.earned += coins; }
  function rewardShot(p, outcome, ctx) {
    ctx = ctx || {};
    const s = outcome && outcome.stats, me = ctx.player || 0, S = p.stats, r = [];
    if (!s || s.player == null) return r;
    if (outcome.rackOver) { S.racks++; if (outcome.rackWinner === me) S.racksWon++; }
    if (s.player !== me) return r;
    S.shots++;
    if (s.foul) S.fouls++;
    if (s.safety && !s.foul) S.safeties++;
    if (s.breakShot) { S.breaks++; if (s.made) S.breakPots++; S.maxBreak = Math.max(S.maxBreak, s.breakSpeed || 0); }
    if (s.attempt) { S.attempts++; if (s.made) S.pots++; }
    S.bestRun = Math.max(S.bestRun, s.run || 0);
    const add = (label, coins, xp) => r.push({ label, coins, xp });
    if (s.made) {
      S.balls += s.potCount;
      if (s.breakShot) add(s.golden ? 'Phá ăn bi 9!' : 'Phá có bi', s.golden ? 40 : 4, s.golden ? 40 : 4);
      else {
        add('Ăn bi', 1, 2);
        if (s.cut >= 50) { S.cuts++; add(s.cut >= 70 ? 'Cắt siêu mỏng' : 'Cắt mỏng', s.cut >= 70 ? 8 : 4, s.cut >= 70 ? 8 : 4); }
        if (s.dist >= 2.2 && !s.bank && !s.kick) add('Đường dài', 3, 3);
        if (s.bank) { S.banks++; add(s.bank > 1 ? 'Qua ' + s.bank + ' băng' : 'Qua băng', 6 * s.bank, 6 * s.bank); }
        if (s.kick) { S.kicks++; add(s.kick > 1 ? s.kick + ' băng trước' : 'Băng trước', 6 * s.kick, 6 * s.kick); }
        if (s.combo) { S.combos++; add('Bi đẩy bi', 6, 6); }
        if (s.jump) { S.jumps++; add('Nhảy bi', 12, 12); }
        if (Math.abs(s.english) >= 0.25) { S.spins++; add('Áp phê', 2, 2); }
        if (s.potCount > 1) add('Ăn ' + s.potCount + ' bi một cú', 4, 4);
        if (s.run >= 3 && s.run % 2 === 1) add('Chuỗi ' + s.run + ' bi', s.run, s.run);
      }
    } else if (s.safety && !s.foul) add('Đánh thủ', 1, 2);
    if (outcome.rackOver && outcome.rackWinner === me) {
      if (s.golden) S.goldens++;
      if (s.breakAndRun) { S.breakAndRuns++; add('Phá và dọn bàn', 50, 50); }
      else if (s.runOut) { add('Dọn bàn', 25, 25); }
      if (s.runOut || s.breakAndRun) S.runOuts++;
    }
    for (const x of r) give(p, x.coins, x.xp);
    return r;
  }

  function rewardMatch(p, g, stats) {
    stats = stats || {};
    const me = stats.player || 0, won = g.matchWinner === me, opp = g.players[1 - me], S = p.stats, before = levelOf(p.xp).level;
    const res = { won, coins: 0, xp: 0, lines: [], levelUp: null };
    if (g.matchWinner == null) return res;
    if (opp.ai == null) return res;                      // hai người chơi chung máy: không tính sự nghiệp
    S.matches++; p.recent = (p.recent || []).concat({ l: opp.ai, w: won ? 1 : 0 }).slice(-10); // để gợi ý giải vừa sức
    const pay = LEVEL_PAY[opp.ai] || 20, len = Math.sqrt(g.raceTo);
    if (won) {
      S.matchesWon++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak); S.beat[opp.ai] = (S.beat[opp.ai] || 0) + 1;
      res.lines.push({ label: 'Thắng trận', coins: Math.round(pay * len), xp: Math.round(pay * len * 1.5) });
      if (g.raceTo >= 2 && g.score[1 - me] === 0) res.lines.push({ label: 'Thắng trắng', coins: Math.round(pay * 0.5), xp: Math.round(pay * 0.5) });
      if (S.streak >= 3) res.lines.push({ label: 'Chuỗi thắng ' + S.streak, coins: Math.min(S.streak, 10) * 3, xp: Math.min(S.streak, 10) * 3 });
    } else { // thua: chỉ thưởng theo phần trận đã giành được, trắng tay thì không có gì để khỏi cày bằng cách cố thua
      S.streak = 0;
      const part = Math.min(1, Math.max(0, g.score[me] / g.raceTo));
      if (part > 0) res.lines.push({ label: 'Thắng ' + g.score[me] + ' ván', coins: Math.round(pay * 0.3 * part), xp: Math.round(pay * len * 0.6 * part) });
    }
    for (const l of res.lines) { res.coins += l.coins; res.xp += l.xp; }
    give(p, res.coins, res.xp);
    const now = levelOf(p.xp); if (now.level > before) res.levelUp = now;
    return res;
  }

  // Ghi sao bài luyện; chỉ thưởng cho sao mới đạt thêm.
  function recordDrill(p, id, stars) {
    const old = stars3(p.drills[id]), now = stars3(stars), up = Math.max(0, now - old);
    if (!up) return { stars: old, coins: 0, xp: 0 };
    p.drills[id] = now; give(p, 10 * up, 12 * up);
    return { stars: now, coins: 10 * up, xp: 12 * up };
  }

  const starSum = p => Object.keys(p.drills).reduce((t, k) => t + stars3(p.drills[k]), 0);
  const ach = (id, name, desc, coins, ok) => ({ id, name, desc, coins, ok });
  const ACHIEVEMENTS = [
    ach('pot1', 'Bi đầu tiên', 'Ăn viên bi đầu tiên trong trận', 20, p => p.stats.balls >= 1),
    ach('pot100', 'Trăm bi', 'Ăn tổng cộng 100 bi', 80, p => p.stats.balls >= 100),
    ach('pot1000', 'Nghìn bi', 'Ăn tổng cộng 1000 bi', 500, p => p.stats.balls >= 1000),
    ach('win1', 'Khai cơ', 'Thắng trận đầu tiên', 40, p => p.stats.matchesWon >= 1),
    ach('win25', 'Quen mặt', 'Thắng 25 trận', 250, p => p.stats.matchesWon >= 25),
    ach('streak5', 'Đang vào cầu', 'Thắng 5 trận liên tiếp', 150, p => p.stats.bestStreak >= 5),
    ach('run5', 'Mát tay', 'Ăn liền 5 bi trong một lượt cơ', 60, p => p.stats.bestRun >= 5),
    ach('runout', 'Dọn bàn', 'Dọn sạch bàn trong một lượt cơ', 150, p => p.stats.runOuts >= 1),
    ach('bnr', 'Phá là xong', 'Phá bi rồi dọn luôn, đối thủ chưa kịp đứng dậy', 250, p => p.stats.breakAndRuns >= 1),
    ach('golden', 'Phá vàng', 'Ăn bi 9 ngay cú phá', 200, p => p.stats.goldens >= 1),
    ach('bank10', 'Thợ băng', 'Ăn 10 cú đánh bi qua băng (bank)', 150, p => p.stats.banks >= 10),
    ach('kick3', 'Đường vòng', 'Ăn 3 cú chạm băng trước (kick)', 120, p => p.stats.kicks >= 3),
    ach('combo5', 'Bi đẩy bi', 'Ăn 5 cú combo', 100, p => p.stats.combos >= 5),
    ach('jump1', 'Bi biết bay', 'Nhảy qua bi cản và ăn bi', 120, p => p.stats.jumps >= 1),
    ach('cut20', 'Dao lam', 'Ăn 20 cú cắt mỏng', 150, p => p.stats.cuts >= 20),
    ach('power', 'Búa tạ', 'Phá bi với đầu cơ từ 8 m/s', 80, p => p.stats.maxBreak >= 8),
    ach('drill20', 'Trò ngoan', 'Gom 20 sao luyện tập', 150, p => starSum(p) >= 20),
    ach('drill45', 'Ra nghề', 'Gom 45 sao luyện tập', 400, p => starSum(p) >= 45),
    ach('cup1', 'Có cúp rồi', 'Vô địch một giải', 150, p => p.stats.tourWon >= 1),
    ach('national', 'Nhà vô địch quốc gia', 'Vô địch một giải quốc gia', 800, p => TOURNAMENTS.some(t => t.tier === 'Quốc gia' && p.trophies[t.id])),
    ach('world', 'Thiên hạ đệ nhất cơ', 'Vô địch thế giới', 5000, p => !!p.trophies.thienha),
    ach('collector', 'Dân chơi cơ', 'Sở hữu 5 cây cơ', 200, p => p.cues.length >= 5)
  ];
  function checkAchievements(p) {
    const got = [];
    for (const a of ACHIEVEMENTS) if (!p.achievements[a.id] && a.ok(p)) { p.achievements[a.id] = Date.now(); give(p, a.coins, 0); got.push(a); }
    return got;
  }

  // ---- Cửa hàng ---- kind: 'cue' | 'cloth' | 'table'
  const shelf = kind => kind === 'cue' || kind === 'breakCue' || kind === 'jumpCue' ? CUES : kind === 'cloth' ? CLOTHS : kind === 'table' || kind === 'wood' ? TABLES : CLOTHS.concat(TABLES);
  function buy(p, kind, id) {
    const it = shelf(kind).find(o => o.id === id), isCue = shelf(kind) === CUES, own = isCue ? p.cues : p.themes;
    if (!it) return { ok: false, text: 'Không có món này.' };
    if (own.indexOf(id) >= 0) return { ok: false, text: 'Bạn đã có ' + it.name + '.' };
    if (it.level && levelOf(p.xp).level < it.level) return { ok: false, text: 'Cần đạt cấp ' + it.level + ' mới mua được.' };
    if (p.coins < it.price) return { ok: false, text: 'Còn thiếu ' + (it.price - p.coins) + ' xu.' };
    p.coins -= it.price; p.stats.spent += it.price; own.push(id);
    return { ok: true, text: 'Đã mua ' + it.name + '.' };
  }
  // equip 'cue' tự đưa cơ phá / cơ nhảy vào đúng ngăn; 'breakCue' cho phép dùng cơ bất kỳ để phá.
  function equip(p, kind, id) {
    const it = shelf(kind).find(o => o.id === id);
    if (!it) return { ok: false, text: 'Không có món này.' };
    if ((shelf(kind) === CUES ? p.cues : p.themes).indexOf(id) < 0) return { ok: false, text: 'Bạn chưa có ' + it.name + '.' };
    if (kind === 'breakCue' || (kind === 'cue' && it.kind === 'break')) { p.breakCue = id; return { ok: true, text: it.name + ' dùng cho cú phá.' }; }
    if (kind === 'jumpCue' || (kind === 'cue' && it.kind === 'jump')) { p.jumpCue = id; return { ok: true, text: it.name + ' dùng để nhảy bi.' }; }
    if (kind === 'cue') p.cue = id;
    else if (it.cloth) { p.theme.clothId = id; p.theme.cloth = it.cloth; }
    else { p.theme.woodId = id; p.theme.wood = it.wood; }
    return { ok: true, text: 'Đang dùng ' + it.name + '.' };
  }

  // ---- Giải đấu ----
  const tourOf = id => TOURNAMENTS.find(t => t.id === id) || null;
  const mk = (a, b) => ({ a, b, sa: 0, sb: 0, winner: null });
  const roundName = (n, i) => ['Chung kết', 'Bán kết', 'Tứ kết', 'Vòng 1/8'][n - 1 - i] || 'Vòng ' + (i + 1);
  function startTournament(p, id, rng) {
    rng = rng || Math.random;
    const T = tourOf(id);
    if (!T) return { ok: false, text: 'Không có giải này.' };
    if (p.tour) return { ok: false, text: 'Bạn đang dự ' + (tourOf(p.tour.id) || {}).name + '. Đánh xong hoặc bỏ giải trước.' };
    if (levelOf(p.xp).level < T.reqLevel) return { ok: false, text: 'Giải này cần cấp ' + T.reqLevel + '.' };
    if (p.coins < T.entry) return { ok: false, text: 'Còn thiếu ' + (T.entry - p.coins) + ' xu lệ phí.' };
    p.coins -= T.entry; p.stats.spent += T.entry; p.stats.tourPlayed++;
    // Bạn ở ô 0. Đối thủ vòng đầu bốc từ nửa yếu hơn, phần còn lại xáo ngẫu nhiên.
    const field = T.field.map(o => ({ name: o.name === p.name ? o.name + ' (đối thủ)' : o.name, level: o.level }));
    const sorted = field.slice().sort((x, y) => RATING[x.level] - RATING[y.level]);
    const first = sorted[Math.floor(rng() * Math.ceil(sorted.length / 2))];
    const rest = field.filter(o => o !== first);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    const players = [{ name: p.name, level: null, me: true }, first].concat(rest);
    const r0 = []; for (let i = 0; i < players.length; i += 2) r0.push(mk(i, i + 1));
    p.tour = { id, round: 0, players, rounds: [r0], prize: 0, match: null };
    return { ok: true, text: 'Đã ghi danh ' + T.name + '.' };
  }
  // Ước lượng sức người chơi trên thang RATING: xuất phát từ trình cao nhất từng thắng, chỉnh theo 10 trận gần đây.
  function strength(p) {
    const beat = Object.keys(p.stats.beat || {}).filter(l => p.stats.beat[l] > 0 && l in RATING).map(l => RATING[l]), mid = beat.length ? Math.max(...beat) : 100; let w = 0, m = 0;
    for (let r = -100; r <= 1000; r += 20) { let q = Math.exp(-(((r - mid) / 170) ** 2) / 2); for (const g of p.recent || []) { const e = 1 / (1 + Math.pow(10, (RATING[g.l] - r) / 250)); q *= g.w ? e : 1 - e; } w += q; m += q * r; }
    return m / w;
  }
  // Trình đối thủ của một giải và giải có vượt sức không (chỉ để nhắc, không chặn).
  function tourLevels(p, T) {
    const L = T.field.map(o => o.level).sort((a, b) => RATING[a] - RATING[b]), mid = L[L.length >> 1], win = 1 / (1 + Math.pow(10, (RATING[mid] - strength(p)) / 250));
    return { low: L[0], high: L[L.length - 1], mid, hard: win < 0.25, played: (p.recent || []).length, won: (p.recent || []).filter(g => g.w).length };
  }
  function simMatch(la, lb, raceTo, rng) {
    const pr = 1 / (1 + Math.pow(10, (RATING[lb] - RATING[la]) / 500));
    let a = 0, b = 0; while (a < raceTo && b < raceTo) { if (rng() < pr) a++; else b++; }
    return [a, b];
  }
  function currentMatch(p) {
    const t = p.tour; if (!t) return null;
    const T = tourOf(t.id), m = t.rounds[t.round].find(o => o.a === 0 || o.b === 0);
    if (!T || !m || m.winner !== null) return null;
    const o = t.players[m.a === 0 ? m.b : m.a], n = Math.log2(T.size);
    return { opponent: { name: o.name, level: o.level }, round: t.round, roundName: roundName(n, t.round), rounds: n, tournament: T,
      cfg: { game: T.game, raceTo: T.raceTo, breakRule: 'winner', tableSize: T.tableSize, pocket: T.pocket, cloth: T.cloth } };
  }
  // score = [bạn, đối thủ]
  function reportMatch(p, won, score, rng) {
    rng = rng || Math.random;
    const cur = currentMatch(p); if (!cur) return null;
    const t = p.tour, T = cur.tournament, R = t.rounds[t.round];
    for (const m of R) {
      if (m.a === 0 || m.b === 0) {
        const s = Array.isArray(score) ? score : won ? [T.raceTo, 0] : [0, T.raceTo];
        m.sa = m.a === 0 ? s[0] : s[1]; m.sb = m.a === 0 ? s[1] : s[0];
        m.winner = won ? 0 : (m.a === 0 ? m.b : m.a);
      } else { const s = simMatch(t.players[m.a].level, t.players[m.b].level, T.raceTo, rng); m.sa = s[0]; m.sb = s[1]; m.winner = s[0] > s[1] ? m.a : m.b; }
    }
    t.match = null;
    const res = { roundWon: !!won, champion: false, eliminated: !won, prize: 0, xp: 0, total: 0, bracket: null, roundName: cur.roundName, nextRound: null };
    const last = R.length === 1;
    const next = () => { const w = t.rounds[t.round].map(m => m.winner), r = []; for (let i = 0; i < w.length; i += 2) r.push(mk(w[i], w[i + 1])); t.rounds.push(r); t.round++; };
    if (won) {
      res.prize = T.prizes[t.round]; t.prize += res.prize;
      res.xp = Math.round(last ? T.xp : T.xp * 0.12 * (t.round + 1));
      give(p, res.prize, res.xp);
      if (last) { res.champion = true; p.stats.tourWon++; p.trophies[T.id] = (p.trophies[T.id] || 0) + 1; }
      else { next(); res.nextRound = roundName(cur.rounds, t.round); }
    } else {
      res.xp = Math.round(T.xp * 0.05); give(p, 0, res.xp);
      while (t.rounds[t.round].length > 1) { // đánh nốt giải để có nhà vô địch
        next();
        for (const m of t.rounds[t.round]) { const s = simMatch(t.players[m.a].level, t.players[m.b].level, T.raceTo, rng); m.sa = s[0]; m.sb = s[1]; m.winner = s[0] > s[1] ? m.a : m.b; }
      }
    }
    res.total = t.prize; res.bracket = bracket(p);
    if (res.champion || res.eliminated) { res.winnerName = t.players[t.rounds[t.rounds.length - 1][0].winner].name; p.lastTour = t; p.tour = null; }
    return res;
  }
  function abandonTournament(p) { if (!p.tour) return false; p.lastTour = null; p.tour = null; return true; }
  // Mọi vòng của giải đang dự (hoặc giải vừa xong). a, b, winner là tên; vòng chưa bốc có a = b = null.
  function bracket(p) {
    const t = p.tour || p.lastTour; if (!t) return [];
    const T = tourOf(t.id), out = t.rounds.map(r => r.map(m => ({ a: t.players[m.a].name, b: t.players[m.b].name, la: t.players[m.a].level, lb: t.players[m.b].level,
      sa: m.sa, sb: m.sb, winner: m.winner === null ? null : t.players[m.winner].name, me: m.a === 0 || m.b === 0 })));
    for (let n = T.size >> (out.length + 1); n >= 1; n >>= 1) out.push(Array.from({ length: n }, () => ({ a: null, b: null, la: null, lb: null, sa: 0, sb: 0, winner: null, me: false })));
    return out;
  }

  // Bảng thống kê đã định dạng sẵn cho giao diện.
  function summary(p) {
    const s = p.stats, pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
    return [['Trận thắng', s.matchesWon + '/' + s.matches + ' (' + pct(s.matchesWon, s.matches) + ')'], ['Ván thắng', s.racksWon + '/' + s.racks], ['Tỉ lệ ăn bi', pct(s.pots, s.attempts)],
      ['Phá có bi', pct(s.breakPots, s.breaks)], ['Chuỗi bi dài nhất', s.bestRun], ['Dọn bàn', s.runOuts], ['Phá và dọn bàn', s.breakAndRuns], ['Tổng bi đã ăn', s.balls],
      ['Qua băng (bank) / băng trước (kick) / combo', s.banks + ' / ' + s.kicks + ' / ' + s.combos], ['Lỗi', s.fouls], ['Chuỗi thắng dài nhất', s.bestStreak], ['Giải vô địch', s.tourWon + '/' + s.tourPlayed],
      ['Phá mạnh nhất (đầu cơ)', s.maxBreak ? s.maxBreak.toFixed(1).replace('.', ',') + ' m/s' : '–']].map(r => ({ label: r[0], value: String(r[1]) }));
  }

  B.Career = { KEY, CUES, CLOTHS, TABLES, TOURNAMENTS, ACHIEVEMENTS, RATING, cueFacts, ballSpeed, fresh, load, save, migrate, levelOf, cueOf, rewardShot, rewardMatch, recordDrill, checkAchievements,
    strength, tourLevels, buy, equip, startTournament, currentMatch, reportMatch, abandonTournament, bracket, summary };
})(globalThis.Bida = globalThis.Bida || {});
