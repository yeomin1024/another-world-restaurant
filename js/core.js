// VERSION: v0.9.0 — 2026-12-19 — 첫 뽑기(firstDraw/firstDrawPool): 장소마다 최하급 재료를 종류별 1묶음씩
// v0.8.0 — 2026-12-19 — 스테이지(stageOf)·재료 해금(inShop/farmPool)·뽑기 Lv 등급 상한(drawMaxRar)·한 번에 뽑기(farmDrawAll)·재료 구하는 곳(ingSources), 조리법(techLv/buyTech/enhanceTech)·연구(재료+조리법)·cookRounds, 단서 가능 재료 우선·스테이지 최소 보장(clueDue), 유행 개수(trendCountFor), 논레시피 개성(rollFlair/refine/nrLike), 레시피 세트(setPlan) (v0.7.0 — 파밍 하루 1회 뽑기(farmDraw)·식료품 상점(shopStock), 다단계 가게 확장(upLv/upInfo/seatCount/menuSlotCount/staffSpec/farmSpec), 손님 수 공식(visitorCount), 평판 레벨 보상(repReward), 의뢰(rollQuests/questEvent), 조리 미니게임 순환·등급 난이도(cookRounds/tierZone), 버린 조합(research) · avgPortions(장보기 그릇 수)·followerVisitors(팔로워 상한)·questTarget/questReward(규모 비례)·buyProb(B.buyMid)·farmDraw 대박은 덤·아는 재료 가중
// v0.6.0 — 2026-12-18 — 파밍 장소 진열(genFarm)·희귀 상점·재료 판매, 평판 레벨(addFav), 반응 5단계 확률(reactionProbs/rollReaction), 가격 범위, 메뉴 시너지, 손님 규모(rollParty)·상인 전리품, 미식가 입맛, 논레시피, 유행 가변 기간·수요 시세, 단서 50% 미만 (v0.5.1 — enhanceInfo 골드 공식을 BAL.enhanceGold 로 분리·완화 (v0.5.0: 유행 여러 개(재료 또는 맛 한 가지, 기간제 교체: initTrends/rollTrends/activeTrends/ingTrendHits), 숙련 강화(enhanceInfo/enhance), 레시피 등급(recTier), 희귀도 10단계 대응
// v0.4.0: 조리법·단계 삭제. 연구=구성 재료+맛내는 재료(개수 제한 없음), 변형 레시피(이상한 ○○), 단서 굴리기(rollClue), 재료+맛 유행, 돌발 손님 정산
// v0.3.0: 연구를 '재료 n + 조리법 n'으로 단순화, 단계 해금(maxTier), 장보기 계획(stockPlan), 메뉴별 반응(dishAdvice)
// v0.1.1: feverStep 추가 (피버 게이지 규칙을 테스트 가능한 순수 함수로)
// v0.1.0: 난수·로그·가격·족보·정산·연구·시장 순수 로직
// 화면(DOM)에 손대지 않는 순수 함수만 둔다 → Node로 단위 테스트 가능 (tests/core.test.js).
// 모든 난수는 게임 상태 g.rng(32비트 정수)에서 뽑는다 → 시드가 같으면 같은 결과가 재현된다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.AWR_CORE = factory(root.AWR_DATA);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  const ING = Object.fromEntries(D.INGREDIENTS.map((i) => [i.id, i]));
  const REC = Object.fromEntries(D.RECIPES.map((r) => [r.id, r]));
  const RELIC = Object.fromEntries(D.RELICS.map((r) => [r.id, r]));
  const MKT = Object.fromEntries(D.MARKETING.map((m) => [m.id, m]));
  const B = D.BAL;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = (v) => Math.round(v * 100) / 100;

  // ───────────────────────── 로그 ─────────────────────────
  // 형식: [STAGE] [D3 14:20] 메시지 key=value key=value
  const LEVELS = { DEBUG: 10, INFO: 20, WARN: 30, SILENT: 99 };
  const Log = { level: LEVELS.INFO, buf: [], max: 600, clock: () => '-', subs: [], console: true };
  function kvText(kv) {
    if (!kv) return '';
    return ' ' + Object.entries(kv).map(([k, v]) => `${k}=${typeof v === 'number' ? r2(v) : Array.isArray(v) ? v.join(',') : v}`).join(' ');
  }
  function write(lvl, stage, msg, kv) {
    if (LEVELS[lvl] < Log.level) return;
    const line = `[${stage}] [${Log.clock()}] ${msg}${kvText(kv)}`;
    const entry = { lvl, stage, line };
    Log.buf.push(entry);
    if (Log.buf.length > Log.max) Log.buf.shift();
    if (Log.console && typeof console !== 'undefined') (lvl === 'WARN' ? console.warn : console.log)(line);
    Log.subs.forEach((fn) => { try { fn(entry); } catch (e) { /* 구독자 오류는 무시 */ } });
  }
  Log.debug = (s, m, kv) => write('DEBUG', s, m, kv);
  Log.info = (s, m, kv) => write('INFO', s, m, kv);
  Log.warn = (s, m, kv) => write('WARN', s, m, kv);
  Log.setLevel = (name) => { if (LEVELS[name] != null) Log.level = LEVELS[name]; };
  Log.levelName = () => Object.keys(LEVELS).find((k) => LEVELS[k] === Log.level) || 'INFO';

  // ───────────────────────── 난수 (mulberry32) ─────────────────────────
  function rand(g) {
    g.rng = (g.rng + 0x6d2b79f5) >>> 0;
    let t = g.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rint = (g, a, b) => a + Math.floor(rand(g) * (b - a + 1));
  const pick = (g, arr) => arr[Math.floor(rand(g) * arr.length)];
  function wpick(g, items, wfn) {
    const ws = items.map(wfn);
    const total = ws.reduce((s, w) => s + w, 0);
    if (total <= 0) return items[0];
    let x = rand(g) * total;
    for (let i = 0; i < items.length; i++) { x -= ws[i]; if (x <= 0) return items[i]; }
    return items[items.length - 1];
  }
  function gauss(g) {
    const u = Math.max(1e-9, rand(g)), v = rand(g);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  const hasRelic = (g, id) => (g.relics || []).includes(id);

  // ───────────────────────── 날짜 ─────────────────────────
  const weekOf = (day) => Math.ceil(day / 7);
  const weekday = (day) => (day - 1) % 7;          // 0 = 월
  const isLoanDay = (day) => day % 7 === 0;
  // v0.8.0 스테이지 = 주차. 재료 해금·유행 개수·단서 최소 개수가 스테이지를 따라 커진다
  const stageOf = (g) => weekOf(g.day);
  const dayInStage = (g) => ((g.day - 1) % 7) + 1;

  // ───────────────────────── 가격 ─────────────────────────
  function catMod(g, cat) {
    return (g.priceMods || []).reduce((m, p) => (p.cat === cat ? m * p.mult : m), 1);
  }
  // v0.6.0 수요 시세: 유행에 걸린 재료는 단계에 따라 비싸지고(태동 ×1.1 / 유행 ×1.3 / 과열 ×1.5), 안 걸린 재료는 ×0.97
  function demandMult(g, ing) {
    const ts = activeTrends(g).filter((t) => ingInTrend(t.def, ing));
    if (!ts.length) return B.demand.idle;
    return Math.max(...ts.map((t) => B.demand[t.phase.name] || 1));
  }
  function marketPrice(g, id, q = 3, mut = null) {
    const ing = ING[id];
    const m = ((g.marketMult && g.marketMult[id]) || 1) * catMod(g, ing.cat) * demandMult(g, ing) * (hasRelic(g, 'scale') ? 0.85 : 1);
    return Math.max(1, Math.round(ing.price * m * D.QUALITY_PRICE[q] * (mut === 'golden' ? 2.5 : 1)));
  }
  // v0.6.0 재료 판매가: 상점은 시세의 B.sellRate(50%)에 사 준다 (수요 시세 반영, 비기 할인 제외)
  function sellPrice(g, id, q = 2, mut = null) {
    const ing = ING[id];
    const m = ((g.marketMult && g.marketMult[id]) || 1) * catMod(g, ing.cat) * demandMult(g, ing);
    return Math.max(1, Math.round(ing.price * m * D.QUALITY_PRICE[q] * (mut === 'golden' ? 2.5 : 1) * B.sellRate));
  }
  // ── 레시피 접근 (v0.4.0): 변형 레시피('이상한 ○○')는 g.custom[id] 에 저장하고, 나머지 정보는 원래 레시피에서 가져온다
  //   v0.6.0 논레시피('nr~재료+재료')는 어느 레시피도 아닌 조합. 평균가는 재료 시세 합으로 정해 g.custom[id].avg 에 저장한다
  const baseId = (id) => String(id).split('~')[0];
  function recOf(g, id) {
    const cu0 = g && g.custom && g.custom[id];
    if (cu0 && cu0.nonrecipe) return { id, base: null, name: '논레시피', ings: cu0.ings, techs: cu0.techs || ['grill'], flair: cu0.flair || 'fine', seasons: [], extras: [], avg: cu0.avg, spr: D.NR_DISH.spr, pal: D.NR_DISH.pal, type: 'main', variant: false, nonrecipe: true };
    const b = REC[baseId(id)];
    const cu = g && g.custom && g.custom[id];
    if (!cu) return b;
    return { ...b, id, base: b.id, ings: cu.ings, seasons: cu.seasons, extras: cu.extras, variant: true };
  }
  const isMain = () => true;   // v0.6.0 구성/맛내기 구분 삭제: 모든 재료가 같은 재료다
  const dishType = (g, rid) => (recOf(g, rid) || {}).type || 'main';
  const isNonRecipe = (g, rid) => !!(g && g.custom && g.custom[rid] && g.custom[rid].nonrecipe);
  const extraCount = (g, rid) => { const r = recOf(g, rid); return r && r.extras ? r.extras.length : 0; };
  const variantFactor = (n) => Math.max(B.variantFairMin, 1 - B.variantFairPenalty * n);
  // 요리에 들어가는 재료 전부 (구성 재료 + 맛내는 재료), 한 그릇당 1개씩
  const dishIngs = (g, rid) => { const r = recOf(g, rid); return r.ings.concat(r.seasons || []); };
  // 원가: 창고에 있으면 실제로 산 값의 평균, 없으면 오늘 시세
  function unitCost(g, id) {
    const lots = (g.inv || []).filter((l) => l.id === id && l.qty > 0);
    const qty = lots.reduce((s, l) => s + l.qty, 0);
    if (qty > 0) return lots.reduce((s, l) => s + l.paid * l.qty, 0) / qty;
    return marketPrice(g, id, ING[id].rar === 0 ? 2 : 3);
  }
  const dishCost = (g, rid) => Math.round(dishIngs(g, rid).reduce((s, id) => s + unitCost(g, id), 0));
  const suggestPrice = (cost) => Math.max(1, Math.round(cost * B.basicMargin));
  // v0.3.0 기본가의 기준 재료비 = 오늘 시세 (창고에 공짜로 생긴 재료가 있어도 기본가가 1G로 떨어지지 않게)
  const marketDishCost = (g, rid) => Math.round(dishIngs(g, rid).reduce((s, id) => s + marketPrice(g, id, ING[id].rar === 0 ? 2 : 3), 0));
  const basePrice = (g, rid) => suggestPrice(marketDishCost(g, rid));
  const gradeMult = (grade) => (D.RECIPE_GRADES.find((x) => x.id === grade) || { mult: 1 }).mult;
  // 적정가 = 레시피 평균가 × 등급 × (레시피에 없는 재료가 많을수록 낮아짐) × 특허
  function fairPrice(g, rid) {
    const k = (g.known && g.known[rid]) || {};
    let p = recOf(g, rid).avg * gradeMult(k.grade || 'B') * variantFactor(extraCount(g, rid)) * (1 + B.masteryPrice * (k.mastery || 0)) * techPriceMult(g, rid);
    if (isNonRecipe(g, rid)) p *= D.FLAIR[flairOf(g, rid)].price * (hasRelic(g, 'nrbook') ? 1.3 : 1);   // v0.8.0 논레시피 개성·비밀 요리 노트
    if (k.patent > 0) p *= B.patentMult;
    return Math.round(p);
  }
  // 지불 의향 = 적정가 × 손님 재력 × 평판 보정 × 트렌드 × 기타
  // 가격 범위 (v0.6.0): 평균가(적정가)의 B.priceRange 배 안에서만 조절할 수 있다
  const priceBounds = (g, rid) => { const f = fairPrice(g, rid); return [Math.max(1, Math.round(f * B.priceRange[0])), Math.max(2, Math.round(f * B.priceRange[1]))]; };
  const clampPrice = (g, rid, v) => { const [lo, hi] = priceBounds(g, rid); return clamp(Math.round(v) || lo, lo, hi); };
  const wtp = (fair, wealth, rep, trendMult = 1, extra = 1) => fair * wealth * (1 + 0.08 * (rep - 3)) * trendMult * extra;
  // 구매 확률: 가격이 지불 의향의 B.buyMid배일 때 50%.
  // v0.7.0: 1.1 → 1.25. 1일째 평균가(기본 가격)에서 평민 구매율이 32%뿐이라 손님 절반이 '비싸다'며 떠나던 문제 (플레이 테스트: 17명 중 9명)
  const buyProb = (price, w) => (w <= 0 ? 0 : 1 / (1 + Math.exp(6 * (price / w - B.buyMid))));
  // 가격 안전 점검: 경고 문자열 배열을 돌려준다 (빈 배열이면 통과)
  function priceWarnings(price, cost, fair) {
    const w = [];
    if (!Number.isFinite(price) || price <= 0) w.push('가격이 0 이하');
    if (price < cost) w.push('원가보다 싸게 팜');
    if (price > fair * 2) w.push('적정가의 2배 초과: 거의 팔리지 않음');
    return w;
  }

  // ───────────────────────── 족보·궁합 ─────────────────────────
  function tasteTotals(ids, g) {
    const t = { sweet: 0, salty: 0, sour: 0, bitter: 0, umami: 0, spicy: 0 };
    ids.forEach((id) => Object.entries(ING[id].t).forEach(([k, v]) => { t[k] += v; }));
    // v0.6.0 맛 추가 아이템(양념 병): 모든 요리의 해당 맛 합계에 더한다
    ((g && g.relics) || []).forEach((rid) => { const r = RELIC[rid]; if (r && r.taste) t[r.taste[0]] += r.taste[1]; });
    return t;
  }
  function pairsIn(ids, list) {
    const s = new Set(ids);
    return list.filter(([a, b]) => s.has(a) && s.has(b));
  }
  function detectCombos(ids, g) {
    const ings = ids.map((id) => ING[id]);
    const t = tasteTotals(ids, g);
    const cats = new Set(ings.map((i) => i.cat));
    const bad = pairsIn(ids, D.BAD_PAIRS);
    const out = [];
    if (t.sweet >= 3 && t.salty >= 2) out.push('sweetsalty');
    if (cats.has('sea') && cats.has('meat')) out.push('surfturf');
    if (t.spicy >= 3) out.push('spicy');
    if (t.umami >= 6) out.push('umami');
    if (ings.length >= 2 && ings.every((i) => i.rar >= 4)) out.push('luxury');
    if (bad.length >= 2) out.push('weird');
    return { combos: out, good: pairsIn(ids, D.GOOD_PAIRS), bad, tastes: t, cats: [...cats] };
  }

  // ───────────────────────── 유행 (v0.5.0: 여러 개, 한 가지 조건, 기간제) ─────────────────────────
  // g.trends = [{ id, start, dur }]. 시작한 날부터 dur일 동안 유행하고, 끝나면 새 유행으로 바뀐다.
  const trendDef = (id) => D.TRENDS.find((x) => x.id === id);
  // 요리(재료 id 목록)가 유행 조건을 채우는가
  function trendMatches(def, ids, g) {
    if (def.kind === 'place') return ids.some((id) => ING[id].place === def.place);
    if (def.kind === 'ing') return ids.includes(def.ing);
    if (def.kind === 'taste') return tasteTotals(ids, g)[def.taste] >= def.min;
    return false;
  }
  // 이 재료가 유행에 기여하는가 (재료 종류·특정 재료·그 맛을 내는 재료). UI 강조와 과열 시세에 쓴다
  function ingInTrend(def, ing) {
    if (def.kind === 'place') return ing.place === def.place;
    if (def.kind === 'ing') return ing.id === def.ing;
    if (def.kind === 'taste') return (ing.t[def.taste] || 0) >= 1;
    return false;
  }
  function trendPhase(t, day) {
    const age = day - t.start, left = t.start + t.dur - day;
    const name = age === 0 && t.dur >= 2 ? '태동' : (left === 1 && t.dur >= 3 ? '과열' : '유행');
    return { name, mult: D.TREND_PHASES[name], age, left };
  }
  const activeTrends = (g) => (g.trends || []).map((t) => ({ ...t, def: trendDef(t.id), phase: trendPhase(t, g.day) })).filter((t) => t.def);
  // 이 요리가 걸린 유행 목록과 합산 배율 (가장 높은 배율 + 겹칠 때마다 +B.trendCombo)
  function trendHits(g, rid) {
    const ids = dishIngs(g, rid);
    const hits = activeTrends(g).filter((t) => trendMatches(t.def, ids, g));
    const mult = hits.length ? Math.max(...hits.map((t) => t.phase.mult)) + B.trendCombo * (hits.length - 1) : 1;
    return { hits, mult: r2(mult) };
  }
  const trendMult = (g, rid) => trendHits(g, rid).mult;
  const ingTrendHits = (g, id) => activeTrends(g).filter((t) => ingInTrend(t.def, ING[id]));
  function pickTrend(g, taken) {
    const pool = D.TRENDS.filter((t) => !taken.includes(t.id));
    return pick(g, pool).id;
  }
  // v0.6.0 유행 기간은 1~6일로 제각각이다 (B.trendDurW 가중치). 짧게 끝날 수도, 길게 갈 수도 있다
  const rollTrendDur = (g) => wpick(g, B.trendDurW, (x) => x[1])[0];
  // v0.8.0 유행 개수: 1개로 시작해 trendStep 스테이지마다 1개씩 늘어난다 (최대 trendMax). 남은 일수는 화면에 보여 주지 않는다
  const trendCountFor = (g) => Math.min(B.trendMax, B.trendCount + Math.floor((stageOf(g) - 1) / B.trendStep));
  function initTrends(g) {
    g.trends = [];
    for (let i = 0; i < trendCountFor(g); i++) g.trends.push({ id: pickTrend(g, g.trends.map((t) => t.id)), start: g.day, dur: Math.max(2, rollTrendDur(g)) });   // 첫날은 태동을 보여 주려고 2일 이상
    return g.trends;
  }
  // 하루가 지날 때: 기간이 끝난 유행(또는 예정보다 일찍 식은 유행)을 빼고 새 유행으로 채운다.
  // 반환: { removed:[id], added:[id], faded:[id] }  faded = 예정보다 일찍 식은 것
  function rollTrends(g) {
    const faded = [], keep = [];
    (g.trends || []).forEach((t) => {
      const over = g.day >= t.start + t.dur;
      const early = !over && g.day > t.start && rand(g) < B.trendFade;
      if (early) faded.push(t.id);
      if (!over && !early) keep.push(t);
    });
    const removed = (g.trends || []).filter((t) => !keep.includes(t)).map((t) => t.id);
    const added = [];
    while (keep.length < trendCountFor(g)) {
      const id = pickTrend(g, [...keep.map((t) => t.id), ...removed]);
      keep.push({ id, start: g.day, dur: rollTrendDur(g) });
      added.push(id);
    }
    g.trends = keep;
    return { removed, added, faded };
  }

  // ───────────────────────── 판매 정산 (Balatro식 계산 과정) ─────────────────────────
  // ctx: { price, grades, quals, rid, customer:{kind,trait,loveWeird,pay}, mods, fever, apronStack, soupBonus, trendMult, trendName }
  // 반환: { lines:[{label, op, v}], total, tip, mult, cookMult, qualMult, goodCombos, weirdHate, satBonus, extraCount }
  function computeSale(g, ctx) {
    const ids = dishIngs(g, ctx.rid);
    const nExtra = extraCount(g, ctx.rid);
    const lines = [{ label: '메뉴가', op: '=', v: ctx.price }];
    const mods = ctx.mods || {};
    let flat = ctx.price;
    if (hasRelic(g, 'ladle') && ids.length >= 3) { flat += 30; lines.push({ label: '할머니의 국자', op: '+', v: 30 }); }
    if (hasRelic(g, 'register')) { const v = 4 * g.relics.length; flat += v; lines.push({ label: '황금 계산대', op: '+', v }); }

    let mult = 1;
    const mul = (label, v) => { mult *= v; lines.push({ label, op: '×', v: r2(v) }); };

    // 1) 조리 등급
    const gm = ctx.grades.map((x) => D.GRADES[x].mult);
    let cookMult = gm.reduce((s, v) => s + v, 0) / gm.length;
    const nP = ctx.grades.filter((x) => x === 'P').length;
    const nM = ctx.grades.filter((x) => x === 'M').length;
    if (mods.cookPow) cookMult = 1 + (cookMult - 1) * mods.cookPow;
    mul(`조리 ${ctx.grades.map((x) => D.GRADES[x].name[0]).join('')}`, cookMult);
    if (nP === ctx.grades.length && ctx.grades.length >= 2) { mul('완벽한 조리', 1.1); cookMult *= 1.1; }

    // 2) 재료 품질
    const qualMult = ctx.quals.length ? ctx.quals.reduce((s, v) => s + v, 0) / ctx.quals.length : 1;
    if (Math.abs(qualMult - 1) > 0.005) mul('재료 품질', qualMult);

    // 3) 궁합
    const info = detectCombos(ids, g);
    info.good.slice(0, 2).forEach(([a, b]) => mul(`궁합 ♥ ${ING[a].name.split(' ').pop()}+${ING[b].name.split(' ').pop()}`, 1.15));
    if (info.bad.length === 1) mul('궁합 ✕', 0.8);

    // 4) 족보
    let goodCombos = 0, weirdHate = false;
    const customer = ctx.customer || {};
    if (mods.noCombos) {
      if (info.combos.length) lines.push({ label: '왕의 규칙: 족보 무시', op: '×', v: 1 });
    } else {
      info.combos.forEach((cid) => {
        const c = D.COMBOS[cid];
        if (cid === 'weird') {
          if (customer.loveWeird) { mul('괴식 (오크 취향 저격!)', 3); goodCombos++; }
          else if (hasRelic(g, 'orcseal')) { mul('괴식 (족장의 인장)', 2); goodCombos++; }
          else { mul('괴식', c.mult); weirdHate = true; }
        } else { mul(c.name, c.mult); goodCombos++; }
      });
    }

    // 5) 트렌드·날씨·피버·유물
    if (ctx.trendMult > 1) mul(`유행: ${ctx.trendName || ''}`.trim(), ctx.trendMult);
    if (ctx.soupBonus && ids.some((id) => ING[id].place === 'sea')) mul('장마: 촉촉한 바다 요리', ctx.soupBonus);
    if (ctx.fever) mul('피버 타임', B.feverMult);
    if (hasRelic(g, 'apron') && ctx.apronStack > 0) mul(`광신도의 앞치마 ×${ctx.apronStack}`, 1 + 0.05 * ctx.apronStack);
    if (hasRelic(g, 'greedplate')) mul('탐욕의 금접시', 1.8);
    if (hasRelic(g, 'dice')) mul('도박사의 주사위', Math.round((0.5 + rand(g) * 2.5) * 10) / 10);
    if (customer.kind === 'goblin') mul('황금 고블린의 팁', D.SPECIALS.goblin.tip);
    if (customer.kind === 'boss') mul('보스 보상', customer.pay || 1);
    if (customer.party > 1 && customer.pay > 1) mul(`일행 ${customer.party}명 (${customer.pay}그릇)`, customer.pay);   // v0.6.0 손님 규모: 일행이 시킨 그릇 수만큼

    // 6) v0.4.0 돌발 손님: 조리가 PERFECT에 가까운지(cookMult 1.15 이상)로 갈린다
    let satBonus = 0;
    const power = customer.power || 1;                     // v0.6.0 손님 규모: 클수록 특성 효과가 커진다
    const great = cookMult >= 1.15;
    if (customer.trait === 'rude') {
      if (great) { mul('진상도 감동한 맛!', 1.3); satBonus = 0.4; } else { mul('진상: 값을 깎아 달라 난리!', 0.6); satBonus = -0.8; }
    } else if (customer.trait === 'gourmet') {
      if (nExtra > 0) { mul('미식가: 잡다한 재료를 간파했다', 0.6); satBonus = -1.2; }
      else if (great) { mul('미식가의 극찬!', 2.2); satBonus = 0.6; }
      else satBonus = -0.5;
      if (customer.wantOk === false) { mul('미식가: 입맛에 안 맞는다', 0.5); satBonus -= 1; }
      else if (customer.wantOk === true) { satBonus += 0.3; lines.push({ label: '미식가: 입맛에 딱 맞다', op: '+', v: 0.3 }); }
    }
    satBonus *= power;

    const floor = Math.round(ctx.price * 0.5);
    const total = Math.max(floor, Math.round(flat * mult));
    return { lines, total, tip: total - ctx.price, mult, cookMult, qualMult, goodCombos, weirdHate, nP, nM, combos: info.combos, satBonus, extraCount: nExtra };
  }

  // 반응 점수 1~5 (연속값). v0.6.0: 평균가 대비 가격(싸면 +, 비싸면 -)·숙련·메뉴 시너지가 점수에 들어간다
  function satisfaction(o) {
    const priceRel = o.priceRel != null ? o.priceRel : 1;
    let s = 3 + (o.cookMult - 1) * 4 + (o.qualMult - 1) * 2 + 0.35 * o.goodCombos - 1.2 * (1 - o.patienceLeft);
    s += clamp(-B.priceScoreSlope * (priceRel - 1), B.priceScoreMin, B.priceScoreMax);
    s += B.masteryScore * (o.mastery || 0) + B.synergyScore * (o.synergyCount || 0) + (o.decor || 0);   // v0.7.0 인테리어
    if (o.weirdHate) s -= 1.5;
    s -= B.variantSatPenalty * (o.extraCount || 0);   // 레시피에 없는 재료가 많을수록 반응이 나빠진다
    if (o.nonRecipe) s += o.flairScore != null ? o.flairScore : -B.nonRecipeSat;   // v0.8.0 논레시피는 개성 점수(대히트 +1.0 / 무난 +0.2 / 실패작 -0.8)
    s += o.likeBonus || 0;   // 취향 저격
    s += o.satBonus || 0;
    return clamp(s, 1, 5);
  }
  // 점수를 중심으로 한 종 모양 확률로 5단계 반응 확률을 만든다: [매우불만족, 불만족, 보통, 만족, 매우만족]
  function reactionProbs(score) {
    const w = [1, 2, 3, 4, 5].map((k) => Math.exp(-((k - score) ** 2) / (2 * B.reactSigma ** 2)));
    const sum = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / sum);
  }
  function rollReaction(g, score) {
    const p = reactionProbs(score);
    let r = rand(g);
    for (let i = 0; i < 5; i++) { r -= p[i]; if (r < 0) return i + 1; }
    return 5;
  }
  // ── 평판 레벨 (v0.6.0): 호감도를 쌓으면 레벨이 오른다. 레벨은 내려가지 않고, 평판 별점(g.rep)은 레벨에서 정해진다
  const repLevelOf = (fav) => { let lv = 1; B.favLevels.forEach((th, i) => { if (fav >= th) lv = i + 1; }); return lv; };
  function repOf(fav) {
    const lv = repLevelOf(fav), n = B.favLevels.length;
    const frac = lv >= n ? 0 : (fav - B.favLevels[lv - 1]) / (B.favLevels[lv] - B.favLevels[lv - 1]);
    return r2(B.repMin + (B.repMax - B.repMin) * (lv - 1 + frac) / (n - 1));
  }
  // 호감도를 더하고(음수면 빼되 현재 레벨의 시작점 밑으로는 안 내려감) 레벨·평판을 갱신한다. 반환 { lv, lvUp, fav, rep }
  function addFav(g, pts) {
    if (g.fav == null) g.fav = 0;
    const before = repLevelOf(g.fav);
    g.fav = Math.max(B.favLevels[before - 1], g.fav + pts);
    g.repLv = repLevelOf(g.fav);
    g.rep = repOf(g.fav);
    return { lv: g.repLv, lvUp: g.repLv > before, fav: g.fav, rep: g.rep };
  }
  const favNext = (g) => { const lv = repLevelOf(g.fav || 0); return lv >= B.favLevels.length ? null : { need: B.favLevels[lv], from: B.favLevels[lv - 1], lv: lv + 1 }; };
  // 반응 단계가 올리는 호감도 (손님 규모 power 배)
  const favGain = (level, power = 1) => B.reactFav[level - 1] * power;

  // ───────────────────────── 손님 수·도착 시각 ─────────────────────────
  // v0.7.0 손님 수: 기본 + 평판 레벨 + 팔로워 + 간판 레벨, 여기에 신장개업·홍보·이벤트·비기 배율.
  //   (v0.6.0: 8 + 팔로워/50 에 평판 배율 0.6+0.2×평판 → 신장개업 뒤 하루 8~13명이라 장사가 비었다)
  // v0.7.0 팔로워 효과는 점점 줄어들고 상한이 있다 (100명 +4, 400명 +8, 900명 이상 +12)
  const followerVisitors = (g) => Math.min(B.followerCap, Math.floor(Math.sqrt(Math.max(0, g.followers || 0)) * B.followerK));
  function visitorCount(g) {
    const lv = g.repLv || 1;
    const base = B.visitBase + B.visitPerLv * (lv - 1) + followerVisitors(g) + B.signPer * upLv(g, 'sign');
    const open = B.openingBuff[g.day - 1] || 1;
    const mk = (MKT[g.marketing] || MKT.none).mult;
    const ev = (g.today && g.today.visitMult) || 1;
    const relicM = (hasRelic(g, 'lute') ? 1.15 : 1) * (hasRelic(g, 'greedplate') ? 0.8 : 1) * (hasRelic(g, 'bell') ? 1.2 : 1) * (hasRelic(g, 'lantern') ? 1.1 : 1);
    const criticM = (g.buffs && g.buffs.criticDays > 0) ? 1.6 : 1;
    const n = Math.max(3, Math.round(base * open * mk * ev * relicM * criticM) + (hasRelic(g, 'banner') ? 3 : 0));
    return { n, parts: { base: r2(base), lv, open, mk, ev, relicM: r2(relicM), criticM, sign: upLv(g, 'sign') } };
  }
  // 점심(0.17)·저녁(0.70) 두 번의 몰림 + 약간의 균등 분포. 반환값은 장사 시간 대비 비율(0~1)
  function arrivalSchedule(g, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = rand(g);
      let t;
      if (r < 0.4) t = 0.17 + gauss(g) * 0.07;
      else if (r < 0.85) t = 0.7 + gauss(g) * 0.09;
      else t = rand(g) * 0.9;
      out.push(clamp(t, 0.02, 0.9));
    }
    return out.sort((a, b) => a - b);
  }

  // ───────────────────────── 시장·창고 ─────────────────────────
  const rollQuality = (g) => wpick(g, [1, 2, 3, 4, 5], (q) => D.QUALITY_WEIGHTS[q]);
  // 희귀 상점 (5~1등급, id 5~9): 등급이 높을수록 드물게, 유행에 걸린 재료는 더 자주 진열된다. 시세에는 수요가 반영된다
  function rollSpecial(g, opt = {}) {
    const pool = D.INGREDIENTS.filter((i) => i.rar >= (opt.minRar != null ? opt.minRar : B.rareMinRar));
    const ing = wpick(g, pool, (i) => D.RARITY[i.rar].weight * (demandMult(g, i) > 1 ? 1.5 : 1));
    const q = rollQuality(g);
    const mut = rand(g) < B.mutationChance * (hasRelic(g, 'clover') ? 3 : 1) ? 'golden' : null;
    const [a, b] = D.RARITY[ing.rar].qty;
    let price = marketPrice(g, ing.id, q, mut);
    if (opt.discount) price = Math.max(1, Math.round(price * opt.discount));
    return { id: ing.id, q, mut, qty: rint(g, a, b), price, merchant: !!opt.merchant };
  }
  function genRare(g) {
    const out = [];
    for (let k = 0; k < B.rareSlots; k++) out.push(rollSpecial(g));
    if (g.today && g.today.merchant) out.push(rollSpecial(g, { discount: 0.5, merchant: true }));
    return out;
  }
  // ── v0.8.0 파밍: 장소(밭·목장·바다)를 '한 번에' 뽑는다 (main.js farmDrawAll · 슬롯 연출). 뽑힌 재료는 바로 창고로 간다 ──
  //   · 재료는 스테이지마다 해금된다 (ING.stage). 낮은 등급부터 몇 가지만 나오고 스테이지가 오를수록 종류가 늘어난다 (5등급 이상은 스테이지와 무관: 대박·희귀 상점)
  //   · 정규 뽑기 등급 상한 = maxRarBase + 장소 Lv × maxRarPerLv. 높은 등급일수록 뽑기 Lv가 오를 때 (1+hiBoost·Lv)^(등급-2) 배로 잘 나온다
  //   · 상한보다 높은 등급은 대박(jackpot)으로만 나온다. 한 번 뽑을 때 같은 재료는 한 묶음으로 합친다 (종류 보장 없음)
  const PLACE_KEYS = ['farm', 'ranch', 'sea'];
  const ingStage = (id) => ING[id].stage || 1;
  const stageUnlocked = (g, id) => ING[id].rar >= 5 || ingStage(id) <= stageOf(g);
  const drawCeil = (g, place) => Math.min(B.farm.weight.length - 1, B.farm.maxRarBase + B.farm.maxRarPerLv * upLv(g, place));
  const farmPool = (g, place) => D.INGREDIENTS.filter((i) => i.place === place && i.rar <= drawCeil(g, place) && stageUnlocked(g, i.id));
  const jackpotPool = (g, place) => D.INGREDIENTS.filter((i) => i.place === place && i.rar > drawCeil(g, place) && stageUnlocked(g, i.id));
  function farmSpec(g, place) {
    const lv = upLv(g, place), F = B.farm;
    return { lv, items: F.items[place] + F.itemsPerLv * lv, qtyMult: 1 + F.qtyPerLv * lv, jackpot: F.jackpot + F.jackpotPerLv * lv, draws: lv >= F.twiceLv ? 2 : 1, ceil: drawCeil(g, place) };
  }
  const farmDrawsLeft = (g, place) => farmSpec(g, place).draws - ((g.farmUsed && g.farmUsed[place]) || 0);
  // 등급별 뽑기 가중치 (뽑기 Lv가 높을수록 높은 등급이 잘 나온다). 반환: [{ing, w}]
  function farmWeights(g, place) {
    const F = B.farm, lv = upLv(g, place);
    const useful = new Set();
    Object.keys(g.known || {}).forEach((rid) => { try { dishIngs(g, rid).forEach((id) => useful.add(id)); } catch (e) { /* 지워진 레시피 */ } });
    Object.values(g.clues || {}).forEach((c) => (c.rev || []).forEach((id) => useful.add(id)));
    return farmPool(g, place).map((i) => ({ ing: i, w: F.weight[i.rar] * (i.rar >= 3 ? Math.pow(1 + F.hiBoost * lv, i.rar - 2) : 1) * (useful.has(i.id) ? F.menuBoost : 1) }));
  }
  function farmDraw(g, place) {
    const sp = farmSpec(g, place), jp = jackpotPool(g, place);
    const left = farmWeights(g, place);
    const picks = [];
    for (let k = 0; k < sp.items; k++) {
      if (!left.length) break;   // 종류가 모자라면 있는 만큼만 (같은 재료 중복 없음)
      const x = wpick(g, left, (e) => e.w);
      picks.push(x.ing);
      left.splice(left.indexOf(x), 1);
    }
    const out = [];
    picks.forEach((ing) => {
      const [a, b] = B.farm.qty[ing.rar];
      out.push({ id: ing.id, q: ing.rar === 0 ? 2 : rollQuality(g), qty: Math.max(1, Math.round(rint(g, a, b) * sp.qtyMult)), jackpot: false });
      if (jp.length && rand(g) < sp.jackpot) {
        const j = wpick(g, jp, (i) => D.RARITY[i.rar].weight);
        out.push({ id: j.id, q: rollQuality(g), qty: 1, jackpot: true });
      }
    });
    const merged = [];
    out.forEach((x) => { const m = merged.find((y) => y.id === x.id && y.q === x.q); if (m) m.qty += x.qty; else merged.push({ ...x }); });
    return merged.sort((a, b) => ING[b.id].rar - ING[a.id].rar || a.id.localeCompare(b.id));
  }
  // 한 번에 뽑기: 남은 횟수가 있는 모든 장소를 차례로 뽑는다. 반환: { place: [[items], [items]...] } (장소별 한 판씩). farmUsed 갱신·창고 반영은 호출자
  // v0.9.0 첫 뽑기(g.drawnOnce 가 없을 때): 장소마다 '가장 낮은 등급(0)' 재료를 종류별로 딱 1묶음(수량 FIRST_QTY)씩만 준다. 대박·높은 등급·중복 없음
  const FIRST_QTY = 2;
  const firstDrawPool = (g, place) => { const lo = Math.min(...D.INGREDIENTS.filter((i) => i.place === place && stageUnlocked(g, i.id)).map((i) => i.rar)); return D.INGREDIENTS.filter((i) => i.place === place && i.rar === lo && stageUnlocked(g, i.id)); };
  function firstDraw(g, place) { return firstDrawPool(g, place).map((i) => ({ id: i.id, q: 2, qty: FIRST_QTY, jackpot: false })); }
  function farmDrawAll(g) {
    const out = {};
    if (!g.drawnOnce) { PLACE_KEYS.forEach((pl) => { out[pl] = [firstDraw(g, pl)]; }); return out; }
    PLACE_KEYS.forEach((pl) => {
      const n = farmDrawsLeft(g, pl);
      out[pl] = [];
      for (let k = 0; k < n; k++) out[pl].push(farmDraw(g, pl));
    });
    return out;
  }
  const farmKinds = (items) => [...new Set(items.map((x) => ING[x.id].cat))];
  // ── v0.7.0 식료품 상점: 평판 레벨이 연 등급까지의 10~6등급 재료를 수량 제한 없이 판다 (유행 수요·이벤트·시세 변동 반영) ──
  const repReward = (lv) => D.REP_LEVELS[Math.max(0, Math.min(D.REP_LEVELS.length, lv) - 1)];
  const shopRarMax = (g) => repReward(g.repLv || 1).shopRar;
  const rareOpen = (g) => D.REP_LEVELS.some((r) => r.rare && (g.repLv || 1) >= r.lv);
  const shopStock = (g) => D.INGREDIENTS.filter((i) => inShop(g, i.id)).sort((a, b) => a.rar - b.rar || PLACE_KEYS.indexOf(a.place) - PLACE_KEYS.indexOf(b.place) || a.price - b.price);
  const shopPrice = (g, id) => marketPrice(g, id, B.shopQ);
  // v0.8.0 식료품 상점도 스테이지 해금을 따른다 (낮은 등급 몇 가지로 시작해 스테이지마다 늘어난다)
  const inShop = (g, id) => ING[id].rar <= shopRarMax(g) && stageUnlocked(g, id);
  // 재료를 어디서 구할 수 있는가 (툴팁·재료 정보). lines: [{ok, text}], drawNow/shopNow/rareNow
  function ingSources(g, id) {
    const ing = ING[id], F = B.farm, lv = upLv(g, ing.place), st = stageOf(g), lines = [];
    const needLv = Math.max(0, Math.ceil((ing.rar - F.maxRarBase) / F.maxRarPerLv));
    const maxLv = (UP[ing.place] || { max: 4 }).max;
    const regular = ing.rar <= F.weight.length - 1 && needLv <= maxLv;
    const stOk = stageUnlocked(g, id), lvOk = lv >= needLv;
    const drawNow = regular && stOk && lvOk;
    const place = D.PLACES[ing.place];
    if (drawNow) lines.push({ ok: true, text: `${place} 뽑기에서 나와요${lv < maxLv && ing.rar >= 3 ? ` (뽑기 Lv이 오르면 더 잘 나와요)` : ''}` });
    else if (regular && !stOk) lines.push({ ok: false, text: `${place} 뽑기: 스테이지 ${ingStage(id)}부터 나와요` });
    else if (regular && !lvOk) lines.push({ ok: false, text: `${place} 뽑기: ${place} 가게 확장 Lv${needLv}부터 나와요` });
    const jackNow = stOk && ing.rar > drawCeil(g, ing.place);
    if (jackNow) lines.push({ ok: true, text: `${place} 뽑기 '대박'으로 가끔 나와요` });
    const needRep = (D.REP_LEVELS.find((r) => r.shopRar >= ing.rar) || {}).lv || 0;
    const shopNow = inShop(g, id);
    if (shopNow) lines.push({ ok: true, text: '식료품 상점에서 살 수 있어요' });
    else if (needRep && ing.rar < B.rareMinRar && !stOk) lines.push({ ok: false, text: `식료품 상점: 스테이지 ${ingStage(id)}부터` });
    else if (needRep && ing.rar < B.rareMinRar) lines.push({ ok: false, text: `식료품 상점: 평판 Lv${needRep}부터` });
    const rareNow = ing.rar >= B.rareMinRar;
    if (rareNow) lines.push({ ok: rareOpen(g), text: rareOpen(g) ? '희귀 상점·떠돌이 상인이 가끔 팔아요' : `희귀 상점·떠돌이 상인(평판 Lv${(D.REP_LEVELS.find((r) => r.rare) || {}).lv}부터)` });
    if (!lines.length) lines.push({ ok: false, text: '지금은 구할 방법이 없어요' });
    return { lines, drawNow, jackNow, shopNow, rareNow, stage: ingStage(id), needLv, needRep, obtainable: drawNow || shopNow || (rareNow && rareOpen(g)) };
  }


  // ── v0.7.0 가게 확장 (다단계). g.upgrades[id] = 현재 레벨(0부터) ──
  const UP = Object.fromEntries(D.UPGRADES.map((u) => [u.id, u]));
  const upLv = (g, id) => { const v = g && g.upgrades && g.upgrades[id]; return typeof v === 'number' ? v : (v ? 1 : 0); };
  const seatCount = (g) => 4 + 2 * upLv(g, 'tables');
  const menuSlotCount = (g) => 4 + upLv(g, 'menu');
  const staffSpec = (g) => D.STAFF[upLv(g, 'staff')] || null;
  const fridgeRate = (g) => [1, 0.66, 0.5, 0.33][upLv(g, 'fridge')];
  const stoveZone = (g) => 1 + 0.08 * upLv(g, 'stove');
  const decorScore = (g) => 0.1 * upLv(g, 'decor');
  const decorPatience = (g) => 1 + 0.06 * upLv(g, 'decor');
  // 레벨 lv의 효과 문구
  function upEffect(id, lv) {
    const F = B.farm;
    switch (id) {
      case 'tables': return `좌석 ${4 + 2 * lv}석`;
      case 'menu': return `메뉴 ${4 + lv}칸`;
      case 'sign': return lv ? `손님 +${B.signPer * lv}명` : '간판 없음';
      case 'decor': return lv ? `반응 점수 +${(0.1 * lv).toFixed(1)} · 인내심 +${6 * lv}%` : '기본 인테리어';
      case 'stove': return lv ? `판정 범위 +${8 * lv}%` : '기본 화덕';
      case 'fridge': return lv ? `신선도 하루 -${[1, 0.66, 0.5, 0.33][lv]}` : '냉장고 없음 (하루 -1)';
      case 'staff': { const st = D.STAFF[lv]; return st ? `숙련 Lv${st.minMastery}+ 요리 · ${st.sec}초${st.perfect ? ` · PERFECT ${Math.round(st.perfect * 100)}%` : ''} · 일급 ${st.wage}G` : '알바 없음'; }
      default: return `뽑기 ${F.items[id] + F.itemsPerLv * lv}묶음 · 수량 ×${(1 + F.qtyPerLv * lv).toFixed(2)} · ${10 - Math.min(F.weight.length - 1, F.maxRarBase + F.maxRarPerLv * lv)}등급까지 · 대박 ${Math.round((F.jackpot + F.jackpotPerLv * lv) * 1000) / 10}%${lv >= F.twiceLv ? ' · 하루 2번' : ''}`;
    }
  }
  // 다음 단계 정보: { lv, max, cost, rep, locked(평판 부족), can }
  function upInfo(g, id) {
    const u = UP[id], lv = upLv(g, id);
    if (lv >= u.max) return { id, lv, max: true, now: upEffect(id, lv) };
    const cost = u.cost[lv], rep = u.rep[lv];
    const locked = (g.repLv || 1) < rep;
    return { id, lv, max: false, cost, rep, locked, can: !locked && g.gold >= cost, now: upEffect(id, lv), next: upEffect(id, lv + 1) };
  }
  function buyUpgrade(g, id) {
    const inf = upInfo(g, id);
    if (inf.max) return { error: 'max', inf };
    if (inf.locked) return { error: 'rep', inf };
    if (g.gold < inf.cost) return { error: 'gold', inf };
    g.gold -= inf.cost;
    g.upgrades[id] = inf.lv + 1;
    return { ok: true, inf, lv: inf.lv + 1 };
  }
  function addInv(g, id, qty, q = 2, mut = null, paid = null) {
    const fresh = ING[id].shelf;
    const unit = paid == null ? marketPrice(g, id, q, mut) : paid;
    const lot = g.inv.find((l) => l.id === id && l.q === q && l.mut === mut && l.fresh === fresh);
    if (lot) { lot.paid = (lot.paid * lot.qty + unit * qty) / (lot.qty + qty); lot.qty += qty; }
    else g.inv.push({ id, q, mut, qty, fresh, paid: unit });
    g.codex = g.codex || { ings: {}, species: {} };
    g.codex.ings[id] = true;
  }
  // 재료 판매 (v0.6.0): 창고의 한 칸(lot)에서 n개를 상점 매입가로 판다
  function sellLot(g, idx, n) {
    const lot = g.inv[idx];
    if (!lot || n < 1) return { error: 'none' };
    const k = Math.min(n, lot.qty), unit = sellPrice(g, lot.id, lot.q, lot.mut);
    lot.qty -= k;
    if (lot.qty <= 0) g.inv.splice(idx, 1);
    g.gold += unit * k;
    return { id: lot.id, qty: k, unit, total: unit * k };
  }
  const invCount = (g, id) => g.inv.reduce((s, l) => (l.id === id ? s + l.qty : s), 0);
  function servingsPossible(g, ids, portions = 1) {
    const need = {};
    ids.forEach((id) => { need[id] = (need[id] || 0) + portions; });
    return Math.min(...Object.entries(need).map(([id, n]) => Math.floor(invCount(g, id) / n)));
  }
  // 신선도가 낮은 것부터 꺼낸다(선입선출). 꺼낸 단위들의 {q, mut, fresh} 배열을 돌려준다
  function takeIngredient(g, id, n = 1) {
    const taken = [];
    const lots = g.inv.filter((l) => l.id === id && l.qty > 0).sort((a, b) => a.fresh - b.fresh);
    for (const lot of lots) {
      while (lot.qty > 0 && taken.length < n) { lot.qty--; taken.push({ q: lot.q, mut: lot.mut, fresh: lot.fresh }); }
      if (taken.length >= n) break;
    }
    g.inv = g.inv.filter((l) => l.qty > 0);
    return taken;
  }
  const unitSat = (u) => D.QUALITY_SAT[u.q] * (u.mut === 'golden' ? 2 : 1) * (u.fresh <= 1 ? 0.9 : 1);
  function nightDecay(g) {
    const rate = fridgeRate(g);   // v0.7.0 냉장고 레벨
    const spoiled = [];
    g.inv.forEach((l) => {
      if (ING[l.id].shelf >= 99) return;
      l.fresh = r2(l.fresh - rate);
      if (l.fresh <= 0) spoiled.push({ id: l.id, qty: l.qty });
    });
    g.inv = g.inv.filter((l) => ING[l.id].shelf >= 99 || l.fresh > 0);
    return spoiled;
  }
  function driftPrices(g) {
    g.marketMult = g.marketMult || {};
    D.INGREDIENTS.forEach((i) => {
      const m = g.marketMult[i.id] || 1;
      g.marketMult[i.id] = r2(clamp(m + (1 - m) * 0.25 + gauss(g) * 0.06, 0.6, 1.8));
    });
    g.priceMods = (g.priceMods || []).map((p) => ({ ...p, days: p.days - 1 })).filter((p) => p.days > 0);
  }

  // ───────────────────────── 연구 (v0.4.0) ─────────────────────────
  // 구성 재료(1개 이상, 제한 없음) + 맛내는 재료(0개 이상). 조리법도 단계도 없다.
  //  1) 레시피와 재료가 정확히 같다 → 그 레시피 발견 ({ found }) / 이미 안다 ({ already })
  //  2) 레시피의 재료를 모두 담고 있는데 다른 재료가 더 있다 → '이상한 ○○' 변형 레시피 ({ variant })
  //     (여러 레시피에 걸리면 재료가 가장 많은 레시피를 기준으로 한다)
  //  3) 어느 레시피도 아니다 → 가장 가까운 미발견 레시피와 비교한 힌트 ({ marks, seasonMarks, sim, ... })
  const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
  const subsetOf = (small, big) => small.every((x) => big.includes(x));
  const VARIANT_WORDS = ['이상한', '수상한', '요상한', '해괴한', '정체불명', '묘한', '기묘한'];
  const variantId = (base, extras) => `${base}~${[...extras].sort().join('+')}`;
  // ───────────────────────── v0.8.0 조리법 (g.techs = { id: 레벨 }) ─────────────────────────
  //  처음엔 굽기·썰기·끓이기만 가지고, 나머지는 상점에서 산다. 조리법 레벨이 오르면 그 미니게임이 어려워지고(minigames.js) 요리 평균가가 조금 오른다
  const startTechs = () => Object.fromEntries(D.TECH_ORDER.filter((t) => D.TECH[t].start).map((t) => [t, 1]));
  const techLv = (g, id) => ((g && g.techs) || startTechs())[id] || 0;
  const techOwned = (g, id) => techLv(g, id) > 0;
  const ownedTechs = (g) => D.TECH_ORDER.filter((t) => techOwned(g, t));
  function techPriceMult(g, rid) {
    const ts = (recOf(g, rid) || {}).techs || [];
    if (!ts.length) return 1;
    return 1 + B.tech.priceLv * (ts.reduce((s, t) => s + Math.max(0, techLv(g, t) - 1), 0) / ts.length);
  }
  // 조리법 상태: 못 가졌으면 { owned:false, price, rep, locked, can }, 가졌으면 { owned:true, lv, max, cost, rep, locked, can }
  function techInfo(g, id) {
    const T = D.TECH[id], lv = techLv(g, id), rl = g.repLv || 1;
    if (!lv) { const locked = rl < (T.rep || 1); return { id, owned: false, lv: 0, price: T.price, rep: T.rep || 1, locked, can: !locked && g.gold >= T.price }; }
    if (lv >= D.TECH_MAX) return { id, owned: true, lv, max: true };
    const cost = D.TECH_UP.cost[lv - 1], rep = D.TECH_UP.rep[lv - 1], locked = rl < rep;
    return { id, owned: true, lv, max: false, cost, rep, locked, can: !locked && g.gold >= cost };
  }
  function buyTech(g, id) {
    const inf = techInfo(g, id);
    if (inf.owned) return { error: 'owned', inf };
    if (inf.locked) return { error: 'rep', inf };
    if (g.gold < inf.price) return { error: 'gold', inf };
    g.gold -= inf.price;
    g.techs = g.techs || startTechs();
    g.techs[id] = 1;
    return { ok: true, inf, lv: 1 };
  }
  function enhanceTech(g, id) {
    const inf = techInfo(g, id);
    if (!inf.owned) return { error: 'none', inf };
    if (inf.max) return { error: 'max', inf };
    if (inf.locked) return { error: 'rep', inf };
    if (g.gold < inf.cost) return { error: 'gold', inf };
    g.gold -= inf.cost;
    g.techs[id] = inf.lv + 1;
    return { ok: true, inf, lv: inf.lv + 1 };
  }
  // 레시피 표기: '굽기 LV2 + 썰기 LV1' (재료는 화면에서 따로)
  const techText = (g, techs) => sortTechs(techs).map((t) => `${D.TECH[t].name} LV${techLv(g, t) || 1}`).join(' + ');

  // ───────────────────────── v0.8.0 논레시피 개성 (FLAIR) ─────────────────────────
  //  논레시피는 등록할 때 '대히트 / 무난 / 실패작' 중 하나로 굴려진다. 맛이 다채롭고 궁합이 좋고 조리법이 많을수록 대히트가 잘 나온다.
  //  [개량](재료 1개씩 + 골드)으로 다시 굴릴 수 있고(할 때마다 대히트 확률 +refineStep 누적), 손님의 취향(좋아하는 종류)을 맞추면 '취향 저격' 보너스가 붙는다.
  //  → 비싼 재료 없이도 싼 재료를 잘 섞어 대히트를 노리는 '저비용 전략'. 아이템: 즉흥 요리사의 모자·비밀 요리 노트·시식가의 반지
  const flairOf = (g, rid) => (g && g.custom && g.custom[rid] && g.custom[rid].flair) || 'fine';
  function flairProbs(g, ids, techs, pity = 0) {
    const N = B.nr, t = tasteTotals(ids, g);
    const nTaste = Object.values(t).filter((v) => v >= 1).length;
    const good = pairsIn(ids, D.GOOD_PAIRS).length, bad = pairsIn(ids, D.BAD_PAIRS).length;
    const harm = clamp(N.tasteStep * (nTaste - 2) + N.goodPair * good - N.badPair * bad + N.techStep * ((techs || []).length - 1), N.harmMin, N.harmMax);
    const imp = hasRelic(g, 'improvhat');
    const hit = clamp(N.hit + harm + pity + (imp ? 0.2 : 0), N.probMin, N.probMax);
    let flop = clamp(N.flop - harm - pity - (imp ? 0.15 : 0), N.probMin, N.probMax);
    if (hit + flop > 0.95) flop = 0.95 - hit;
    return { hit, flop, fine: 1 - hit - flop, harm, nTaste, good, bad };
  }
  function rollFlair(g, ids, techs, pity = 0) {
    const pr = flairProbs(g, ids, techs, pity);
    const once = () => { const x = rand(g); return x < pr.hit ? 'hit' : x < pr.hit + pr.flop ? 'flop' : 'fine'; };
    let f = once();
    if (f === 'flop' && hasRelic(g, 'tastering')) f = once();
    return f;
  }
  const nrScore = (g, rid) => D.FLAIR[flairOf(g, rid)].score + (hasRelic(g, 'tastering') ? 0.3 : 0);
  // 취향 저격: 손님이 좋아하는 종류(likes)의 재료가 들어 있을수록 반응 점수 +likeEach (최대 likeMax)
  const nrLike = (ids, likes) => clamp(B.nr.likeEach * (ids || []).filter((id) => likes && likes[ING[id].cat]).length, 0, B.nr.likeMax);
  const refineInfo = (g, rid) => {
    const c = g.custom && g.custom[rid];
    if (!c || !c.nonrecipe) return null;
    const gold = Math.round(c.avg * B.nr.refineGold), pity = B.nr.refineStep * (c.refines || 0);
    const missing = c.ings.filter((id) => invCount(g, id) < 1);
    return { gold, pity, missing, can: !missing.length && g.gold >= gold, odds: flairProbs(g, c.ings, c.techs, pity + B.nr.refineStep) };
  };
  function refine(g, rid) {
    const inf = refineInfo(g, rid);
    if (!inf) return { error: 'none' };
    if (inf.missing.length) return { error: 'ing', inf };
    if (g.gold < inf.gold) return { error: 'gold', inf };
    const c = g.custom[rid];
    g.gold -= inf.gold;
    c.ings.forEach((id) => takeIngredient(g, id, 1));
    c.refines = (c.refines || 0) + 1;
    const from = c.flair || 'fine';
    c.flair = rollFlair(g, c.ings, c.techs, B.nr.refineStep * c.refines);
    return { ok: true, from, to: c.flair, refines: c.refines, gold: inf.gold };
  }
  // ───────────────────────── v0.8.0 레시피 세트 구매 ─────────────────────────
  //  레시피 한 접시에 드는 재료를 n인분씩 식료품 상점에서 한꺼번에 산다. 상점에 없는 재료가 있으면 세트를 살 수 없다 (missing)
  function setPlan(g, rid, n = 5) {
    const r = recOf(g, rid);
    const ids = [...new Set(dishIngs(g, rid))];
    const lines = ids.map((id) => ({ id, qty: n, avail: inShop(g, id), price: shopPrice(g, id) }));
    const total = lines.reduce((s, l) => s + (l.avail ? l.price * l.qty : 0), 0);
    return { rid, n, lines, total, missing: lines.filter((l) => !l.avail).map((l) => l.id), ok: lines.every((l) => l.avail), name: r.name };
  }

  // v0.8.0: 재료 + 조리법(1개 이상, 가진 것만)으로 조합한다. 같은 재료라도 조리법이 다르면 다른 요리다.
  //   반환: { already } | { found } | { variant } | { nonrecipe, hint } | { error }
  const sortTechs = (arr) => [...new Set(arr)].sort((a, b) => D.TECH_ORDER.indexOf(a) - D.TECH_ORDER.indexOf(b));
  const techKey = (techs) => sortTechs(techs).join('+');
  function research(g, idsIn, techsIn) {
    const ids = [...new Set(idsIn)].sort();
    const techs = sortTechs(techsIn || ['grill']);
    if (ids.length < 1) return { error: 'count' };
    if (ids.some((id) => !ING[id])) return { error: 'role' };
    if (!techs.length || techs.some((t) => !D.TECH[t] || !techOwned(g, t))) return { error: 'tech' };
    const known = g.known || {};
    const tossed = g.discarded || {};   // v0.7.0 등록하지 않고 버린 변형·논레시피 조합 → 다시 실험해도 재료를 쓰지 않는다
    const sameT = (r) => sameSet(r.techs || ['grill'], techs);
    const exact = D.RECIPES.find((r) => sameSet(r.ings, ids) && sameT(r));
    if (exact) return known[exact.id] ? { already: exact.id } : { found: exact.id };
    // 변형: 재료를 모두 담고 조리법이 같은 레시피 중 가장 큰 것
    const subs = D.RECIPES.filter((r) => sameT(r) && subsetOf(r.ings, ids));
    if (subs.length) {
      const base = subs.reduce((a, b) => (b.ings.length > a.ings.length ? b : a));
      const extras = ids.filter((x) => !base.ings.includes(x));
      const vid = variantId(base.id, extras);
      if (known[vid]) return { already: vid };
      if (tossed[vid]) return { discarded: vid };
      return { variant: { id: vid, base: base.id, extras, ings: ids, seasons: [] } };
    }
    // 어느 레시피도 아님 → 논레시피로 등록할 수 있고, 가장 가까운 미발견 레시피와 비교한 힌트를 함께 준다
    const nid = `nr~${ids.join('+')}|${techKey(techs)}`;
    if (known[nid]) return { already: nid };
    if (tossed[nid]) return { discarded: nid };
    const avg = Math.max(8, Math.round(ids.reduce((s, id) => s + ING[id].price, 0) * B.nonRecipeMult));
    const out = { nonrecipe: { id: nid, ings: ids, techs, avg, odds: flairProbs(g, ids, techs) } };
    const pool = D.RECIPES.filter((r) => !known[r.id]);
    let best = null, bestScore = 0;
    pool.forEach((r) => {
      const hit = ids.filter((x) => r.ings.includes(x)).length;
      const thit = techs.filter((t) => (r.techs || []).includes(t)).length;
      const score = hit * 10 + thit * 3 - Math.abs(r.ings.length - ids.length);
      if (hit > 0 && score > bestScore) { best = r; bestScore = score; }
    });
    if (best) {
      const hits = ids.filter((x) => best.ings.includes(x)).length;
      const rt = best.techs || ['grill'];
      out.hint = {
        target: best.id, sim: Math.round((100 * hits) / Math.max(best.ings.length, ids.length)),
        marks: ids.map((id) => (best.ings.includes(id) ? 'hit' : 'miss')), missing: best.ings.filter((x) => !ids.includes(x)).length,
        techMarks: techs.map((t) => (rt.includes(t) ? 'hit' : 'miss')), techMissing: rt.filter((t) => !techs.includes(t)).length,
      };
    }
    return out;
  }
  // 변형 레시피 이름: '이상한' 같은 키워드 + 원래 레시피 이름
  const variantName = (g, base) => `${pick(g, VARIANT_WORDS)} ${REC[base].name}`;

  // ───────────────────────── 단서 (v0.4.0) ─────────────────────────
  // 손님이 가끔 레시피 재료 '일부'만 흘린다. 같은 레시피의 단서를 또 들으면 하나씩 더 알게 된다.
  //  - 재료가 2개 이상인 레시피: 처음 1개, 이후 하나씩 (전부는 알려 주지 않고 마지막 1개는 직접 찾아야 한다)
  //  - 재료가 1개인 레시피: 그 재료의 '종류'만 알려 준다
  // g.clues[rid] = { rev: [드러난 재료 id] }  반환: { rid, items, rev, total, isNew, catOnly } | null
  const clueItems = (r) => r.ings.concat(r.seasons || []);
  // v0.6.0: 한 레시피에서 알려 주는 재료는 전체의 50% '미만'까지다 (재료 n개 → 최대 ceil(n/2)-1개, 단 2개 이상이면 최소 1개)
  const clueCap = (n) => (n >= 2 ? Math.max(1, Math.ceil(n / 2) - 1) : 0);
  // v0.8.0 단서: 지금 구할 수 있는 재료로 만드는(조리법도 가졌거나 살 수 있는) 레시피 단서를 우선한다 (BAL.clue.feasible 확률)
  const obtainableNow = (g, id) => ingSources(g, id).obtainable;
  function recipeFeasible(g, r) {
    return clueItems(r).every((id) => obtainableNow(g, id)) && (r.techs || ['grill']).every((t) => techOwned(g, t) || (g.repLv || 1) >= (D.TECH[t].rep || 1));
  }
  // 스테이지별 단서 최소 개수: g.clueStat = { stage, n }. 스테이지 안에서 날짜에 비례해 채워 간다
  function clueSync(g) {
    const st = stageOf(g);
    if (!g.clueStat || g.clueStat.stage !== st) g.clueStat = { stage: st, n: 0 };
    return g.clueStat;
  }
  const clueMin = (g) => B.clue.minPerStage[Math.min(stageOf(g), B.clue.minPerStage.length) - 1];
  const clueDue = (g, day = dayInStage(g)) => Math.max(0, Math.ceil((clueMin(g) * day) / 7) - clueSync(g).n);
  // 손님이 단서를 흘릴 확률 배율: 최소 개수보다 뒤처져 있으면 behindBoost배
  const clueChanceMult = (g) => (clueDue(g) > 0 ? B.clue.behindBoost : 1);
  function rollClue(g) {
    g.clues = g.clues || {};
    const cand = D.RECIPES.filter((r) => r.hidden && !(g.known || {})[r.id]).filter((r) => {
      const items = clueItems(r), c = g.clues[r.id];
      if (items.length === 1) return !c;
      return !c || c.rev.length < clueCap(items.length);
    });
    if (!cand.length) return null;
    const feas = cand.filter((r) => recipeFeasible(g, r));
    const rest = cand.filter((x) => !feas.includes(x));
    const group = feas.length && (!rest.length || rand(g) < B.clue.feasible) ? feas : (rest.length ? rest : feas);
    const r = pick(g, group);
    const items = clueItems(r);
    const c = g.clues[r.id] || (g.clues[r.id] = { rev: [] });
    const isNew = c.rev.length === 0 && !c.place;
    clueSync(g).n += 1;
    const base = { rid: r.id, items, isNew, feasible: recipeFeasible(g, r), techCount: (r.techs || []).length };
    if (items.length === 1) { c.place = ING[items[0]].place; return { ...base, rev: [], total: 1, cap: 0, catOnly: true, place: c.place }; }
    const hidden = items.filter((x) => !c.rev.includes(x));
    const x = pick(g, hidden);
    c.rev.push(x);
    return { ...base, rev: c.rev.slice(), total: items.length, cap: clueCap(items.length), catOnly: false, got: x };
  }
  // 밤 정산: 오늘까지의 최소 개수에 모자라면 모자란 만큼(최대 maxTopUp) 채운다. 반환: 얻은 단서 배열
  function clueTopUp(g, maxN = 2) {
    const out = [];
    for (let k = 0; k < maxN && clueDue(g) > 0; k++) { const c = rollClue(g); if (!c) break; out.push(c); }
    return out;
  }

  const rollRecipeGrade = (g) => wpick(g, D.RECIPE_GRADES, (x) => x.w).id;
  // 레시피 등급(0~9) = 쓰는 재료 중 가장 높은 등급. 변형 레시피는 원래 레시피 기준
  // v0.6.0: 등급 번호는 10(가장 낮음)~1(가장 높음). 내부 rar(0~9)와 gradeNo = 10 - rar
  const gradeNo = (rar) => 10 - rar;
  const recTier = (rid, g) => {
    const cu = g && g.custom && g.custom[rid];
    const ings = cu && cu.nonrecipe ? cu.ings : REC[baseId(rid)].ings;
    return Math.max(...ings.map((id) => ING[id].rar));
  };
  const masteryLv = (g, rid) => ((g.known || {})[rid] || {}).mastery || 0;
  // ── 숙련 강화 (v0.5.0): 돈 + 레시피 재료를 쓰고 확률로 성공. 실패하면 다 잃지만 다음 시도 확률이 오른다(pity) ──
  // 레벨 n의 비용: 골드 = 평균가 × (0.6 + 0.4n) (최소 20), 재료 = 레시피 재료 × (1 + floor(n/4))
  function enhanceInfo(g, rid) {
    const k = g.known[rid], lv = k.mastery || 0;
    if (lv >= B.masteryMax) return { lv, max: true };
    const mult = 1 + Math.floor(lv / 4), need = {};
    dishIngs(g, rid).forEach((id) => { need[id] = (need[id] || 0) + mult; });
    const items = Object.entries(need).map(([id, n]) => ({ id, need: n, have: invCount(g, id) }));
    const gold = Math.max(B.enhanceGold.min, Math.round(recOf(g, rid).avg * (B.enhanceGold.base + B.enhanceGold.step * lv)));
    const pity = k.pity || 0;
    const chance = clamp(B.enhanceChance[lv] + B.enhancePity * pity, 0.02, 0.95);
    return { lv, max: false, gold, items, base: B.enhanceChance[lv], pity, chance, enough: g.gold >= gold && items.every((i) => i.have >= i.need) };
  }
  function enhance(g, rid) {
    const info = enhanceInfo(g, rid);
    if (info.max) return { error: 'max', info };
    if (g.gold < info.gold) return { error: 'gold', info };
    if (info.items.some((i) => i.have < i.need)) return { error: 'items', info };
    g.gold -= info.gold;
    info.items.forEach((i) => takeIngredient(g, i.id, i.need));
    const roll = rand(g), k = g.known[rid], success = roll < info.chance;
    if (success) { k.mastery = info.lv + 1; k.pity = 0; } else k.pity = (k.pity || 0) + 1;
    return { success, roll: r2(roll), info, lv: k.mastery || 0 };
  }

  // ───────────────────────── 주문 고르기 ─────────────────────────
  // 손님 cust: { species, wealth, loveWeird, snob, kind }, today: { mods, special }
  // ── 메뉴 시너지 (v0.6.0): 조건을 모두 채운 시너지 목록 { def, rids }. rids = 시너지가 적용되는 메뉴 요리
  function menuSynergies(g, menu) {
    const rids = menu.map((m) => m.rid);
    const types = new Set(rids.map((r) => dishType(g, r)));
    const out = [];
    D.SYNERGIES.forEach((def) => {
      if (def.types && def.types.every((t) => types.has(t))) out.push({ def, rids: rids.filter((r) => def.types.includes(dishType(g, r))) });
      else if (def.recipes && def.recipes.every((r) => rids.includes(r))) out.push({ def, rids: def.recipes.slice() });
    });
    return out;
  }
  const dishSynergies = (g, menu, rid) => menuSynergies(g, menu).filter((s) => s.rids.includes(rid));
  const synergyFav = (g, menu, rid) => dishSynergies(g, menu, rid).reduce((a, s) => a + s.def.fav, 0);
  // ── 미식가 입맛 (v0.6.0)
  function wantMatch(g, rid, want) {
    if (!want) return true;
    const ids = dishIngs(g, rid);
    if (want.kind === 'taste') return tasteTotals(ids, g)[want.taste] >= want.min;
    if (want.kind === 'place') return ids.some((id) => ING[id].place === want.place);
    if (want.kind === 'type') return dishType(g, rid) === want.type;
    if (want.kind === 'rare') return ids.some((id) => ING[id].rar >= 4);
    return true;
  }
  const rollWant = (g) => pick(g, D.GOURMET_WANTS);
  // ── 손님 규모 (v0.6.0): 1인 / 2~4인 / 대형 / 단체. 클수록 드물다(평판 레벨이 오를수록 조금씩 흔해짐). 반환 { def, size }
  function rollParty(g) {
    const lv = g.repLv || 1;
    const w = (p) => p.w * (p.id === 'solo' ? 1 : (0.4 + 0.06 * lv) * (hasRelic(g, 'lantern') ? 1.5 : 1));
    const def = wpick(g, D.PARTIES, w);
    return { def, size: rint(g, def.min, def.max) };
  }
  // 상인 전리품 (v0.6.0): 1~6등급 중 낮은 쪽 재료(id 1~6)를 무료로 준다
  const lootChance = (power) => clamp(B.merchantLoot * power, 0, 0.95);
  function rollLoot(g, power = 1) {
    const pool = D.INGREDIENTS.filter((i) => i.rar >= 1 && i.rar <= 6);
    const ing = wpick(g, pool, (i) => D.RARITY[i.rar].weight);
    return { id: ing.id, q: rollQuality(g), qty: rint(g, 1, power >= 2 ? 3 : 2) };
  }
  // 요리 하나를 손님에게 보일 때의 주문 옵션. cust: { species, members?, wealth, loveWeird, snob, portions, trait, power, want }
  function orderOptions(g, cust, menu) {
    const sps = (cust.members && cust.members.length ? cust.members : [cust.species]).map((id) => D.SPECIES.find((s) => s.id === id) || { likes: {} });
    const power = cust.power || 1;
    const mods = (g.today && g.today.mods) || {};
    const portions = cust.portions || 1;
    const refuse = [...new Set(sps.flatMap((s) => s.refuse || []))];
    return menu.map((m, idx) => {
      const ids = dishIngs(g, m.rid);
      const cats = ids.map((id) => ING[id].cat);
      const t = tasteTotals(ids, g);
      const reasons = [];
      if (refuse.length && cats.some((c) => refuse.includes(c))) reasons.push('refuse');
      if (mods.noVeg && cats.includes('veg')) reasons.push('noVeg');
      if (servingsPossible(g, ids, portions) < 1) reasons.push('soldout');
      const gourmet = cust.trait === 'gourmet';
      if (gourmet && cust.want && !wantMatch(g, m.rid, cust.want)) reasons.push('palate');
      // 취향: 구성원 전원의 취향 평균 × 손님 규모(power)
      let like = 0;
      sps.forEach((sp) => Object.entries(sp.likes || {}).forEach(([k, v]) => {
        if (D.CATS[k] && cats.includes(k)) like += v;
        else if (D.TASTES[k] && t[k] >= 2) like += v;
        else if (D.ELEMENTS[k] && ids.some((id) => ING[id].el === k)) like += v;
        else if (k === 'rare' && ids.some((id) => ING[id].rar >= 4)) like += v;
      }));
      let util = 1 + (like / sps.length) * power;
      const tm = trendMult(g, m.rid);
      if (tm > 1) util += 0.6;
      if (g.special === m.rid) util += 0.8;
      const fair = fairPrice(g, m.rid);
      // 미식가는 비싼(비싼 재료·귀한) 요리를 고르고, 레시피에 없는 재료가 든 요리는 낮게 본다
      if (gourmet) util *= 0.5 + fair / 60;
      const w = wtp(fair, cust.wealth, g.rep, tm, (g.special === m.rid ? 1.1 : 1) * (gourmet && extraCount(g, m.rid) > 0 ? 0.6 : 1));
      let p = buyProb(m.price, w);
      if ((cust.snob || gourmet) && m.price < fair * 0.6) p *= 0.5;
      return { idx, rid: m.rid, util, p, wtp: w, fair, ok: reasons.length === 0, reasons };
    });
  }
  function chooseOrder(g, cust, menu) {
    const all = orderOptions(g, cust, menu);
    const opts = all.filter((o) => o.ok);
    if (!opts.length) {
      // 미식가의 입맛에 맞는 요리가 하나도 없다
      if (cust.want && all.length && all.every((o) => o.reasons.includes('palate'))) return { leave: 'palate', all };
      // v0.3.0: 재료가 떨어져 못 산 요리도 메뉴별 반응에 기록하려고, 손님이 가장 먹고 싶던 품절 요리를 함께 돌려준다
      const sold = all.filter((o) => o.reasons.length === 1 && o.reasons[0] === 'soldout');
      const wanted = sold.length ? sold.reduce((a, b) => (b.util > a.util ? b : a)) : null;
      return { leave: wanted ? 'soldout' : 'nothing', all, wanted };
    }
    const first = wpick(g, opts, (o) => o.util);
    if (rand(g) < first.p) return { pick: first, all };
    const rest = opts.filter((o) => o !== first);
    if (rest.length) {
      const second = wpick(g, rest, (o) => o.util);
      if (rand(g) < second.p) return { pick: second, all, second: true };
    }
    return { leave: 'price', all, wanted: first };
  }

  // ───────────────────────── v0.3.0 장보기 계획·메뉴별 반응 ─────────────────────────
  // 장보기 계획: 예상 손님 수를 메뉴 수로 나눠 요리마다 목표 그릇 수를 정하고, 창고에 모자란 재료를 계산한다.
  // 반환: { perDish, lines: [{ id, need, have, buy }] }  (buy = 모자란 개수)
  // v0.7.0 손님 한 팀이 먹는 평균 그릇 수 (1인·2~4인·대형·단체 가중 평균, 평판 레벨이 오르면 일행이 늘어난다)
  function avgPortions(g) {
    const lv = g.repLv || 1, f = (0.4 + 0.06 * lv) * (hasRelic(g, 'lantern') ? 1.5 : 1);
    let w = 0, n = 0;
    D.PARTIES.forEach((p) => { const pw = p.w * (p.id === 'solo' ? 1 : f); w += pw; n += pw * Math.min(8, (p.min + p.max) / 2); });
    return n / w;
  }
  // 장보기 계획. v0.7.0: 손님 '팀' 수 × 평균 그릇 수로 계산 (일행 손님을 빼먹어 거의 매일 재료가 떨어지던 문제)
  function stockPlan(g, menu, visitors) {
    if (!menu.length) return { perDish: 0, lines: [] };
    const perDish = Math.ceil((visitors * avgPortions(g) * B.stockBuffer) / menu.length);
    const need = {};
    menu.forEach((m) => dishIngs(g, m.rid).forEach((id) => { need[id] = (need[id] || 0) + perDish; }));
    const lines = Object.keys(need).map((id) => {
      const have = invCount(g, id);
      return { id, need: need[id], have, buy: Math.max(0, need[id] - have) };
    });
    return { perDish, lines };
  }
  // 메뉴별 반응 판정 + 조언 (밤 결산·다음 날 준비 화면에서 쓴다)
  // st: { orders, sold, satSum, cookSum, priceLeft, missed, lost, price, fair, soldoutClose }
  // 반환: { label, tone(best|good|ok|bad|none), sat, tips: [{ text, price? }] }  price = 눌러서 바로 적용할 제안 가격
  function dishAdvice(st) {
    const demand = st.orders + st.priceLeft + st.missed;
    const sat = st.sold ? st.satSum / st.sold : null;
    let label, tone;
    if (!demand) { label = '주문 없음'; tone = 'none'; }
    else if (!st.sold) { label = '못 팔았어요'; tone = 'bad'; }
    else if (sat >= 4.3) { label = '아주 좋음'; tone = 'best'; }
    else if (sat >= 3.6) { label = '좋음'; tone = 'good'; }
    else if (sat >= 2.8) { label = '보통'; tone = 'ok'; }
    else { label = '별로'; tone = 'bad'; }
    const tips = [];
    if (st.missed > 0) tips.push({ text: `재료가 떨어져 ${st.missed}명에게 못 팔았어요. 재료를 더 사 두세요.` });
    else if (st.soldoutClose) tips.push({ text: '재료가 다 떨어져 일찍 문을 닫았어요. 재료를 더 사 두세요.' });
    if (st.priceLeft >= 2 && st.priceLeft >= 0.25 * (st.orders + st.priceLeft)) {
      tips.push({ text: `비싸서 ${st.priceLeft}명이 그냥 갔어요. 가격을 조금 내려 보세요.`, price: Math.max(1, Math.round(st.price * 0.9)) });
    } else if (st.priceLeft <= Math.floor(0.1 * demand) && st.sold >= 2 && st.price < st.fair * 0.85) {
      // 싸게 팔아도 만족도는 오르지 않는다(만족도는 값이 지불 의향을 넘을 때만 깎임) → 비싸다는 손님이 거의 없으면 올려도 된다
      tips.push({ text: st.priceLeft ? '비싸다는 손님이 거의 없었어요. 가격을 올려도 괜찮아요.' : '비싸다는 손님이 없었어요. 가격을 올려도 괜찮아요.', price: Math.max(st.price + 1, Math.round(st.fair * 0.85)) });
    }
    if (st.lost >= 2) tips.push({ text: `기다리다 지쳐 ${st.lost}명이 떠났어요. 주문을 더 빨리 처리해 보세요.` });
    // 만족도가 낮을 때는 원인을 하나 짚어 준다: 조리 실수(평균 조리 배율 < 1) → 비싼 가격 → 기다림
    if (sat != null && sat < 3) {
      const cook = st.cookSum != null && st.sold ? st.cookSum / st.sold : 1;
      if (cook < 1) tips.push({ text: '조리 실수(MISS)가 많아 만족도가 낮았어요. 미니게임에서 PERFECT를 노려 보세요.' });
      else if (st.price > st.fair) tips.push({ text: '값에 비해 만족도가 낮았어요. 가격을 조금 내려 보세요.', price: Math.max(1, Math.round(st.price * 0.9)) });
      else tips.push({ text: '오래 기다린 손님이 많아 만족도가 낮았어요. 주문을 더 빨리 처리해 보세요.' });
    }
    // v0.4.0: 레시피에 없는 재료가 든 요리는 반응이 나쁘다 → 빼 보라고 알려 준다
    if (st.extras > 0 && (sat == null || sat < 3.8)) tips.push({ text: `레시피에 없는 재료가 ${st.extras}개 들어 있어 반응이 나빠요. 연구에서 그 재료를 뺀 원래 레시피를 찾아 보세요.` });
    if (!demand) tips.push({ text: '아무도 주문하지 않았어요. 다른 요리로 바꿔 보세요.' });
    if (!tips.length) tips.push({ text: '이대로 좋아요.' });
    return { label, tone, sat, tips };
  }

  // ───────────────────────── 이벤트·빚 ─────────────────────────
  function rollEvent(g) {
    if (rand(g) > B.eventChance) return null;
    let pool = D.EVENTS;
    if ((g.badStreak || 0) >= 2) pool = pool.filter((e) => e.type !== 'bad');   // 불운 보정
    const e = wpick(g, pool, (x) => x.w);
    g.badStreak = e.type === 'bad' ? (g.badStreak || 0) + 1 : 0;
    return e.id;
  }
  // v0.1.1 피버 게이지 한 단계: PERFECT +1, GOOD 유지, MISS 초기화. 피버 중에는 쌓지 않는다.
  // 반환: 새 combo, 피버 발동 여부. (main.js onGrade가 사용)
  function feverStep(combo, feverLeft, grade, need) {
    if (grade === 'M') return { combo: 0, triggered: false };
    if (grade !== 'P' || feverLeft > 0) return { combo, triggered: false };
    const next = combo + 1;
    return next >= need ? { combo: 0, triggered: true } : { combo: next, triggered: false };
  }

  // ───────────────────────── v0.4.0 조리 판 수·돌발 손님·한가한 시간 ─────────────────────────
  // v0.8.0 조리 미니게임 = 그 요리의 조리법 하나당 1판 (재료 수와 무관). 모두 완수해야 요리가 완성되고, 같은 요리는 늘 같은 순서·같은 게임이다
  function cookRounds(g, rid) {
    const r = recOf(g, rid);
    return sortTechs((r && r.techs) || ['grill']);
  }
  // 레시피 등급 난이도: 등급(0~9)마다 판정 범위 -3% (최소 ×0.7)
  const tierZone = (g, rid) => Math.max(0.7, 1 - B.tierZone * recTier(rid, g));
  // 평범한 손님이 돌발 손님이 될지 굴린다. 주차(=난이도)가 오를수록 확률이 오르고 종류가 늘어난다. 반환: 'rude'|'gourmet'|'thief'|null
  function surpriseRoll(g) {
    const week = weekOf(g.day);
    const p = B.surpriseChance[Math.min(week, B.surpriseChance.length) - 1];
    if (rand(g) >= p) return null;
    const kinds = Object.entries(D.SURPRISES).filter(([, v]) => week >= v.weekMin);
    return wpick(g, kinds, ([, v]) => v.w)[0];
  }
  // 한가한 시간 건너뛰기: 손님·주문·조리가 하나도 없는데 다음 손님이 한참 뒤라면, 다음 손님 B.idleGap초 전까지 시계를 감는다.
  // 반환: 건너뛴 초 (0이면 건너뛰지 않음)
  function idleSkip(t, nextAtSec, idle) {
    if (!idle || nextAtSec == null) return 0;
    const gap = nextAtSec - t;
    return gap > B.idleGap ? gap - B.idleGap : 0;
  }


  // ───────────────────────── v0.7.0 의뢰 (일일 2개 · 주간 3개) ─────────────────────────
  // g.quests = { daily: [...], weekly: [...] }, 의뢰 = { id, kind, text, n, prog, done, reward:{ gold, fav, item? } }
  const questWeek = (g) => Math.min(5, weekOf(g.day)) - 1;
  // g.lastRev = 어제 매출(팁 포함). 보상·목표가 가게 규모를 따라가게 한다
  const niceRound = (v) => (v >= 1000 ? Math.round(v / 100) * 100 : v >= 100 ? Math.round(v / 10) * 10 : Math.round(v));
  function questReward(g, kind) {
    const R = D.QUESTS.reward[kind], w = Math.min(5, weekOf(g.day));
    return { gold: Math.max(R.gold + R.goldWeek * w, niceRound((g.lastRev || 0) * (R.rev || 0))), fav: R.fav };
  }
  function questTarget(g, def) {
    const base = def.n[questWeek(g)], sc = def.scale;
    if (!sc) return base;
    const byVis = sc.vis ? visitorCount(g).n * sc.vis : 0;
    const byRev = sc.rev ? (g.lastRev || 0) * sc.rev : 0;
    return Math.max(base, niceRound(Math.max(byVis, byRev)));
  }
  function rollQuests(g, kind) {
    const known = Object.keys(g.known || {});
    const hasType = (t) => known.some((rid) => dishType(g, rid) === t);
    const pool = D.QUESTS[kind].filter((q) => !q.need || hasType(q.need));
    const k = kind === 'daily' ? 2 : 3, out = [];
    const left = pool.slice();
    while (out.length < k && left.length) {
      const q = left.splice(Math.floor(rand(g) * left.length), 1)[0];
      const n = questTarget(g, q);
      out.push({ id: q.id, kind, text: q.text.replace('{n}', n.toLocaleString('ko-KR')), n, prog: 0, done: false, reward: questReward(g, kind) });
    }
    g.quests = g.quests || { daily: [], weekly: [] };
    g.quests[kind] = out;
    return out;
  }
  // 사건 ev(예: 'serve', amt=그릇 수, ctx={type})를 의뢰에 반영. 방금 완료된 의뢰 목록을 돌려준다 (보상은 main.js가 지급)
  function questEvent(g, ev, amt = 1, ctx = {}) {
    const done = [];
    ['daily', 'weekly'].forEach((kind) => ((g.quests && g.quests[kind]) || []).forEach((q) => {
      if (q.done) return;
      const def = D.QUESTS[kind].find((x) => x.id === q.id);
      if (!def || def.ev !== ev) return;
      if (def.type && ctx.type !== def.type) return;
      q.prog = Math.min(q.n, q.prog + amt);
      if (q.prog >= q.n) { q.done = true; done.push(q); }
    }));
    return done;
  }

  function loanDue(g) {
    const base = D.LOAN_SCHEDULE[weekOf(g.day) - 1] || 0;
    return base + ((g.loan && g.loan.carry) || 0);
  }

  return {
    ING, REC, RELIC, MKT, Log, LEVELS, clamp, r2,
    rand, rint, pick, wpick, gauss, hasRelic,
    weekOf, weekday, isLoanDay,
    avgPortions, marketPrice, sellPrice, demandMult, baseId, recOf, isMain, dishType, isNonRecipe, priceBounds, clampPrice, extraCount, variantFactor, dishIngs, unitCost, dishCost, suggestPrice, marketDishCost, basePrice, gradeMult, fairPrice, wtp, buyProb, priceWarnings,
    tasteTotals, detectCombos, trendDef, trendMatches, ingInTrend, trendPhase, activeTrends, trendHits, trendMult, ingTrendHits, initTrends, rollTrends,
    firstDraw, firstDrawPool, computeSale, satisfaction, reactionProbs, rollReaction, repLevelOf, repOf, addFav, favNext, favGain, visitorCount, arrivalSchedule,
    rollQuality, rollSpecial, genRare, farmDraw, farmSpec, farmDrawsLeft, farmPool, jackpotPool, farmKinds, PLACE_KEYS, shopStock, shopPrice, shopRarMax, inShop, rareOpen, repReward, sellLot,
    upLv, upInfo, upEffect, buyUpgrade, seatCount, menuSlotCount, staffSpec, fridgeRate, stoveZone, decorScore, decorPatience, tierZone, rollQuests, questEvent, questReward, questTarget, followerVisitors, addInv, invCount, servingsPossible, takeIngredient, unitSat, nightDecay, driftPrices,
    research, variantId, variantName, rollClue, clueItems, clueCap, rollRecipeGrade, recTier, gradeNo, menuSynergies, dishSynergies, synergyFav, wantMatch, rollWant, rollParty, lootChance, rollLoot, rollTrendDur, masteryLv, enhanceInfo, enhance, orderOptions, chooseOrder, rollEvent, loanDue, feverStep,
    stockPlan, dishAdvice, cookRounds, surpriseRoll, idleSkip,
    // v0.8.0
    stageOf, dayInStage, trendCountFor, ingStage, stageUnlocked, drawCeil, farmWeights, farmDrawAll, ingSources,
    startTechs, techLv, techOwned, ownedTechs, techInfo, buyTech, enhanceTech, techPriceMult, techText, sortTechs, techKey,
    recipeFeasible, obtainableNow, clueSync, clueMin, clueDue, clueChanceMult, clueTopUp,
    flairOf, flairProbs, rollFlair, nrScore, nrLike, refineInfo, refine, setPlan,
  };
});
