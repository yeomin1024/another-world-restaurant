// VERSION: v0.12.0 — 2026-12-20 — 등급 F~SSS·분류(CATS)·식량창고 파밍(평판 비례)·시세/상함/냉장고 삭제·희귀 상인·시작 골드 0 테스트
// VERSION: v0.11.0 — 2026-12-19 — 장소별 1종 시작·보물상자·특수 효과 가구(좌석 배율) 테스트
// v0.10.0 — 2026-12-19 — 배치(layout.js) 규칙·자동 배치·장면 충돌 테스트
// v0.9.0 — 2026-12-19 — 첫 뽑기·직접 서비스 상수·식당 배치(길찾기·충돌) 테스트
// v0.8.0 — 2026-12-19 — 스테이지 해금·뽑기 등급 상한·재료 구하는 곳·조리법 연구/강화·단서 가능 재료·스테이지 최소 단서·유행 개수·논레시피 개성·세트 구매 테스트 (v0.7.0 — 파밍 하루 1회 뽑기·식료품 상점 등급 제한·다단계 확장·손님 수·의뢰·조리 미니게임 순환·버린 조합 테스트
// v0.6.0 — 2026-12-18 — 파밍·평판 레벨·반응 확률·가격 범위·시너지·손님 규모·논레시피·유행 가변 기간 테스트 (v0.5.1 — 강화 밸런스 테스트(기대 비용 곡선) 추가 (v0.5.0: 유행 여러 개·교체, 등급 10단계, 숙련 강화 테스트 추가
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

const allTechs = () => Object.fromEntries(D.TECH_ORDER.map((t) => [t, 1]));
const newState = (seed = 12345) => ({
  rng: seed, day: 1, techs: allTechs(), rep: 2.5, gold: 500, followers: 0, inv: [], known: {}, relics: [],
  marketing: 'none', today: {}, buffs: {}, upgrades: {},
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
  assert.ok(Math.abs(C.buyProb(50 * D.BAL.buyMid, 50) - 0.5) < 1e-9);   // 지불 의향의 buyMid배 = 50% (v0.7.0: 1.25)
});

test('신장개업 손님 배율은 날이 갈수록 줄어든다', () => {
  const g = newState();
  const counts = [1, 2, 3, 4, 5, 6].map((day) => { g.day = day; return C.visitorCount(g).n; });
  for (let i = 1; i < counts.length; i++) assert.ok(counts[i] <= counts[i - 1], `day${i + 1}`);
  assert.equal(C.visitorCount({ ...g, day: 5 }).parts.open, 1);
});

