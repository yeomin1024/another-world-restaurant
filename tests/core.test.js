// VERSION: v0.5.1 — 2026-12-18 — 강화 밸런스 테스트(기대 비용 곡선) 추가 (v0.5.0: 유행 여러 개·교체, 등급 10단계, 숙련 강화 테스트 추가
// v0.4.0: 구성 재료+맛내는 재료 연구·변형 레시피·단서·재료+맛 유행·돌발 손님·한가한 시간 테스트. 실행: node --test tests/core.test.js
// v0.3.0: 단계형 레시피·장보기 계획·메뉴별 반응 테스트
// v0.2.0: 튜토리얼 단계 정의 점검 추가
// v0.1.1: 상환액 테스트를 새 일정(800/1500…)에 맞춤
// v0.1.0: 핵심 로직 단위 테스트
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/data.js');
const C = require('../js/core.js');

C.Log.setLevel('SILENT');

const newState = (seed = 12345) => ({
  rng: seed, day: 1, rep: 2.5, gold: 500, followers: 0, inv: [], known: {}, relics: [],
  marketMult: {}, priceMods: [], marketing: 'none', today: {}, buffs: {}, upgrades: {},
  custom: {}, clues: {}, trends: [], codex: { ings: {}, species: {} },
});

test('같은 시드는 같은 난수열을 만든다 (재현성)', () => {
  const a = newState(42), b = newState(42);
  const sa = Array.from({ length: 5 }, () => C.rand(a));
  const sb = Array.from({ length: 5 }, () => C.rand(b));
  assert.deepEqual(sa, sb);
  assert.ok(sa.every((x) => x >= 0 && x < 1));
});

test('기본 제안가 = 원가 × 1.3', () => {
  assert.equal(C.suggestPrice(28), 36);
  assert.equal(C.suggestPrice(100), 130);
  assert.equal(C.suggestPrice(0), 1);
});

test('v0.3.0 기본가는 오늘 시세 기준 (공짜로 얻은 재료가 있어도 1G가 되지 않음)', () => {
  const g = newState();
  C.addInv(g, 'slime', 3, 2, null, 0);           // 슬라임 습격 이벤트: 산 값 0G
  assert.equal(C.dishCost(g, 'slimejelly'), 0, '실제 원가는 0G');
  assert.equal(C.basePrice(g, 'slimejelly'), C.suggestPrice(C.marketPrice(g, 'slime', 2)));
  assert.ok(C.basePrice(g, 'slimejelly') >= 8);
});

test('구매 확률은 가격이 오를수록 줄어든다', () => {
  const w = 50;
  const ps = [20, 40, 55, 70, 100].map((p) => C.buyProb(p, w));
  for (let i = 1; i < ps.length; i++) assert.ok(ps[i] < ps[i - 1]);
  assert.ok(Math.abs(C.buyProb(55, 50) - 0.5) < 1e-9);   // 지불 의향의 1.1배 = 50%
});

test('신장개업 손님 배율은 날이 갈수록 줄어든다', () => {
  const g = newState();
  const counts = [1, 2, 3, 4, 5, 6].map((day) => { g.day = day; return C.visitorCount(g).n; });
  for (let i = 1; i < counts.length; i++) assert.ok(counts[i] <= counts[i - 1], `day${i + 1}`);
  assert.equal(C.visitorCount({ ...g, day: 5 }).parts.open, 1);
});

test('족보 판정: 바다와 대지, 화끈한 한 접시, 빛과 어둠, 괴식', () => {
  assert.ok(C.detectCombos(['boar', 'salmon', 'potato']).combos.includes('surfturf'));
  assert.ok(C.detectCombos(['boar', 'pepper', 'onion']).combos.includes('spicy'));
  assert.ok(C.detectCombos(['mushroom', 'milk', 'onion']).combos.includes('lightdark'));
  assert.ok(C.detectCombos(['slime', 'pepper', 'boar']).combos.includes('weird'));
  assert.deepEqual(C.detectCombos(['flour', 'herb', 'salt']).combos, []);
  // 사과 파이에 소금을 더하면 단짠단짠
  assert.ok(C.detectCombos(['apple', 'sugar', 'salt']).combos.includes('sweetsalty'));
});

