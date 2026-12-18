// VERSION: v0.1.0 — 2026-12-18 — 웹 테스트 버전 첫 빌드: WebAudio로 합성한 효과음 (외부 음원 없음)
(function () {
  'use strict';
  const A = { ctx: null, on: true };
  A.init = () => {
    if (A.ctx) return;
    try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { A.ctx = null; }
  };
  A.tone = (freq, dur = 0.08, type = 'square', vol = 0.04, delay = 0) => {
    if (!A.on || !A.ctx) return;
    try {
      const t0 = A.ctx.currentTime + delay;
      const o = A.ctx.createOscillator(), g = A.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(A.ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 소리는 실패해도 게임은 계속 */ }
  };
  const seq = (notes, step = 0.07, type = 'square', vol = 0.04) => notes.forEach((f, i) => A.tone(f, step * 1.2, type, vol, i * step));
  A.sfx = {
    click: () => A.tone(660, 0.04, 'square', 0.025),
    buy: () => seq([520, 780], 0.05),
    perfect: () => seq([880, 1320], 0.05, 'square', 0.035),
    good: () => A.tone(660, 0.08, 'triangle', 0.05),
    miss: () => A.tone(140, 0.18, 'sawtooth', 0.04),
    note: () => A.tone(990, 0.03, 'square', 0.02),
    line: (i) => A.tone(440 * Math.pow(2, i / 6), 0.06, 'square', 0.03),
    coin: () => seq([988, 1319], 0.06, 'square', 0.035),
    big: () => seq([523, 659, 784, 1047], 0.06, 'square', 0.04),
    fever: () => seq([523, 659, 784, 1047, 1319], 0.07, 'square', 0.045),
    discover: () => seq([392, 523, 659, 784, 1047, 784, 1047], 0.09, 'triangle', 0.06),
    angry: () => seq([220, 160], 0.1, 'sawtooth', 0.04),
    bell: () => seq([1568, 1175], 0.12, 'triangle', 0.05),
    warn: () => seq([880, 660, 880, 660], 0.08, 'square', 0.03),
  };
  window.AWR_AUDIO = A;
})();