test('족보 판정: 바다와 대지, 화끈한 한 접시, 단짠단짠, 괴식 (v0.6.0: 원소 족보 삭제)', () => {
  assert.ok(C.detectCombos(['boar', 'salmon', 'potato']).combos.includes('surfturf'));
  assert.ok(C.detectCombos(['boar', 'pepper', 'onion']).combos.includes('spicy'));
  assert.ok(C.detectCombos(['slime', 'pepper', 'boar']).combos.includes('weird'));
  assert.deepEqual(C.detectCombos(['flour', 'herb', 'salt']).combos, []);
  assert.ok(C.detectCombos(['apple', 'sugar', 'salt']).combos.includes('sweetsalty'));
  ['elem4', 'elem5', 'lightdark'].forEach((k) => assert.equal(D.COMBOS[k], undefined, `${k}: 원소 구분과 함께 삭제`));
  assert.ok(!C.detectCombos(['mushroom', 'milk', 'onion']).combos.includes('lightdark'));
  // 맛 추가 아이템: 모든 요리의 해당 맛 합계에 더해진다
  const g = newState(); g.relics = ['jarSpicy'];
  assert.equal(C.tasteTotals(['potato'], g).spicy, 1);
  assert.ok(!C.detectCombos(['boar', 'onion'], newState()).combos.includes('spicy'));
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

test('v0.6.0 레시피 데이터: 재료만으로 조합(맛내기 삭제), 조합 중복 없음, 음식 유형 3종, 시작 레시피 1개', () => {
  const keys = new Set();
  D.RECIPES.forEach((r) => {
    assert.equal(r.steps, undefined, `${r.id}: 단계형 조리법 삭제`);
    assert.ok(r.techs.length >= 1 && r.techs.every((t) => D.TECH[t]), `${r.id}: v0.8.0 조리법 지정`);
    assert.equal(r.seasons, undefined, `${r.id}: 맛내기 구분 삭제`);
    assert.ok(r.ings.length >= 1, r.id);
    assert.ok(['main', 'side', 'drink'].includes(r.type), `${r.id}: 음식 유형`);
    const k = [...r.ings].sort().join() + '|' + [...r.techs].sort().join();
    assert.ok(!keys.has(k), `${r.id}: 같은 재료+조리법 조합이 이미 있음`);
    keys.add(k);
  });
  D.INGREDIENTS.forEach((i) => { assert.equal(i.role, undefined, `${i.id}: 구성/맛내기 구분 삭제`); assert.ok(D.CATS[i.cat], `${i.id}: 재료 분류`); assert.equal(i.place, undefined, `${i.id}: 밭·목장·바다 삭제`); });
  assert.deepEqual(D.RECIPES.filter((r) => r.start).map((r) => r.id), ['bakedpotato']);
  ['main', 'side', 'drink'].forEach((t) => assert.ok(D.RECIPES.filter((r) => r.type === t).length >= 10, `${t} 레시피가 충분`));
  // 맛이 없는 재료도, 있는 재료도 있다
  assert.ok(D.INGREDIENTS.some((i) => Object.keys(i.t).length === 0) && D.INGREDIENTS.some((i) => Object.keys(i.t).length > 0));
  // 후반에는 F~B등급(id 0~4) 재료가 20종 이상, 분류도 4개 이상 풀에 있다
  { const pool = C.farmPool({ day: 90, repLv: 10 }); assert.ok(pool.length >= 18, `풀 ${pool.length}`); assert.ok(new Set(pool.map((i) => i.cat)).size >= 4); }
  // 등급 이름은 F~SSS (v0.12.0)
  assert.deepEqual(D.RARITY.map((r) => r.name), ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']);
  assert.equal(C.gradeNo(0), 'F'); assert.equal(C.gradeNo(8), 'SSS');
});

test('v0.6.0 연구: 정확히 같으면 발견, 알면 already, 개수 제한 없음', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  assert.equal(C.research(g, ['boar', 'potato'], ['chop', 'boil']).found, 'stew');
  assert.equal(C.research(g, ['potato'], ['grill']).already, 'bakedpotato');
  assert.equal(C.research(g, ['potato', 'sugar'], ['boil']).found, 'sweetpotato', '맛내기였던 설탕도 이제 그냥 재료');
  assert.equal(C.research(g, ['potato', 'boar', 'carrot'], ['infuse', 'boil', 'chop']).found, 'royalstew', '조리법 순서는 상관없다');
  assert.equal(C.research(g, [], ['grill']).error, 'count');
  assert.equal(C.research(g, ['nope'], ['grill']).error, 'role');
  // v0.8.0 같은 재료라도 조리법이 다르면 다른 요리다 (구운 감자 ≠ 끓인 감자)
  const wrong = C.research(g, ['potato'], ['boil']);
  assert.ok(wrong.nonrecipe && wrong.hint && wrong.hint.techMarks.length === 1, '조리법이 다르면 논레시피 + 조리법 힌트');
  assert.ok(wrong.nonrecipe.id.endsWith('|boil'));
  // 가지지 않은 조리법은 쓸 수 없다
  const g2 = newState(); g2.techs = C.startTechs();
  assert.equal(C.research(g2, ['potato'], ['fry']).error, 'tech');
  assert.equal(C.research(g2, ['potato'], []).error, 'tech');
  // 소금 하나도 단독 재료로 연구할 수 있다 (구성/맛내기 구분이 없음)
  assert.ok(C.research(g, ['salt'], ['grill']).nonrecipe);
});

test('v0.6.0 변형 레시피: 레시피 재료 + 다른 재료 → "이상한 ○○", 재료가 많을수록 적정가·만족도 하락', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  const r1 = C.research(g, ['potato', 'carrot'], ['grill']);
  assert.equal(r1.variant.base, 'bakedpotato');
  assert.deepEqual(r1.variant.extras, ['carrot']);
  const r2 = C.research(g, ['potato', 'carrot', 'onion', 'flour', 'salt'], ['chop', 'fry']);
  assert.equal(r2.variant.base, 'carrotonion', '재료가 가장 많은 레시피가 기준');
  assert.equal(r2.variant.extras.length, 3);
  g.custom[r1.variant.id] = { base: 'bakedpotato', extras: r1.variant.extras, ings: r1.variant.ings, seasons: [] };
  g.known[r1.variant.id] = { grade: 'B' };
  assert.equal(C.research(g, ['potato', 'carrot'], ['grill']).already, r1.variant.id);
  g.custom[r2.variant.id] = { base: r2.variant.base, extras: r2.variant.extras, ings: r2.variant.ings, seasons: [] };
  g.known[r2.variant.id] = { grade: 'B' };
  const f0 = C.fairPrice(g, 'carrotonion'), f3 = C.fairPrice(g, r2.variant.id), g0 = C.fairPrice(g, 'bakedpotato'), g1 = C.fairPrice(g, r1.variant.id);
  assert.ok(g0 > g1, `${g0} > ${g1}`);
  assert.ok(f0 > f3, `${f0} > ${f3}`);
  const sat = (extra) => C.satisfaction({ cookMult: 1, qualMult: 1, goodCombos: 0, priceRel: 1, patienceLeft: 1, extraCount: extra });
  assert.ok(sat(0) > sat(1) && sat(1) > sat(3));
  assert.deepEqual(C.dishIngs(g, r1.variant.id).sort(), ['carrot', 'potato']);
  assert.equal(C.recOf(g, r1.variant.id).base, 'bakedpotato');
  assert.match(C.variantName(g, 'bakedpotato'), /^\S+ 구운 땅굴감자$/);
});

test('v0.6.0 논레시피: 어느 레시피도 아닌 조합은 재료 시세 합 ×2.0 평균가로 등록되고, 공식 레시피보다 싸다', () => {
  const g = newState();
  const r = C.research(g, ['salt', 'vinegar']);
  assert.ok(r.nonrecipe, '소금+식초는 어느 레시피에도 안 묶인다');
  assert.equal(r.nonrecipe.avg, Math.max(8, Math.round((C.ING.salt.price + C.ING.vinegar.price) * D.BAL.nonRecipeMult)));
  assert.ok(r.hint && r.hint.sim > 0, '가까운 레시피 힌트가 함께 온다');
  g.custom[r.nonrecipe.id] = { nonrecipe: true, ings: r.nonrecipe.ings, avg: r.nonrecipe.avg };
  g.known[r.nonrecipe.id] = { grade: 'B', name: '내가 지은 이름', nonrecipe: true };
  assert.equal(C.research(g, ['salt', 'vinegar']).already, r.nonrecipe.id);
  assert.equal(C.isNonRecipe(g, r.nonrecipe.id), true);
  assert.equal(C.recOf(g, r.nonrecipe.id).nonrecipe, true);
  assert.equal(C.fairPrice(g, r.nonrecipe.id), r.nonrecipe.avg);
  assert.deepEqual(C.dishIngs(g, r.nonrecipe.id).sort(), ['salt', 'vinegar']);
  assert.equal(C.recTier(r.nonrecipe.id, g), 0);
  // 반응 점수가 -0.5 (논레시피 페널티)
  const base = { cookMult: 1, qualMult: 1, goodCombos: 0, priceRel: 1, patienceLeft: 1 };
  assert.ok(Math.abs(C.satisfaction(base) - C.satisfaction({ ...base, nonRecipe: true }) - D.BAL.nonRecipeSat) < 1e-9);
});

test('v0.6.0 단서: 한 레시피에서 알려 주는 재료는 전체의 50% 미만(최소 1개), 같은 단서를 또 들으면 늘되 상한이 있다', () => {
  assert.equal(C.clueCap(1), 0); assert.equal(C.clueCap(2), 1); assert.equal(C.clueCap(3), 1); assert.equal(C.clueCap(4), 1);
  assert.equal(C.clueCap(5), 2); assert.equal(C.clueCap(6), 2); assert.equal(C.clueCap(7), 3);
  for (let n = 3; n <= 12; n++) assert.ok(C.clueCap(n) / n < 0.5, `${n}개 중 ${C.clueCap(n)}개는 50% 미만`);
  const g = newState(3);
  const seen = {};
  for (let i = 0; i < 600; i++) {
    const c = C.rollClue(g);
    if (!c) break;
    seen[c.rid] = c;
    const items = C.clueItems(C.REC[c.rid]);
    if (items.length === 1) { assert.equal(c.catOnly, true); assert.ok(D.CATS[c.cat]); }
    else assert.ok(c.rev.length <= C.clueCap(items.length), `${c.rid}: 상한 초과`);
  }
  assert.ok(Object.keys(seen).length > 40, '여러 레시피의 단서가 나온다');
  const g2 = newState(3);
  D.RECIPES.forEach((r) => { g2.known[r.id] = {}; });
  assert.equal(C.rollClue(g2), null);
});


test('v0.6.0 유행: 재료 분류·특정 재료·맛 중 한 가지 조건만 갖고, 여러 개가 동시에 돈다', () => {
  const T = (id) => D.TRENDS.find((t) => t.id === id);
  assert.equal(C.trendMatches(T('cat-meat'), ['boar']), true);
  assert.equal(C.trendMatches(T('cat-meat'), ['potato', 'pepper']), false);
  assert.equal(C.trendMatches(T('ing-potato'), ['potato', 'salt']), true);
  assert.equal(C.trendMatches(T('taste-spicy'), ['potato', 'pepper']), true);
  assert.equal(C.trendMatches(T('taste-spicy'), ['boar']), false);
  assert.equal(C.trendMatches(T('taste-spicy'), ['boar'], Object.assign(newState(), { relics: ['jarSpicy', 'jarSpicy'] })), true, '맛 추가 아이템이 유행 조건을 채운다');
  D.TRENDS.forEach((t) => assert.ok(['cat', 'ing', 'taste'].includes(t.kind), t.id));
  assert.equal(D.TRENDS.filter((t) => t.kind === 'cat').length, 3);
  const g = newState(); g.day = 2;
  g.trends = [{ id: 'cat-meat', start: 1, dur: 3 }, { id: 'taste-spicy', start: 2, dur: 2 }, { id: 'ing-potato', start: 1, dur: 4 }];
  const h = C.trendHits(g, 'firestir');
  assert.deepEqual(h.hits.map((t) => t.id).sort(), ['cat-meat', 'taste-spicy']);
  assert.equal(h.mult, 1.5 + D.BAL.trendCombo);
  assert.equal(C.trendHits(g, 'bakedpotato').hits.length, 1);
  assert.equal(C.trendMult(g, 'flatbread'), 1);
  assert.deepEqual(C.ingTrendHits(g, 'pepper').map((t) => t.id), ['taste-spicy']);
});

test('v0.6.0 유행 교체: 기간이 1~6일로 제각각이고 일찍 식기도 하며, 항상 스테이지에 맞는 개수가 돈다', () => {
  const g = newState(11);
  C.initTrends(g);
  assert.equal(g.trends.length, 1, 'v0.8.0 유행은 1개로 시작');
  assert.equal(new Set(g.trends.map((t) => t.id)).size, g.trends.length);
  let changed = 0, faded = 0;
  const durSeen = new Set();
  for (let day = 2; day <= 200; day++) {
    g.day = day;
    const before = g.trends.map((t) => t.id).join();
    const r = C.rollTrends(g);
    faded += r.faded.length;
    assert.equal(g.trends.length, C.trendCountFor(g));
    g.trends.forEach((t) => { assert.ok(day < t.start + t.dur && t.dur >= 1 && t.dur <= 6); durSeen.add(t.dur); });
    r.removed.forEach((id) => assert.ok(!r.added.includes(id), '방금 끝난 유행이 바로 다시 나오지 않음'));
    if (g.trends.map((t) => t.id).join() !== before) changed++;
  }
  assert.ok(changed >= 60, `유행이 자주 바뀐다 (${changed}회)`);
  assert.ok(faded > 0, '예정보다 일찍 식는 유행이 있다');
  assert.ok([1, 2, 3, 4, 5, 6].every((d) => durSeen.has(d)), `기간이 다양하다: ${[...durSeen].sort().join(',')}`);
  // 단계: 2일 이상 유행은 첫날 태동, 3일 이상 유행의 마지막 날 과열. 하루짜리는 바로 '유행'
  assert.equal(C.trendPhase({ start: 5, dur: 3 }, 5).name, '태동');
  assert.equal(C.trendPhase({ start: 5, dur: 3 }, 6).name, '유행');
  assert.equal(C.trendPhase({ start: 5, dur: 3 }, 7).name, '과열');
  assert.equal(C.trendPhase({ start: 5, dur: 2 }, 6).name, '유행');
  assert.equal(C.trendPhase({ start: 5, dur: 1 }, 5).name, '유행');
});

test('v0.12.0 등급 F~SSS 9단계: 희귀도 9개, 단계마다 재료 2종 이상, 레시피 등급 = 재료 최고 등급', () => {
  assert.equal(D.RARITY.length, 9);
  for (let r = 0; r < 9; r++) assert.ok(D.INGREDIENTS.filter((i) => i.rar === r).length >= (r === 0 ? 10 : 2), `등급 ${r} 재료 수`);
  assert.equal(D.RECIPE_GRADES.length, 10);
  assert.ok(D.INGREDIENTS.length >= 55);
  assert.equal(C.recTier('bakedpotato'), 0);
  assert.equal(C.recTier('minosteak'), 4);
  assert.equal(C.recTier('creationfeast'), 8);
  for (let r = 0; r < 9; r++) assert.ok(D.RECIPES.some((x) => C.recTier(x.id) === r), `등급 ${r} 레시피`);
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

test('v0.8.0 조리 미니게임 판 수: 그 요리의 조리법 수만큼, 같은 요리는 늘 같은 순서', () => {
  const g = newState();
  g.custom['stew~a'] = { base: 'stew', extras: ['carrot'], ings: ['boar', 'potato', 'carrot'], seasons: [] };
  assert.deepEqual(C.cookRounds(g, 'bakedpotato'), ['grill']);
  assert.deepEqual(C.cookRounds(g, 'stew'), ['chop', 'boil']);
  assert.deepEqual(C.cookRounds(g, 'royalstew'), ['chop', 'boil', 'infuse'], '조리법이 여럿이면 미니게임도 모두');
  assert.deepEqual(C.cookRounds(g, 'stew~a'), ['chop', 'boil'], '변형은 원래 레시피의 조리법');
  C.cookRounds(g, 'royalstew').forEach((id) => assert.ok(D.TECH[id] && D.techParams(id, 1).game));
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

test('v0.3.0 장보기 계획: 예상 손님 팀 수 × 평균 그릇 수(v0.7.0) × 1.1 을 메뉴 수로 나눠 모자란 재료를 센다', () => {
  const g = newState();
  C.addInv(g, 'potato', 10);
  const ap = C.avgPortions(g);
  assert.ok(ap > 1.5 && ap < 1.9, `평판 Lv1 평균 그릇 수 ${ap}`);
  assert.ok(C.avgPortions({ repLv: 10 }) > ap, '평판이 오르면 일행 손님이 늘어난다');
  const per = (vis, n) => Math.ceil((vis * ap * D.BAL.stockBuffer) / n);
  const one = C.stockPlan(g, [{ rid: 'bakedpotato' }], 18);
  assert.equal(one.perDish, per(18, 1));
  assert.deepEqual(one.lines, [{ id: 'potato', need: per(18, 1), have: 10, buy: per(18, 1) - 10 }]);
  // 두 요리가 감자를 같이 쓰면 필요량이 합쳐진다
  const two = C.stockPlan(g, [{ rid: 'bakedpotato' }, { rid: 'sweetpotato' }], 18);
  assert.equal(two.perDish, per(18, 2));
  assert.deepEqual(two.lines.map((l) => `${l.id}:${l.need}`), [`potato:${per(18, 2) * 2}`, `sugar:${per(18, 2)}`]);
  C.addInv(g, 'potato', 10);
  const stew = C.stockPlan(g, [{ rid: 'stew' }], 9);
  assert.deepEqual(stew.lines.map((l) => `${l.id}:${l.buy}`), [`boar:${per(9, 1)}`, 'potato:0']);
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

test('창고: 상하지 않는다(v0.12.0). 품질이 낮은 것부터 꺼내고 같은 품질은 한 칸에 합친다', () => {
  const g = newState();
  C.addInv(g, 'boar', 2, 3, null, 14);
  C.addInv(g, 'boar', 3, 2, null, 12);
  C.addInv(g, 'boar', 1, 3, null, 16);
  assert.equal(g.inv.length, 2, '같은 재료·품질은 한 칸');
  assert.equal(C.invCount(g, 'boar'), 6);
  assert.equal(g.inv.every((l) => l.fresh === undefined), true, '신선도 필드 없음');
  assert.equal(C.takeIngredient(g, 'boar', 1)[0].q, 2, '품질 낮은 것부터');
  assert.equal(C.nightDecay, undefined, '상함 시스템 삭제');
  assert.equal(C.fridgeRate, undefined, '냉장고 삭제');
  assert.equal(D.UPGRADES.some((u) => u.id === 'fridge'), false);
  assert.equal(C.unitSat({ q: 3, mut: null }), D.QUALITY_SAT[3], '신선도 감점 없음');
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
  assert.equal(C.loanDue(g), D.LOAN_SCHEDULE[1] + 360);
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

// ───────────────────────── v0.6.0 신규 시스템 테스트 ─────────────────────────
test('v0.12.0 식량창고 파밍: 해금된 재료만, 등급 상한(평판 비례), 대박은 덤, 종류 중복 없음, 하루 1번', () => {
  const g = newState(5); C.initTrends(g);
  let jackpots = 0, bundles = 0;
  for (let n = 0; n < 400; n++) {
    const items = C.farmDraw(g);
    const base = items.filter((x) => !x.jackpot), jp = items.filter((x) => x.jackpot);
    jackpots += jp.length; bundles += base.length;
    base.forEach((x) => { assert.ok(C.ING[x.id].rar <= C.drawCeil(g), '정규 묶음은 등급 상한 이하'); assert.ok(C.stageUnlocked(g, x.id), '해금된 재료만'); assert.ok(x.qty >= 1); });
    jp.forEach((x) => { assert.ok(C.ING[x.id].rar > C.drawCeil(g), '대박은 상한보다 높은 등급'); });
    assert.equal(new Set(base.map((x) => x.id + x.q)).size, base.length);
  }
  assert.ok(jackpots / Math.max(1, bundles) < 0.03, `초반 대박 비율이 낮다 ${jackpots}/${bundles}`);
  // 초반(스테이지 1, 평판 Lv1): 재료 종류 3가지, 상한 D(2)
  assert.equal(D.BAL.farm.items, 6);
  assert.equal(C.farmPool(g).length, 3);
  assert.equal(C.drawCeil(g), 2);
  // 하루 1번
  assert.equal(C.farmDrawsLeft(g), 1);
  g.farmUsed = 1; assert.equal(C.farmDrawsLeft(g), 0);
  assert.deepEqual(C.farmDrawAll(g), [], '오늘 끝났으면 빈 결과');
  // 평판 Lv이 오르면 등급 상한·대박 확률·높은 등급 가중이 조금씩 오른다 (뽑기 업그레이드는 없다)
  const s1 = C.farmSpec({ repLv: 1 }), s10 = C.farmSpec({ repLv: 10 });
  assert.ok(s10.jackpot > s1.jackpot && s10.ceil > s1.ceil && s10.hi > s1.hi);
  assert.equal(s1.ceil, 2); assert.equal(s10.ceil, 6);
  for (let lv = 2; lv <= 10; lv++) assert.ok(C.farmSpec({ repLv: lv }).ceil >= C.farmSpec({ repLv: lv - 1 }).ceil && C.farmSpec({ repLv: lv }).hi > C.farmSpec({ repLv: lv - 1 }).hi, `Lv${lv} 단조 증가`);
  assert.equal(D.UPGRADES.some((u) => ['farm', 'ranch', 'sea'].includes(u.id)), false, '뽑기 업그레이드 삭제');
  // 같은 시드 → 같은 결과 (재현성)
  assert.deepEqual(C.farmDraw(newState(9)), C.farmDraw(newState(9)));
});

test('v0.8.0 재료 스테이지 해금: 스테이지가 오를수록 종류가 늘고 상점도 같이 열린다', () => {
  const at = (day, repLv = 4) => ({ ...newState(1), day, repLv });
  const cnt = (g) => C.farmPool(g).length;
  const g1 = at(1), g3 = at(15), g5 = at(29);
  assert.ok(cnt(g1) < cnt(g3) && cnt(g3) < cnt(g5), `${cnt(g1)} < ${cnt(g3)} < ${cnt(g5)}`);
  assert.ok(!C.stageUnlocked(g1, 'crab') && C.stageUnlocked(at(36), 'crab'));
  assert.equal(C.inShop(g1, 'crab'), false);
  assert.equal(C.inShop({ ...at(36), repLv: 5 }, 'crab'), true);
  assert.equal(C.inShop(g1, 'potato'), true);
  // 높은 등급은 평판 Lv이 높을수록 잘 나온다 (같은 재료 풀(스테이지 12)에서 C~ 비중 비교)
  const gw = (lv) => { const g = at(84, lv); const w = C.farmWeights(g); const tot = w.reduce((a, x) => a + x.w, 0); return w.filter((x) => x.ing.rar >= 3).reduce((a, x) => a + x.w, 0) / tot; };
  assert.ok(gw(1) === 0 && gw(5) > 0.05 && gw(10) > gw(5), `고등급 비중 Lv1=${gw(1)} Lv5=${gw(5)} Lv10=${gw(10)}`);
});

test('v0.12.0 식량창고 파밍 한 판: 첫 판은 첫 뽑기, 이후는 보통 뽑기, 하루 한 번', () => {
  const g = newState(3);
  const first = C.farmDrawAll(g);
  assert.equal(first.length, 3, '첫 뽑기: 열린 최하급 재료 3종');
  g.drawnOnce = true;
  const r = C.farmDrawAll(g);
  assert.ok(r.length >= 1 && r.length <= D.BAL.farm.items);
  g.farmUsed = 1;
  assert.deepEqual(C.farmDrawAll(g), []);
});

test('v0.8.0 재료 구하는 곳(ingSources): 뽑기·상점·희귀 상태와 해금 조건을 알려 준다', () => {
  const g = { ...newState(1), repLv: 1 };
  const s = C.ingSources(g, 'potato');
  assert.ok(s.drawNow && s.shopNow && s.obtainable && s.lines.length >= 2);
  const c = C.ingSources(g, 'crab');
  assert.equal(c.obtainable, false);
  assert.ok(c.lines.some((l) => !l.ok && /스테이지/.test(l.text)), '게(스테이지 5)는 스테이지 조건이 보인다');
  const t = C.ingSources(g, 'truffle');
  assert.ok(t.lines.length >= 1);
  const r = D.INGREDIENTS.find((i) => i.rar >= 5);
  assert.ok(C.ingSources(g, r.id).lines.some((l) => /희귀/.test(l.text)));
  assert.ok(C.ingSources({ ...g, repLv: 4 }, r.id).obtainable, '희귀 상점이 열리면 구할 수 있다');
});

test('v0.7.0 식료품 상점: 평판 레벨이 연 등급까지만 팔고, 희귀 상점은 평판 Lv3부터', () => {
  const g = newState(3); C.initTrends(g);
  g.repLv = 1;
  const max1 = C.shopRarMax(g);
  assert.ok(C.shopStock(g).every((i) => i.rar <= max1));
  assert.ok(C.inShop(g, 'potato'));
  assert.equal(C.rareOpen(g), false);
  const rareLv = D.REP_LEVELS.find((r) => r.rare).lv;
  g.repLv = rareLv - 1; assert.equal(C.rareOpen(g), false);
  g.repLv = rareLv; assert.equal(C.rareOpen(g), true);
  for (let lv = 2; lv <= 10; lv++) assert.ok(C.repReward(lv).shopRar >= C.repReward(lv - 1).shopRar, '상점 등급은 레벨이 오를수록 넓어진다');
  g.repLv = 10;
  assert.ok(C.shopRarMax(g) <= 4, '5~1등급은 식료품 상점에 없다');
  g.day = 35;
  assert.ok(C.shopStock(g).length > C.shopStock({ ...g, repLv: 1 }).length);
  // 평판 레벨 보상은 레벨이 오를수록 커진다
  for (let lv = 3; lv <= 10; lv++) assert.ok(C.repReward(lv).gold >= C.repReward(lv - 1).gold);
});

test('v0.7.0 가게 확장: 여러 단계, 단계마다 평판 레벨·골드 필요, 효과가 단계마다 커진다', () => {
  const g = newState(1); g.repLv = 1; g.gold = 100000;
  D.UPGRADES.forEach((u) => { assert.ok(u.max >= 3, `${u.id}는 3단계 이상`); assert.equal(u.cost.length, u.max); assert.equal(u.rep.length, u.max); for (let i = 1; i < u.max; i++) assert.ok(u.cost[i] > u.cost[i - 1]); });
  assert.equal(C.seatCount(g), 4); assert.equal(C.menuSlotCount(g), 4);
  assert.equal(C.buyUpgrade(g, 'tables').ok, true);
  assert.equal(C.seatCount(g), 6);
  assert.equal(C.buyUpgrade(g, 'tables').error, 'rep', '2단계는 평판 Lv3 필요');
  g.repLv = 10;
  while (C.buyUpgrade(g, 'tables').ok);
  assert.equal(C.seatCount(g), 12, '테이블 최대 12석 (장면 좌석 수와 같다)');
  assert.equal(C.buyUpgrade(g, 'tables').error, 'max');
  g.gold = 0; assert.equal(C.buyUpgrade(g, 'menu').error, 'gold');
  // 효과 단조 증가
  const s = (lv) => ({ upgrades: { stove: lv, decor: lv } });
  for (let lv = 1; lv <= 3; lv++) {
    assert.ok(C.stoveZone(s(lv)) > C.stoveZone(s(lv - 1)));
    assert.ok(C.decorScore(s(lv)) > C.decorScore(s(lv - 1)));
  }
  for (let lv = 2; lv < D.STAFF.length; lv++) assert.ok(D.STAFF[lv].sec < D.STAFF[lv - 1].sec && D.STAFF[lv].minMastery <= D.STAFF[lv - 1].minMastery);
  // 예전 저장(true)은 1단계로 읽는다
  assert.equal(C.upLv({ upgrades: { tables: true } }, 'tables'), 1);
});

test('v0.7.0 손님 수: 평판 레벨·간판 단계로 늘고, 신장개업 버프는 첫 4일', () => {
  const g = newState(2); g.repLv = 1; g.day = 10;
  const n1 = C.visitorCount(g).n;
  g.repLv = 5; const n5 = C.visitorCount(g).n;
  g.upgrades.sign = 3; const n5s = C.visitorCount(g).n;
  assert.ok(n5 > n1 && n5s >= n5 + D.BAL.signPer * 3 - 1, `${n1} → ${n5} → ${n5s}`);
  // 팔로워 효과는 줄어들며 상한이 있다
  assert.equal(C.followerVisitors({ followers: 0 }), 0);
  assert.ok(C.followerVisitors({ followers: 400 }) > C.followerVisitors({ followers: 100 }));
  assert.equal(C.followerVisitors({ followers: 1e6 }), D.BAL.followerCap);
  g.repLv = 1; g.upgrades = {}; g.day = 1;
  assert.equal(C.visitorCount(g).n, Math.round(D.BAL.visitBase * D.BAL.openingBuff[0]));
});

test('v0.7.0 의뢰: 일일 2개·주간 3개, 사건으로 진행, 목표 수에서 한 번만 완료', () => {
  const g = newState(4); g.known = { bakedpotato: { cooked: 0 } };
  const d = C.rollQuests(g, 'daily'), w = C.rollQuests(g, 'weekly');
  assert.equal(d.length, 2); assert.equal(w.length, 3);
  d.concat(w).forEach((q) => { assert.ok(q.n > 0); assert.ok(q.reward.gold > 0); assert.ok(!q.text.includes('{n}')); });
  // 마실것·사이드가 없으면 그 유형 의뢰는 안 나온다
  for (let i = 0; i < 50; i++) C.rollQuests(g, 'daily').forEach((q) => { const def = D.QUESTS.daily.find((x) => x.id === q.id); assert.ok(!def.need || def.need === 'main'); });
  // v0.7.0 목표·보상은 가게 규모(예상 손님·어제 매출)를 따라 커진다 (표의 값이 하한)
  const earnDef = D.QUESTS.daily.find((x) => x.id === 'earn');
  assert.equal(C.questTarget(g, earnDef), earnDef.n[0]);
  g.lastRev = 12345;
  assert.equal(C.questTarget(g, earnDef), 12300);
  assert.equal(C.questReward(g, 'daily').gold, 740);   // 12345 × 0.06 = 740.7 → 10 단위 반올림
  g.lastRev = 0;
  assert.equal(C.questReward(g, 'daily').gold, D.QUESTS.reward.daily.gold + D.QUESTS.reward.daily.goldWeek);
  g.quests.daily = [{ id: 'serve', kind: 'daily', n: 3, prog: 0, done: false, reward: { gold: 10 } }];
  assert.equal(C.questEvent(g, 'serve', 2).length, 0);
  assert.equal(C.questEvent(g, 'serve', 2).length, 1);
  assert.equal(g.quests.daily[0].prog, 3);
  assert.equal(C.questEvent(g, 'serve', 2).length, 0, '이미 끝난 의뢰는 다시 완료되지 않는다');
});

test('v0.8.0 조리: 높은 등급은 판정이 좁다', () => {
  const g = newState(6);
  const hi = D.RECIPES.find((r) => C.recTier(r.id) >= 6);
  assert.ok(C.tierZone(g, hi.id) < C.tierZone(g, 'bakedpotato'));
  assert.ok(C.tierZone(g, hi.id) >= 0.7);
});

test('v0.7.0 연구: 버린 변형·논레시피 조합은 다시 실험해도 재료를 쓰지 않는다', () => {
  const g = newState(8);
  const r = C.research(g, ['potato', 'carrot', 'boar', 'salmon']);
  const id = (r.variant && r.variant.id) || (r.nonrecipe && r.nonrecipe.id);
  assert.ok(id, JSON.stringify(r));
  g.discarded = { [id]: true };
  assert.deepEqual(C.research(g, ['potato', 'carrot', 'boar', 'salmon']), { discarded: id });
});

test('v0.12.0 재료 시세 고정·재료 판매: 가격은 변하지 않고 팔 때는 기본가의 50%', () => {
  const g = newState(7);
  g.day = 3; g.trends = [{ id: 'ing-potato', start: 3, dur: 3 }];
  assert.equal(C.demandMult, undefined, '수요 시세 삭제'); assert.equal(C.driftPrices, undefined, '일일 시세 변동 삭제');
  const a = C.marketPrice(g, 'potato', 3);
  g.day = 4; g.trends = [];
  assert.equal(C.marketPrice(g, 'potato', 3), a, '유행·날짜가 바뀌어도 가격은 그대로');
  assert.equal(a, Math.max(1, Math.round(C.ING.potato.price * D.QUALITY_PRICE[3])));
  assert.equal(D.EVENTS.some((e) => e.priceCat), false, '시세 이벤트 삭제');
  // 판매
  const h = newState(); h.gold = 0; h.day = 1; h.trends = [];
  C.addInv(h, 'boar', 4, 3, null, 10);
  const unit = C.sellPrice(h, 'boar', 3);
  assert.equal(unit, Math.max(1, Math.round(C.ING.boar.price * D.QUALITY_PRICE[3] * D.BAL.sellRate)));
  const r = C.sellLot(h, 0, 3);
  assert.equal(r.qty, 3); assert.equal(h.gold, unit * 3); assert.equal(C.invCount(h, 'boar'), 1);
  assert.equal(C.sellLot(h, 0, 99).qty, 1, '남은 만큼만 판다');
  assert.equal(h.inv.length, 0, '다 팔면 칸이 사라진다');
  assert.equal(C.sellLot(h, 0, 1).error, 'none');
});

test('v0.6.0 평판 레벨: 호감도가 쌓이면 레벨이 오르고, 내려가지 않으며, 평판 별점은 레벨에서 정해진다', () => {
  const g = newState(); g.fav = 0;
  const L = D.BAL.favLevels;
  assert.equal(C.repLevelOf(0), 1); assert.equal(C.repLevelOf(L[1] - 1), 1); assert.equal(C.repLevelOf(L[1]), 2); assert.equal(C.repLevelOf(99999), 10);
  assert.equal(C.repOf(0), D.BAL.repMin);
  assert.equal(C.repOf(D.BAL.favLevels[9]), D.BAL.repMax);
  let last = 0;
  for (let f = 0; f <= 3000; f += 25) { const r = C.repOf(f); assert.ok(r >= last, '평판은 호감도가 늘수록 오른다'); last = r; }
  const r1 = C.addFav(g, 60);
  assert.equal(r1.lvUp, true); assert.equal(g.repLv, 2); assert.ok(g.rep > D.BAL.repMin);
  const r2 = C.addFav(g, -9999);
  assert.equal(g.repLv, 2, '레벨은 내려가지 않는다'); assert.equal(g.fav, D.BAL.favLevels[1], '호감도는 현재 레벨 시작점까지만 내려간다'); assert.equal(r2.lvUp, false);
  assert.equal(C.favNext(g).lv, 3);
  C.addFav(g, 99999);
  assert.equal(g.repLv, 10); assert.equal(g.rep, D.BAL.repMax); assert.equal(C.favNext(g), null);
  // 레벨이 높을수록 손님이 늘어난다
  const a = newState(); a.day = 5; const b = newState(); b.day = 5; C.addFav(b, 9999);
  assert.ok(C.visitorCount(b).n > C.visitorCount(a).n);
});

test('v0.6.0 반응 5단계 확률: 점수를 중심으로 확률이 모이고, 평균가보다 싸면 올라 비싸면 내려가며, 숙련·시너지가 점수를 올린다', () => {
  const sum = (p) => p.reduce((x, y) => x + y, 0);
  [1, 2.5, 3, 4.2, 5].forEach((sc) => assert.ok(Math.abs(sum(C.reactionProbs(sc)) - 1) < 1e-9));
  const p3 = C.reactionProbs(3); assert.ok(p3[2] > p3[1] && p3[2] > p3[3]);
  const p5 = C.reactionProbs(5); assert.ok(p5[4] > p5[3] && p5[3] > p5[2]);
  const base = { cookMult: 1, qualMult: 1, goodCombos: 0, patienceLeft: 1 };
  const at = (o) => C.satisfaction({ ...base, ...o });
  assert.ok(at({ priceRel: 0.6 }) > at({ priceRel: 1 }) && at({ priceRel: 1 }) > at({ priceRel: 1.4 }), '싸면 ↑ 비싸면 ↓');
  assert.equal(at({ priceRel: 0.5 }) - at({ priceRel: 1 }), D.BAL.priceScoreMax, '가격 보너스 상한');
  assert.equal(at({ priceRel: 1.5 }) - at({ priceRel: 1 }) , -D.BAL.priceScoreSlope * 0.5, '비쌀수록 선형 감점');
  assert.ok(at({ priceRel: 1, mastery: 10 }) - at({ priceRel: 1, mastery: 0 }) > 0.99, '숙련 Lv10 = +1.0');
  assert.ok(at({ priceRel: 1, synergyCount: 2 }) > at({ priceRel: 1 }));
  assert.ok(C.reactionProbs(at({ priceRel: 1, mastery: 10 }))[4] > C.reactionProbs(at({ priceRel: 1, mastery: 0 }))[4], '숙련이 높으면 매우 만족 확률이 오른다');
  // 굴리기: 큰 표본에서 확률대로 나온다
  const g = newState(99); const N = 6000, cnt = [0, 0, 0, 0, 0];
  for (let i = 0; i < N; i++) cnt[C.rollReaction(g, 4) - 1]++;
  const p = C.reactionProbs(4);
  p.forEach((x, k) => assert.ok(Math.abs(cnt[k] / N - x) < 0.03, `단계 ${k + 1}: ${cnt[k] / N} vs ${x}`));
  assert.ok(C.favGain(5, 1) > C.favGain(4, 1) && C.favGain(4, 1) > 0 && C.favGain(1, 1) < C.favGain(2, 1) && C.favGain(2, 1) < 0);
  assert.equal(C.favGain(5, 2), C.favGain(5, 1) * 2, '규모가 클수록 호감도 변화가 커진다');
});

test('v0.6.0 가격 범위: 평균가(적정가)의 50%~150% 안에서만', () => {
  const g = newState(); g.known.bakedpotato = { grade: 'B' };
  const f = C.fairPrice(g, 'bakedpotato');
  assert.deepEqual(C.priceBounds(g, 'bakedpotato'), [Math.round(f * 0.5), Math.round(f * 1.5)]);
  assert.equal(C.clampPrice(g, 'bakedpotato', 1), Math.round(f * 0.5));
  assert.equal(C.clampPrice(g, 'bakedpotato', 9999), Math.round(f * 1.5));
  assert.equal(C.clampPrice(g, 'bakedpotato', f), f);
  assert.equal(C.clampPrice(g, 'bakedpotato', NaN), Math.round(f * 0.5));
});

test('v0.6.0 메뉴 시너지: 유형 세트·특정 요리 짝이 모두 메뉴에 있어야 적용되고, 해당 요리에만 붙는다', () => {
  const g = newState();
  const m = (...rids) => rids.map((rid) => ({ rid }));
  assert.deepEqual(C.menuSynergies(g, m('bakedpotato')), []);
  assert.deepEqual(C.menuSynergies(g, m('carrotsoup', 'flatbread')).map((x) => x.def.id), ['soupbread']);
  assert.equal(C.menuSynergies(g, m('carrotsoup')).length, 0, '한쪽만으로는 안 된다');
  // 든든한 한 상: 메인 + 사이드 + 마실것
  const set = C.menuSynergies(g, m('boarsteak', 'carrotsoup', 'herbtea'));
  assert.ok(set.some((x) => x.def.id === 'set'));
  assert.equal(C.dishType(g, 'boarsteak'), 'main'); assert.equal(C.dishType(g, 'carrotsoup'), 'side'); assert.equal(C.dishType(g, 'herbtea'), 'drink');
  assert.ok(C.synergyFav(g, m('boarsteak', 'carrotsoup', 'herbtea'), 'boarsteak') >= 2);
  assert.equal(C.synergyFav(g, m('boarsteak', 'carrotsoup', 'herbtea'), 'bakedpotato'), 0, '메뉴에 없는 요리에는 안 붙는다');
  // 세 가지 짝 시너지
  assert.ok(C.menuSynergies(g, m('salmonsteak', 'shrimpfry', 'grapejuice')).some((x) => x.def.id === 'seabreeze'));
  D.SYNERGIES.forEach((sy) => { assert.ok(sy.fav > 0); (sy.recipes || []).forEach((r) => assert.ok(C.REC[r], `${sy.id}: ${r}`)); });
});

test('v0.6.0 손님 규모: 클수록 드물고 특성 효과가 커지며, 높은 평판에서 조금 더 흔하다', () => {
  const D2 = D.PARTIES;
  assert.deepEqual(D2.map((p) => p.id), ['solo', 'small', 'large', 'crowd']);
  for (let i = 1; i < D2.length; i++) { assert.ok(D2[i].w < D2[i - 1].w, '클수록 드물다'); assert.ok(D2[i].power > D2[i - 1].power, '클수록 특성 효과가 크다'); assert.ok(D2[i].min > D2[i - 1].max); }
  const count = (g) => { const c = { solo: 0, small: 0, large: 0, crowd: 0 }; for (let i = 0; i < 8000; i++) { const p = C.rollParty(g); c[p.def.id]++; assert.ok(p.size >= p.def.min && p.size <= p.def.max); } return c; };
  const lo = count(Object.assign(newState(42), { repLv: 1 })), hi = count(Object.assign(newState(42), { repLv: 10 }));
  assert.ok(lo.solo > lo.small && lo.small > lo.large && lo.large > lo.crowd, JSON.stringify(lo));
  assert.ok(hi.large + hi.crowd > lo.large + lo.crowd, '평판 레벨이 오르면 큰 손님이 늘어난다');
  // 규모(power)는 취향 효과를 키우고, 일행의 종족이 섞이면 가장 까다로운 쪽(엘프의 고기 금지)을 따른다
  const g = newState(); g.known.boarsteak = { grade: 'B' }; g.known.carrotsoup = { grade: 'B' };
  C.addInv(g, 'boar', 20); C.addInv(g, 'carrot', 20);
  const menu = [{ rid: 'boarsteak', price: 30 }, { rid: 'carrotsoup', price: 20 }];
  const solo = C.orderOptions(g, { species: 'dwarf', wealth: 1, portions: 1, power: 1 }, menu);
  const big = C.orderOptions(g, { species: 'dwarf', wealth: 1, portions: 1, power: 3 }, menu);
  assert.ok(big[0].util > solo[0].util, '드워프의 고기 취향이 대형에서 더 크게');
  const mixed = C.orderOptions(g, { species: 'dwarf', members: ['dwarf', 'elf', 'human'], wealth: 1, portions: 1, power: 1.5 }, menu);
  assert.ok(mixed[0].reasons.includes('refuse'), '일행에 엘프가 있으면 고기는 시키지 않는다');
  assert.ok(mixed[1].ok);
  // 일행이 시킨 그릇 수만큼 매출이 커진다
  const g2 = newState(); g2.known.boarsteak = { grade: 'B' };
  const one = C.computeSale(g2, { price: 40, grades: ['G'], quals: [1], rid: 'boarsteak', customer: { kind: 'normal', pay: 1, party: 0 } });
  const four = C.computeSale(g2, { price: 40, grades: ['G'], quals: [1], rid: 'boarsteak', customer: { kind: 'normal', pay: 4, party: 4 } });
  assert.equal(four.total, one.total * 4);
});

test('v0.6.0 떠돌이 상인 전리품·미식가 입맛', () => {
  assert.equal(C.lootChance(1), D.BAL.merchantLoot);
  assert.ok(C.lootChance(3) > C.lootChance(1) && C.lootChance(99) <= 0.95, '규모가 크면 확률이 오르되 상한');
  const g = newState(13);
  for (let i = 0; i < 300; i++) { const l = C.rollLoot(g, 2); assert.ok(C.ING[l.id].rar >= 1 && C.ING[l.id].rar <= 6); assert.ok(l.qty >= 1 && l.qty <= 3); }
  // 미식가 입맛: 맞는 요리만 주문한다. 하나도 없으면 palate로 돌아간다
  g.known.boarsteak = { grade: 'B' }; g.known.firestir = { grade: 'B' };
  C.addInv(g, 'boar', 20); C.addInv(g, 'pepper', 20);
  const spicy = D.GOURMET_WANTS.find((w) => w.taste === 'spicy');
  assert.equal(C.wantMatch(g, 'firestir', spicy), true); assert.equal(C.wantMatch(g, 'boarsteak', spicy), false);
  const cust = { species: 'human', wealth: 3, trait: 'gourmet', snob: true, portions: 1, power: 1, want: spicy };
  const opts = C.orderOptions(g, cust, [{ rid: 'boarsteak', price: 36 }, { rid: 'firestir', price: 80 }]);
  assert.ok(opts[0].reasons.includes('palate') && opts[1].ok);
  const none = C.chooseOrder(g, cust, [{ rid: 'boarsteak', price: 36 }]);
  assert.equal(none.leave, 'palate');
  // 정산: 입맛에 안 맞으면 값을 깎고 반응이 나쁘고, 맞으면 반응 보너스
  const ctx = (wantOk) => ({ price: 80, grades: ['G'], quals: [1], rid: 'firestir', customer: { kind: 'normal', trait: 'gourmet', wantOk, power: 1 } });
  const bad = C.computeSale(g, ctx(false)), good = C.computeSale(g, ctx(true));
  assert.ok(bad.total < good.total && bad.satBonus < good.satBonus);
  assert.ok(D.GOURMET_WANTS.length >= 8);
});

test('v0.8.0 조리법: 처음엔 굽기·썰기·끓이기만, 상점 구매·강화(평판·골드), 레벨이 오르면 미니게임이 어렵고 요리가 비싸다', () => {
  const g = { ...newState(2), techs: C.startTechs(), gold: 5000, repLv: 1 };
  assert.deepEqual(C.ownedTechs(g), ['grill', 'chop', 'boil']);
  assert.equal(C.buyTech(g, 'infuse').error, 'rep');
  assert.equal(C.buyTech(g, 'fry').ok, true);
  assert.equal(g.gold, 5000 - D.TECH.fry.price);
  assert.equal(C.buyTech(g, 'fry').error, 'owned');
  // 강화: 평판 부족 → 거절, 충분하면 레벨 +1, 최대 레벨
  assert.equal(C.enhanceTech(g, 'grill').ok, true);
  assert.equal(C.techLv(g, 'grill'), 2);
  assert.equal(C.enhanceTech(g, 'grill').error, 'rep', '2→3은 평판 Lv2 필요');
  g.repLv = 10; g.gold = 99999;
  while (C.techLv(g, 'grill') < D.TECH_MAX) assert.ok(C.enhanceTech(g, 'grill').ok);
  assert.equal(C.enhanceTech(g, 'grill').error, 'max');
  // 난이도: 레벨이 오를수록 판정 범위는 좁아지고 속도는 빨라진다 (굽기)
  const p1 = D.techParams('grill', 1), p5 = D.techParams('grill', 5);
  assert.ok(p5.zone < p1.zone && p5.speed > p1.speed);
  assert.ok(D.techParams('boil', 5).stops === 2, '끓이기는 멈출 곳이 2번');
  D.TECH_ORDER.forEach((t) => { const a = D.techParams(t, 1), b = D.techParams(t, 5); assert.ok(a.zone > b.zone, `${t}: 레벨이 오르면 판정이 좁아진다`); });
  // 가격: 조리법 레벨이 높으면 그 요리 평균가가 오른다
  const g2 = { ...newState(2), techs: C.startTechs() };
  const f1 = C.fairPrice(g2, 'bakedpotato');
  g2.techs.grill = 5;
  assert.ok(C.fairPrice(g2, 'bakedpotato') > f1);
  assert.equal(C.techText(g2, ['chop', 'grill']), '굽기 LV5 + 썰기 LV1');
});

test('v0.8.0 단서: 지금 구할 수 있는 레시피를 우선(대부분)하고, 스테이지 최소 개수를 채워 준다', () => {
  const g = { ...newState(4), techs: C.startTechs(), repLv: 1, day: 1 };
  let feas = 0, n = 0;
  for (let k = 0; k < 120; k++) {
    g.clues = {};
    const c = C.rollClue(g);
    assert.ok(c);
    n++; if (C.recipeFeasible(g, D.RECIPES.find((r) => r.id === c.rid))) feas++;
  }
  assert.ok(feas / n >= 0.7, `가능한 레시피 비율 ${feas}/${n}`);
  // 최소 개수: 스테이지 1은 8개 → 하루 평균 약 1.1개. 하나도 못 얻은 7일째엔 8개가 모자란다
  const h = { ...newState(5), techs: C.startTechs(), repLv: 1, day: 1 };
  assert.equal(C.clueMin(h), D.BAL.clue.minPerStage[0]);
  assert.equal(C.clueDue(h, 1), 2);
  assert.equal(C.clueChanceMult(h), D.BAL.clue.behindBoost);
  const got = C.clueTopUp(h);
  assert.equal(got.length, 2);
  assert.equal(C.clueDue(h), 0);
  assert.equal(C.clueChanceMult(h), 1, '충분히 모으면 배율 해제');
  h.day = 8; // 다음 스테이지: 통계가 새로 시작
  assert.equal(C.clueSync(h).n, 0);
  assert.equal(C.clueMin(h), D.BAL.clue.minPerStage[1]);
});

test('v0.8.0 유행 개수: 1개로 시작해 스테이지마다 늘되 최대 한도가 있다', () => {
  const at = (day) => C.trendCountFor({ day });
  assert.equal(at(1), 1); assert.equal(at(7), 1);
  assert.equal(at(8), 1); assert.equal(at(15), 2);
  assert.equal(at(1000), D.BAL.trendMax);
  for (let d = 2; d <= 200; d++) assert.ok(at(d) >= at(d - 1) && at(d) <= D.BAL.trendMax);
});

test('v0.8.0 논레시피 개성: 대히트·무난·실패작 확률은 궁합·조리법·아이템으로 조절되고 점수·가격에 반영된다', () => {
  const g = newState(7);
  const poor = C.flairProbs(g, ['salt', 'vinegar'], ['grill']);
  const rich = C.flairProbs(g, ['potato', 'boar', 'carrot', 'sugar'], ['grill', 'chop', 'boil']);
  assert.ok(Math.abs(poor.hit + poor.flop + poor.fine - 1) < 1e-9);
  assert.ok(rich.hit > poor.hit && rich.flop < poor.flop, '맛이 다채롭고 조리법이 많을수록 유리');
  const hat = { ...g, relics: ['improvhat'] };
  assert.ok(C.flairProbs(hat, ['salt', 'vinegar'], ['grill']).hit > poor.hit + 0.15);
  // 확률이 실제로 굴려진다 (대략 일치)
  const cnt = { hit: 0, fine: 0, flop: 0 };
  for (let i = 0; i < 4000; i++) cnt[C.rollFlair(g, ['salt', 'vinegar'], ['grill'])]++;
  assert.ok(Math.abs(cnt.hit / 4000 - poor.hit) < 0.03 && Math.abs(cnt.flop / 4000 - poor.flop) < 0.03, JSON.stringify(cnt));
  assert.ok(cnt.hit > 400 && cnt.flop > 400, '대히트도 실패작도 흔하게 나온다');
  // 점수·가격
  const reg = (flair) => { const gg = newState(1); const r = C.research(gg, ['salt', 'vinegar'], ['grill']).nonrecipe; gg.custom[r.id] = { nonrecipe: true, ings: r.ings, techs: r.techs, avg: r.avg, flair }; gg.known[r.id] = { grade: 'B' }; return { gg, id: r.id }; };
  const hit = reg('hit'), flop = reg('flop');
  assert.ok(C.fairPrice(hit.gg, hit.id) > C.fairPrice(flop.gg, flop.id));
  assert.ok(C.nrScore(hit.gg, hit.id) > 0 && C.nrScore(flop.gg, flop.id) < 0);
  const base = { cookMult: 1, qualMult: 1, goodCombos: 0, priceRel: 1, patienceLeft: 1, nonRecipe: true };
  assert.ok(C.satisfaction({ ...base, flairScore: 1.0 }) > 3.5 && C.satisfaction({ ...base, flairScore: -0.8 }) < 2.5);
  assert.ok(C.satisfaction({ ...base, flairScore: 0.2, likeBonus: 0.6 }) > C.satisfaction({ ...base, flairScore: 0.2 }), '취향 저격');
  assert.equal(C.nrLike(['boar', 'egg'], { meat: 1, egg: 1 }) <= D.BAL.nr.likeMax, true);
  // 개량: 재료 1개씩 + 골드. 할 때마다 대히트 확률이 쌓인다
  const { gg, id } = hit;
  gg.custom[id].flair = 'flop'; gg.gold = 1000;
  assert.equal(C.refine(gg, id).error, 'ing');
  C.addInv(gg, 'salt', 5); C.addInv(gg, 'vinegar', 5);
  const r = C.refine(gg, id);
  assert.ok(r.ok && gg.custom[id].refines === 1 && gg.gold < 1000);
  assert.ok(C.refineInfo(gg, id).pity > 0);
});

test('v0.8.0 레시피 세트: 필요한 재료를 n인분씩 계산하고, 상점에 없는 재료가 있으면 살 수 없다', () => {
  const g = { ...newState(8), repLv: 1, day: 1 };
  const p = C.setPlan(g, 'bakedpotato', 5);
  assert.ok(p.ok && p.lines.length === 1 && p.lines[0].qty === 5 && p.total === C.shopPrice(g, 'potato') * 5);
  const q = C.setPlan(g, 'royalstew', 10);
  assert.equal(q.lines.length, 3);
  assert.ok(q.total > 0);
  const hi = D.RECIPES.find((r) => r.ings.some((i) => C.ING[i].rar >= 5));
  const h = C.setPlan(g, hi.id, 5);
  assert.equal(h.ok, false); assert.ok(h.missing.length >= 1);
});

// ───────── v0.9.0 ─────────
test('v0.12.0 첫 뽑기: 열린 재료 중 가장 낮은 등급을 종류별 한 묶음(5개)씩만, 대박·중복 없음', () => {
  const g = newState(21);
  const items = C.farmDrawAll(g), ids = items.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, '같은 재료 중복 없음');
  const lo = Math.min(...D.INGREDIENTS.filter((i) => C.stageUnlocked(g, i.id)).map((i) => i.rar));
  items.forEach((x) => { assert.equal(C.ING[x.id].rar, lo, `${x.id} 는 가장 낮은 등급`); assert.equal(x.qty, D.BAL.farm.firstQty); assert.equal(x.jackpot, false); });
  assert.deepEqual(ids.slice().sort(), ['boar', 'potato', 'salt'], '채소·육류·해산물 기본 재료 3종');
  assert.deepEqual(ids.slice().sort(), C.firstDrawPool(g).map((i) => i.id).sort());
  assert.ok(ids.includes('potato'), '튜토리얼 첫 레시피 재료(땅굴감자)가 나온다');
  g.drawnOnce = true;
  assert.ok(C.farmDrawAll(g).length >= 1);
});

test('v0.9.0 직접 서비스 밸런스 상수: 주문 대기·계산 대기·접시 수·이동 속도가 정의돼 있다', () => {
  const B = D.BAL;
  ['orderSeconds', 'payWait', 'carryMax', 'avatarSpeed', 'reach'].forEach((k) => assert.ok(B[k] > 0, k));
  assert.ok(B.payLateFav < 0, '늦은 계산은 호감도 하락');
  assert.ok(B.orderSeconds < B.basePatience, '주문 받기 제한은 음식 기다리는 인내보다 짧다');
  assert.ok(B.carryMax >= 1 && Number.isInteger(B.carryMax));
});

test('v0.10.0 배치 규칙: 기본 배치는 테이블 수(2~6)마다 유효하고 모든 좌석·조리대·계산대로 길이 있다', () => {
  const LT = require('../js/layout.js');
  for (let n = 2; n <= 6; n++) {
    const l = LT.ensure(null, n), v = LT.validate(l.items);
    assert.ok(v.ok, `테이블 ${n}개 기본 배치: ${v.reason}`);
    assert.equal(l.items.filter((i) => i.type === 'table').length, n);
    assert.equal(LT.derive(l.items).seats.length, n * 2);
  }
});

test('v0.10.0 배치 규칙: 겹침·식당 밖·벽·길 막기는 거절하고, 새 테이블은 빈자리에 자동 배치된다', () => {
  const LT = require('../js/layout.js');
  const l = LT.ensure(null, 6), reg = l.items.find((i) => i.type === 'register'), t0 = l.items.find((i) => i.type === 'table');
  assert.equal(LT.move(l.items, reg.id, 15, 7, 0).ok, false, '테이블과 겹침');
  assert.equal(LT.move(l.items, t0.id, 30, 7, 0).ok, false, '식당 밖');
  assert.equal(LT.move(l.items, t0.id, 1, 3, 0).ok, false, '벽 안');
  assert.equal(LT.move(l.items, t0.id, 1, 7, 1).ok, true, '돌리기');
  // 길 막기: 입구 아래 통로 전체를 술통으로 막으면 거절
  let items = l.items.filter((i) => i.type !== 'table' && i.type !== 'kitchen' && i.type !== 'register');
  items = items.concat([{ id: 90, type: 'kitchen', x: 0, y: 17 - 1, rot: 0 }, { id: 91, type: 'register', x: 10, y: 16, rot: 0 }]);
  let blocked = items;
  for (let x = 0; x < LT.COLS; x += 2) blocked = blocked.concat([{ id: 100 + x, type: 'barrel', x, y: 6, rot: 0 }]);
  blocked = blocked.concat([{ id: 300, type: 'table', x: 5, y: 10, rot: 0 }]);
  assert.equal(LT.validate(blocked).ok, false, '입구 통로가 막히면 못 쓴다');
  // 테이블이 늘면 빈자리에 놓이고 배치는 계속 유효
  const l2 = LT.ensure({ items: LT.ensure(null, 2).items }, 6);
  assert.equal(l2.items.filter((i) => i.type === 'table').length, 6);
  assert.ok(LT.validate(l2.items).ok);
  // 장식: 사면 놓이고 치우면 사라진다 (고정 가구는 못 치움)
  const a = LT.add(l.items, 'plant', 20, 17 - 1, 0);
  assert.ok(a.ok, a.reason);
  assert.ok(LT.remove(a.items, a.items.find((i) => i.type === 'plant').id));
  assert.equal(LT.remove(l.items, t0.id), null);
});

test('v0.10.0 장면: 충돌·구역·좌석·줄이 배치에서 계산된다', () => {
  global.window = global.window || {};
  global.window.AWR_LAYOUT = require('../js/layout.js');
  global.document = global.document || { createElement: () => ({ getContext: () => ({}) }) };
  delete require.cache[require.resolve('../js/scene.js')];
  require('../js/scene.js');
  const SC = global.window.AWR_SCENE, LT = global.window.AWR_LAYOUT;
  SC.setLayout(LT.ensure(null, 6).items);
  assert.equal(SC.blocked(SC.START.x, SC.START.y), false, '시작 위치는 걸을 수 있다');
  assert.equal(SC.blocked(100, 3), true, '벽은 막힘');
  assert.equal(SC.blocked(20, 8 * 8 + 10), true, '테이블 위는 막힘');
  const reach = (from, test) => SC.path(from, test) !== null;
  assert.ok(reach(SC.START, SC.zoneTest('kitchen')), '조리대까지 길이 있다');
  assert.ok(reach(SC.START, SC.zoneTest('register')), '계산대까지 길이 있다');
  assert.equal(SC.SEATS.length, 12);
  SC.SEATS.forEach(([sx, sy], i) => assert.ok(reach(SC.START, (x, y) => Math.hypot(x - sx, y - sy) <= D.BAL.reach * 0.7), `좌석 ${i}에 닿는다`));
  for (let i = 0; i < 5; i++) { const q = SC.queuePos(i), p = SC.payPos(i); assert.ok(q.x > 0 && q.x < 256 && p.x > 0 && p.x < 256 && p.y < 144, `줄 ${i}`); }
  // 배치를 바꾸면 구역·좌석이 따라온다
  const kit = SC.items.find((i) => i.type === 'kitchen'), r = LT.move(SC.items, kit.id, 22, 16, 0);
  assert.ok(r.ok, r.reason);
  SC.setLayout(r.items);
  assert.equal(SC.inZone({ x: 22 * 8 + 20, y: 16 * 8 - 6 }, 'kitchen'), true);
  assert.equal(SC.inZone({ x: 20, y: 60 }, 'kitchen'), false);
});

test('v0.10.0 이동: 축별로 막혀 벽·테이블을 따라 미끄러지고 경계를 넘지 않는다', () => {
  const SC = global.window.AWR_SCENE, LT = global.window.AWR_LAYOUT;
  SC.setLayout(LT.ensure(null, 6).items);
  const me = { x: 20, y: 8 * 6 + 2 };                       // 첫 테이블(1,7) 바로 위쪽 통로
  SC.step(me, 0, 20);
  assert.ok(me.y < 8 * 7 + 8, `테이블을 통과하지 않는다 (y=${me.y})`);
  const m2 = { x: 4, y: 100 };
  SC.step(m2, -20, 0);
  assert.ok(m2.x >= SC.BOUNDS.x1, '왼쪽 경계');
});

test('v0.12.0 시작 재료·골드: 처음엔 분류별 1종(3종)만 열리고 스테이지가 오르면 늘어난다. 초기 자본 없음', () => {
  const g = newState(3), at = (day) => ({ ...g, day });
  assert.deepEqual(C.farmPool(g).map((i) => i.id).sort(), ['boar', 'potato', 'salt']);
  assert.deepEqual(C.farmPool(g).map((i) => i.cat).sort(), ['meat', 'spice', 'veg']);
  const n = (gg) => C.farmPool({ ...gg, repLv: 10 }).length;
  assert.ok(n(at(1)) < n(at(8)) && n(at(8)) < n(at(22)), '스테이지마다 늘어난다');
  assert.equal(D.BAL.startGold, 0, '초기 자본 없음');
  assert.equal(D.STAGE_GROUPS[0].length, 3);
});

test('v0.11.0 보물상자·특수 효과 가구: 상자는 고정 가구, 귀빈석은 좌석 +2 / 인내심·팁 배율, 장식은 곁 좌석에만, 상한', () => {
  const LT = require('../js/layout.js');
  const l = LT.ensure(null, 2);
  assert.ok(l.items.some((i) => i.type === 'chest'), '보물상자가 있다');
  assert.equal(LT.derive(l.items).seats.length, 4);
  const v = LT.add(l.items, 'tableVip', 15, 7, 0);
  assert.ok(v.ok, v.reason);
  const d = LT.derive(v.items);
  assert.equal(d.seats.length, 6, '귀빈석은 좌석 +2');
  assert.deepEqual(d.seatFx[4], { patience: 1.2, tip: 1.3 });
  assert.deepEqual(d.seatFx[0], { patience: 1, tip: 1 }, '일반 좌석은 효과 없음');
  // 화분은 곁 좌석에만 인내심 +6%
  const t0 = v.items.find((i) => i.type === 'table');
  const p = LT.add(v.items, 'plant', t0.x + 5, t0.y, 0);
  assert.ok(p.ok, p.reason);
  const d2 = LT.derive(p.items);
  assert.ok(d2.seatFx[1].patience > 1 && d2.seatFx[0].patience === 1, '가까운 좌석만');
  // 상한: 인내심 ×1.4, 팁 ×1.5
  let it = v.items;
  for (let k = 0; k < 8; k++) { const r = LT.findSpot(it, 'rug', 0); if (!r) break; const a = LT.add(it, 'rug', t0.x, t0.y, 0); if (!a.ok) break; it = a.items; }
  const fx = LT.derive(LT.ensure({ items: it }, 2).items).seatFx;
  fx.forEach((f) => { assert.ok(f.patience <= 1.4 + 1e-9 && f.tip <= 1.5 + 1e-9); });
  // 일반 테이블 수는 가게 확장(ensure)이 정하고, 귀빈석은 덧붙는다
  assert.equal(LT.ensure({ items: v.items }, 2).items.filter((i) => i.type === 'tableVip').length, 1);
  assert.equal(LT.remove(v.items, v.items.find((i) => i.type === 'tableVip').id).length, l.items.length);
});

test('v0.12.0 희귀 상인: 평판 Lv4부터 확률로 방문, Lv이 오를수록 잦아지고 상한이 있다. 떠돌이 상인 이벤트가 있으면 반드시 온다', () => {
  const R = D.BAL.rareMerchant;
  assert.equal(C.rareChance({ repLv: 3 }), 0);
  assert.equal(C.rareChance({ repLv: 4 }), R.base);
  for (let lv = 5; lv <= 10; lv++) assert.ok(C.rareChance({ repLv: lv }) >= C.rareChance({ repLv: lv - 1 }));
  assert.equal(C.rareChance({ repLv: 10 }), Math.min(R.max, R.base + R.perLv * 6));
  const n = (lv, seed) => { const g = newState(seed); g.repLv = lv; let c = 0; for (let i = 0; i < 2000; i++) if (C.rollRareMerchant(g)) c++; return c / 2000; };
  assert.equal(n(2, 1), 0, 'Lv4 미만은 오지 않는다');
  assert.ok(Math.abs(n(4, 2) - R.base) < 0.04, `Lv4 방문율 ${n(4, 2)}`);
  assert.ok(n(10, 3) > n(4, 2));
  const g = newState(5); g.repLv = 1; g.today = { merchant: true };
  assert.equal(C.rollRareMerchant(g), true, '떠돌이 상인 이벤트');
  const items = C.genRare(g);
  assert.equal(items.length, D.BAL.rareSlots + 1);
  assert.ok(items.slice(-1)[0].merchant, '반값 물건 포함');
  items.forEach((x) => assert.ok(C.ING[x.id].rar >= D.BAL.rareMinRar, 'A등급 이상만'));
});

test('v0.12.0 재료 구하는 곳 안내: 식량창고·상인·희귀 상인만 나오고 밭·목장·바다·뽑기 업글 문구는 없다', () => {
  const g = newState(1); g.repLv = 1;
  const txt = (id) => C.ingSources(g, id).lines.map((l) => l.text).join(' | ');
  assert.match(txt('potato'), /식량창고/); assert.match(txt('potato'), /상인/);
  assert.match(txt('crab'), /스테이지 6/);
  assert.match(txt('kraken'), /희귀 상인/);
  ['potato', 'crab', 'kraken', 'dragonegg'].forEach((id) => assert.doesNotMatch(txt(id), /밭|목장|바다|확장|Lv이 오르면/));
  assert.equal(C.ingSources(g, 'potato').drawNow, true);
  assert.equal(C.ingSources({ ...g, repLv: 4 }, 'kraken').obtainable, true);
});
