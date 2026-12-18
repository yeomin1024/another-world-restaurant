// VERSION: v0.3.0 — 2026-12-18 — 연구를 '재료 n + 조리법 n'으로 단순화, 단계 해금(maxTier), 장보기 계획(stockPlan), 메뉴별 반응(dishAdvice)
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
  // 과열 단계의 트렌드 관련 재료는 30% 비싸진다
  function trendHeat(g, ing) {
    if (!g.trend || D.TREND_PHASES[weekday(g.day)].name !== '과열') return 1;
    const t = D.TRENDS.find((x) => x.id === g.trend.id);
    if (!t) return 1;
    const s = t.test;
    if (s.cat && ing.cat === s.cat) return 1.3;
    if (s.taste && (ing.t[s.taste] || 0) >= 2) return 1.3;
    return 1;
  }
  function marketPrice(g, id, q = 3, mut = null) {
    const ing = ING[id];
    const m = ((g.marketMult && g.marketMult[id]) || 1) * catMod(g, ing.cat) * trendHeat(g, ing) * (hasRelic(g, 'scale') ? 0.85 : 1);
    return Math.max(1, Math.round(ing.price * m * D.QUALITY_PRICE[q] * (mut === 'golden' ? 2.5 : 1)));
  }
  const dishIngs = (rid, extra) => (extra ? [...REC[rid].ings, extra] : REC[rid].ings.slice());
  // 원가: 창고에 있으면 실제로 산 값의 평균, 없으면 오늘 시세
  function unitCost(g, id) {
    const lots = (g.inv || []).filter((l) => l.id === id && l.qty > 0);
    const qty = lots.reduce((s, l) => s + l.qty, 0);
    if (qty > 0) return lots.reduce((s, l) => s + l.paid * l.qty, 0) / qty;
    return marketPrice(g, id, ING[id].rar === 0 ? 2 : 3);
  }
  const dishCost = (g, rid, extra) => Math.round(dishIngs(rid, extra).reduce((s, id) => s + unitCost(g, id), 0));
  const suggestPrice = (cost) => Math.max(1, Math.round(cost * B.basicMargin));
  // v0.3.0 기본가의 기준 재료비 = 오늘 시세 (창고에 공짜로 생긴 재료가 있어도 기본가가 1G로 떨어지지 않게)
  const marketDishCost = (g, rid, extra) => Math.round(dishIngs(rid, extra).reduce((s, id) => s + marketPrice(g, id, ING[id].rar === 0 ? 2 : 3), 0));
  const basePrice = (g, rid, extra) => suggestPrice(marketDishCost(g, rid, extra));
  const gradeMult = (grade) => (D.RECIPE_GRADES.find((x) => x.id === grade) || { mult: 1 }).mult;
  function fairPrice(g, rid, extra) {
    const k = (g.known && g.known[rid]) || {};
    let p = REC[rid].avg * gradeMult(k.grade || 'B');
    if (extra) p += ING[extra].price * 1.3;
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
    if (ings.length >= 2 && ings.every((i) => i.rar >= 2)) out.push('luxury');
    if (els.has('light') && els.has('dark')) out.push('lightdark');
    if (bad.length >= 2) out.push('weird');
    return { combos: out, good: pairsIn(ids, D.GOOD_PAIRS), bad, tastes: t, elements: [...els], cats: [...cats] };
  }

  // ───────────────────────── 트렌드 ─────────────────────────
  function matchesTrend(trendId, ids, steps) {
    const tr = D.TRENDS.find((x) => x.id === trendId);
    if (!tr) return false;
    const s = tr.test;
    if (s.taste) return tasteTotals(ids)[s.taste] >= s.min;
    if (s.cat) return ids.some((id) => ING[id].cat === s.cat);
    if (s.noCat) return !ids.some((id) => ING[id].cat === s.noCat);
    if (s.step) return steps.includes(s.step);
    return false;
  }
  function trendMult(g, rid, extra) {
    if (!g.trend) return 1;
    return matchesTrend(g.trend.id, dishIngs(rid, extra), REC[rid].steps) ? D.TREND_PHASES[weekday(g.day)].mult : 1;
  }

  // ───────────────────────── 판매 정산 (Balatro식 계산 과정) ─────────────────────────
  // ctx: { price, grades, quals, rid, extra, customer, mods, fever, apronStack, soupBonus, trendMult, trendName }
  // 반환: { lines:[{label, op, v}], total, tip, mult, cookMult, qualMult, goodCombos, weirdHate }
  function computeSale(g, ctx) {
    const rec = REC[ctx.rid];
    const ids = dishIngs(ctx.rid, ctx.extra);
    const lines = [{ label: '메뉴가', op: '=', v: ctx.price }];
    const mods = ctx.mods || {};
    let flat = ctx.price;
    if (hasRelic(g, 'ladle') && rec.steps.includes('boil')) { flat += 30; lines.push({ label: '할머니의 국자', op: '+', v: 30 }); }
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
    if (ctx.trendMult > 1) mul(`트렌드: ${ctx.trendName || ''}`.trim(), ctx.trendMult);
    if (ctx.soupBonus && rec.steps.includes('boil')) mul('장마: 따끈한 국물', ctx.soupBonus);
    if (ctx.fever) mul('피버 타임', B.feverMult);
    if (hasRelic(g, 'apron') && ctx.apronStack > 0) mul(`광신도의 앞치마 ×${ctx.apronStack}`, 1 + 0.05 * ctx.apronStack);
    if (hasRelic(g, 'greedplate')) mul('탐욕의 금접시', 1.8);
    if (hasRelic(g, 'dice')) mul('도박사의 주사위', Math.round((0.5 + rand(g) * 2.5) * 10) / 10);
    if (customer.kind === 'goblin') mul('황금 고블린의 팁', D.SPECIALS.goblin.tip);
    if (customer.kind === 'boss') mul('보스 보상', customer.pay || 1);

    const floor = Math.round(ctx.price * 0.5);
    const total = Math.max(floor, Math.round(flat * mult));
    return { lines, total, tip: total - ctx.price, mult, cookMult, qualMult, goodCombos, weirdHate, nP, nM, combos: info.combos };
  }

  // 만족도 1~5
  function satisfaction(o) {
    let s = 3 + (o.cookMult - 1) * 4 + (o.qualMult - 1) * 2 + 0.35 * o.goodCombos
      - 1.6 * Math.max(0, o.priceRatio - 1) - 1.2 * (1 - o.patienceLeft);
    if (o.weirdHate) s -= 1.5;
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
    if (g.today && g.today.merchant) out.push(rollSpecial(g, { minRar: 2, discount: 0.5, merchant: true }));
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

  // ───────────────────────── 연구 (워들식 피드백) ─────────────────────────
  const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
  // v0.3.0 레시피 단계: 재료 수 = 조리법 수 = 단계 (1·2·3)
  const tierOf = (rid) => REC[rid].ings.length;
  // 단계별 발견 개수 (처음부터 아는 레시피는 세지 않는다)
  function tierFound(g, tier) {
    return Object.keys(g.known || {}).filter((rid) => REC[rid] && !REC[rid].start && tierOf(rid) === tier).length;
  }
  // 연구할 수 있는 가장 높은 단계. 2단계 = 1단계 레시피 B.tierUnlock[2]개 발견, 3단계 = 2단계 B.tierUnlock[3]개 발견
  function maxTier(g) {
    if (tierFound(g, 1) < B.tierUnlock[2]) return 1;
    if (tierFound(g, 2) < B.tierUnlock[3]) return 2;
    return 3;
  }
  // 연구(v0.3.0): 재료 n개 + 조리법 n개. 재료 묶음과 조리법 묶음이 둘 다 같아야 발견 (순서 무관)
  // 반환: { error } | { already } | { found } | { none } | { ids, techs, marks, techMarks, sim, target, sameIngs }
  function research(g, idsIn, techsIn) {
    const ids = [...new Set(idsIn)].sort();
    const techs = [...new Set(techsIn || [])].sort();
    const n = ids.length;
    if (n < 1 || n > 3) return { error: 'count' };
    if (techs.length !== n) return { error: 'techCount' };
    if (n > maxTier(g)) return { error: 'locked' };
    const known = g.known || {};
    const same = (r) => sameSet(r.ings, ids) && sameSet(r.steps, techs);
    const already = D.RECIPES.find((r) => known[r.id] && same(r));
    if (already) return { already: already.id };
    const pool = D.RECIPES.filter((r) => !known[r.id] && r.ings.length === n);
    const exact = pool.find(same);
    if (exact) return { found: exact.id };
    if (!pool.length) return { none: true };
    // 가장 가까운 미발견 레시피를 기준으로 힌트를 만든다 (재료 겹침을 조리법 겹침보다 무겁게)
    let best = null, bestScore = -1;
    pool.forEach((r) => {
      const io = ids.filter((x) => r.ings.includes(x)).length;
      const to = techs.filter((x) => r.steps.includes(x)).length;
      const score = io * 10 + to;
      if (score > bestScore) { best = r; bestScore = score; }
    });
    const missingCats = best.ings.filter((x) => !ids.includes(x)).map((x) => ING[x].cat);
    const marks = ids.map((id) => (best.ings.includes(id) ? 'hit' : missingCats.includes(ING[id].cat) ? 'near' : 'miss'));
    const techMarks = techs.map((t) => (best.steps.includes(t) ? 'hit' : 'miss'));
    const hits = marks.filter((m) => m === 'hit').length + techMarks.filter((m) => m === 'hit').length;
    const sim = Math.round((100 * hits) / (2 * n));
    return { ids, techs, marks, techMarks, sim, target: best.id, sameIngs: sameSet(best.ings, ids) };
  }
  const rollRecipeGrade = (g) => wpick(g, D.RECIPE_GRADES, (x) => x.w).id;
  const masteryStars = (n) => B.masteryThresholds.filter((t) => n >= t).length;

  // ───────────────────────── 주문 고르기 ─────────────────────────
  // 손님 cust: { species, wealth, loveWeird, snob, kind }, today: { mods, special }
  function orderOptions(g, cust, menu) {
    const sp = D.SPECIES.find((s) => s.id === cust.species) || { likes: {} };
    const mods = (g.today && g.today.mods) || {};
    const portions = cust.portions || 1;
    return menu.map((m, idx) => {
      const ids = dishIngs(m.rid, m.extra);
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
        else if (k === 'rare' && ids.some((id) => ING[id].rar >= 2)) util += v;
      });
      const tm = trendMult(g, m.rid, m.extra);
      if (tm > 1) util += 0.6;
      if (g.special === m.rid) util += 0.8;
      const fair = fairPrice(g, m.rid, m.extra);
      const w = wtp(fair, cust.wealth, g.rep, tm, g.special === m.rid ? 1.1 : 1);
      let p = buyProb(m.price, w);
      if (cust.snob && m.price < fair * 0.6) p *= 0.5;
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
    menu.forEach((m) => dishIngs(m.rid, m.extra).forEach((id) => { need[id] = (need[id] || 0) + perDish; }));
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

  function loanDue(g) {
    const base = D.LOAN_SCHEDULE[weekOf(g.day) - 1] || 0;
    return base + ((g.loan && g.loan.carry) || 0);
  }

  return {
    ING, REC, RELIC, MKT, Log, LEVELS, clamp, r2,
    rand, rint, pick, wpick, gauss, hasRelic,
    weekOf, weekday, isLoanDay,
    marketPrice, dishIngs, unitCost, dishCost, suggestPrice, marketDishCost, basePrice, gradeMult, fairPrice, wtp, buyProb, priceWarnings,
    tasteTotals, detectCombos, matchesTrend, trendMult,
    computeSale, satisfaction, updateRep, visitorCount, arrivalSchedule,
    rollQuality, rollSpecial, genStaples, genSpecial, addInv, invCount, servingsPossible, takeIngredient, unitSat, nightDecay, driftPrices,
    research, rollRecipeGrade, masteryStars, orderOptions, chooseOrder, rollEvent, loanDue, feverStep,
    tierOf, tierFound, maxTier, stockPlan, dishAdvice,
  };
});
