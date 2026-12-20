// VERSION: v0.8.0 — 2026-12-19 — 조리법(D.TECH)별 미니게임: 굽기·끓이기(타이밍, 끓이기는 2번 멈춤)·썰기(박자)·튀기기(온도)·반죽(연타, 신규)·마력 주입(룬). 조리법 레벨(opts.level)이 오를수록 빠르고 좁고 길어진다 (v0.4.0 — 조리법 삭제에 맞춰 D.TECH → D.COOK (미니게임 id: heat·cut·oil·magic)
// v0.1.0: 웹 테스트 버전 첫 빌드: 조리 미니게임 4종 (박자·타이밍·온도 유지·룬 입력)
// MG.run(el, techId, opts{zone,title,index,total,level}) → Promise<'P' | 'G' | 'M' | 'ABORT'>
// 미니게임 배치(금색 칸 위치, 룬 순서)는 실력 요소라 Math.random을 쓴다. 게임 경제 난수(g.rng)와는 분리.
(function () {
  'use strict';
  const MG = { active: null };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GRADE_TEXT = { P: 'PERFECT!', G: 'GOOD', M: 'MISS' };

  MG.abort = () => { if (MG.active) MG.active.abort(); };

  MG.run = (el, cookId, opts) => new Promise((resolve) => {
    const D = window.AWR_DATA, AU = window.AWR_AUDIO;
    const level = opts.level || 1;
    const tech = D.techParams(cookId, level);          // 조리법 레벨에 맞는 난이도 (data.js TECH/techParams)
    const zoneOut = opts.zone || 1;                     // 화덕·아이템·요리 등급이 주는 판정 배율
    const zone = zoneOut * tech.zone;                   // 판정 범위 = 바깥 배율 × 레벨 배율
    if (window.AWR_LOG) window.AWR_LOG('MINIGAME', '시작', { tech: cookId, level, game: tech.game, zone: Math.round(zone * 100) / 100 });
    let done = false, judged = false, raf = 0;
    const cleanups = [];
    const on = (target, ev, fn, o) => { target.addEventListener(ev, fn, o); cleanups.push(() => target.removeEventListener(ev, fn, o)); };
    const finish = (gr) => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      cleanups.forEach((f) => f());
      MG.active = null;
      resolve(gr);
    };
    MG.active = { abort: () => finish('ABORT'), techId: cookId };

    const head = `<div class="mg-head"><span class="mg-step">${opts.index + 1}/${opts.total}</span><b>${tech.name} <small>LV${level}</small></b><span class="mg-dish">${opts.title}</span></div>`;
    const judge = (gr) => {
      if (judged) return;
      judged = true;
      cancelAnimationFrame(raf);
      const box = document.createElement('div');
      box.className = `mg-result r-${gr}`;
      box.textContent = GRADE_TEXT[gr];
      el.appendChild(box);
      (gr === 'P' ? AU.sfx.perfect : gr === 'G' ? AU.sfx.good : AU.sfx.miss)();
      setTimeout(() => finish(gr), 420);
    };
    const isKey = (e, ...codes) => codes.includes(e.code) || codes.includes(e.key);

    // ── 타이밍: 왕복하는 바늘을 금색 칸에서 멈춘다 (굽기 1번·끓이기 2번) ──
    function timing() {
      const stops = tech.stops || 1, pw = Math.min(0.5, tech.perfect * zone), gw = Math.min(0.9, tech.good * zone), period = 1.6 / tech.speed;
      const res = [];
      let center = 0, pos = 0, t0 = 0, needle = null;
      const setup = () => {
        center = 0.25 + Math.random() * 0.6;
        el.innerHTML = head +
          `<div class="mg-bar"><i class="z-good" style="left:${(center - gw / 2) * 100}%;width:${gw * 100}%"></i>` +
          `<i class="z-perf" style="left:${(center - pw / 2) * 100}%;width:${pw * 100}%"></i><i class="needle"></i></div>` +
          `<button class="btn big mg-hit" type="button">${tech.name} 멈추기 <kbd>Space</kbd></button>` +
          `<p class="mg-tip">바늘이 금색 칸에 들어올 때 누르세요${stops > 1 ? ` · ${res.length + 1}/${stops}번째` : ''}</p>`;
        needle = el.querySelector('.needle');
        t0 = performance.now();
        const btn = el.querySelector('.mg-hit'), bar = el.querySelector('.mg-bar');
        const h = () => hit();
        btn.addEventListener('click', h); bar.addEventListener('pointerdown', h);
      };
      const finishStop = (gr) => {
        res.push(gr);
        if (res.length >= stops) {
          const score = res.reduce((s2, r) => s2 + (r === 'P' ? 2 : r === 'G' ? 1 : 0), 0) / (2 * stops);
          judge(score >= 0.85 ? 'P' : score >= 0.5 ? 'G' : 'M');
        } else { AU.sfx[gr === 'P' ? 'perfect' : gr === 'G' ? 'good' : 'miss'](); setup(); }
      };
      const hit = () => { if (judged) return; const d = Math.abs(pos - center); finishStop(d <= pw / 2 ? 'P' : d <= gw / 2 ? 'G' : 'M'); };
      const loop = (now) => {
        if (judged) return;
        const t = (now - t0) / 1000;
        const ph = (t / period) % 2;
        pos = ph < 1 ? ph : 2 - ph;
        if (needle) needle.style.left = `${pos * 100}%`;
        if (t > period * 4) { finishStop('M'); }
        if (!judged) raf = requestAnimationFrame(loop);
      };
      setup();
      raf = requestAnimationFrame(loop);
      on(window, 'keydown', (e) => { if (isKey(e, 'Space')) { e.preventDefault(); if (!e.repeat) hit(); } });
    }

    // ── 박자: 다가오는 조각이 선에 닿을 때 누른다 (썰기·반죽) ──
    function rhythm() {
      const n = Math.round(tech.notes), gap = 0.55 / tech.speed, lead = 1.1, travel = 1.1, hitX = 0.14;
      const times = Array.from({ length: n }, (_, i) => lead + i * gap + (i ? Math.random() * 0.12 - 0.06 : 0));
      const winP = 0.075 * zone, winG = 0.16 * zone;
      el.innerHTML = head +
        `<div class="mg-lane"><i class="hitline" style="left:${hitX * 100}%"></i>${times.map((_, i) => `<b class="note" data-i="${i}"></b>`).join('')}</div>` +
        `<button class="btn big mg-hit" type="button">${tech.name}! <kbd>Space</kbd></button>` +
        `<p class="mg-tip">조각이 선에 닿는 순간 누르세요</p>`;
      const notes = [...el.querySelectorAll('.note')];
      const res = new Array(n).fill(null);
      const t0 = performance.now();
      const mark = (i, gr) => { res[i] = gr; notes[i].classList.add(`n-${gr}`); if (gr !== 'M') AU.sfx.note(); };
      const end = () => {
        const score = res.reduce((s, r) => s + (r === 'P' ? 2 : r === 'G' ? 1 : 0), 0) / (2 * n);
        judge(score >= 0.85 ? 'P' : score >= 0.5 ? 'G' : 'M');
      };
      const loop = (now) => {
        const t = (now - t0) / 1000;
        notes.forEach((nt, i) => {
          const x = hitX + ((times[i] - t) / travel) * (1 - hitX);
          nt.style.left = `${clamp(x, -0.1, 1.05) * 100}%`;
          if (res[i] == null && t - times[i] > winG) mark(i, 'M');
        });
        if (res.every((r) => r != null)) { end(); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const hit = () => {
        const t = (performance.now() - t0) / 1000;
        let best = -1, bd = 1e9;
        times.forEach((tt, i) => { if (res[i] == null && Math.abs(t - tt) < bd) { bd = Math.abs(t - tt); best = i; } });
        if (best < 0) return;
        if (bd <= winP) mark(best, 'P');
        else if (bd <= winG) mark(best, 'G');
        else if (bd <= 0.3) mark(best, 'M');
      };
      on(el.querySelector('.mg-hit'), 'click', hit);
      on(el.querySelector('.mg-lane'), 'pointerdown', hit);
      on(window, 'keydown', (e) => { if (isKey(e, 'Space')) { e.preventDefault(); if (!e.repeat) hit(); } });
    }

    // ── 온도 유지: 누르면 오르고 떼면 내려간다 (튀기기) ──
    function hold() {
      const w = Math.min(0.35, tech.band * zone), lo = 0.55, hi = lo + w, need = tech.need, limit = tech.limit;
      el.innerHTML = head +
        `<div class="mg-therm"><i class="band" style="left:${lo * 100}%;width:${w * 100}%"></i><i class="fill"></i><i class="needle"></i></div>` +
        `<div class="mg-prog"><i></i></div>` +
        `<button class="btn big mg-hit" type="button">꾹 누르고 있기 <kbd>Space</kbd></button>` +
        `<p class="mg-tip">기름 온도를 금색 칸 안에 붙잡아 두세요. 너무 뜨거우면 탑니다</p>`;
      const fill = el.querySelector('.fill'), needle = el.querySelector('.needle'), prog = el.querySelector('.mg-prog i');
      let temp = 0.15, vel = 0, holding = false, inBand = 0;
      const t0 = performance.now();
      let last = t0;
      const loop = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const el2 = (now - t0) / 1000;
        vel = clamp(vel + (holding ? 1.6 : -1.3) * dt, -0.6, 0.7);
        temp = clamp(temp + vel * dt, 0, 1.05);
        if (temp >= lo && temp <= hi) inBand += dt;
        fill.style.width = `${temp * 100}%`;
        needle.style.left = `${Math.min(temp, 1) * 100}%`;
        prog.style.width = `${Math.min(1, inBand / need) * 100}%`;
        if (temp >= 1) { judge('M'); return; }
        if (inBand >= need) { judge(el2 <= limit * 0.56 ? 'P' : 'G'); return; }
        if (el2 > limit) { judge('M'); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const btn = el.querySelector('.mg-hit');
      on(btn, 'pointerdown', (e) => { e.preventDefault(); holding = true; });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => on(btn, ev, () => { holding = false; }));
      on(window, 'keydown', (e) => { if (isKey(e, 'Space')) { e.preventDefault(); holding = true; } });
      on(window, 'keyup', (e) => { if (isKey(e, 'Space')) holding = false; });
    }

    // ── 룬 입력: 화살표를 순서대로 (마력 주입) ──
    function sequence() {
      const dirs = ['←', '↑', '→', '↓'];
      const keyMap = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3 };
      const seq = Array.from({ length: Math.round(tech.len) }, () => Math.floor(Math.random() * 4));
      const limit = tech.time * zoneOut;
      el.innerHTML = head +
        `<div class="mg-runes">${seq.map((d, i) => `<b class="rune" data-i="${i}">${dirs[d]}</b>`).join('')}</div>` +
        `<div class="mg-timer"><i></i></div>` +
        `<div class="mg-pad">${dirs.map((d, i) => `<button class="btn" type="button" data-d="${i}" aria-label="${['왼쪽', '위', '오른쪽', '아래'][i]}">${d}</button>`).join('')}</div>` +
        `<p class="mg-tip">룬을 순서대로 입력하세요 (방향키 또는 버튼)</p>`;
      const runes = [...el.querySelectorAll('.rune')], bar = el.querySelector('.mg-timer i');
      const t0 = performance.now();
      let idx = 0;
      const loop = (now) => {
        const t = (now - t0) / 1000;
        bar.style.width = `${Math.max(0, 1 - t / limit) * 100}%`;
        if (t > limit) { judge('M'); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const input = (d) => {
        if (judged) return;
        if (d === seq[idx]) {
          runes[idx].classList.add('lit'); idx++; AU.sfx.note();
          if (idx === seq.length) judge((performance.now() - t0) / 1000 <= limit * 0.55 ? 'P' : 'G');
        } else { runes[idx].classList.add('bad'); judge('M'); }
      };
      el.querySelectorAll('.mg-pad button').forEach((b) => on(b, 'click', () => input(+b.dataset.d)));
      on(window, 'keydown', (e) => { if (e.key in keyMap) { e.preventDefault(); if (!e.repeat) input(keyMap[e.key]); } });
    }

    // ── 연타: 제한 시간 안에 정해진 횟수만큼 두드린다 (반죽) ──
    function mash() {
      const need = tech.taps, limit = tech.time * zoneOut;
      el.innerHTML = head +
        `<div class="mg-prog big"><i></i></div><div class="mg-timer"><i></i></div>` +
        `<button class="btn big mg-hit" type="button">${tech.name}! 두드리기 <kbd>Space</kbd></button>` +
        `<p class="mg-tip">${need}번 두드리세요 (버튼·Space 연타)</p>`;
      const prog = el.querySelector('.mg-prog i'), bar = el.querySelector('.mg-timer i');
      const t0 = performance.now();
      let n = 0;
      const loop = (now) => {
        const t = (now - t0) / 1000;
        bar.style.width = `${Math.max(0, 1 - t / limit) * 100}%`;
        if (t > limit) { judge('M'); return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const tap = () => {
        if (judged) return;
        n++; AU.sfx.note();
        prog.style.width = `${Math.min(1, n / need) * 100}%`;
        if (n >= need) judge((performance.now() - t0) / 1000 <= limit * 0.6 ? 'P' : 'G');
      };
      on(el.querySelector('.mg-hit'), 'pointerdown', (e) => { e.preventDefault(); tap(); });
      on(window, 'keydown', (e) => { if (isKey(e, 'Space')) { e.preventDefault(); if (!e.repeat) tap(); } });
    }

    ({ timing, rhythm, hold, sequence, mash })[tech.game]();
  });

  window.AWR_MG = MG;
})();
