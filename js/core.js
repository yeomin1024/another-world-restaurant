// VERSION: v0.5.1 — 2026-12-18 — enhanceInfo 골드 공식을 BAL.enhanceGold 로 분리·완화 (v0.5.0: 유행 여러 개(재료 또는 맛 한 가지, 기간제 교체: initTrends/rollTrends/activeTrends/ingTrendHits), 숙련 강화(enhanceInfo/enhance), 레시피 등급(recTier), 희귀도 10단계 대응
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

  // ───────────────────────── 가격 ─────────────────────────
  function catMod(g, cat) {
    return (g.priceMods || []).reduce((m, p) => (p.cat === cat ? m * p.mult : m), 1);
  }
  // 과열 단계 유행에 걸리는 재료는 30% 비싸진다
  function trendHeat(g, ing) {
    return activeTrends(g).some((t) => t.phase.name === '과열' && ingInTrend(t.def, ing)) ? 1.3 : 1;
  }
  function marketPrice(g, id, q = 3, mut = null) {
    const ing = ING[id];
    const m = ((g.marketMult && g.marketMult[id]) || 1) * catMod(g, ing.cat) * trendHeat(g, ing) * (hasRelic(g, 'scale') ? 0.85 : 1);
    return Math.max(1, Math.round(ing.price * m * D.QUALITY_PRICE[q] * (mut === 'golden' ? 2.5 : 1)));
  }
  // ── 레시피 접근 (v0.4.0): 변형 레시피('이상한 ○○')는 g.custom[id] 에 저장하고, 나머지 정보는 원래 레시피에서 가져온다
  const baseId = (id) => String(id).split('~')[0];
  function recOf(g, id) {
    const b = REC[baseId(id)];
    const cu = g && g.custom && g.custom[id];
    if (!cu) return b;
    return { ...b, id, base: b.id, ings: cu.ings, seasons: cu.seasons, extras: cu.extras, variant: true };
  }
  const isMain = (ing) => ing.role !== 'season';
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
    let p = recOf(g, rid).avg * gradeMult(k.grade || 'B') * variantFactor(extraCount(g, rid)) * (1 + B.masteryPrice * (k.mastery || 0));
    if (k.patent > 0) p *= B.patentMult;
    return Math.round(p);
  }
  // 지불 의향 = 적정가 × 손님 재력 × 평판 보정 × 트렌드 × 기타
  const wtp = (fair, wealth, rep, trendMult = 1, extra = 1) => fair * wealth * (1 + 0.08 * (rep - 3)) * trendMult * extra;
  // 구매 확률: 가격이 지불 의향의 1.1배일 때 50%
  const buyProb = (price, w) => (w <= 0 ? 0 : 1 / (1 + Math.exp(6 * (price / w - 1.1))));
  // 가격 안전 점검: 경고 문자열 배열을 돌려준다 (빈 배열이면 통과)
  function priceWarnings(price, cost, fair) {
    const w = [];
    if (!Number.isFinite(price) || price <= 0) w.push('가격이 0 이하');
    if (price < cost) w.push('원가보다 싸게 팜');
    if (price > fair * 2) w.push('적정가의 2배 초과: 거의 팔리지 않음');
    return w;
  }

  // ───────────────────────── 족보·궁합 ─────────────────────────
  function tasteTotals(ids) {
    const t = { sweet: 0, salty: 0, sour: 0, bitter: 0, umami: 0, spicy: 0 };
    ids.forEach((id) => Object.entries(ING[id].t).forEach(([k, v]) => { t[k] += v; }));
    return t;
  }
  function pairsIn(ids, list) {
    const s = new Set(ids);
    return list.filter(([a, b]) => s.has(a) && s.has(b));
  }
  function detectCombos(ids) {
    const ings = ids.map((id) => ING[id]);
    const t = tasteTotals(ids);
    const els = new Set(ings.map((i) => i.el));
    const cats = new Set(ings.map((i) => i.cat));
    const bad = pairsIn(ids, D.BAD_PAIRS);
    const out = [];
    if (t.sweet >= 3 && t.salty >= 2) out.push('sweetsalty');
    if (cats.has('sea') && cats.has('meat')) out.push('surfturf');
    if (t.spicy >= 3) out.push('spicy');
    if (t.umami >= 6) out.push('umami');
    if (els.size >= 5) out.push('elem5'); else if (els.size >= 4) out.push('elem4');
    if (ings.length >= 2 && ings.every((i) => i.rar >= 4)) out.push('luxury');
    if (els.has('light') && els.has('dark')) out.push('lightdark');
    if (bad.length >= 2) out.push('weird');
    return { combos: out, good: pairsIn(ids, D.GOOD_PAIRS), bad, tastes: t, elements: [...els], cats: [...cats] };
  }

  // ───────────────────────── 유행 (v0.5.0: 여러 개, 한 가지 조건, 기간제) ─────────────────────────
  // g.trends = [{ id, start, dur }]. 시작한 날부터 dur일 동안 유행하고, 끝나면 새 유행으로 바뀐다.
  const trendDef = (id) => D.TRENDS.find((x) => x.id === id);
  // 요리(재료 id 목록)가 유행 조건을 채우는가
  function trendMatches(def, ids) {
    if (def.kind === 'cat') return ids.some((id) => ING[id].role !== 'season' && ING[id].cat === def.cat);
    if (def.kind === 'ing') return ids.includes(def.ing);
    if (def.kind === 'taste') return tasteTotals(ids)[def.taste] >= def.min;
    return false;
  }
  // 이 재료가 유행에 기여하는가 (재료 종류·특정 재료·그 맛을 내는 재료). UI 강조와 과열 시세에 쓴다
  function ingInTrend(def, ing) {
    if (def.kind === 'cat') return ing.role !== 'season' && ing.cat === def.cat;
    if (def.kind === 'ing') return ing.id === def.ing;
    if (def.kind === 'taste') return (ing.t[def.taste] || 0) >= 1;
    return false;
  }
  function trendPhase(t, day) {
    const age = day - t.start, left = t.start + t.dur - day;
    const name = age === 0 ? '태동' : (left === 1 && t.dur >= 3 ? '과열' : '유행');
    return { name, mult: D.TREND_PHASES[name], age, left };
  }
  const activeTrends = (g) => (g.trends || []).map((t) => ({ ...t, def: trendDef(t.id), phase: trendPhase(t, g.day) })).filter((t) => t.def);
  // 이 요리가 걸린 유행 목록과 합산 배율 (가장 높은 배율 + 겹칠 때마다 +B.trendCombo)
  function trendHits(g, rid) {
    const ids = dishIngs(g, rid);
    const hits = activeTrends(g).filter((t) => trendMatches(t.def, ids));
    const mult = hits.length ? Math.max(...hits.map((t) => t.phase.mult)) + B.trendCombo * (hits.length - 1) : 1;
    return { hits, mult: r2(mult) };
  }
  const trendMult = (g, rid) => trendHits(g, rid).mult;
  const ingTrendHits = (g, id) => activeTrends(g).filter((t) => ingInTrend(t.def, ING[id]));
  function pickTrend(g, taken) {
    const pool = D.TRENDS.filter((t) => !taken.includes(t.id));
    return pick(g, pool).id;
  }
  // 새 게임: 기간이 2·3·4일로 엇갈리게 시작해, 이후 유행이 하나씩 차례로 바뀌게 한다
  function initTrends(g) {
    g.trends = [];
    const durs = [B.trendDur[0], Math.round((B.trendDur[0] + B.trendDur[1]) / 2), B.trendDur[1]];
    for (let i = 0; i < B.trendCount; i++) g.trends.push({ id: pickTrend(g, g.trends.map((t) => t.id)), start: g.day, dur: durs[i % durs.length] });
    return g.trends;
  }
  // 하루가 지날 때: 기간이 끝난 유행을 빼고 새 유행으로 채운다. 반환: { removed:[id], added:[id] }
  function rollTrends(g) {
    const keep = (g.trends || []).filter((t) => g.day < t.start + t.dur);
    const removed = (g.trends || []).filter((t) => !keep.includes(t)).map((t) => t.id);
    const added = [];
    while (keep.length < B.trendCount) {
      const id = pickTrend(g, [...keep.map((t) => t.id), ...removed]);
      keep.push({ id, start: g.day, dur: rint(g, B.trendDur[0], B.trendDur[1]) });
      added.push(id);
    }
    g.trends = keep;
    return { removed, added };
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
    const info = detectCombos(ids);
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
        if (cid === 'lightdark') {
          const ok = rand(g) < (hasRelic(g, 'clover') ? 0.7 : 0.5);
          if (ok) { mul('빛과 어둠: 대성공!', 4); goodCombos++; } else mul('빛과 어둠: 괴식…', 0.3);
        } else if (cid === 'weird') {
          if (customer.loveWeird) { mul('괴식 (오크 취향 저격!)', 3); goodCombos++; }
          else if (hasRelic(g, 'orcseal')) { mul('괴식 (족장의 인장)', 2); goodCombos++; }
          else { mul('괴식', c.mult); weirdHate = true; }
        } else { mul(c.name, c.mult); goodCombos++; }
      });
    }

    // 5) 트렌드·날씨·피버·유물
    if (ctx.trendMult > 1) mul(`유행: ${ctx.trendName || ''}`.trim(), ctx.trendMult);
    if (ctx.soupBonus && ids.some((id) => ING[id].el === 'water')) mul('장마: 촉촉한 요리', ctx.soupBonus);
    if (ctx.fever) mul('피버 타임', B.feverMult);
    if (hasRelic(g, 'apron') && ctx.apronStack > 0) mul(`광신도의 앞치마 ×${ctx.apronStack}`, 1 + 0.05 * ctx.apronStack);
    if (hasRelic(g, 'greedplate')) mul('탐욕의 금접시', 1.8);
    if (hasRelic(g, 'dice')) mul('도박사의 주사위', Math.round((0.5 + rand(g) * 2.5) * 10) / 10);
    if (customer.kind === 'goblin') mul('황금 고블린의 팁', D.SPECIALS.goblin.tip);
    if (customer.kind === 'boss') mul('보스 보상', customer.pay || 1);

    // 6) v0.4.0 돌발 손님: 조리가 PERFECT에 가까운지(cookMult 1.15 이상)로 갈린다
    let satBonus = 0;
    const great = cookMult >= 1.15;
    if (customer.trait === 'rude') {
      if (great) { mul('진상도 감동한 맛!', 1.3); satBonus = 0.4; } else { mul('진상: 값을 깎아 달라 난리!', 0.6); satBonus = -0.8; }
    } else if (customer.trait === 'gourmet') {
      if (nExtra > 0) { mul('미식가: 잡다한 재료를 간파했다', 0.6); satBonus = -1.2; }
      else if (great) { mul('미식가의 극찬!', 2.2); satBonus = 0.6; }
      else satBonus = -0.5;
    }

    const floor = Math.round(ctx.price * 0.5);
    const total = Math.max(floor, Math.round(flat * mult));
    return { lines, total, tip: total - ctx.price, mult, cookMult, qualMult, goodCombos, weirdHate, nP, nM, combos: info.combos, satBonus, extraCount: nExtra };
  }

  // 만족도 1~5
  function satisfaction(o) {
    let s = 3 + (o.cookMult - 1) * 4 + (o.qualMult - 1) * 2 + 0.35 * o.goodCombos
      - 1.6 * Math.max(0, o.priceRatio - 1) - 1.2 * (1 - o.patienceLeft);
    if (o.weirdHate) s -= 1.5;
    // v0.4.0: 레시피에 없는 재료가 많을수록 반응이 나빠진다 + 돌발 손님 보정
    s -= B.variantSatPenalty * (o.extraCount || 0);
    s += o.satBonus || 0;
    return clamp(s, 1, 5);
  }
  // 평판: 지수이동평균. 개업 초기(4일)에는 첫인상이 2배로 반영된다
  const updateRep = (rep, sat, day) => clamp(rep + (day <= 4 ? 0.1 : 0.05) * (sat - rep), 0, 5);

  // ───────────────────────── 손님 수·도착 시각 ─────────────────────────
  function visitorCount(g) {
    const base = B.baseVisitors + Math.floor((g.followers || 0) / 50);
    const open = B.openingBuff[g.day - 1] || 1;
    const repM = 0.6 + 0.2 * g.rep;
    const mk = (MKT[g.marketing] || MKT.none).mult;
    const ev = (g.today && g.today.visitMult) || 1;
    const relicM = (hasRelic(g, 'lute') ? 1.15 : 1) * (hasRelic(g, 'greedplate') ? 0.8 : 1);
    const criticM = (g.buffs && g.buffs.criticDays > 0) ? 1.6 : 1;
    const n = Math.max(3, Math.round(base * open * repM * mk * ev * relicM * criticM));
    return { n, parts: { base, open, repM: r2(repM), mk, ev, relicM: r2(relicM), criticM } };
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
  function rollSpecial(g, opt = {}) {
    const pool = D.INGREDIENTS.filter((i) => i.rar >= (opt.minRar || 1));
    const ing = wpick(g, pool, (i) => D.RARITY[i.rar].weight);
    const q = rollQuality(g);
    const mut = rand(g) < B.mutationChance * (hasRelic(g, 'clover') ? 3 : 1) ? 'golden' : null;
    const [a, b] = D.RARITY[ing.rar].qty;
    let price = marketPrice(g, ing.id, q, mut);
    if (opt.discount) price = Math.max(1, Math.round(price * opt.discount));
    return { id: ing.id, q, mut, qty: rint(g, a, b), price, merchant: !!opt.merchant };
  }
  function genStaples(g) {
    return D.INGREDIENTS.filter((i) => i.rar === 0).map((i) => ({ id: i.id, q: 2, price: marketPrice(g, i.id, 2) }));
  }
  function genSpecial(g) {
    const out = [];
    for (let k = 0; k < B.marketSpecialSlots; k++) out.push(rollSpecial(g));
    if (g.today && g.today.merchant) out.push(rollSpecial(g, { minRar: 4, discount: 0.5, merchant: true }));
    return out;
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
    const rate = g.upgrades && g.upgrades.fridge ? 0.5 : 1;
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
  function research(g, mainsIn, seasonsIn) {
    const mains = [...new Set(mainsIn)].sort();
    const seasons = [...new Set(seasonsIn || [])].sort();
    if (mains.length < 1) return { error: 'count' };
    if (mains.some((id) => !ING[id] || !isMain(ING[id])) || seasons.some((id) => !ING[id] || isMain(ING[id]))) return { error: 'role' };
    const known = g.known || {};
    const exact = D.RECIPES.find((r) => sameSet(r.ings, mains) && sameSet(r.seasons || [], seasons));
    if (exact) return known[exact.id] ? { already: exact.id } : { found: exact.id };
    // 변형: 재료를 모두 담은 레시피 중 가장 큰 것
    const subs = D.RECIPES.filter((r) => subsetOf(r.ings, mains) && subsetOf(r.seasons || [], seasons));
    if (subs.length) {
      const size = (r) => r.ings.length + (r.seasons || []).length;
      const base = subs.reduce((a, b) => (size(b) > size(a) ? b : a));
      const extras = [...mains.filter((x) => !base.ings.includes(x)), ...seasons.filter((x) => !(base.seasons || []).includes(x))];
      const vid = variantId(base.id, extras);
      if (known[vid]) return { already: vid };
      return { variant: { id: vid, base: base.id, extras, ings: mains, seasons } };
    }
    // 어느 레시피도 아님 → 가장 가까운 미발견 레시피로 힌트
    const pool = D.RECIPES.filter((r) => !known[r.id]);
    if (!pool.length) return { none: true };
    let best = null, bestScore = -1;
    pool.forEach((r) => {
      const hit = mains.filter((x) => r.ings.includes(x)).length + seasons.filter((x) => (r.seasons || []).includes(x)).length;
      const total = r.ings.length + (r.seasons || []).length;
      const score = hit * 10 - Math.abs(total - mains.length - seasons.length);
      if (score > bestScore) { best = r; bestScore = score; }
    });
    const bs = best.seasons || [];
    const missingCats = best.ings.filter((x) => !mains.includes(x)).map((x) => ING[x].cat);
    const marks = mains.map((id) => (best.ings.includes(id) ? 'hit' : missingCats.includes(ING[id].cat) ? 'near' : 'miss'));
    const seasonMarks = seasons.map((id) => (bs.includes(id) ? 'hit' : 'miss'));
    const hits = marks.filter((m) => m === 'hit').length + seasonMarks.filter((m) => m === 'hit').length;
    const total = best.ings.length + bs.length;
    const sim = Math.round((100 * hits) / Math.max(total, mains.length + seasons.length));
    return {
      ids: mains, seasons, marks, seasonMarks, sim, target: best.id,
      sameMains: sameSet(best.ings, mains),                               // 구성 재료는 맞았다 → 맛내는 재료를 바꿔 보라는 힌트
      needSeason: bs.length > 0 && seasons.filter((x) => bs.includes(x)).length < bs.length,
      missingMains: best.ings.filter((x) => !mains.includes(x)).length,
    };
  }
  // 변형 레시피 이름: '이상한' 같은 키워드 + 원래 레시피 이름
  const variantName = (g, base) => `${pick(g, VARIANT_WORDS)} ${REC[base].name}`;

  // ───────────────────────── 단서 (v0.4.0) ─────────────────────────
  // 손님이 가끔 레시피 재료 '일부'만 흘린다. 같은 레시피의 단서를 또 들으면 하나씩 더 알게 된다.
  //  - 재료가 2개 이상인 레시피: 처음 1개, 이후 하나씩 (전부는 알려 주지 않고 마지막 1개는 직접 찾아야 한다)
  //  - 재료가 1개인 레시피: 그 재료의 '종류'만 알려 준다
  // g.clues[rid] = { rev: [드러난 재료 id] }  반환: { rid, items, rev, total, isNew, catOnly } | null
  const clueItems = (r) => r.ings.concat(r.seasons || []);
  function rollClue(g) {
    g.clues = g.clues || {};
    const cand = D.RECIPES.filter((r) => r.hidden && !(g.known || {})[r.id]).filter((r) => {
      const items = clueItems(r), c = g.clues[r.id];
      if (items.length === 1) return !c;
      return !c || c.rev.length < items.length - 1;
    });
    if (!cand.length) return null;
    const r = pick(g, cand);
    const items = clueItems(r);
    const c = g.clues[r.id] || (g.clues[r.id] = { rev: [] });
    const isNew = c.rev.length === 0 && !c.cat;
    if (items.length === 1) { c.cat = ING[items[0]].cat; return { rid: r.id, items, rev: [], total: 1, isNew, catOnly: true, cat: c.cat }; }
    const hidden = items.filter((x) => !c.rev.includes(x));
    const x = pick(g, hidden);
    c.rev.push(x);
    return { rid: r.id, items, rev: c.rev.slice(), total: items.length, isNew, catOnly: false, got: x };
  }

  const rollRecipeGrade = (g) => wpick(g, D.RECIPE_GRADES, (x) => x.w).id;
  // 레시피 등급(0~9) = 쓰는 재료 중 가장 높은 등급. 변형 레시피는 원래 레시피 기준
  const recTier = (rid) => { const r = REC[baseId(rid)]; return Math.max(...r.ings.concat(r.seasons || []).map((id) => ING[id].rar)); };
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
  function orderOptions(g, cust, menu) {
    const sp = D.SPECIES.find((s) => s.id === cust.species) || { likes: {} };
    const mods = (g.today && g.today.mods) || {};
    const portions = cust.portions || 1;
    return menu.map((m, idx) => {
      const ids = dishIngs(g, m.rid);
      const cats = ids.map((id) => ING[id].cat);
      const t = tasteTotals(ids);
      const reasons = [];
      if (sp.refuse && cats.some((c) => sp.refuse.includes(c))) reasons.push('refuse');
      if (mods.noVeg && cats.includes('veg')) reasons.push('noVeg');
      if (servingsPossible(g, ids, portions) < 1) reasons.push('soldout');
      let util = 1;
      Object.entries(sp.likes || {}).forEach(([k, v]) => {
        if (D.CATS[k] && cats.includes(k)) util += v;
        else if (D.TASTES[k] && t[k] >= 2) util += v;
        else if (D.ELEMENTS[k] && ids.some((id) => ING[id].el === k)) util += v;
        else if (k === 'rare' && ids.some((id) => ING[id].rar >= 4)) util += v;
      });
      const tm = trendMult(g, m.rid);
      if (tm > 1) util += 0.6;
      if (g.special === m.rid) util += 0.8;
      const fair = fairPrice(g, m.rid);
      const gourmet = cust.trait === 'gourmet';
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
  function stockPlan(g, menu, visitors) {
    if (!menu.length) return { perDish: 0, lines: [] };
    const perDish = Math.ceil((visitors * B.stockBuffer) / menu.length);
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
  // 조리 미니게임 판 수: 재료 1~3개 → 1판, 4~6개 → 2판, 7개 이상 → 3판 (조리법이 없으므로 재료가 많을수록 손이 많이 간다).
  // 어떤 미니게임이 나올지는 요리마다 정해져 있다 (같은 요리는 늘 같은 순서)
  function cookRounds(g, rid) {
    const n = dishIngs(g, rid).length;
    const rounds = Math.min(3, 1 + Math.floor((n - 1) / 3));
    const seed = [...baseId(rid)].reduce((s, ch) => s + ch.charCodeAt(0), 0);
    return Array.from({ length: rounds }, (_, i) => D.COOK_ORDER[(seed + i) % D.COOK_ORDER.length]);
  }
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

  function loanDue(g) {
    const base = D.LOAN_SCHEDULE[weekOf(g.day) - 1] || 0;
    return base + ((g.loan && g.loan.carry) || 0);
  }

  return {
    ING, REC, RELIC, MKT, Log, LEVELS, clamp, r2,
    rand, rint, pick, wpick, gauss, hasRelic,
    weekOf, weekday, isLoanDay,
    marketPrice, baseId, recOf, isMain, extraCount, variantFactor, dishIngs, unitCost, dishCost, suggestPrice, marketDishCost, basePrice, gradeMult, fairPrice, wtp, buyProb, priceWarnings,
    tasteTotals, detectCombos, trendDef, trendMatches, ingInTrend, trendPhase, activeTrends, trendHits, trendMult, ingTrendHits, initTrends, rollTrends,
    computeSale, satisfaction, updateRep, visitorCount, arrivalSchedule,
    rollQuality, rollSpecial, genStaples, genSpecial, addInv, invCount, servingsPossible, takeIngredient, unitSat, nightDecay, driftPrices,
    research, variantId, variantName, rollClue, clueItems, rollRecipeGrade, recTier, masteryLv, enhanceInfo, enhance, orderOptions, chooseOrder, rollEvent, loanDue, feverStep,
    stockPlan, dishAdvice, cookRounds, surpriseRoll, idleSkip,
  };
});