test('기본 레시피에는 나쁜 궁합이 없다', () => {
  D.RECIPES.forEach((r) => assert.equal(C.detectCombos(r.ings.concat(r.seasons || [])).bad.length, 0, r.id));
});

test('판매 정산: PERFECT 두 번이면 메뉴가보다 비싸게 팔린다, MISS는 싸게', () => {
  const g = newState();
  const base = { price: 50, quals: [1, 1], rid: 'stew', customer: { kind: 'normal' }, mods: {}, trendMult: 1 };
  const good = C.computeSale(g, { ...base, grades: ['P', 'P'] });
  const bad = C.computeSale(g, { ...base, grades: ['M', 'M'] });
  assert.ok(good.total > 50, `good=${good.total}`);
  assert.ok(bad.total < 50, `bad=${bad.total}`);
  assert.ok(bad.total >= 25, '최소 메뉴가의 50%는 받는다');
  assert.equal(good.lines[0].v, 50);
});

test('보스 "미각을 잃은 왕"은 족보를 무시한다', () => {
  const g = newState();
  const ctx = { price: 80, grades: ['G', 'G', 'G'], quals: [1, 1, 1], rid: 'surfturf', customer: {}, trendMult: 1 };
  const normal = C.computeSale(g, { ...ctx, mods: {} });
  const king = C.computeSale(g, { ...ctx, mods: { noCombos: true } });
  assert.ok(normal.total > king.total);
});

test('v0.4.0 레시피 데이터: 조리법·단계 없음, 구성/맛내는 재료 역할 구분, 조합 중복 없음, 시작 레시피 1개', () => {
  const keys = new Set();
  D.RECIPES.forEach((r) => {
    assert.equal(r.steps, undefined, `${r.id}: 조리법 삭제`);
    assert.ok(r.ings.length >= 1, r.id);
    r.ings.forEach((id) => assert.notEqual(C.ING[id].role, 'season', `${r.id}: ings는 구성 재료`));
    (r.seasons || []).forEach((id) => assert.equal(C.ING[id].role, 'season', `${r.id}: seasons는 맛내는 재료`));
    const k = [...r.ings].sort().join() + '|' + [...(r.seasons || [])].sort().join();
    assert.ok(!keys.has(k), `${r.id}: 같은 조합이 이미 있음`);
    keys.add(k);
  });
  assert.deepEqual(D.RECIPES.filter((r) => r.start).map((r) => r.id), ['bakedpotato']);
  assert.equal(D.TECH, undefined);
  // 구성 재료에는 맛이 없는 것도, 있는 것도 있다
  const mains = D.INGREDIENTS.filter((i) => i.role !== 'season');
  assert.ok(mains.some((i) => Object.keys(i.t).length === 0) && mains.some((i) => Object.keys(i.t).length > 0));
  assert.ok(D.INGREDIENTS.filter((i) => i.role === 'season' && i.rar === 0).length >= 4, '기본 맛내는 재료');
});

test('v0.4.0 연구: 정확히 같으면 발견, 알면 already, 구성 재료 개수 제한 없음', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  assert.equal(C.research(g, ['boar', 'potato'], []).found, 'stew');
  assert.equal(C.research(g, ['potato'], []).already, 'bakedpotato');
  assert.equal(C.research(g, ['potato'], ['sugar']).found, 'sweetpotato', '맛내는 재료까지 같아야 그 레시피');
  assert.equal(C.research(g, ['potato', 'boar', 'carrot'], []).found, 'royalstew');
  assert.equal(C.research(g, [], []).error, 'count');
  assert.equal(C.research(g, ['salt'], []).error, 'role', '맛내는 재료만으로는 구성 재료가 될 수 없다');
  assert.equal(C.research(g, ['potato'], ['boar']).error, 'role');
});

