// Giao diện DOM: menu, bảng điểm, thanh điều khiển, cửa hàng, nhánh đấu, hộp thoại. Không giữ luật chơi; mọi hành động gọi về H (main.js).
(function (B) {
  'use strict';
  const UI = B.UI = {};
  let H = {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Bộ định dạng số dùng lại: tạo mới mỗi lần rất chậm trên máy yếu
  const NF = {}, fmt = d => NF[d] || (NF[d] = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const nf = n => fmt(0).format(Math.round(n || 0));
  const f1 = (n, d) => fmt(d == null ? 1 : d).format(n || 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  UI.esc = esc; UI.nf = nf; UI.f1 = f1;

  // ---------- hình vẽ ----------
  const COL = ['#f3ead6', '#efb526', '#2257b0', '#cf3a2c', '#6a3a94', '#e8772b', '#1f7a4b', '#8a2a2c', '#1b1b1d'];
  const ball = n => {
    if (n === 0) return '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#f3ead6"/><circle cx="25" cy="15" r="3" fill="#cf3a2c"/></svg>';
    const c = COL[n > 8 ? n - 8 : n], st = n > 8;
    return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="${st ? '#f3ead6' : c}"/>${st ? `<path d="M3.7 10.3a19 19 0 0 1 32.6 0v19.4a19 19 0 0 1-32.6 0z" fill="${c}"/>` : ''}${n === 8 ? '<circle cx="20" cy="20" r="18.5" fill="none" stroke="#6d7b76"/>' : ''}<circle cx="20" cy="20" r="10.5" fill="#f8f2e4"/><text x="20" y="25.6" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="${n > 9 ? 14 : 16}" fill="#1b1b1d">${n}</text></svg>`;
  };
  UI.ball = ball;
  const ic = (d, x) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${x || ''}>${d}</svg>`;
  const I = UI.icons = {
    pause: ic('<path d="M8 5v14M16 5v14"/>'), back: ic('<path d="M15 5l-7 7 7 7"/>'), close: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    view: ic('<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), aim: ic('<circle cx="17" cy="7" r="4"/><path d="M4 20l9.5-9.5" stroke-dasharray="3 3"/>'),
    chalk: ic('<path d="M4.500 8.500L12 5l7.500 3.500L12 12z" fill="#7cc0e6" stroke="#7cc0e6"/><path d="M4.500 8.500v7.500l7.500 4 7.500-4V8.500M12 12v8"/>'), undo: ic('<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>'), play: ic('<path d="M8 5l11 7-11 7z"/>'), cue: ic('<path d="M4 20L20 4M4 20l5-3.6M4 20l3.6-5"/>'),
    ff: ic('<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>'), replay: ic('<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/>'), redo: ic('<path d="M9 6L4 11l5 5M4 11h10a6 6 0 0 1 0 12" transform="translate(0 -3)"/>'),
    hand: ic('<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>'), edit: ic('<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>'), clear: ic('<path d="M4 17c4-9 9 3 16-9M5 21h14"/>'),
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17v.01"/>'), table: ic('<rect x="3" y="6" width="18" height="12" rx="1.500"/><circle cx="9" cy="12" r="1.200"/><circle cx="15.500" cy="10" r="1.200"/><path d="M12 6v1.500M12 16.500V18"/>'), rack: ic('<path d="M12 4L3 20h18z"/>')
  };
  const star = on => `<svg viewBox="0 0 24 24" class="${on ? 'on' : ''}" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.500 9.500l6.600-.9z"/></svg>`;
  const stars = n => `<span class="stars" role="img" aria-label="${n || 0} trên 3 sao">${[1, 2, 3].map(i => star(n >= i)).join('')}</span>`;
  const coin = '<i class="coin"></i>';
  // Tên lỗ đổi theo hướng người chơi đang nhìn: PV[i] = { name, u, v } (u sang phải, v ra xa, trong khoảng -1..1)
  let PV = [];
  UI.setPocketView = v => { PV = v; };
  UI.pocketName = i => (PV[i] || {}).name || '';
  const pkIcon = i => { const wide = PV.some(q => Math.abs(q.u) > 1.5), W = wide ? 20 : 11, H = wide ? 11 : 20, k = wide ? 5 : 5.5, p = PV.map(q => [12 + q.u * k, 12 - q.v * (wide ? 5.5 : 5)]); return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="${12 - W / 2}" y="${12 - H / 2}" width="${W}" height="${H}" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/>${p.map((q, k) => `<circle cx="${q[0]}" cy="${q[1]}" r="${k === i ? 4 : 2}" fill="${k === i ? 'currentColor' : '#7a8d85'}"/>`).join('')}</svg>`; };

  // Bi cái lớn để chọn điểm chạm. r = bán kính trong viewBox 200
  const MAXO = 0.6;
  let LIMNOW = 0.5;
  UI.setLimit = l => { LIMNOW = l; };
  const spinSvg = (a, b, big) => {
    const R = 94, x = 100 + a * R, y = 100 - b * R;
    return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="${R}" fill="#f3ead6"/><path d="M14 132a94 94 0 0 0 172 0a120 120 0 0 1-172 0z" fill="#cdbf9f"/>
      ${big ? '<path d="M100 14V186M14 100H186" stroke="#c9ba98" stroke-width="1.5"/>' : ''}<circle cx="100" cy="100" r="${LIMNOW * R}" fill="none" stroke="#cf3a2c" stroke-width="${big ? 2 : 3.5}" stroke-dasharray="7 6"/>
      ${big ? '<g font-family="Be Vietnam Pro,sans-serif" font-size="11.5" font-weight="600" fill="#4b3c2a" text-anchor="middle"><text x="100" y="31">Cule</text><text x="100" y="180">Trô</text><text class="ap" x="30" y="95">Áp phê</text><text x="30" y="109">trái</text><text class="ap" x="170" y="95">Áp phê</text><text x="170" y="109">phải</text></g>' : ''}
      <circle cx="${x}" cy="${y}" r="${big ? 11 : 17}" fill="#3d8fc0" stroke="#173b52" stroke-width="2"/></svg>`;
  };
  UI.spinName = (a, b, elev) => {
    const m = Math.hypot(a, b), v = b > 0.07 ? 'cule' : b < -0.07 ? 'trô' : '', h = a > 0.07 ? 'áp phê phải' : a < -0.07 ? 'áp phê trái' : '';
    const deep = Math.abs(b) > 0.4 ? ' sâu' : Math.abs(b) < 0.2 ? ' nhẹ' : '';
    let s = v ? v + deep + (h ? ' + ' + h : '') : h || (m < 0.02 ? 'giữa bi' : 'gần tâm bi');
    if (elev > 0.42) s = (Math.abs(a) > 0.12 ? 'massé' : 'nhảy bi') + (v || h ? ' + ' + (h && Math.abs(a) > 0.12 ? h : s) : '');
    return s[0].toUpperCase() + s.slice(1);
  };

  // Xoáy này làm bi cái chạy ra sao, nói bằng lời thường
  UI.spinMean = (a, b, elev) => {
    if (elev > 0.42) return Math.abs(a) > 0.12 ? 'bi cái đi vòng cung' : 'bi cái nảy lên';
    const v = b > 0.07 ? 'bi cái chạy tới' : b < -0.07 ? 'bi cái lùi lại' : '', h = Math.abs(a) > 0.07 ? 'bi cái bật lệch khi chạm băng' : '';
    return v && h ? v + ', bật lệch ở băng' : v || h || 'kéo chấm xanh để thêm xoáy';
  };

  // ---------- khởi tạo ----------
  const seg = (k, opts, val) => `<div class="seg" role="radiogroup" data-k="${k}">${opts.map((o, i) => `<button type="button" role="radio" data-v="${esc(o[0])}" aria-checked="${String(o[0]) === String(val)}" tabindex="${String(o[0]) === String(val) || !i && !opts.some(q => String(q[0]) === String(val)) ? 0 : -1}">${esc(o[1])}</button>`).join('')}</div>`;
  const fld = (label, ctl, note, id) => `<div class="fld">${id ? `<label for="${id}">${label}</label>` : `<span class="lb">${label}</span>`}<div>${ctl}</div>${note ? `<p class="note">${note}</p>` : ''}</div>`;
  const pct = (v, a, b) => clamp((v - a) / (b - a), 0.04, 1) * 100;

  // Người dùng phóng chữ (iOS aA, cỡ chữ trình duyệt): đo một chữ mẫu, từ 1,3 lần trở lên thì đổi sang bố cục chữ to.
  function watchText() {
    const e = document.createElement('span'); e.id = 'tz'; e.setAttribute('aria-hidden', 'true'); e.textContent = 'M'; document.body.append(e);
    const f = () => { const z = parseFloat(getComputedStyle(e).fontSize) / 10, k = Math.max(z, e.offsetHeight / 10) >= 1.3; if (k !== document.body.classList.contains('big')) document.body.classList.toggle('big', k); }; f(); new ResizeObserver(f).observe(e);
  }
  // Máy cũ không có ResizeObserver: báo một lần lúc đầu và mỗi khi cửa sổ đổi cỡ
  if (!globalThis.ResizeObserver) globalThis.ResizeObserver = class { constructor(f) { this.f = () => f([]); } observe() { requestAnimationFrame(this.f); addEventListener('resize', this.f); } unobserve() {} disconnect() { removeEventListener('resize', this.f); } };
  UI.init = function (handlers) {
    H = handlers; watchText();
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-act]');
      if (t && !t.disabled) { if (document.body.dataset.screen === 'game' && document.activeElement === t && e.detail) t.blur(); H.sound && H.sound('click'); H.act(t.dataset.act, t.dataset.arg, t); return; } // bỏ focus trước, kẻo đóng hộp thoại xong focus lại về nút và Enter bấm nhầm nó
      const s = e.target.closest('.seg button');
      if (s) { const g = s.parentNode; [...g.children].forEach(c => { c.setAttribute('aria-checked', c === s); c.tabIndex = c === s ? 0 : -1; }); H.sound && H.sound('click'); H.pick(g.dataset.k, s.dataset.v); }
    });
    document.addEventListener('keydown', e => {
      const m = /^Arrow(Left|Right|Up|Down)$/.exec(e.key), d = m && (m[1] === 'Right' || m[1] === 'Down' ? 1 : -1), s = e.target.closest && e.target.closest('.seg button'); if (!m || e.ctrlKey || e.metaKey || e.altKey) return;
      if (s) { const n = d > 0 ? s.nextElementSibling : s.previousElementSibling; e.preventDefault(); e.stopPropagation(); if (n) { n.focus(); n.click(); } return; }
      // Menu và các bảng: mũi tên đi qua từng mục như Tab
      if (document.body.dataset.screen !== 'menu' || UI.dialogOpen() || e.target.tagName === 'INPUT') return;
      const box = $('panel').contains(e.target) ? $('panel') : $('menu'), L = [...box.querySelectorAll(box.id === 'menu' ? '.mi' : 'button,input')].filter(q => q.tabIndex >= 0 && !q.disabled && q.offsetParent), i = L.indexOf(e.target);
      const n = L[i < 0 ? (e.target.tagName === 'H2' ? 1 : 0) : i + d]; if (n) { e.preventDefault(); n.focus(); }
    });
    document.addEventListener('input', e => { const t = e.target; if (t.dataset && t.dataset.k) H.pick(t.dataset.k, t.type === 'range' ? +t.value : t.value); });
    buildRail(); buildPower();
  };
  UI.screen = s => { document.body.dataset.screen = s; };

  // ---------- menu ----------
  UI.menu = function (p, lv, cont, cur) {
    const items = [['quick', 1, 'Chơi nhanh', '8, 9, 10 bi với máy hoặc bạn bè'], ['tour', 2, 'Giải đấu', 'Thắng từng vòng, lĩnh tiền thưởng'], ['practice', 3, 'Luyện tập', 'Bài chấm sao và bàn tự do'],
      ['shop', 4, 'Tủ cơ', 'Cơ, nỉ và gỗ'], ['profile', 5, 'Hồ sơ', 'Cấp, thống kê, thành tựu'], ['guide', 6, 'Hướng dẫn', 'Cule, trô, áp phê, massé, luật'], ['theory', 7, 'Vật lý', 'Tám bài có hình chạy thật'], ['settings', 8, 'Cài đặt', 'Âm thanh, đồ hoạ, độ nhạy']];
    $('menu').innerHTML = `<div class="in"><h1>Bida 3D</h1><p class="who"><b>${esc(p.name)}</b>, cấp ${lv.level}, <span class="purse">${coin}${nf(p.coins)}</span></p>${UI.noSave ? '<p class="nosave">Trình duyệt này không lưu được tiến trình: đóng trang là mất.</p>' : ''}<div class="list">` +
      (cont ? `<button class="mi wide" data-act="continue">${ball(0)}<span>Chơi tiếp<small>${esc(cont)}</small></span></button>` : '') +
      items.map(i => `<button class="mi" data-act="panel" data-arg="${i[0]}" ${cur === i[0] ? 'aria-current="true"' : ''}>${ball(i[1])}<span>${i[2]}<small>${i[3]}</small></span></button>`).join('') + '</div></div>';
  };
  // Vẽ lại bảng thì phần tử đang focus biến mất: nhớ dấu của nó để focus lại đúng chỗ.
  const mark = e => !e || e === document.body ? null : e.id ? '#' + CSS.escape(e.id) : e.dataset && e.dataset.act ? `[data-act="${e.dataset.act}"]${e.dataset.arg ? `[data-arg="${CSS.escape(e.dataset.arg)}"]` : ''}` : e.dataset && e.dataset.v != null && e.parentNode.dataset.k ? `[data-k="${e.parentNode.dataset.k}"] [aria-checked=true]` : null;
  const back = (m, box) => { const e = m && (box || document).querySelector(m); if (!e || e.disabled) return false; e.focus({ preventScroll: true }); return document.activeElement === e; };
  UI.focusMark = () => mark(document.activeElement);
  UI.focusPanel = m => { const P = $('panel'); if (back(m, P)) return; const h = P.querySelector('h2'); if (h) h.focus({ preventScroll: true }); };
  UI.focusMenu = name => { if (name) back(`.mi[data-arg="${name}"]`, $('menu')); };
  UI.closePanel = () => { $('panel').hidden = true; };
  function panel(title, body, foot, p) {
    const el = $('panel'), old = el.dataset.t === title && !el.hidden ? el.querySelector('.body').scrollTop : 0;
    el.dataset.t = title; el.hidden = false; el.setAttribute('aria-label', title);
    el.innerHTML = `<header><button class="btn sq" data-act="closePanel" aria-label="Quay lại">${I.back}</button><h2 tabindex="-1">${title}</h2>${p ? `<span class="purse">${coin}${nf(p.coins)}</span>` : ''}</header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
    el.querySelector('.body').scrollTop = old;
  }

  const ONOFF = [['1', 'Bật'], ['0', 'Tắt']];
  const RAILS = [['slow', 'Chậm'], ['std', 'Chuẩn'], ['live', 'Nảy']], CLOTH = [['fast', 'Nhanh'], ['medium', 'Vừa'], ['slow', 'Chậm']];
  const ASSIST = [['full', 'Đầy đủ'], ['short', 'Ngắn'], ['none', 'Tắt']];
  UI.quick = function (q) {
    const lv = B.AI.LEVELS.map(l => [l.id, l.name]), T = B.Table;
    panel('Chơi nhanh',
      fld('Luật chơi', seg('q.game', [['8', '8 bi'], ['9', '9 bi'], ['10', '10 bi']], q.game), esc(B.Rules.GAMES[q.game].desc || '')) +
      fld('Đối thủ', seg('q.opp', [['ai', 'Máy'], ['human', 'Hai người cùng máy']], q.opp)) +
      (q.opp === 'ai' ? fld('Trình của máy', seg('q.level', lv, q.level), esc((B.AI.LEVELS.find(l => l.id === q.level) || {}).desc || '')) : fld('Tên người thứ nhất', `<input type="text" id="q-name1" maxlength="18" data-k="q.name1" value="${esc(q.name1 || H.myName())}">`, '', 'q-name1') + fld('Tên người thứ hai', `<input type="text" id="q-name2" maxlength="18" data-k="q.name2" value="${esc(q.name2)}">`, '', 'q-name2')) +
      fld('Chạm mấy ván', seg('q.raceTo', [1, 2, 3, 5, 7, 9].map(n => [n, n]), q.raceTo)) +
      fld('Cỡ bàn', seg('q.size', Object.keys(T.SIZES).map(k => [k, k.replace('ft', ' ft')]), q.size)) +
      fld('Miệng lỗ', seg('q.pocket', Object.keys(T.MOUTHS).map(k => [k, T.MOUTHS[k].name]), q.pocket)) +
      fld('Tốc độ nỉ', seg('q.cloth', [['fast', 'Nhanh'], ['medium', 'Vừa'], ['slow', 'Chậm']], q.cloth)) +
      fld('Băng', seg('q.rail', RAILS, q.rail || 'std'), 'Băng nảy thì bi đi được nhiều lượt bàn hơn.') +
      fld('Quyền phá', seg('q.breakRule', [['winner', 'Thắng được phá'], ['alternate', 'Phá luân phiên']], q.breakRule)) +
      fld('Gọi lỗ', seg('q.call', [['1', 'Có'], ['0', 'Không']], q.call ? 1 : 0), 'Khi bật, phải chỉ định bi và lỗ trước mỗi cú. Bi 8 cuối ván luôn phải gọi.') +
      fld('Đường ngắm', seg('q.assist', ASSIST, q.assist)),
      `<button class="btn pri" id="startQuick" data-act="startQuick">Vào bàn</button>`);
  };

  const POCK = k => ({ easy: 'lỗ rộng', standard: 'lỗ tiêu chuẩn', pro: 'lỗ siết' }[k] || '');
  const bracketHtml = br => `<div class="scroll"><div class="brk">${br.map((r, i) => `<div class="rd"><h4>${roundName(br.length, i)}</h4><div class="ms">${r.map(m => `<div class="mt ${m.me ? 'me' : ''}">${[['a', 'sa'], ['b', 'sb']].map(([k, s]) => `<div class="${m.winner == null ? '' : m.winner === m[k] ? 'w' : 'l'}"><span>${esc(m[k] || 'Chờ')}</span><b class="num">${m.winner == null ? '' : m[s]}</b></div>`).join('')}</div>`).join('')}</div></div>`).join('')}</div></div>`;
  const roundName = (n, i) => ['Chung kết', 'Bán kết', 'Tứ kết', 'Vòng 1/8'][n - 1 - i] || 'Vòng ' + (i + 1);
  UI.bracketHtml = bracketHtml;
  UI.tour = function (p, lv, cur, br, saved) {
    let top = '';
    if (cur) {
      const t = B.Career.TOURNAMENTS.find(x => x.id === p.tour.id) || {};
      top = `<h3 class="grp">${esc(t.name || 'Giải đang đánh')}</h3><p>${esc(cur.roundName || 'Vòng ' + cur.round)}: gặp <b>${esc(cur.opponent.name)}</b> (${esc(lvName(cur.opponent.level))}), chạm ${cur.cfg && cur.cfg.raceTo || t.raceTo}.</p>${bracketHtml(br)}
        <div class="row" style="padding:6px 0 10px"><button class="btn pri" id="playTour" data-act="playTour">${saved ? 'Đánh tiếp trận đang dở' : 'Vào trận'}</button><button class="btn bad" data-act="quitTour">Bỏ giải</button></div>`;
    }
    panel('Giải đấu', top + B.Career.TOURNAMENTS.map(t => {
      const lock = lv.level < (t.reqLevel || 0), poor = p.coins < t.entry, d = B.Career.tourLevels(p, t), opp = d.low === d.high ? lvName(d.low) : lvName(d.low) + ' đến ' + lvName(d.high).toLowerCase();
      return `<div class="li ${lock ? 'off' : ''}"><div><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p><div class="meta"><span>Đối thủ: <b>${esc(opp)}</b></span><span><b>${esc(B.Rules.GAMES[t.game].name)}</b>, chạm ${t.raceTo}</span><span>${t.size} người</span><span>Bàn ${esc(String(t.tableSize).replace('ft', ' ft'))}, ${POCK(t.pocket)}</span><span>Thưởng tới <b>${nf(t.prizes.reduce((a, b) => a + b, 0))}</b> xu</span><span>Phí <b>${t.entry ? nf(t.entry) + ' xu' : 'miễn phí'}</b></span></div>${d.hard && !lock && !(cur && p.tour.id === t.id) ? `<p class="hard">Giải này đang hơi quá sức: phần đông đối thủ là ${esc(lvName(d.mid).toLowerCase())}${d.played ? `, còn bạn thắng ${d.won} trên ${d.played} trận gần đây` : ''}. Vẫn đăng ký được.</p>` : ''}</div>
        <div class="act">${lock ? `<span class="mute">Mở ở cấp ${t.reqLevel}</span>` : `<button class="btn" data-act="joinTour" data-arg="${esc(t.id)}" ${cur || poor ? 'disabled' : ''}>${poor && !cur ? 'Chưa đủ xu' : 'Đăng ký'}</button>`}</div></div>`;
    }).join(''), '', p);
  };
  const lvName = id => { const l = B.AI.LEVELS.find(x => x.id === id); return l ? l.name : id; };
  UI.levelName = lvName;

  UI.practice = function (p) {
    const g = {}; B.Drills.LIST.forEach(d => (g[d.group] = g[d.group] || []).push(d));
    const got = B.Drills.LIST.reduce((s, d) => s + (p.drills[d.id] || 0), 0);
    panel('Luyện tập', `<div class="li"><div><h3>Bàn tự do</h3><p>Đặt bi tuỳ ý, thêm bớt bi, đánh lại cú vừa rồi, xem vệt chạy và số đo từng cú.</p></div><div class="act"><button class="btn pri" id="freeTable" data-act="free">Mở bàn tự do</button></div></div><p class="mute" style="padding-top:14px">Đã đạt ${got} trên ${B.Drills.LIST.length * 3} sao</p>` +
      Object.keys(g).map(k => `<h3 class="grp">${esc(k)}</h3>` + g[k].map(d => `<button class="li" data-act="drill" data-arg="${esc(d.id)}"><div><h3>${esc(d.name)}</h3><p>${esc(d.desc)}</p></div>${stars(p.drills[d.id] || 0)}</button>`).join('')).join(''));
  };

  const stick = l => `<svg class="stick" viewBox="0 0 600 22" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8.500h5v5H0z" fill="${esc(l.tip)}"/><path d="M5 8.500h9v5H5z" fill="#efe6d0"/><path d="M14 8.500L330 7v8L14 13.500z" fill="${esc(l.shaft)}"/><path d="M330 7h9v8h-9z" fill="${esc(l.ring)}"/><path d="M339 7l101-1v10l-101-1z" fill="${esc(l.forearm)}"/><path d="M440 6l95-1.200v12.400L440 16z" fill="${esc(l.wrap)}"/><path d="M535 4.800h7v12.400h-7z" fill="${esc(l.ring)}"/><path d="M542 4.800L592 4v14l-50-.8z" fill="${esc(l.butt)}"/><rect x="592" y="4" width="8" height="14" rx="3" fill="#17191a"/><path d="M5 9.500L592 6v1.600L5 10.600z" fill="#fff" opacity=".28"/></svg>`;
  UI.shop = function (p, lv, tab) {
    const C = B.Career, cues = C.CUES, cur = cues.find(c => c.id === p.cue) || cues[0];
    const rng = k => { const v = cues.map(c => c[k] || 0); return [Math.min(...v), Math.max(...v)]; };
    const r = { m: rng('maxSpeed'), e: rng('eff'), t: rng('tipFriction'), s: rng('squirt') };
    const spec = c => [['Lực tối đa', pct(c.maxSpeed, r.m[0] * .8, r.m[1]), 'm', c.maxSpeed], ['Độ nảy', pct(c.eff, r.e[0] * .9, r.e[1]), 'e'], ['Bám lơ', pct(c.tipFriction, r.t[0] * .8, r.t[1]), 't'], ['Ít lệch áp phê', pct(r.s[1] * 1.15 - c.squirt, 0, r.s[1] * 1.15 - r.s[0]), 's']];
    const sc = spec(cur);
    const facts = c => { let F = []; try { F = C.cueFacts ? C.cueFacts(c) || [] : []; } catch (e) { console.warn('cueFacts', e); } return F.length ? `<dl class="facts">${F.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>` : ''; };
    const have = (k, id) => k === 'cue' ? p.cues.includes(id) : owned(p, k, id);
    let body = `<div style="padding:4px 0 6px">${seg('shopTab', [['cue', 'Cơ'], ['cloth', 'Nỉ'], ['wood', 'Bàn gỗ']], tab)}</div>`;
    const btn = (k, o, on) => on ? '<span class="mute">Đang dùng</span>' : have(k, o.id) ? `<button class="btn" data-act="equip" data-arg="${k}:${esc(o.id)}">Dùng</button>` : lv.level < (o.level || 0) ? `<span class="mute">Mở ở cấp ${o.level}</span>` : `<button class="btn pri" data-act="buy" data-arg="${k}:${esc(o.id)}" ${p.coins < o.price ? 'disabled' : ''}>${coin}${nf(o.price)}</button>`;
    if (tab === 'cue') body += `<p class="mute" style="font-size:14px">Vạch xanh là cơ đang cầm: ${esc(cur.name)}.</p>` + cues.map(c => `<div class="cue"><div class="hd"><h3>${esc(c.name)}</h3>${c.kind !== 'play' && have('cue', c.id) && (c.kind === 'break' ? p.breakCue : p.jumpCue) === c.id ? `<span class="mute">${c.kind === 'break' ? 'Tự lấy khi phá bi' : 'Bấm Đổi cơ khi cần nhảy'}</span>` : btn('cue', c, p.cue === c.id)}</div>${stick(c.look)}<p>${esc(c.desc)}</p><div class="specs" style="margin-top:10px">${spec(c).map((s, i) => `<div>${s[0]}<div class="bar"><i style="width:${s[1]}%"></i></div><div class="bar" style="height:2px;background:none;margin-top:2px"><i class="cur" style="width:${sc[i][1]}%"></i></div></div>`).join('')}</div>${facts(c)}</div>`).join('');
    else {
      const L = tab === 'cloth' ? C.CLOTHS : C.TABLES, now = UI.themeOf(p);
      body += `<div class="themes">${L.map(o => `<div class="li"><i class="sw" style="background:${esc(o.cloth || now.cloth)};border-color:${esc(o.wood || now.wood)}"></i><h3>${esc(o.name)}</h3><div class="act">${btn(tab, o, now[tab + 'Id'] === o.id)}</div></div>`).join('')}</div>`;
    }
    panel('Tủ cơ', body, '', p);
  };
  const owned = (p, k, id) => p.themes.includes(id);
  UI.themeOf = p => ({ cloth: p.theme.cloth, wood: p.theme.wood, clothId: p.theme.clothId, woodId: p.theme.woodId });

  UI.profile = function (p, lv) {
    const rows = B.Career.summary(p), at = lv.need ? clamp(lv.into / lv.need, 0, 1) * 100 : 100;
    panel('Hồ sơ', `<div class="lvl"><span class="n" aria-label="Cấp ${lv.level}">${lv.level}</span><div><h3 style="font-size:28px">${esc(lv.title)}</h3><p class="mute">${lv.need ? `${nf(lv.into)} trên ${nf(lv.need)} điểm kinh nghiệm tới cấp ${lv.level + 1}` : 'Đã đạt cấp cao nhất'}</p></div><div class="xp"><i style="width:${at}%"></i></div></div>
      ${fld('Tên trên bảng điểm', `<input type="text" id="p-name" maxlength="18" data-k="name" value="${esc(p.name)}">`, '', 'p-name')}
      <dl class="stats">${rows.map(r => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd></div>`).join('')}</dl>
      <h3 class="grp">Thành tựu</h3><div class="ach">${B.Career.ACHIEVEMENTS.map((a, i) => `<div class="${p.achievements[a.id] ? 'on' : ''}">${ball(i % 15 + 1)}<b>${esc(a.name)}</b><span>${esc(a.desc)}${a.coins ? ` (+${nf(a.coins)} xu)` : ''}</span></div>`).join('')}</div>`, '', p);
  };

  UI.settings = function (s) {
    const sl = (k, l, v, a, b, st, n) => fld(l, `<input type="range" id="s-${k}" data-k="s.${k}" min="${a}" max="${b}" step="${st}" value="${v}">`, n, 's-' + k);
    panel('Cài đặt', sl('volume', 'Âm lượng', s.volume, 0, 1, .05) +
      fld('Tiếng quán', seg('s.ambience', ONOFF, s.ambience), 'Tiếng nền rất nhỏ như đang ngồi trong quán bida.') +
      fld('Đồ hoạ', seg('s.quality', [['low', 'Nhẹ'], ['medium', 'Vừa'], ['high', 'Đẹp']], s.quality), 'Chọn Nhẹ nếu hình bị giật.') +
      fld('Cách đánh', seg('s.stroke', [['set', 'Đặt lực rồi bấm Đánh'], ['pull', 'Kéo và thả']], s.stroke), 'Đặt lực: chạm thanh lực tới mức muốn, kéo để chỉnh tinh, rồi bấm nút Đánh. Kéo và thả: kéo ngón tay ra xa chỗ vừa chạm, xuống dưới, ngang hoặc chéo vào bàn, càng xa càng mạnh. Thả tay là đánh, kéo về chỗ cũ là thôi.') +
      sl('sens', 'Độ nhạy xoay cơ', s.sens, .3, 2.5, .1, 'Kéo ngang trên bàn để xoay cơ, kéo chậm thì xoay tinh hơn.') +
      sl('push', 'Độ nhạy đẩy cơ thật', s.push, .4, 2.5, .1, 'Dùng khi giữ phím cách hoặc chuột phải rồi đẩy chuột.') +
      fld('Tay thật', seg('s.realHand', ONOFF, s.realHand), 'Bật thì mỗi cú của bạn lệch ngẫu nhiên một chút như tay người: lực khoảng ±2%, hướng khoảng ±0,1°, đánh mạnh thì lệch thêm. Máy, Cú mẫu, Đánh lại và Xem lại không bị lệch thêm.') +
      (navigator.vibrate ? fld('Rung khi chạm bi', seg('s.haptic', ONOFF, s.haptic), 'Chỉ có trên điện thoại hỗ trợ rung.') : '') +
      fld('Quay chậm bi quyết định', seg('s.slowmo', ONOFF, s.slowmo), 'Chậm lại một nhịp khi bi ăn ván sắp rơi vào lỗ.') +
      fld('Góc nhìn mặc định', seg('s.view', VIEWS.map(v => [v[0], v[1]]), s.view)) +
      fld('Đường ngắm mặc định', seg('s.assist', ASSIST, s.assist), 'Đầy đủ: đường vẽ đã bù độ lệch do áp phê. Ngắn: chỉ vẽ theo hướng cơ, đánh áp phê phải tự bù, nên cơ ít lệch có lợi rõ.') +
      fld('Sao lưu', '<div class="row"><button class="btn" data-act="backup">Sao lưu hồ sơ</button><button class="btn" data-act="restore">Khôi phục</button></div>', 'Safari có thể xoá dữ liệu nếu 7 ngày bạn không mở game. Giữ một mã sao lưu để lấy lại xu, cấp, cơ và sao, hoặc để chuyển sang máy khác.') +
      fld('Dữ liệu', '<button class="btn bad" data-act="resetProfile">Xoá hồ sơ và chơi lại từ đầu</button>', UI.noSave ? 'Trình duyệt này đang chặn bộ nhớ (thường do chế độ ẩn danh), nên xu, cấp, cơ và trận dở sẽ mất khi đóng trang.' : 'Tiến trình được lưu trong trình duyệt này.'));
  };

  const TECH = [
    ['Cú dừng (stun)', 0, -.18, 'Đánh hơi dưới tâm, vừa đủ để bi cái trượt mà không xoáy lúc chạm. Chạm đầy bi thì bi cái đứng lại; chạm lệch thì nó đi vuông góc với đường bi mục tiêu.'],
    ['Cule', 0, .42, 'Đánh trên tâm. Bi cái lăn thuận nên sau va chạm vẫn chạy tới theo. Dùng khi cần bi cái đi theo bi mục tiêu hoặc bung cụm.'],
    ['Trô', 0, -.42, 'Đánh dưới tâm. Bi cái xoáy ngược, chạm xong thì kéo về. Xoáy ngược mòn dần do ma sát nỉ, nên bi mục tiêu càng xa càng phải đánh thấp và mạnh.'],
    ['Áp phê', .42, 0, 'Đánh lệch trái hoặc phải. Tác dụng rõ nhất khi bi cái chạm băng: áp phê thuận mở góc và chạy nhanh hơn, áp phê nghịch bó góc và chậm lại. Bi cái cũng lệch nhẹ khỏi hướng cơ. Mức ngắm Đầy đủ đã tính sẵn; ở mức Ngắn bạn phải tự bù, và cơ ít lệch giúp dễ hơn.'],
    ['Massé', .4, .1, 'Nâng cán cơ cao (phím E, từ 45 độ) và đánh lệch bên. Bi cái đi cong vòng qua bi cản. Càng dựng cơ, đường cong càng gắt.'],
    ['Nhảy bi (jump)', 0, .05, 'Nâng cơ từ 40 đến 60 độ, đánh gần tâm, dứt khoát. Bi cái nảy khỏi mặt đá và bay qua bi cản. Cơ nhảy nhẹ và ngắn giúp dễ hơn.']];
  UI.keysHtml = () => `<dl class="keys"><dt>Kéo ngang</dt><dd>Xoay cơ. Giữ Shift để xoay rất tinh.</dd><dt>Kéo dọc, lăn chuột</dt><dd>Chỉnh tầm máy quay, phóng to thu nhỏ.</dd><dt>Bấm vào bi</dt><dd>Ngắm nhanh vào bi đó. Bấm lỗ để gọi lỗ.</dd><dt>Lượt bàn</dt><dd>Con số dưới km/h: bi cái đặt ở vạch đầu bàn, chạy dọc bàn không vướng bi nào thì lăn được mấy chiều dài bàn, tính cả xoáy, nỉ và băng.</dd><dt>Thanh lực</dt><dd>Chạm để đặt mức lực, kéo để chỉnh từng chút, bấm − hoặc + để đổi 1%, rồi bấm Đánh. Đường ngắm luôn vẽ theo mức lực này. Trong Cài đặt có thể đổi sang kiểu kéo xuống rồi thả.</dd><dt>Phím cách hoặc chuột phải</dt><dd>Giữ, kéo chuột lùi rồi đẩy tới. Đẩy càng nhanh cú càng mạnh.</dd><dt>← →</dt><dd>Xoay cơ 0,05 độ.</dd><dt>↓ ↑, Enter</dt><dd>Thêm lực, bớt lực, đánh. Giữ Shift và lăn chuột cũng chỉnh lực.</dd><dt>W A S D, X</dt><dd>Dời điểm chạm, về tâm bi.</dd><dt>Q, E</dt><dd>Hạ, nâng cán cơ.</dd><dt>Z</dt><dd>Trả hướng cơ về trước lần bấm ngắm nhanh.</dd><dt>C</dt><dd>Xoa lơ.</dd><dt>1 2 3 4, V</dt><dd>Góc nhìn thứ nhất, thứ ba, trên cao, tự do; chuyển vòng.</dd><dt>T, hoặc nút Toàn bàn</dt><dd>Giữ để nhìn cả bàn từ trên, thả ra về góc cũ. Hướng cơ không đổi.</dd><dt>H</dt><dd>Đổi mức đường ngắm.</dd><dt>F</dt><dd>Tua nhanh khi bi đang chạy.</dd><dt>R</dt><dd>Đánh lại (luyện tập).</dd><dt>Esc</dt><dd>Tạm dừng.</dd></dl>`;
  // Bài vật lý giải thích từng kỹ thuật trong Hướng dẫn
  const TLINK = ['goccat', 'cule', 'cule', 'bang', 'cong', null];
  UI.theory = function () {
    const T = B.Theory, l = T.get(T.cur), el = $('panel');
    el.dataset.lesson = l ? l.id : ''; panel(l ? l.name : 'Vật lý', l ? T.lessonHtml(l.id, { seg }) : T.listHtml(ball), l ? T.footHtml(l.id) : '');
    if (l) T.mount(l.id); else T.unmount();
  };
  UI.guide = function () {
    const G = B.Rules.GAMES;
    panel('Hướng dẫn', `<div class="li"><div><h3>Tập từng bước trên bàn</h3><p>Thẻ nhắc lần lượt chỉ cách ngắm, đặt lực, đánh và xoáy. Thẻ gọi lỗ hiện khi bạn vào ván phải gọi lỗ.</p></div><div class="act"><button class="btn pri" id="tutOn" data-act="tutOn">Bắt đầu tập</button></div></div><h3 class="grp">Điểm chạm trên bi cái</h3>` + TECH.map((t, i) => `<div class="tech">${spinSvg(t[1], t[2])}<div><h3>${t[0]}</h3><p>${t[3]}</p>${TLINK[i] ? `<button class="lnk" data-act="lesson" data-arg="${TLINK[i]}" aria-label="Xem hình động: ${esc(B.Theory.get(TLINK[i]).name)}">Xem hình động</button>` : ''}</div></div>`).join('') +
      `<p style="padding:14px 0">Vòng đỏ nét đứt là giới hạn: chạm ngoài vòng, hoặc quên xoa lơ, đầu cơ sẽ trượt khỏi bi.</p><h3 class="grp">Điều khiển</h3>${UI.keysHtml()}<h3 class="grp">Luật tóm tắt</h3>` +
      ['8', '9', '10'].map(k => `<h3 style="font-size:22px;margin:12px 0 4px">${G[k].name}</h3><p>${esc(G[k].desc)}</p>`).join('') +
      `<h3 style="font-size:22px;margin:16px 0 6px">Luật chung</h3><ul class="law"><li>Cú phá phải làm rơi bi hoặc đẩy ít nhất 4 bi chạm băng.</li><li>Sau khi chạm bi mục tiêu, phải có bi rơi hoặc có bi chạm băng.</li><li>Bi cái rơi lỗ, văng khỏi bàn hoặc chạm sai bi là lỗi: đối thủ được đặt bi cái tự do.</li><li>9 và 10 bi: ngay sau cú phá được đẩy bi (push-out) tới chỗ bất kỳ, đối thủ chọn đánh hay trả lại.</li><li>9 và 10 bi: ba lỗi liên tiếp là thua ván.</li><li>8 bi: ăn bi 8 sai lỗ, quá sớm hoặc kèm lỗi là thua ván.</li></ul>`);
  };

  // ---------- thanh điều khiển ----------
  const VIEWS = UI.VIEWS = [['fp', 'Thứ nhất'], ['tp', 'Thứ ba'], ['top', 'Trên cao'], ['free', 'Tự do']];
  function buildRail() {
    $('rail').innerHTML = `<div class="ctl" id="ctl">
      <button class="spinbtn" id="spinBtn" data-act="spin" aria-label="Chọn điểm chạm trên bi cái"><span id="spinMini"></span><span><b id="spinName">Giữa bi</b><small id="spinMean"></small></span></button>
      <div class="el"><label class="cap" for="elev"><span id="elevL">Nâng cơ</span><b id="elevV">0°</b></label><input type="range" id="elev" data-k="elev" min="0" max="85" step="1" value="0"></div>
      <div class="fi"><span class="cap" id="fineL"><span>Xoay tinh</span><b id="fineV">0,00°</b></span><div class="fine" id="fine" role="slider" tabindex="0" aria-labelledby="fineL" aria-valuemin="0" aria-valuemax="360" aria-valuenow="0"></div></div>
      <div class="tools"><button class="btn keep" id="bView" data-act="view" title="Đổi góc nhìn (V)">${I.view}<span id="vView">Thứ ba</span><em>Nhìn</em></button><button class="btn keep" id="bAim" data-act="assist" title="Đường ngắm (H)">${I.aim}<span id="vAim">Đầy đủ</span><em>Ngắm</em></button>
        <button class="btn chk" id="bChalk" data-act="chalk" title="Xoa lơ (C)">${I.chalk}<span>Xoa lơ</span><em>Lơ</em><i id="chalkBar"></i></button><button class="btn" id="bCue" data-act="nextCue" title="Đổi cơ">${I.cue}<span>Đổi cơ</span><em>Cơ</em></button></div></div><div class="alt" id="alt" hidden></div>`;
    // Kéo thẳng trên bi nhỏ: chấm đi theo ngón nhưng chậm hơn, khỏi phải mở bảng to che bàn
    const m = $('spinMini'), btn = $('spinBtn'); let sp = null, dragged = false;
    m.addEventListener('pointerdown', e => { if (btn.disabled) return; dragged = false; const s = H.spinNow(); sp = { x: e.clientX, y: e.clientY, a: s.a, b: s.b }; try { m.setPointerCapture(e.pointerId); } catch (x) { /* */ } });
    m.addEventListener('pointermove', e => { if (!sp) return; const dx = e.clientX - sp.x, dy = e.clientY - sp.y; if (!dragged && Math.hypot(dx, dy) < 6) return; dragged = true; H.spin(sp.a + dx / 95, sp.b - dy / 95); });
    m.addEventListener('pointerup', () => { sp = null; }); m.addEventListener('pointercancel', () => { sp = null; });
    btn.addEventListener('click', e => { if (dragged) { dragged = false; e.stopPropagation(); } });
    const f = $('fine'); let on = null, x0 = 0;
    f.addEventListener('pointerdown', e => { on = e.clientX; f.setPointerCapture(e.pointerId); });
    f.addEventListener('pointermove', e => { if (on == null) return; const d = e.clientX - on; on = e.clientX; x0 += d; f.style.setProperty('--x', x0 % 14 + 'px'); H.fine(d); });
    f.addEventListener('pointerup', () => { on = null; }); f.addEventListener('pointercancel', () => { on = null; });
  }
  // Thanh lực. Vạch ngà = lực dự định (đường ngắm vẽ theo nó). Kiểu 'set': kéo vạch rồi bấm Đánh. Kiểu 'pull': kéo cơ xuống, thả là đánh; chạm để dời vạch.
  let stroke = 'set';
  const ZONES = [[.275, 12.5, 'nhẹ'], [.525, 40, 'vừa'], [.85, 65, 'mạnh'], [2, 92, 'phá']], zone = p => ZONES.find(z => p <= z[0])[2]; // [tới mức, chỗ đặt chữ %, tên]
  function buildPower() {
    const el = $('power');
    el.innerHTML = `<div class="hd"><span class="v" id="pwV">0%</span><span id="pwN"></span></div><small id="pwS"></small><small id="pwL" title="Bi cái đặt ở vạch đầu bàn, chạy dọc bàn không vướng bi nào thì lăn được chừng này. Một lượt là một chiều dài bàn."></small><div class="mid"><div class="zn" aria-hidden="true">${ZONES.map(z => `<span style="top:${z[1]}%">${z[2]}</span>`).join('')}</div><div class="pm"><button type="button" id="pwDn" tabindex="-1" aria-label="Bớt 1% lực">−<i>nhẹ</i></button><button type="button" id="pwUp" tabindex="-1" aria-label="Thêm 1% lực">+<i>mạnh</i></button></div><div class="trk" id="pwT" role="slider" tabindex="0" aria-label="Lực đánh" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="pwI"></i><svg viewBox="0 0 16 300" preserveAspectRatio="none" aria-hidden="true"><g id="pwC"><path d="M5.500 6h5v5h-5z" fill="#7cc0e6"/><path d="M5.500 11h5v7h-5z" fill="#f3ead6"/><path d="M5.500 18h5L12 300H4z" fill="#c99f63"/></g></svg><u></u><b id="pwM"></b></div></div><button class="btn pri" id="pwGo" data-act="shoot">Đánh</button><p id="pwH" hidden>Sắp hết chỗ. Kéo ngang hoặc chéo vào bàn để mạnh thêm.</p>`;
    const T = $('pwT'); let id = null, x0 = 0, y0 = 0, mv = false, near = false, val0 = 0, now = 0, span = 1;
    // Kéo và thả: tính theo quãng ngón tay rời khỏi chỗ đặt, mỗi px như nhau ở mọi hướng và mọi mức, 280 px là hết sức (rãnh dài thì hơn).
    // Hướng đang kéo mà sắp chạm mép màn hình thì hiện gợi ý kéo ngang hoặc chéo vào bàn; phía đó luôn đủ chỗ tới 100%.
    const val = e => clamp(Math.hypot(e.clientX - x0, e.clientY - y0) / span, 0, 1), hint = e => {
      const dx = e.clientX - x0, dy = e.clientY - y0, d = Math.hypot(dx, dy) || 1, rx = dx > 0 ? (innerWidth - x0) / dx : dx < 0 ? x0 / -dx : Infinity, ry = dy > 0 ? (innerHeight - y0) / dy : dy < 0 ? y0 / -dy : Infinity, room = Math.min(rx, ry) * d; // tới mép theo hướng đang kéo
      $('pwH').hidden = !(room < span && room - d < Math.max(44, room * .4));
    }, abs = e => { const r = T.getBoundingClientRect(); return clamp((e.clientY - r.top) / r.height, 0.02, 1); };
    // Kiểu 'set': chạm thì vạch nhảy tới đó, kéo thì chỉnh tương đối, tối đa 0,35% mỗi px nên rãnh ngắn vẫn đặt được từng phần trăm.
    // Chạm ngay chỗ vạch đang đứng (hoặc chạm vào con số) thì chỉ nắm lấy vạch, không làm nó nhảy.
    const plan = v => { now = clamp(v, 0.02, 1); H.power('plan', now); }, cur = () => H.spinNow().power;
    // Kéo quá 10% rồi đưa tay về dưới 6% là đổi ý: thả ra không đánh. Cú nhẹ kéo thẳng tới 3–6% thì vẫn đánh.
    const H0 = $('pwH').innerHTML; let top = 0; const back = v => top > .1 && v < .06, setHint = s => { const e = $('pwH'); if (e._t !== s) { e._t = s; e.innerHTML = s; } };
    UI.powerCancel = () => { if (id == null) return; const i = id; id = null; $('pwH').hidden = true; try { el.releasePointerCapture(i); } catch (x) { /* */ } };
    el.addEventListener('pointerdown', e => {
      if (id != null || e.target.closest('button') || !H.power('start', 0)) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; mv = false; top = 0; setHint(H0); span = Math.max(280, T.clientHeight * .86); try { el.setPointerCapture(id); } catch (x) { /* */ } e.preventDefault();
      if (stroke !== 'set') return; const r = T.getBoundingClientRect(), on = e.clientY > r.top - 8 && e.clientY < r.bottom + 8; now = cur(); near = on && Math.abs(e.clientY - r.top - now * r.height) < 9; if (on && !near) plan(abs(e)); val0 = now;
    });
    el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (stroke === 'set' ? Math.abs(e.clientY - y0) > 2 : Math.hypot(e.clientX - x0, e.clientY - y0) > 5) mv = true; if (!mv) return; if (stroke === 'set') return plan(val0 + (e.clientY - y0) * Math.min(.0035, 1 / T.clientHeight)); const v = val(e); top = Math.max(top, v); H.power('move', v); if (back(v)) { setHint('<b>Thả để huỷ</b>'); $('pwH').hidden = false; } else { setHint(H0); hint(e); } });
    el.addEventListener('pointerup', e => { if (e.pointerId !== id) return; id = null; $('pwH').hidden = true; if (stroke === 'set') { if (near && !mv) plan(abs(e)); return; } if (!mv) H.power('plan', abs(e)); else if (back(val(e))) H.power('cancel', 0); else H.power('end', val(e)); });
    el.addEventListener('pointercancel', e => { if (e.pointerId === id) { id = null; $('pwH').hidden = true; H.power('cancel', 0); } });
    // −1, +1: giữ thì lặp
    for (const [b, d] of [['pwDn', -1], ['pwUp', 1]]) {
      const q = $(b); let t = 0; const stop = () => { clearTimeout(t); t = 0; }, go = ms => { if (!H.power('start', 0)) return stop(); H.power('step', d); t = setTimeout(() => go(60), ms); };
      q.addEventListener('mousedown', e => e.preventDefault()); q.addEventListener('contextmenu', e => e.preventDefault());
      q.addEventListener('pointerdown', e => { if (e.button) return; try { q.setPointerCapture(e.pointerId); } catch (x) { /* */ } stop(); go(420); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) q.addEventListener(n, stop); window.addEventListener('blur', stop);
      q.addEventListener('click', e => { if (!e.detail && H.power('start', 0)) H.power('step', d); }); // trình đọc màn hình
    }
  }
  UI.powerCancel = () => {};
  UI.setStroke = m => { stroke = m; $('power').classList.toggle('set', m === 'set'); };
  const txt = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
  // Màn chật thì quãng lăn chỉ hiện trong lúc chỉnh lực và 1,5 giây sau đó. hold: tay còn đang kéo.
  let adjT = 0; UI.adjusting = hold => { clearTimeout(adjT); const c = document.body.classList; c.add('adj'); if (!hold) adjT = setTimeout(() => c.remove('adj'), 1500); };
  UI.setLaps = v => { txt('pwL', v == null ? '' : v < .05 ? '< 0,1 lượt bàn' : `≈ ${f1(v)} lượt bàn`); valueText(); };
  const valueText = () => { const T = $('pwT'), t = [$('pwV').textContent, $('pwN').textContent, $('pwS').textContent, $('pwL').textContent].filter(Boolean).join(', '); if (T.getAttribute('aria-valuetext') !== t) T.setAttribute('aria-valuetext', t); };
  let pwKey = null; // chữ và vị trí không đổi thì không đụng tới DOM
  UI.setPower = (plan, drag, spd, slip) => { const key = [plan, drag, slip ? 1 : Math.round((spd || 0) * 1000), stroke].join(); if (key === pwKey) return; pwKey = key; $('power').classList.toggle('slip', !!slip); if (plan == null) { txt('pwV', '–'); txt('pwN', ''); txt('pwS', ''); $('pwM').style.top = '0%'; $('pwI').style.height = '0%'; $('power').classList.remove('hot'); return; } const p = drag == null ? plan : drag; txt('pwV', Math.round(p * 100) + '%'); $('pwM').style.top = plan * 100 + '%'; $('pwI').style.height = (stroke === 'set' ? plan : drag || 0) * 100 + '%'; $('pwC').setAttribute('transform', `translate(0 ${(drag || 0) * 250})`); $('power').classList.toggle('hot', p > .85); $('pwT').setAttribute('aria-valuenow', Math.round(p * 100)); txt('pwN', zone(p)); txt('pwS', slip ? 'Dễ trượt cơ' : f1(spd * 3.6) + ' km/h'); valueText(); };
  UI.setSpin = (a, b, elev) => { $('spinMini').innerHTML = spinSvg(a, b); $('spinBtn').setAttribute('aria-label', 'Điểm chạm trên bi cái: ' + UI.spinName(a, b, elev)); txt('spinName', UI.spinName(a, b, elev)); txt('spinMean', UI.spinMean(a, b, elev)); const p = $('spinPad'); if (p) { p.innerHTML = spinSvg(a, b, true); txt('spinBig', UI.spinName(a, b, elev)); txt('spinWhy', UI.spinMean(a, b, elev)); } };
  let elKey = null, dirKey = null;
  UI.setElev = (deg, eff) => { const e = $('elev'); if (+e.value !== deg) e.value = deg; const key = deg + ',' + eff.toFixed(1); if (key === elKey) return; elKey = key; txt('elevV', Math.round(eff) + '°'); const f = eff > 4.5 && eff > deg + 1.5; txt('elevL', f ? 'Vướng, tự nâng' : 'Nâng cơ'); $('elevL').title = f ? 'Cán cơ vướng băng hoặc bi phía sau nên phải nâng ' + Math.round(eff) + '°' : ''; };
  UI.setDir = d => { const v = ((d * 180 / Math.PI) % 360 + 360) % 360; if (v.toFixed(2) === dirKey) return; dirKey = v.toFixed(2); txt('fineV', f1(v, 2) + '°'); $('fine').setAttribute('aria-valuenow', v.toFixed(2)); };
  UI.setChalk = c => { $('chalkBar').style.width = c * 100 + '%'; $('bChalk').classList.toggle('low', c < .4); $('bChalk').setAttribute('aria-label', 'Xoa lơ, còn ' + Math.round(c * 100) + '%'); };
  UI.setView = (v, a) => { txt('vView', (VIEWS.find(x => x[0] === v) || ['', ''])[1]); txt('vAim', a === 'full' ? 'Ngắm đủ' : a === 'short' ? 'Ngắm ngắn' : 'Không ngắm'); $('bAim').setAttribute('aria-label', 'Đường ngắm: ' + $('vAim').textContent); $('bView').setAttribute('aria-label', 'Góc nhìn: ' + $('vView').textContent); };
  UI.setCueName = n => { $('bCue').title = 'Đổi cơ, đang cầm: ' + n; $('bCue').setAttribute('aria-label', $('bCue').title); };
  UI.enable = on => { $('rail').classList.toggle('dim', !on); $('power').classList.toggle('dim', !on); if (!on) UI.spinPop(false); $('ctl').querySelectorAll('input,button:not(.keep)').forEach(b => { b.disabled = !on; }); };
  UI.alt = html => { const on = !!html; $('ctl').hidden = on; $('alt').hidden = !on; $('alt').innerHTML = html || ''; document.body.classList.toggle('alt', on); $('rail').classList.toggle('alt-on', on); if (on) { UI.spinPop(false); $('power').classList.add('dim'); } };
  UI.spinPop = function (open, a, b, elev) {
    const el = $('spinpop'); if (open == null) open = el.hidden;
    if (!open) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = `<div class="pad" id="spinPad"></div><div class="row"><span><b class="num" id="spinBig"></b><small id="spinWhy"></small></span><span class="row"><button class="btn" data-act="spinCenter">Về tâm</button><button class="btn pri" data-act="spin">Xong</button></span></div>`;
    const pad = $('spinPad'); let on = false;
    const mv = e => { const r = pad.getBoundingClientRect(), k = r.width / 200 * 94; H.spin((e.clientX - r.left - r.width / 2) / k, -(e.clientY - r.top - r.height / 2) / k); };
    pad.addEventListener('pointerdown', e => { on = true; pad.setPointerCapture(e.pointerId); mv(e); }); pad.addEventListener('pointermove', e => on && mv(e)); pad.addEventListener('pointerup', () => { on = false; });
    UI.setSpin(a, b, elev);
  };
  UI.MAXO = MAXO;

  // ---------- bảng điểm ----------
  let hudKey = '';
  UI.hud = function (d) {
    const key = JSON.stringify(d); if (key === hudKey) return; hudKey = key;
    const pause = `<button class="btn sq" data-act="pause" aria-label="Tạm dừng">${I.pause}</button>`, purse = `<span class="purse">${coin}${nf(d.coins)}</span>`;
    const el = $('top');
    if (d.task) { el.className = ''; el.innerHTML = `${pause}<div class="task"><h2>${esc(d.task.name)}</h2><p>${esc(d.task.desc)}</p></div>${d.task.stars == null ? '<span></span>' : stars(d.task.stars)}`; return; }
    const bl = (ids, on) => `<div class="balls">${ids.map(i => `<span class="${on.includes(i) ? '' : 'gone'}">${ball(i)}</span>`).join('')}</div>`;
    const pl = i => { const p = d.players[i]; return `<div class="pl ${i ? 'r' : ''} ${d.turn === i ? 'on' : ''}"><i class="tip"></i><div class="in"><div class="nm">${esc(p.name)}</div>${p.balls ? bl(p.balls, d.left) : p.sub ? `<div class="balls"><span>${esc(p.sub)}</span></div>` : ''}</div><div class="sc" aria-label="${p.score} ván">${p.score}</div></div>`; };
    el.className = d.shared ? 'hasmid' : d.players[0].balls ? 'hasgrp' : '';
    el.innerHTML = `${pause}<div class="board">${pl(0)}<div class="mid"><b>Chạm ${d.raceTo}</b>${d.shared ? bl(d.shared, d.left) : `Ván ${d.rackNo}`}</div>${pl(1)}</div>${purse}`;
  };
  let stT = 0;
  UI.status = function (s, kind, hold) { const e = $('status'); clearTimeout(stT); e.className = kind || ''; e.textContent = s || ''; if (hold) stT = setTimeout(() => { e.textContent = ''; H.statusDone && H.statusDone(); }, hold); };
  UI.coins = function (label, coins, xp) { const d = document.createElement('div'); d.innerHTML = `${coin}<span>${esc(label)}</span><b class="num">+${nf(coins)}</b>`; if (!coins) d.innerHTML = `<span>${esc(label)}</span><b class="num">+${nf(xp)} KN</b>`; $('coins').append(d); setTimeout(() => d.remove(), 2900); };
  let ntT = 0;
  UI.note = function (s) { const e = $('note'); clearTimeout(ntT); e.textContent = s || ''; if (s) ntT = setTimeout(() => { e.textContent = ''; }, 4500); };
  UI.replayBar = (rates, r, info) => `<div class="rp"><button class="btn sq" id="rpPlay" data-act="rpPlay" aria-label="Chạy hoặc dừng">${I.pause}</button><input type="range" id="rpT" data-k="rpT" min="0" max="1000" step="1" value="0" aria-label="Vị trí trong cú đánh"><span class="num" id="rpS">0,0 giây</span></div><p class="rpw">${info}</p><div class="row"><div class="seg" role="radiogroup" data-k="rpRate" aria-label="Tốc độ xem lại">${rates.map(x => `<button type="button" role="radio" data-v="${x[0]}" aria-checked="${x[0] === r}">${x[1]}</button>`).join('')}</div><button class="btn" data-act="view">${I.view}Đổi góc</button><button class="btn pri" data-act="stopReplay">Thôi xem lại</button></div>`;
  UI.replayAt = (u, sec, play) => { const e = $('rpT'); if (!e) return; if (document.activeElement !== e || play) e.value = u * 1000; txt('rpS', f1(sec) + ' giây'); const b = $('rpPlay'); if (b._p !== play) { b._p = play; b.innerHTML = play ? I.pause : I.play; } };
  UI.corner = html => { const c = $('corner'); if (c._h !== html) { const m = c.contains(document.activeElement) ? UI.focusMark() : null; c._h = html; c.innerHTML = html; if (m) back(m, c); } };
  UI.callBar = c => `<div class="call"><span class="g">Gọi</span><button data-act="callBall" aria-label="Đổi bi đã gọi, đang gọi bi ${c.ball}">${c.ball ? ball(c.ball) : 'bi?'}</button><button data-act="callPocket" aria-label="Đổi lỗ đã gọi">${c.pocket == null ? 'lỗ?' : pkIcon(c.pocket) + UI.pocketName(c.pocket)}</button><button data-act="callSafe" aria-pressed="${!!c.safety}">Thủ</button></div>`;
  UI.peekBtn = () => `<button class="btn" id="peek" tabindex="-1" title="Giữ để nhìn toàn bàn từ trên (T)" aria-label="Giữ để nhìn toàn bàn từ trên">${I.table}<span>Giữ: toàn bàn</span></button>`;
  UI.cbtn = (act, icon, label, on) => `<button class="btn ${on ? 'on' : ''}" data-act="${act}" ${on != null ? `aria-pressed="${!!on}"` : ''}>${I[icon] || ''}<span>${label}</span></button>`;
  const keep = (id, html) => { const e = $(id); if (e._h !== html) { e._h = html; e.innerHTML = html; } };
  // Thẻ nhắc lần đầu chơi: k = phần cần chỉ tới (viền sáng), passive = thẻ chỉ để đọc
  UI.tip = t => { document.body.dataset.tut = t ? t.k : ''; keep('tip', t ? `<b>${t.title}</b><p class="full">${t.text}</p><p class="mini">${t.mini}</p>${t.key ? `<div class="lg">${LEG}</div>` : ''}<div class="row"><span class="mute">${t.n}</span><button class="btn" data-act="tutOff" aria-label="Bỏ hướng dẫn">Bỏ<span>&nbsp;hướng dẫn</span></button><button class="btn pri" data-act="tutNext">${t.key || t.k === 'call' ? 'Đã hiểu' : 'Tiếp'}</button></div>` : ''); };
  const ln = (c, d, w) => `<svg viewBox="0 0 34 12" aria-hidden="true"><path d="M1 6h32" stroke="${c}" stroke-width="${w || 3}" ${d ? 'stroke-dasharray="6 4"' : ''}/></svg>`;
  const LEG = `<span>${ln('#fff')}bi cái</span><span>${ln('#ffc64a', 0, 4)}bi bị đánh</span><span>${ln('#bfe6ff', 1)}bi cái sau khi chạm</span><span><svg viewBox="0 0 34 12" aria-hidden="true"><ellipse cx="17" cy="6" rx="14" ry="5" fill="#bfe6ff44" stroke="#bfe6ff" stroke-width="1.500"/></svg>chỗ bi cái dừng</span>`;
  UI.coach = a => { if (a) UI.note(''); keep('coach', a ? `<div><b>${esc(a.what)}</b><p>${esc(a.tip)}</p></div>${a.ly ? `<button class="btn sq" data-act="coachWhy" data-arg="${a.ly}" aria-label="Vì sao? Xem bài vật lý ${esc(B.Theory.get(a.ly).name)}" title="Vì sao? Xem bài vật lý">${I.help}</button>` : ''}<button class="btn sq" data-act="coachOff" aria-label="Đóng phân tích">${I.close}</button>` : ''); };
  UI.tablesHtml = (T, code, f, msg) => `${fld('Tốc độ nỉ', seg('f.cloth', CLOTH, f.cloth))}${fld('Băng', seg('f.rail', RAILS, f.rail))}
    ${fld('Lưu thế này', '<div class="two"><input type="text" id="tbName" maxlength="28" placeholder="Tên thế bi"><button class="btn pri" data-act="tbSave">Lưu</button></div>', 'Thế đang bày luôn tự lưu, lần sau vào Bàn tự do vẫn còn.', 'tbName')}
    <button class="btn" data-act="tbReset">${I.rack}Về thế mặc định</button>
    ${T.length ? `<div class="tb">${T.map((t, i) => `<div><span>${esc(t.name)}</span><button class="btn" data-act="tbOpen" data-arg="${i}">Mở</button><button class="btn" data-act="tbShare" data-arg="${i}">Lấy mã</button><button class="btn sq" data-act="tbDel" data-arg="${i}" aria-label="Xoá ${esc(t.name)}">${I.close}</button></div>`).join('')}</div>` : '<p class="mute" style="padding:10px 0">Chưa lưu thế nào.</p>'}
    ${fld('Mã để gửi', `<div class="two"><input type="text" id="tbCode" readonly value="${esc(code)}"><button class="btn" data-act="tbCopy">Sao chép</button></div>`, '', 'tbCode')}
    ${fld('Dán mã', '<div class="two"><input type="text" id="tbIn" placeholder="BIDA1-…" autocomplete="off" spellcheck="false"><button class="btn" data-act="tbLoad">Mở mã</button></div>', '', 'tbIn')}<p id="tbMsg" role="status">${esc(msg || '')}</p>`;
  UI.stars = stars; UI.coinIcon = coin;
  UI.metrics = m => `<div class="met">${m.map(x => `<span>${x[0]} <b>${x[1]}</b></span>`).join('')}</div>`;
  UI.tray = on => `<div class="tray">${Array.from({ length: 15 }, (_, i) => `<button data-act="toggleBall" data-arg="${i + 1}" class="${on.includes(i + 1) ? 'on' : ''}" aria-pressed="${on.includes(i + 1)}" aria-label="Bi ${i + 1}">${ball(i + 1)}</button>`).join('')}</div>`;

  // ---------- hai tab cùng mở ----------
  // Nằm trên cả hộp thoại thường, chỉ đóng được bằng một trong hai nút.
  // Trình duyệt cũ không có showModal: hiện bằng thuộc tính open, CSS lo phần đè lên trang
  const openD = d => { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }, shutD = d => { if (d.close) d.close(); else d.removeAttribute('open'); }, isOpen = d => d.hasAttribute('open');
  UI.away = function (cb) {
    let d = $('away'); if (!cb) { if (d) { d.onclose = null; shutD(d); d.remove(); } return; }
    d = document.createElement('dialog'); d.id = 'away'; d.setAttribute('aria-labelledby', 'awayT');
    d.innerHTML = '<div><h2 id="awayT">Game đang mở ở tab khác</h2><p>Tab này đã tạm dừng và không lưu gì nữa, để khỏi ghi đè xu, cơ và thế bi của tab kia. Nếu dùng tiếp ở đây, game lấy bản lưu mới nhất.</p><div class="foot"><button class="btn pri" data-a="1">Dùng tiếp ở tab này</button><button class="btn" data-a="">Về menu</button></div></div>';
    document.body.append(d); d.onclick = e => { const b = e.target.closest('[data-a]'); if (b) cb(!!b.dataset.a); }; d.oncancel = e => e.preventDefault(); d.onclose = () => openD(d); openD(d); d.querySelector('button').focus({ preventScroll: true });
  };

  // ---------- hộp thoại trong trang ----------
  let dlgRes = null;
  UI.dialog = function (o) {
    const d = $('dlg'), from = isOpen(d) ? d._from : UI.focusMark(); d._from = from; if (dlgRes) { const r = dlgRes; dlgRes = null; r(null); } if (isOpen(d)) shutD(d);
    d.className = o.wide ? 'wide' : '';
    d.innerHTML = `<div><h2>${esc(o.title)}</h2>${o.html || ''}<div class="foot">${o.buttons.map((b, i) => `<button class="btn ${b.kind || ''}" data-r="${esc(b.id)}" >${esc(b.label)}</button>`).join('')}</div></div>`;
    openD(d);
    d.scrollTop = 0; d.querySelector('.foot button').focus({ preventScroll: true });
    const t0 = performance.now(); // phím Esc vừa mở hộp thoại không được đóng luôn nó
    return new Promise(res => {
      dlgRes = res;
      const done = v => { if (dlgRes !== res) return; dlgRes = null; shutD(d); if (!document.activeElement || document.activeElement === document.body) back(from); res(v); };
      // Esc hai lần liền: Chrome đóng hộp thoại dù đã chặn. Coi như chọn nút an toàn, hoặc mở lại nếu bắt buộc phải chọn.
      d.onclose = () => { if (dlgRes !== res || d.open) return; if (o.esc !== undefined) done(o.esc); else { d.showModal(); d.querySelector('.foot button').focus({ preventScroll: true }); } };
      d.oncancel = e => { e.preventDefault(); if (o.esc !== undefined && performance.now() - t0 > 200) done(o.esc); };
      d.onclick = e => { const b = e.target.closest('[data-r]'); if (b) { H.sound && H.sound('click'); done(b.dataset.r); } };
    });
  };
  // Mã nằm trong ô chữ, chỉ gồm chữ số nên an toàn; phần xem trước dựng bằng textContent vì dữ liệu do người khác dán vào.
  UI.backupHtml = (code, file) => `<p>Chép mã này và cất ở nơi khác, ví dụ ghi chú hay tin nhắn cho chính mình. Mã chứa cả hồ sơ, giải đang đánh và thế bi ở Bàn tự do.</p><label class="lb" for="bkCode">Mã sao lưu</label><textarea id="bkCode" readonly rows="4" spellcheck="false">${esc(code)}</textarea><div class="row"><button class="btn pri" data-act="bkCopy">Sao chép mã</button>${file ? '<button class="btn" data-act="bkFile">Tải tệp</button>' : ''}</div><p id="bkMsg" role="status"></p>`;
  UI.restoreHtml = () => `<p>Dán mã sao lưu. Bạn được xem trước, chưa có gì bị thay.</p><label class="lb" for="bkIn">Mã sao lưu</label><textarea id="bkIn" rows="4" placeholder="BIDAHS1-…" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><div class="row"><button class="btn pri" data-act="bkCheck">Xem trước</button><label class="btn file" for="bkPick">Chọn tệp<input type="file" id="bkPick" accept=".txt,text/plain"></label></div><p id="bkMsg" role="status"></p><div id="bkPrev" hidden><table><thead><tr><td></td><th scope="col">Đang có</th><th scope="col">Trong mã</th></tr></thead><tbody id="bkRows"></tbody></table><p id="bkWhen" class="mute"></p><p id="bkLeft" hidden></p><p>Hồ sơ đang có sẽ bị thay hết, không lấy lại được trừ khi bạn đã sao lưu.</p><button class="btn bad" id="bkOk" data-act="bkApply">Thay bằng hồ sơ trong mã</button></div>`;
  UI.restorePreview = function (a, b, t, left) {
    const L = $('bkLeft'); L.hidden = !left.length; L.textContent = left.length ? `Đang dở trên máy này: ${left.join('; ')}. Thay hồ sơ thì phần này bị bỏ.` : '';
    const el = (n, s) => { const e = document.createElement(n); e.textContent = s; return e; }, st = p => Object.values(p.drills || {}).reduce((x, y) => x + y, 0), lv = p => B.Career.levelOf(p.xp).level, body = $('bkRows'); body.textContent = '';
    for (const [n, f] of [['Tên', p => p.name], ['Cấp', p => String(lv(p))], ['Xu', p => nf(p.coins)], ['Số cơ', p => String(p.cues.length)], ['Sao luyện tập', p => String(st(p))]]) { const r = document.createElement('tr'), h = el('th', n); h.scope = 'row'; r.append(h, el('td', f(a)), el('td', f(b))); body.append(r); }
    $('bkWhen').textContent = t ? 'Sao lưu lúc ' + new Date(t).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : '';
  };
  UI.dialogOpen = () => isOpen($('dlg'));
  UI.closeDialog = () => { const d = $('dlg'); if (dlgRes) { const r = dlgRes; dlgRes = null; r(null); } if (isOpen(d)) shutD(d); };
  UI.pauseHtml = s => `${fld('Đường ngắm', seg('assistNow', ASSIST, s.assist))}${fld('Âm lượng', `<input type="range" id="pz-vol" data-k="s.volume" min="0" max="1" step="0.05" value="${s.volume}">`, '', 'pz-vol')}<details style="margin-top:12px"><summary style="min-height:44px;cursor:pointer;font-weight:600;line-height:44px">Xem phím điều khiển</summary>${UI.keysHtml()}</details>`;
  UI.fatal = function (title, text) { const b = $('boot'); document.body.dataset.screen = 'boot'; b.innerHTML = `<strong style="font-size:44px">${esc(title)}</strong><p style="max-width:46ch">${esc(text)}</p>`; };
})(globalThis.Bida = globalThis.Bida || {});
