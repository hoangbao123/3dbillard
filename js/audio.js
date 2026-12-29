// Âm thanh tổng hợp WebAudio. Mẫu được dựng một lần vào AudioBuffer rồi phát lại với âm lượng, cao độ, phổ theo tốc độ va chạm.
(function (B) {
  'use strict';
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  const MAX_VOICES = 26, MAX_BURST = 7; // tổng số âm cùng lúc; số click bi-bi trong 25 ms (lúc phá)
  let ctx = null, bus = null, master = null, wet = null, amb = null, ambOn = false, vol = 0.8, S = null, voices = [], recent = [], rollN = null, baseT = null, baseAt = 0, baseClock = 0;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a);

  const curve = v => Math.pow(v, 1.3);       // âm lượng cảm nhận
  function buf(dur, fn) {
    const sr = ctx.sampleRate, n = Math.ceil(dur * sr), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let pk = 0;
    fn(d, sr, n); const f = Math.min(n, sr * 0.004 | 0); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); if (pk) for (let i = 0; i < n; i++) d[i] /= pk; return b;
  }
  // tổng các mode tắt dần: [tần số, biên độ, thời gian tắt (s)] cộng xung tiếp xúc
  const modes = (d, sr, list, t0, k) => { const s = Math.round((t0 || 0) * sr); for (const [f, a, tau] of list) { const w = 2 * Math.PI * f / sr, e = Math.exp(-1 / (tau * sr)); let g = a * (k || 1); const ph = Math.random() * 0.6; for (let i = s; i < d.length && Math.abs(g) > 1e-5; i++) { d[i] += g * Math.sin(w * (i - s) + ph) * Math.min(1, (i - s) / (sr * 0.00012)); g *= e; } } };
  // nhiễu qua lọc thông thấp một cực + tắt dần
  const burst = (d, sr, fc, a, tau, t0, hp) => { const k = 1 - Math.exp(-2 * Math.PI * fc / sr), h = hp ? 1 - Math.exp(-2 * Math.PI * hp / sr) : 0; let y = 0, l = 0, g = a; const e = Math.exp(-1 / (tau * sr)); for (let i = Math.round((t0 || 0) * sr); i < d.length; i++) { y += k * (Math.random() * 2 - 1 - y); l += h * (y - l); d[i] += (y - l) * g; g *= e; } };

  function build() {
    const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    S = {
      // bi phenolic, chạm mạnh: xung tiếp xúc ~0,15 ms, "tách" khô, phổ dồn 3-9 kHz, tắt trong 1-3 ms
      hard: many(4, () => buf(0.03, (d, sr) => { const k = rnd(0.97, 1.03); modes(d, sr, [[2850 * k, 0.62, 0.0020], [4700 * k, 0.95, 0.0016], [7100 * k, 1.0, 0.0011], [10400 * k, 0.60, 0.0007], [1450 * k, 0.30, 0.0024]]); burst(d, sr, 14000, 0.9, 0.00032, 0, 1500); })),
      // chạm nhẹ: tiếp xúc dài hơn (~0,35 ms) nên trầm và mềm hơn
      soft: many(4, () => buf(0.04, (d, sr) => { const k = rnd(0.97, 1.03); modes(d, sr, [[1750 * k, 0.8, 0.0030], [2850 * k, 0.6, 0.0022], [4400 * k, 0.22, 0.0012], [880 * k, 0.32, 0.0036]]); burst(d, sr, 4200, 0.35, 0.0007, 0, 600); })),
      // băng cao su: "bụp" trầm + rung gỗ thành bàn 500-1200 Hz để loa nhỏ vẫn nghe rõ
      rail: many(3, () => buf(0.22, (d, sr) => { const k = rnd(0.94, 1.06); modes(d, sr, [[96 * k, 0.40, 0.032], [152 * k, 0.36, 0.024], [262 * k, 0.30, 0.017], [540 * k, 0.95, 0.017], [790 * k, 0.80, 0.013], [1120 * k, 0.55, 0.009]]); burst(d, sr, 520, 0.6, 0.010); burst(d, sr, 1500, 1.1, 0.007, 0, 450); })),
      // đầu da + thân gỗ
      cue: many(3, () => buf(0.14, (d, sr) => { const k = rnd(0.97, 1.03); modes(d, sr, [[640 * k, 0.8, 0.009], [1180 * k, 0.7, 0.007], [2150 * k, 0.45, 0.0042], [3500 * k, 0.2, 0.002], [210 * k, 0.45, 0.016]]); burst(d, sr, 3200, 0.7, 0.0022); })),
      miscue: many(2, () => buf(0.22, (d, sr) => { modes(d, sr, [[1750, 0.5, 0.012], [2900, 0.45, 0.009], [4650, 0.3, 0.006], [520, 0.4, 0.014]]); burst(d, sr, 7500, 1.1, 0.03, 0.002, 1800); modes(d, sr, [[980, 0.3, 0.012]], 0.035); })),
      slate: many(2, () => buf(0.18, (d, sr) => { modes(d, sr, [[165, 1, 0.022], [390, 0.5, 0.014], [920, 0.34, 0.008], [2100, 0.2, 0.003]]); burst(d, sr, 1500, 0.8, 0.005); })),
      rim: many(2, () => buf(0.12, (d, sr) => { modes(d, sr, [[310, 0.8, 0.013], [760, 0.5, 0.008], [1500, 0.25, 0.004]]); burst(d, sr, 1800, 0.9, 0.006); })),
      // rơi lỗ: chạm viền da, xuống túi, vài tiếng lạch cạch nhỏ dần
      drop: many(4, () => buf(0.75, (d, sr) => { const th = (t, g) => { modes(d, sr, [[115, 1, 0.03], [205, 0.7, 0.022], [430, 0.35, 0.012]], t, g); burst(d, sr, 700, 1.3 * g, 0.016, t); }; const cl = (t, g) => modes(d, sr, [[1500, 0.5, 0.004], [2450, 0.6, 0.0032], [4100, 0.4, 0.002], [700, 0.35, 0.007]], t, g); burst(d, sr, 1300, 0.5, 0.010); th(0.075, 1); let t = 0.105 + rnd(0, 0.03), g = 0.55; for (let i = 0; i < 5; i++) { cl(t, g); if (i < 3) th(t + 0.004, g * 0.4); t += rnd(0.045, 0.11); g *= rnd(0.45, 0.7); } })),
      floor: buf(1.3, (d, sr) => { let t = 0, g = 1, dt = 0.36; for (let i = 0; i < 6; i++) { modes(d, sr, [[125, 1, 0.03], [270, 0.6, 0.02], [640, 0.4, 0.01], [1500, 0.2, 0.004]], t, g); burst(d, sr, 1600, g * 0.8, 0.006, t); t += dt; dt *= 0.64; g *= 0.55; } })
    };
    S.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); { const d = S.noise.getChannelData(0); let y = 0; for (let i = 0; i < d.length; i++) { y = 0.985 * y + 0.17 * (Math.random() * 2 - 1); d[i] = y; } const f = 4000; for (let i = 0; i < f; i++) { const t = i / f; d[d.length - f + i] = d[d.length - f + i] * (1 - t) + d[i] * t; } }
  }
  // iOS có thêm trạng thái 'interrupted' (cuộc gọi, chuyển app). Cứ chưa chạy là xin chạy lại; bị từ chối thì chờ lần chạm sau.
  function wake() { if (!ctx || ctx.state === 'running') return; try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ } }
  function init() {
    try {
      if (ctx && ctx.state === 'closed') ctx = null;
      if (ctx) { wake(); return true; }
      if (!AC) return false; ctx = new AC({ latencyHint: 'interactive' });
      // bus -> nén nhẹ -> chặn đỉnh -> âm lượng. WaveShaper thẳng tới 0,72 rồi cong dần, tuyệt đối không vượt 0,95 nên không bao giờ vỡ tiếng;
      // âm lượng đặt SAU bộ chặn để màu tiếng giống nhau ở mọi mức.
      bus = ctx.createGain(); bus.gain.value = 1; const cmp = ctx.createDynamicsCompressor(); cmp.threshold.value = -10; cmp.knee.value = 8; cmp.ratio.value = 4; cmp.attack.value = 0.001; cmp.release.value = 0.09;
      const PRE = 6, pre = ctx.createGain(), lim = ctx.createWaveShaper(), cv0 = new Float32Array(8193); pre.gain.value = 1.12 / PRE; // bù gain để tiếng lẻ đủ to
      for (let i = 0; i < 8193; i++) { const x = (i / 4096 - 1) * PRE, m = Math.abs(x); cv0[i] = Math.sign(x) * (m < 0.72 ? m : 0.72 + 0.23 * Math.tanh((m - 0.72) / 0.23)); } lim.curve = cv0; lim.oversample = 'none';
      master = ctx.createGain(); master.gain.value = curve(vol); bus.connect(cmp); cmp.connect(pre); pre.connect(lim); lim.connect(master); master.connect(ctx.destination);
      // vang phòng ngắn, ấm
      const n = ctx.sampleRate * 0.7 | 0, ir = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (0.45 - 0.35 * t) * (Math.random() * 2 - 1 - y); d[i] = i < 300 ? 0 : y * Math.pow(1 - t, 3.2) * 0.35; } }
      const cv = ctx.createConvolver(); cv.buffer = ir; wet = ctx.createGain(); wet.gain.value = 0.32; wet.connect(cv); cv.connect(bus);
      build();
      const src = ctx.createBufferSource(); src.buffer = S.noise; src.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.3; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140; const g = ctx.createGain(); g.gain.value = 0; src.connect(lp); lp.connect(hp); hp.connect(g); g.connect(bus); src.start(); rollN = { lp, g }; if (ambOn) ambience(true);
      wake(); return true;
    } catch (e) { ctx = null; return false; }
  }
  function voice(list, gain, o) {
    o = o || {}; if (!ctx || gain < 0.002) return; const now = ctx.currentTime; voices = voices.filter(v => v.end > now);
    if (voices.length >= MAX_VOICES) { let m = voices[0]; for (const v of voices) if (v.gain < m.gain) m = v; if (m.gain >= gain) return; try { m.src.stop(); } catch (e) { } voices.splice(voices.indexOf(m), 1); }
    const b = Array.isArray(list) ? list[Math.random() * list.length | 0] : list, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = (o.rate || 1) * rnd(0.985, 1.015); g.gain.value = gain; let h = s;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(o.lp, ctx.sampleRate * 0.45); f.Q.value = 0.4; h.connect(f); h = f; } h.connect(g); h = g;
    if (ctx.createStereoPanner && o.x != null) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.x * 0.35, -0.5, 0.5); h.connect(p); h = p; }
    h.connect(bus); if (o.wet !== 0) { if (o.wet != null) { const w = ctx.createGain(); w.gain.value = o.wet; h.connect(w); h = w; } h.connect(wet); } const t = Math.max(now, o.at || 0); s.start(t); voices.push({ src: s, gain, end: t + b.duration });
  }
  // event cùng khung hình được rải lại đúng khoảng cách thời gian vật lý
  function when(e) { const c = performance.now(); if (baseT == null || c - baseClock > 10 || e.t < baseT) { baseT = e.t || 0; baseClock = c; baseAt = ctx.currentTime; } return baseAt + clamp((e.t || 0) - baseT, 0, 0.05); }
  // Âm lượng theo tốc độ: luỹ thừa, mốc đặt ở tốc độ lớn nhất thật sự gặp (bi, băng 12 m/s; đầu cơ 13 m/s) nên cú mạnh không chạm trần
  const loud = (v, top, p) => Math.pow(Math.min(v / top, 1.15), p);
  function play(e) {
    if (!ctx || !e || ctx.state !== 'running') return; const at = when(e), v = Math.abs(e.v != null ? e.v : e.speed || 0), x = e.x;
    switch (e.type) {
      case 'ball': { if (v < 0.012) return; const f = 1 - Math.exp(-v / 3.5), g = loud(v, 12, 0.6) * 1.35; recent = recent.filter(r => Math.abs(at - r.at) < 0.025); if (recent.length >= MAX_BURST || (recent.length > 2 && g < recent[0].g * 0.35)) return; recent.push({ at, g }); recent.sort((a, b) => b.g - a.g); const k = g / Math.sqrt(1 + (recent.length - 1) * 0.7), h = Math.pow(f, 0.45), o = { at, x, wet: 0.45 }; if (h > 0.25) voice(S.hard, k * h, Object.assign({ lp: 3500 + 14000 * f, rate: 0.97 + 0.06 * f }, o)); voice(S.soft, k * (1 - 0.75 * h), Object.assign({ lp: 2200 + 6000 * f }, o)); break; }
      case 'cushion': if (v < 0.03) return; voice(S.rail, loud(v, 12, 0.66) * (e.kind === 'jaw' ? 1.05 : 1.2), { at, x, lp: 900 + 2600 * (1 - Math.exp(-v / 4)), rate: e.kind === 'jaw' ? 1.18 : 1 }); break;
      case 'cue': if (e.miscue) voice(S.miscue, 0.2 + 0.8 * loud(v, 13, 0.7), { at, x }); else voice(S.cue, Math.max(0.03, loud(v, 13, 0.72) * 1.15), { at, x, lp: 1100 + 9000 * (1 - Math.exp(-v / 5)) }); break;
      case 'pocket': { const p = e.x == null && e.pocket != null ? [-1, -1, 1, 1, 0, 0][e.pocket] : x; voice(S.drop, 0.34 + 0.8 * loud(v, 12, 0.7), { at, x: p, lp: 1800 + 1800 * v }); break; }
      case 'rim': voice(S.rim, Math.max(0.02, loud(v, 10, 0.75) * 1.1), { at, x, lp: 900 + 1400 * v }); break;
      case 'bounce': voice(S.slate, loud(v, 5, 0.8) * 1.05, { at, x, lp: 800 + 2500 * v }); break;
      case 'off': voice(S.floor, 0.75, { at: at + 0.25, x }); break;
    }
  }
  function roll(sum) { if (!rollN || !ctx) return; const s = clamp((sum || 0) / 6, 0, 1), t = ctx.currentTime; rollN.g.gain.setTargetAtTime(s < 0.002 ? 0 : 0.13 * Math.pow(s, 0.75), t, 0.06); rollN.lp.frequency.setTargetAtTime(280 + 700 * s, t, 0.08); }
  // Nền quán rất nhỏ: hơi máy lạnh, tiếng rì rầm xa, thỉnh thoảng một cú chạm bi ở bàn khác. Mặc định tắt.
  function ambience(on) {
    ambOn = !!on; if (!ctx) return; const t = ctx.currentTime; if (!ambOn) { if (amb) { clearTimeout(amb.id); amb.g.gain.setTargetAtTime(0, t, 0.4); const a = amb; amb = null; setTimeout(() => { for (const n of a.n) try { n.stop(); } catch (e) { /* */ } a.g.disconnect(); }, 2500); } return; } if (amb) return;
    const g = ctx.createGain(), n = []; g.gain.value = 0; g.gain.setTargetAtTime(0.55, t, 1.5); g.connect(bus);
    const layer = (type, f, q, a, rate, wob, dep) => { const s = ctx.createBufferSource(), k = ctx.createBiquadFilter(), v = ctx.createGain(); s.buffer = S.noise; s.loop = true; s.playbackRate.value = rate; k.type = type; k.frequency.value = f; k.Q.value = q; v.gain.value = a; s.connect(k); k.connect(v); v.connect(g); s.start(0, Math.random() * 2.5); n.push(s); if (wob) { const o = ctx.createOscillator(), d = ctx.createGain(); o.frequency.value = wob; d.gain.value = a * dep; o.connect(d); d.connect(v.gain); o.start(); n.push(o); } };
    layer('lowpass', 170, 0.4, 0.016, 0.8, 0.07, 0.25); layer('bandpass', 380, 1.6, 0.016, 1, 0.31, 0.6); layer('bandpass', 620, 2.2, 0.012, 1.13, 0.47, 0.75); layer('bandpass', 980, 2.5, 0.007, 0.9, 0.23, 0.7);
    amb = { g, n, id: 0 }; const me = amb, far = () => { if (amb !== me) return; if (ctx.state === 'running' && !(globalThis.document && document.hidden)) { const x = rnd(-1.4, 1.4), o = { x, lp: rnd(1100, 2000), wet: 2 }; voice(S.soft, rnd(0.02, 0.04), o); if (Math.random() < 0.5) voice(S.soft, rnd(0.012, 0.025), Object.assign({ at: ctx.currentTime + rnd(0.15, 0.7) }, o)); } me.id = setTimeout(far, rnd(4000, 13000)); }; me.id = setTimeout(far, rnd(3000, 8000));
  }
  function tone(f, t, d, g, type) { const o = ctx.createOscillator(), a = ctx.createGain(), n = ctx.currentTime + t; o.type = type || 'sine'; o.frequency.value = f; a.gain.setValueAtTime(0.0001, n); a.gain.exponentialRampToValueAtTime(g, n + 0.008); a.gain.exponentialRampToValueAtTime(0.0001, n + d); o.connect(a); a.connect(bus); a.connect(wet); o.start(n); o.stop(n + d + 0.02); }
  function ui(name) {
    if (!ctx || ctx.state !== 'running') return;
    if (name === 'click') voice(S.cue, 0.13, { lp: 3500, rate: 1.7 });
    else if (name === 'coin') { tone(1318, 0, 0.12, 0.10, 'triangle'); tone(1976, 0.07, 0.35, 0.10, 'triangle'); }
    else if (name === 'win') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tone(f, i * 0.11, 0.7, 0.13, 'triangle'); tone(f / 2, i * 0.11, 0.6, 0.06); });
    else if (name === 'lose') [392, 349.23, 293.66].forEach((f, i) => tone(f, i * 0.19, 0.6, 0.12, 'triangle'));
    else if (name === 'foul') { tone(233, 0, 0.2, 0.15, 'triangle'); tone(185, 0.15, 0.36, 0.15, 'triangle'); }
  }
  B.Audio = { init, play, ui, roll, ambience, setVolume(v) { vol = clamp(+v || 0, 0, 1); if (master) master.gain.setTargetAtTime(curve(vol), ctx.currentTime, 0.02); }, get ready() { return !!ctx && ctx.state === 'running'; } };
})(globalThis.Bida = globalThis.Bida || {});