test('v0.4.0 변형 레시피: 레시피 재료 + 다른 재료 → "이상한 ○○", 재료가 많을수록 적정가·만족도 하락', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  const r1 = C.research(g, ['potato', 'carrot'], []);
  assert.equal(r1.variant.base, 'bakedpotato');
  assert.deepEqual(r1.variant.extras, ['carrot']);
  const r2 = C.research(g, ['potato', 'carrot', 'onion', 'flour'], ['salt']);
  assert.equal(r2.variant.base, 'carrotonion', '재료가 가장 많은 레시피가 기준');
  assert.equal(r2.variant.extras.length, 3);
  // 변형을 등록하면 같은 조합은 already
  g.custom[r1.variant.id] = { base: 'bakedpotato', extras: r1.variant.extras, ings: r1.variant.ings, seasons: r1.variant.seasons };
  g.known[r1.variant.id] = { grade: 'B' };
  assert.equal(C.research(g, ['potato', 'carrot'], []).already, r1.variant.id);
  g.custom[r2.variant.id] = { base: r2.variant.base, extras: r2.variant.extras, ings: r2.variant.ings, seasons: r2.variant.seasons };
  g.known[r2.variant.id] = { grade: 'B' };
  const f0 = C.fairPrice(g, 'carrotonion'), f3 = C.fairPrice(g, r2.variant.id), g0 = C.fairPrice(g, 'bakedpotato'), g1 = C.fairPrice(g, r1.variant.id);
  assert.ok(g0 > g1, `${g0} > ${g1}`);
  assert.ok(f0 > f3, `${f0} > ${f3}`);
  assert.ok(f3 >= Math.round(40 * C.variantFactor(99)));
  const sat = (extra) => C.satisfaction({ cookMult: 1, qualMult: 1, goodCombos: 0, priceRatio: 1, patienceLeft: 1, extraCount: extra });
  assert.ok(sat(0) > sat(1) && sat(1) > sat(3));
  // 변형은 원래 레시피 재료 + 추가 재료를 모두 소비한다
  assert.deepEqual(C.dishIngs(g, r1.variant.id).sort(), ['carrot', 'potato']);
  assert.equal(C.recOf(g, r1.variant.id).base, 'bakedpotato');
  assert.match(C.variantName(g, 'bakedpotato'), /^\S+ 구운 땅굴감자$/);
});

test('v0.4.0 연구 피드백: 어느 레시피도 아니면 가까운 레시피와 비교', () => {
  const g = newState();
  const r = C.research(g, ['truffle'], []);
  assert.equal(r.target, 'minosteak');
  assert.deepEqual(r.marks, ['hit']);
  const r2 = C.research(g, ['milk'], ['salt']);
  assert.ok(r2.marks && r2.seasonMarks.length === 1);
});

test('v0.4.0 단서: 재료 일부만 알려 주고, 같은 레시피를 또 들으면 하나씩 늘며 전부는 알려 주지 않는다', () => {
  const g = newState(3);
  const seen = {};
  for (let i = 0; i < 400; i++) {
    const c = C.rollClue(g);
    if (!c) break;
    seen[c.rid] = c;
    const items = C.clueItems(C.REC[c.rid]);
    if (items.length === 1) assert.equal(c.catOnly, true);
    else assert.ok(c.rev.length < items.length, `${c.rid}: 전부 알려 주면 안 됨`);
  }
  assert.ok(Object.keys(seen).length > 20, '여러 레시피의 단서가 나온다');
  // 이미 아는 레시피의 단서는 나오지 않는다
  const g2 = newState(3);
  D.RECIPES.forEach((r) => { g2.known[r.id] = {}; });
  assert.equal(C.rollClue(g2), null);
});

