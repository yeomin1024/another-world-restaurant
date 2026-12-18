// VERSION: v0.3.0 — 2026-12-18 — 단계형 레시피·재료+조리법 연구·장보기 계획·메뉴별 반응 테스트. 실행: node --test tests/core.test.js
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
  trend: { id: 'spicy' }, codex: { ings: {}, species: {} },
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
  assert.ok(C.detectCombos(['apple', 'flour', 'milk', 'salt']).combos.includes('sweetsalty'));
});

test('기본 레시피에는 나쁜 궁합이 없다', () => {
  D.RECIPES.forEach((r) => assert.equal(C.detectCombos(r.ings).bad.length, 0, r.id));
});

test('판매 정산: PERFECT 두 번이면 메뉴가보다 비싸게 팔린다, MISS는 싸게', () => {
  const g = newState();
  const base = { price: 50, quals: [1, 1], rid: 'stew', extra: null, customer: { kind: 'normal' }, mods: {}, trendMult: 1 };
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

test('v0.3.0 레시피 데이터: 단계 = 재료 수 = 조리법 수, 조합 중복 없음, 시작 레시피 1개', () => {
  const keys = new Set();
  D.RECIPES.forEach((r) => {
    assert.equal(r.ings.length, r.steps.length, `${r.id}: 재료 수와 조리법 수가 같아야 함`);
    assert.ok(r.ings.length >= 1 && r.ings.length <= 3, r.id);
    assert.equal(new Set(r.steps).size, r.steps.length, `${r.id}: 같은 조리법 반복 없음`);
    const k = [...r.ings].sort().join() + '|' + [...r.steps].sort().join();
    assert.ok(!keys.has(k), `${r.id}: 같은 재료+조리법 조합이 이미 있음`);
    keys.add(k);
    assert.ok(r.start || (r.hidden && r.hint), `${r.id}: 숨은 레시피에는 단서가 필요`);
  });
  const starts = D.RECIPES.filter((r) => r.start);
  assert.deepEqual(starts.map((r) => r.id), ['bakedpotato']);
  assert.equal(starts[0].ings.length, 1);
  // 1단계 레시피는 일반 재료로 먼저 시작할 수 있어야 한다 (일반 재료 단독 요리가 4개 이상)
  const commonSolo = D.RECIPES.filter((r) => r.ings.length === 1 && !r.start && C.ING[r.ings[0]].rar === 0);
  assert.ok(commonSolo.length >= 4, `일반 재료 1단계 레시피 ${commonSolo.length}개`);
});

test('v0.3.0 연구: 재료+조리법이 정확히 같아야 발견, 재료만 맞으면 sameIngs', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  assert.equal(C.research(g, ['potato'], ['fry']).found, 'potatofry');
  assert.equal(C.research(g, ['potato'], ['grill']).already, 'bakedpotato');
  const r = C.research(g, ['potato'], ['boil']);
  assert.ok(!r.found);
  assert.equal(r.sameIngs, true);
  assert.deepEqual(r.marks, ['hit']);
  assert.deepEqual(r.techMarks, ['miss']);
  assert.equal(r.sim, 50);
  assert.equal(C.research(g, ['potato'], []).error, 'techCount');
  assert.equal(C.research(g, ['potato', 'boar'], ['chop', 'boil']).error, 'locked', '처음엔 2단계가 잠겨 있다');
});

test('v0.3.0 단계 해금: 1단계 2개 → 2단계, 2단계 3개 → 3단계 (시작 레시피는 세지 않음)', () => {
  const g = newState();
  g.known.bakedpotato = { grade: 'B' };
  assert.equal(C.maxTier(g), 1);
  g.known.potatofry = { grade: 'B' };
  assert.equal(C.maxTier(g), 1);
  g.known.boarsteak = { grade: 'B' };
  assert.equal(C.maxTier(g), 2);
  assert.equal(C.research(g, ['potato', 'boar'], ['boil', 'chop']).found, 'stew', '조리 순서는 상관없다');
  g.known.stew = {}; g.known.bread = {};
  assert.equal(C.maxTier(g), 2);
  g.known.skewer = {};
  assert.equal(C.maxTier(g), 3);
  assert.equal(C.research(g, ['carrot', 'boar', 'potato'], ['chop', 'boil', 'infuse']).found, 'royalstew');
});

test('v0.3.0 장보기 계획: 예상 손님 × 1.1 을 메뉴 수로 나눠 모자란 재료를 센다', () => {
  const g = newState();
  C.addInv(g, 'potato', 10);
  const one = C.stockPlan(g, [{ rid: 'bakedpotato' }], 18);
  assert.equal(one.perDish, 20);
  assert.deepEqual(one.lines, [{ id: 'potato', need: 20, have: 10, buy: 10 }]);
  // 두 요리가 감자를 같이 쓰면 필요량이 합쳐진다
  const two = C.stockPlan(g, [{ rid: 'bakedpotato' }, { rid: 'potatofry' }], 18);
  assert.equal(two.perDish, 10);
  assert.deepEqual(two.lines, [{ id: 'potato', need: 20, have: 10, buy: 10 }]);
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
  const menu = [{ rid: 'bakedpotato', price: 7, extra: null }, { rid: 'boarsteak', price: 20, extra: null }];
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
  const menu = [{ rid: 'stew', price: 40, extra: null }];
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
