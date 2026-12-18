// VERSION: v0.2.0 — 2026-12-18 — 튜토리얼 단계 정의 점검 추가. 실행: node --test tests/core.test.js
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
  const base = { price: 50, quals: [1, 1, 1], rid: 'stew', extra: null, customer: { kind: 'normal' }, mods: {}, trendMult: 1 };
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

test('연구: 정확히 맞으면 발견, 아니면 워들식 표시', () => {
  const g = newState();
  assert.equal(C.research(g, ['boar', 'pepper', 'onion']).found, 'firestir');
  const r = C.research(g, ['boar', 'onion', 'carrot']);
  assert.ok(!r.found);
  assert.equal(r.marks.length, 3);
  assert.ok(r.marks.includes('hit'));
  assert.ok(r.sim > 0 && r.sim < 100);
  g.known.stew = { grade: 'B' };
  assert.equal(C.research(g, ['carrot', 'potato', 'boar']).already, 'stew');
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