test('v0.5.0 유행: 재료 종류·특정 재료·맛 중 한 가지 조건만 갖고, 여러 개가 동시에 돈다', () => {
  const T = (id) => D.TRENDS.find((t) => t.id === id);
  assert.equal(C.trendMatches(T('cat-meat'), ['boar']), true);
  assert.equal(C.trendMatches(T('cat-meat'), ['potato', 'pepper']), false);
  assert.equal(C.trendMatches(T('ing-potato'), ['potato', 'salt']), true);
  assert.equal(C.trendMatches(T('taste-spicy'), ['potato', 'pepper']), true, '맛 조건은 맛내는 재료로도 채운다');
  assert.equal(C.trendMatches(T('taste-spicy'), ['boar']), false);
  D.TRENDS.forEach((t) => assert.ok(['cat', 'ing', 'taste'].includes(t.kind), t.id));
  assert.ok(D.TRENDS.some((t) => t.kind === 'cat') && D.TRENDS.some((t) => t.kind === 'ing') && D.TRENDS.some((t) => t.kind === 'taste'));
  // 여러 유행이 겹치면 가장 높은 배율 + 겹침 보너스
  const g = newState(); g.day = 2;
  g.trends = [{ id: 'cat-meat', start: 1, dur: 3 }, { id: 'taste-spicy', start: 2, dur: 2 }, { id: 'ing-potato', start: 1, dur: 4 }];
  const h = C.trendHits(g, 'firestir');
  assert.deepEqual(h.hits.map((t) => t.id).sort(), ['cat-meat', 'taste-spicy']);
  assert.equal(h.mult, 1.5 + D.BAL.trendCombo);
  assert.equal(C.trendHits(g, 'bakedpotato').hits.length, 1);
  assert.equal(C.trendMult(g, 'flatbread'), 1);
  assert.deepEqual(C.ingTrendHits(g, 'pepper').map((t) => t.id), ['taste-spicy']);
});

test('v0.5.0 유행 교체: 기간이 끝나면 바뀌고, 항상 B.trendCount개가 돈다', () => {
  const g = newState(11);
  C.initTrends(g);
  assert.equal(g.trends.length, D.BAL.trendCount);
  assert.equal(new Set(g.trends.map((t) => t.id)).size, g.trends.length);
  const durs = g.trends.map((t) => t.dur).sort();
  assert.deepEqual(durs, [2, 3, 4]);
  let changed = 0;
  for (let day = 2; day <= 30; day++) {
    g.day = day;
    const before = g.trends.map((t) => t.id).join();
    const r = C.rollTrends(g);
    assert.equal(g.trends.length, D.BAL.trendCount);
    g.trends.forEach((t) => assert.ok(day < t.start + t.dur && t.dur >= 2 && t.dur <= 4));
    r.removed.forEach((id) => assert.ok(!r.added.includes(id), '방금 끝난 유행이 바로 다시 나오지 않음'));
    if (g.trends.map((t) => t.id).join() !== before) changed++;
  }
  assert.ok(changed >= 10, `30일 동안 유행이 자주 바뀐다 (${changed}회)`);
  // 단계: 첫날 태동, 3일 이상 유행의 마지막 날 과열
  assert.equal(C.trendPhase({ start: 5, dur: 3 }, 5).name, '태동');
  assert.equal(C.trendPhase({ start: 5, dur: 3 }, 6).name, '유행');
  assert.equal(C.trendPhase({ start: 5, dur: 3 }, 7).name, '과열');
  assert.equal(C.trendPhase({ start: 5, dur: 2 }, 6).name, '유행');
});

test('v0.5.0 등급 10단계: 희귀도 10개, 단계마다 재료 2종 이상, 레시피 등급 = 재료 최고 등급', () => {
  assert.equal(D.RARITY.length, 10);
  for (let r = 0; r < 10; r++) assert.ok(D.INGREDIENTS.filter((i) => i.rar === r).length >= (r === 0 ? 10 : 2), `등급 ${r} 재료 수`);
  assert.equal(D.RECIPE_GRADES.length, 10);
  assert.ok(D.INGREDIENTS.length >= 55);
  assert.equal(C.recTier('bakedpotato'), 0);
  assert.equal(C.recTier('minosteak'), 4);
  assert.equal(C.recTier('creationfeast'), 9);
  for (let r = 0; r < 10; r++) assert.ok(D.RECIPES.some((x) => C.recTier(x.id) === r), `등급 ${r} 레시피`);
  assert.equal(C.recTier('stew~x'), C.recTier('stew'), '변형은 원래 레시피 등급');
  D.RECIPES.forEach((r) => r.ings.concat(r.seasons || []).forEach((id) => assert.ok(C.ING[id], `${r.id}: 없는 재료 ${id}`)));
});

