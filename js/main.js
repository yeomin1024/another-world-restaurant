// VERSION: v0.5.1 — 강화 밸런스 반영 (v0.5.0 — 2026-12-18 — 유행 여러 개·기간제(재료 또는 맛), 재료 특성 칩·유행 강조, 숙련 강화 탭, 레시피 등급 배지, 등급 10단계
// v0.4.0: 조리법·단계 삭제, 연구(구성 재료+맛내는 재료, 개수 제한 없음, '이상한 ○○' 변형 레시피), 손님이 흘리는 부분 단서,
//   재료+맛 유행, 돌발 손님(진상·미식가·먹튀), 한가한 시간 건너뛰기·손님이 다 가면 마감
// v0.3.0: 메뉴 1개로 시작해 단계별로 레시피를 늘리는 흐름, 연구 '재료+조리법', 시장 '필요한 만큼 사기',
//   가게 닫기·재료 소진 자동 마감, 메뉴별 반응·조언, 꼭 필요한 정보만 남긴 화면(설정 창·탭 단계 공개)
// v0.2.0: 첫 플레이 튜토리얼 연결(TUT: 시작·건너뛰기·장사 중 일시정지), 타이틀 상환 안내를 실제 일정에서 계산
// v0.1.1: 피버 게이지 규칙(onGrade), 주문표 부분 갱신(updateService), 자동 조리 디버그 훅(DBG.auto)
// v0.1.0: 게임 흐름(준비→장사→정산)·화면·입력·저장
// 연구/학습용 프로토타입이다. 상태 G는 순수 JSON이라 저장·핫리로드에 그대로 쓴다.
(function () {
  'use strict';
  const D = window.AWR_DATA, C = window.AWR_CORE, S = window.AWR_SPR, SC = window.AWR_SCENE, MG = window.AWR_MG, AU = window.AWR_AUDIO;
  const { Log, ING, REC } = C;
  const B = D.BAL;
  const VERSION = 'v0.5.1';
  const SAVE_KEY = 'awr.save.v3';   // v0.5.0: 유행·숙련 구조가 바뀌어 이전 저장은 읽지 않는다
  const PREF_KEY = 'awr.prefs.v1';
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let G = null;
  let TUT = null; // 튜토리얼 (boot에서 생성, js/tutorial.js)
  const ui = { tab: 'market', sel: [], seasonSel: [], research: null, panelMode: null, ticketSig: '', bdQ: [], bdBusy: false, logOpen: false, tutDone: false, open: {} };

  // ───────────────────────── 공통 조각 ─────────────────────────
  const ic = (name, pal, size) => S.img(S.icon(name, pal), size || 16, 'ic');
  const dishName = (rid) => (G.known[rid] && G.known[rid].name) || C.recOf(G, rid).name;
  const seatCount = () => (G.upgrades.seats2 ? 8 : G.upgrades.seats1 ? 6 : 4);
  const menuSlots = () => (G.upgrades.menu5 ? 5 : B.menuSlots);
  const trendsText = () => C.activeTrends(G).map((t) => `${t.def.name}/${t.phase.name}x${t.phase.mult}/D-${t.phase.left}`).join(' | ');
  const tierBadge = (tier) => `<span class="tierb" style="--c:${D.RARITY[tier].color}">${D.RARITY[tier].name}</span>`;
  // 재료 슬롯. 지금 유행에 걸리는 재료는 금빛 테두리 + '유행' 표시로 강조한다
  function ingSlot(id, o = {}) {
    const it = ING[id];
    const hits = G && G.trends && !o.plain ? C.ingTrendHits(G, id) : [];
    return `<span class="slot rar-${it.rar}${o.golden ? ' golden' : ''}${hits.length ? ' hot' : ''}"${hits.length ? ` title="유행: ${esc(hits.map((t) => t.def.name).join(', '))}"` : ''}>${S.img(S.ing(id, o.golden), o.size || 40)}` +
      `${o.qty != null ? `<em>${o.qty}</em>` : ''}${o.q ? `<i class="q">${'★'.repeat(o.q)}</i>` : ''}${o.fresh != null ? `<i class="fr${o.fresh <= 1 ? ' low' : ''}">${o.fresh >= 99 ? '∞' : 'D-' + Math.ceil(o.fresh)}</i>` : ''}${hits.length ? '<i class="hotmark">유행</i>' : ''}</span>`;
  }
  // 재료 특성 칩: 구성/맛내기 · 종류 · 맛(수치) · 원소. 유행 조건에 해당하는 칩은 강조(hot)
  function traitChips(id) {
    const it = ING[id], hits = G && G.trends ? C.ingTrendHits(G, id) : [];
    const hotCat = hits.some((t) => t.def.kind !== 'taste');
    const tastes = Object.entries(it.t).map(([k, v]) => `<span class="tr t-${k}${hits.some((t) => t.def.kind === 'taste' && t.def.taste === k) ? ' hot' : ''}">${D.TASTES[k]} ${v}</span>`).join('') || '<span class="tr none">맛 없음</span>';
    return `<span class="traits"><span class="tr role-${it.role === 'season' ? 's' : 'm'}">${it.role === 'season' ? '맛내기' : '구성'}</span><span class="tr${hotCat ? ' hot' : ''}">${D.CATS[it.cat]}</span>${tastes}<span class="tr el">${D.ELEMENTS[it.el]}</span></span>`;
  }
  function clockText() {
    if (!G) return '08:30';
    if (G.phase === 'service' && G.svc) {
      const m = Math.min(1, G.svc.t / G.svc.dur) * (B.closeHour - B.openHour) * 60;
      const h = B.openHour + Math.floor(m / 60), mm = Math.floor(m % 60 / 10) * 10;
      return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
    return G.phase === 'prep' ? '08:30' : '22:00';
  }
  Log.clock = () => (G ? `D${G.day} ${clockText()}` : '-');

  function toast(msg, type) {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = `toast ${type || ''}`;
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 2800);
    setTimeout(() => el.remove(), 3300);
    feed(msg, type);
  }
  // 시스템 창: 최근 메시지 기록 (넓은 화면에서 장면 아래에 보인다)
  function feed(msg, type) {
    const ol = $('#feed');
    if (!ol) return;
    const li = document.createElement('li');
    li.className = `${type || ''} new`;
    li.textContent = `${G ? clockText() + ' ' : ''}${msg}`;
    ol.prepend(li);
    setTimeout(() => li.classList.remove('new'), 1700);
    while (ol.children.length > 30) ol.lastChild.remove();
  }
  function banner(msg, type) {
    const el = $('#banner');
    el.textContent = msg;
    el.className = `banner show ${type || ''}`;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => { el.className = 'banner'; }, 1700);
  }
  function award(id) {
    if (G.titles[id]) return;
    G.titles[id] = true;
    const t = D.TITLES.find((x) => x.id === id);
    toast(`[칭호 획득] ${t.name} — ${t.desc}`, 'title');
    AU.sfx.bell();
    Log.info('TITLE', '칭호 획득', { id, name: t.name });
  }
  function review(text, stars) { if (G.ds) G.ds.reviews.push({ text, stars: stars || 3 }); }
  // v0.3.0 메뉴별 반응 기록: 주문·판매·만족 합·비싸서 떠남·재료 없어 못 팜·기다리다 떠남
  function dstat(rid) {
    const d = G.ds.dish;
    if (!d[rid]) d[rid] = { orders: 0, sold: 0, satSum: 0, cookSum: 0, priceLeft: 0, missed: 0, lost: 0, revenue: 0, price: 0, fair: 0, extras: 0, soldoutClose: false };
    return d[rid];
  }

  // ───────────────────────── 모달 ─────────────────────────
  function modal(o) {
    const el = $('#modal');
    el.dataset.kind = o.kind || '';
    el.innerHTML = `<div class="sheet${o.wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="m-title">` +
      `<h2 id="m-title">${o.title}</h2><div class="m-body">${o.body}</div>` +
      `<div class="m-actions">${(o.actions || [{ label: '닫기', act: 'closeModal' }]).map((a) =>
        `<button class="btn ${a.cls || ''}" type="button" data-act="${a.act}" ${Object.entries(a.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${a.label}</button>`).join('')}</div></div>`;
    el.hidden = false;
    const first = el.querySelector('.m-actions .btn');
    if (first) first.focus();
  }
  const closeModal = () => { $('#modal').hidden = true; $('#modal').innerHTML = ''; };

  // ───────────────────────── 새 게임·주·하루 ─────────────────────────
  function newGame(seedIn) {
    const seed = Number.isFinite(seedIn) && seedIn > 0 ? seedIn >>> 0 : ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    G = {
      v: 1, version: VERSION, seed, rng: seed, day: 1, gold: B.startGold, rep: B.startRep, followers: 0,
      loan: { carry: 0, strikes: 0, paidWeeks: 0 }, inv: [], marketMult: {}, priceMods: [],
      known: {}, custom: {}, clues: {}, menu: [], special: null, marketing: 'none', relics: [], relicShop: [], relicRerolls: 0,
      upgrades: {}, trends: [], boss: null, tomorrow: null, today: {}, badStreak: 0, buffs: { criticDays: 0 },
      codex: { ings: {}, species: {} }, titles: {}, stats: { earned: 0, served: 0, days: 0 },
      phase: 'prep', market: null, ds: null, svc: null, phoenixUsed: false,
    };
    // v0.3.0: 처음에는 레시피 1개(구운 땅굴감자 = 재료 1 + 조리법 1)와 메뉴 1칸으로 시작한다
    D.RECIPES.filter((r) => r.start).forEach((r) => { G.known[r.id] = { grade: 'B', name: r.name, cooked: 0, patent: 0, mastery: 0 }; });
    B.startGift.forEach(([id, n]) => C.addInv(G, id, n, 2, null, C.marketPrice(G, id, 2)));
    G.menu = Object.keys(G.known).map((rid) => ({ rid, price: C.basePrice(G, rid) }));
    // v0.4.0: 단서는 손님이 흘려 주는 것이라 첫날은 막막하다. 개업 선물로 단서 하나를 미리 준다
    const cl = C.rollClue(G);
    if (cl) Log.info('RESEARCH', '개업 선물 단서', { rid: cl.rid, revealed: cl.rev.join(',') || cl.cat });
    Log.info('INIT', '새 게임', { seed, gold: G.gold, rep: G.rep, version: VERSION, known: Object.keys(G.known).join(','), menu: G.menu.map((m) => `${m.rid}:${m.price}`).join('|'), gift: B.startGift.map(([id, n]) => `${id}x${n}`).join(',') });
    ui.sel = []; ui.seasonSel = []; ui.research = null; ui.tab = 'market'; ui.open = {};
    C.initTrends(G);
    Log.info('TREND', '개업 유행', { trends: trendsText() });
    startWeek();
    startDay();
    toast(`[시스템] 개업 축하 선물: ${B.startGift.map(([id, n]) => `${ING[id].name} ${n}개`).join(', ')}`);
  }

  function startWeek() {
    // v0.3.0: 1주차에는 '편식 공주'(채소 요리 금지)를 빼 둔다. 감자 요리 하나로 시작하므로 첫 주에 걸리면 손님이 0명이 된다
    G.boss = C.pick(G, C.weekOf(G.day) === 1 ? D.BOSSES.filter((b) => b.id !== 'princess') : D.BOSSES).id;
    Log.info('WEEK', `${C.weekOf(G.day)}주차 시작`, { boss: G.boss, loanDue: C.loanDue({ ...G, day: G.day + 6 }) });
  }

  function rollRelicShop() {
    const pool = D.RELICS.filter((r) => !G.relics.includes(r.id));
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(C.rand(G) * pool.length), 1)[0].id);
    return out;
  }

  function startDay() {
    G.phase = 'prep';
    const tm = G.tomorrow || {};
    G.today = { visitMult: tm.visitMult || 1, merchant: !!tm.merchant, goblin: !!tm.goblin, critic: !!tm.critic, soupBonus: tm.soupBonus || 0, eventId: tm.eventId || null, gift: tm.gift || null, mods: {}, boss: null };
    G.tomorrow = null;
    if (C.isLoanDay(G.day)) { G.today.boss = G.boss; G.today.mods = Object.assign({}, D.BOSSES.find((b) => b.id === G.boss).mods); }
    G.market = { staples: C.genStaples(G), special: C.genSpecial(G), rerolls: 0 };
    G.relicShop = rollRelicShop(); G.relicRerolls = 0;
    G.marketing = 'none'; G.phoenixUsed = false;
    Object.values(G.known).forEach((k) => { if (k.patent > 0) k.patent--; });
    // v0.3.0: 어제 메뉴별 반응을 남겨 둔다 → 준비 화면(어제 반응 띠·메뉴 카드)에서 보여 준다
    if (G.ds && G.ds.dish) G.lastDish = G.ds.dish;
    G.ds = {
      spent: 0, marketing: 0, wage: 0, shop: 0, enhance: 0, revenue: 0, tips: 0, served: 0, lost: 0, priceLeft: 0, soldout: 0, closedOut: 0,
      visitors: 0, perfects: 0, sats: [], best: null, reviews: [], nobleSats: [], critic: null, bossServed: null, spoiled: [],
      startRep: G.rep, startFollowers: G.followers, startGold: G.gold, loan: null, event: null,
      dish: {}, closeReason: null,
    };
    ui.panelMode = null;
    clearTimeout(banner.t); $('#banner').className = 'banner';   // 어젯밤 배너가 남지 않게
    Log.info('DAY', `${G.day}일째 준비 시작`, { gold: G.gold, rep: G.rep, trends: trendsText(), event: G.today.eventId || '-', boss: G.today.boss || '-', opening: B.openingBuff[G.day - 1] || 1 });
    render();
    if (tm.choice === 'tear') {
      modal({
        title: '수상한 상인',
        body: '<p>후드를 깊게 눌러 쓴 상인이 작은 병을 내민다.</p><p>"용의 눈물이오. 150G. 진품이면 세계수 밀이 두 줌 들어 있지."</p><p class="muted">진품일 확률은 반반이라고 한다.</p>',
        actions: [{ label: '150G에 산다', act: 'buyTear', cls: 'go' }, { label: '거절한다', act: 'closeModal' }],
      });
    }
  }

  // ───────────────────────── 준비: 시장·메뉴·연구·상점 ─────────────────────────
  function pay(cost, bucket) {
    if (G.gold < cost) { toast(`돈이 부족해요. (${fmt(cost)}G 필요)`, 'warn'); AU.sfx.miss(); return false; }
    G.gold -= cost;
    if (bucket && G.ds) G.ds[bucket] += cost;
    return true;
  }
  const A = {};
  A.tab = (d) => { ui.tab = d.id; closeModal(); render(); };
  A.buyStaple = (d) => {
    const s = G.market.staples.find((x) => x.id === d.id), n = +d.n;
    if (!pay(s.price * n, 'spent')) return;
    C.addInv(G, s.id, n, s.q, null, s.price);
    AU.sfx.buy();
    Log.info('MARKET', '기본 식자재 구입', { id: s.id, qty: n, unit: s.price, gold: G.gold });
    render();
  };
  // v0.3.0: 오늘 메뉴에 필요한 재료 중 모자란 만큼을 기본 식자재 코너에서 한 번에 산다 (돈이 모자라면 살 수 있는 만큼)
  A.buyNeeded = () => {
    const plan = C.stockPlan(G, G.menu, C.visitorCount(G).n);
    const bought = [];
    let spent = 0, short = 0;
    plan.lines.forEach((l) => {
      const st = G.market.staples.find((x) => x.id === l.id);
      if (!st || l.buy <= 0) return;
      const n = Math.min(l.buy, Math.floor(G.gold / st.price));
      if (n < l.buy) short += l.buy - n;
      if (n <= 0) return;
      G.gold -= st.price * n; G.ds.spent += st.price * n; spent += st.price * n;
      C.addInv(G, st.id, n, st.q, null, st.price);
      bought.push(`${st.id}x${n}`);
    });
    if (!bought.length) { toast(short ? '돈이 모자라 아무것도 사지 못했어요.' : '이미 충분해요!', short ? 'warn' : ''); return; }
    AU.sfx.buy();
    if (short) toast(`돈이 모자라 ${short}개는 못 샀어요.`, 'warn');
    Log.info('MARKET', '필요한 만큼 사기', { perDish: plan.perDish, bought: bought.join(','), spent, short, gold: G.gold });
    render();
  };
  A.buySpecial = (d) => {
    const s = G.market.special[+d.i];
    if (!s || s.qty <= 0 || !pay(s.price, 'spent')) return;
    s.qty--;
    C.addInv(G, s.id, 1, s.q, s.mut, s.price);
    AU.sfx.buy();
    if (s.mut) toast(`[시스템] 황금 변이 ${ING[s.id].name}! 요리 가치가 2배가 됩니다.`, 'title');
    Log.info('MARKET', '특별 매대 구입', { id: s.id, q: s.q, mut: s.mut || '-', unit: s.price, left: s.qty, gold: G.gold });
    render();
  };
  A.reroll = () => {
    const cost = B.rerollBase + G.market.rerolls * B.rerollStep;
    if (!pay(cost, 'spent')) return;
    G.market.rerolls++;
    G.market.special = C.genSpecial(G);
    AU.sfx.click();
    Log.info('MARKET', '특별 매대 새로 진열', { cost, count: G.market.rerolls, items: G.market.special.map((s) => `${s.id}${s.mut ? '*' : ''}`).join(',') });
    render();
  };
  A.ingInfo = (d) => {
    const it = ING[d.id];
    const pairs = (list) => list.filter((p) => p.includes(it.id)).map((p) => p.find((x) => x !== it.id)).filter((x) => G.codex.ings[x]);
    const good = pairs(D.GOOD_PAIRS), bad = pairs(D.BAD_PAIRS);
    const tastes = Object.entries(it.t).map(([k, v]) => `<li><span>${D.TASTES[k]}</span><i style="width:${v * 22}%"></i><b>${v}</b></li>`).join('') || '<li><span class="muted">특별한 맛이 없어요</span></li>';
    modal({
      title: esc(it.name),
      body: `<div class="info-top">${ingSlot(it.id, { size: 72 })}<div><p><b class="rar-t-${it.rar}">${D.RARITY[it.rar].name}</b> · ${it.role === 'season' ? '맛내는 재료' : '구성 재료'} · ${D.CATS[it.cat]} · ${D.ELEMENTS[it.el]} 원소</p><p>${traitChips(it.id)}</p>${C.ingTrendHits(G, it.id).length ? `<p class="hot-line">지금 유행: ${esc(C.ingTrendHits(G, it.id).map((t) => t.def.name).join(', '))}</p>` : ''}<p class="muted">현실의 ${esc(it.real)} · 신선도 ${it.shelf >= 99 ? '상하지 않음' : it.shelf + '일'} · 시세 약 ${C.marketPrice(G, it.id, 3)}G</p><p>${esc(it.desc)}</p></div></div>` +
        `<ul class="tastes">${tastes}</ul>` +
        `<p>잘 어울리는 재료: ${good.length ? good.map((x) => `<span class="chip good">♥ ${esc(ING[x].name)}</span>`).join(' ') : '<span class="muted">아직 모름</span>'}</p>` +
        `<p>안 어울리는 재료: ${bad.length ? bad.map((x) => `<span class="chip bad">✕ ${esc(ING[x].name)}</span>`).join(' ') : '<span class="muted">아직 모름</span>'}</p>` +
        '<p class="muted">궁합은 도감에 기록된(한 번이라도 가져 본) 재료끼리만 보입니다.</p>',
    });
  };
  A.menuAdd = (d) => {
    if (G.menu.length >= menuSlots()) { toast('메뉴판이 가득 찼어요. 하나를 빼거나 상점에서 확장하세요.', 'warn'); return; }
    G.menu.push({ rid: d.rid, price: C.basePrice(G, d.rid) });
    Log.info('MENU', '메뉴 추가', { rid: d.rid, price: G.menu[G.menu.length - 1].price, extras: C.extraCount(G, d.rid) });
    render();
  };
  A.menuRemove = (d) => {
    const m = G.menu.splice(+d.i, 1)[0];
    if (G.special === m.rid) G.special = null;
    Log.info('MENU', '메뉴 제외', { rid: m.rid });
    render();
  };
  A.special = (d) => { G.special = G.special === d.rid ? null : d.rid; Log.info('MENU', '오늘의 특선', { rid: G.special || '-' }); render(); };
  A.priceSuggest = (d) => { const m = G.menu[+d.i]; setPrice(+d.i, C.basePrice(G, m.rid), true); };
  A.priceFair = (d) => { const m = G.menu[+d.i]; setPrice(+d.i, C.fairPrice(G, m.rid), true); };
  // v0.3.0: 어제 반응 조언의 제안 가격을 한 번에 적용
  A.priceApply = (d) => { setPrice(+d.i, +d.v, true); AU.sfx.click(); render(); };
  function setPrice(i, v, commit) {
    const m = G.menu[i];
    const before = m.price;
    m.price = Math.max(1, Math.round(v || 1));
    const card = document.getElementById(`menu-${i}`);
    if (card) {
      const r = card.querySelector(`#price-${i}`), n = card.querySelector(`#pricen-${i}`);
      if (r && +r.value !== m.price) r.value = m.price;
      if (n && document.activeElement !== n) n.value = m.price;
      card.querySelector('.price-info').innerHTML = priceInfo(m);
    }
    if (commit && before !== m.price) {
      const fair = C.fairPrice(G, m.rid);
      const p = (x) => Math.round(C.buyProb(x, C.wtp(fair, 1, G.rep, C.trendMult(G, m.rid))) * 100);
      Log.info('MENU', '가격 변경', { rid: m.rid, before, after: m.price, buyPctBefore: p(before), buyPctAfter: p(m.price) });
    }
  }
  // ── 연구 (v0.4.0): 구성 재료(1개 이상, 제한 없음) + 맛내는 재료(선택, 제한 없음). 고른 재료는 1개씩 쓴다 ──
  A.selAdd = (d) => {
    const isSeason = ING[d.id].role === 'season';
    const list = isSeason ? ui.seasonSel : ui.sel;
    const at = list.indexOf(d.id);
    if (at >= 0) list.splice(at, 1); else list.push(d.id);
    ui.research = null; AU.sfx.click(); render();
  };
  A.selClear = () => { ui.sel = []; ui.seasonSel = []; ui.research = null; render(); };
  A.doResearch = () => {
    const ids = ui.sel.slice(), seasons = ui.seasonSel.slice();
    if (!ids.length) { toast('구성 재료를 1개 이상 골라 주세요.', 'warn'); return; }
    if ([...ids, ...seasons].some((id) => C.invCount(G, id) < 1)) { toast('창고에 없는 재료가 있어요. 시장에서 1개만 사 와도 돼요.', 'warn'); return; }
    const res = C.research(G, ids, seasons);
    if (res.error) { Log.warn('RESEARCH', '실험 거부', { ids, seasons, error: res.error }); toast('고른 재료가 맞지 않아요.', 'warn'); return; }
    if (res.already) { ui.research = res; toast(`이미 아는 레시피예요: ${dishName(res.already)}`); Log.info('RESEARCH', '이미 아는 조합 (재료 소모 없음)', { ids, seasons, rid: res.already }); render(); return; }
    [...ids, ...seasons].forEach((id) => C.takeIngredient(G, id, 1));
    Log.info('RESEARCH', '실험', { mains: ids, seasons, used: [...ids, ...seasons].map((id) => `${id}x1`).join(','), result: res.found ? `발견:${res.found}` : res.variant ? `변형:${res.variant.id}(없는재료${res.variant.extras.length})` : res.none ? 'none' : `sim${res.sim}%→${res.target}${res.sameMains ? '(구성 재료 일치)' : ''}` });
    const clear = () => { ui.sel = []; ui.seasonSel = []; ui.research = null; };
    if (res.found) { clear(); discover(res.found, '실험 성공'); return; }
    if (res.variant) { clear(); discoverVariant(res.variant); return; }
    if (!res.none && C.rand(G) < 0.02) { clear(); discover(res.target, '우연의 걸작'); return; }
    ui.research = res;
    AU.sfx.miss();
    render();
  };
  const itemsText = (r) => `${r.ings.map((id) => esc(ING[id].name)).join(' + ')}${r.seasons && r.seasons.length ? ` · 맛내기 ${r.seasons.map((id) => esc(ING[id].name)).join(' + ')}` : ''}`;
  function discover(rid, how) {
    const grade = C.rollRecipeGrade(G);
    G.known[rid] = { grade, name: REC[rid].name, cooked: 0, patent: B.patentDays, mastery: 0 };
    delete G.clues[rid];
    const n = Object.keys(G.known).filter((k) => REC[k] && REC[k].hidden).length;
    award('discover1');
    if (n >= 5) award('discover5');
    AU.sfx.discover();
    Log.info('RESEARCH', '새 레시피 발견', { rid, grade, how, discovered: n });
    modal({
      title: how === '우연의 걸작' ? '[시스템] 우연의 걸작!' : '[시스템] 세계 최초의 레시피를 발견했습니다!',
      body: `<div class="discover">${S.img(S.dish(rid), 120, 'pop')}<p class="grade-big g-${grade}">${grade}</p></div>` +
        `<p>${how === '우연의 걸작' ? '실패한 줄 알았던 냄비에서 전혀 다른 요리가 태어났다.' : '시스템 창이 눈앞에 떠올랐다.'}</p>` +
        `<p>${tierBadge(C.recTier(rid))} 등급 레시피 · ${itemsText(REC[rid])}</p>` +
        `<p>특허 ${B.patentDays}일: 적정가 ×${B.patentMult}</p>` +
        `<label class="field">요리 이름 <input id="dish-name" maxlength="16" value="${esc(REC[rid].name)}"></label>`,
      actions: [{ label: '이름 확정하고 메뉴에 올리기', act: 'nameDish', cls: 'go', data: { rid } }, { label: '이름만 확정', act: 'nameDish', data: { rid, nomenu: 1 } }],
    });
  }
  // v0.4.0 변형 레시피: 레시피 재료에 다른 재료가 더 들어간 조합. '이상한 ○○'로 등록되지만 레시피에 없는 재료가 많을수록 반응이 나쁘다
  function discoverVariant(v) {
    const base = REC[v.base];
    const name = C.variantName(G, v.base);
    const grade = C.rollRecipeGrade(G);
    G.custom[v.id] = { base: v.base, extras: v.extras, ings: v.ings, seasons: v.seasons };
    G.known[v.id] = { grade, name, cooked: 0, patent: 0, mastery: 0, base: v.base, variant: true };
    AU.sfx.discover();
    const fair = C.fairPrice(G, v.id), baseFair = Math.round(base.avg * C.gradeMult(grade));
    Log.info('RESEARCH', '변형 레시피 등록', { vid: v.id, base: v.base, extras: v.extras.join(','), grade, fair, baseFair, satPenalty: B.variantSatPenalty * v.extras.length });
    modal({
      title: '[시스템] 새로운(?) 요리가 만들어졌습니다',
      body: `<div class="discover">${S.img(S.dish(v.id), 96, 'pop')}<p class="grade-big g-${grade}">${grade}</p></div>` +
        `<p>원래 레시피 <b>${esc(base.name)}</b>(${itemsText(base)})에 <b>레시피에 없는 재료 ${v.extras.length}개</b>(${v.extras.map((id) => esc(ING[id].name)).join(', ')})가 더 들어갔어요.</p>` +
        `<p class="neg">적정가 ${baseFair}G → ${fair}G, 손님 만족도 -${(B.variantSatPenalty * v.extras.length).toFixed(1)}. 다른 재료가 많을수록 손님 반응이 나빠져요. 원래 레시피를 찾는 게 좋아요.</p>` +
        `<label class="field">요리 이름 <input id="dish-name" maxlength="16" value="${esc(name)}"></label>`,
      actions: [{ label: '이름 확정하고 메뉴에 올리기', act: 'nameDish', cls: 'go', data: { rid: v.id } }, { label: '이름만 확정', act: 'nameDish', data: { rid: v.id, nomenu: 1 } }],
    });
  }
  A.nameDish = (d) => {
    const v = ($('#dish-name') && $('#dish-name').value.trim()) || G.known[d.rid].name;
    G.known[d.rid].name = v.slice(0, 16);
    closeModal();
    if (!d.nomenu) { if (G.menu.length < menuSlots()) A.menuAdd({ rid: d.rid }); else toast('메뉴판이 가득 찼어요. 메뉴판 탭에서 교체하세요.', 'warn'); }
    ui.tab = d.nomenu ? ui.tab : 'menu';
    render();
  };
  A.marketing = (d) => { G.marketing = d.id; AU.sfx.click(); render(); };
  A.buyRelic = (d) => {
    const r = C.RELIC[d.id];
    if (G.relics.length >= B.relicSlots) { toast('비기 슬롯이 가득 찼어요. 하나를 팔아 주세요.', 'warn'); return; }
    if (!pay(r.cost, 'shop')) return;
    G.relics.push(r.id);
    G.relicShop = G.relicShop.filter((x) => x !== r.id);
    AU.sfx.big();
    toast(`[셰프의 비기] ${r.name}: ${r.desc}`, 'title');
    Log.info('SHOP', '비기 구입', { id: r.id, cost: r.cost, relics: G.relics });
    render();
  };
  A.sellRelic = (d) => {
    const r = C.RELIC[d.id];
    G.relics = G.relics.filter((x) => x !== d.id);
    G.gold += Math.floor(r.cost / 2);
    Log.info('SHOP', '비기 판매', { id: r.id, got: Math.floor(r.cost / 2) });
    render();
  };
  A.rerollRelic = () => {
    const cost = B.relicRerollBase + G.relicRerolls * B.relicRerollStep;
    if (!pay(cost, 'shop')) return;
    G.relicRerolls++;
    G.relicShop = rollRelicShop();
    Log.info('SHOP', '비기 상점 새로고침', { cost, shop: G.relicShop });
    render();
  };
  A.buyUpgrade = (d) => {
    const u = D.UPGRADES.find((x) => x.id === d.id);
    if (G.upgrades[u.id] || (u.req && !G.upgrades[u.req])) return;
    if (!pay(u.cost, 'shop')) return;
    G.upgrades[u.id] = true;
    AU.sfx.big();
    toast(`[가게 확장] ${u.name}: ${u.desc}`, 'title');
    Log.info('SHOP', '가게 확장', { id: u.id, cost: u.cost, seats: seatCount() });
    render();
  };
  A.buyTear = () => {
    closeModal();
    if (!pay(150, 'spent')) return;
    const real = C.rand(G) < (C.hasRelic(G, 'clover') ? 0.7 : 0.5);
    if (real) { C.addInv(G, 'ygg', 2, 4, null, 75); toast('[시스템] 진품이었다! 세계수 밀 2개를 얻었습니다.', 'title'); AU.sfx.discover(); }
    else { toast('병 속엔 그냥 물이 들어 있었다…', 'warn'); AU.sfx.miss(); }
    Log.info('EVENT', '수상한 상인 거래', { real });
    render();
  };
  A.closeModal = () => closeModal();
  // v0.3.0: 장사 중 가게 닫기 (새 손님을 받지 않고, 이미 받은 주문 중 만들 수 있는 것만 마무리)
  A.closeEarly = () => {
    if (!G.svc || G.svc.closing) return;
    modal({
      title: '오늘 장사를 마칠까요?',
      body: '<p>새 손님은 더 받지 않아요. 이미 받은 주문 중 만들 수 있는 요리는 마저 만들 수 있어요.</p>',
      actions: [{ label: '가게 닫기', act: 'closeEarlyGo', cls: 'go' }, { label: '계속 장사', act: 'closeModal' }],
    });
  };
  A.closeEarlyGo = () => { closeModal(); if (G.svc && !G.svc.closing) closeShop('manual'); };
  // v0.3.0: 소리·기록·타이틀을 설정 창 하나로 모은다 (상단 표시줄에는 꼭 필요한 정보만)
  A.settings = () => {
    modal({
      kind: 'settings',
      title: '설정',
      body: `<p class="muted">웹 테스트 버전 ${VERSION}${G ? ` · 시드 ${G.seed}` : ''}</p>`,
      actions: [
        { label: AU.on ? '소리 끄기' : '소리 켜기', act: 'toggleSound' },
        { label: '진행 기록 보기', act: 'toggleLog' },
        { label: '타이틀로', act: 'title' },
        { label: '닫기', act: 'closeModal', cls: 'go' },
      ],
    });
  };
  A.startService = () => startService(false);
  A.startServiceForce = () => { closeModal(); startService(true); };
  A.cook = (d) => cook(+d.tid);
  A.sleep = () => sleep();
  A.newGame = () => {
    const raw = $('#seed-in') ? $('#seed-in').value.trim() : '';
    const withTut = $('#tut-in') ? $('#tut-in').checked : !ui.tutDone;
    closeModal();
    newGame(raw ? parseInt(raw, 10) : NaN);
    Log.info('INIT', '튜토리얼 설정', { tutorial: withTut });
    if (withTut) { TUT.start(); render(); }
  };
  A.tutNext = () => TUT.next();
  A.tutSkip = () => TUT.skip();
  A.continue = () => { const s = loadSave(); closeModal(); if (s) { G = s; Log.info('INIT', '저장 불러오기', { day: G.day, gold: G.gold, seed: G.seed }); resume(); render(); } };
  A.title = () => {
    if (!G || G.phase === 'over') { showTitle(); return; }
    modal({
      title: '타이틀로 돌아갈까요?',
      body: '<p>저장은 밤에 잠들 때만 됩니다. 오늘 한 일은 사라져요.</p>',
      actions: [{ label: '타이틀로', act: 'titleForce', cls: 'go' }, { label: '계속하기', act: 'closeModal' }],
    });
  };
  A.titleForce = () => { closeModal(); showTitle(); };
  A.toggleSound = () => { AU.on = !AU.on; savePrefs(); updateHUD(); if (!$('#modal').hidden && $('#modal').dataset.kind === 'settings') A.settings(); };
  A.toggleLog = () => { if (!$('#modal').hidden) closeModal(); ui.logOpen = !ui.logOpen; $('#logbox').hidden = !ui.logOpen; if (ui.logOpen) drawLog(); };
  A.logCopy = () => {
    const txt = Log.buf.map((e) => e.line).join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('기록을 복사했어요.'), () => toast('복사할 수 없어요.', 'warn'));
  };
  A.pickRelicReward = (d) => {
    closeModal();
    if (G.relics.length < B.relicSlots) { G.relics.push(d.id); toast(`[보스 보상] ${C.RELIC[d.id].name}`, 'title'); }
    else { G.gold += 300; toast('[보스 보상] 슬롯이 가득 차서 300G로 받았습니다.', 'title'); }
    Log.info('SHOP', '보스 보상', { id: d.id, relics: G.relics });
    render();
  };

  // ───────────────────────── 장사 ─────────────────────────
  function startService(force) {
    if (!G.menu.length) { toast('메뉴판에 요리를 하나 이상 올려 주세요.', 'warn'); return; }
    const serv = G.menu.reduce((s, m) => s + C.servingsPossible(G, C.dishIngs(G, m.rid)), 0);
    if (serv === 0 && !force) {
      modal({
        title: '재료가 없어요',
        body: '<p>지금 창고로는 메뉴를 한 그릇도 만들 수 없습니다. 그래도 문을 열까요?</p>',
        actions: [{ label: '시장으로', act: 'tab', data: { id: 'market' } }, { label: '그래도 연다', act: 'startServiceForce', cls: 'go' }],
      });
      return;
    }
    const mk = C.MKT[G.marketing];
    if (mk.cost > 0) { if (G.gold >= mk.cost) { G.gold -= mk.cost; G.ds.marketing = mk.cost; } else { toast('홍보비가 모자라 홍보를 취소했어요.', 'warn'); G.marketing = 'none'; } }
    G.menu.forEach((m) => {
      const cost = C.dishCost(G, m.rid), fair = C.fairPrice(G, m.rid);
      const w = C.priceWarnings(m.price, cost, fair);
      if (w.length) Log.warn('PRICE', '가격 점검 경고', { dish: m.rid, price: m.price, cost, fair, warn: w.join('/') });
    });
    const vc = C.visitorCount(G);
    const sched = C.arrivalSchedule(G, vc.n).map((at) => ({ at, kind: 'normal', trait: C.surpriseRoll(G) }));   // v0.4.0 trait = 돌발 손님(진상·미식가·먹튀) 또는 null
    if (G.today.goblin) sched.push({ at: 0.3 + C.rand(G) * 0.3, kind: 'goblin' });
    if (G.today.critic || C.rand(G) < 0.05) sched.push({ at: 0.15 + C.rand(G) * 0.6, kind: 'critic' });
    if (G.today.boss) sched.push({ at: 0.66, kind: 'boss', boss: G.today.boss });
    sched.sort((a, b) => a.at - b.at);
    const rush = [];
    for (let i = 0; i + 3 < sched.length; i++) {
      if (sched[i + 3].at - sched[i].at < 0.06 && (!rush.length || sched[i].at - rush[rush.length - 1] > 0.15)) rush.push(Math.max(0, sched[i].at - 0.025));
    }
    G.menu.forEach((m) => { const st = dstat(m.rid); st.price = m.price; st.fair = C.fairPrice(G, m.rid); st.extras = C.extraCount(G, m.rid); });
    G.svc = { t: 0, dur: B.serviceSeconds, sched, next: 0, rush, customers: [], tickets: [], seq: 1, cooking: null, combo: 0, fever: 0, apron: { rid: null, n: 0 }, staff: null, closing: false, timeUp: false };
    G.ds.visitors = sched.length;
    G.phase = 'service';
    Log.info('SERVICE', '영업 시작', { surprises: sched.filter((x) => x.trait).map((x) => x.trait).join(',') || '-', visitors: sched.length, ...vc.parts, marketing: G.marketing, boss: G.today.boss || '-', seats: seatCount(), menu: G.menu.map((m) => `${m.rid}:${m.price}`).join('|'), servings: serv });
    AU.init(); AU.sfx.bell();
    if (G.today.boss) { const b = D.BOSSES.find((x) => x.id === G.today.boss); banner(`보스의 날: ${b.name}`, 'boss'); }
    else banner('영업 시작!');
    render();
  }

  function makeCustomer(e) {
    const s = G.svc, mods = G.today.mods || {};
    const patMult = (C.hasRelic(G, 'hourglass') ? 1.3 : 1) * (mods.patience || 1);
    const base = { id: s.seq++, kind: e.kind, x: SC.DOOR.x, y: SC.DOOR.y, tx: SC.DOOR.x, ty: SC.DOOR.y, seat: -1, state: 'enter', patience: 1, timer: 0, ticket: null, mood: '', portions: 1, pay: 1 };
    if (e.kind === 'critic') {
      const x = D.SPECIALS.critic;
      return { ...base, species: 'human', name: x.name, wealth: x.wealth, patienceMax: B.basePatience * x.patience * patMult, look: { type: 'critic', skin: x.skin, hair: x.hair, cloth: x.cloth, acc: '#4a3a8a' } };
    }
    if (e.kind === 'goblin') {
      const x = D.SPECIALS.goblin;
      return { ...base, species: 'human', name: x.name, wealth: x.wealth, patienceMax: B.basePatience * x.patience * patMult, look: { type: 'goblin', skin: x.skin, hair: x.hair, cloth: x.cloth } };
    }
    if (e.kind === 'boss') {
      const b = D.BOSSES.find((x) => x.id === e.boss);
      const sp = { king: 'noble', princess: 'noble', witch: 'human', troll: 'dwarf' }[b.id];
      return { ...base, species: sp, name: b.name, wealth: 1.5, patienceMax: B.basePatience * 1.3 * patMult, pay: b.pay, portions: b.id === 'troll' ? 3 : 1, look: { type: b.id, skin: b.skin, hair: b.hair, cloth: b.cloth, acc: '#1a1a24' } };
    }
    const boost = C.MKT[G.marketing].boost || {};
    const sp = C.wpick(G, D.SPECIES, (x) => x.w * (boost[x.id] || 1) * (x.id === 'elf' && C.activeTrends(G).some((t) => t.def.kind === 'cat' && t.def.cat === 'veg') ? 2 : 1));
    const tr = e.trait ? D.SURPRISES[e.trait] : null;
    return {
      ...base, species: sp.id, name: tr && e.trait !== 'thief' ? `${tr.name}(${sp.name})` : sp.name,   // 먹튀는 정체를 숨긴다
      trait: e.trait || null,
      wealth: sp.wealth * (0.9 + C.rand(G) * 0.2) * (tr ? tr.wealth : 1), patienceMax: B.basePatience * sp.patience * patMult * (tr ? tr.patience : 1),
      loveWeird: !!sp.loveWeird, snob: !!sp.snob || e.trait === 'gourmet',
      look: { type: sp.id, skin: C.pick(G, sp.skin), hair: C.pick(G, sp.hair), cloth: C.pick(G, sp.cloth), apron: sp.id === 'human' && C.rand(G) < 0.3 },
    };
  }
  const custOf = (id) => G.svc.customers.find((c) => c.id === id);
  const seatTaken = (i) => G.svc.customers.some((c) => c.seat === i && c.state !== 'gone' && c.state !== 'leave');
  function freeSeat() { for (let i = 0; i < seatCount(); i++) if (!seatTaken(i)) return i; return -1; }
  const queued = () => G.svc.customers.filter((c) => c.seat < 0 && (c.state === 'queue' || c.state === 'enter'));
  function freeNo() { const used = new Set(G.svc.tickets.map((t) => t.no)); for (let n = 1; n < 100; n++) if (!used.has(n)) return n; return 99; }

  function spawn(e) {
    const s = G.svc;
    const c = makeCustomer(e);
    G.codex.species[c.species] = true;
    const seat = freeSeat();
    if (seat >= 0) { c.seat = seat; [c.tx, c.ty] = SC.SEATS[seat]; }
    else if (queued().length >= 5) {
      G.ds.lost++; G.rep = C.updateRep(G.rep, 1.5, G.day);
      review('자리가 없어서 그냥 돌아갔어요.', 1);
      Log.info('ORDER', '자리가 없어 돌아감', { who: c.name });
      c.state = 'leave'; c.mood = 'angry';
    }
    s.customers.push(c);
    if (e.kind === 'boss') { banner(`보스 손님 등장: ${c.name}`, 'boss'); AU.sfx.warn(); }
    // v0.4.0 돌발 손님: 진상·미식가는 등장 알림, 먹튀는 숨긴다(도망칠 때 비로소 드러남)
    if (c.trait && c.trait !== 'thief') { const sx = D.SURPRISES[c.trait]; banner(`돌발! ${sx.name} 등장`, 'warn'); toast(`[돌발 손님] ${sx.name}: ${sx.desc}`, 'warn'); AU.sfx.warn(); SC.floater(c.x, c.y - 40, sx.tag, '#ff9a5a'); }
    if (c.trait) Log.info('SERVICE', '돌발 손님 도착', { who: c.name, trait: c.trait, week: C.weekOf(G.day), patienceMax: C.r2(c.patienceMax), wealth: C.r2(c.wealth) });
    Log.debug('SERVICE', '손님 도착', { id: c.id, who: c.name, kind: c.kind, seat: c.seat });
  }
  function leave(c, mood) {
    if (mood) c.mood = mood;
    c.seat = -1;
    c.state = 'leave';
    c.tx = SC.DOOR.x; c.ty = SC.DOOR.y;
  }
  function leaveAngry(c, why) {
    const s = G.svc;
    G.ds.lost++;
    const tk = s.tickets.find((t) => t.cid === c.id);
    if (tk) { if (tk.short) dstat(tk.rid).missed++; else dstat(tk.rid).lost++; }
    const before = G.rep;
    G.rep = C.updateRep(G.rep, c.trait === 'rude' ? 0.2 : 1, G.day);   // v0.4.0 진상이 화내며 나가면 소문이 더 나쁘게 난다
    review(c.trait === 'rude' ? '진상 손님이 소리를 지르며 나갔어요.' : why === 'wait' ? '너무 오래 기다렸어요.' : '줄이 너무 길어서 그냥 갔어요.', 1);
    s.tickets = s.tickets.filter((t) => t.cid !== c.id);
    AU.sfx.angry();
    SC.floater(c.x, c.y - 10, '!!', '#ff6a5a');
    Log.info('ORDER', '손님이 화나서 떠남', { who: c.name, why, repBefore: before, repAfter: G.rep });
    leave(c, 'angry');
  }
  // v0.4.0 단서: 손님이 가끔 레시피 재료 '일부'만 흘린다 (확률 B.clueChance). 같은 레시피 단서가 또 나오면 하나씩 더 알게 된다.
  function maybeClue(c) {
    if (c.kind !== 'normal' || C.rand(G) >= B.clueChance) return;
    const cl = C.rollClue(G);
    if (!cl) return;
    G.ds.clues = (G.ds.clues || 0) + 1;
    const list = cl.catOnly ? `${D.CATS[cl.cat]} 종류 재료 하나` : cl.rev.map((id) => ING[id].name).join(', ');
    toast(`${c.name} 손님: "${list}${cl.catOnly ? '로 만드는' : ' 이(가) 들어가는'} 요리가 있다던데…${cl.catOnly ? '' : ` (재료 ${cl.total}개짜리래)`}"`, 'rumor');
    Log.info('RESEARCH', '손님이 단서를 흘림', { who: c.name, rid: cl.rid, revealed: cl.catOnly ? `cat:${cl.cat}` : cl.rev.join(','), total: cl.total, isNew: cl.isNew });
  }
  function placeOrder(c) {
    maybeClue(c);
    const res = C.chooseOrder(G, { species: c.species, wealth: c.wealth, loveWeird: c.loveWeird, snob: c.snob, portions: c.portions, trait: c.trait }, G.menu);
    if (res.pick) {
      const m = G.menu[res.pick.idx];
      const t = { id: G.svc.seq++, no: freeNo(), cid: c.id, rid: m.rid, price: m.price, portions: c.portions, cooking: false, staff: false };
      G.svc.tickets.push(t);
      dstat(m.rid).orders++;
      c.ticket = t.id; c.state = 'wait'; c.patience = 1;
      AU.sfx.click();
      Log.info('ORDER', '주문', { who: c.name, dish: m.rid, price: m.price, buyPct: Math.round(res.pick.p * 100), wtp: Math.round(res.pick.wtp), second: !!res.second });
      return;
    }
    const why = res.leave;
    if (why === 'price' && res.wanted) dstat(res.wanted.rid).priceLeft++;
    if (why === 'soldout' && res.wanted) dstat(res.wanted.rid).missed++;
    if (why === 'price') { G.ds.priceLeft++; G.rep = C.updateRep(G.rep, 2.5, G.day); review('가격이 너무 비싸요.', 2); SC.floater(c.x, c.y - 12, '비싸!', '#f2c94c'); }
    else if (why === 'soldout') { G.ds.soldout++; G.rep = C.updateRep(G.rep, 2.2, G.day); review('먹고 싶은 게 다 떨어졌대요.', 2); SC.floater(c.x, c.y - 12, '품절…', '#c9b08a'); }
    else { G.ds.soldout++; review(c.species === 'elf' ? '엘프가 먹을 만한 요리가 없어요.' : '오늘은 먹을 만한 게 없네요.', 2); SC.floater(c.x, c.y - 12, '…', '#c9b08a'); }
    Log.info('ORDER', '주문 없이 떠남', { who: c.name, why, options: res.all.map((o) => `${o.rid}:${Math.round(o.p * 100)}%${o.ok ? '' : '(' + o.reasons.join('/') + ')'}`).join(' ') });
    leave(c, 'meh');
  }
  // v0.4.0 먹튀: 다 먹은 손님이 값을 안 내고 문으로 도망친다. 도망치는 동안 눌러 잡으면 값을 받는다
  function startFlee(c) {
    c.seat = -1; c.state = 'flee'; c.mood = 'angry';
    c.fleeSpeed = Math.hypot(SC.DOOR.x - c.x, SC.DOOR.y - c.y) / B.thiefRunSeconds;
    banner('먹튀다! 도망치는 손님을 눌러 잡으세요!', 'warn'); AU.sfx.warn();
    Log.info('SALE', '먹튀 도주 시작', { who: c.name, owed: c.owed ? c.owed.total : 0, seconds: B.thiefRunSeconds });
  }
  function catchThief(c) {
    if (!c.owed) return;
    const o = c.owed; c.owed = null;
    G.gold += o.total; G.ds.revenue += o.price; G.ds.tips += o.total - o.price; G.stats.earned += o.total; G.followers += 5;
    G.ds.thiefCaught = (G.ds.thiefCaught || 0) + 1;
    AU.sfx.coin(); SC.floater(c.x, c.y - 24, `잡았다! +${fmt(o.total)}G`, '#ffb02a');
    toast(`먹튀 손님을 잡아 ${fmt(o.total)}G를 받았어요!`, 'title');
    Log.info('SALE', '먹튀 손님 검거', { who: c.name, got: o.total });
    leave(c, 'ok');
  }
  function thiefEscaped(c) {
    const o = c.owed; c.owed = null;
    if (!o) return;
    G.ds.thiefLoss = (G.ds.thiefLoss || 0) + o.price;
    G.rep = C.updateRep(G.rep, 1.5, G.day);
    review('먹튀 손님한테 당했어요…', 2);
    toast(`먹튀를 놓쳤어요… ${fmt(o.price)}G를 못 받았어요.`, 'warn'); AU.sfx.miss();
    Log.warn('SALE', '먹튀를 놓침', { who: c.name, lost: o.price });
  }
  function updateCustomer(c, dt) {
    if (c.state === 'flee') {
      const dx = SC.DOOR.x - c.x, dy = SC.DOOR.y - c.y, d = Math.hypot(dx, dy);
      if (d < 1) { thiefEscaped(c); c.state = 'gone'; return; }
      const st = Math.min(d, c.fleeSpeed * dt); c.x += (dx / d) * st; c.y += (dy / d) * st;
      return;
    }
    if (c.state === 'enter' || c.state === 'leave') {
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
      if (d < 1) {
        c.x = c.tx; c.y = c.ty;
        if (c.state === 'leave') { c.state = 'gone'; return; }
        if (c.seat >= 0) { c.state = 'think'; c.timer = 0.9 + C.rand(G) * 0.8; } else c.state = 'queue';
      } else { const st = Math.min(d, 58 * dt); c.x += (dx / d) * st; c.y += (dy / d) * st; }
    }
    if (c.seat < 0 && (c.state === 'queue' || c.state === 'enter')) {
      c.patience -= dt / B.queuePatience;
      if (c.patience <= 0) leaveAngry(c, 'queue');
    } else if (c.state === 'think') {
      c.timer -= dt;
      if (c.timer <= 0) placeOrder(c);
    } else if (c.state === 'wait') {
      const t = G.svc.tickets.find((x) => x.id === c.ticket);
      if (!(t && (t.cooking || t.staff))) { c.patience -= dt / c.patienceMax; if (c.patience <= 0) leaveAngry(c, 'wait'); }
    } else if (c.state === 'eat') {
      c.timer -= dt;
      if (c.timer <= 0) { if (c.owed) startFlee(c); else leave(c); }
    }
  }
  function consume(t) {
    const units = [];
    C.dishIngs(G, t.rid).forEach((id) => units.push(...C.takeIngredient(G, id, t.portions)));
    return units;
  }
  function zoneMult(step, rid) {
    const game = D.COOK[step].game;
    let z = G.upgrades.stove ? 1.2 : 1;
    if (game === 'rhythm' && C.hasRelic(G, 'mithril')) z *= 1.4;
    if ((game === 'timing' || game === 'hold') && C.hasRelic(G, 'flint')) z *= 1.35;
    return z * (1 + B.masteryZone * C.masteryLv(G, rid));
  }
  function onGrade(gr) {
    const s = G.svc;
    // v0.1.1 피버 게이지: PERFECT +1, GOOD 유지, MISS 초기화.
    // 피버 중에는 게이지를 쌓지 않는다 → 피버가 끝나자마자 바로 재발동되던 문제(완벽 플레이 시 상시 ×2) 차단
    if (gr === 'P') G.ds.perfects++;
    const need = C.hasRelic(G, 'drum') ? 3 : B.feverNeed;
    const r = C.feverStep(s.combo, s.fever, gr, need);
    s.combo = r.combo;
    if (r.triggered) {
      s.fever = B.feverSeconds;
      banner(`피버 타임! 판매 ×${B.feverMult}`, 'fever'); AU.sfx.fever(); award('fever');
      Log.info('COOK', '피버 발동', { seconds: B.feverSeconds, need });
    }
  }
  async function cook(tid) {
    const s = G.svc;
    if (!s || s.cooking || s.closing && !s.tickets.find((t) => t.id === tid)) return;
    const t = s.tickets.find((x) => x.id === tid);
    if (!t || t.staff) return;
    const c = custOf(t.cid);
    const ids = C.dishIngs(G, t.rid);
    if (C.servingsPossible(G, ids, t.portions) < 1) { toast(`재료가 모자라 ${dishName(t.rid)}을(를) 만들 수 없어요.`, 'warn'); t.short = true; AU.sfx.miss(); ui.ticketSig = ''; return; }
    AU.init();
    const units = consume(t);
    t.cooking = true; s.cooking = { tid };
    ui.ticketSig = '';
    const rounds = C.cookRounds(G, t.rid);   // v0.4.0 조리법 없음: 재료 수에 따라 미니게임 1~3판
    const grades = [];
    const station = $('#station');
    for (let i = 0; i < rounds.length; i++) {
      const step = rounds[i];
      const zone = zoneMult(step, t.rid);
      // DBG.auto: 밸런스 시뮬레이션용 자동 조리(미니게임 생략, 지정한 분포로 등급 추첨). 평소에는 null.
      let gr = DBG.auto ? DBG.auto(step) : await MG.run(station, step, { zone, title: dishName(t.rid) + (t.portions > 1 ? ' ×3' : ''), index: i, total: rounds.length });
      if (gr === 'ABORT' || !G.svc) return;
      if (gr === 'M' && C.hasRelic(G, 'phoenix') && !G.phoenixUsed) { gr = 'G'; G.phoenixUsed = true; toast('불사조 깃털이 실수를 되돌렸다!', 'title'); }
      grades.push(gr);
      onGrade(gr);
      Log.info('COOK', '조리 단계', { dish: t.rid, step, grade: gr, zone: C.r2(zone), combo: s.combo });
    }
    s.cooking = null; t.cooking = false;
    station.innerHTML = stationIdle();
    serve(t, c, grades, units, false);
  }
  function serve(t, c, grades, units, byStaff) {
    const s = G.svc;
    s.tickets = s.tickets.filter((x) => x.id !== t.id);
    ui.ticketSig = '';
    if (!c || c.state !== 'wait') { Log.warn('SALE', '손님이 이미 떠나 요리를 버림', { dish: t.rid }); return; }
    const k = G.known[t.rid];
    const quals = units.map(C.unitSat);
    if (units.some((u) => u.mut === 'golden')) award('golden');
    if (s.apron.rid === t.rid) s.apron.n++; else s.apron = { rid: t.rid, n: 0 };
    const tm = C.trendMult(G, t.rid);
    const sale = C.computeSale(G, {
      price: t.price, grades, quals, rid: t.rid,
      customer: { kind: c.kind, trait: c.trait, loveWeird: c.loveWeird, pay: c.pay },
      mods: G.today.mods, fever: s.fever > 0, apronStack: s.apron.n, soupBonus: G.today.soupBonus,
      trendMult: tm, trendName: C.trendHits(G, t.rid).hits.map((h) => h.def.name).join('+'),
    });
    const fair = C.fairPrice(G, t.rid);
    const priceRatio = t.price / C.wtp(fair, c.wealth, G.rep, tm);
    const sat = C.satisfaction({ cookMult: sale.cookMult, qualMult: sale.qualMult, goodCombos: sale.goodCombos, priceRatio, patienceLeft: c.patience, weirdHate: sale.weirdHate, extraCount: sale.extraCount, satBonus: sale.satBonus });
    const ds = G.ds, repBefore = G.rep;
    // v0.4.0 먹튀 손님은 값을 안 낸다: 도망칠 때 눌러 잡으면 그때 받는다 (c.owed)
    const thief = c.trait === 'thief';
    if (thief) c.owed = { total: sale.total, price: t.price };
    else { G.gold += sale.total; ds.revenue += t.price; ds.tips += sale.total - t.price; G.stats.earned += sale.total; }
    ds.served++; ds.sats.push(sat);
    const dst = dstat(t.rid); dst.sold++; dst.satSum += sat; dst.cookSum += sale.cookMult; dst.revenue += thief ? 0 : sale.total;
    G.stats.served++;
    if (c.trait === 'gourmet' && sale.satBonus > 0) { G.followers += 10; SC.floater(c.x, c.y - 38, '팔로워 +10', '#8ad0f0'); }
    G.rep = C.updateRep(G.rep, sat, G.day);
    k.cooked++;
    if (sat >= 4.5 && C.rand(G) < 0.35) { const f = C.rint(G, 3, 8) + 2 * sale.goodCombos; G.followers += f; SC.floater(c.x, c.y - 30, `팔로워 +${f}`, '#8ad0f0'); }
    if (c.kind === 'critic') ds.critic = sat;
    if (c.kind === 'boss') ds.bossServed = sat;
    if (c.species === 'noble') ds.nobleSats.push(sat);
    if (sale.combos.length >= 3) award('combo3');
    if (sale.combos.includes('weird') && c.loveWeird) award('orc');
    if (G.gold >= 3000) award('rich');
    if (!ds.best || sale.total > ds.best.total) ds.best = { rid: t.rid, name: k.name, total: sale.total, lines: sale.lines };
    review(reviewText(sat, priceRatio, sale, c), Math.round(sat));
    Log.info('SALE', byStaff ? '판매 (알바 조리)' : '판매', { trait: c.trait || '-', extras: sale.extraCount, satBonus: sale.satBonus, unpaid: thief, dish: t.rid, price: t.price, total: sale.total, mult: C.r2(sale.mult), sat: C.r2(sat), rep: `${C.r2(repBefore)}→${C.r2(G.rep)}`, lines: sale.lines.map((l) => `${l.label}${l.op}${l.v}`).join(' | ') });
    c.state = 'eat'; c.timer = thief ? 1.2 : B.eatSeconds; c.mood = sat >= 4 ? 'love' : sat >= 2.8 ? 'ok' : 'bad';
    if (!thief) {
      SC.floater(c.x, c.y - 18, `+${fmt(sale.total)}G`, sale.total >= t.price * 2 ? '#ffb02a' : '#fff2a0');
      AU.sfx.coin();
      showBreakdown(sale, k.name + (byStaff ? ' (알바)' : ''));
    }
  }
  function reviewText(sat, ratio, sale, c) {
    if (sale.combos.includes('weird')) return c.loveWeird ? '크하하! 이 괴상한 맛, 최고다!' : '이게… 음식인가요?';
    if (c.trait === 'gourmet') return sat >= 4 ? '미식가: "…훌륭하군. 인정하지."' : '미식가: "아쉽군. 이 정도는 아니었으면."';
    if (c.trait === 'rude') return sat >= 3.5 ? '진상 손님이 갑자기 조용해졌어요.' : '진상 손님이 한바탕 난리를 쳤어요.';
    if (c.kind === 'boss') return sat >= 3.5 ? `${c.name}: "흠, 인정하지."` : `${c.name}: "실망이군."`;
    if (sat >= 4.5) return C.pick(G, ['인생 요리를 만났어요!', '이 가격에 이 맛이라니!', '수정구에 꼭 올려야지!']);
    if (ratio > 1.2 && sat < 4) return '맛은 있는데 좀 비싸요.';
    if (sat >= 3.5) return C.pick(G, ['맛있게 먹었어요.', '또 올게요.', '주인장 솜씨가 좋네요.']);
    if (sat >= 2.5) return '그럭저럭이에요.';
    return '다시는 안 올래요…';
  }
  function tick(dt) {
    const s = G.svc;
    const sdt = dt * (s.cooking ? 0.5 : 1);
    s.t += sdt;
    while (!s.closing && s.next < s.sched.length && s.sched[s.next].at * s.dur <= s.t) spawn(s.sched[s.next++]);
    if (s.rush.length && s.t / s.dur >= s.rush[0]) { s.rush.shift(); banner('단체 손님이 몰려옵니다!', 'warn'); AU.sfx.warn(); }
    let fs = freeSeat();
    while (fs >= 0) {
      const q = queued()[0];
      if (!q) break;
      q.seat = fs; [q.tx, q.ty] = SC.SEATS[fs]; q.state = 'enter';
      fs = freeSeat();
    }
    queued().forEach((c, i) => { const p = SC.queuePos(i); c.tx = p.x; c.ty = p.y; if (c.state === 'queue' && Math.hypot(c.x - p.x, c.y - p.y) > 1) c.state = 'enter'; });
    s.customers.forEach((c) => updateCustomer(c, sdt));
    s.customers = s.customers.filter((c) => c.state !== 'gone');
    if (s.fever > 0) s.fever = Math.max(0, s.fever - sdt);
    if (DBG.auto && !s.cooking) {
      const t = s.tickets.find((x) => !x.cooking && !x.staff && !x.short);
      if (t) cook(t.id);
    }
    if (G.upgrades.staff) {
      if (s.staff && s.t >= s.staff.until) {
        const st = s.staff; s.staff = null;
        const t = s.tickets.find((x) => x.id === st.tid);
        if (t) serve(t, custOf(t.cid), C.cookRounds(G, t.rid).map(() => 'G'), st.units, true);
      }
      if (!s.staff) {
        const t = s.tickets.find((x) => !x.cooking && !x.staff && C.masteryLv(G, x.rid) >= 3 && C.servingsPossible(G, C.dishIngs(G, x.rid), x.portions) >= 1);
        if (t) { t.staff = true; s.staff = { tid: t.id, until: s.t + B.staffCookSeconds, units: consume(t) }; ui.ticketSig = ''; Log.info('COOK', '알바가 조리 시작', { dish: t.rid }); }
      }
    }
    // v0.4.0: 손님·주문·조리가 하나도 없을 때 → 다음 손님이 한참 뒤면 시계를 감아 잠깐만 쉬고, 올 손님이 더 없으면 바로 마감한다
    if (!s.closing && s.customers.length === 0 && s.tickets.length === 0 && !s.cooking && !s.staff) {
      if (s.next < s.sched.length) {
        const skip = C.idleSkip(s.t, s.sched[s.next].at * s.dur, true);
        if (skip > 0) {
          const from = clockText();
          s.t += skip; G.ds.idleSkipped = (G.ds.idleSkipped || 0) + skip;
          Log.info('SERVICE', '한가한 시간 건너뜀', { skipSec: C.r2(skip), from, to: clockText(), restSec: B.idleGap, nextVisitor: s.next + 1, total: s.sched.length });
          toast('손님이 뜸해요… 잠깐 쉬어요.');
        }
      } else closeShop('done');
    }
    // v0.3.0: 메뉴를 하나도 만들 수 없으면(재료 소진) 자동으로 가게를 닫는다
    if (!s.closing && soldOutAll()) closeShop('soldout');
    if (!s.timeUp && s.t >= s.dur) { s.timeUp = true; closeShop('time'); }
    if (s.closing && !s.cooking && !s.staff && s.customers.length === 0) endService();
  }
  const soldOutAll = () => G.menu.every((m) => C.servingsPossible(G, C.dishIngs(G, m.rid)) < 1);
  // 가게 닫기. reason: 'time' 영업 종료 시간 | 'soldout' 재료 소진 | 'manual' 직접 닫음 | 'done' (v0.4.0) 올 손님이 모두 다녀감
  // time: 조리 중인 주문 말고는 모두 돌려보낸다 (v0.1.0 규칙)
  // soldout·manual: 새 손님을 받지 않고, 이미 받은 주문 중 재료가 있는 것은 마무리할 수 있게 남긴다.
  //   돌려보낸 손님은 평판을 깎지 않는다 (화나서 떠난 게 아니라 문을 닫은 것)
  function closeShop(reason) {
    const s = G.svc;
    const first = !s.closing;
    s.closing = true;
    if (first) {
      G.ds.closeReason = reason;
      G.ds.notCome = s.sched.length - s.next;   // 문을 닫아 오지 못한 손님 수
      G.ds.visitors = s.next;           // 실제로 문을 열고 들어온 손님 수
      s.next = s.sched.length;          // 남은 손님은 오지 않는다
      if (reason === 'soldout') G.menu.forEach((m) => { dstat(m.rid).soldoutClose = true; });
    }
    banner(reason === 'soldout' ? '재료 소진! 오늘 장사는 여기까지' : reason === 'manual' ? '가게 문을 닫았어요' : reason === 'done' ? '손님이 모두 다녀갔어요. 오늘 장사 끝!' : '영업 종료 시간입니다', reason === 'soldout' ? 'warn' : '');
    if (reason === 'soldout') AU.sfx.warn();
    let n = 0, kept = 0;
    s.customers.forEach((c) => {
      if (['gone', 'leave', 'eat', 'flee'].includes(c.state)) return;
      const t = s.tickets.find((x) => x.cid === c.id);
      if (t && (t.cooking || t.staff)) return;
      if (reason !== 'time' && t && !t.short && C.servingsPossible(G, C.dishIngs(G, t.rid), t.portions) >= 1) { kept++; return; }
      if (t) { s.tickets = s.tickets.filter((x) => x !== t); if (reason === 'time') dstat(t.rid).lost++; else dstat(t.rid).missed++; }
      n++;
      leave(c, 'meh');
    });
    G.ds.closedOut += n;
    ui.ticketSig = '';
    Log.info('SERVICE', '영업 종료', { reason, idleSkipped: C.r2(G.ds.idleSkipped || 0), at: clockText(), sentHome: n, keptOrders: kept, arrived: G.ds.visitors, served: G.ds.served, lost: G.ds.lost });
  }

  // ───────────────────────── 정산·밤 ─────────────────────────
  function endService() {
    G.svc = null;
    G.phase = 'night';
    ui.panelMode = null;
    const ds = G.ds;
    if (G.upgrades.staff) { G.gold -= B.staffWage; ds.wage = B.staffWage; }
    if (G.marketing === 'tasting') {
      const avg = mean(ds.nobleSats), d = ds.nobleSats.length && avg >= 4 ? 0.2 : -0.2;
      G.rep = C.clamp(G.rep + d, 0, 5); ds.tasting = { avg: C.r2(avg), d };
    }
    if (ds.critic != null && ds.critic >= 4) { G.buffs.criticDays = 3; G.rep = C.clamp(G.rep + 0.3, 0, 5); G.followers += 100; award('critic'); }
    else {
      if (ds.critic != null && ds.critic < 3) G.rep = C.clamp(G.rep - 0.4, 0, 5);
      if (G.buffs.criticDays > 0) G.buffs.criticDays--;
    }
    if (G.today.boss) { ds.bossWin = ds.bossServed != null && ds.bossServed >= 3.5; if (ds.bossWin) award('boss'); }
    ds.spoiled = C.nightDecay(G);
    if (C.isLoanDay(G.day) && C.loanDue(G) > 0) settleLoan();
    rollTomorrow();
    award('firstday');
    if (ds.perfects >= 10) award('perfect10');
    G.stats.days++;
    Object.entries(ds.dish).forEach(([rid, st]) => {
      const adv = C.dishAdvice(st);
      Log.info('SETTLE', '메뉴별 반응', { dish: rid, price: st.price, fair: st.fair, orders: st.orders, sold: st.sold, sat: adv.sat == null ? '-' : C.r2(adv.sat), priceLeft: st.priceLeft, missed: st.missed, lost: st.lost, verdict: adv.label, tip: adv.tips[0].text, tipPrice: adv.tips.find((t) => t.price) ? adv.tips.find((t) => t.price).price : '-' });
    });
    Log.info('SETTLE', `${G.day}일째 결산`, { net: G.gold - ds.startGold, revenue: ds.revenue, tips: ds.tips, spent: ds.spent, served: ds.served, lost: ds.lost, priceLeft: ds.priceLeft, soldout: ds.soldout, closed: ds.closeReason || 'time', idleSkipped: C.r2(ds.idleSkipped || 0), clues: ds.clues || 0, thiefLoss: ds.thiefLoss || 0, thiefCaught: ds.thiefCaught || 0, repStart: C.r2(ds.startRep), repEnd: C.r2(G.rep), spoiled: ds.spoiled.map((x) => `${x.id}x${x.qty}`).join(',') || '-' });
    render();
    if (G.phase === 'over') { gameOver(); return; }
    if (ds.bossWin) bossReward();
  }
  function settleLoan() {
    const due = C.loanDue(G), ds = G.ds;
    if (G.gold >= due) {
      G.gold -= due; G.loan.carry = 0; G.loan.paidWeeks++;
      ds.loan = { due, paid: true };
      if (G.loan.paidWeeks === 1) award('loan1');
      if (G.loan.paidWeeks >= D.LOAN_SCHEDULE.length) { award('debtfree'); ds.loan.free = true; }
    } else {
      G.loan.strikes++; G.loan.carry = Math.round(due * 1.2);
      ds.loan = { due, paid: false, strikes: G.loan.strikes, carry: G.loan.carry };
      if (G.loan.strikes >= 2) G.phase = 'over';
    }
    Log[ds.loan.paid ? 'info' : 'warn']('LOAN', ds.loan.paid ? '주간 상환 완료' : '상환 실패', { due, gold: G.gold, strikes: G.loan.strikes, carry: G.loan.carry });
  }
  function rollTomorrow() {
    C.driftPrices(G);
    const id = C.rollEvent(G);
    const tm = { eventId: id };
    G.ds.event = id;
    if (id) {
      const e = D.EVENTS.find((x) => x.id === id);
      if (e.priceCat) Object.entries(e.priceCat).forEach(([cat, mult]) => G.priceMods.push({ cat, mult, days: e.days, src: id }));
      if (id === 'merchant') tm.merchant = true;
      if (id === 'festival') tm.visitMult = 1.4;
      if (id === 'goblin') tm.goblin = true;
      if (id === 'critic') tm.critic = true;
      if (id === 'rain') { tm.visitMult = 0.75; tm.soupBonus = 1.3; }
      if (id === 'rival') tm.visitMult = 0.8;
      if (id === 'suspicious') tm.choice = 'tear';
      if (id === 'meteor') { const sp = C.rollSpecial(G, { minRar: 4 }); C.addInv(G, sp.id, 1, sp.q, sp.mut, 0); tm.gift = sp.id; }
      if (id === 'slimeraid') {
        let eaten = 0;
        G.inv.forEach((l) => { if (['veg', 'fruit'].includes(ING[l.id].cat)) { const n = Math.ceil(l.qty * 0.3); l.qty -= n; eaten += n; } });
        G.inv = G.inv.filter((l) => l.qty > 0);
        C.addInv(G, 'slime', 3, 2, null, 0);
        tm.eaten = eaten;
      }
      Log.info('EVENT', `내일 이벤트: ${e.title}`, { id, type: e.type, badStreak: G.badStreak, gift: tm.gift || '-', eaten: tm.eaten || 0 });
    } else Log.info('EVENT', '내일은 평범한 날', { badStreak: G.badStreak });
    G.tomorrow = tm;
  }
  function bossReward() {
    const pool = D.RELICS.filter((r) => !G.relics.includes(r.id));
    const picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(C.rand(G) * pool.length), 1)[0]);
    modal({
      title: '[보스 격파] 셰프의 비기를 하나 고르세요',
      body: `<div class="grid relics">${picks.map((r) => `<div class="card relic"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p></div>`).join('')}</div>`,
      actions: picks.map((r) => ({ label: esc(r.name), act: 'pickRelicReward', data: { id: r.id }, cls: 'go' })),
    });
  }
  function gameOver() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 무시 */ }
    modal({
      title: '가게가 압류되었습니다',
      body: `<p>두 번이나 빚을 갚지 못해 상인 길드가 가게 문에 압류 딱지를 붙였다.</p><p>${G.day}일 동안 ${fmt(G.stats.served)}그릇을 팔고 ${fmt(G.stats.earned)}G를 벌었다. 발견한 레시피 ${Object.keys(G.known).filter((k) => REC[k] && REC[k].hidden).length}개.</p>`,
      actions: [{ label: '처음부터 다시', act: 'title', cls: 'go' }],
    });
  }
  function sleep() {
    if (G.phase !== 'night') return;
    G.day++;
    const tchg = C.rollTrends(G);   // v0.5.0 기간이 끝난 유행을 새 유행으로 교체
    if (tchg.removed.length) {
      Log.info('TREND', '유행 교체', { ended: tchg.removed.join(','), started: tchg.added.join(','), now: trendsText() });
      toast(`[유행 변경] ${tchg.removed.map((id) => C.trendDef(id).name).join(', ')} 종료 → ${tchg.added.map((id) => C.trendDef(id).name).join(', ')} 시작!`, 'title');
    }
    if ((G.day - 1) % 7 === 0) startWeek();
    startDay();
    save();
    if (G.today.eventId) { const e = D.EVENTS.find((x) => x.id === G.today.eventId); toast(`[오늘의 소식] ${e.title}: ${e.text}`); }
  }

  // ───────────────────────── 화면 그리기 ─────────────────────────
  function render() {
    if (!G) return;
    updateHUD();
    document.body.dataset.phase = G.phase;
    const panel = $('#panel');
    if (G.phase === 'service') {
      if (ui.panelMode !== 'service') { panel.innerHTML = renderService(); ui.panelMode = 'service'; ui.ticketSig = ''; }
      updateService();
      return;
    }
    ui.panelMode = G.phase;
    const y = panel.scrollTop;
    panel.innerHTML = G.phase === 'prep' ? renderPrep() : renderNight();
    panel.scrollTop = y;
  }
  function updateHUD() {
    if (!G) return;
    $('#h-day').textContent = `${C.weekOf(G.day)}주차 · ${G.day}일째 (${D.WEEKDAYS[C.weekday(G.day)]})`;
    // v0.3.0: 상단 표시줄은 날짜·시각(장사 중)·금화·평판·빚만 보여 준다
    $('#h-clock').textContent = clockText();
    $('#h-clock').hidden = G.phase !== 'service';
    $('#h-gold').textContent = fmt(G.gold);
    $('#h-rep').textContent = G.rep.toFixed(1);
    const due = C.loanDue({ ...G, day: Math.ceil(G.day / 7) * 7 });
    const left = 6 - C.weekday(G.day);
    $('#h-loan').textContent = due > 0 ? `${left === 0 ? '오늘 마감' : 'D-' + left} · ${fmt(due)}G${G.loan.strikes ? ' (경고 ' + G.loan.strikes + ')' : ''}` : '빚 없음';
  }

  // v0.3.0: 알림은 오늘 장사에 실제로 영향을 주는 것만 (신장개업·오늘 이벤트·보스·마도사 버프·트렌드 한 줄)
  function noticesHTML() {
    const chips = [];
    const ob = B.openingBuff[G.day - 1];
    if (ob) chips.push(`<span class="note open">신장개업 손님 ×${ob} (${B.openingBuff.length - G.day + 1}일 남음)</span>`);
    if (G.today.eventId) { const e = D.EVENTS.find((x) => x.id === G.today.eventId); chips.push(`<span class="note ev-${e.type}"><b>${e.title}</b> ${esc(e.text)}</span>`); }
    if (G.today.boss) { const b = D.BOSSES.find((x) => x.id === G.today.boss); chips.push(`<span class="note boss"><b>보스의 날 · ${b.name}</b> ${b.rule}</span>`); }
    if (G.buffs.criticDays > 0) chips.push(`<span class="note ev-good">미식 마도사의 극찬 · 손님 ×1.6 (${G.buffs.criticDays}일)</span>`);
    C.activeTrends(G).forEach((t) => chips.push(`<span class="note trend ph-${t.phase.name}"><b>유행 · ${esc(t.def.name)}</b> ×${t.phase.mult} <small>${t.phase.name} · ${t.phase.left}일 남음 (${esc(t.def.label)}${t.def.kind === 'ing' ? '' : '인 요리'})</small></span>`));
    const tip = G.day === 1 && !G.tut ? '<p class="tip">시장에서 [필요한 만큼 사기] → 메뉴판에서 가격 확인 → 장사 시작. 장사 중에는 주문표를 눌러 직접 조리해요.</p>' : '';
    return `<div class="notes">${chips.join('')}</div>${tip}${reactionStrip()}`;
  }
  // v0.3.0: 어제 메뉴별 반응 띠 (준비 화면 맨 위). 요리마다 한 줄: 반응 + 가장 중요한 조언 하나
  function reactionStrip() {
    const ld = G.lastDish;
    if (!ld || !Object.keys(ld).length) return '';
    const rows = Object.entries(ld).map(([rid, st]) => {
      const a = C.dishAdvice(st);
      return `<li>${S.img(S.dish(rid), 24)}<b>${esc(dishName(rid))}</b><span class="verdict v-${a.tone}">${a.label}</span><small>${st.sold}/${st.orders + st.priceLeft + st.missed}명</small><span class="adv">${esc(a.tips[0].text)}</span></li>`;
    }).join('');
    return `<details class="reactions-y" data-open-key="react"${ui.open.react === false ? '' : ' open'}><summary>어제 손님 반응</summary><ul>${rows}</ul></details>`;
  }
  function startSummary() {
    const vc = C.visitorCount(G);
    const serv = G.menu.reduce((s, m) => s + C.servingsPossible(G, C.dishIngs(G, m.rid)), 0);
    return `<span class="sum">예상 손님 약 <b>${vc.n}</b>명 · 만들 수 있는 요리 <b class="${serv < vc.n * 0.8 ? 'neg' : ''}">${serv}</b>그릇${serv < vc.n * 0.8 ? ' <em class="neg">재료 부족</em>' : ''}${G.marketing !== 'none' ? ` · 홍보 ${C.MKT[G.marketing].name}` : ''}</span>`;
  }
  // v0.3.0: 탭은 필요해질 때 보인다. 1일째는 시장·메뉴판·연구, 2일째부터 상점(홍보 포함)·도감
  const TABS = [['market', '시장', 1], ['menu', '메뉴판', 1], ['enhance', '강화', 2], ['research', '연구', 1], ['shop', '상점·홍보', 2], ['codex', '도감', 2]];
  function renderPrep() {
    const tabs = TABS.filter((t) => G.day >= t[2]);
    if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = 'market';
    const body = { market: tabMarket, menu: tabMenu, enhance: tabEnhance, research: tabResearch, shop: tabShop, codex: tabCodex }[ui.tab]();
    return `<div class="prep-head">${noticesHTML()}</div>` +
      `<nav class="tabs scroll" role="tablist">${tabs.map(([id, n]) => `<button class="tab${ui.tab === id ? ' on' : ''}" type="button" role="tab" aria-selected="${ui.tab === id}" data-act="tab" data-id="${id}">${n}</button>`).join('')}</nav>` +
      `<div class="tab-body">${body}</div>` +
      `<div class="start-bar">${startSummary()}<button class="btn go big" type="button" data-act="startService">장사 시작 ▶</button></div>`;
  }
  function priceArrow(cur, base) {
    const d = cur - base;
    if (Math.abs(d) < Math.max(1, base * 0.04)) return '';
    return d > 0 ? `<i class="up">▲${Math.round((d / base) * 100)}%</i>` : `<i class="down">▼${Math.round((-d / base) * 100)}%</i>`;
  }
  function invHTML() {
    if (!G.inv.length) return '<p class="muted">창고가 비어 있어요.</p>';
    const lots = G.inv.slice().sort((a, b) => ING[b.id].rar - ING[a.id].rar || a.id.localeCompare(b.id) || a.fresh - b.fresh);
    return `<div class="inv">${lots.map((l) => `<button class="slot-btn" type="button" data-act="ingInfo" data-id="${l.id}" title="${esc(ING[l.id].name)}">${ingSlot(l.id, { qty: l.qty, q: l.q, golden: !!l.mut, fresh: ING[l.id].shelf >= 99 ? 99 : l.fresh })}</button>`).join('')}</div>`;
  }
  // 접히는 칸: 다시 그려도 열림 상태를 기억한다 (ui.open[key])
  const fold = (key, title, inner, defOpen) => `<details class="fold" data-open-key="${key}"${(ui.open[key] ?? defOpen) ? ' open' : ''}><summary>${title}</summary>${inner}</details>`;
  function stapleCard(s, extra) {
    const it = ING[s.id];
    return `<div class="card item"><button class="slot-btn" type="button" data-act="ingInfo" data-id="${s.id}">${ingSlot(s.id)}</button>` +
      `<div class="item-txt"><b>${tierBadge(it.rar)} ${esc(it.name)}</b>${traitChips(s.id)}<small>보유 ${C.invCount(G, s.id)}${extra || ''}</small>` +
      `<span class="price">${ic('coin')}${fmt(s.price)}G ${priceArrow(s.price, Math.round(it.price * D.QUALITY_PRICE[2]))}</span></div>` +
      `<div class="item-buy"><button class="btn sm" type="button" data-act="buyStaple" data-id="${s.id}" data-n="1">+1</button><button class="btn sm" type="button" data-act="buyStaple" data-id="${s.id}" data-n="5">+5</button></div></div>`;
  }
  // v0.3.0 시장: 맨 위에 '오늘 메뉴에 필요한 재료'만. 나머지 재료·특별 매대·창고는 접어 둔다
  function tabMarket() {
    const m = G.market;
    const vc = C.visitorCount(G);
    const plan = C.stockPlan(G, G.menu, vc.n);
    const needIds = plan.lines.map((l) => l.id);
    let total = 0;
    const needCards = plan.lines.map((l) => {
      const st = m.staples.find((x) => x.id === l.id);
      if (st) { total += st.price * l.buy; return stapleCard(st, ` / 필요 ${l.need}${l.buy ? ` · <b class="neg">${l.buy}개 부족</b>` : ' · 충분'}`); }
      const sp = m.special.findIndex((x) => x.id === l.id && x.qty > 0);
      return `<div class="card item"><span class="slot-btn">${ingSlot(l.id)}</span><div class="item-txt"><b>${esc(ING[l.id].name)}</b>${traitChips(l.id)}<small>보유 ${l.have} / 필요 ${l.need}</small>` +
        `<span class="price">${sp >= 0 ? `특별 매대에 ${m.special[sp].qty}개 · ${fmt(m.special[sp].price)}G` : '<span class="muted">오늘은 시장에 없음</span>'}</span></div>` +
        `${sp >= 0 ? `<div class="item-buy"><button class="btn sm" type="button" data-act="buySpecial" data-i="${sp}">사기</button></div>` : ''}</div>`;
    }).join('');
    const short = plan.lines.reduce((a, l) => a + (m.staples.some((x) => x.id === l.id) ? l.buy : 0), 0);
    const needHTML = `<div class="need-box"><div class="row-h"><h3>오늘 메뉴에 필요한 재료</h3><small class="muted">예상 손님 ${vc.n}명 · 요리마다 ${plan.perDish}그릇 기준</small></div>` +
      `<div class="grid items">${needCards || '<p class="muted">메뉴판에 요리를 올리면 필요한 재료가 여기에 나와요.</p>'}</div>` +
      `<button class="btn go buy-need" type="button" data-act="buyNeeded" ${short ? '' : 'disabled'}>${short ? `필요한 만큼 사기 · ${short}개 ${fmt(total)}G` : '재료 충분 ✓'}</button></div>`;
    const others = m.staples.filter((s) => !needIds.includes(s.id)).map((s) => stapleCard(s)).join('');
    const special = m.special.map((s, i) => {
      const it = ING[s.id];
      return `<div class="card item special rar-b-${it.rar}${s.mut ? ' golden' : ''}"><button class="slot-btn" type="button" data-act="ingInfo" data-id="${s.id}">${ingSlot(s.id, { q: s.q, golden: !!s.mut })}</button>` +
        `<div class="item-txt"><b>${s.mut ? '황금 ' : ''}${esc(it.name)}</b>${traitChips(s.id)}<small>${tierBadge(it.rar)}${s.merchant ? ' · 떠돌이 상인 반값' : ''}</small>` +
        `<span class="price">${ic('coin')}${fmt(s.price)}G · 남은 ${s.qty}개</span></div>` +
        `<div class="item-buy"><button class="btn sm" type="button" data-act="buySpecial" data-i="${i}" ${s.qty <= 0 ? 'disabled' : ''}>${s.qty <= 0 ? '품절' : '사기'}</button></div></div>`;
    }).join('');
    const rr = B.rerollBase + m.rerolls * B.rerollStep;
    return needHTML +
      fold('mk-others', `다른 기본 재료 <small class="muted">연구용 · ${m.staples.length - needIds.filter((id) => m.staples.some((x) => x.id === id)).length}종</small>`, `<div class="grid items">${others}</div>`, false) +
      fold('mk-special', `특별 매대 <small class="muted">희귀 재료 · ${m.special.length}종</small>`, `<div class="row-h"><small class="muted">품질(★)이 무작위예요.</small><button class="btn sm" type="button" data-act="reroll">새로 진열 ${rr}G</button></div><div class="grid items">${special}</div>`, false) +
      fold('mk-inv', `내 창고 <small class="muted">${G.inv.reduce((a, l) => a + l.qty, 0)}개 · D-숫자 = 상하기까지 남은 날</small>`, invHTML(), false);
  }
  function comboBadges(ids, rid) {
    const info = C.detectCombos(ids);
    const parts = info.combos.map((c) => `<span class="badge c-${c}">${D.COMBOS[c].name}${c === 'lightdark' ? ' (도박)' : ''} ×${D.COMBOS[c].mult}</span>`);
    info.good.forEach(([a, b]) => parts.push(`<span class="badge good">♥ ${esc(ING[a].name.split(' ').pop())}+${esc(ING[b].name.split(' ').pop())}</span>`));
    info.bad.forEach(([a, b]) => parts.push(`<span class="badge bad">✕ ${esc(ING[a].name.split(' ').pop())}+${esc(ING[b].name.split(' ').pop())}</span>`));
    if (rid && C.trendMult(G, rid) > 1) parts.push(`<span class="badge trend">유행 ×${C.trendMult(G, rid)}</span>`);
    return parts.join('') || '<span class="muted">족보 없음</span>';
  }
  // v0.3.0: 가격 정보는 '재료비 · 한 그릇 이익 · 적정가 대비 수준' 한 줄로
  function priceInfo(m) {
    const cost = C.dishCost(G, m.rid), fair = C.fairPrice(G, m.rid);
    const r = m.price / fair;
    const lvl = r < 0.7 ? ['아주 싼 편', 'pos'] : r < 0.95 ? ['싼 편', 'pos'] : r <= 1.1 ? ['적당', ''] : r <= 1.4 ? ['비싼 편', 'neg'] : ['아주 비쌈', 'neg'];
    const w = C.priceWarnings(m.price, cost, fair);
    return `<span>재료비 <b>${cost}G</b></span><span>한 그릇 이익 <b class="${m.price - cost < 0 ? 'neg' : ''}">${m.price - cost >= 0 ? '+' : ''}${m.price - cost}G</b></span>` +
      `<span>적정가 ${fair}G 대비 <b class="${lvl[1]}">${lvl[0]}</b></span>` + (w.length ? `<span class="warn">${w.join(' · ')}</span>` : '');
  }
  // 레시피 재료 문구: 구성 재료 + 맛내는 재료. 변형 레시피는 레시피에 없는 재료를 따로 표시한다
  function recText(rid) {
    const r = C.recOf(G, rid);
    const nm = (id) => `${esc(ING[id].name)}${r.extras && r.extras.includes(id) ? '<b class="neg">*</b>' : ''}`;
    return r.ings.map(nm).join(' + ') + ((r.seasons || []).length ? ` · 맛내기 ${r.seasons.map(nm).join(' + ')}` : '');
  }
  function menuCard(m, i) {
    const rec = C.recOf(G, m.rid), k = G.known[m.rid];
    const ids = C.dishIngs(G, m.rid);
    const cost = C.dishCost(G, m.rid), fair = C.fairPrice(G, m.rid);
    const lo = Math.max(1, Math.round(cost * 0.5)), hi = Math.max(lo + 10, Math.round(fair * 2));
    const lv = C.masteryLv(G, m.rid);
    const nEx = C.extraCount(G, m.rid);
    // 어제 반응 + 조언 (제안 가격이 있으면 한 번에 적용하는 버튼)
    const st = G.lastDish && G.lastDish[m.rid];
    let yday = '';
    if (st) {
      const a = C.dishAdvice(st);
      const tip = a.tips.find((t) => t.price) || a.tips[0];
      yday = `<div class="yday"><span class="verdict v-${a.tone}">어제 ${a.label}</span><small>${st.sold}그릇 판매${a.sat != null ? ` · 만족 ${a.sat.toFixed(1)}` : ''}${st.priceLeft ? ` · 비싸서 ${st.priceLeft}명` : ''}${st.missed ? ` · 재료 없어 ${st.missed}명` : ''}</small>` +
        `<p class="adv">${esc(tip.text)}${tip.price && tip.price !== m.price ? ` <button class="btn sm go" type="button" data-act="priceApply" data-i="${i}" data-v="${tip.price}">${tip.price}G로 바꾸기</button>` : ''}</p></div>`;
    }
    const more = `<div class="badges">${comboBadges(ids, m.rid)}</div>` +
      (nEx ? `<p class="neg">레시피에 없는 재료 ${nEx}개(*): 적정가 ×${C.variantFactor(nEx).toFixed(2)}, 손님 만족도 -${(B.variantSatPenalty * nEx).toFixed(1)}. 원래 레시피 「${esc(REC[rec.base].name)}」를 찾으면 더 좋아요.</p>` : '') +
      `<p class="muted">${tierBadge(C.recTier(m.rid))} 등급 · 품질 <span class="grade g-${k.grade}">${k.grade}</span>${k.patent > 0 ? ` · 특허 ${k.patent}일(적정가 ×${B.patentMult})` : ''} · 숙련 <b>Lv ${lv}</b>/${B.masteryMax} (강화 탭) · ${k.cooked}그릇 · 조리 미니게임 ${C.cookRounds(G, m.rid).length}판</p>` +
      `<div class="menu-foot"><button class="btn sm${G.special === m.rid ? ' on' : ''}" type="button" data-act="special" data-rid="${m.rid}" aria-pressed="${G.special === m.rid}">오늘의 특선</button>` +
      `<button class="btn sm ghost" type="button" data-act="priceSuggest" data-i="${i}">기본가 ${C.basePrice(G, m.rid)}G로</button><button class="btn sm ghost" type="button" data-act="priceFair" data-i="${i}">적정가 ${fair}G로</button></div>`;
    return `<article class="card menu" id="menu-${i}">` +
      `<div class="menu-top">${S.img(S.dish(m.rid), 52)}<div class="menu-title"><b>${esc(k.name)}</b>` +
      `<small>${ids.map((id) => `${esc(ING[id].name)} <b class="${C.invCount(G, id) < 1 ? 'neg' : ''}">${C.invCount(G, id)}</b>`).join(' + ')}</small></div>` +
      `<span class="serv">${C.servingsPossible(G, ids)}그릇</span><button class="btn sm ghost" type="button" data-act="menuRemove" data-i="${i}">빼기</button></div>` +
      yday +
      `<div class="price-row"><label for="price-${i}" class="sr">${esc(k.name)} 가격</label><input type="range" id="price-${i}" data-act="menuPrice" data-i="${i}" min="${lo}" max="${hi}" step="1" value="${Math.min(hi, Math.max(lo, m.price))}">` +
      `<input type="number" id="pricen-${i}" data-act="menuPrice" data-i="${i}" min="1" value="${m.price}" aria-label="${esc(k.name)} 가격 입력"><span>G</span></div>` +
      `<div class="price-info">${priceInfo(m)}</div>` +
      fold(`more-${m.rid}`, '더 보기 <small class="muted">족보·특선·등급</small>', more, nEx > 0) +
      `</article>`;
  }
  function tabMenu() {
    const others = Object.keys(G.known).filter((rid) => !G.menu.some((m) => m.rid === rid));
    const full = G.menu.length >= menuSlots();
    return `<p class="hint">메뉴 ${G.menu.length}/${menuSlots()}칸 · 처음 가격(기본가)은 오늘 시세로 친 재료비 + ${Math.round((B.basicMargin - 1) * 100)}%예요.</p>${G.menu.map(menuCard).join('') || '<p class="muted">메뉴판이 비어 있어요. 아래 내 레시피에서 올려 주세요.</p>'}` +
      (others.length ? `<h3>내 레시피</h3><div class="grid recipes">${others.map((rid) => `<div class="card recipe">${S.img(S.dish(rid), 40)}<div><b>${esc(dishName(rid))}</b><small>${tierBadge(C.recTier(rid))} ${recText(rid)}</small></div><button class="btn sm" type="button" data-act="menuAdd" data-rid="${rid}" ${full ? 'disabled' : ''}>메뉴에 올리기</button></div>`).join('')}</div>` : '');
  }
  // v0.5.0 숙련 강화: 골드 + 레시피 재료를 쓰고 확률로 성공. 숙련 1레벨당 적정가 +3%, 조리 판정 +4%, Lv3부터 알바가 만들 수 있다
  function tabEnhance() {
    const rids = Object.keys(G.known).sort((a, b) => C.recTier(b) - C.recTier(a) || a.localeCompare(b));
    const cards = rids.map((rid) => {
      const k = G.known[rid], info = C.enhanceInfo(G, rid), msg = ui.enhMsg && ui.enhMsg.rid === rid ? ui.enhMsg : null;
      const pips = Array.from({ length: B.masteryMax }, (_, i) => `<i class="pip${i < info.lv ? ' on' : ''}"></i>`).join('');
      const eff = (lv) => `적정가 +${Math.round(B.masteryPrice * lv * 100)}% · 판정 범위 +${Math.round(B.masteryZone * lv * 100)}%`;
      const body = info.max ? '<p class="pos"><b>최대 레벨!</b></p>'
        : `<div class="enh-cost"><span class="${G.gold < info.gold ? 'neg' : ''}">${ic('coin')} ${fmt(info.gold)}G</span>${info.items.map((i) => `<span class="${i.have < i.need ? 'neg' : ''}">${ingSlot(i.id, { size: 24, plain: true })} ${esc(ING[i.id].name)} ${i.have}/${i.need}</span>`).join('')}</div>` +
          `<p class="enh-chance">성공 확률 <b>${Math.round(info.chance * 100)}%</b>${info.pity ? ` <small class="muted">(기본 ${Math.round(info.base * 100)}% + 연속 실패 ${info.pity}회 × ${Math.round(B.enhancePity * 100)}%)</small>` : ''} · 성공하면 ${eff(info.lv + 1)}</p>` +
          `<button class="btn go" type="button" data-act="enhance" data-rid="${rid}" ${info.enough ? '' : 'disabled'}>${info.enough ? `강화 시도 (Lv ${info.lv} → ${info.lv + 1})` : '골드나 재료가 모자라요'}</button>`;
      return `<article class="card enh"><div class="menu-top">${S.img(S.dish(rid), 44)}<div class="menu-title"><b>${esc(k.name)}</b><small>${tierBadge(C.recTier(rid))} 등급 · 품질 ${k.grade} · 지금 ${eff(info.lv)}</small></div><span class="serv">Lv ${info.lv}</span></div>` +
        `<div class="pips">${pips}</div>${body}${msg ? `<p class="enh-msg ${msg.ok ? 'pos' : 'neg'}">${esc(msg.text)}</p>` : ''}</article>`;
    }).join('');
    return `<p class="hint">레시피를 골라 숙련도를 키워요. <b>골드 + 그 레시피의 재료</b>가 들어가고, 실패하면 모두 사라지지만 다음 시도 확률이 5%p씩 올라가요. 레벨이 오를수록 확률은 낮고 재료는 더 들어요(Lv4부터 2배, Lv8부터 3배).</p><div class="enh-list">${cards}</div>`;
  }
  A.enhance = (d) => {
    const res = C.enhance(G, d.rid);
    if (res.error) { toast(res.error === 'gold' ? '골드가 모자라요.' : res.error === 'items' ? '재료가 모자라요.' : '이미 최대 레벨이에요.', 'warn'); AU.sfx.miss(); return; }
    G.ds.enhance += res.info.gold;
    const nm = dishName(d.rid);
    ui.enhMsg = { rid: d.rid, ok: res.success, text: res.success ? `성공! ${nm} 숙련 Lv ${res.lv}` : `실패… (${Math.round(res.info.chance * 100)}% 중 ${Math.round(res.roll * 100)}). 다음 시도 확률 +${Math.round(B.enhancePity * 100)}%p` };
    if (res.success) { AU.sfx.discover(); toast(`[숙련 강화] ${nm} Lv ${res.lv}${res.lv === 3 ? ' — 이제 알바가 만들 수 있어요' : ''}`, 'title'); } else { AU.sfx.miss(); toast(`[숙련 강화 실패] ${nm}`, 'warn'); }
    Log.info('ENHANCE', res.success ? '숙련 강화 성공' : '숙련 강화 실패', { rid: d.rid, lvBefore: res.info.lv, lvAfter: res.lv, chance: C.r2(res.info.chance), roll: res.roll, pity: res.info.pity, gold: res.info.gold, used: res.info.items.map((i) => `${i.id}x${i.need}`).join(',') });
    render();
  };
  // v0.4.0 연구: 구성 재료(1개 이상, 제한 없음) + 맛내는 재료(선택, 제한 없음) → 실험. 고른 재료만 1개씩 쓴다
  function tabResearch() {
    const res = ui.research;
    const mk = (id, mark) => `<button class="slot-btn lab-slot${mark ? ' m-' + mark : ''}" type="button" data-act="selAdd" data-id="${id}">${ingSlot(id, { size: 44 })}<small>${esc(ING[id].name)}</small></button>`;
    const slots = ui.sel.map((id) => mk(id, res && res.marks ? res.marks[res.ids.indexOf(id)] : '')).join('') || '<div class="slot-empty">구성 재료</div>';
    const sslots = ui.seasonSel.map((id) => mk(id, res && res.seasonMarks ? res.seasonMarks[res.seasons.indexOf(id)] : '')).join('') || '<div class="slot-empty">맛내기 (선택)</div>';
    const owned = [...new Set(G.inv.map((l) => l.id))].sort((a, b) => ING[a].rar - ING[b].rar);
    const picker = (role) => owned.filter((id) => (ING[id].role === 'season') === (role === 'season')).map((id) => {
      const on = (role === 'season' ? ui.seasonSel : ui.sel).includes(id);
      return `<button class="pick-card${on ? ' picked' : ''}" type="button" data-act="selAdd" data-id="${id}">${ingSlot(id, { qty: C.invCount(G, id), size: 32 })}<span class="pc-txt"><b>${tierBadge(ING[id].rar)} ${esc(ING[id].name)}</b>${traitChips(id)}</span></button>`;
    }).join('') || '<p class="muted">창고에 없어요. 시장에서 사 오세요.</p>';
    let result = '';
    if (res && res.marks) {
      const msg = res.sameMains && res.needSeason ? '구성 재료는 맞았어요! 맛내는 재료를 바꿔 보세요.'
        : res.sameMains ? '구성 재료는 맞았어요! 맛내는 재료가 달라요.'
          : res.missingMains > 0 && res.marks.every((m) => m === 'hit') ? `재료가 더 필요해요. (가까운 레시피와 ${res.sim}% 비슷)`
            : res.marks.every((m) => m === 'miss') ? '이 재료들로 만드는 요리는 아직 모르는 것 같아요. 단서를 참고해 보세요.'
              : `가장 가까운 미발견 레시피와 ${res.sim}% 비슷해요.`;
      result = `<div class="sysmsg">[시스템] ${msg}</div>` +
        '<p class="marks-help"><span class="m-hit">초록</span> 맞음 · <span class="m-near">노랑</span> 같은 종류의 다른 재료 · <span class="m-miss">회색</span> 관계없음</p>';
    } else if (res && res.already) result = `<div class="sysmsg">[시스템] 이미 알고 있는 레시피: ${esc(dishName(res.already))} (재료는 쓰지 않았어요)</div>`;
    else if (res && res.none) result = '<div class="sysmsg">[시스템] 모든 레시피를 찾았어요!</div>';
    // 단서: 손님이 흘려 준 것만, 재료 일부만 보인다
    const clueRows = Object.entries(G.clues || {}).filter(([rid]) => REC[rid] && !G.known[rid]).map(([rid, c]) => {
      const r = REC[rid], items = C.clueItems(r);
      const cells = c.cat
        ? `<span class="clue-q" title="재료 1개짜리 요리">${D.CATS[c.cat]} 종류 ?</span>`
        : items.map((id) => (c.rev.includes(id) ? `<span class="clue-hit">${ingSlot(id, { size: 26 })}<small>${esc(ING[id].name)}</small></span>` : `<span class="clue-q" title="${ING[id].role === 'season' ? '맛내는 재료' : '구성 재료'}">?</span>`)).join('');
      return `<li>${S.img(S.silhouette(rid), 28)}<span class="clue-cells">${cells}</span><small class="muted">${items.length === 1 ? '재료 1개' : `재료 ${items.length}개 중 ${c.rev.length}개 알아냄`}</small></li>`;
    }).join('');
    const total = ui.sel.length + ui.seasonSel.length;
    return `<p class="muted">구성 재료는 1개 이상, 맛내는 재료는 없어도 돼요. 개수 제한은 없지만 <b>레시피에 없는 재료가 많을수록 손님 반응이 나빠져요.</b></p>` +
      `<div class="lab-wrap"><div class="lab">${slots}</div><span class="lab-plus">+</span><div class="lab">${sslots}</div></div>` +
      `<div class="row"><button class="btn go" type="button" data-act="doResearch" ${ui.sel.length ? '' : 'disabled'}>실험하기</button><button class="btn ghost" type="button" data-act="selClear">비우기</button><small class="muted">${total ? `고른 재료 ${total}개가 1개씩 사라져요.` : '실험하면 고른 재료가 1개씩 사라져요.'}</small></div>${result}` +
      `<h3>구성 재료 고르기 <small class="muted">창고 · 맛이 없는 것도 있어요</small></h3><div class="pick-list">${picker('main')}</div>` +
      `<h3>맛내는 재료 고르기 <small class="muted">선택 · 단맛·짠맛·신맛·매운맛 등</small></h3><div class="pick-list">${picker('season')}</div>` +
      `<h3>단서 <small class="muted">손님이 가끔 재료 일부를 귀띔해 줘요</small></h3>` +
      (clueRows ? `<ul class="clues">${clueRows}</ul>` : '<p class="muted">아직 들은 단서가 없어요. 장사 중 손님이 가끔 알려 줘요.</p>');
  }
  // v0.3.0: 홍보를 상점 탭 맨 위로 합쳤다 (탭 수 줄이기)
  function tabShop() {
    const promo = `<div class="row-h"><h3>오늘 홍보</h3><small class="muted">하루 하나 · 장사 시작 때 결제 · 팔로워 ${fmt(G.followers)}명 (50명마다 손님 +1)</small></div>` +
      `<div class="grid promos" role="radiogroup" aria-label="홍보 방법">${D.MARKETING.map((m) => `<button class="card promo${G.marketing === m.id ? ' on' : ''}" type="button" role="radio" aria-checked="${G.marketing === m.id}" data-act="marketing" data-id="${m.id}"><b>${m.name}</b><span class="price">${m.cost ? fmt(m.cost) + 'G' : '무료'}</span><small>${m.desc}</small></button>`).join('')}</div>`;
    const owned = Array.from({ length: B.relicSlots }, (_, i) => {
      const id = G.relics[i];
      if (!id) return '<div class="card relic empty">빈 비기 슬롯</div>';
      const r = C.RELIC[id];
      return `<div class="card relic own"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p><button class="btn sm ghost" type="button" data-act="sellRelic" data-id="${id}">팔기 +${Math.floor(r.cost / 2)}G</button></div>`;
    }).join('');
    const offers = G.relicShop.map((id) => { const r = C.RELIC[id]; return `<div class="card relic"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p><button class="btn sm" type="button" data-act="buyRelic" data-id="${id}">${fmt(r.cost)}G</button></div>`; }).join('') || '<p class="muted">오늘은 다 팔렸어요.</p>';
    const ups = D.UPGRADES.map((u) => {
      const have = G.upgrades[u.id], locked = u.req && !G.upgrades[u.req];
      return `<div class="card up${have ? ' own' : ''}"><b>${u.name}</b><p>${u.desc}</p>${have ? '<span class="tag">보유</span>' : `<button class="btn sm" type="button" data-act="buyUpgrade" data-id="${u.id}" ${locked ? 'disabled' : ''}>${locked ? '먼저 테이블 추가' : fmt(u.cost) + 'G'}</button>`}</div>`;
    }).join('');
    return promo + `<h3>가게 확장</h3><div class="grid relics">${ups}</div>` +
      fold('shop-relic', `셰프의 비기 ${G.relics.length}/${B.relicSlots} <small class="muted">판매 정산에 배율을 더하는 유물</small>`,
        `<div class="grid relics">${owned}</div><div class="row-h"><h3>비밀 상점</h3><button class="btn sm" type="button" data-act="rerollRelic">새로고침 ${B.relicRerollBase + G.relicRerolls * B.relicRerollStep}G</button></div><div class="grid relics">${offers}</div>`, false);
  }
  function tabCodex() {
    const found = Object.keys(G.known).filter((k) => REC[k]).length;
    const ings = D.INGREDIENTS.map((it) => (G.codex.ings[it.id]
      ? `<button class="slot-btn" type="button" data-act="ingInfo" data-id="${it.id}" title="${esc(it.name)}">${ingSlot(it.id, { size: 36 })}</button>`
      : `<span class="slot unknown">${S.img(S.icon('question'), 24)}</span>`)).join('');
    const titles = D.TITLES.map((t) => `<div class="card title${G.titles[t.id] ? ' own' : ''}"><b>${G.titles[t.id] ? t.name : '???'}</b><small>${t.desc}</small></div>`).join('');
    const sp = D.SPECIES.map((s) => `<span class="chip${G.codex.species[s.id] ? '' : ' lack'}">${G.codex.species[s.id] ? s.name : '???'}</span>`).join('');
    return `<div class="stats-row"><div><b>${found}/${D.RECIPES.length}</b><small>레시피 (변형 제외)</small></div><div><b>${Object.keys(G.codex.ings).length}/${D.INGREDIENTS.length}</b><small>재료</small></div><div><b>${fmt(G.stats.served)}</b><small>판매한 그릇</small></div><div><b>${fmt(G.stats.earned)}G</b><small>총 매출</small></div></div>` +
      `<h3>재료 도감</h3><div class="inv">${ings}</div><h3>만난 손님</h3><div class="chips">${sp}</div><h3>칭호</h3><div class="grid titles">${titles}</div>` +
      `<p class="muted">시드 ${G.seed} · ${VERSION} · 같은 시드로 시작하면 시장·손님·이벤트가 똑같이 나옵니다.</p>`;
  }

  function renderService() {
    // v0.3.0: 가게 닫기 버튼은 0.2초마다 다시 그리는 svc-top 밖에 둔다 (클릭이 사라지지 않게)
    return `<div class="svc"><div class="svc-head"><div class="svc-top" id="svc-top"></div><button class="btn sm ghost" id="b-close" type="button" data-act="closeEarly">가게 닫기</button></div><div class="tickets" id="tickets"></div><div class="station" id="station">${stationIdle()}</div></div>`;
  }
  function stationIdle() {
    return '<div class="station-idle"><b>조리대</b><p>주문표를 누르거나 숫자키 <kbd>1</kbd>~<kbd>9</kbd>로 조리를 시작하세요.</p><p class="muted">조리하는 동안 시간은 절반 속도로 흐르고, 내 요리를 기다리는 손님은 인내심이 줄지 않습니다.</p></div>';
  }
  function updateService() {
    const s = G.svc;
    if (!s) return;
    const need = C.hasRelic(G, 'drum') ? 3 : B.feverNeed;
    const dots = Array.from({ length: need }, (_, i) => `<i class="dot${i < s.combo ? ' on' : ''}"></i>`).join('');
    const top = $('#svc-top');
    if (top) {
      // v0.3.0: 남은 재료로 만들 수 있는 그릇 수를 요리마다 보여 준다 (품절 임박을 바로 알 수 있게)
      const stock = G.menu.map((m) => { const n = C.servingsPossible(G, C.dishIngs(G, m.rid)); return `<span class="stock${n === 0 ? ' out' : n <= 2 ? ' low' : ''}">${S.img(S.dish(m.rid), 16)}${n === 0 ? '품절' : n + '그릇'}</span>`; }).join('');
      top.innerHTML = `<span>서빙 <b>${G.ds.served}</b></span><span>놓침 <b class="${G.ds.lost ? 'neg' : ''}">${G.ds.lost}</b></span>${stock}` +
        `<span class="combo" title="PERFECT +1 · GOOD 유지 · MISS 초기화">피버 ${dots}</span>${s.fever > 0 ? `<span class="fever">피버 ×2 · ${Math.ceil(s.fever)}초</span>` : ''}`;
    }
    const bc = $('#b-close');
    if (bc) { bc.disabled = !!s.closing; bc.textContent = s.closing ? '마감 중' : '가게 닫기'; }
    const box = $('#tickets');
    if (!box) return;
    const sig = s.tickets.map((t) => `${t.id}:${t.cooking ? 1 : 0}${t.staff ? 1 : 0}${t.short ? 1 : 0}`).join(',') + `|${!!s.cooking}`;
    if (sig !== ui.ticketSig) {
      ui.ticketSig = sig;
      // v0.1.1: 주문표를 통째로 다시 그리지 않고 바뀐 표만 교체한다.
      // (새 주문이 들어오는 순간 목록 전체가 교체되어, 누르던 주문표 클릭이 사라지던 문제)
      const list = s.tickets.slice().sort((a, b) => a.no - b.no).filter((t) => custOf(t.cid));
      const empty = box.querySelector('.empty');
      if (list.length && empty) empty.remove();
      const keep = new Set();
      let prev = null;
      list.forEach((t) => {
        const c = custOf(t.cid);
        const key = `${t.cooking ? 1 : 0}${t.staff ? 1 : 0}${t.short ? 1 : 0}${s.cooking ? 1 : 0}`;
        keep.add(String(t.id));
        let el = box.querySelector(`.ticket[data-tid="${t.id}"]`);
        if (!el || el.dataset.k !== key) {
          const state = t.cooking ? '조리 중' : t.staff ? '알바 조리 중' : t.short ? '재료 부족' : '';
          const tmp = document.createElement('div');
          tmp.innerHTML = `<button class="ticket${t.cooking ? ' cooking' : ''}${t.short ? ' short' : ''}${t.staff ? ' staff' : ''}" type="button" data-act="cook" data-tid="${t.id}" data-k="${key}" ${s.cooking || t.staff ? 'disabled' : ''}>` +
            `<span class="no">${t.no}</span>${S.img(S.dish(t.rid), 36)}<span class="t-body"><b>${esc(dishName(t.rid))}${t.portions > 1 ? ' ×3' : ''}</b>` +
            `<small>${S.img(S.person(c.look), 14)} ${esc(c.name)} · ${fmt(t.price)}G</small><span class="pbar"><i data-cid="${c.id}"></i></span></span>${state ? `<em>${state}</em>` : ''}</button>`;
          const nel = tmp.firstElementChild;
          if (el) el.replaceWith(nel);
          el = nel;
        }
        const want = prev ? prev.nextElementSibling : box.firstElementChild;
        if (want !== el) box.insertBefore(el, want);
        prev = el;
      });
      box.querySelectorAll('.ticket').forEach((el) => { if (!keep.has(el.dataset.tid)) el.remove(); });
      if (!list.length && !box.querySelector('.empty')) box.innerHTML = '<p class="muted empty">아직 주문이 없어요.</p>';
    }
    box.querySelectorAll('.pbar i').forEach((el) => {
      const c = custOf(+el.dataset.cid);
      if (!c) return;
      el.style.width = `${Math.max(0, c.patience) * 100}%`;
      el.className = c.patience > 0.5 ? '' : c.patience > 0.25 ? 'mid' : 'low';
    });
  }

  function renderNight() {
    const ds = G.ds;
    const net = G.gold - ds.startGold;
    const rows = [['메뉴 매출', ds.revenue], ['팁·감동 보너스', ds.tips], ['재료 구입', -ds.spent], ['홍보', -ds.marketing], ['상점·확장', -ds.shop], ['알바 일급', -ds.wage], ['숙련 강화', -(ds.enhance || 0)]];
    if (ds.loan && ds.loan.paid) rows.push(['빚 상환', -ds.loan.due]);
    const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r[1])));
    const rowsHTML = rows.filter((r) => r[1]).map(([n, v]) => `<li><span>${n}</span><i class="${v < 0 ? 'neg' : 'pos'}" style="width:${(Math.abs(v) / maxAbs) * 100}%"></i><b class="${v < 0 ? 'neg' : 'pos'}">${v > 0 ? '+' : ''}${fmt(v)}G</b></li>`).join('');
    const avgSat = mean(ds.sats);
    const picks = [];
    const revs = ds.reviews.slice();
    while (picks.length < 2 && revs.length) picks.push(revs.splice(Math.floor(Math.random() * revs.length), 1)[0]);
    // v0.3.0: 메뉴별 반응 (요리마다 판매/수요·만족·반응·조언 한 줄)
    const dishRows = Object.entries(ds.dish).map(([rid, st]) => {
      const a = C.dishAdvice(st);
      const demand = st.orders + st.priceLeft + st.missed;
      return `<li><div class="r-top">${S.img(S.dish(rid), 32)}<b>${esc(dishName(rid))}</b><span class="verdict v-${a.tone}">${a.label}</span></div>` +
        `<div class="r-nums"><span>판매 <b>${st.sold}</b>/${demand}명</span><span>만족 <b>${a.sat != null ? a.sat.toFixed(1) : '-'}</b></span><span>가격 ${st.price}G</span>` +
        `${st.priceLeft ? `<span class="neg">비싸서 ${st.priceLeft}</span>` : ''}${st.missed ? `<span class="neg">재료 없어 ${st.missed}</span>` : ''}${st.lost ? `<span class="neg">기다리다 ${st.lost}</span>` : ''}</div>` +
        `<p class="adv">${a.tips.map((t) => esc(t.text)).join(' ')}</p></li>`;
    }).join('');
    const closeNote = ds.closeReason === 'done' ? `<p>손님이 모두 다녀가서 일찍 마감했어요.${ds.idleSkipped ? ` (한가한 ${Math.round(ds.idleSkipped)}초는 건너뜀)` : ''}</p>` : ds.closeReason === 'soldout' ? `<p class="neg">재료가 떨어져 일찍 문을 닫았어요.${ds.notCome ? ` 오지 못한 손님 ${ds.notCome}명.` : ''}</p>` : ds.closeReason === 'manual' ? '<p>직접 가게 문을 일찍 닫았어요.</p>' : '';
    const reactions = `<div class="card reactions"><h3>메뉴별 손님 반응</h3>${closeNote}<ul class="r-list">${dishRows || '<li>판 요리가 없어요.</li>'}</ul>` +
      (picks.length ? `<div class="reviews">${picks.map((r) => `<p><span class="stars">${'★'.repeat(Math.max(1, r.stars))}${'☆'.repeat(5 - Math.max(1, r.stars))}</span> ${esc(r.text)}</p>`).join('')}</div>` : '') + '</div>';
    const ev = G.tomorrow && G.tomorrow.eventId ? D.EVENTS.find((e) => e.id === G.tomorrow.eventId) : null;
    const nextDay = G.day + 1;
    const nextBoss = (nextDay % 7 === 0) ? D.BOSSES.find((b) => b.id === G.boss) : null;
    const extras = [];
    if (ds.critic != null) extras.push(`<p class="reveal">방금 그 수상한 마법사는 <b>미식 마도사</b>였다! 만족도 ${ds.critic.toFixed(1)} → ${ds.critic >= 4 ? '사흘간 손님 ×1.6, 팔로워 +100' : ds.critic < 3 ? '평판 -0.4' : '별일 없이 지나갔다'}</p>`);
    if (ds.tasting) extras.push(`<p>귀족 시식회: 평균 만족 ${ds.tasting.avg} → 평판 ${ds.tasting.d > 0 ? '+' : ''}${ds.tasting.d}</p>`);
    if (G.today.boss) extras.push(`<p class="${ds.bossWin ? 'pos' : 'neg'}">보스 손님: ${ds.bossServed == null ? '대접하지 못했다' : ds.bossWin ? '만족! 비기 보상' : '불만족'}</p>`);
    if (ds.clues) extras.push(`<p class="reveal">오늘 손님에게서 레시피 단서를 ${ds.clues}번 들었어요. [연구] 탭에서 확인하세요.</p>`);
    if (ds.thiefCaught || ds.thiefLoss) extras.push(`<p class="${ds.thiefLoss ? 'neg' : 'pos'}">먹튀 손님: ${ds.thiefCaught ? `잡아서 값을 받음 ${ds.thiefCaught}명` : ''}${ds.thiefLoss ? ` · 놓쳐서 ${fmt(ds.thiefLoss)}G 손해` : ''}</p>`);
    if (ds.spoiled.length) extras.push(`<p class="neg">상해서 버린 재료: ${ds.spoiled.map((x) => `${esc(ING[x.id].name)} ×${x.qty}`).join(', ')}</p>`);
    let loanHTML = '';
    if (ds.loan) {
      loanHTML = ds.loan.paid
        ? `<div class="card loan ok"><b>주간 상환 완료 · ${fmt(ds.loan.due)}G</b>${ds.loan.free ? '<p>빚을 모두 갚았다! 이제 이 가게는 온전히 당신의 것.</p>' : `<p>다음 주 상환금: ${fmt(D.LOAN_SCHEDULE[C.weekOf(G.day)] || 0)}G</p>`}</div>`
        : `<div class="card loan bad"><b>상환 실패 · 경고 ${ds.loan.strikes}/2</b><p>${G.phase === 'over' ? '가게가 압류됩니다.' : `밀린 금액 ${fmt(ds.loan.carry)}G(이자 20%)가 다음 주에 더해집니다. 한 번 더 못 갚으면 압류!`}</p></div>`;
    }
    return `<div class="night"><h2>${G.day}일째 장사 결산</h2>` +
      `<div class="net ${net >= 0 ? 'pos' : 'neg'}"><small>오늘 순이익</small><strong>${net >= 0 ? '+' : ''}${fmt(net)}G</strong><span>소지금 ${fmt(G.gold)}G</span></div>` +
      `<ul class="ledger">${rowsHTML || '<li><span>거래 없음</span></li>'}</ul>` +
      reactions +
      `<div class="rep-row"><span>손님 ${ds.visitors}명 · 서빙 ${ds.served}</span><span>평판 ${ds.startRep.toFixed(2)} → <b class="${G.rep >= ds.startRep ? 'pos' : 'neg'}">${G.rep.toFixed(2)}</b></span><span class="repbar"><i style="width:${(G.rep / 5) * 100}%"></i></span><span>평균 만족 ${avgSat ? avgSat.toFixed(1) : '-'}</span></div>` +
      loanHTML +
      extras.join('') +
      `<div class="card tomorrow"><h3>내일 소식</h3>${ev ? `<p class="ev-${ev.type}"><b>${ev.title}</b> ${esc(ev.text)}${G.tomorrow.gift ? ` (${esc(ING[G.tomorrow.gift].name)} 획득)` : ''}${G.tomorrow.eaten ? ` (재료 ${G.tomorrow.eaten}개 잃음)` : ''}</p>` : '<p>평범한 하루가 될 것 같다.</p>'}` +
      `${nextBoss ? `<p class="boss">내일은 보스의 날: <b>${nextBoss.name}</b> — ${nextBoss.rule}</p>` : ''}` +
      `${(() => { const end = C.activeTrends(G).filter((t) => t.phase.left <= 1); return end.length ? `<p>내일 유행이 바뀝니다: ${end.map((t) => esc(t.def.name)).join(', ')} 종료</p>` : ''; })()}` +
      `${nextDay <= B.openingBuff.length ? `<p>신장개업 효과 ×${B.openingBuff[nextDay - 1]}</p>` : nextDay === B.openingBuff.length + 1 ? '<p class="neg">내일부터 신장개업 효과가 끝납니다. 홍보와 새 레시피가 필요해요!</p>' : ''}</div>` +
      `<div class="start-bar"><span class="sum">밤에 잠들면 자동 저장됩니다.</span>${G.phase === 'over' ? '<button class="btn go big" type="button" data-act="title">처음으로</button>' : '<button class="btn go big" type="button" data-act="sleep">잠자리에 들기 ▶</button>'}</div></div>`;
  }

  // ── Balatro식 정산 연출 ──
  function showBreakdown(sale, name) { ui.bdQ.push({ sale, name }); if (!ui.bdBusy) nextBreakdown(); }
  function nextBreakdown() {
    const el = $('#breakdown');
    const item = ui.bdQ.shift();
    if (!item) { ui.bdBusy = false; el.hidden = true; return; }
    ui.bdBusy = true;
    const { sale } = item;
    const base = sale.lines[0].v;
    const big = sale.total >= base * 2.5;
    el.className = `breakdown${big ? ' fire' : ''}${reduced ? ' still' : ''}`;
    el.innerHTML = `<b class="bd-name">${esc(item.name)}</b><ol>${sale.lines.map((l, i) => `<li style="--i:${i}"><span>${esc(l.label)}</span><em>${l.op === '=' ? l.v + 'G' : l.op === '+' ? '+' + l.v + 'G' : '×' + l.v}</em></li>`).join('')}</ol><div class="bd-total"><span>합계</span><strong>0</strong><span>G</span></div>`;
    el.hidden = false;
    const step = reduced ? 0 : 90;
    sale.lines.forEach((_, i) => setTimeout(() => AU.sfx.line(i), i * step));
    const num = el.querySelector('.bd-total strong');
    const t0 = performance.now() + sale.lines.length * step, dur = reduced ? 0 : 420;
    const count = (now) => {
      const k = dur ? Math.max(0, Math.min(1, (now - t0) / dur)) : 1;
      num.textContent = fmt(sale.total * k);
      if (k < 1) requestAnimationFrame(count);
      else if (big) AU.sfx.big();
    };
    requestAnimationFrame(count);
    setTimeout(nextBreakdown, (ui.bdQ.length ? 1100 : 1900) + sale.lines.length * step);
  }

  // ── 기록 창 ──
  function drawLog() {
    const pre = $('#log-pre');
    pre.textContent = Log.buf.slice(-250).map((e) => e.line).join('\n');
    pre.scrollTop = pre.scrollHeight;
  }
  Log.subs.push(() => { if (ui.logOpen) { clearTimeout(drawLog.t); drawLog.t = setTimeout(drawLog, 120); } });

  // ───────────────────────── 저장·설정 ─────────────────────────
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); Log.info('SAVE', '저장 완료', { day: G.day, gold: G.gold }); }
    catch (e) { Log.warn('SAVE', '저장 실패: 브라우저 저장소를 쓸 수 없어요. 새로고침하면 진행이 사라집니다', { err: e.message }); }
  }
  function loadSave() { try { const raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify({ sound: AU.on, log: Log.levelName(), tutDone: ui.tutDone })); } catch (e) { /* 무시 */ } }
  function applyPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
      if (typeof p.sound === 'boolean') AU.on = p.sound;
      if (p.log) Log.setLevel(p.log);
      ui.tutDone = !!p.tutDone;
    } catch (e) { /* 무시 */ }
    $('#log-level').value = Log.levelName();
  }
  // 핫리로드·불러오기 직후: 진행 중이던 조리(미니게임)는 되살릴 수 없으므로 주문표를 되돌린다
  function resume() {
    ui.panelMode = null; ui.ticketSig = '';
    if (G.svc) {
      if (G.svc.cooking) { const t = G.svc.tickets.find((x) => x.id === G.svc.cooking.tid); if (t) t.cooking = false; G.svc.cooking = null; }
      G.svc.customers.forEach((c) => { delete c._box; });
    }
  }
  function showTitle() {
    MG.abort();
    G = null; ui.panelMode = null;
    if (TUT) TUT.hide();
    $('#panel').innerHTML = '<div class="panel-empty"><p>문을 열 준비가 되면 시작하세요.</p></div>';
    const s = loadSave();
    modal({
      title: '이세계 식당 <small>신장개업</small>',
      body: `<p>이세계 변두리에 작은 식당을 열었다. 상인 길드에서 빌린 돈은 이자까지 ${D.LOAN_SCHEDULE.length}주에 걸쳐 갚아야 한다 (주마다 ${fmt(D.LOAN_SCHEDULE[0])} → ${fmt(D.LOAN_SCHEDULE[D.LOAN_SCHEDULE.length - 1])}G).</p>` +
        '<ul class="how"><li>메뉴 하나(구운 땅굴감자)로 시작해, 구성 재료 + 맛내는 재료를 섞는 연구로 레시피를 늘려 간다</li><li>아침: 필요한 재료를 사고 가격을 정한다. 어제 손님 반응을 보고 고치면 된다</li><li>장사: 주문표를 눌러 직접 조리한다. 진상·미식가·먹튀 같은 돌발 손님이 끼어든다. 손님이 다 가면 바로 마감</li><li>밤: 정산하고 잠들면 저장된다. 7일째엔 빚을 갚고, 보스 손님이 온다</li></ul>' +
        `<label class="check"><input type="checkbox" id="tut-in"${ui.tutDone ? '' : ' checked'}> 튜토리얼 보기 <small class="muted">${ui.tutDone ? '이미 마쳤거나 건너뛰었어요' : '처음이라면 추천해요 · 언제든 건너뛸 수 있어요'}</small></label>` +
        '<label class="field">시드 (선택) <input id="seed-in" inputmode="numeric" placeholder="비우면 무작위"></label>' +
        `<p class="muted">웹 테스트 버전 ${VERSION} · 모든 그림과 소리는 코드로 만든 오리지널입니다.</p>`,
      actions: [{ label: '새로 시작', act: 'newGame', cls: 'go' }].concat(s ? [{ label: `이어하기 (${s.day}일째 · ${fmt(s.gold)}G)`, act: 'continue' }] : []),
    });
  }

  // ───────────────────────── 입력 ─────────────────────────
  function bindEvents() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
      const fn = A[b.dataset.act];
      if (!fn) return;
      AU.init();
      fn(b.dataset, e);
      if (TUT && G) TUT.sync();
    });
    document.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset && el.dataset.act === 'menuPrice' && G) setPrice(+el.dataset.i, +el.value, false);
    });
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (!el.dataset || !G) return;
      if (el.dataset.act === 'menuPrice') { setPrice(+el.dataset.i, +el.value, true); render(); }
    });
    $('#log-level').addEventListener('change', (e) => { Log.setLevel(e.target.value); savePrefs(); drawLog(); });
    // 접히는 칸(details)의 열림 상태 기억 → 다시 그려도 유지
    document.addEventListener('toggle', (e) => { const el = e.target; if (el.tagName === 'DETAILS' && el.dataset.openKey) ui.open[el.dataset.openKey] = el.open; }, true);
    $('#scene').addEventListener('click', (e) => {
      if (!G || G.phase !== 'service' || !G.svc) return;
      const id = SC.pick(e.clientX, e.clientY, G.svc.customers);
      const who = id != null && custOf(id);
      if (who && who.state === 'flee') { catchThief(who); return; }   // v0.4.0 먹튀는 조리 중에도 잡을 수 있다
      if (G.svc.cooking) return;
      const t = id != null && G.svc.tickets.find((x) => x.cid === id);
      if (t) cook(t.id);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (!$('#modal').hidden && G) closeModal(); else if (ui.logOpen) A.toggleLog(); return; }
      if (e.key === '`') { A.toggleLog(); return; }
      if (!G || G.phase !== 'service' || !G.svc || MG.active || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      if (/^[1-9]$/.test(e.key)) {
        const t = G.svc.tickets.find((x) => x.no === +e.key);
        if (t) { e.preventDefault(); cook(t.id); }
      }
    });
  }

  // ───────────────────────── 루프·시작 ─────────────────────────
  function view() {
    if (!G) return { hour: 9, customers: [], tickets: {}, seats: 4, open: false };
    const s = G.svc;
    const hour = G.phase === 'service' && s ? B.openHour + Math.min(1, s.t / s.dur) * (B.closeHour - B.openHour) : (G.phase === 'night' || G.phase === 'over') ? 22 : 8.5;
    const tickets = {};
    if (s) s.tickets.forEach((t) => { tickets[t.id] = t; });
    return { hour, customers: s ? s.customers : [], tickets, cooking: !!(s && s.cooking), techId: MG.active && MG.active.techId, staff: !!G.upgrades.staff, staffBusy: !!(s && s.staff), seats: seatCount(), open: G.phase === 'service', fever: !!(s && s.fever > 0) };
  }
  // 테스트·디버그용: 콘솔에서 AWR_DEBUG.state()로 상태를 보고, speed로 시간을 빨리 돌릴 수 있다
  // 콘솔용 디버그 훅. auto에 (step) => 'P'|'G'|'M' 함수를 넣으면 주문을 자동 조리한다(밸런스 시뮬레이션 전용).
  const DBG = { speed: 1, auto: null, tut: () => TUT, state: () => G, cook: (tid) => cook(tid), sleep: () => sleep(), act: (name, d) => A[name] && A[name](d || {}) };
  window.AWR_DEBUG = DBG;
  let last = performance.now(), uiT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000) * DBG.speed;
    last = now;
    try {
      if (G && G.phase === 'service' && G.svc && !TUT.paused()) tick(dt);
      SC.render(view());
      uiT += dt;
      if (uiT > 0.2 && G) { uiT = 0; updateHUD(); if (G.phase === 'service') updateService(); TUT.sync(); }
    } catch (err) {
      Log.warn('LOOP', '프레임 처리 중 오류', { err: err.message, phase: G && G.phase });
      console.error(err);
    }
    requestAnimationFrame(frame);
  }
  function boot(data) {
    SC.init($('#scene'));
    $('#hud-ic-gold').innerHTML = ic('coin', null, 18);
    $('#hud-ic-rep').innerHTML = ic('star', null, 18);
    $('#hud-ic-loan').innerHTML = ic('bag', null, 18);
    applyPrefs();
    TUT = window.AWR_TUT.create({
      G: () => G,
      tab: () => ui.tab,
      setTab: (id) => { if (ui.tab !== id) { ui.tab = id; render(); } },
      loanText: () => `${fmt(C.loanDue({ ...G, day: Math.ceil(G.day / 7) * 7 }))}G`,
      face: () => S.img(S.icon('catface'), 72, 'tut-img'),
      log: Log,
      reduced,
      onDone: (reason) => {
        ui.tutDone = true; savePrefs();
        toast(reason === 'skip' ? '튜토리얼을 건너뛰었어요. 새 게임을 시작할 때 다시 켤 수 있어요.' : '튜토리얼을 마쳤어요! 이제 식당은 주인님 거예요.', 'title');
        render();
      },
    });
    bindEvents();
    requestAnimationFrame(frame);
    if (data && data.G) { G = data.G; ui.tab = data.tab || 'market'; Log.info('INIT', '핫리로드로 이어서 진행', { day: G.day, phase: G.phase }); resume(); render(); }
    else showTitle();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (G ? { G, tab: ui.tab } : {}));
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
