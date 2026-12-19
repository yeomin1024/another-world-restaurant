// VERSION: v0.11.0 — 2026-12-19 — 전체화면 식당 + 떠 있는 UI(하단 독·가방형 창: 창고/상점/메뉴/레시피/연구/도감), 보물상자 뽑기, 의뢰 삭제, 이벤트·조리법 아이콘, 재료 칸 등급·맛 표식, 상점에 가구(특수 효과)·가게 확장·조리법·강화 통합, 시작 재료 장소별 1종
// v0.10.0 — 2026-12-19 — 식당 꾸미기(동물의 숲식 배치 편집: 테이블·조리대·계산대·입구·장식을 격자에서 집어 옮기기/돌리기/치우기)·장면을 위에서 내려다본 큰 테이블 스타일로 개편·가게 확장 시 새 테이블 자동 배치
// v0.9.0 — 2026-12-19 — 직접 서비스(아바타 방향키 이동·주문 받기→조리실 조리→서빙→계산대 계산·주문 시간 초과·계산 지각)·첫 레시피는 튜토리얼 연구로 등록·첫 뽑기 최하급 1종씩·예상 반응 5단계 %·UI 문구 정리
// v0.8.0 — 2026-12-19 — 한 번에 뽑기(슬롯 연출)·재료 호버 툴팁(구하는 곳)·정산 '오늘 얻은 것'·조리법(구매·강화·연구·조리 미니게임 전부 완수)·레시피 세트 구매·유행 일수 숨김과 개수 증가·논레시피 개성(대히트/실패작)·개량·스테이지 표기 (v0.7.0 — 2026-12-18 — 파밍 하루 1회 뽑기·상점 탭(식료품·희귀·판매) 분리, 다단계 가게 확장, 일일·주간 의뢰, 평판 레벨 보상, 연구 결과 등록/버리기·레시피 정리·단서 장소 힌트, 준비 화면 정리, 주문표 그릇 수 표시 수정 · 플레이 테스트 수정: 아침은 파밍 탭, 의뢰 접기, 영수증 정리, 가게 탭 확장 먼저, 희귀 상점 새로고침 삭제, 그릇 수 표시
// v0.6.0 — 파밍(밭·목장·바다)·희귀 상점·재료 판매·평판 레벨·반응 5단계 확률·가격 범위·메뉴 시너지·손님 규모·상인·미식가 입맛·논레시피 UI (v0.5.1 — 강화 밸런스 반영 (v0.5.0 — 2026-12-18 — 유행 여러 개·기간제(재료 또는 맛), 재료 특성 칩·유행 강조, 숙련 강화 탭, 레시피 등급 배지, 등급 10단계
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
  const VERSION = 'v0.11.0';
  const SAVE_KEY = 'awr.save.v6';   // v0.8.0: 조리법(g.techs)·논레시피 개성·단서 통계·재료 스테이지 구조가 바뀌어 이전 저장은 읽지 않는다
  const PREF_KEY = 'awr.prefs.v1';
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let G = null;
  let TUT = null; // 튜토리얼 (boot에서 생성, js/tutorial.js)
  const ui = { tab: 'bag', win: false, editMode: false, bagCat: 'all', bagSel: -1, shopView: 'grocery', recFilter: 'all', enhAll: false, sel: [], research: null, techSel: ['grill'], shopTech: false, pending: null, farmLast: {}, panelMode: null, ticketSig: '', bdQ: [], bdBusy: false, logOpen: false, tutDone: false, open: {}, edit: { hold: null, ghost: null, hoverId: null } };

  // ───────────────────────── 공통 조각 ─────────────────────────
  const ic = (name, pal, size) => S.img(S.icon(name, pal), size || 16, 'ic');
  const typeTagOf = (t) => `<span class="dtype dt-${t}">${D.DISH_TYPES[t]}</span>`;
  const dishName = (rid) => (G.known[rid] && G.known[rid].name) || C.recOf(G, rid).name;
  const seatCount = () => C.seatCount(G);       // v0.7.0 테이블 레벨 (4 → 12석)
  const menuSlots = () => C.menuSlotCount(G);   // v0.7.0 메뉴판 레벨 (4 → 8칸)
  const trendsText = () => C.activeTrends(G).map((t) => `${t.def.name}/${t.phase.name}x${t.phase.mult}/D-${t.phase.left}`).join(' | ');
  const tierBadge = (tier) => `<span class="tierb" style="--c:${D.RARITY[tier].color}">${D.RARITY[tier].name}</span>`;   // 10등급(흔함) ~ 1등급(귀함)
  const placeTag = (id) => `<span class="place pl-${ING[id].place}">${D.PLACES[ING[id].place]}</span>`;
  const typeTag = (rid) => `<span class="dtype dt-${C.dishType(G, rid)}">${D.DISH_TYPES[C.dishType(G, rid)]}</span>`;
  // 재료 슬롯. 지금 유행에 걸리는 재료는 금빛 테두리 + '유행' 표시로 강조한다
  const TECH_ICON = { chop: '🔪', grill: '🔥', boil: '🍲', fry: '🍤', knead: '🥖', infuse: '✨' };
  const TASTE_ICON = { sweet: '🍯', salty: '🧂', sour: '🍋', bitter: '🌿', umami: '🍄', spicy: '🌶️' };
  const PLACE_ICON = { farm: '🌾', ranch: '🐄', sea: '🌊' };
  function ingSlot(id, o = {}) {
    const it = ING[id];
    const hits = G && G.trends && !o.plain ? C.ingTrendHits(G, id) : [];
    return `<span class="slot rar-${it.rar}${o.golden ? ' golden' : ''}${hits.length ? ' hot' : ''}" data-ing="${id}"${hits.length ? ` title="유행: ${esc(hits.map((t) => t.def.name).join(', '))}"` : ''}>${S.img(S.ing(id, o.golden), o.size || 40)}` +
      `${o.plain ? '' : `<i class="gr gr-${it.rar}" title="${D.RARITY[it.rar].name}">${D.RARITY[it.rar].no}</i><span class="td">${Object.entries(it.t).map(([k, v]) => `<i class="td-${k}${v >= 2 ? ' big' : ''}" title="${D.TASTES[k]} ${v}"></i>`).join('')}</span>`}` +
      `${o.qty != null ? `<em>${o.qty}</em>` : ''}${o.q ? `<i class="q">${'★'.repeat(o.q)}</i>` : ''}${o.fresh != null ? `<i class="fr${o.fresh <= 1 ? ' low' : ''}">${o.fresh >= 99 ? '∞' : 'D-' + Math.ceil(o.fresh)}</i>` : ''}${hits.length ? '<i class="hotmark">유행</i>' : ''}</span>`;
  }
  // 재료 특성 칩: 파밍 장소(밭·목장·바다) + 맛(수치). 유행 조건에 해당하는 칩은 강조(hot)
  function traitChips(id) {
    const it = ING[id], hits = G && G.trends ? C.ingTrendHits(G, id) : [];
    const hotPlace = hits.some((t) => t.def.kind === 'place');
    const tastes = Object.entries(it.t).map(([k, v]) => `<span class="tr t-${k}${hits.some((t) => t.def.kind === 'taste' && t.def.taste === k) ? ' hot' : ''}">${D.TASTES[k]} ${v}</span>`).join('') || '<span class="tr none">맛 없음</span>';
    return `<span class="traits"><span class="tr place pl-${it.place}${hotPlace ? ' hot' : ''}">${D.PLACES[it.place]}</span>${tastes}</span>`;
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
  const closeModal = () => { clearSlot(); hideTip(); $('#modal').hidden = true; $('#modal').innerHTML = ''; };

  // ───────────────────────── 새 게임·주·하루 ─────────────────────────
  function newGame(seedIn, opts) {
    const starter = !opts || opts.starter !== false;   // v0.9.0 튜토리얼로 시작하면 레시피 없이 시작 → 연구로 첫 레시피를 등록한다
    const seed = Number.isFinite(seedIn) && seedIn > 0 ? seedIn >>> 0 : ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    G = {
      v: 1, version: VERSION, seed, rng: seed, day: 1, gold: B.startGold, rep: B.startRep, fav: 0, repLv: 1, followers: 0,
      loan: { carry: 0, strikes: 0, paidWeeks: 0 }, inv: [], marketMult: {}, priceMods: [],
      known: {}, custom: {}, clues: {}, techs: C.startTechs(), clueStat: { stage: 1, n: 0 }, menu: [], special: null, marketing: 'none', relics: [], relicShop: [], relicRerolls: 0,
      upgrades: {}, farmUsed: {}, quests: { daily: [], weekly: [] }, discarded: {}, trends: [], boss: null, tomorrow: null, today: {}, badStreak: 0, buffs: { criticDays: 0 },
      codex: { ings: {}, species: {} }, titles: {}, stats: { earned: 0, served: 0, days: 0 },
      phase: 'prep', market: null, ds: null, svc: null, phoenixUsed: false,
    };
    // v0.3.0: 처음에는 레시피 1개(구운 땅굴감자 = 재료 1 + 조리법 1)와 메뉴 1칸으로 시작한다
    if (starter) D.RECIPES.filter((r) => r.start).forEach((r) => { G.known[r.id] = { grade: 'B', name: r.name, cooked: 0, patent: 0, mastery: 0 }; });
    B.startGift.forEach(([id, n]) => C.addInv(G, id, n, 2, null, C.marketPrice(G, id, 2)));
    G.menu = Object.keys(G.known).map((rid) => ({ rid, price: C.fairPrice(G, rid) }));   // v0.6.0 처음 가격 = 평균가
    // v0.4.0: 단서는 손님이 흘려 주는 것이라 첫날은 막막하다. 개업 선물로 단서 하나를 미리 준다
    const cl = C.rollClue(G);
    G.giftClue = cl || null;
    if (cl) Log.info('RESEARCH', '개업 선물 단서', { rid: cl.rid, revealed: cl.rev.join(',') || cl.place, feasible: cl.feasible, techs: cl.techCount });
    Log.info('INIT', '새 게임', { seed, gold: G.gold, rep: G.rep, repLv: G.repLv, version: VERSION, known: Object.keys(G.known).join(','), menu: G.menu.map((m) => `${m.rid}:${m.price}`).join('|'), gift: B.startGift.map(([id, n]) => `${id}x${n}`).join(',') });
    ui.sel = []; ui.research = null; ui.pending = null; ui.farmLast = {}; ui.tab = 'bag'; ui.win = false; ui.editMode = false; ui.shopView = 'grocery'; ui.open = {};
    syncLayout();
    C.initTrends(G);
    Log.info('TREND', '개업 유행', { trends: trendsText() });
    startWeek();
    startDay();
    toast(`[시스템] 개업 축하 선물: ${B.startGift.map(([id, n]) => `${ING[id].name} ${n}개`).join(', ')}`);
  }

  function startWeek() {
    // v0.3.0: 1주차에는 '편식 공주'(채소 요리 금지)를 빼 둔다. 감자 요리 하나로 시작하므로 첫 주에 걸리면 손님이 0명이 된다
    G.boss = C.pick(G, C.weekOf(G.day) === 1 ? D.BOSSES.filter((b) => b.id !== 'princess') : D.BOSSES).id;
    Log.info('WEEK', `스테이지 ${C.stageOf(G)} 시작`, { boss: G.boss, loanDue: C.loanDue({ ...G, day: G.day + 6 }), quests: G.quests.weekly.map((q) => `${q.id}:${q.n}`).join(',') });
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
    // v0.7.0 파밍 뽑기 횟수 초기화(장소마다 하루 1회, 장소 확장 3단계부터 2회) + 식료품 상점(수량 무제한) + 희귀 상점(평판 Lv4부터)
    G.farmUsed = {}; ui.farmLast = {};
    C.clueSync(G);   // v0.8.0 스테이지가 바뀌면 단서 통계를 새로 시작한다
    ui.win = false; ui.editMode = false;   // v0.11.0 아침에는 창을 닫고 식당 화면에서 시작 (보물상자가 반짝인다)
    G.market = { rare: { items: C.genRare(G) } };
    Log.info('MARKET', '오늘의 상점', { shopMaxGrade: D.RARITY[C.shopRarMax(G)].name, shopItems: C.shopStock(G).length, rareOpen: C.rareOpen(G), rare: G.market.rare.items.map((x) => x.id).join(','), quests: G.quests.daily.map((q) => `${q.id}:${q.n}`).join(',') });
    G.relicShop = rollRelicShop(); G.relicRerolls = 0;
    G.marketing = 'none'; G.phoenixUsed = false;
    Object.values(G.known).forEach((k) => { if (k.patent > 0) k.patent--; });
    // v0.3.0: 어제 메뉴별 반응을 남겨 둔다 → 준비 화면(어제 반응 띠·메뉴 카드)에서 보여 준다
    if (G.ds && G.ds.dish) G.lastDish = G.ds.dish;
    G.ds = {
      spent: 0, marketing: 0, wage: 0, shop: 0, enhance: 0, revenue: 0, tips: 0, served: 0, lost: 0, priceLeft: 0, soldout: 0, closedOut: 0,
      visitors: 0, perfects: 0, sats: [], best: null, reviews: [], nobleSats: [], critic: null, bossServed: null, spoiled: [],
      startRep: G.rep, startLv: G.repLv, startFav: G.fav, startFollowers: G.followers, startGold: G.gold, loan: null, event: null,
      dish: {}, closeReason: null,
      got: { clues: [], farm: {}, jackpots: [], loot: {}, items: [], discover: [], topup: 0 },   // v0.8.0 정산 '오늘 얻은 것'
    };
    if (G.giftClue) { G.ds.got.clues.push({ ...G.giftClue, gift: true }); G.giftClue = null; }
    ui.panelMode = null;
    clearTimeout(banner.t); $('#banner').className = 'banner';   // 어젯밤 배너가 남지 않게
    Log.info('DAY', `${G.day}일째 준비 시작`, { gold: G.gold, rep: G.rep, repLv: G.repLv, fav: C.r2(G.fav), trends: trendsText(), event: G.today.eventId || '-', boss: G.today.boss || '-', opening: B.openingBuff[G.day - 1] || 1 });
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
  // v0.6.0 평판 레벨: 호감도를 더하고 레벨이 오르면 알린다
  function favAdd(pts, why) {
    const r = C.addFav(G, pts);
    if (G.ds) G.ds.favNet = (G.ds.favNet || 0) + pts;
    if (r.lvUp) {
      // v0.7.0 레벨 보상: 처음 닿은 레벨마다 골드 + 새로 열리는 것(상점 등급·희귀 상점·가게 확장 단계)
      G.repClaimed = G.repClaimed || 1;
      const gained = [];
      for (let lv = G.repClaimed + 1; lv <= r.lv; lv++) {
        const rw = C.repReward(lv);
        G.gold += rw.gold;
        if (G.ds) G.ds.repGold = (G.ds.repGold || 0) + rw.gold;
        gained.push(...levelUnlocks(lv));
        Log.info('REP', '평판 레벨 보상', { lv, gold: rw.gold, unlocks: levelUnlocks(lv).join(' / ') || '-' });
      }
      G.repClaimed = Math.max(G.repClaimed, r.lv);
      AU.sfx.discover();
      banner(`평판 레벨 업! Lv ${r.lv}`, '');
      toast(`[평판] 평판 Lv ${r.lv}! 보상 ${fmt(C.repReward(r.lv).gold)}G${gained.length ? ' · 새로 열림: ' + gained.join(', ') : ''}`, 'title');
      Log.info('REP', '평판 레벨 업', { lv: r.lv, fav: C.r2(r.fav), rep: r.rep, why: why || '-' });
    }
    return r;
  }
  // 평판 레벨 lv에 새로 열리는 것 (상점 등급·희귀 상점·가게 확장 단계)
  function levelUnlocks(lv) {
    const out = [], rw = C.repReward(lv), prev = C.repReward(lv - 1);
    if (lv > 1 && rw.shopRar > prev.shopRar) out.push(`상점 ${D.RARITY[rw.shopRar].name} 재료`);
    if (rw.rare) out.push('희귀 상점');
    D.UPGRADES.forEach((u) => u.rep.forEach((r, i) => { if (r === lv && i > 0) out.push(`${u.name} Lv${i + 1}`); }));
    return out;
  }
  // v0.7.0 의뢰 완료 → 보상 지급 (골드·호감도, 주간은 5등급 이상 재료 1개)
  function questDone(list) {
    (list || []).forEach((q) => {
      G.gold += q.reward.gold;
      if (G.ds) { G.ds.questGold = (G.ds.questGold || 0) + q.reward.gold; G.ds.questsDone = (G.ds.questsDone || 0) + 1; }
      let item = '';
      if (q.kind === 'weekly') { const sp = C.rollSpecial(G); C.addInv(G, sp.id, 1, sp.q, sp.mut, 0); item = ` + ${D.RARITY[ING[sp.id].rar].name} ${ING[sp.id].name}`; gotItem(sp.id, 1, '주간 의뢰'); }
      favAdd(q.reward.fav, 'quest');
      AU.sfx.bell();
      toast(`[${q.kind === 'daily' ? '일일' : '주간'} 의뢰 완료] ${q.text} → ${fmt(q.reward.gold)}G${item}`, 'title');
      Log.info('QUEST', '의뢰 완료', { kind: q.kind, id: q.id, n: q.n, gold: q.reward.gold, fav: q.reward.fav, item: item || '-' });
    });
  }
  function pay(cost, bucket) {
    if (G.gold < cost) { toast(`돈이 부족해요. (${fmt(cost)}G 필요)`, 'warn'); AU.sfx.miss(); return false; }
    G.gold -= cost;
    if (bucket && G.ds) G.ds[bucket] += cost;
    return true;
  }
  const A = {};
  A.tab = (d) => {
    ui.edit.hold = null; ui.edit.ghost = null; ui.editMode = false;
    if (ui.win && ui.tab === d.id && G.phase === 'prep') ui.win = false; else { ui.tab = d.id; ui.win = true; }
    closeModal(); render();
  };
  A.winClose = () => { ui.win = false; render(); };
  A.editToggle = () => { ui.editMode = !ui.editMode; ui.win = false; ui.edit.hold = null; ui.edit.ghost = null; ui.edit.hoverId = null; render(); };
  A.bagCat = (d) => { ui.bagCat = d.id; ui.bagSel = -1; render(); };
  A.bagSel = (d) => { ui.bagSel = ui.bagSel === +d.i ? -1 : +d.i; render(); };
  A.goSell = () => { ui.tab = 'shop'; ui.shopView = 'sell'; ui.win = true; render(); };
  // ── v0.8.0 파밍: 밭·목장·바다를 [한 번에 뽑기]로 한꺼번에 뽑는다 (슬롯머신 연출). 뽑힌 재료는 바로 창고로 ──
  const slotTimers = [];
  function clearSlot() { slotTimers.splice(0).forEach((t) => clearInterval(t)); }
  // 정산 '오늘 얻은 것'에 쌓아 두는 기록
  const gotOf = () => (G.ds && G.ds.got) || null;
  function gotFarm(x) { const g = gotOf(); if (!g) return; g.farm[x.id] = (g.farm[x.id] || 0) + x.qty; if (x.jackpot) g.jackpots.push(x.id); }
  function gotItem(id, qty, how) { const g = gotOf(); if (!g) return; g.items.push({ id, qty, how }); }
  A.farmDrawAll = () => {
    const total = C.PLACE_KEYS.reduce((a, pl) => a + C.farmDrawsLeft(G, pl), 0);
    if (total <= 0) { toast('오늘 뽑기는 모두 끝났어요. 내일 다시 와요! (상점에서 살 수 있어요)', 'warn'); return; }
    const t0 = performance.now();
    const first = !G.drawnOnce;   // v0.9.0 첫 뽑기는 가장 낮은 등급 재료를 종류별 1묶음씩
    const res = C.farmDrawAll(G);
    G.drawnOnce = true;
    const rows = [];
    let value = 0, draws = 0;
    C.PLACE_KEYS.forEach((pl) => {
      if (!res[pl].length) return;
      G.farmUsed[pl] = (G.farmUsed[pl] || 0) + res[pl].length; draws += res[pl].length;
      const items = [].concat(...res[pl]);
      items.forEach((x) => { C.addInv(G, x.id, x.qty, x.q, null, 0); gotFarm(x); value += C.marketPrice(G, x.id, x.q) * x.qty; });
      ui.farmLast[pl] = items;
      rows.push({ pl, items });
      Log.info('FARM', '뽑기 결과', { place: pl, lv: C.upLv(G, pl), stage: C.stageOf(G), ceil: D.RARITY[C.drawCeil(G, pl)].name, draws: res[pl].length, items: items.map((x) => `${x.id}x${x.qty}${x.jackpot ? '!' : ''}`).join(',') });
    });
    G.ds.farmValue = (G.ds.farmValue || 0) + value;
    const all = [].concat(...rows.map((r) => r.items)), jp = all.filter((x) => x.jackpot);
    questDone(C.questEvent(G, 'farm', draws));
    Log.info('FARM', '한 번에 뽑기', { first, draws, bundles: all.length, kinds: new Set(all.map((x) => x.id)).size, best: all.length ? D.RARITY[Math.max(...all.map((x) => ING[x.id].rar))].name : '-', value: Math.round(value), jackpot: jp.length, ms: Math.round(performance.now() - t0) });
    render();
    slotModal(rows, value);
  };
  function slotModal(rows, value) {
    const flat = [];
    rows.forEach((r) => r.items.forEach((x) => flat.push({ pl: r.pl, x })));
    const faces = {};   // 장소별 돌아가는 그림 (스프라이트는 한 번만 만든다)
    C.PLACE_KEYS.forEach((pl) => { faces[pl] = D.INGREDIENTS.filter((i) => i.place === pl).map((i) => S.img(S.ing(i.id), 40)); });
    const finalCard = (x) => `<div class="draw-card${x.jackpot ? ' jackpot' : ''} rar-b-${ING[x.id].rar}">${ingSlot(x.id, { qty: x.qty, q: x.q > 2 ? x.q : 0, size: 44 })}<b>${esc(ING[x.id].name)}</b><small>${tierBadge(ING[x.id].rar)}${x.jackpot ? ' <em>대박!</em>' : ''}</small></div>`;
    let idx = 0;
    const body = `<div class="slot-machine">${rows.map((r) => `<div class="slot-row pl-box-${r.pl}"><span class="place pl-${r.pl}">${D.PLACES[r.pl]}</span><div class="reels">${r.items.map(() => `<div class="reel spin" data-r="${idx++}"><span class="face"></span></div>`).join('')}</div></div>`).join('')}</div>` +
      `<p class="muted slot-sum">돌아가는 중…</p>`;
    modal({ title: '🎰 한 번에 뽑기', body, wide: true, actions: [{ label: '바로 결과', act: 'slotSkip' }, { label: '좋아요', act: 'closeModal', cls: 'go' }] });
    const reels = [...document.querySelectorAll('#modal .reel')];
    const stopped = new Array(reels.length).fill(false);
    let left = reels.length;
    const sum = document.querySelector('#modal .slot-sum');
    const doneAll = () => {
      clearSlot();
      const jp = flat.filter((f) => f.x.jackpot);
      if (sum) sum.innerHTML = `창고에 넣었어요 · 시세로 약 ${fmt(value)}G어치${jp.length ? ` · <b class="hot-line">대박 ${jp.length}개!</b>` : ''}`;
      const sk = document.querySelector('#modal [data-act="slotSkip"]'); if (sk) sk.hidden = true;
    };
    const stop = (i, quiet) => {
      if (stopped[i]) return;
      stopped[i] = true; left--;
      const f = flat[i], r = reels[i];
      if (!r) return;
      r.classList.remove('spin'); r.classList.add('stop'); if (f.x.jackpot) r.classList.add('jp');
      r.innerHTML = finalCard(f.x);
      if (!quiet) AU.sfx[f.x.jackpot ? 'discover' : ING[f.x.id].rar >= 3 ? 'good' : 'note']();
      if (left <= 0) doneAll();
    };
    ui.slotSkip = () => { reels.forEach((_, i) => stop(i, true)); };
    if (reduced || !reels.length) { ui.slotSkip(); return; }
    const t0 = performance.now(), gap = Math.min(280, 2800 / reels.length);
    const stopAt = reels.map((_, i) => 700 + i * gap);
    slotTimers.push(setInterval(() => {
      const t = performance.now() - t0;
      reels.forEach((r, i) => {
        if (stopped[i]) return;
        if (t >= stopAt[i]) { stop(i); return; }
        const pool = faces[flat[i].pl], face = r.firstElementChild;
        if (face && pool.length) face.innerHTML = pool[Math.floor(Math.random() * pool.length)];   // 연출용이라 g.rng를 쓰지 않는다
      });
    }, 70));
  }
  A.slotSkip = () => { if (ui.slotSkip) ui.slotSkip(); };
  // ── 재료 호버 툴팁: 어디서 얻을 수 있는지 ──
  let tipEl = null;
  function ingTipHTML(id) {
    const it = ING[id], src = C.ingSources(G, id);
    const stock = C.invCount(G, id);
    return `<b class="rar-t-${it.rar}">${esc(it.name)}</b> <small>${D.RARITY[it.rar].name} · ${D.PLACES[it.place]}${stock ? ` · 보유 ${stock}` : ''}</small>` +
      `<ul>${src.lines.map((l) => `<li class="${l.ok ? 'ok' : 'no'}">${l.ok ? '●' : '○'} ${esc(l.text)}</li>`).join('')}</ul>` +
      `<small class="muted">시세 ${fmt(C.marketPrice(G, id, 3))}G · ${Object.keys(it.t).map((k) => `${D.TASTES[k]}${it.t[k]}`).join(' ') || '맛 없음'}</small>`;
  }
  function showTip(target) {
    const id = target.getAttribute('data-ing');
    if (!G || !ING[id]) return;
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    tipEl.innerHTML = ingTipHTML(id);
    tipEl.hidden = false;
    const r = target.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.bottom + 8;
    if (y + th > window.innerHeight - 8) y = r.top - th - 8;
    tipEl.style.left = `${Math.max(8, Math.min(window.innerWidth - tw - 8, x))}px`;
    tipEl.style.top = `${Math.max(8, y)}px`;
  }
  function hideTip() { if (tipEl) tipEl.hidden = true; }
  function initTip() {
    document.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('[data-ing]'); if (t) showTip(t); else hideTip(); });
    document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-ing]'); if (t) showTip(t); });
    document.addEventListener('focusout', hideTip);
    document.addEventListener('scroll', hideTip, true);
    document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') hideTip(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
  }
  // ── v0.7.0 식료품 상점: 평판 레벨이 연 등급까지 수량 제한 없이 판다 ──
  A.shopView = (d) => { ui.shopView = d.v; render(); };
  A.buyShop = (d) => {
    const id = d.id, n = Math.max(1, +d.n || 1);
    if (!C.inShop(G, id)) { toast('아직 상점에 들어오지 않는 재료예요. 평판 레벨을 올려 보세요.', 'warn'); return; }
    const unit = C.shopPrice(G, id);
    if (!pay(unit * n, 'spent')) return;
    C.addInv(G, id, n, B.shopQ, null, unit);
    AU.sfx.buy();
    Log.info('MARKET', '상점 구입', { id, qty: n, unit, gold: G.gold });
    render();
  };
  // 오늘 메뉴에 필요한 재료 중 모자란 만큼을 식료품 상점에서 한 번에 산다 (돈이 모자라면 살 수 있는 만큼)
  A.buyNeeded = () => {
    const plan = C.stockPlan(G, G.menu, C.visitorCount(G).n);
    const bought = [], notSold = [];
    let spent = 0, short = 0;
    plan.lines.forEach((l) => {
      if (l.buy <= 0) return;
      if (!C.inShop(G, l.id)) { notSold.push(l.id); short += l.buy; return; }
      const unit = C.shopPrice(G, l.id);
      const n = Math.min(l.buy, Math.floor(G.gold / unit));
      if (n > 0) { G.gold -= unit * n; G.ds.spent += unit * n; spent += unit * n; C.addInv(G, l.id, n, B.shopQ, null, unit); bought.push(`${l.id}x${n}`); }
      short += l.buy - Math.max(0, n);
    });
    if (!bought.length) { toast(short ? (notSold.length ? `${notSold.map((id) => ING[id].name).join(', ')}은(는) 상점에서 안 팔아요. 파밍이나 희귀 상점에서 구해요.` : '돈이 모자라요.') : '이미 충분해요!', short ? 'warn' : ''); return; }
    AU.sfx.buy();
    if (short) toast(`${short}개는 못 샀어요.${notSold.length ? ` (${notSold.map((id) => ING[id].name).join(', ')}: 상점에 없음)` : ''}`, 'warn');
    Log.info('MARKET', '필요한 만큼 사기', { perDish: plan.perDish, bought: bought.join(','), spent, short, notSold: notSold.join(',') || '-', gold: G.gold });
    render();
  };
  // 희귀 상점(5~1등급)
  A.buySpecial = (d) => {
    const s = G.market.rare.items[+d.i];
    if (!s || s.qty <= 0) return;
    if (!C.rareOpen(G) && !s.merchant) { toast(`희귀 상점은 평판 Lv ${D.REP_LEVELS.find((r) => r.rare).lv}부터 열려요.`, 'warn'); return; }
    if (!pay(s.price, 'spent')) return;
    s.qty--;
    C.addInv(G, s.id, 1, s.q, s.mut, s.price);
    AU.sfx.buy();
    if (s.mut) toast(`[시스템] 황금 변이 ${ING[s.id].name}! 요리 가치가 2배가 됩니다.`, 'title');
    Log.info('MARKET', '희귀 상점 구입', { id: s.id, q: s.q, mut: s.mut || '-', unit: s.price, left: s.qty, gold: G.gold });
    render();
  };
  // v0.7.0: 희귀 상점 유료 새로고침 삭제 ("상점을 새로고침 가챠로 하지 말 것"). 진열은 매일 아침 바뀐다
  // 재료 판매 (v0.6.0): 창고의 재료를 상점에 판다 (시세의 50%, 유행 수요 반영)
  A.sellIng = (d) => {
    const lot = G.inv[+d.i];
    if (!lot) return;
    const r = C.sellLot(G, +d.i, +d.n);
    if (r.error) return;
    AU.sfx.coin();
    toast(`${ING[r.id].name} ${r.qty}개를 팔아 ${fmt(r.total)}G를 받았어요.`);
    Log.info('SHOP', '재료 판매', { id: r.id, qty: r.qty, unit: r.unit, total: r.total, demand: C.demandMult(G, ING[r.id]), gold: G.gold });
    render();
  };
  A.ingInfo = (d) => {
    const it = ING[d.id];
    const pairs = (list) => list.filter((p) => p.includes(it.id)).map((p) => p.find((x) => x !== it.id)).filter((x) => G.codex.ings[x]);
    const good = pairs(D.GOOD_PAIRS), bad = pairs(D.BAD_PAIRS);
    const tastes = Object.entries(it.t).map(([k, v]) => `<li><span>${D.TASTES[k]}</span><i style="width:${v * 22}%"></i><b>${v}</b></li>`).join('') || '<li><span class="muted">특별한 맛이 없어요</span></li>';
    modal({
      title: esc(it.name),
      body: `<div class="info-top">${ingSlot(it.id, { size: 72 })}<div><p><b class="rar-t-${it.rar}">${D.RARITY[it.rar].name}</b> · ${D.PLACES[it.place]} · 시세 ${C.marketPrice(G, it.id, 3)}G → 팔면 약 ${C.sellPrice(G, it.id, 3)}G</p><p>${traitChips(it.id)}</p><ul class="src-list">${C.ingSources(G, it.id).lines.map((l) => `<li class="${l.ok ? 'ok' : 'no'}">${l.ok ? '●' : '○'} ${esc(l.text)}</li>`).join('')}</ul>${C.ingTrendHits(G, it.id).length ? `<p class="hot-line">지금 유행: ${esc(C.ingTrendHits(G, it.id).map((t) => t.def.name).join(', '))}</p>` : ''}<p class="muted">현실의 ${esc(it.real)} · 신선도 ${it.shelf >= 99 ? '상하지 않음' : it.shelf + '일'}${C.demandMult(G, it) !== 1 ? ` · 수요 시세 ×${C.demandMult(G, it)}` : ''}</p><p>${esc(it.desc)}</p></div></div>` +
        `<ul class="tastes">${tastes}</ul>` +
        `<p>잘 어울리는 재료: ${good.length ? good.map((x) => `<span class="chip good">♥ ${esc(ING[x].name)}</span>`).join(' ') : '<span class="muted">아직 모름</span>'}</p>` +
        `<p>안 어울리는 재료: ${bad.length ? bad.map((x) => `<span class="chip bad">✕ ${esc(ING[x].name)}</span>`).join(' ') : '<span class="muted">아직 모름</span>'}</p>` +
        '<p class="muted">궁합은 도감에 기록된(한 번이라도 가져 본) 재료끼리만 보입니다.</p>',
    });
  };
  A.menuAdd = (d) => {
    if (G.menu.length >= menuSlots()) { toast('메뉴판이 가득 찼어요. 하나를 빼거나 상점에서 확장하세요.', 'warn'); return; }
    G.menu.push({ rid: d.rid, price: C.fairPrice(G, d.rid) });   // 처음 가격 = 평균가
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
  A.priceFair = (d) => { const m = G.menu[+d.i]; setPrice(+d.i, C.fairPrice(G, m.rid), true); };
  // v0.3.0: 어제 반응 조언의 제안 가격을 한 번에 적용
  A.priceApply = (d) => { setPrice(+d.i, +d.v, true); AU.sfx.click(); render(); };
  function setPrice(i, v, commit) {
    const m = G.menu[i];
    const before = m.price;
    m.price = C.clampPrice(G, m.rid, v);   // v0.6.0 평균가의 50%~150% 안에서만
    const [plo, phi] = C.priceBounds(G, m.rid);
    const card = document.getElementById(`menu-${i}`);
    if (card) {
      const r = card.querySelector(`#price-${i}`), n = card.querySelector(`#pricen-${i}`);
      if (r && +r.value !== m.price) r.value = m.price;
      if (n && document.activeElement !== n) n.value = m.price;
      card.querySelector('.price-info').innerHTML = priceInfo(m);
      const rb = card.querySelector('.react'); if (rb) rb.innerHTML = reactBars(m);
    }
    if (commit && before !== m.price) {
      const fair = C.fairPrice(G, m.rid);
      const p = (x) => Math.round(C.buyProb(x, C.wtp(fair, 1, G.rep, C.trendMult(G, m.rid))) * 100);
      Log.info('MENU', '가격 변경', { rid: m.rid, before, after: m.price, buyPctBefore: p(before), buyPctAfter: p(m.price) });
    }
  }
  // ── 연구 (v0.6.0): 재료만 고른다 (개수 제한 없음, 맛내기 구분 삭제). 고른 재료는 1개씩 쓴다 ──
  A.selAdd = (d) => {
    const at = ui.sel.indexOf(d.id);
    if (at >= 0) ui.sel.splice(at, 1); else ui.sel.push(d.id);
    ui.research = null; AU.sfx.click(); render();
  };
  A.selClear = () => { ui.sel = []; ui.research = null; render(); };
  // v0.8.0 조리법 고르기 (1개 이상, 가진 조리법만)
  A.techPick = (d) => {
    const at = ui.techSel.indexOf(d.id);
    if (at >= 0) ui.techSel.splice(at, 1); else ui.techSel.push(d.id);
    ui.research = null; AU.sfx.click(); render();
  };
  A.doResearch = () => {
    const ids = ui.sel.slice();
    if (!ids.length) { toast('재료를 1개 이상 골라 주세요.', 'warn'); return; }
    if (ids.some((id) => C.invCount(G, id) < 1)) { toast('창고에 없는 재료가 있어요. 파밍에서 1개만 사 와도 돼요.', 'warn'); return; }
    const techs = C.sortTechs(ui.techSel);
    if (!techs.length) { toast('조리법을 1개 이상 골라 주세요. (재료 + 조리법으로 조합해요)', 'warn'); return; }
    const res = C.research(G, ids, techs);
    if (res.error) { Log.warn('RESEARCH', '실험 거부', { ids, techs, error: res.error }); toast(res.error === 'tech' ? '아직 없는 조리법이에요. [상점]의 조리법 탭에서 살 수 있어요.' : '고른 재료가 맞지 않아요.', 'warn'); return; }
    if (res.already) { ui.research = res; toast(`이미 아는 요리예요: ${dishName(res.already)}`); Log.info('RESEARCH', '이미 아는 조합 (재료 소모 없음)', { ids, rid: res.already }); render(); return; }
    if (res.discarded) { ui.research = res; toast('예전에 버린 조합이에요. 재료는 쓰지 않았어요.'); Log.info('RESEARCH', '버린 조합 (재료 소모 없음)', { ids, id: res.discarded }); render(); return; }
    ids.forEach((id) => C.takeIngredient(G, id, 1));
    Log.info('RESEARCH', '실험', { ids, techs: techs.join('+'), used: ids.map((id) => `${id}x1`).join(','), result: res.found ? `발견:${res.found}` : res.variant ? `변형:${res.variant.id}(없는재료${res.variant.extras.length})` : `논레시피:${res.nonrecipe.id} 평균가${res.nonrecipe.avg}${res.hint ? ` 힌트${res.hint.sim}%→${res.hint.target}` : ''}` });
    const clear = () => { ui.sel = []; ui.research = null; };
    if (res.found) { clear(); discover(res.found, '실험 성공'); return; }
    if (res.variant) { clear(); discoverVariant(res.variant); return; }
    if (res.hint && C.rand(G) < 0.02) { clear(); discover(res.hint.target, '우연의 걸작'); return; }
    clear(); discoverNonRecipe(res);
  };
  // v0.8.0 '재료 + 굽기 LV2 + 썰기 LV1'
  const itemsText = (r) => r.ings.map((id) => `<span class="ing-n" data-ing="${id}">${esc(ING[id].name)}</span>`).join(' + ') + (r.techs ? ' + ' + r.techs.map((t) => `<span class="techchip">${TECH_ICON[t] || ''} ${esc(C.techText(G, [t]))}</span>`).join(' + ') : '');
  function discover(rid, how) {
    const grade = C.rollRecipeGrade(G);
    G.known[rid] = { grade, name: REC[rid].name, cooked: 0, patent: B.patentDays, mastery: 0 };
    delete G.clues[rid];
    const n = Object.keys(G.known).filter((k) => REC[k] && REC[k].hidden).length;
    award('discover1');
    if (n >= 5) award('discover5');
    questDone(C.questEvent(G, 'discover', 1));
    AU.sfx.discover();
    if (gotOf()) gotOf().discover.push({ rid, kind: 'recipe' });
    Log.info('RESEARCH', '새 레시피 발견', { rid, grade, how, discovered: n, techs: (REC[rid].techs || []).join('+') });
    modal({
      title: how === '우연의 걸작' ? '[시스템] 우연의 걸작!' : '[시스템] 세계 최초의 레시피를 발견했습니다!',
      body: `<div class="discover">${S.img(S.dish(rid), 120, 'pop')}<p class="grade-big g-${grade}">${grade}</p></div>` +
        `<p>${how === '우연의 걸작' ? '실패한 줄 알았던 냄비에서 전혀 다른 요리가 태어났다.' : '시스템 창이 눈앞에 떠올랐다.'}</p>` +
        `<p>${tierBadge(C.recTier(rid))} 레시피 · ${typeTagOf(REC[rid].type)} · ${itemsText(REC[rid])}</p>` +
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
    // v0.7.0: 바로 등록하지 않고 [등록]/[버리기]를 고른다 (쓸모없는 변형이 레시피 목록을 채우지 않게). 미리보기용으로 잠깐 넣어 두고, 버리면 지운다
    G.custom[v.id] = { base: v.base, extras: v.extras, ings: v.ings, seasons: [] };
    G.known[v.id] = { grade, name, cooked: 0, patent: 0, mastery: 0, base: v.base, variant: true };
    ui.pending = v.id;
    AU.sfx.discover();
    const fair = C.fairPrice(G, v.id), baseFair = Math.round(base.avg * C.gradeMult(grade));
    if (gotOf()) gotOf().discover.push({ rid: v.id, kind: 'variant' });
    Log.info('RESEARCH', '변형 레시피 등록', { vid: v.id, base: v.base, extras: v.extras.join(','), grade, fair, baseFair, satPenalty: B.variantSatPenalty * v.extras.length });
    modal({
      title: '[시스템] 새로운(?) 요리가 만들어졌습니다',
      body: `<div class="discover">${S.img(S.dish(v.id), 96, 'pop')}<p class="grade-big g-${grade}">${grade}</p></div>` +
        `<p>원래 레시피 <b>${esc(base.name)}</b>(${itemsText(base)})에 <b>레시피에 없는 재료 ${v.extras.length}개</b>(${v.extras.map((id) => esc(ING[id].name)).join(', ')})가 더 들어갔어요.</p>` +
        `<p class="neg">적정가 ${baseFair}G → ${fair}G, 손님 만족도 -${(B.variantSatPenalty * v.extras.length).toFixed(1)}. 다른 재료가 많을수록 손님 반응이 나빠져요. 원래 레시피를 찾는 게 좋아요.</p>` +
        `<label class="field">요리 이름 <input id="dish-name" maxlength="16" value="${esc(name)}"></label>`,
      actions: [{ label: '등록하고 메뉴에 올리기', act: 'nameDish', cls: 'go', data: { rid: v.id } }, { label: '등록만', act: 'nameDish', data: { rid: v.id, nomenu: 1 } }, { label: '버리기', act: 'discardDish', data: { rid: v.id } }],
    });
  }
  // v0.6.0 논레시피: 어느 레시피도 아닌 재료 조합. 평균가는 재료 시세 합 × 2.0이라 공식 레시피보다 싸고 반응도 조금 나쁘지만, 이름을 지어 줄 수 있다
  function discoverNonRecipe(res) {
    const nr = res.nonrecipe;
    const grade = C.rollRecipeGrade(G);
    // v0.8.0 개성: 등록할 때 대히트/무난/실패작이 정해진다 (맛 궁합·조리법 수·아이템으로 확률 조절)
    const flair = C.rollFlair(G, nr.ings, nr.techs);
    G.custom[nr.id] = { nonrecipe: true, ings: nr.ings, techs: nr.techs, avg: nr.avg, flair, refines: 0 };
    if (gotOf()) gotOf().discover.push({ rid: nr.id, kind: 'nonrecipe', flair });
    const defName = `${nr.ings.slice(0, 2).map((id) => ING[id].name.split(' ').pop()).join('·')} 요리`;
    G.known[nr.id] = { grade, name: defName, cooked: 0, patent: 0, mastery: 0, nonrecipe: true };
    ui.pending = nr.id;   // v0.7.0 등록/버리기 선택
    AU.sfx.discover();
    const fair = C.fairPrice(G, nr.id);
    Log.info('RESEARCH', '논레시피 등록', { id: nr.id, techs: nr.techs.join('+'), flair, odds: `hit${Math.round(nr.odds.hit * 100)}/flop${Math.round(nr.odds.flop * 100)}`, grade, avg: nr.avg, fair, hint: res.hint ? `${res.hint.sim}%→${res.hint.target}` : '-' });
    modal({
      title: '[시스템] 정체불명의 요리가 만들어졌습니다',
      body: `<div class="discover">${S.img(S.dish(nr.id), 96, 'pop')}<p class="grade-big g-${grade}">${grade}</p></div>` +
        `<p>어느 레시피에도 없는 조합이에요: <b>${itemsText({ ings: nr.ings, techs: nr.techs })}</b></p>` +
        `<p class="flair fl-${flair}"><b>${D.FLAIR[flair].name}!</b> ${esc(D.FLAIR[flair].desc)}</p>` +
        `<p class="muted">평균가 ${fair}G (재료 시세 합 ×${B.nonRecipeMult}) · 대히트 ${Math.round(nr.odds.hit * 100)}% / 실패작 ${Math.round(nr.odds.flop * 100)}% 였어요. 재료 맛이 다채롭고 궁합이 좋고 조리법이 많을수록 대히트가 잘 나와요. 마음에 안 들면 [메뉴판]에서 <b>[개량]</b>으로 다시 굴릴 수 있어요.</p>` +
        (res.hint ? `<p class="sysmsg">[시스템] 가장 가까운 미발견 레시피와 재료 ${res.hint.sim}% 비슷해요${res.hint.missing ? ` (재료가 ${res.hint.missing}개 더 필요한 것 같아요)` : ''}${res.hint.techMarks ? ` · 조리법 ${res.hint.techMarks.map((m) => (m === 'hit' ? '○' : '✕')).join('')}${res.hint.techMissing ? ` (조리법 ${res.hint.techMissing}개 더 필요)` : ''}` : ''}.</p>` : '') +
        `<label class="field">요리 이름 <input id="dish-name" maxlength="16" value="${esc(defName)}"></label>`,
      actions: [{ label: '등록하고 메뉴에 올리기', act: 'nameDish', cls: 'go', data: { rid: nr.id } }, { label: '등록만', act: 'nameDish', data: { rid: nr.id, nomenu: 1 } }, { label: '버리기', act: 'discardDish', data: { rid: nr.id } }],
    });
  }
  // 이름 바꾸기 (논레시피·변형 레시피)
  A.rename = (d) => {
    const inp = document.getElementById(`rename-${d.i}`);
    const v = inp && inp.value.trim();
    if (!v) return;
    G.known[d.rid].name = v.slice(0, 16);
    Log.info('MENU', '이름 변경', { rid: d.rid, name: G.known[d.rid].name });
    AU.sfx.click(); render();
  };
  A.nameDish = (d) => {
    const v = ($('#dish-name') && $('#dish-name').value.trim()) || G.known[d.rid].name;
    G.known[d.rid].name = v.slice(0, 16);
    if (ui.pending === d.rid) { ui.pending = null; Log.info('RESEARCH', '변형·논레시피 등록', { rid: d.rid, name: G.known[d.rid].name }); }
    closeModal();
    if (!d.nomenu) { if (G.menu.length < menuSlots()) A.menuAdd({ rid: d.rid }); else toast('메뉴판이 가득 찼어요. 메뉴판 탭에서 교체하세요.', 'warn'); }
    if (!d.nomenu) { ui.tab = 'menu'; ui.win = true; }
    render();
  };
  // v0.7.0 변형·논레시피 버리기 (발견 직후 또는 내 레시피 목록에서). 버린 조합은 다시 실험해도 재료를 쓰지 않는다
  function dropRecipe(rid) {
    if (!G.custom[rid]) return false;
    delete G.known[rid]; delete G.custom[rid];
    G.discarded[rid] = true;
    G.menu = G.menu.filter((m) => m.rid !== rid);
    if (G.special === rid) G.special = null;
    return true;
  }
  A.discardDish = (d) => { closeModal(); if (dropRecipe(d.rid)) { ui.pending = null; toast('버렸어요. 같은 조합은 다시 실험해도 재료를 쓰지 않아요.'); Log.info('RESEARCH', '변형·논레시피 버림', { rid: d.rid }); } render(); };
  A.deleteRecipe = (d) => { const nm = dishName(d.rid); if (dropRecipe(d.rid)) { toast(`${nm}을(를) 레시피 목록에서 지웠어요.`); Log.info('MENU', '레시피 삭제', { rid: d.rid }); } render(); };
  A.recFilter = (d) => { ui.recFilter = d.v; render(); };
  A.enhAll = () => { ui.enhAll = !ui.enhAll; render(); };
  // 단서로 실험: 단서로 드러난 재료(창고에 있는 것)를 실험대에 올린다
  A.clueSel = (d) => {
    const c = G.clues[d.rid];
    if (!c) return;
    ui.sel = (c.rev || []).filter((id) => C.invCount(G, id) > 0);
    ui.research = null;
    const miss = (c.rev || []).filter((id) => C.invCount(G, id) < 1);
    toast(miss.length ? `${miss.map((id) => ING[id].name).join(', ')}이(가) 창고에 없어요. 상점이나 파밍에서 구해요.` : '단서 재료를 올렸어요. 나머지 재료를 골라 실험해 보세요.', miss.length ? 'warn' : '');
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
  // v0.7.0 가게 확장 (다단계, 단계마다 평판 레벨 조건)
  A.buyUpgrade = (d) => {
    const u = D.UPGRADES.find((x) => x.id === d.id);
    const r = C.buyUpgrade(G, d.id);
    if (r.error) { toast(r.error === 'rep' ? `평판 Lv ${r.inf.rep}이 되면 열려요.` : r.error === 'gold' ? `돈이 부족해요. (${fmt(r.inf.cost)}G 필요)` : '이미 최고 단계예요.', 'warn'); AU.sfx.miss(); return; }
    G.ds.shop += r.inf.cost;
    AU.sfx.big();
    toast(`[가게 확장] ${u.name} Lv ${r.lv}: ${C.upEffect(u.id, r.lv)}`, 'title');
    Log.info('SHOP', '가게 확장', { id: u.id, lv: `${r.inf.lv}→${r.lv}`, cost: r.inf.cost, effect: C.upEffect(u.id, r.lv), seats: seatCount(), menuSlots: menuSlots(), gold: G.gold });
    const nt0 = G.layout ? G.layout.items.filter((i) => i.type === 'table').length : 0;
    syncLayout();
    if (G.layout.items.filter((i) => i.type === 'table').length > nt0) toast('[꾸미기] 새 테이블이 놓였어요. 마음에 안 들면 옮겨 보세요.', 'title');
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
  // 주문표를 누르면 조리실까지 걸어가서 그 요리를 시작한다 (이미 조리실이면 바로)
  A.cook = (d) => {
    const s = G.svc;
    if (!s || s.cooking) return;
    const t = s.tickets.find((x) => x.id === +d.tid);
    if (!t || !cookable(t)) return;
    if (s.me.carry.length >= B.carryMax) { toast('접시를 이미 들고 있어요. 먼저 서빙하세요.', 'warn'); return; }
    if (SC.inZone(s.me, 'kitchen')) cook(t.id); else setGoal({ kind: 'kitchen', tid: t.id });
  };
  A.interact = () => { if (G && G.svc) interact(true); };
  A.sleep = () => sleep();
  A.newGame = () => {
    const raw = $('#seed-in') ? $('#seed-in').value.trim() : '';
    const withTut = $('#tut-in') ? $('#tut-in').checked : !ui.tutDone;
    closeModal();
    newGame(raw ? parseInt(raw, 10) : NaN, { starter: !withTut });
    Log.info('INIT', '튜토리얼 설정', { tutorial: withTut, starterRecipe: !withTut });
    if (withTut) { ui.techSel = []; TUT.start(); render(); }   // v0.9.0 튜토리얼에서는 조리법도 직접 고른다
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
        actions: [{ label: '상점으로', act: 'tab', data: { id: 'shop' } }, { label: '그래도 연다', act: 'startServiceForce', cls: 'go' }],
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
    // v0.4.0 trait = 돌발 손님(진상·미식가·먹튀) 또는 null / v0.6.0 party = 손님 규모(1인·2~4인·대형·단체), 일정 확률로 떠돌이 상인
    const sched = C.arrivalSchedule(G, vc.n).map((at) => {
      const trait = C.surpriseRoll(G);
      if (!trait && C.rand(G) < B.merchantChance) return { at, kind: 'merchant', trait: null };
      return { at, kind: 'normal', trait, party: C.rollParty(G) };
    });
    if (G.today.goblin) sched.push({ at: 0.3 + C.rand(G) * 0.3, kind: 'goblin' });
    if (G.today.critic || C.rand(G) < 0.05) sched.push({ at: 0.15 + C.rand(G) * 0.6, kind: 'critic' });
    if (G.today.boss) sched.push({ at: 0.66, kind: 'boss', boss: G.today.boss });
    sched.sort((a, b) => a.at - b.at);
    const rush = [];
    for (let i = 0; i + 3 < sched.length; i++) {
      if (sched[i + 3].at - sched[i].at < 0.06 && (!rush.length || sched[i].at - rush[rush.length - 1] > 0.15)) rush.push(Math.max(0, sched[i].at - 0.025));
    }
    G.menu.forEach((m) => { const st = dstat(m.rid); st.price = m.price; st.fair = C.fairPrice(G, m.rid); st.extras = C.extraCount(G, m.rid); });
    syncLayout(); ui.edit.hold = null; ui.edit.ghost = null;
    G.svc = { t: 0, dur: B.serviceSeconds, sched, next: 0, rush, customers: [], tickets: [], seq: 1, cooking: null, combo: 0, fever: 0, apron: { rid: null, n: 0 }, staff: null, closing: false, timeUp: false, me: { x: SC.START.x, y: SC.START.y, walking: false, carry: [], goal: null, path: null, pathT: 0, moved: 0 } };
    G.ds.visitors = sched.length;
    G.phase = 'service';
    Log.info('SERVICE', '영업 시작', { surprises: sched.filter((x) => x.trait).map((x) => x.trait).join(',') || '-', parties: ['small', 'large', 'crowd'].map((id) => `${id}:${sched.filter((x) => x.party && x.party.def.id === id).length}`).join(','), merchants: sched.filter((x) => x.kind === 'merchant').length, visitors: sched.length, ...vc.parts, marketing: G.marketing, boss: G.today.boss || '-', seats: seatCount(), menu: G.menu.map((m) => `${m.rid}:${m.price}`).join('|'), servings: serv });
    AU.init(); AU.sfx.bell();
    if (G.today.boss) { const b = D.BOSSES.find((x) => x.id === G.today.boss); banner(`보스의 날: ${b.name}`, 'boss'); }
    else banner('영업 시작! 방향키 이동 · Space 행동');
    render();
  }

  function makeCustomer(e) {
    const s = G.svc, mods = G.today.mods || {};
    const patMult = (C.hasRelic(G, 'hourglass') ? 1.3 : 1) * (C.hasRelic(G, 'bell') ? 0.9 : 1) * (mods.patience || 1) * C.decorPatience(G) * (G.tut ? 2 : 1);   // v0.7.0 인테리어 / v0.9.0 튜토리얼 중에는 인내 ×2
    const base = { id: s.seq++, kind: e.kind, x: SC.DOOR.x, y: SC.DOOR.y, tx: SC.DOOR.x, ty: SC.DOOR.y, seat: -1, state: 'enter', patience: 1, timer: 0, ticket: null, mood: '', portions: 1, pay: 1, power: 1, size: 1, members: null, want: null };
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
    // v0.6.0 떠돌이 상인: 다 먹으면 일정 확률로 전리품(재료)을 두고 간다
    if (e.kind === 'merchant') {
      return { ...base, species: 'human', name: '떠돌이 상인', wealth: 1.3, patienceMax: B.basePatience * 1.1 * patMult, look: { type: 'human', skin: '#e0a878', hair: '#4a2a1a', cloth: '#8a5a2a', apron: true } };
    }
    const boost = C.MKT[G.marketing].boost || {};
    const elfBoost = C.activeTrends(G).some((t) => t.def.kind === 'place' && t.def.place === 'farm') ? 2 : 1;
    const pickSp = () => C.wpick(G, D.SPECIES, (x) => x.w * (boost[x.id] || 1) * (x.id === 'elf' ? elfBoost : 1));
    const party = e.party || { def: D.PARTIES[0], size: 1 };
    // 일행은 종족이 섞인다 (첫 번째가 대표). 규모가 클수록 손님 특성 효과(power)가 커진다
    const memberSp = Array.from({ length: party.size }, pickSp);
    const sp = memberSp[0];
    const tr = e.trait ? D.SURPRISES[e.trait] : null;
    const portions = Math.min(party.size, 8);
    const sizeTag = party.size > 1 ? ` 외 ${party.size - 1}명` : '';
    return {
      ...base, species: sp.id, name: (tr && e.trait !== 'thief' ? `${tr.name}(${sp.name})` : sp.name) + sizeTag,   // 먹튀는 정체를 숨긴다
      trait: e.trait || null, size: party.size, partyId: party.def.id, power: party.def.power, portions, pay: portions,
      members: party.size > 1 ? memberSp.map((x) => x.id) : null,
      want: e.trait === 'gourmet' ? C.rollWant(G) : null,
      wealth: sp.wealth * (0.9 + C.rand(G) * 0.2) * (tr ? tr.wealth : 1), patienceMax: B.basePatience * sp.patience * patMult * (tr ? tr.patience : 1),
      likes: sp.likes || {}, loveWeird: !!sp.loveWeird, snob: !!sp.snob || e.trait === 'gourmet',
      look: { type: sp.id, skin: C.pick(G, sp.skin), hair: C.pick(G, sp.hair), cloth: C.pick(G, sp.cloth), apron: sp.id === 'human' && C.rand(G) < 0.3 },
    };
  }
  const custOf = (id) => G.svc.customers.find((c) => c.id === id);
  const seatTaken = (i) => G.svc.customers.some((c) => c.seat === i && c.state !== 'gone' && c.state !== 'leave');
  function freeSeat() { for (let i = 0; i < SC.SEATS.length; i++) if (!seatTaken(i)) return i; return -1; }
  const queued = () => G.svc.customers.filter((c) => c.seat < 0 && (c.state === 'queue' || c.state === 'enter'));
  function freeNo() { const used = new Set(G.svc.tickets.map((t) => t.no)); for (let n = 1; n < 100; n++) if (!used.has(n)) return n; return 99; }

  function spawn(e) {
    const s = G.svc;
    const c = makeCustomer(e);
    G.codex.species[c.species] = true;
    const seat = freeSeat();
    if (seat >= 0) { c.seat = seat; [c.tx, c.ty] = SC.SEATS[seat]; }
    else if (queued().length >= 5) {
      G.ds.lost++; favAdd(-1.5, 'noseat');
      review('자리가 없어서 그냥 돌아갔어요.', 1);
      Log.info('ORDER', '자리가 없어 돌아감', { who: c.name });
      c.state = 'leave'; c.mood = 'angry';
    }
    s.customers.push(c);
    if (e.kind === 'boss') { banner(`보스 손님 등장: ${c.name}`, 'boss'); AU.sfx.warn(); }
    if (c.size > 1) {
      SC.floater(c.x, c.y - 52, `${c.size}명`, '#9ad0ff');
      if (c.size >= 5) { banner(`${D.PARTIES.find((p) => p.id === c.partyId).name} 손님 등장! (${c.size}명 · 한 번에 ${c.portions}그릇)`, 'warn'); toast(`[${D.PARTIES.find((p) => p.id === c.partyId).name}] ${c.name}: 일행의 종족이 섞여 있고, 특성 효과가 ×${c.power}예요.`, 'warn'); }
    }
    if (c.want) { banner(`미식가 입맛: ${c.want.label}`, 'warn'); toast(`[미식가] 입맛은 「${c.want.label}」. 메뉴에 이런 요리가 없으면 그냥 돌아가요.`, 'warn'); }
    if (e.kind === 'merchant') { toast('[떠돌이 상인] 값을 치르고 가는 길손이에요. 만족하면 전리품을 두고 갈지도!', ''); SC.floater(c.x, c.y - 40, '상인', '#f2c94c'); }
    // v0.4.0 돌발 손님: 진상·미식가는 등장 알림, 먹튀는 숨긴다(도망칠 때 비로소 드러남)
    if (c.trait && c.trait !== 'thief') { const sx = D.SURPRISES[c.trait]; banner(`돌발! ${sx.name} 등장`, 'warn'); toast(`[돌발 손님] ${sx.name}: ${sx.desc}`, 'warn'); AU.sfx.warn(); SC.floater(c.x, c.y - 40, sx.tag, '#ff9a5a'); }
    if (c.trait) Log.info('SERVICE', '돌발 손님 도착', { who: c.name, trait: c.trait, want: c.want ? c.want.label : '-', week: C.weekOf(G.day), patienceMax: C.r2(c.patienceMax), wealth: C.r2(c.wealth) });
    Log.debug('SERVICE', '손님 도착', { id: c.id, who: c.name, kind: c.kind, seat: c.seat, size: c.size, power: c.power, members: c.members ? c.members.join(',') : '-' });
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
    if (tk && s.me.carry.some((d) => d.tid === tk.id)) { s.me.carry = s.me.carry.filter((d) => d.tid !== tk.id); Log.warn('SERVE', '손님이 떠나 들고 있던 접시를 버림', { dish: tk.rid, who: c.name }); }
    if (why === 'order') G.ds.orderMiss = (G.ds.orderMiss || 0) + 1;
    const before = G.rep;
    const favPts = C.favGain(1, c.power) * (c.trait === 'rude' ? 1.5 : 1);
    favAdd(favPts, 'angry');
    SC.floater(c.x, c.y - 34, `호감도 ${C.r2(favPts)}`, '#ff9a8a');   // v0.9.0 레벨 바닥에 걸려 숫자가 안 줄어도 깎였다는 걸 보여 준다   // 진상이 화내며 나가면 소문이 더 나쁘게 난다 (-4×규모×1.5)
    review(c.trait === 'rude' ? '진상 손님이 소리를 지르며 나갔어요.' : why === 'order' ? '주문을 안 받아 줘서 나갔어요.' : why === 'wait' ? '너무 오래 기다렸어요.' : '줄이 너무 길어서 그냥 갔어요.', 1);
    s.tickets = s.tickets.filter((t) => t.cid !== c.id);
    AU.sfx.angry();
    SC.floater(c.x, c.y - 10, '!!', '#ff6a5a');
    Log.info('ORDER', '손님이 화나서 떠남', { who: c.name, why, fav: C.r2(favPts), repBefore: before, repAfter: G.rep });
    leave(c, 'angry');
  }
  // v0.4.0 단서: 손님이 가끔 레시피 재료 '일부'만 흘린다 (확률 B.clueChance). 같은 레시피 단서가 또 나오면 하나씩 더 알게 된다.
  function maybeClue(c) {
    if (c.kind !== 'normal' || C.rand(G) >= B.clueChance * C.clueChanceMult(G)) return;   // v0.8.0 스테이지 최소 개수에 뒤처지면 확률 배율
    const cl = C.rollClue(G);
    if (!cl) return;
    G.ds.clues = (G.ds.clues || 0) + 1;
    G.ds.got.clues.push(cl);
    const list = cl.catOnly ? `${D.PLACES[cl.place]}에서 난 재료 하나` : cl.rev.map((id) => ING[id].name).join(', ');
    toast(`${c.name} 손님: "${list}${cl.catOnly ? '로 만드는' : ' 이(가) 들어가는'} 요리가 있다던데…${cl.catOnly ? '' : ` (재료 ${cl.total}개짜리래)`} 조리법은 ${cl.techCount}가지 쓴대…"`, 'rumor');
    Log.info('RESEARCH', '손님이 단서를 흘림', { who: c.name, rid: cl.rid, revealed: cl.catOnly ? `place:${cl.place}` : cl.rev.join(','), total: cl.total, cap: cl.cap, isNew: cl.isNew, feasible: cl.feasible, techs: cl.techCount, stageClues: `${C.clueSync(G).n}/${C.clueMin(G)}`, behind: C.clueDue(G) });
  }
  function placeOrder(c) {
    maybeClue(c);
    const res = C.chooseOrder(G, { species: c.species, members: c.members, wealth: c.wealth, loveWeird: c.loveWeird, snob: c.snob, portions: c.portions, trait: c.trait, power: c.power, want: c.want }, G.menu);
    if (res.pick) {
      const m = G.menu[res.pick.idx];
      const t = { id: G.svc.seq++, no: freeNo(), cid: c.id, rid: m.rid, price: m.price, portions: c.portions, cooking: false, staff: false, ready: false };
      G.svc.tickets.push(t);
      dstat(m.rid).orders++;
      c.ticket = t.id; c.state = 'wait'; c.patience = 1;
      AU.sfx.click();
      Log.info('ORDER', '주문 접수', { waitedSec: C.r2((1 - c.orderLeft) * c.orderMax), who: c.name, size: c.size, portions: c.portions, dish: m.rid, price: m.price, buyPct: Math.round(res.pick.p * 100), wtp: Math.round(res.pick.wtp), second: !!res.second });
      return;
    }
    const why = res.leave;
    if (why === 'price' && res.wanted) dstat(res.wanted.rid).priceLeft++;
    if (why === 'soldout' && res.wanted) dstat(res.wanted.rid).missed++;
    if (why === 'palate') { G.ds.lost++; G.ds.palate = (G.ds.palate || 0) + 1; favAdd(-2 * c.power, 'palate'); review('미식가: "내 입맛에 맞는 요리가 없군."', 1); SC.floater(c.x, c.y - 12, '입맛 불일치', '#ff9a5a'); }
    else if (why === 'price') { G.ds.priceLeft++; favAdd(-0.5 * c.power, 'price'); review('가격이 너무 비싸요.', 2); SC.floater(c.x, c.y - 12, '비싸!', '#f2c94c'); }
    else if (why === 'soldout') { G.ds.soldout++; favAdd(-1 * c.power, 'soldout'); review('먹고 싶은 게 다 떨어졌대요.', 2); SC.floater(c.x, c.y - 12, '품절…', '#c9b08a'); }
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
    questDone(C.questEvent(G, 'earn', o.total));
    AU.sfx.coin(); SC.floater(c.x, c.y - 24, `잡았다! +${fmt(o.total)}G`, '#ffb02a');
    toast(`먹튀 손님을 잡아 ${fmt(o.total)}G를 받았어요!`, 'title');
    Log.info('SALE', '먹튀 손님 검거', { who: c.name, got: o.total });
    leave(c, 'ok');
  }
  function thiefEscaped(c) {
    const o = c.owed; c.owed = null;
    if (!o) return;
    G.ds.thiefLoss = (G.ds.thiefLoss || 0) + o.price;
    favAdd(-3, 'thief');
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
      if (c.timer <= 0) { c.state = 'order'; c.orderMax = B.orderSeconds * (c.patienceMax / B.basePatience); c.orderLeft = 1; Log.debug('ORDER', '주문 기다림 시작', { who: c.name, seconds: C.r2(c.orderMax) }); }
    } else if (c.state === 'order') {
      // v0.9.0 주문을 받아 주러 와야 한다. 시간이 다 되면 화나서 나가고 호감도가 깎인다
      c.orderLeft -= dt / c.orderMax;
      if (c.orderLeft <= 0) leaveAngry(c, 'order');
    } else if (c.state === 'wait') {
      const t = G.svc.tickets.find((x) => x.id === c.ticket);
      if (!(t && (t.cooking || t.staff))) { c.patience -= dt / (c.patienceMax * seatFx(c).patience); if (c.patience <= 0) leaveAngry(c, 'wait'); }
    } else if (c.state === 'eat') {
      c.timer -= dt;
      if (c.timer <= 0) {
        if (c.owed) startFlee(c);
        else if (c.due) { c.seat = -1; c.state = 'pay'; c.payLeft = 1; c.payArrived = false; c.payAt = G.svc.t; }   // v0.9.0 계산대로 간다
        else leave(c);
      }
    } else if (c.state === 'pay') {
      const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
      if (d > 1) { const st = Math.min(d, 58 * dt); c.x += (dx / d) * st; c.y += (dy / d) * st; } else c.payArrived = true;
      if (c.payArrived) { c.payLeft -= dt / B.payWait; if (c.payLeft <= 0) checkout(c, true); }
    }
  }
  function consume(t) {
    const units = [];
    C.dishIngs(G, t.rid).forEach((id) => units.push(...C.takeIngredient(G, id, t.portions)));
    return units;
  }
  function zoneMult(step, rid) {
    const game = D.TECH[step].game;
    let z = C.stoveZone(G) * C.tierZone(G, rid);   // v0.7.0 화덕 레벨 × 레시피 등급 난이도
    if (game === 'rhythm' && C.hasRelic(G, 'mithril')) z *= 1.4;
    if ((game === 'timing' || game === 'hold') && C.hasRelic(G, 'flint')) z *= 1.35;
    return z * (1 + B.masteryZone * C.masteryLv(G, rid));
  }
  function onGrade(gr) {
    const s = G.svc;
    // v0.1.1 피버 게이지: PERFECT +1, GOOD 유지, MISS 초기화.
    // 피버 중에는 게이지를 쌓지 않는다 → 피버가 끝나자마자 바로 재발동되던 문제(완벽 플레이 시 상시 ×2) 차단
    if (gr === 'P') { G.ds.perfects++; questDone(C.questEvent(G, 'perfect', 1)); }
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
    if (!t || t.staff || t.ready || t.cooking) return;
    if (s.me.carry.length >= B.carryMax) { toast('접시를 이미 들고 있어요. 먼저 서빙하세요.', 'warn'); return; }
    if (!SC.inZone(s.me, 'kitchen') && !DBG.auto) { toast('조리대에서 요리할 수 있어요.', 'warn'); return; }
    const c = custOf(t.cid);
    const ids = C.dishIngs(G, t.rid);
    if (C.servingsPossible(G, ids, t.portions) < 1) { toast(`재료가 모자라 ${dishName(t.rid)}을(를) 만들 수 없어요.`, 'warn'); t.short = true; AU.sfx.miss(); ui.ticketSig = ''; return; }
    AU.init();
    const units = consume(t);
    t.cooking = true; s.cooking = { tid };
    ui.ticketSig = '';
    const rounds = C.cookRounds(G, t.rid);   // v0.8.0 그 요리의 조리법마다 미니게임 1판 (모두 완수해야 한다)
    const grades = [];
    const station = $('#station');
    for (let i = 0; i < rounds.length; i++) {
      const step = rounds[i];
      const zone = zoneMult(step, t.rid);
      // DBG.auto: 밸런스 시뮬레이션용 자동 조리(미니게임 생략, 지정한 분포로 등급 추첨). 평소에는 null.
      let gr = DBG.auto ? DBG.auto(step) : await MG.run(station, step, { zone, level: C.techLv(G, step), title: dishName(t.rid) + (t.portions > 1 ? ` ×${t.portions}` : ''), index: i, total: rounds.length });
      if (gr === 'ABORT' || !G.svc) return;
      if (gr === 'M' && C.hasRelic(G, 'phoenix') && !G.phoenixUsed) { gr = 'G'; G.phoenixUsed = true; toast('불사조 깃털이 실수를 되돌렸다!', 'title'); }
      grades.push(gr);
      onGrade(gr);
      Log.info('COOK', '조리 단계', { dish: t.rid, step, techLv: C.techLv(G, step), n: `${i + 1}/${rounds.length}`, grade: gr, zone: C.r2(zone), combo: s.combo });
    }
    s.cooking = null; t.cooking = false;
    station.innerHTML = stationIdle();
    ui.ticketSig = '';
    // v0.9.0 요리가 끝나면 접시를 들고 손님에게 가져가야 한다 (서빙은 손님 곁에서)
    if (!s.tickets.includes(t) || !c || c.state !== 'wait') { Log.warn('SERVE', '조리 중에 손님이 떠나 요리를 버림', { dish: t.rid }); s.tickets = s.tickets.filter((x) => x !== t); return; }
    t.ready = true;
    s.me.carry.push({ tid: t.id, rid: t.rid, grades, units });
    SC.floater(s.me.x, s.me.y - 26, '완성!', '#9be06a');
    Log.info('COOK', '조리 완료 (접시를 듦)', { dish: t.rid, no: t.no, grades: grades.join(''), carrying: s.me.carry.length, customer: c.name });
  }
  // v0.9.0 서빙: 들고 있는 접시를 그 손님에게 낸다 → 반응 판정·호감도, 돈은 계산대에서 받는다
  function serveDish(c) {
    const s = G.svc, t = s.tickets.find((x) => x.id === c.ticket), d = t && s.me.carry.find((x) => x.tid === t.id);
    if (!t || !d) return;
    s.me.carry = s.me.carry.filter((x) => x !== d);
    Log.info('SERVE', '서빙', { who: c.name, dish: t.rid, no: t.no, patienceLeft: C.r2(c.patience) });
    serve(t, c, d.grades, d.units, false);
  }
  // v0.9.0 계산: 다 먹은 손님이 계산대에서 기다린다. 늦으면(late) 팁 없이 기본값만 내고 가며 호감도가 조금 깎인다
  // v0.11.0 앉은 자리의 효과 (인내심·팁 배율). 서 있거나 자리가 없으면 1
  const seatFx = (c) => (c.seat >= 0 && SC.D && SC.D.seatFx[c.seat]) || { patience: 1, tip: 1 };
  function checkout(c, late) {
    const d = c.due;
    if (!d) return;
    c.due = null;
    const ds = G.ds, base = d.price * d.portions, tipPart = d.total - base;
    const total = late ? base : base + (tipPart > 0 ? Math.round(tipPart * seatFx(c).tip) : tipPart);   // v0.11.0 좌석 특수 효과(귀빈석·화분·스탠드…)
    G.gold += total; ds.revenue += base; ds.tips += total - base; G.stats.earned += total;
    dstat(d.rid).revenue += total;
    questDone(C.questEvent(G, 'earn', total));
    if (G.gold >= 3000) award('rich');
    if (late) {
      ds.latePay = (ds.latePay || 0) + 1;
      favAdd(B.payLateFav * c.power, 'paylate');
      review('계산이 너무 늦어요…', 2);
      SC.floater(c.x, c.y - 24, `팁 없음 +${fmt(total)}G`, '#c9b08a'); AU.sfx.miss();
    } else {
      SC.floater(c.x, c.y - 24, `+${fmt(total)}G`, total >= d.price * 2 ? '#ffb02a' : '#fff2a0');
      AU.sfx.coin();
      showBreakdown(d.sale, d.name);
    }
    Log.info('PAY', late ? '계산 (늦음: 팁 없음)' : '계산', { who: c.name, dish: d.rid, total, base, tips: total - base, gold: G.gold, waitedSec: C.r2((1 - c.payLeft) * B.payWait) });
    leave(c);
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
      customer: { kind: c.kind, trait: c.trait, loveWeird: c.loveWeird, pay: c.pay, power: c.power, party: c.size > 1 ? c.size : 0, wantOk: c.want ? C.wantMatch(G, t.rid, c.want) : undefined },
      mods: G.today.mods, fever: s.fever > 0, apronStack: s.apron.n, soupBonus: G.today.soupBonus,
      trendMult: tm, trendName: C.trendHits(G, t.rid).hits.map((h) => h.def.name).join('+'),
    });
    const fair = C.fairPrice(G, t.rid);
    const priceRatio = t.price / C.wtp(fair, c.wealth, G.rep, tm);
    // v0.6.0 반응: 점수(평균가 대비 가격·숙련·메뉴 시너지·조리·품질…)를 중심으로 5단계 확률을 굴린다
    const syns = C.dishSynergies(G, G.menu, t.rid);
    const score = C.satisfaction({ cookMult: sale.cookMult, qualMult: sale.qualMult, goodCombos: sale.goodCombos, priceRel: t.price / fair, patienceLeft: c.patience, weirdHate: sale.weirdHate, extraCount: sale.extraCount, satBonus: sale.satBonus, mastery: C.masteryLv(G, t.rid), synergyCount: syns.length, nonRecipe: C.isNonRecipe(G, t.rid), flairScore: C.isNonRecipe(G, t.rid) ? C.nrScore(G, t.rid) : undefined, likeBonus: C.isNonRecipe(G, t.rid) ? C.nrLike(C.dishIngs(G, t.rid), c.likes) : 0, decor: C.decorScore(G) });
    const probs = C.reactionProbs(score);
    const sat = C.rollReaction(G, score);   // 1(매우 불만족)~5(매우 만족)
    const ds = G.ds, repBefore = G.rep, lvBefore = G.repLv;
    // 호감도: 반응 단계 × 손님 규모, 보통 이상이면 메뉴 시너지 추가
    const synFav = sat >= 3 ? C.synergyFav(G, G.menu, t.rid) * c.power : 0;
    const favPts = C.favGain(sat, c.power) + synFav;
    favAdd(favPts, 'sale');
    // v0.4.0 먹튀 손님은 값을 안 낸다: 도망칠 때 눌러 잡으면 그때 받는다 (c.owed)
    const thief = c.trait === 'thief';
    if (thief) c.owed = { total: sale.total, price: t.price };
    else c.due = { total: sale.total, price: t.price, portions: t.portions, rid: t.rid, sale, name: k.name + (byStaff ? ' (알바)' : '') };   // v0.9.0 돈은 계산대에서 받는다 (checkout)
    ds.served++; ds.sats.push(sat);
    const dst = dstat(t.rid); dst.sold++; dst.satSum += sat; dst.cookSum += sale.cookMult;
    dst.reacts = dst.reacts || [0, 0, 0, 0, 0]; dst.reacts[sat - 1]++;
    G.stats.served++;
    if (c.trait === 'gourmet' && sale.satBonus > 0) { G.followers += 10; SC.floater(c.x, c.y - 38, '팔로워 +10', '#8ad0f0'); }
    k.cooked++;
    if (sat >= 5 && C.rand(G) < 0.35) { const f = C.rint(G, 3, 8) + 2 * sale.goodCombos; G.followers += f; SC.floater(c.x, c.y - 30, `팔로워 +${f}`, '#8ad0f0'); }
    if (c.kind === 'critic') ds.critic = sat;
    if (c.kind === 'boss') ds.bossServed = sat;
    if (c.species === 'noble') ds.nobleSats.push(sat);
    if (sale.combos.length >= 3) award('combo3');
    if (sale.combos.includes('weird') && c.loveWeird) award('orc');
    if (!ds.best || sale.total > ds.best.total) ds.best = { rid: t.rid, name: k.name, total: sale.total, lines: sale.lines };
    // v0.6.0 떠돌이 상인: 만족하면(보통 이상) 일정 확률로 전리품을 두고 간다
    if (c.kind === 'merchant' && sat >= 3 && C.rand(G) < C.lootChance(c.power)) {
      const loot = C.rollLoot(G, c.power);
      C.addInv(G, loot.id, loot.qty, loot.q, null, 0);
      ds.loot = (ds.loot || 0) + loot.qty; gotItem(loot.id, loot.qty, '상인의 선물');
      toast(`[상인의 선물] ${ING[loot.id].name} ${loot.qty}개를 두고 갔어요! (${D.RARITY[ING[loot.id].rar].name})`, 'title');
      SC.floater(c.x, c.y - 44, `전리품 ${ING[loot.id].name.split(' ').pop()}`, '#ffd24a');
      Log.info('SALE', '상인 전리품', { id: loot.id, qty: loot.qty, q: loot.q, grade: D.RARITY[ING[loot.id].rar].name });
    }
    // v0.7.0 의뢰 진행: 그릇 수(일행이면 그릇 수만큼)·반응·유행·규모·귀한 재료·매출
    const bowls = t.portions || 1, dtype = C.dishType(G, t.rid);
    const qd = [];
    qd.push(...C.questEvent(G, 'serve', bowls, { type: dtype }));
    if (sat >= 4) qd.push(...C.questEvent(G, 'happy', 1));
    if (sat >= 5) qd.push(...C.questEvent(G, 'ecstatic', 1));
    if (tm > 1) qd.push(...C.questEvent(G, 'trend', bowls));
    if (c.size > 1) qd.push(...C.questEvent(G, 'party', 1));
    if (C.dishIngs(G, t.rid).some((id) => ING[id].rar >= 4)) qd.push(...C.questEvent(G, 'rare', bowls));
    questDone(qd);
    review(reviewText(sat, priceRatio, sale, c), sat);
    Log.info('SALE', byStaff ? '판매 (알바 조리)' : '판매', { trait: c.trait || '-', size: c.size, portions: t.portions, extras: sale.extraCount, satBonus: sale.satBonus, unpaid: thief, dish: t.rid, price: t.price, total: sale.total, mult: C.r2(sale.mult), score: C.r2(score), probs: probs.map((x) => Math.round(x * 100)).join('/'), reaction: D.REACTIONS[sat - 1].name, fav: `${C.r2(favPts)}${synFav ? `(시너지+${C.r2(synFav)})` : ''}`, repLv: `${lvBefore}→${G.repLv}`, rep: `${C.r2(repBefore)}→${C.r2(G.rep)}`, lines: sale.lines.map((l) => `${l.label}${l.op}${l.v}`).join(' | ') });
    SC.floater(c.x, c.y - 58, D.REACTIONS[sat - 1].name, D.REACTIONS[sat - 1].color);
    c.state = 'eat'; c.timer = thief ? 1.2 : B.eatSeconds; c.mood = sat >= 4 ? 'love' : sat >= 2.8 ? 'ok' : 'bad';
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
  // ───────────────────────── v0.9.0 직접 서비스: 걷기·주문 받기·서빙·계산 ─────────────────────────
  // 흐름: 손님 곁에서 [주문 받기] → 조리실에서 [요리] → 접시를 들고 손님 곁에서 [서빙] → 다 먹은 손님이 계산대로 → 계산대에서 [계산]
  // 조작: 방향키/WASD 이동, Space·Enter·E 행동, 장면을 누르면 거기까지 걸어가서 자동으로 행동 (길찾기)
  const KEYS = { up: 0, down: 0, left: 0, right: 0 };
  const nTables = () => Math.ceil(seatCount() / 2);
  const cookable = (t) => !t.cooking && !t.staff && !t.ready && !t.short && !!custOf(t.cid);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // 지금 이 자리에서 할 수 있는 일 (우선순위: 먹튀 잡기 > 서빙 > 주문 받기 > 계산 > 요리). 없으면 null
  function pickAction() {
    const s = G && G.svc;
    if (!s || s.cooking) return null;
    const me = s.me, R = B.reach;
    const near = (pred, r) => s.customers.filter((c) => pred(c) && dist(c, me) <= (r || R)).sort((a, b) => dist(a, me) - dist(b, me))[0];
    const thief = near((c) => c.state === 'flee' && c.owed, R * 1.5);
    if (thief) return { kind: 'catch', c: thief, label: '먹튀 잡기!' };
    const sv = near((c) => c.state === 'wait' && me.carry.some((d) => d.tid === c.ticket));
    if (sv) return { kind: 'serve', c: sv, label: '서빙' };
    const od = near((c) => c.state === 'order');
    if (od) return { kind: 'order', c: od, label: '주문 받기' };
    if (SC.inZone(me, 'register')) {
      const pc = s.customers.filter((c) => c.state === 'pay' && c.payArrived).sort((a, b) => a.payAt - b.payAt)[0];
      if (pc) return { kind: 'pay', c: pc, label: '계산' };
    }
    if (SC.inZone(me, 'kitchen')) {
      const t = s.tickets.filter(cookable).sort((a, b) => a.no - b.no)[0];
      if (t && me.carry.length >= B.carryMax) return { kind: 'info', label: '손이 가득! 서빙 먼저' };
      if (t) return { kind: 'cook', t, label: `요리 · ${dishName(t.rid)}` };
    }
    return null;
  }
  function interact(manual) {
    const a = pickAction();
    if (!a) return false;
    if (a.kind === 'info') { if (manual) toast(a.label, 'warn'); return false; }
    const s = G.svc;
    if (a.kind === 'catch') catchThief(a.c);
    else if (a.kind === 'serve') serveDish(a.c);
    else if (a.kind === 'order') { Log.info('ORDER', '주문 받으러 감', { who: a.c.name, left: C.r2(a.c.orderLeft) }); placeOrder(a.c); }
    else if (a.kind === 'pay') checkout(a.c, false);
    else if (a.kind === 'cook') cook(a.t.id);
    ui.ticketSig = '';
    s.me.goal = null; s.me.path = null;
    return true;
  }
  function setGoal(g) { const me = G.svc.me; me.goal = g; me.path = null; me.pathT = 0; }
  // 목표 칸 판정(길찾기용)과 도착 판정
  function goalTest(g) {
    if (g.kind === 'cust') { const c = custOf(g.id); return c ? (x, y) => Math.hypot(x - c.x, y - c.y) <= B.reach * 0.6 : null; }   // 도착 판정(0.85)보다 칸 크기만큼 안쪽
    if (g.kind === 'kitchen' || g.kind === 'register') return SC.zoneTest(g.kind);
    return (x, y) => Math.hypot(x - g.x, y - g.y) <= 6;
  }
  function goalReached(g) {
    const me = G.svc.me;
    if (g.kind === 'cust') { const c = custOf(g.id); return !c || dist(c, me) <= B.reach * 0.85; }
    if (g.kind === 'kitchen') return SC.inZone(me, 'kitchen');
    if (g.kind === 'register') return SC.inZone(me, 'register');
    return Math.hypot(me.x - g.x, me.y - g.y) < 3;
  }
  function moveMe(dt) {
    const s = G.svc, me = s.me;
    me.walking = false;
    if (s.cooking) return;
    let dx = (KEYS.right ? 1 : 0) - (KEYS.left ? 1 : 0), dy = (KEYS.down ? 1 : 0) - (KEYS.up ? 1 : 0);
    if (dx || dy) { me.goal = null; me.path = null; }
    else if (me.goal) {
      const g = me.goal;
      if (goalReached(g)) {
        me.goal = null; me.path = null;
        if (g.kind === 'kitchen' && g.tid) { const t = s.tickets.find((x) => x.id === g.tid); if (t && cookable(t) && me.carry.length < B.carryMax) { cook(t.id); return; } }
        interact();
        return;
      }
      me.pathT -= dt;
      if (!me.path || !me.path.length || me.pathT <= 0) {
        const test = goalTest(g);
        me.path = test ? SC.path(me, test, nTables()) : null;
        me.pathT = 0.6;
        if (!me.path) { Log.warn('MOVE', '갈 수 없는 목표', { goal: g.kind }); me.goal = null; return; }
      }
      const wp = me.path[0];
      if (wp) {
        const d = Math.hypot(wp.x - me.x, wp.y - me.y);
        if (d < 2) me.path.shift(); else { dx = (wp.x - me.x) / d; dy = (wp.y - me.y) / d; }
      } else if (g.kind === 'floor') { const d = Math.hypot(g.x - me.x, g.y - me.y); if (d >= 3) { dx = (g.x - me.x) / d; dy = (g.y - me.y) / d; } }   // 길이 끝났으면 눌렀던 곳까지 마저 걷는다
    }
    if (dx || dy) {
      const l = Math.hypot(dx, dy), step = B.avatarSpeed * dt, x0 = me.x, y0 = me.y;
      SC.step(me, (dx / l) * step, (dy / l) * step, nTables());
      me.moved += Math.hypot(me.x - x0, me.y - y0);
      me.walking = me.x !== x0 || me.y !== y0;
    }
  }
  // 테스트·시뮬레이션용 자동 조종(DBG.bot): 같은 길찾기·같은 행동 규칙으로 직접 서비스를 한다. 서빙 > 먹튀 > 계산 > 급한 주문 > 요리 순
  function botStep() {
    const s = G.svc, me = s.me;
    if (s.cooking || me.goal) return;
    if (interact()) return;
    const sv = s.customers.find((c) => c.state === 'wait' && me.carry.some((d) => d.tid === c.ticket));
    if (sv) { setGoal({ kind: 'cust', id: sv.id }); return; }
    const thief = s.customers.find((c) => c.state === 'flee' && c.owed);
    if (thief) { catchThief(thief); return; }
    if (s.customers.some((c) => c.state === 'pay')) { setGoal({ kind: 'register' }); return; }
    const od = s.customers.filter((c) => c.state === 'order').sort((a, b) => a.orderLeft - b.orderLeft)[0];
    if (od) { setGoal({ kind: 'cust', id: od.id }); return; }
    if (s.tickets.some(cookable) && me.carry.length < B.carryMax) setGoal({ kind: 'kitchen' });
  }

  function tick(dt) {
    const s = G.svc;
    const sdt = dt * (s.cooking ? 0.5 : 1);
    s.t += sdt;
    moveMe(dt);
    if (DBG.bot) botStep();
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
    s.customers.filter((c) => c.state === 'pay').sort((a, b) => a.payAt - b.payAt).forEach((c, i) => { const p = SC.payPos(i); c.tx = p.x; c.ty = p.y; });   // v0.9.0 계산 줄
    s.customers.forEach((c) => updateCustomer(c, sdt));
    s.customers = s.customers.filter((c) => c.state !== 'gone');
    if (s.fever > 0) s.fever = Math.max(0, s.fever - sdt);
    // v0.7.0 알바 레벨: 숙련 minMastery 이상 요리를 sec초에, 확률 perfect로 PERFECT
    const sp = C.staffSpec(G);
    if (sp) {
      if (s.staff && s.t >= s.staff.until) {
        const st = s.staff; s.staff = null;
        const t = s.tickets.find((x) => x.id === st.tid);
        if (t) serve(t, custOf(t.cid), C.cookRounds(G, t.rid).map(() => (C.rand(G) < sp.perfect ? 'P' : 'G')), st.units, true);
      }
      if (!s.staff) {
        const t = s.tickets.find((x) => !x.cooking && !x.staff && !x.ready && C.masteryLv(G, x.rid) >= sp.minMastery && C.servingsPossible(G, C.dishIngs(G, x.rid), x.portions) >= 1);
        if (t) { t.staff = true; s.staff = { tid: t.id, until: s.t + sp.sec, units: consume(t) }; ui.ticketSig = ''; Log.info('COOK', '알바가 조리 시작', { dish: t.rid, lv: C.upLv(G, 'staff'), sec: sp.sec }); }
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
      if (['gone', 'leave', 'eat', 'flee', 'pay'].includes(c.state)) return;
      const t = s.tickets.find((x) => x.cid === c.id);
      if (t && (t.cooking || t.staff || t.ready)) return;   // v0.9.0 만들어 둔 접시는 서빙할 수 있게 둔다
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
    ui.bdQ = []; if ($('#breakdown')) $('#breakdown').hidden = true;   // v0.7.0 남은 영수증 정리
    const ds = G.ds;
    G.lastRev = ds.revenue + ds.tips;   // v0.7.0 내일 의뢰 목표·보상의 기준 (가게 규모를 따라간다)
    const stf = C.staffSpec(G);
    if (stf) { G.gold -= stf.wage; ds.wage = stf.wage; }
    if (G.marketing === 'tasting') {
      const avg = mean(ds.nobleSats), d = ds.nobleSats.length && avg >= 4 ? 0.2 : -0.2;
      favAdd(d > 0 ? 30 : -30, 'tasting'); ds.tasting = { avg: C.r2(avg), d: d > 0 ? '+30' : '-30' };
    }
    if (ds.critic != null && ds.critic >= 4) { G.buffs.criticDays = 3; favAdd(40, 'critic'); G.followers += 100; award('critic'); }
    else {
      if (ds.critic != null && ds.critic < 3) favAdd(-30, 'critic');
      if (G.buffs.criticDays > 0) G.buffs.criticDays--;
    }
    if (G.today.boss) { ds.bossWin = ds.bossServed != null && ds.bossServed >= 4; if (ds.bossWin) award('boss'); }
    // v0.8.0 스테이지 단서 최소 개수: 오늘까지의 목표에 모자라면 밤에 손님들의 뒷이야기로 채워 준다
    const dueBefore = C.clueDue(G), tops = C.clueTopUp(G);
    tops.forEach((cl) => ds.got.clues.push({ ...cl, topup: true }));
    ds.got.topup = tops.length;
    Log.info('CLUE', '스테이지 단서 현황', { stage: C.stageOf(G), day: C.dayInStage(G), have: C.clueSync(G).n, min: C.clueMin(G), dueBefore, topup: tops.length, today: ds.got.clues.length });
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
    Log.info('SETTLE', `${G.day}일째 결산`, { net: G.gold - ds.startGold, revenue: ds.revenue, tips: ds.tips, spent: ds.spent, served: ds.served, lost: ds.lost, priceLeft: ds.priceLeft, soldout: ds.soldout, closed: ds.closeReason || 'time', idleSkipped: C.r2(ds.idleSkipped || 0), clues: ds.clues || 0, thiefLoss: ds.thiefLoss || 0, thiefCaught: ds.thiefCaught || 0, repLv: `${ds.startLv}→${G.repLv}`, favNet: C.r2(ds.favNet || 0), loot: ds.loot || 0, palate: ds.palate || 0, repStart: C.r2(ds.startRep), repEnd: C.r2(G.rep), spoiled: ds.spoiled.map((x) => `${x.id}x${x.qty}`).join(',') || '-' });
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
      if (id === 'meteor') { const sp = C.rollSpecial(G); C.addInv(G, sp.id, 1, sp.q, sp.mut, 0); tm.gift = sp.id; gotItem(sp.id, 1, '유성우'); }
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
      Log.info('TREND', '유행 교체', { ended: tchg.removed.join(','), faded: tchg.faded.join(',') || '-', started: tchg.added.join(','), now: trendsText() });
      toast(`[유행 변경] ${tchg.removed.map((id) => C.trendDef(id).name + (tchg.faded.includes(id) ? '(갑자기 식음)' : '')).join(', ')} 종료 → ${tchg.added.map((id) => C.trendDef(id).name).join(', ')} 시작!`, 'title');
    }
    if ((G.day - 1) % 7 === 0) {
      startWeek();
      // v0.8.0 새 스테이지: 새로 해금되는 재료·유행 개수·단서 목표를 알린다
      const st = C.stageOf(G), fresh = D.INGREDIENTS.filter((i) => i.rar < 5 && C.ingStage(i.id) === st);
      const prevT = C.trendCountFor({ day: G.day - 7 }), nowT = C.trendCountFor(G);
      Log.info('STAGE', `스테이지 ${st} 시작`, { newIngs: fresh.map((i) => i.id).join(',') || '-', trends: `${prevT}→${nowT}`, clueMin: C.clueMin(G), shop: C.shopStock(G).length });
      toast(`[스테이지 ${st}] ${fresh.length ? `새 재료 ${fresh.map((i) => i.name).join(', ')} 해금!` : '새 도전이 시작돼요.'}${nowT > prevT ? ` · 유행이 ${nowT}개로 늘었어요` : ''}`, 'title');
    }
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
      if (ui.panelMode !== 'service') { panel.innerHTML = `${evbarHTML()}<div class="svc-card">${renderService()}</div>`; ui.panelMode = 'service'; ui.ticketSig = ''; }
      updateService();
      return;
    }
    ui.panelMode = G.phase;
    const tb = panel.querySelector('.tab-body'), y = tb ? tb.scrollTop : 0, key = `${ui.tab}/${ui.shopView}`;
    panel.innerHTML = G.phase === 'prep' ? renderPrep() : `<section class="win night-win" role="dialog" aria-label="하루 결산"><div class="win-top"><span class="win-title">오늘의 결산</span><span class="win-gold">${fmt(G.gold)} G</span></div><div class="win-body noside"><div class="win-main"><div class="tab-body">${renderNight()}</div></div></div></section>`;
    const nb = panel.querySelector('.tab-body');
    if (nb && ui.lastWinKey === key) nb.scrollTop = y;
    ui.lastWinKey = key;
  }
  function updateHUD() {
    if (!G) return;
    $('#h-day').textContent = `스테이지 ${C.stageOf(G)} · ${C.dayInStage(G)}일째 (${D.WEEKDAYS[C.weekday(G.day)]})`;
    // v0.3.0: 상단 표시줄은 날짜·시각(장사 중)·금화·평판·빚만 보여 준다
    $('#h-clock').textContent = clockText();
    $('#h-clock').hidden = G.phase !== 'service';
    $('#h-gold').textContent = fmt(G.gold);
    $('#h-rep').textContent = `Lv ${G.repLv} · ★${G.rep.toFixed(1)}`;
    const due = C.loanDue({ ...G, day: Math.ceil(G.day / 7) * 7 });
    const left = 6 - C.weekday(G.day);
    $('#h-loan').textContent = due > 0 ? `${left === 0 ? '오늘 마감' : 'D-' + left} · ${fmt(due)}G${G.loan.strikes ? ' (경고 ' + G.loan.strikes + ')' : ''}` : '빚 없음';
  }

  // v0.3.0: 알림은 오늘 장사에 실제로 영향을 주는 것만. v0.7.0: 한 줄짜리 작은 칩으로 줄이고(탭이 화면 아래로 밀려나던 문제), 어제 반응 띠는 메뉴판 탭으로 옮김
  // v0.11.0 이벤트·유행은 아이콘 + 배율로 (자세한 설명은 마우스를 올리면)
  const EV_ICON = { merchant: '🧳', festival: '🎊', krakenflood: '🦑', meteor: '☄️', goblin: '🤑', critic: '🧙' };
  const evChip = (icon, mult, cls, tip) => `<span class="evi ${cls || ''}" title="${esc(tip)}" tabindex="0"><span class="em">${icon}</span>${mult ? `<b>×${mult}</b>` : ''}</span>`;
  function evbarHTML() {
    if (!G) return '';
    const out = [];
    const ob = B.openingBuff[G.day - 1];
    if (ob) out.push(evChip('🎉', ob, 'good', `신장개업 손님 ×${ob} (${B.openingBuff.length - G.day + 1}일 남음)`));
    if (G.today.eventId) {
      const e = D.EVENTS.find((x) => x.id === G.today.eventId), m = (e.text.match(/×\s*([\d.]+)/) || [])[1] || (e.priceCat ? Object.values(e.priceCat)[0] : '');
      out.push(evChip(EV_ICON[e.id] || '❗', m, e.type === 'good' ? 'good' : e.type === 'bad' ? 'bad' : '', `${e.title}: ${e.text}`));
    }
    if (G.today.boss) { const b = D.BOSSES.find((x) => x.id === G.today.boss); out.push(evChip('👑', '', 'boss', `보스 · ${b.name}: ${b.rule}`)); }
    if (G.buffs.criticDays > 0) out.push(evChip('🧙', 1.6, 'good', `마도사의 극찬: 손님 ×1.6 · ${G.buffs.criticDays}일 남음`));
    C.activeTrends(G).forEach((t) => {
      const d = t.def, icon = d.kind === 'ing' ? S.img(S.ing(d.ing), 22) : `<span class="em">${d.kind === 'taste' ? TASTE_ICON[d.taste] : PLACE_ICON[d.place]}</span>`;
      out.push(`<span class="evi" title="${esc(`유행 · ${d.name}: ${d.label} (${t.phase.name})`)}" tabindex="0">${icon}<b>×${t.phase.mult}</b></span>`);
    });
    return out.length ? `<div class="evbar">${out.join('')}</div>` : '';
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
    const bowls = Math.round(vc.n * C.avgPortions(G));   // v0.7.0 일행 손님까지 센 예상 그릇 수
    const low = serv < bowls * 0.8;
    return `<span class="sum"><span class="chip-i" title="예상 손님">손님 <b>${vc.n}</b>팀</span><span class="chip-i${low ? ' neg' : ''}" title="만들 수 있는 그릇 수 / 예상 그릇 수">그릇 <b>${serv}</b>/${bowls}</span>${low ? '<em class="neg">재료 부족</em>' : ''}${G.marketing !== 'none' ? `<span class="chip-i">${C.MKT[G.marketing].name}</span>` : ''}</span>`;
  }
  // v0.3.0: 탭은 필요해질 때 보인다. v0.7.0: 파밍(뽑기)·상점(식료품·희귀·판매)을 나누고 희귀 상점은 상점 안으로. 2일째부터 강화·가게·도감
  const WIN_TABS = [['bag', '창고', '🎒'], ['shop', '상점', '🛒'], ['menu', '메뉴', '📋'], ['recipes', '레시피', '📖'], ['research', '연구', '🧪'], ['codex', '도감', '📚']];
  function renderPrep() {
    if (!WIN_TABS.some((t) => t[0] === ui.tab)) ui.tab = 'bag';
    return evbarHTML() + chestBtnHTML() + (ui.editMode ? editBarHTML() : '') + (ui.win && !ui.editMode ? winHTML() : '') + dockHTML();
  }
  function dockHTML() {
    const b = WIN_TABS.map(([id, n, em]) => `<button class="dock-btn${ui.win && ui.tab === id ? ' on' : ''}" type="button" data-act="tab" data-id="${id}" aria-label="${n}"><span class="em">${em}</span><small>${n}</small></button>`).join('');
    return `<div class="dock">${b}<button class="dock-btn${ui.editMode ? ' on' : ''}" type="button" data-act="editToggle" aria-label="식당 배치 바꾸기"><span class="em">🪑</span><small>배치</small></button><div class="dock-sum">${startSummary()}</div><button class="btn go dock-go" type="button" data-act="startService">장사 시작 ▶</button></div>`;
  }
  function winHTML() {
    const t = { bag: tabBag, shop: tabShop, menu: tabMenu, recipes: tabRecipes, research: tabResearch, codex: tabCodex }[ui.tab](), o = typeof t === 'string' ? { html: t } : t;
    const name = WIN_TABS.find((x) => x[0] === ui.tab)[1];
    const tabs = WIN_TABS.map(([id, n, em]) => `<button class="win-tab${ui.tab === id ? ' on' : ''}" type="button" data-act="tab" data-id="${id}" title="${n}" aria-label="${n}">${em}</button>`).join('');
    return `<section class="win" role="dialog" aria-label="${name}"><div class="win-top"><span class="win-title">${name}</span>${tabs}<span class="win-gold">${fmt(G.gold)} G</span><button class="win-x" type="button" data-act="winClose" aria-label="닫기">✕</button></div>` +
      `<div class="win-body${o.side ? '' : ' noside'}">${o.side ? `<nav class="win-side">${o.side}</nav>` : ''}<div class="win-main"><div class="tab-body">${o.html}</div>${o.detail || ''}</div></div></section>`;
  }
  // 보물상자(뽑기) 위에 겹치는 투명 버튼: 눌러서 한 번에 뽑기. 위치는 가구 배치를 따른다
  function chestBtnHTML() {
    if (ui.editMode || !SC.D || !SC.D.chest) return '';
    const r = SC.D.chest, left = C.PLACE_KEYS.reduce((a, pl) => a + C.farmDrawsLeft(G, pl), 0), pc = (v, t) => (v / t * 100).toFixed(2);
    return `<button class="chest-btn${left > 0 ? ' ready' : ''}" type="button" data-act="farmDrawAll" aria-label="보물상자: 오늘의 뽑기" style="left:${pc(r.x1, 256)}%;top:${pc(r.y1, 144)}%;width:${pc(r.x2 - r.x1, 256)}%;height:${pc(r.y2 - r.y1, 144)}%"></button>`;
  }
  // ── 창고: 재료·아이템을 분류해서 본다. 칸마다 등급(오른쪽 위 숫자)과 맛(왼쪽 위 색 점)이 보인다 ──
  const BAG_CATS = [['all', '전체', '🎒'], ['farm', '밭', '🌾'], ['ranch', '목장', '🐄'], ['sea', '바다', '🌊'], ['item', '아이템', '🏺']];
  function tabBag() {
    const cat = ui.bagCat;
    const side = BAG_CATS.map(([id, n, em]) => `<button class="side-btn${cat === id ? ' on' : ''}" type="button" data-act="bagCat" data-id="${id}"><span class="em">${em}</span><span>${n}</span></button>`).join('');
    let cells, detail = '';
    if (cat === 'item') {
      cells = G.relics.map((id, i) => `<button class="wslot${ui.bagSel === i ? ' sel' : ''}" type="button" data-act="bagSel" data-i="${i}" title="${esc(C.RELIC[id].name)}">${S.img(S.icon('orb'), 40)}</button>`).join('');
      const r = C.RELIC[G.relics[ui.bagSel]];
      if (r) detail = `<div class="win-detail">${S.img(S.icon('orb'), 44)}<div class="dt"><b>${esc(r.name)}</b><small>${esc(r.desc)}</small></div><button class="btn sm ghost" type="button" data-act="sellRelic" data-id="${r.id}">팔기 +${Math.floor(r.cost / 2)}G</button></div>`;
      if (!cells) cells = '<p class="muted">아이템이 없어요. 상점의 [홍보·비기]에서 살 수 있어요.</p>';
    } else {
      const lots = G.inv.map((l, i) => ({ l, i })).filter(({ l }) => cat === 'all' || ING[l.id].place === cat).sort((a, b) => ING[b.l.id].rar - ING[a.l.id].rar || a.l.id.localeCompare(b.l.id) || a.l.fresh - b.l.fresh);
      cells = lots.map(({ l, i }) => `<button class="wslot${ui.bagSel === i ? ' sel' : ''}" type="button" data-act="bagSel" data-i="${i}">${ingSlot(l.id, { qty: l.qty, q: l.q > 2 ? l.q : 0, golden: !!l.mut, fresh: ING[l.id].shelf >= 99 ? 99 : l.fresh })}</button>`).join('') || '<p class="muted">비어 있어요. 식당의 보물상자를 눌러 재료를 받아요.</p>';
      const l = G.inv[ui.bagSel];
      if (l && lots.some((x) => x.i === ui.bagSel)) {
        const it = ING[l.id], src = C.ingSources(G, l.id);
        detail = `<div class="win-detail">${ingSlot(l.id, { size: 44, qty: l.qty, golden: !!l.mut })}<div class="dt"><b>${esc(it.name)}</b> ${tierBadge(it.rar)} ${traitChips(l.id)}` +
          `<small>${l.q > 2 ? `품질 ${'★'.repeat(l.q)} · ` : ''}${it.shelf >= 99 ? '안 상함' : `D-${Math.ceil(l.fresh)}에 상함`} · 팔면 ${fmt(C.sellPrice(G, l.id, l.q, l.mut))}G</small><small>${src.lines.filter((x) => x.ok).map((x) => esc(x.text)).join(' · ') || '지금은 구할 곳이 없어요'}</small></div>` +
          `<button class="btn sm ghost" type="button" data-act="goSell">팔러 가기</button></div>`;
      }
    }
    const legend = `<div class="win-legend">${Object.entries(D.TASTES).map(([k, n]) => `<span><i class="td-${k}" style="display:inline-block"></i> ${n}</span>`).join('')}<span>오른쪽 위 숫자 = 등급(1이 가장 귀함)</span></div>`;
    return { side, html: `<div class="win-grid">${cells}</div>${legend}`, detail };
  }
  // ── 상점: 돈이 드는 건 전부 여기서 ──
  const SHOP_VIEWS = [['grocery', '재료', '🥕'], ['rare', '희귀 재료', '💎'], ['set', '레시피 세트', '🍱'], ['tech', '조리법', '🔪'], ['enhance', '요리 강화', '⭐'], ['furniture', '가구', '🪑'], ['upgrade', '가게 확장', '🏠'], ['promo', '홍보·비기', '📣'], ['sell', '판매', '💰']];
  const FURN_ICON = { tableVip: '👑', plant: '🪴', lamp: '💡', barrel: '🍷', rug: '🟥' };
  const UP_ICON = { tables: '🪑', menu: '📋', sign: '🪧', decor: '🖼️', stove: '🔥', fridge: '🧊', staff: '🧑‍🍳', farm: '🌾', ranch: '🐄', sea: '🎣' };
  function tabShop() {
    if (!SHOP_VIEWS.some((v) => v[0] === ui.shopView)) ui.shopView = 'grocery';
    const side = SHOP_VIEWS.map(([v, n, em]) => `<button class="side-btn${ui.shopView === v ? ' on' : ''}" type="button" data-act="shopView" data-v="${v}"><span class="em">${em}</span><span>${v === 'rare' && !C.rareOpen(G) ? n + ' 🔒' : n}</span></button>`).join('');
    const body = { grocery: groceryView, rare: rareView, set: () => setsHTML(true), tech: techView, enhance: tabEnhance, furniture: furnitureView, upgrade: () => storeParts().upgrade, promo: () => storeParts().promo, sell: sellView }[ui.shopView]();
    return { side, html: body };
  }
  // 특수 효과 가구: 사서 바로 식당에 놓는다 (배치 모드)
  function furnitureView() {
    const cards = LT.DECOR.map((k) => {
      const t = LT.TYPES[k], own = G.layout.items.filter((i) => i.type === k).length;
      return `<div class="furn"><span class="em">${FURN_ICON[k]}</span><div><b>${t.name}</b> <small>${t.w}×${t.h}${own ? ` · 보유 ${own}` : ''}</small><small>${t.desc}</small></div><button class="btn sm go" type="button" data-act="layoutBuy" data-type="${k}" ${G.gold < t.cost ? 'disabled' : ''}>${fmt(t.cost)}G · 사서 놓기</button></div>`;
    }).join('');
    return `<div class="furn-grid">${cards}</div><small class="muted">효과는 곁 좌석 손님에게만 닿고, 인내심 ×1.4 · 팁 ×1.5까지만 쌓여요.</small>`;
  }
  function priceArrow(cur, base) {
    const d = cur - base;
    if (Math.abs(d) < Math.max(1, base * 0.04)) return '';
    return d > 0 ? `<i class="up">▲${Math.round((d / base) * 100)}%</i>` : `<i class="down">▼${Math.round((-d / base) * 100)}%</i>`;
  }
  // 접히는 칸: 다시 그려도 열림 상태를 기억한다 (ui.open[key])
  const fold = (key, title, inner, defOpen) => `<details class="fold" data-open-key="${key}"${(ui.open[key] ?? defOpen) ? ' open' : ''}><summary>${title}</summary>${inner}</details>`;
  // ── v0.7.0 상점 탭: 식료품(10~6등급, 평판 레벨이 연 등급까지 수량 무제한) · 희귀(5~1등급, 평판 Lv4부터) · 판매 ──
  function demandNote() {
    return '';   // v0.9.0 시세 설명 삭제
  }
  function shopRow(it, extra) {
    const unit = C.shopPrice(G, it.id), dm = C.demandMult(G, it);
    return `<div class="card item"><button class="slot-btn" type="button" data-act="ingInfo" data-id="${it.id}">${ingSlot(it.id)}</button>` +
      `<div class="item-txt"><b>${tierBadge(it.rar)} ${esc(it.name)}</b>${traitChips(it.id)}<small>보유 ${C.invCount(G, it.id)}${extra || ''}${dm > 1 ? ` · <b class="hot-line">수요 ×${dm}</b>` : ''}</small>` +
      `<span class="price">${ic('coin')}${fmt(unit)}G ${priceArrow(unit, Math.round(it.price * D.QUALITY_PRICE[B.shopQ]))}</span></div>` +
      `<div class="item-buy"><button class="btn sm" type="button" data-act="buyShop" data-id="${it.id}" data-n="1">+1</button><button class="btn sm" type="button" data-act="buyShop" data-id="${it.id}" data-n="5">+5</button><button class="btn sm" type="button" data-act="buyShop" data-id="${it.id}" data-n="10">+10</button></div></div>`;
  }
  function groceryView() {
    const vc = C.visitorCount(G);
    const plan = C.stockPlan(G, G.menu, vc.n);
    let total = 0, notSold = 0;
    const needCards = plan.lines.map((l) => {
      const it = ING[l.id];
      if (!C.inShop(G, l.id)) { if (l.buy) notSold++; return `<div class="card item"><span class="slot-btn">${ingSlot(l.id)}</span><div class="item-txt"><b>${tierBadge(it.rar)} ${esc(it.name)}</b><small>보유 ${l.have} / 필요 ${l.need}</small><span class="price"><span class="muted">${l.buy ? (it.rar >= 5 ? '희귀 상점·파밍 대박에서 구해요' : `평판 Lv ${D.REP_LEVELS.find((r) => r.shopRar >= it.rar).lv}부터 상점에 들어와요 (파밍으로 구할 수 있어요)`) : '충분'}</span></span></div></div>`; }
      total += C.shopPrice(G, l.id) * l.buy;
      return shopRow(it, ` / 필요 ${l.need}${l.buy ? ` · <b class="neg">${l.buy}개 부족</b>` : ' · 충분'}`);
    }).join('');
    const needHTML = `<div class="need-box"><div class="row-h"><h3>오늘 메뉴에 필요한 재료</h3><small class="muted">예상 손님 ${vc.n}팀(일행 포함 약 ${Math.round(vc.n * C.avgPortions(G))}그릇) · 요리마다 ${plan.perDish}그릇 기준</small></div>` +
      `<div class="grid items">${needCards || '<p class="muted">메뉴판에 요리를 올리면 필요한 재료가 여기에 나와요.</p>'}</div>` +
      `<button class="btn go buy-need" type="button" data-act="buyNeeded" ${total ? '' : 'disabled'}>${total ? `필요한 만큼 사기 · ${fmt(total)}G` : notSold ? '상점에서 살 수 있는 건 충분해요' : '재료 충분 ✓'}</button></div>`;
    const stock = C.shopStock(G);
    const byPlace = C.PLACE_KEYS.map((pl) => fold(`shop-${pl}`, `<span class="place pl-${pl}">${D.PLACES[pl]}</span> <small class="muted">${stock.filter((i) => i.place === pl).length}종</small>`, `<div class="grid items">${stock.filter((i) => i.place === pl).map((i) => shopRow(i)).join('')}</div>`, false)).join('');
    const nextLv = D.REP_LEVELS.find((r) => r.shopRar > C.shopRarMax(G));
    return needHTML + (nextLv ? `<p class="lockline">평판 Lv ${nextLv.lv} → ${D.RARITY[nextLv.shopRar].name}까지 판매</p>` : '') + byPlace + demandNote();
  }
  // ── v0.8.0 레시피 세트: 아는 레시피 한 접시에 드는 재료를 n인분씩 한꺼번에 산다 ──
  function setsHTML(raw) {
    const rids = Object.keys(G.known).filter((rid) => { try { return C.dishIngs(G, rid).length; } catch (e) { return false; } });
    if (!rids.length) return raw ? '<p class="muted">아는 레시피가 없어요.</p>' : '';
    const rows = rids.map((rid) => {
      const p5 = C.setPlan(G, rid, 5);
      const btn = (n) => { const p = C.setPlan(G, rid, n); return `<button class="btn sm" type="button" data-act="buySet" data-rid="${rid}" data-n="${n}" ${p.ok && G.gold >= p.total ? '' : 'disabled'}>${n}인분 ${p.ok ? fmt(p.total) + 'G' : '불가'}</button>`; };
      return `<li>${S.img(S.dish(rid), 28)}<span class="set-name"><b>${esc(dishName(rid))}</b><small class="muted">${recText(rid)}</small>${p5.ok ? '' : `<small class="neg">상점에 없는 재료: ${p5.missing.map((id) => esc(ING[id].name)).join(', ')} (파밍·희귀 상점에서 구해요)</small>`}</span><span class="set-btns">${btn(5)}${btn(10)}${btn(20)}</span></li>`;
    }).join('');
    return raw ? `<ul class="sets">${rows}</ul>` : fold('shop-sets', '레시피 세트 구매', `<ul class="sets">${rows}</ul>`, false);
  }
  A.buySet = (d) => {
    const n = Math.max(1, +d.n || 5), plan = C.setPlan(G, d.rid, n);
    if (!plan.ok) { toast(`상점에 없는 재료가 있어요: ${plan.missing.map((id) => ING[id].name).join(', ')}`, 'warn'); return; }
    if (!pay(plan.total, 'spent')) return;
    plan.lines.forEach((l) => C.addInv(G, l.id, l.qty, B.shopQ, null, l.price));
    AU.sfx.buy();
    toast(`${dishName(d.rid)} ${n}인분 재료를 샀어요. (-${fmt(plan.total)}G)`);
    Log.info('MARKET', '레시피 세트 구입', { rid: d.rid, servings: n, lines: plan.lines.map((l) => `${l.id}x${l.qty}@${l.price}`).join(','), total: plan.total, gold: G.gold });
    render();
  };
  // ── v0.8.0 조리법 상점: 새 조리법 구매·강화 ──
  function techView() {
    const diffText = (t, lv) => { const a = D.techParams(t, lv); const T = D.TECH[t]; return T.game === 'timing' ? `속도 ×${a.speed.toFixed(2)} · 판정 ×${a.zone.toFixed(2)}${a.stops > 1 ? ` · ${a.stops}번 멈춤` : ''}` : T.game === 'rhythm' ? `조각 ${Math.round(a.notes)}개 · 속도 ×${a.speed.toFixed(2)} · 판정 ×${a.zone.toFixed(2)}` : T.game === 'hold' ? `유지 ${a.need.toFixed(1)}초 · 제한 ${a.limit.toFixed(1)}초 · 판정 ×${a.zone.toFixed(2)}` : T.game === 'mash' ? `${Math.round(a.taps)}번 · ${a.time.toFixed(1)}초` : `룬 ${Math.round(a.len)}개 · ${a.time.toFixed(1)}초`; };
    const cards = D.TECH_ORDER.map((t) => {
      const T = D.TECH[t], inf = C.techInfo(G, t), uses = D.RECIPES.filter((r) => r.techs.includes(t) && G.known[r.id]).length;
      let act, status;
      if (!inf.owned) { status = `<span class="neg">없음</span> · 평판 Lv${inf.rep}부터`; act = `<button class="btn go" type="button" data-act="buyTech" data-id="${t}" ${inf.can ? '' : 'disabled'}>${inf.locked ? `평판 Lv${inf.rep} 필요` : `${fmt(inf.price)}G 구매`}</button>`; }
      else if (inf.max) { status = `<b>LV${inf.lv}</b> (최대)`; act = ''; }
      else { status = `<b>LV${inf.lv}</b>`; act = `<button class="btn" type="button" data-act="enhanceTech" data-id="${t}" ${inf.can ? '' : 'disabled'}>${inf.locked ? `평판 Lv${inf.rep} 필요` : `LV${inf.lv + 1} 강화 ${fmt(inf.cost)}G`}</button>`; }
      const next = inf.owned && !inf.max ? `<small class="muted">LV${inf.lv + 1}: ${diffText(t, inf.lv + 1)} · 이 조리법 요리 평균가 +${Math.round(B.tech.priceLv * 100)}%</small>` : '';
      return `<div class="card tech-card${inf.owned ? '' : ' locked'}"><div class="tc-head"><span class="techi${inf.owned ? '' : ' off'}">${TECH_ICON[t]}${inf.owned ? `<i>${inf.lv}</i>` : ''}</span><b>${esc(T.name)}</b> ${status}</div><p class="muted">${esc(T.desc)}</p><small>지금 난이도: ${diffText(t, Math.max(1, inf.lv))}${uses ? ` · 내가 아는 요리 ${uses}개` : ''}</small>${next}<div class="row">${act}</div></div>`;
    }).join('');
    return `<div class="grid tech-grid">${cards}</div>`;
  }
  A.buyTech = (d) => {
    const inf = C.techInfo(G, d.id);
    const r = C.buyTech(G, d.id);
    if (r.error) { toast(r.error === 'rep' ? `평판 Lv ${inf.rep}이 필요해요.` : r.error === 'gold' ? `돈이 부족해요. (${fmt(inf.price)}G 필요)` : '이미 가지고 있어요.', 'warn'); AU.sfx.miss(); return; }
    G.ds.shop += inf.price;
    AU.sfx.discover();
    toast(`[조리법] ${D.TECH[d.id].name}을(를) 배웠어요! 이제 [연구]에서 재료와 함께 조합할 수 있어요. (-${fmt(inf.price)}G)`, 'title');
    Log.info('TECH', '조리법 구매', { id: d.id, price: inf.price, rep: G.repLv, gold: G.gold, owned: C.ownedTechs(G).join('+') });
    render();
  };
  A.enhanceTech = (d) => {
    const inf = C.techInfo(G, d.id);
    const r = C.enhanceTech(G, d.id);
    if (r.error) { toast(r.error === 'rep' ? `평판 Lv ${inf.rep}이 필요해요.` : r.error === 'gold' ? `돈이 부족해요. (${fmt(inf.cost)}G 필요)` : '더 강화할 수 없어요.', 'warn'); AU.sfx.miss(); return; }
    G.ds.enhance += inf.cost;
    AU.sfx.discover();
    const a = D.techParams(d.id, 1), b = D.techParams(d.id, r.lv);
    toast(`[조리법 강화] ${D.TECH[d.id].name} LV${r.lv}! 미니게임이 더 어려워지고 요리가 더 비싸게 팔려요. (-${fmt(inf.cost)}G)`, 'title');
    Log.info('TECH', '조리법 강화', { id: d.id, lv: r.lv, cost: inf.cost, zone: `${C.r2(a.zone)}→${C.r2(b.zone)}`, priceBonus: `${Math.round(B.tech.priceLv * (r.lv - 1) * 100)}%`, gold: G.gold });
    render();
  };
  function rareView() {
    const m = G.market, open = C.rareOpen(G);
    const list = m.rare.items.map((s, i) => ({ s, i })).filter(({ s }) => open || s.merchant);
    const items = list.map(({ s, i }) => {
      const it = ING[s.id], dm = C.demandMult(G, it);
      return `<div class="card item special rar-b-${it.rar}${s.mut ? ' golden' : ''}"><button class="slot-btn" type="button" data-act="ingInfo" data-id="${s.id}">${ingSlot(s.id, { q: s.q, golden: !!s.mut })}</button>` +
        `<div class="item-txt"><b>${s.mut ? '황금 ' : ''}${esc(it.name)}</b>${traitChips(s.id)}<small>${tierBadge(it.rar)}${s.merchant ? ' · 떠돌이 상인 반값' : ''}${dm > 1 ? ` · <b class="hot-line">수요 ×${dm}</b>` : ''}</small>` +
        `<span class="price">${ic('coin')}${fmt(s.price)}G · 남은 ${s.qty}개</span></div>` +
        `<div class="item-buy"><button class="btn sm" type="button" data-act="buySpecial" data-i="${i}" ${s.qty <= 0 ? 'disabled' : ''}>${s.qty <= 0 ? '품절' : '사기'}</button></div></div>`;
    }).join('');
    if (!open) return `<p class="lockline">평판 Lv ${D.REP_LEVELS.find((r) => r.rare).lv}에 열려요</p>${items ? `<div class="grid items">${items}</div>` : ''}`;
    return demandNote() + `<div class="row-h"><h3>희귀 상점 <small class="muted">5~1등급 · 품질(★) 무작위</small></h3><small class="muted">매일 아침 새로 진열</small></div><div class="grid items">${items}</div>`;
  }
  function sellView() {
    const lots = G.inv.map((l, i) => ({ l, i })).sort((a, b) => ING[b.l.id].rar - ING[a.l.id].rar);
    const sell = lots.map(({ l, i }) => {
      const it = ING[l.id], unit = C.sellPrice(G, l.id, l.q, l.mut), dm = C.demandMult(G, it);
      return `<div class="card item"><button class="slot-btn" type="button" data-act="ingInfo" data-id="${l.id}">${ingSlot(l.id, { qty: l.qty, q: l.q > 2 ? l.q : 0, golden: !!l.mut })}</button>` +
        `<div class="item-txt"><b>${tierBadge(it.rar)} ${esc(it.name)}</b><small>${D.PLACES[it.place]} · 보유 ${l.qty}개${dm !== 1 ? ` · 수요 <b class="${dm > 1 ? 'pos' : 'muted'}">×${dm}</b>` : ''}</small><span class="price">${ic('coin')}개당 ${fmt(unit)}G</span></div>` +
        `<div class="item-buy"><button class="btn sm" type="button" data-act="sellIng" data-i="${i}" data-n="1">1개 팔기</button><button class="btn sm ghost" type="button" data-act="sellIng" data-i="${i}" data-n="999">전부 ${fmt(unit * l.qty)}G</button></div></div>`;
    }).join('') || '<p class="muted">창고가 비어 있어요.</p>';
    return demandNote() + `<div class="grid items">${sell}</div>`;
  }
  function comboBadges(ids, rid) {
    const info = C.detectCombos(ids);
    const parts = info.combos.map((c) => `<span class="badge c-${c}">${D.COMBOS[c].name}${''} ×${D.COMBOS[c].mult}</span>`);
    info.good.forEach(([a, b]) => parts.push(`<span class="badge good">♥ ${esc(ING[a].name.split(' ').pop())}+${esc(ING[b].name.split(' ').pop())}</span>`));
    info.bad.forEach(([a, b]) => parts.push(`<span class="badge bad">✕ ${esc(ING[a].name.split(' ').pop())}+${esc(ING[b].name.split(' ').pop())}</span>`));
    if (rid && C.trendMult(G, rid) > 1) parts.push(`<span class="badge trend">유행 ×${C.trendMult(G, rid)}</span>`);
    return parts.join('') || '<span class="muted">족보 없음</span>';
  }
  // v0.6.0 가격 정보: 평균가(적정가) 대비 위치와 호감도 영향 (싸면 호감도 ↑, 비싸면 ↓)
  function priceInfo(m) {
    const cost = C.dishCost(G, m.rid), fair = C.fairPrice(G, m.rid);
    const r = m.price / fair;
    const lvl = r < 0.7 ? ['아주 싼 편 · 호감도 크게 ↑', 'pos'] : r < 0.95 ? ['싼 편 · 호감도 ↑', 'pos'] : r <= 1.05 ? ['평균', ''] : r <= 1.25 ? ['비싼 편 · 호감도 ↓', 'neg'] : ['아주 비쌈 · 호감도 크게 ↓', 'neg'];
    const w = C.priceWarnings(m.price, cost, fair);
    return `<span>재료비 <b>${cost}G</b></span><span>한 그릇 이익 <b class="${m.price - cost < 0 ? 'neg' : ''}">${m.price - cost >= 0 ? '+' : ''}${m.price - cost}G</b></span>` +
      `<span>평균가 ${fair}G 대비 <b class="${lvl[1]}">${lvl[0]}</b></span>` + (w.length ? `<span class="warn">${w.join(' · ')}</span>` : '');
  }
  // 이 가격·숙련·시너지로 보통 손님(규모 1인, 평범한 조리)이 보일 반응 확률 막대
  // v0.9.0 예상 반응 5단계를 숫자(%)로 항상 보여 준다. 평범한 조리·평범한 손님 기준
  function reactProbs(rid, price) {
    const fair = C.fairPrice(G, rid), inMenu = G.menu.some((m) => m.rid === rid), syns = inMenu ? C.dishSynergies(G, G.menu, rid) : [];
    const nr = C.isNonRecipe(G, rid);
    const score = C.satisfaction({ cookMult: 1, qualMult: 1, goodCombos: 0, priceRel: price / fair, patienceLeft: 1, mastery: C.masteryLv(G, rid), synergyCount: syns.length, extraCount: C.extraCount(G, rid), nonRecipe: nr, flairScore: nr ? C.nrScore(G, rid) : undefined });
    return { p: C.reactionProbs(score), score };
  }
  function reactHTML(rid, price) {
    const { p, score } = reactProbs(rid, price);
    const pc = p.map((x) => Math.round(x * 100));
    return `<div class="rx" title="평범한 조리 기준 예상 반응 (점수 ${score.toFixed(1)})">${pc.map((x, k) => `<span class="rx-i${x === Math.max(...pc) ? ' top' : ''}" style="--c:${D.REACTIONS[k].color}"><b>${x}%</b><em>${D.REACTIONS[k].name}</em></span>`).join('')}</div>`;
  }
  const reactBars = (m) => reactHTML(m.rid, m.price);
  // 레시피 재료 문구. 변형 레시피는 레시피에 없는 재료를 따로 표시한다
  function recText(rid) {
    const r = C.recOf(G, rid);
    const nm = (id) => `<span class="ing-n" data-ing="${id}">${esc(ING[id].name)}</span>${r.extras && r.extras.includes(id) ? '<b class="neg">*</b>' : ''}`;
    // v0.8.0 '재료 + 굽기 LV2 + 썰기 LV1'
    return r.ings.map(nm).join(' + ') + (r.techs && r.techs.length ? ' + ' + C.sortTechs(r.techs).map((t) => `<span class="techchip">${TECH_ICON[t] || ''} ${esc(C.techText(G, [t]))}</span>`).join(' + ') : '');
  }
  function menuCard(m, i) {
    const rec = C.recOf(G, m.rid), k = G.known[m.rid];
    const ids = C.dishIngs(G, m.rid);
    const cost = C.dishCost(G, m.rid), fair = C.fairPrice(G, m.rid);
    const [lo, hi] = C.priceBounds(G, m.rid);   // v0.6.0 평균가의 50%~150%
    const syns = C.dishSynergies(G, G.menu, m.rid);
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
      (rec.nonrecipe ? refineHTML(m.rid) : '') +
      (syns.length ? `<p class="syn-line">${syns.map((x) => `<span class="badge syn">시너지 · ${esc(x.def.name)} +${x.def.fav}</span>`).join('')}</p>` : '') +
      ((rec.variant || rec.nonrecipe) ? `<div class="rename"><input id="rename-${i}" maxlength="16" value="${esc(k.name)}" aria-label="요리 이름"><button class="btn sm" type="button" data-act="rename" data-i="${i}" data-rid="${m.rid}">이름 바꾸기</button>${rec.nonrecipe ? '<small class="muted">논레시피 요리는 이름을 지어 줄 수 있어요.</small>' : ''}</div>` : '') +
      `<p class="muted">${tierBadge(C.recTier(m.rid, G))} · 품질 <span class="grade g-${k.grade}">${k.grade}</span>${k.patent > 0 ? ` · 특허 ${k.patent}일(적정가 ×${B.patentMult})` : ''} · 숙련 <b>Lv ${lv}</b>/${B.masteryMax} (강화 탭) · ${k.cooked}그릇 · 조리 미니게임 ${C.cookRounds(G, m.rid).length}판</p>` +
      `<div class="menu-foot"><button class="btn sm${G.special === m.rid ? ' on' : ''}" type="button" data-act="special" data-rid="${m.rid}" aria-pressed="${G.special === m.rid}">오늘의 특선</button>` +
      `<button class="btn sm ghost" type="button" data-act="priceFair" data-i="${i}">평균가 ${fair}G로</button></div>`;
    return `<article class="card menu" id="menu-${i}">` +
      `<div class="menu-top">${S.img(S.dish(m.rid), 52)}<div class="menu-title"><b>${esc(k.name)}</b>` +
      `<small>${ids.map((id) => `<span class="ing-n" data-ing="${id}">${esc(ING[id].name)}</span> <b class="${C.invCount(G, id) < 1 ? 'neg' : ''}">${C.invCount(G, id)}</b>`).join(' + ')}${rec.techs ? ' + ' + C.sortTechs(rec.techs).map((t) => `<span class="techchip">${TECH_ICON[t] || ''} ${esc(C.techText(G, [t]))}</span>`).join(' + ') : ''}</small></div>` +
      `<span class="serv">${C.servingsPossible(G, ids)}그릇</span><button class="btn sm ghost" type="button" data-act="menuRemove" data-i="${i}">빼기</button></div>` +
      `<div class="menu-tags">${typeTag(m.rid)}${tierBadge(C.recTier(m.rid, G))}${rec.nonrecipe ? `<span class="badge">논레시피</span><span class="badge flair fl-${C.flairOf(G, m.rid)}" title="${esc(D.FLAIR[C.flairOf(G, m.rid)].desc)}">${D.FLAIR[C.flairOf(G, m.rid)].name}</span>` : rec.variant ? '<span class="badge bad">변형</span>' : ''}</div>` +
      yday +
      `<div class="price-row"><label for="price-${i}" class="sr">${esc(k.name)} 가격</label><input type="range" id="price-${i}" data-act="menuPrice" data-i="${i}" min="${lo}" max="${hi}" step="1" value="${Math.min(hi, Math.max(lo, m.price))}">` +
      `<input type="number" id="pricen-${i}" data-act="menuPrice" data-i="${i}" min="${lo}" max="${hi}" value="${m.price}" aria-label="${esc(k.name)} 가격 입력"><span>G</span></div>` +
      `<div class="price-info">${priceInfo(m)}</div><div class="react">${reactBars(m)}</div>` +
      fold(`more-${m.rid}`, '더 보기 <small class="muted">족보·특선·품질</small>', more, nEx > 0) +
      `</article>`;
  }
  // v0.8.0 논레시피 개성 설명 + [개량]
  function refineHTML(rid) {
    const inf = C.refineInfo(G, rid), c = G.custom[rid], f = C.flairOf(G, rid);
    if (!inf) return '';
    const o = inf.odds;
    return `<div class="flair-box fl-${f}"><p><b>${D.FLAIR[f].name}</b> — ${esc(D.FLAIR[f].desc)}</p>` +
      `<p class="muted">[개량]: 재료 1개씩 + ${fmt(inf.gold)}G로 다시 굴려요 (이번엔 대히트 ${Math.round(o.hit * 100)}% · 실패작 ${Math.round(o.flop * 100)}% · 할 때마다 대히트 확률이 쌓여요${c.refines ? ` · ${c.refines}번 개량함` : ''}). 취향 저격: 손님이 좋아하는 종류의 재료가 들어 있으면 반응 점수 +${B.nr.likeEach}씩(최대 +${B.nr.likeMax}).</p>` +
      `<button class="btn sm" type="button" data-act="refine" data-rid="${rid}" ${inf.can ? '' : 'disabled'}>[개량] ${fmt(inf.gold)}G${inf.missing.length ? ` · 재료 부족: ${inf.missing.map((id) => esc(ING[id].name)).join(', ')}` : ''}</button></div>`;
  }
  A.refine = (d) => {
    const before = C.fairPrice(G, d.rid);
    const r = C.refine(G, d.rid);
    if (r.error) { toast(r.error === 'ing' ? '개량할 재료가 모자라요 (재료 1개씩).' : r.error === 'gold' ? '돈이 모자라요.' : '개량할 수 없어요.', 'warn'); AU.sfx.miss(); return; }
    G.ds.spent += r.gold;
    AU.sfx[r.to === 'hit' ? 'discover' : r.to === 'flop' ? 'miss' : 'good']();
    toast(`[개량] ${dishName(d.rid)}: ${D.FLAIR[r.from].name} → ${D.FLAIR[r.to].name}${r.to === 'hit' ? '! 대성공' : r.to === 'flop' ? '… 아쉬워요. 한 번 더?' : ''}`, r.to === 'hit' ? 'title' : '');
    Log.info('FLAIR', '논레시피 개량', { rid: d.rid, from: r.from, to: r.to, refines: r.refines, gold: r.gold, fair: `${before}→${C.fairPrice(G, d.rid)}` });
    render();
  };
  // v0.6.0 메뉴 시너지 패널: 조건을 채운 시너지는 해당 요리를 시킨 손님의 호감도를 더 올려 준다
  function synergyPanel() {
    const act = C.menuSynergies(G, G.menu).map((x) => x.def.id);
    const rows = D.SYNERGIES.map((sy) => {
      const on = act.includes(sy.id);
      const need = sy.types ? sy.types.map((t) => D.DISH_TYPES[t]).join(' + ') : sy.recipes.map((r) => esc(dishName(r) || r)).join(' + ');
      return `<li class="${on ? 'on' : ''}"><b>${on ? '✓ ' : ''}${esc(sy.name)}</b> <small>호감도 +${sy.fav}/판매 · ${sy.desc}</small></li>`;
    }).join('');
    return fold('syn', `메뉴 시너지 <small class="muted">${act.length}/${D.SYNERGIES.length}개 적용 중 · 특정 요리를 함께 올리면 호감도 추가 상승</small>`, `<ul class="syn-list">${rows}</ul><p class="muted">반응이 보통 이상일 때 추가 호감도가 붙고, 반응 점수도 +${B.synergyScore}씩 올라요. 마실것·사이드 레시피는 연구에서 찾아요.</p>`, false);
  }
  // v0.7.0 내 레시피: 유형 필터(전체·메인·사이드·마실것), 평균가 높은 순, 변형·논레시피는 뒤로 + [지우기]
  function tabMenu(part) {
    const all = Object.keys(G.known).filter((rid) => !G.menu.some((m) => m.rid === rid));
    const others = all.filter((rid) => ui.recFilter === 'all' || C.dishType(G, rid) === ui.recFilter)
      .sort((a, b) => (C.recOf(G, a).variant || C.isNonRecipe(G, a) ? 1 : 0) - (C.recOf(G, b).variant || C.isNonRecipe(G, b) ? 1 : 0) || C.fairPrice(G, b) - C.fairPrice(G, a));
    const full = G.menu.length >= menuSlots();
    const filt = [['all', '전체'], ['main', '메인'], ['side', '사이드'], ['drink', '마실것']].map(([v, n]) => `<button class="btn sm${ui.recFilter === v ? ' on' : ''}" type="button" data-act="recFilter" data-v="${v}">${n} ${v === 'all' ? all.length : all.filter((r) => C.dishType(G, r) === v).length}</button>`).join('');
    const recCard = (rid) => { const junk = !!G.custom[rid]; return `<div class="card recipe">${S.img(S.dish(rid), 40)}<div><b>${esc(dishName(rid))}</b><small>${typeTag(rid)} ${tierBadge(C.recTier(rid, G))} 평균가 ${C.fairPrice(G, rid)}G · ${recText(rid)}</small>${reactHTML(rid, C.fairPrice(G, rid))}</div><div class="rec-btns"><button class="btn sm" type="button" data-act="menuAdd" data-rid="${rid}" ${full ? 'disabled' : ''}>메뉴에 올리기</button>${junk ? `<button class="btn sm ghost" type="button" data-act="deleteRecipe" data-rid="${rid}">지우기</button>` : ''}</div></div>`; };
    if (part !== 'recipes') return `${reactionStrip()}<h3>메뉴 <small class="muted">${G.menu.length}/${menuSlots()}</small></h3>${synergyPanel()}${G.menu.map(menuCard).join('') || '<p class="muted">비어 있음 · [레시피]에서 올려요</p>'}`;
    return (all.length ? `<div class="row-h"><h3>내 레시피</h3><div class="subtabs">${filt}</div></div><div class="grid recipes">${others.map(recCard).join('') || '<p class="muted">이 유형의 레시피가 없어요.</p>'}</div>` : '');
  }
  const tabRecipes = () => tabMenu('recipes') || '<p class="muted">아는 레시피가 없어요. [연구]에서 찾아요.</p>';
  // v0.5.0 숙련 강화: 골드 + 레시피 재료를 쓰고 확률로 성공. 숙련 1레벨당 적정가 +3%, 조리 판정 +4%, Lv3부터 알바가 만들 수 있다
  function tabEnhance() {
    // v0.7.0: 기본은 메뉴판 요리만 (레시피가 많아지면 목록이 끝없이 길어지던 문제). [모든 레시피]로 전체 보기
    const menuR = G.menu.map((m) => m.rid);
    const rids = Object.keys(G.known).filter((rid) => ui.enhAll || menuR.includes(rid)).sort((a, b) => (menuR.includes(b) ? 1 : 0) - (menuR.includes(a) ? 1 : 0) || C.masteryLv(G, b) - C.masteryLv(G, a) || C.recTier(b, G) - C.recTier(a, G) || a.localeCompare(b));
    const cards = rids.map((rid) => {
      const k = G.known[rid], info = C.enhanceInfo(G, rid), msg = ui.enhMsg && ui.enhMsg.rid === rid ? ui.enhMsg : null;
      const pips = Array.from({ length: B.masteryMax }, (_, i) => `<i class="pip${i < info.lv ? ' on' : ''}"></i>`).join('');
      const eff = (lv) => `평균가 +${Math.round(B.masteryPrice * lv * 100)}% · 판정 범위 +${Math.round(B.masteryZone * lv * 100)}% · 반응 점수 +${(B.masteryScore * lv).toFixed(1)}`;
      const body = info.max ? '<p class="pos"><b>최대 레벨!</b></p>'
        : `<div class="enh-cost"><span class="${G.gold < info.gold ? 'neg' : ''}">${ic('coin')} ${fmt(info.gold)}G</span>${info.items.map((i) => `<span class="${i.have < i.need ? 'neg' : ''}">${ingSlot(i.id, { size: 24, plain: true })} ${esc(ING[i.id].name)} ${i.have}/${i.need}</span>`).join('')}</div>` +
          `<p class="enh-chance">성공 확률 <b>${Math.round(info.chance * 100)}%</b>${info.pity ? ` <small class="muted">(기본 ${Math.round(info.base * 100)}% + 연속 실패 ${info.pity}회 × ${Math.round(B.enhancePity * 100)}%)</small>` : ''} · 성공하면 ${eff(info.lv + 1)}</p>` +
          `<button class="btn go" type="button" data-act="enhance" data-rid="${rid}" ${info.enough ? '' : 'disabled'}>${info.enough ? `강화 시도 (Lv ${info.lv} → ${info.lv + 1})` : '골드나 재료가 모자라요'}</button>`;
      return `<article class="card enh"><div class="menu-top">${S.img(S.dish(rid), 44)}<div class="menu-title"><b>${esc(k.name)}</b><small>${tierBadge(C.recTier(rid, G))} · 품질 ${k.grade} · 지금 ${eff(info.lv)}</small></div><span class="serv">Lv ${info.lv}</span></div>` +
        `<div class="pips">${pips}</div>${body}${msg ? `<p class="enh-msg ${msg.ok ? 'pos' : 'neg'}">${esc(msg.text)}</p>` : ''}</article>`;
    }).join('');
    return `` +
      `<div class="row"><button class="btn sm${ui.enhAll ? ' on' : ''}" type="button" data-act="enhAll">${ui.enhAll ? '메뉴판 요리만 보기' : `모든 레시피 보기 (${Object.keys(G.known).length})`}</button></div><div class="enh-list">${cards || '<p class="muted">메뉴판에 요리를 올려 주세요.</p>'}</div>`;
  }
  A.enhance = (d) => {
    const res = C.enhance(G, d.rid);
    if (res.error) { toast(res.error === 'gold' ? '골드가 모자라요.' : res.error === 'items' ? '재료가 모자라요.' : '이미 최대 레벨이에요.', 'warn'); AU.sfx.miss(); return; }
    G.ds.enhance += res.info.gold;
    const nm = dishName(d.rid);
    ui.enhMsg = { rid: d.rid, ok: res.success, text: res.success ? `성공! ${nm} 숙련 Lv ${res.lv}` : `실패… (${Math.round(res.info.chance * 100)}% 중 ${Math.round(res.roll * 100)}). 다음 시도 확률 +${Math.round(B.enhancePity * 100)}%p` };
    if (res.success) { AU.sfx.discover(); toast(`[숙련 강화] ${nm} Lv ${res.lv}`, 'title'); questDone(C.questEvent(G, 'enhance', 1)); } else { AU.sfx.miss(); toast(`[숙련 강화 실패] ${nm}`, 'warn'); }
    Log.info('ENHANCE', res.success ? '숙련 강화 성공' : '숙련 강화 실패', { rid: d.rid, lvBefore: res.info.lv, lvAfter: res.lv, chance: C.r2(res.info.chance), roll: res.roll, pity: res.info.pity, gold: res.info.gold, used: res.info.items.map((i) => `${i.id}x${i.need}`).join(',') });
    render();
  };
  // v0.4.0 연구: 구성 재료(1개 이상, 제한 없음) + 맛내는 재료(선택, 제한 없음) → 실험. 고른 재료만 1개씩 쓴다
  function tabResearch() {
    const res = ui.research;
    const slots = ui.sel.map((id) => `<button class="slot-btn lab-slot" type="button" data-act="selAdd" data-id="${id}">${ingSlot(id, { size: 44 })}<small>${esc(ING[id].name)}</small></button>`).join('') || '<div class="slot-empty">재료를 골라요</div>';
    const owned = [...new Set(G.inv.map((l) => l.id))].sort((a, b) => ING[a].rar - ING[b].rar);
    const picker = owned.map((id) => {
      const on = ui.sel.includes(id);
      return `<button class="pick-card${on ? ' picked' : ''}" type="button" data-act="selAdd" data-id="${id}">${ingSlot(id, { qty: C.invCount(G, id), size: 32 })}<span class="pc-txt"><b>${tierBadge(ING[id].rar)} ${esc(ING[id].name)}</b>${traitChips(id)}</span></button>`;
    }).join('') || '<p class="muted">재료 없음</p>';
    let result = '';
    if (res && res.already) result = `<div class="sysmsg">[시스템] 이미 알고 있는 요리: ${esc(dishName(res.already))} (재료는 쓰지 않았어요)</div>`;
    if (res && res.discarded) result = '<div class="sysmsg">[시스템] 예전에 버린 조합이에요 (재료는 쓰지 않았어요)</div>';
    // 단서: 손님이 흘려 준 것만, 재료 일부만(전체의 50% 미만) 보인다
    // v0.7.0 단서: 모르는 칸에도 어느 장소(밭·목장·바다) 재료인지는 보여 준다 → 짐작해 볼 수 있게. 많이 알아낸 단서가 위로, [단서로 실험] 버튼
    const clueList = Object.entries(G.clues || {}).filter(([rid]) => REC[rid] && !G.known[rid])
      .sort((a, b) => ((b[1].rev || []).length / C.clueItems(REC[b[0]]).length) - ((a[1].rev || []).length / C.clueItems(REC[a[0]]).length) || C.clueItems(REC[a[0]]).length - C.clueItems(REC[b[0]]).length);
    const clueRow = ([rid, c]) => {
      const r = REC[rid], items = C.clueItems(r);
      const cells = c.place
        ? `<span class="clue-q pl-${c.place}" title="재료 1개짜리 요리">${D.PLACES[c.place]} ?</span>`
        : items.map((id) => (c.rev.includes(id) ? `<span class="clue-hit">${ingSlot(id, { size: 26 })}<small>${esc(ING[id].name)}</small></span>` : `<span class="clue-q pl-${ING[id].place}" title="아직 모르는 재료 · ${D.PLACES[ING[id].place]}에서 나요">${D.PLACES[ING[id].place]} ?</span>`)).join('');
      return `<li>${S.img(S.silhouette(rid), 28)}<span class="clue-cells">${cells}</span><small class="muted">${typeTagOf(r.type)} ${items.length === 1 ? '재료 1개' : `재료 ${items.length}개 중 ${c.rev.length}개 알아냄`} · 조리법 ${(r.techs || []).length}개</small>${c.rev && c.rev.length ? `<button class="btn sm" type="button" data-act="clueSel" data-rid="${rid}">단서로 실험</button>` : ''}</li>`;
    };
    const clueRows = clueList.slice(0, 6).map(clueRow).join('') + (clueList.length > 6 ? `</ul>${fold('clue-more', `단서 ${clueList.length - 6}개 더 보기`, `<ul class="clues">${clueList.slice(6).map(clueRow).join('')}</ul>`, false)}<ul class="clues">` : '');
    const total = ui.sel.length;
    ui.techSel = ui.techSel.filter((t) => C.techOwned(G, t));
    const techPicker = C.ownedTechs(G).map((t) => `<button class="tech-pick${ui.techSel.includes(t) ? ' picked' : ''}" type="button" data-act="techPick" data-id="${t}" title="${esc(D.TECH[t].desc)}"><span class="techi">${TECH_ICON[t]}</span> ${esc(D.TECH[t].name)} <small>LV${C.techLv(G, t)}</small></button>`).join('') +
      '';
    return `` +
      `<div class="lab-wrap"><div class="lab">${slots}</div></div>` +
      `<div class="tech-row"><span class="muted">조리법</span>${techPicker}</div>` +
      `<div class="row"><button class="btn go" type="button" data-act="doResearch" ${ui.sel.length && ui.techSel.length ? '' : 'disabled'}>실험하기</button><button class="btn ghost" type="button" data-act="selClear">비우기</button></div>${result}` +
      `<h3>재료</h3><div class="pick-list">${picker}</div>` +
      `<h3>단서</h3>` +
      (clueRows ? `<ul class="clues">${clueRows}</ul>` : '<p class="muted">단서 없음</p>');
  }
  // v0.3.0: 홍보를 상점 탭 맨 위로 합쳤다 (탭 수 줄이기). v0.7.0: [가게] 탭 — 홍보·다단계 확장·비기
  function storeParts() {
    const promo = `<div class="row-h"><h3>오늘 홍보</h3><small class="muted">하루 하나 · 장사 시작 때 결제 · 팔로워 ${fmt(G.followers)}명 → 손님 +${C.followerVisitors(G)}명 (최대 +${B.followerCap})</small></div>` +
      `<div class="grid promos" role="radiogroup" aria-label="홍보 방법">${D.MARKETING.map((m) => `<button class="card promo${G.marketing === m.id ? ' on' : ''}" type="button" role="radio" aria-checked="${G.marketing === m.id}" data-act="marketing" data-id="${m.id}"><b>${m.name}</b><span class="price">${m.cost ? fmt(m.cost) + 'G' : '무료'}</span><small>${m.desc}</small></button>`).join('')}</div>`;
    const owned = Array.from({ length: B.relicSlots }, (_, i) => {
      const id = G.relics[i];
      if (!id) return '<div class="card relic empty">빈 비기 슬롯</div>';
      const r = C.RELIC[id];
      return `<div class="card relic own"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p><button class="btn sm ghost" type="button" data-act="sellRelic" data-id="${id}">팔기 +${Math.floor(r.cost / 2)}G</button></div>`;
    }).join('');
    const offers = G.relicShop.map((id) => { const r = C.RELIC[id]; return `<div class="card relic"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p><button class="btn sm" type="button" data-act="buyRelic" data-id="${id}">${fmt(r.cost)}G</button></div>`; }).join('') || '<p class="muted">오늘은 다 팔렸어요.</p>';
    // v0.7.0 다단계 확장: 단계 표시(●○), 지금 효과 → 다음 효과, 비용, 필요한 평판 레벨
    const ups = D.UPGRADES.map((u) => {
      const inf = C.upInfo(G, u.id);
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="pip${i < inf.lv ? ' on' : ''}"></i>`).join('');
      const btn = inf.max ? '<span class="tag">최고 단계</span>'
        : inf.locked ? `<button class="btn sm" type="button" disabled>평판 Lv ${inf.rep} 필요</button>`
          : `<button class="btn sm${inf.can ? ' go' : ''}" type="button" data-act="buyUpgrade" data-id="${u.id}">Lv ${inf.lv + 1} · ${fmt(inf.cost)}G</button>`;
      return `<div class="card up${inf.max ? ' own' : ''}"><div class="up-head"><b>${UP_ICON[u.id] || '🏠'} ${u.name}</b><span class="pips">${pips}</span></div><p class="muted">${u.desc}</p>` +
        `<p class="up-eff">지금: <b>${esc(inf.now)}</b>${inf.max ? '' : `<br>다음: <b class="pos">${esc(inf.next)}</b>`}</p>${btn}</div>`;
    }).join('');
    // v0.7.0 플레이 테스트: 성장의 핵심인 가게 확장을 맨 위로 (홍보에 가려 아래로 밀려 있었음)
    return { upgrade: `<div class="grid ups">${ups}</div>`, promo: promo + fold('shop-relic', `셰프의 비기 ${G.relics.length}/${B.relicSlots} <small class="muted">판매 정산에 배율을 더하는 유물</small>`,
        `<div class="grid relics">${owned}</div><div class="row-h"><h3>비밀 상점</h3><button class="btn sm" type="button" data-act="rerollRelic">새로고침 ${B.relicRerollBase + G.relicRerolls * B.relicRerollStep}G</button></div><div class="grid relics">${offers}</div>`, true) };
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
      `<p class="muted">시드 ${G.seed} · ${VERSION} · 같은 시드로 시작하면 파밍·손님·이벤트가 똑같이 나옵니다.</p>`;
  }

  function renderService() {
    // v0.3.0: 가게 닫기 버튼은 0.2초마다 다시 그리는 svc-top 밖에 둔다 (클릭이 사라지지 않게)
    const dn = { up: '위', left: '왼쪽', down: '아래', right: '오른쪽' }, di = { up: '▲', left: '◀', down: '▼', right: '▶' };
    const dpad = ['up', 'left', 'down', 'right'].map((d) => `<button type="button" class="dir d-${d}" data-dir="${d}" aria-label="${dn[d]}">${di[d]}</button>`).join('');
    return `<div class="svc"><div class="svc-head"><div class="svc-top" id="svc-top"></div><button class="btn sm ghost" id="b-close" type="button" data-act="closeEarly">가게 닫기</button></div>` +
      `<div class="actbar"><button class="btn go act-main" id="b-act" type="button" data-act="interact" disabled>방향키로 이동</button><div class="dpad">${dpad}</div></div>` +
      `<div class="tickets" id="tickets"></div><div class="station" id="station">${stationIdle()}</div></div>`;
  }
  function stationIdle() {
    return '<div class="station-idle"><b>조리대</b><small>요리는 조리대에서</small></div>';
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
    const ba = $('#b-act');
    if (ba) {
      const a = pickAction();
      const txt = a ? a.label : s.cooking ? '요리 중…' : s.me.carry.length ? '접시를 손님에게' : '방향키로 이동';
      if (ba.textContent !== txt) ba.textContent = txt;
      ba.disabled = !a || a.kind === 'info';
    }
    const box = $('#tickets');
    if (!box) return;
    const sig = s.tickets.map((t) => `${t.id}:${t.cooking ? 1 : 0}${t.staff ? 1 : 0}${t.short ? 1 : 0}${t.ready ? 1 : 0}`).join(',') + `|${!!s.cooking}|${s.me.carry.length}`;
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
        const key = `${t.cooking ? 1 : 0}${t.staff ? 1 : 0}${t.short ? 1 : 0}${t.ready ? 1 : 0}${s.cooking ? 1 : 0}${s.me.carry.length >= B.carryMax ? 1 : 0}`;
        keep.add(String(t.id));
        let el = box.querySelector(`.ticket[data-tid="${t.id}"]`);
        if (!el || el.dataset.k !== key) {
          const state = t.cooking ? '조리 중' : t.staff ? '알바 조리 중' : t.ready ? '서빙하세요' : t.short ? '재료 부족' : '조리 대기';
          const tmp = document.createElement('div');
          tmp.innerHTML = `<button class="ticket${t.cooking ? ' cooking' : ''}${t.ready ? ' ready' : ''}${t.short ? ' short' : ''}${t.staff ? ' staff' : ''}" type="button" data-act="cook" data-tid="${t.id}" data-k="${key}" ${s.cooking || t.staff || t.ready || t.short ? 'disabled' : ''}>` +
            `<span class="no">${t.no}</span>${S.img(S.dish(t.rid), 36)}<span class="t-body"><b>${esc(dishName(t.rid))}${t.portions > 1 ? ` ×${t.portions}` : ''}</b>` +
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
      if (!list.length && !box.querySelector('.empty')) box.innerHTML = '<p class="muted empty">주문 없음</p>';
    }
    box.querySelectorAll('.pbar i').forEach((el) => {
      const c = custOf(+el.dataset.cid);
      if (!c) return;
      el.style.width = `${Math.max(0, c.patience) * 100}%`;
      el.className = c.patience > 0.5 ? '' : c.patience > 0.25 ? 'mid' : 'low';
    });
  }

  // v0.8.0 정산 '오늘 얻은 것': 단서·파밍 재료·선물·발견한 요리를 한눈에
  function gotHTML(ds) {
    const g = ds.got || { clues: [], farm: {}, jackpots: [], items: [], discover: [] };
    const rows = [];
    const clueLine = (c) => {
      const what = c.catOnly ? `<span class="clue-q pl-${c.place}">${D.PLACES[c.place]} 재료 하나</span>` : `<span class="clue-hit" data-ing="${c.got}">${ingSlot(c.got, { size: 24 })}<small>${esc(ING[c.got].name)}</small></span>`;
      return `<li>${S.img(S.silhouette(c.rid), 26)}${what}<small class="muted">${c.total === 1 ? '재료 1개짜리' : `재료 ${c.total}개 중 ${c.rev.length}개 알아냄`} · 조리법 ${c.techCount}개${c.topup ? ' · 밤 소문' : c.gift ? ' · 개업 선물' : ''}${c.feasible ? '' : ' · 아직 재료 구하기 어려움'}</small></li>`;
    };
    const st = C.clueSync(G);
    rows.push(`<div class="got-block"><h4>레시피 단서 <small class="muted">이번 스테이지 ${st.n}/${C.clueMin(G)}개 · 오늘 ${g.clues.length}개</small></h4>${g.clues.length ? `<ul class="clues">${g.clues.map(clueLine).join('')}</ul>` : '<p class="muted">오늘은 단서를 얻지 못했어요.</p>'}</div>`);
    const farmIds = Object.keys(g.farm).sort((a, b) => ING[b].rar - ING[a].rar);
    if (farmIds.length) rows.push(`<div class="got-block"><h4>파밍 재료 <small class="muted">시세로 약 ${fmt(ds.farmValue || 0)}G어치${g.jackpots.length ? ` · 대박 ${g.jackpots.length}` : ''}</small></h4><div class="got-slots">${farmIds.map((id) => ingSlot(id, { qty: g.farm[id], size: 32 })).join('')}</div></div>`);
    if (g.items.length) rows.push(`<div class="got-block"><h4>선물·보상 재료</h4><ul class="got-items">${g.items.map((x) => `<li>${ingSlot(x.id, { qty: x.qty, size: 26 })}<b>${esc(ING[x.id].name)}</b><small class="muted">${esc(x.how)}</small></li>`).join('')}</ul></div>`);
    if (g.discover.length) rows.push(`<div class="got-block"><h4>새로 만든 요리</h4><ul class="got-items">${g.discover.map((x) => `<li>${S.img(S.dish(x.rid), 26)}<b>${esc(dishName(x.rid))}</b><small class="muted">${x.kind === 'recipe' ? '새 레시피' : x.kind === 'variant' ? '변형' : `논레시피 · ${D.FLAIR[x.flair].name}`}</small></li>`).join('')}</ul></div>`);
    return `<div class="card got"><h3>오늘 얻은 것</h3>${rows.join('')}</div>`;
  }
  function renderNight() {
    const ds = G.ds;
    const net = G.gold - ds.startGold;
    const rows = [['메뉴 매출', ds.revenue], ['팁·감동 보너스', ds.tips], ['평판 보상', (ds.questGold || 0) + (ds.repGold || 0)], ['재료 구입', -ds.spent], ['홍보', -ds.marketing], ['상점·확장', -ds.shop], ['알바 일급', -ds.wage], ['숙련 강화', -(ds.enhance || 0)]];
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
    const closeNote = ds.closeReason === 'done' ? `<p>손님이 모두 다녀갔어요.</p>` : ds.closeReason === 'soldout' ? `<p class="neg">재료가 떨어져 일찍 문을 닫았어요.${ds.notCome ? ` 오지 못한 손님 ${ds.notCome}명.` : ''}</p>` : ds.closeReason === 'manual' ? '<p>직접 가게 문을 일찍 닫았어요.</p>' : '';
    const reactions = `<div class="card reactions"><h3>메뉴별 손님 반응</h3>${closeNote}<ul class="r-list">${dishRows || '<li>판 요리가 없어요.</li>'}</ul>` +
      (picks.length ? `<div class="reviews">${picks.map((r) => `<p><span class="stars">${'★'.repeat(Math.max(1, r.stars))}${'☆'.repeat(5 - Math.max(1, r.stars))}</span> ${esc(r.text)}</p>`).join('')}</div>` : '') + '</div>';
    const ev = G.tomorrow && G.tomorrow.eventId ? D.EVENTS.find((e) => e.id === G.tomorrow.eventId) : null;
    const nextDay = G.day + 1;
    const nextBoss = (nextDay % 7 === 0) ? D.BOSSES.find((b) => b.id === G.boss) : null;
    const extras = [];
    if (ds.critic != null) extras.push(`<p class="reveal">방금 그 수상한 마법사는 <b>미식 마도사</b>였다! 만족도 ${ds.critic.toFixed(1)} → ${ds.critic >= 4 ? '사흘간 손님 ×1.6, 팔로워 +100' : ds.critic < 3 ? '호감도 -30' : '별일 없이 지나갔다'}</p>`);
    if (ds.tasting) extras.push(`<p>귀족 시식회: 평균 만족 ${ds.tasting.avg} → 평판 ${ds.tasting.d > 0 ? '+' : ''}${ds.tasting.d}</p>`);
    if (G.today.boss) extras.push(`<p class="${ds.bossWin ? 'pos' : 'neg'}">보스 손님: ${ds.bossServed == null ? '대접하지 못했다' : ds.bossWin ? '만족! 비기 보상' : '불만족'}</p>`);
    // v0.7.0 다음 평판 레벨 보상 미리보기
    const nx = C.favNext(G);
    if (nx) { const un = levelUnlocks(nx.lv); extras.push(`<p class="next-lv">다음 평판 Lv ${nx.lv} 보상: <b>${fmt(C.repReward(nx.lv).gold)}G</b>${un.length ? ` · 새로 열림: ${esc(un.join(', '))}` : ''} <small class="muted">(호감도 ${Math.ceil(nx.need - G.fav)} 남음)</small></p>`); }
    if (ds.orderMiss || ds.latePay) extras.push(`<p class="neg">${ds.orderMiss ? `주문을 못 받아 놓친 손님 ${ds.orderMiss}명` : ''}${ds.orderMiss && ds.latePay ? ' · ' : ''}${ds.latePay ? `계산이 늦어 팁을 놓침 ${ds.latePay}번` : ''}</p>`);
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
      `<div class="rep-row"><span>손님 ${ds.visitors}명 · 서빙 ${ds.served}</span><span>평판 Lv ${ds.startLv}${G.repLv > ds.startLv ? ` → <b class="pos">Lv ${G.repLv} 레벨 업!</b>` : ''} · 호감도 <b class="${(ds.favNet || 0) >= 0 ? 'pos' : 'neg'}">${(ds.favNet || 0) >= 0 ? '+' : ''}${(ds.favNet || 0).toFixed(1)}</b></span><span class="repbar" title="다음 레벨까지"><i style="width:${(() => { const n = C.favNext(G); return n ? Math.min(100, Math.round(((G.fav - n.from) / (n.need - n.from)) * 100)) : 100; })()}%"></i></span><span>${(() => { const n = C.favNext(G); return n ? `Lv ${n.lv}까지 ${Math.ceil(n.need - G.fav)}` : '최고 레벨'; })()} · 평균 반응 ${avgSat ? avgSat.toFixed(1) : '-'}/5</span></div>` +
      loanHTML +
      extras.join('') +
      gotHTML(ds) +
      `<div class="card tomorrow"><h3>내일 소식</h3>${ev ? `<p class="ev-${ev.type}"><b>${ev.title}</b> ${esc(ev.text)}${G.tomorrow.gift ? ` (${esc(ING[G.tomorrow.gift].name)} 획득)` : ''}${G.tomorrow.eaten ? ` (재료 ${G.tomorrow.eaten}개 잃음)` : ''}</p>` : '<p>평범한 하루가 될 것 같다.</p>'}` +
      `${nextBoss ? `<p class="boss">내일은 보스의 날: <b>${nextBoss.name}</b> — ${nextBoss.rule}</p>` : ''}` +
      `${nextDay <= B.openingBuff.length ? `<p>신장개업 효과 ×${B.openingBuff[nextDay - 1]}</p>` : nextDay === B.openingBuff.length + 1 ? '<p class="neg">내일부터 신장개업 효과가 끝납니다. 홍보와 새 레시피가 필요해요!</p>' : ''}</div>` +
      `<div class="start-bar"><span class="sum"></span>${G.phase === 'over' ? '<button class="btn go big" type="button" data-act="title">처음으로</button>' : '<button class="btn go big" type="button" data-act="sleep">잠자리에 들기 ▶</button>'}</div></div>`;
  }

  // ── Balatro식 정산 연출 ──
  function showBreakdown(sale, name) { ui.bdQ.push({ sale, name }); if (!ui.bdBusy) nextBreakdown(); }
  function nextBreakdown() {
    const el = $('#breakdown');
    // v0.7.0 플레이 테스트: 장사가 끝난 뒤에도 영수증이 다음 날 아침까지 남던 문제 → 장사 중이 아니면 대기열을 비우고 숨긴다
    if (!G || G.phase !== 'service') ui.bdQ = [];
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
    setTimeout(nextBreakdown, (ui.bdQ.length ? 700 : 1300) + sale.lines.length * step);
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
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY), g = raw ? JSON.parse(raw) : null;
      if (g && g.drawnOnce === undefined) g.drawnOnce = true;   // v0.9.0 이전 저장은 이미 뽑아 본 것으로 본다 (첫 뽑기 규칙 제외)
      return g;
    } catch (e) { return null; }
  }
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
    syncLayout();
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
      body: `<p>상인 길드의 빚을 ${D.LOAN_SCHEDULE.length}주 안에 갚아요 (주마다 ${fmt(D.LOAN_SCHEDULE[0])} → ${fmt(D.LOAN_SCHEDULE[D.LOAN_SCHEDULE.length - 1])}G).</p>` +
        '<ul class="how"><li><b>아침</b> 뽑기 · 상점 · 메뉴 · 연구</li><li><b>장사</b> 걸어 다니며 주문 → 요리 → 서빙 → 계산</li><li><b>밤</b> 정산 · 저장 · 7일째 빚 상환</li></ul>' +
        `<label class="check"><input type="checkbox" id="tut-in"${ui.tutDone ? '' : ' checked'}> 튜토리얼 보기 <small class="muted">${ui.tutDone ? '' : '처음이라면 추천'}</small></label>` +
        '<label class="field">시드 (선택) <input id="seed-in" inputmode="numeric" placeholder="비우면 무작위"></label>' +
        `<p class="muted">${VERSION}</p>`,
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
    // v0.9.0 장면을 누르면 그곳까지 걸어간다. 손님이면 곁까지 가서 자동으로 할 일을 한다 (먹튀는 누르면 바로 잡는다)
    $('#scene').addEventListener('pointermove', editMove);
    $('#scene').addEventListener('contextmenu', (e) => { if (editing() && ui.edit.hold) { e.preventDefault(); A.layoutCancel(); } });
    $('#scene').addEventListener('click', (e) => {
      if (editing()) { editClick(e); return; }
      if (!G || G.phase !== 'service' || !G.svc || G.svc.cooking) return;
      AU.init();
      const p = SC.pickAt(e.clientX, e.clientY, G.svc.customers);
      if (p.kind === 'cust') { const who = custOf(p.id); if (who && who.state === 'flee') { catchThief(who); return; } setGoal({ kind: 'cust', id: p.id }); }
      else if (p.kind === 'kitchen' || p.kind === 'register') setGoal({ kind: p.kind });
      else setGoal({ kind: 'floor', x: p.x, y: p.y });
    });
    // 터치용 방향 버튼
    document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('[data-dir]'); if (b) { KEYS[b.dataset.dir] = 1; e.preventDefault(); } });
    const clearDir = () => { KEYS.up = KEYS.down = KEYS.left = KEYS.right = 0; };
    document.addEventListener('pointerup', clearDir); document.addEventListener('pointercancel', clearDir); window.addEventListener('blur', clearDir);
    const DIRKEY = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
    const inField = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    document.addEventListener('keydown', (e) => {
      if (editing() && !inField() && $('#modal').hidden) { if (e.key === 'r' || e.key === 'R') { A.layoutRotate(); return; } if (e.key === 'Escape' && ui.edit.hold) { A.layoutCancel(); return; } }
      if (e.key === 'Escape') { if (!$('#modal').hidden && G) closeModal(); else if (ui.logOpen) A.toggleLog(); else if (ui.win && G && G.phase === 'prep') A.winClose(); return; }
      if (e.key === '`') { A.toggleLog(); return; }
      if (!G || G.phase !== 'service' || !G.svc || MG.active || inField() || !$('#modal').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      if (DIRKEY[e.key]) { KEYS[DIRKEY[e.key]] = 1; e.preventDefault(); return; }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();   // Space가 버튼을 또 누르지 않게
        if (!e.repeat) interact(true);
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const t = G.svc.tickets.find((x) => x.no === +e.key);
        if (t) { e.preventDefault(); A.cook({ tid: t.id }); }
      }
    });
    document.addEventListener('keyup', (e) => { if (DIRKEY[e.key]) KEYS[DIRKEY[e.key]] = 0; if (e.key === ' ') e.preventDefault(); });
  }


  // ───────────────────────── v0.10.0 꾸미기: 동물의 숲처럼 가구를 집어서 격자에 놓는다 ─────────────────────────
  // 규칙(layout.js): 입구 통로(5줄)와 벽에는 못 놓고, 입구에서 모든 의자·조리대·계산대까지 걸어갈 길이 있어야 한다. 장식은 꾸미기용(능력치 없음).
  const LT = window.AWR_LAYOUT;
  function syncLayout() { G.layout = LT.ensure(G.layout, nTables()); SC.setLayout(G.layout.items); }
  const editing = () => !!G && G.phase === 'prep' && ui.editMode;
  const holdType = () => { const h = ui.edit.hold; return h ? (h.id ? G.layout.items.find((i) => i.id === h.id).type : h.type) : null; };
  // 커서 타일을 가구 한가운데로 보고 놓일 자리와 가능 여부(고스트)를 계산한다
  function setGhost(tx, ty) {
    const h = ui.edit.hold;
    if (!h) { ui.edit.ghost = null; return; }
    const type = holdType(), probe = { type, rot: h.rot }, [w, hh] = LT.size(probe);
    const x = Math.max(0, Math.min(LT.COLS - w, tx - (w >> 1))), y = type === 'door' ? 4 : Math.max(LT.FIRST_ROW, Math.min(LT.ROWS - hh, ty - (hh >> 1)));
    const r = h.id ? LT.move(G.layout.items, h.id, x, y, h.rot) : LT.add(G.layout.items, type, x, y, h.rot);
    ui.edit.ghost = { type, x, y, rot: h.rot, ok: r.ok, reason: r.reason || '', items: r.items };
  }
  function editPoint(e) { const t = SC.tileAt(e.clientX, e.clientY); return t; }
  function editMove(e) {
    if (!editing()) return;
    const t = editPoint(e);
    if (ui.edit.hold) setGhost(t.tx, t.ty); else { const it = SC.itemAt(e.clientX, e.clientY); ui.edit.hoverId = it ? it.id : null; }
  }
  function editClick(e) {
    AU.init();
    const t = editPoint(e), E = ui.edit;
    if (!E.hold) {
      const it = SC.itemAt(e.clientX, e.clientY);
      if (!it) return;
      E.hold = { id: it.id, rot: it.rot || 0 }; E.hoverId = null;
      E.ghost = { type: it.type, x: it.x, y: it.y, rot: it.rot || 0, ok: true, reason: '' };
      Log.info('LAYOUT', '가구 집음', { id: it.id, type: it.type, at: `${it.x},${it.y}`, rot: it.rot || 0 });
      render();
      return;
    }
    const g = E.ghost;
    if (e.pointerType === 'touch' && g && !(t.tx >= g.x && t.ty >= g.y && t.tx < g.x + LT.size({ type: g.type, rot: g.rot })[0] && t.ty < g.y + LT.size({ type: g.type, rot: g.rot })[1])) { setGhost(t.tx, t.ty); return; }   // 터치: 먼저 고스트를 옮기고, 고스트를 다시 누르면 놓는다
    setGhost(t.tx, t.ty);
    if (!E.ghost || !E.ghost.ok) { if (E.ghost) toast(`[꾸미기] 여기엔 놓을 수 없어요: ${E.ghost.reason}`, 'warn'); AU.sfx.miss(); return; }
    const fresh = !E.hold.id, cost = E.hold.cost || 0;
    if (fresh) { if (G.gold < cost) { toast('돈이 부족해요.', 'warn'); return; } G.gold -= cost; G.ds.shop = (G.ds.shop || 0) + cost; }
    G.layout = { items: E.ghost.items }; SC.setLayout(G.layout.items);
    Log.info('LAYOUT', fresh ? '장식 구입·배치' : '가구 이동', { type: E.ghost.type, at: `${E.ghost.x},${E.ghost.y}`, rot: E.ghost.rot, cost, gold: G.gold, tables: G.layout.items.filter((i) => i.type === 'table').length });
    AU.sfx.coin && AU.sfx.coin();
    E.hold = null; E.ghost = null;
    save();
    render();
  }
  A.layoutBuy = (d) => {
    const tp = LT.TYPES[d.type];
    if (!tp || !tp.cost) return;
    if (G.gold < tp.cost) { toast('돈이 부족해요.', 'warn'); return; }
    const spot = LT.findSpot(G.layout.items, d.type, 0);
    if (!spot) { toast('놓을 빈자리가 없어요.', 'warn'); return; }
    ui.win = false; ui.editMode = true;
    ui.edit.hold = { type: d.type, rot: 0, cost: tp.cost };
    ui.edit.ghost = { type: d.type, x: spot.x, y: spot.y, rot: 0, ok: true, reason: '' };
    render();
  };
  A.layoutRotate = () => {
    const E = ui.edit;
    if (!E.hold || !LT.TYPES[holdType()].rotatable) return;
    E.hold.rot = E.hold.rot ? 0 : 1;
    const g = E.ghost, old = LT.size({ type: g.type, rot: g.rot ? 0 : 1 });
    setGhost(g.x + (old[0] >> 1), g.y + (old[1] >> 1));
    render();
  };
  A.layoutRemove = () => {
    const E = ui.edit, h = E.hold;
    if (!h) return;
    if (!h.id) { E.hold = null; E.ghost = null; render(); return; }
    const it = G.layout.items.find((i) => i.id === h.id), next = LT.remove(G.layout.items, h.id);
    if (!next) return;
    const back = Math.floor(LT.TYPES[it.type].cost / 2);
    G.layout = { items: next }; SC.setLayout(next); G.gold += back;
    Log.info('LAYOUT', '가구 치움', { type: it.type, refund: back, gold: G.gold });
    E.hold = null; E.ghost = null; save(); render();
  };
  A.layoutCancel = () => { ui.edit.hold = null; ui.edit.ghost = null; render(); };
  A.layoutReset = () => {
    G.layout = LT.ensure({ items: G.layout.items.filter((i) => LT.TYPES[i.type].cost) }, nTables());
    SC.setLayout(G.layout.items); ui.edit.hold = null; ui.edit.ghost = null;
    Log.info('LAYOUT', '기본 배치로 되돌림', { tables: nTables() }); save(); render();
  };
  function editBarHTML() {
    const h = ui.edit.hold, tp = h && LT.TYPES[holdType()];
    if (!h) return '<div class="editbar"><b>배치 모드</b><span>가구를 눌러 집고, 놓을 곳을 누르세요</span><button class="btn sm ghost" type="button" data-act="layoutReset">기본 배치로</button><button class="btn sm go" type="button" data-act="editToggle">완료</button></div>';
    return `<div class="editbar"><b>${tp.name}</b>${tp.rotatable ? '<button class="btn sm" type="button" data-act="layoutRotate">돌리기 (R)</button>' : ''}${h.id && tp.cost ? `<button class="btn sm" type="button" data-act="layoutRemove">치우기 +${fmt(Math.floor(tp.cost / 2))}G</button>` : ''}<button class="btn sm ghost" type="button" data-act="layoutCancel">취소 (Esc)</button></div>`;
  }

  // ───────────────────────── 루프·시작 ─────────────────────────
  function view() {
    if (G && G.layout && SC.itemsRef !== G.layout.items) SC.setLayout(G.layout.items);
    if (!G) return { hour: 9, customers: [], tickets: {}, seats: 4, open: false };
    const s = G.svc;
    const hour = G.phase === 'service' && s ? B.openHour + Math.min(1, s.t / s.dur) * (B.closeHour - B.openHour) : (G.phase === 'night' || G.phase === 'over') ? 22 : 8.5;
    const tickets = {};
    if (s) s.tickets.forEach((t) => { tickets[t.id] = t; });
    return { hour, customers: s ? s.customers : [], tickets, cooking: !!(s && s.cooking), techId: MG.active && MG.active.techId, staff: !!C.staffSpec(G), staffBusy: !!(s && s.staff), seats: seatCount(), open: G.phase === 'service', fever: !!(s && s.fever > 0), chestReady: G.phase === 'prep' && !ui.editMode && C.PLACE_KEYS.some((pl) => C.farmDrawsLeft(G, pl) > 0), edit: editing() ? { heldId: ui.edit.hold && ui.edit.hold.id, hoverId: ui.edit.hoverId, ghost: ui.edit.ghost } : null, ...meView(s) };
  }
  // v0.9.0 장면에 넘길 아바타 정보: 위치·들고 있는 접시·지금 할 수 있는 일(말풍선)·해야 할 구역 표시
  function meView(s) {
    if (!s || G.phase !== 'service') return {};
    const me = s.me, a = pickAction();
    return {
      me, carry: me.carry.map((d) => d.rid), carryIds: me.carry.map((d) => d.tid),
      prompt: a ? `[Space] ${a.label}` : '', nearId: a && a.c ? a.c.id : null,
      at: SC.inZone(me, 'kitchen') ? 'kitchen' : SC.inZone(me, 'register') ? 'register' : null,
      kitchenTodo: me.carry.length < B.carryMax && s.tickets.some(cookable), registerTodo: s.customers.some((c) => c.state === 'pay'),
    };
  }
  // 테스트·디버그용: 콘솔에서 AWR_DEBUG.state()로 상태를 보고, speed로 시간을 빨리 돌릴 수 있다
  // 콘솔용 디버그 훅. auto에 (step) => 'P'|'G'|'M' 함수를 넣으면 미니게임을 건너뛰고 그 등급으로 조리한다. bot=true 면 아바타가 스스로 걸어 다니며 주문·조리·서빙·계산을 한다(시뮬레이션·테스트 전용).
  const DBG = { speed: 1, auto: null, bot: false, sim: (sec, dt) => { const h = dt || 0.05; for (let i = 0, n = Math.ceil(sec / h); i < n && G && G.phase === 'service' && G.svc; i++) tick(h); }, tut: () => TUT, state: () => G, cook: (tid) => cook(tid), sleep: () => sleep(), act: (name, d) => A[name] && A[name](d || {}) };
  window.AWR_DEBUG = DBG;
  let last = performance.now(), uiT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000) * DBG.speed;
    last = now;
    try {
      if (G && G.phase === 'service' && G.svc && !TUT.paused()) tick(dt);
      SC.render(view());
      SC.cv.classList.toggle('editing', editing());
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
    initTip();
    window.AWR_LOG = (stage, msg, kv) => Log.info(stage, msg, kv);
    TUT = window.AWR_TUT.create({
      G: () => G,
      tab: () => (ui.win ? ui.tab : null),
      shopView: (v) => { ui.shopView = v; },
      setTab: (id) => { if (ui.tab !== id || !ui.win) { ui.tab = id; ui.win = true; ui.editMode = false; render(); } },
      loanText: () => `${fmt(C.loanDue({ ...G, day: Math.ceil(G.day / 7) * 7 }))}G`,
      // v0.7.0 튜토리얼 '상점' 단계: 상점에서 더 살 게 남았는지 (파밍만으로 충분하면 그 단계를 건너뛴다)
      needBuy: () => C.stockPlan(G, G.menu, C.visitorCount(G).n).lines.reduce((a, l) => a + (C.inShop(G, l.id) ? l.buy : 0), 0),
      farmDraws: () => Object.values(G.farmUsed || {}).reduce((a, b) => a + b, 0),
      sel: () => ui.sel, techSel: () => ui.techSel || [],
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
    if (data && data.G) { G = data.G; ui.tab = data.tab || 'bag'; Log.info('INIT', '핫리로드로 이어서 진행', { day: G.day, phase: G.phase }); resume(); render(); }
    else showTitle();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (G ? { G, tab: ui.tab } : {}));
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