test('v0.5.0 숙련 강화: 비용·확률·성공/실패·연속 실패 보정·최대 레벨', () => {
  const g = newState(21);
  g.gold = 10000; g.known.bakedpotato = { grade: 'B', mastery: 0 };
  C.addInv(g, 'potato', 40);
  let info = C.enhanceInfo(g, 'bakedpotato');
  assert.equal(info.chance, 0.9);
  assert.deepEqual(info.items, [{ id: 'potato', need: 1, have: 40 }]);
  const fair0 = C.fairPrice(g, 'bakedpotato');
  // 재료·골드 부족이면 시도 불가, 상태는 그대로
  const poor = newState(); poor.gold = 5; poor.known.bakedpotato = { grade: 'B' };
  assert.equal(C.enhance(poor, 'bakedpotato').error, 'gold');
  poor.gold = 500;
  assert.equal(C.enhance(poor, 'bakedpotato').error, 'items');
  assert.equal(poor.gold, 500);
  // 실제 시도: 골드와 재료가 줄고, 성공하면 레벨이 오른다
  let ups = 0, tries = 0;
  while (tries < 200 && (g.known.bakedpotato.mastery || 0) < D.BAL.masteryMax) {
    g.gold = 10000; C.addInv(g, 'potato', 5);
    const goldBefore = g.gold, potBefore = C.invCount(g, 'potato'), lvBefore = g.known.bakedpotato.mastery;
    const r = C.enhance(g, 'bakedpotato'); tries++;
    assert.equal(g.gold, goldBefore - r.info.gold);
    assert.equal(C.invCount(g, 'potato'), potBefore - r.info.items[0].need);
    assert.equal(g.known.bakedpotato.mastery, r.success ? lvBefore + 1 : lvBefore);
    if (r.success) ups++; else assert.ok(g.known.bakedpotato.pity >= 1);
  }
  assert.equal(g.known.bakedpotato.mastery, D.BAL.masteryMax, `${tries}번 만에 최대 레벨`);
  assert.equal(C.enhance(g, 'bakedpotato').error, 'max');
  assert.ok(C.fairPrice(g, 'bakedpotato') > fair0, '숙련이 오르면 적정가가 오른다');
  assert.equal(C.masteryLv(g, 'bakedpotato'), 10);
  // 연속 실패 보정과 재료량 증가
  g.known.bakedpotato.mastery = 4; g.known.bakedpotato.pity = 3;
  info = C.enhanceInfo(g, 'bakedpotato');
  assert.equal(info.base, 0.6);
  assert.ok(Math.abs(info.chance - 0.75) < 1e-9);
  assert.equal(info.items[0].need, 2);
  g.known.bakedpotato.mastery = 8;
  assert.equal(C.enhanceInfo(g, 'bakedpotato').items[0].need, 3);
  // 확률 분포: 성공률이 설정과 맞는다 (Lv0, 90%)
  const gg = newState(5); gg.known.bakedpotato = { grade: 'B', mastery: 0 };
  let ok = 0;
  for (let i = 0; i < 2000; i++) { gg.gold = 1e6; C.addInv(gg, 'potato', 1); gg.known.bakedpotato.mastery = 0; gg.known.bakedpotato.pity = 0; if (C.enhance(gg, 'bakedpotato').success) ok++; }
  assert.ok(ok / 2000 > 0.86 && ok / 2000 < 0.94, `성공률 ${ok / 2000}`);
});

test('v0.4.0 조리 미니게임 판 수: 재료가 많을수록 늘고(1~3판) 같은 요리는 늘 같은 순서', () => {
  const g = newState();
  g.custom['stew~a'] = { base: 'stew', extras: ['carrot', 'onion', 'flour', 'salt', 'sugar'], ings: ['boar', 'potato', 'carrot', 'onion', 'flour'], seasons: ['salt', 'sugar'] };
  assert.equal(C.cookRounds(g, 'bakedpotato').length, 1);
  assert.equal(C.cookRounds(g, 'royalstew').length, 1);
  assert.equal(C.cookRounds(g, 'stew~a').length, 3);
  assert.deepEqual(C.cookRounds(g, 'stew~a'), C.cookRounds(g, 'stew~a'));
  C.cookRounds(g, 'stew~a').forEach((id) => assert.ok(D.COOK[id]));
});

test('v0.4.0 돌발 손님: 주차가 오를수록 자주·다양하게, 1주차에는 진상만', () => {
  const count = (day) => {
    const g = newState(99); g.day = day;
    const c = { none: 0, rude: 0, gourmet: 0, thief: 0 };
    for (let i = 0; i < 4000; i++) c[C.surpriseRoll(g) || 'none']++;
    return c;
  };
  const w1 = count(1), w3 = count(15), w5 = count(29);
  assert.equal(w1.gourmet + w1.thief, 0);
  assert.ok(w1.rude > 0);
  assert.equal(w3.gourmet > 0 && w3.thief > 0, true);
  assert.ok(4000 - w5.none > 4000 - w3.none && 4000 - w3.none > 4000 - w1.none);
});

test('v0.4.0 돌발 손님 정산: 진상은 PERFECT면 감동·아니면 값 깎기, 미식가는 이상한 재료를 간파', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  const base = { price: 50, quals: [1], rid: 'bakedpotato', mods: {}, trendMult: 1 };
  const rudeBad = C.computeSale(g, { ...base, grades: ['G'], customer: { trait: 'rude' } });
  const rudeGood = C.computeSale(g, { ...base, grades: ['P'], customer: { trait: 'rude' } });
  const plain = C.computeSale(g, { ...base, grades: ['G'], customer: {} });
  assert.ok(rudeBad.total < plain.total && rudeGood.total > plain.total);
  assert.ok(rudeBad.satBonus < 0 && rudeGood.satBonus > 0);
  const gPerfect = C.computeSale(g, { ...base, grades: ['P'], customer: { trait: 'gourmet' } });
  assert.ok(gPerfect.lines.some((l) => l.label.includes('극찬')));
  g.custom['bakedpotato~carrot'] = { base: 'bakedpotato', extras: ['carrot'], ings: ['potato', 'carrot'], seasons: [] };
  const gVariant = C.computeSale(g, { ...base, rid: 'bakedpotato~carrot', quals: [1, 1], grades: ['P'], customer: { trait: 'gourmet' } });
  assert.ok(gVariant.satBonus < 0);
  assert.equal(gVariant.extraCount, 1);
});

test('v0.4.0 한가한 시간 건너뛰기: 다음 손님이 idleGap보다 멀 때만, 그만큼 남기고 감는다', () => {
  assert.equal(C.idleSkip(10, 12, true), 0);
  assert.equal(C.idleSkip(10, 10 + D.BAL.idleGap, true), 0);
  assert.equal(C.idleSkip(10, 60, true), 50 - D.BAL.idleGap);
  assert.equal(C.idleSkip(10, 60, false), 0, '손님·주문이 있으면 건너뛰지 않음');
  assert.equal(C.idleSkip(10, null, true), 0);
});

test('v0.3.0 장보기 계획: 예상 손님 × 1.1 을 메뉴 수로 나눠 모자란 재료를 센다', () => {
  const g = newState();
  C.addInv(g, 'potato', 10);
  const one = C.stockPlan(g, [{ rid: 'bakedpotato' }], 18);
  assert.equal(one.perDish, 20);
  assert.deepEqual(one.lines, [{ id: 'potato', need: 20, have: 10, buy: 10 }]);
  // 두 요리가 감자를 같이 쓰면 필요량이 합쳐진다
  const two = C.stockPlan(g, [{ rid: 'bakedpotato' }, { rid: 'sweetpotato' }], 18);
  assert.equal(two.perDish, 10);
  assert.deepEqual(two.lines.map((l) => `${l.id}:${l.need}`), ['potato:20', 'sugar:10']);
  const stew = C.stockPlan(g, [{ rid: 'stew' }], 9);
  assert.deepEqual(stew.lines.map((l) => `${l.id}:${l.buy}`), ['boar:10', 'potato:0']);
  assert.deepEqual(C.stockPlan(g, [], 18).lines, []);
});

test('v0.3.0 메뉴별 반응: 판정과 조언 (재료 부족·가격 올림·가격 내림·주문 없음)', () => {
  const base = { orders: 0, sold: 0, satSum: 0, priceLeft: 0, missed: 0, lost: 0, price: 7, fair: 18 };
  // 싸게 팔아 만족도 높고 비싸다는 손님이 없음 → 올려도 됨, 제안가 = 적정가의 85%
  let a = C.dishAdvice({ ...base, orders: 12, sold: 12, satSum: 12 * 4.4 });
  assert.equal(a.label, '아주 좋음');
  assert.equal(a.tips[0].price, 15);
  // 재료가 떨어져 놓침 → 재료 조언이 먼저
  a = C.dishAdvice({ ...base, orders: 10, sold: 10, satSum: 40, missed: 4 });
  assert.match(a.tips[0].text, /재료/);
  // 비싸서 많이 떠남 → 10% 내린 가격 제안
  a = C.dishAdvice({ ...base, price: 30, orders: 4, sold: 4, satSum: 13, priceLeft: 5 });
  assert.equal(a.tips[0].price, 27);
  assert.equal(a.label, '보통');
  // 만족도가 낮을 때 원인: 조리 실수 → PERFECT 조언 / 값이 적정가보다 비쌈 → 가격 내림 제안
  a = C.dishAdvice({ ...base, orders: 5, sold: 5, satSum: 12, cookSum: 4 });
  assert.match(a.tips.map((t) => t.text).join(), /PERFECT/);
  a = C.dishAdvice({ ...base, price: 25, orders: 5, sold: 5, satSum: 12, cookSum: 5.5 });
  assert.equal(a.tips.find((t) => t.price).price, 23);
  // 재료 소진으로 일찍 닫음
  a = C.dishAdvice({ ...base, orders: 5, sold: 5, satSum: 20, soldoutClose: true });
  assert.match(a.tips[0].text, /일찍 문을 닫/);
  // 아무도 안 시킴
  a = C.dishAdvice({ ...base });
  assert.equal(a.tone, 'none');
  assert.match(a.tips[0].text, /주문하지 않았/);
});

test('v0.3.0 주문: 재료가 떨어진 요리를 원한 손님은 soldout + wanted로 기록된다', () => {
  const g = newState();
  C.addInv(g, 'boar', 3);
  const menu = [{ rid: 'bakedpotato', price: 7 }, { rid: 'boarsteak', price: 20 }];
  // 엘프: 멧돼지는 거부, 감자는 품절 → 감자 요리를 원했지만 품절
  const res = C.chooseOrder(g, { species: 'elf', wealth: 1.2 }, menu);
  assert.equal(res.leave, 'soldout');
  assert.equal(res.wanted.rid, 'bakedpotato');
});

test('창고: 신선도 낮은 것부터 꺼내고, 밤마다 상한다', () => {
  const g = newState();
  C.addInv(g, 'boar', 2, 3, null, 14);
  g.inv[0].fresh = 1;
  C.addInv(g, 'boar', 3, 2, null, 12);
  assert.equal(C.invCount(g, 'boar'), 5);
  const taken = C.takeIngredient(g, 'boar', 1);
  assert.equal(taken[0].fresh, 1);
  const spoiled = C.nightDecay(g);
  assert.deepEqual(spoiled, [{ id: 'boar', qty: 1 }]);
  assert.equal(C.invCount(g, 'boar'), 3);
  C.addInv(g, 'salt', 4);
  for (let i = 0; i < 20; i++) C.nightDecay(g);
  assert.equal(C.invCount(g, 'salt'), 4, '마나 소금은 상하지 않는다');
});

test('주문: 엘프는 고기 요리를 시키지 않는다', () => {
  const g = newState();
  C.addInv(g, 'boar', 5); C.addInv(g, 'potato', 5); C.addInv(g, 'carrot', 5);
  const menu = [{ rid: 'stew', price: 40 }];
  const res = C.chooseOrder(g, { species: 'elf', wealth: 1.2 }, menu);
  assert.equal(res.leave, 'nothing');
  assert.deepEqual(res.all[0].reasons, ['refuse']);
});

test('불운 보정: 나쁜 이벤트가 2번 이어지면 다음엔 나쁜 이벤트가 안 나온다', () => {
  const g = newState(7);
  for (let i = 0; i < 200; i++) {
    g.badStreak = 2;
    const id = C.rollEvent(g);
    if (id) assert.notEqual(D.EVENTS.find((e) => e.id === id).type, 'bad');
  }
});

test('상환금: 주차마다 오르고 밀린 금액이 더해진다', () => {
  const g = newState();
  g.day = 7; g.loan = { carry: 0 };
  assert.equal(C.loanDue(g), 800);
  g.day = 14; g.loan.carry = 360;
  assert.equal(C.loanDue(g), 1860);
});

test('v0.1.1 피버 게이지: PERFECT +1 · GOOD 유지 · MISS 초기화 · 피버 중 적립 없음', () => {
  let c = 0, fired = 0;
  for (const gr of ['P', 'G', 'P', 'G', 'P', 'P']) { const r = C.feverStep(c, 0, gr, 5); c = r.combo; fired += r.triggered; }
  assert.equal(c, 4); assert.equal(fired, 0);
  let r = C.feverStep(c, 0, 'P', 5);
  assert.equal(r.triggered, true); assert.equal(r.combo, 0);
  assert.equal(C.feverStep(3, 0, 'M', 5).combo, 0);
  r = C.feverStep(2, 7.5, 'P', 5);
  assert.equal(r.combo, 2); assert.equal(r.triggered, false);
});

// v0.2.0 튜토리얼 단계 정의 점검 (브라우저 없이 정의만 확인)
test('v0.2.0 튜토리얼 단계: id 중복 없음 · 넘어가는 방법이 하나씩 · 단계 이름 유효', () => {
  global.window = global.window || {};
  require('../js/tutorial.js');
  const STEPS = global.window.AWR_TUT.STEPS;
  assert.ok(STEPS.length >= 10);
  assert.equal(new Set(STEPS.map((s) => s.id)).size, STEPS.length);
  for (const s of STEPS) {
    assert.ok(['prep', 'service', 'night'].includes(s.phase), `${s.id} phase`);
    const ways = [!!s.next, typeof s.until === 'function'].filter(Boolean).length;
    assert.equal(ways, 1, `${s.id}: next 또는 until 중 정확히 하나`);
    if (s.wait) assert.equal(typeof s.until, 'function', `${s.id}: wait 단계는 until 필요`);
    if (!s.wait) assert.equal(typeof s.text, 'function', `${s.id}: 대사 필요`);
  }
  assert.ok(STEPS[STEPS.length - 1].next, '마지막 단계는 다음 버튼으로 끝남');
  // 순서: 준비 → 장사 → 정산 → 다음 날 준비
  const order = STEPS.map((s) => s.phase).filter((p, i, a) => p !== a[i - 1]);
  assert.deepEqual(order, ['prep', 'service', 'night', 'prep']);
});

test('v0.5.1 강화 밸런스: 기대 비용·회수 기간이 단조 증가하고 상한 안에 든다', () => {
  const B = D.BAL, att = (lv) => { let e = 0, alive = 1; for (let p = 0; p < 300; p++) { e += alive; alive *= 1 - Math.min(0.95, Math.max(0.02, B.enhanceChance[lv] + B.enhancePity * p)); } return e; };
  let cum = 0, prev = 0;
  for (let lv = 0; lv < B.masteryMax; lv++) {
    const f = B.enhanceGold.base + B.enhanceGold.step * lv;
    cum += f * att(lv);
    const payback = f * att(lv) / B.masteryPrice;      // 레벨 +1(적정가 +3%)의 골드 회수에 필요한 판매 수
    assert.ok(payback > prev, `Lv${lv} 회수 판매 수가 직전 레벨보다 커야 한다`);
    assert.ok(payback >= 10 && payback <= 200, `Lv${lv} 회수 판매 수 ${payback.toFixed(0)}`);
    prev = payback;
  }
  assert.ok(cum >= 15 && cum <= 22, `최대 레벨까지 기대 골드 = 평균가의 ${cum.toFixed(1)}배`);
  // 실제 함수가 상수를 따른다 (평균가 90 레시피, Lv5 → 90 × 0.9 = 81G)
  const g = newState(3); g.known.bakedpotato = { grade: 'B', mastery: 5 };
  const avg = C.recOf(g, 'bakedpotato').avg;
  assert.equal(C.enhanceInfo(g, 'bakedpotato').gold, Math.max(B.enhanceGold.min, Math.round(avg * 0.9)));
});
