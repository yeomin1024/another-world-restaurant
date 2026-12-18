// VERSION: v0.3.0 — 2026-12-18 — 레시피를 1·2·3단계(재료 1·2·3개 + 조리법 같은 수)로 재구성, 단계 해금·장보기 여유분 추가
// v0.1.1: [난이도] 상환 일정 상향, 피버 15초로 단축 (자세한 근거는 CHANGELOG.md)
// v0.1.0: 게임 데이터(재료·레시피·족보·손님·유물·이벤트) 정의
// 이 파일은 데이터만 담는다. 계산 로직은 core.js, 화면은 main.js.
// 브라우저에서는 window.AWR_DATA, Node 테스트에서는 require('./data.js')로 읽는다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AWR_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 희귀도: 시장 등장 가중치(weight)와 특별 매대 수량(qty) 범위
  const RARITY = [
    { id: 0, name: '일반', color: '#8f8577', weight: 0, qty: [6, 12] },
    { id: 1, name: '고급', color: '#4f9a34', weight: 50, qty: [4, 8] },
    { id: 2, name: '희귀', color: '#2f6fd0', weight: 30, qty: [2, 5] },
    { id: 3, name: '영웅', color: '#9446cc', weight: 14, qty: [1, 3] },
    { id: 4, name: '전설', color: '#e0801f', weight: 5, qty: [1, 2] },
    { id: 5, name: '신화', color: '#e0457f', weight: 1, qty: [1, 1] },
  ];

  const CATS = { veg: '채소', fruit: '과일', meat: '고기', sea: '해산물', grain: '곡물', spice: '향신료', dairy: '유제품', special: '특수' };
  const ELEMENTS = { fire: '불', water: '물', wind: '바람', earth: '땅', light: '빛', dark: '어둠' };
  const TASTES = { sweet: '단맛', salty: '짠맛', sour: '신맛', bitter: '쓴맛', umami: '감칠맛', spicy: '매운맛' };

  // 품질 ★1~5: 구매가 배율과 만족도 배율
  const QUALITY_PRICE = [0, 0.8, 0.9, 1.0, 1.25, 1.6];
  const QUALITY_SAT = [0, 0.85, 1.0, 1.1, 1.25, 1.5];
  const QUALITY_WEIGHTS = [0, 10, 30, 35, 18, 7];

  // 재료. spr = 스프라이트 템플릿 이름, pal = 팔레트, shelf = 신선도(일), t = 맛 수치
  const INGREDIENTS = [
    // 일반 (기본 식자재 코너에 항상 진열)
    { id: 'carrot', name: '만드라고라 당근', real: '당근', cat: 'veg', rar: 0, price: 8, el: 'earth', shelf: 4, t: { sweet: 1 }, spr: 'root',
      pal: { a: '#e8742a', b: '#b04e17', c: '#ffab5e', d: '#5cb83f', e: '#2f7a25', f: '#9be06a', k: '#3a2416' }, desc: '뽑을 때 비명을 지른다. 썰 때는 귀를 막을 것.' },
    { id: 'potato', name: '땅굴감자', real: '감자', cat: 'veg', rar: 0, price: 6, el: 'earth', shelf: 5, t: { umami: 1 }, spr: 'potato',
      pal: { a: '#c9a26b', b: '#94703f', c: '#e6c993' }, desc: '밤마다 창고를 굴러다닌다.' },
    { id: 'onion', name: '눈물양파', real: '양파', cat: 'veg', rar: 0, price: 6, el: 'water', shelf: 5, t: { sweet: 1, sour: 1 }, spr: 'onion',
      pal: { a: '#d9a3c9', b: '#a86a96', c: '#f3d2ea', d: '#6cbf4a', e: '#8a6a4a' }, desc: '썰면 마력 섞인 눈물이 흐른다.' },
    { id: 'flour', name: '들판밀 가루', real: '밀가루', cat: 'grain', rar: 0, price: 5, el: 'earth', shelf: 10, t: { sweet: 1 }, spr: 'sack',
      pal: { a: '#e8d3a8', b: '#b89b68', c: '#f7ead0', d: '#d9b35a', w: '#ffffff' }, desc: '어디서나 구할 수 있는 기본 곡물.' },
    { id: 'boar', name: '돌진멧돼지 고기', real: '돼지고기', cat: 'meat', rar: 0, price: 14, el: 'fire', shelf: 2, t: { umami: 2, salty: 1 }, spr: 'steak',
      pal: { a: '#d0605a', b: '#963a36', c: '#ee8f86', w: '#f7e6dc' }, desc: '한 번 달리면 멈추지 않는 멧돼지의 살코기.' },
    { id: 'slime', name: '슬라임 젤리', real: '젤라틴', cat: 'special', rar: 0, price: 7, el: 'water', shelf: 6, t: { sweet: 1 }, spr: 'slime',
      pal: { a: '#5fc6d9', b: '#2f8aa8', c: '#a9eef7', w: '#ffffff', k: '#1d3b4a' }, desc: '말랑말랑. 가끔 아직 살아 있다.' },
    { id: 'salt', name: '마나 소금', real: '소금', cat: 'spice', rar: 0, price: 4, el: 'light', shelf: 99, t: { salty: 2 }, spr: 'crystal',
      pal: { a: '#bcd8f5', b: '#7fa6d6', c: '#ffffff' }, desc: '마력이 결정이 된 소금. 상하지 않는다.' },
    { id: 'herb', name: '바람허브', real: '허브', cat: 'veg', rar: 0, price: 5, el: 'wind', shelf: 3, t: { bitter: 1 }, spr: 'leaf',
      pal: { d: '#6cc24a', e: '#3b8a2e', f: '#b4ec8a' }, desc: '바람이 불면 향이 멀리 퍼진다.' },
    // 고급
    { id: 'cockatrice', name: '코카트리스 닭다리', real: '닭고기', cat: 'meat', rar: 1, price: 24, el: 'wind', shelf: 2, t: { umami: 2 }, spr: 'drumstick',
      pal: { a: '#e0a15a', b: '#a86c2e', c: '#f5c98a', w: '#f7f1e3' }, desc: '덜 익히면 먹은 사람이 잠깐 돌처럼 굳는다.' },
    { id: 'salmon', name: '무지개 연어', real: '연어', cat: 'sea', rar: 1, price: 28, el: 'water', shelf: 2, t: { umami: 2, sweet: 1 }, spr: 'fish',
      pal: { a: '#f08a7a', b: '#b85a6a', c: '#ffd0a0', d: '#7ab8f0', k: '#2a1a1a' }, desc: '비늘에 일곱 빛깔이 돈다.' },
    { id: 'pepper', name: '불도마뱀 고추', real: '고추', cat: 'spice', rar: 1, price: 18, el: 'fire', shelf: 6, t: { spicy: 3 }, spr: 'pepper',
      pal: { a: '#e0342a', b: '#9e1f1a', c: '#ff7a5a', d: '#5cb83f', e: '#2f7a25' }, desc: '만지면 손끝이 뜨겁다.' },
    { id: 'apple', name: '황혼사과', real: '사과', cat: 'fruit', rar: 1, price: 20, el: 'light', shelf: 5, t: { sweet: 2, sour: 1 }, spr: 'round',
      pal: { a: '#e8603a', b: '#a83a2a', c: '#ffb07a', d: '#5cb83f', e: '#6a4a2a' }, desc: '해 질 녘에 가장 달다.' },
    { id: 'milk', name: '바이콘 우유', real: '우유', cat: 'dairy', rar: 1, price: 18, el: 'light', shelf: 3, t: { sweet: 1, umami: 1 }, spr: 'bottle',
      pal: { d: '#7a9ee0', w: '#fbf7ee', g: '#c9c2b4', c: '#ffffff', k: '#7a5a3a' }, desc: '뿔이 둘 달린 말의 우유. 아주 진하다.' },
    { id: 'mushroom', name: '발광버섯', real: '버섯', cat: 'veg', rar: 1, price: 22, el: 'dark', shelf: 4, t: { umami: 2 }, spr: 'mushroom',
      pal: { a: '#7a5ad9', b: '#4a3a9a', c: '#b9a3ff', w: '#e9fff0', d: '#efe6d0', e: '#b8aa8a', f: '#ffffff' }, desc: '어두운 곳에서 은은하게 빛난다.' },
    // 희귀
    { id: 'strawberry', name: '요정딸기', real: '딸기', cat: 'fruit', rar: 2, price: 48, el: 'wind', shelf: 2, t: { sweet: 3, sour: 1 }, spr: 'berry',
      pal: { a: '#f0507a', b: '#b02a52', c: '#ff9ab4', d: '#5cb83f', e: '#2f7a25', f: '#9be06a', w: '#fff2a0' }, desc: '요정이 한 알씩 키운다. 씨앗이 반짝인다.' },
    { id: 'minotaur', name: '미노타우로스 우둔', real: '소고기', cat: 'meat', rar: 2, price: 60, el: 'earth', shelf: 3, t: { umami: 3, salty: 1 }, spr: 'steak',
      pal: { a: '#b8343a', b: '#7a1f26', c: '#e0686a', w: '#f5e1d6' }, desc: '미궁 깊은 곳에서 온 최상급 소고기.' },
    { id: 'clam', name: '세이렌 조개', real: '조개', cat: 'sea', rar: 2, price: 52, el: 'water', shelf: 2, t: { salty: 2, umami: 2 }, spr: 'clam',
      pal: { a: '#f2c6a8', b: '#c08a6a', c: '#fff0e0', w: '#f8f4ff' }, desc: '귀에 대면 노랫소리가 들린다.' },
    { id: 'truffle', name: '그림자 송로', real: '송로버섯', cat: 'veg', rar: 2, price: 65, el: 'dark', shelf: 4, t: { umami: 3, bitter: 1 }, spr: 'truffle',
      pal: { a: '#5a4a5e', b: '#2e2232', c: '#8a7a9a' }, desc: '그림자 속에서만 자란다.' },
    // 영웅
    { id: 'kraken', name: '크라켄 다리', real: '문어', cat: 'sea', rar: 3, price: 110, el: 'water', shelf: 2, t: { umami: 3, salty: 1 }, spr: 'tentacle',
      pal: { a: '#c0508a', b: '#82305e', c: '#f08ac0', w: '#ffd6ea' }, desc: '다리 하나가 어른 키만 하다.' },
    { id: 'honey', name: '천공벌꿀', real: '꿀', cat: 'special', rar: 3, price: 95, el: 'light', shelf: 30, t: { sweet: 4 }, spr: 'honey',
      pal: { a: '#f2b632', b: '#b87a12', c: '#ffe08a', d: '#fff3c4', w: '#ffffff', g: '#c9a070', k: '#7a5230' }, desc: '구름 위 벌집에서 딴 꿀.' },
    // 전설
    { id: 'ygg', name: '세계수 밀', real: '밀', cat: 'grain', rar: 4, price: 240, el: 'light', shelf: 20, t: { sweet: 1, umami: 1 }, spr: 'wheat',
      pal: { d: '#f2c94c', e: '#b8892a', f: '#fff0a0' }, desc: '세계수 가지에서 떨어진 황금 이삭.' },
    // 신화
    { id: 'dragonegg', name: '용알', real: '달걀', cat: 'special', rar: 5, price: 520, el: 'fire', shelf: 7, t: { umami: 4, sweet: 1 }, spr: 'egg',
      pal: { a: '#e0583a', b: '#9a2f1f', c: '#ffa07a', d: '#f2c94c' }, desc: '아직 따뜻하다. 어미가 찾으러 올지도 모른다.' },
  ];

  // 조리 동작 → 미니게임 종류
  // rhythm: 다가오는 박자에 맞춰 누르기 / timing: 움직이는 바늘을 구역에서 멈추기
  // hold: 누르고 있으면 온도가 오르고 떼면 내려감 / sequence: 룬 순서대로 입력
  const TECH = {
    chop: { name: '썰기', game: 'rhythm', notes: 4, speed: 1.0, verb: '썰어요' },
    knead: { name: '반죽', game: 'rhythm', notes: 5, speed: 0.85, verb: '반죽해요' },
    grill: { name: '굽기', game: 'timing', speed: 1.3, perfect: 0.07, good: 0.22, verb: '구워요' },
    boil: { name: '끓이기', game: 'timing', speed: 0.85, perfect: 0.09, good: 0.26, verb: '끓여요' },
    fry: { name: '튀기기', game: 'hold', verb: '튀겨요' },
    infuse: { name: '마력 주입', game: 'sequence', len: 4, time: 3.2, verb: '마력을 불어넣어요' },
  };

  // 조리 등급
  const GRADES = {
    P: { name: 'PERFECT', mult: 1.3 },
    G: { name: 'GOOD', mult: 1.0 },
    M: { name: 'MISS', mult: 0.6 },
  };

  // 레시피 (v0.3.0 단계형). 단계 = 재료 수 = 조리 단계 수.
  //   1단계: 재료 1개 + 조리법 1개 / 2단계: 재료 2개 + 조리법 2개 / 3단계: 재료 3개 + 조리법 3개
  //   avg = 시장 평균가(적정가 기준, 대략 재료비 × 2.2 + 조리 단계당 5G), start = 처음부터 아는 레시피, hint = 연구·소문에 쓰는 단서
  //   연구는 '재료 묶음 + 조리법 묶음'이 정확히 같아야 발견된다 (조리 순서는 상관없음).
  const P = {   // 접시 팔레트 묶음 (같은 그림을 색만 바꿔 쓴다)
    potato: { a: '#d9b070', b: '#9a7040', c: '#f0d8a0', d: '#e8b04a', w: '#fbf7ee', g: '#c9c2b4' },
    fries: { a: '#f0c040', b: '#b8862a', c: '#fff0a0', d: '#e8603a', w: '#fbf7ee', g: '#c9c2b4' },
    meat: { a: '#a0402a', b: '#6a2418', c: '#d06a4a', d: '#6cc24a', w: '#fbf7ee', g: '#c9c2b4' },
    soupO: { a: '#e8823a', c: '#ffb070', d: '#6cc24a', e: '#8a5a2e', f: '#b07a44', w: '#fff6e0' },
    soupW: { a: '#e8e0f0', c: '#ffffff', d: '#9a7ae0', e: '#5a4a8a', f: '#7a6aaa', w: '#e9fff0' },
    soupB: { a: '#b8602a', c: '#d98a4a', d: '#e8b04a', e: '#8a5a2e', f: '#b07a44', w: '#fff6e0' },
    soupG: { a: '#6cc24a', c: '#a8e080', d: '#e8d070', e: '#4a7a3a', f: '#6a9a4a', w: '#fff6e0' },
    soupC: { a: '#f2c6a8', c: '#fff0e0', d: '#e8784a', e: '#4a6a9a', f: '#6a8aba', w: '#fff6e0' },
    onion: { a: '#e8c070', b: '#b08a3a', c: '#fff0b0', d: '#d9a3c9', w: '#fbf7ee', g: '#c9c2b4' },
    bread: { a: '#d9a05a', b: '#9a6a2e', c: '#f5d09a', w: '#f5e6c8' },
    herbBread: { a: '#d9a05a', b: '#9a6a2e', c: '#f5d09a', w: '#7ac24a' },
    jellyB: { a: '#5fc6d9', b: '#2f8aa8', c: '#a9eef7', d: '#f0507a', w: '#fbf7ee', g: '#c9c2b4' },
    jellyW: { a: '#7ad0e0', b: '#3a92b0', c: '#c8f4fa', d: '#f0507a', w: '#fbf7ee', g: '#c9c2b4' },
    jellyR: { a: '#f0507a', b: '#b02a52', c: '#ff9ab4', d: '#fff2a0', w: '#fbf7ee', g: '#c9c2b4' },
    chicken: { a: '#e0a15a', b: '#a86c2e', c: '#f5c98a', d: '#6cc24a', w: '#fbf7ee', g: '#c9c2b4' },
    salmon: { a: '#f08a7a', b: '#b85a6a', c: '#ffd0a0', d: '#6cc24a', w: '#fbf7ee', g: '#c9c2b4' },
    mush: { a: '#7a5ad9', b: '#4a3a9a', c: '#b9a3ff', d: '#efe6d0', f: '#ffffff', g: '#c9a070' },
    apple: { a: '#e8603a', c: '#ffb07a', d: '#f2c94c', e: '#8a3a2a', f: '#b0502a', w: '#fff6e0' },
    kraken: { a: '#c0508a', b: '#82305e', c: '#f08ac0', d: '#e0342a', f: '#ff7a5a', g: '#c9a070' },
    skewer: { a: '#d98a3a', b: '#9a5a1f', c: '#f5c07a', d: '#d9a3c9', f: '#f3d2ea', g: '#c9a070' },
    pie: { a: '#e8b45a', b: '#a8702a', c: '#f8d890', d: '#e8603a', f: '#c88a3a' },
    tart: { a: '#f5e6c8', b: '#b8864a', c: '#ffffff', d: '#f0507a', f: '#d8a060' },
    fire: { a: '#c8402a', b: '#8a2418', c: '#f07a4a', d: '#d9a3c9', w: '#fbf7ee', g: '#c9c2b4' },
    gold: { a: '#f2c94c', b: '#b8892a', c: '#fff0a0', w: '#ffffff' },
    omelet: { a: '#f8c030', b: '#c07a10', c: '#fff090', d: '#e0342a', w: '#fbf7ee', g: '#c9c2b4' },
  };
  const RECIPES = [
    // ── 1단계: 재료 1 + 조리법 1 ──
    { id: 'bakedpotato', name: '구운 땅굴감자', ings: ['potato'], steps: ['grill'], avg: 18, spr: 'bread', pal: P.potato, start: true,
      hint: '땅굴감자는 불에 굽기만 해도 맛있다.' },
    { id: 'potatofry', name: '땅굴감자 튀김', ings: ['potato'], steps: ['fry'], avg: 20, spr: 'plate', pal: P.fries, hidden: true,
      hint: '땅굴감자를 펄펄 끓는 기름에 넣으면 바삭하게 춤춘대.' },
    { id: 'boarsteak', name: '멧돼지 숯불구이', ings: ['boar'], steps: ['grill'], avg: 36, spr: 'plate', pal: P.meat, hidden: true,
      hint: '돌진멧돼지 고기는 그냥 불에 구워도 최고지!' },
    { id: 'carrotsoup', name: '만드라고라 수프', ings: ['carrot'], steps: ['boil'], avg: 22, spr: 'bowl', pal: P.soupO, hidden: true,
      hint: '만드라고라 당근을 푹 끓이면 비명이 노래로 바뀐대.' },
    { id: 'oniontempura', name: '눈물양파 튀김', ings: ['onion'], steps: ['fry'], avg: 18, spr: 'plate', pal: P.onion, hidden: true,
      hint: '눈물양파를 기름에 튀기면 눈물 대신 웃음이 난다나.' },
    { id: 'flatbread', name: '들판 납작빵', ings: ['flour'], steps: ['knead'], avg: 15, spr: 'bread', pal: P.bread, hidden: true,
      hint: '들판밀 가루는 반죽만 잘해도 한 끼가 된다.' },
    { id: 'slimejelly', name: '탱글 슬라임 젤리', ings: ['slime'], steps: ['boil'], avg: 20, spr: 'jelly', pal: P.jellyB, hidden: true,
      hint: '슬라임 젤리를 끓였다 식히면 탱탱한 디저트가 돼.' },
    { id: 'herbsalad', name: '바람허브 무침', ings: ['herb'], steps: ['chop'], avg: 15, spr: 'bowl', pal: P.soupG, hidden: true,
      hint: '바람허브는 잘게 썰어 무치기만 해도 향이 퍼져.' },
    { id: 'chickenfry', name: '코카트리스 튀김', ings: ['cockatrice'], steps: ['fry'], avg: 58, spr: 'plate', pal: P.chicken, hidden: true,
      hint: '코카트리스 닭다리 튀김… 돌처럼 굳을 만큼 맛있대.' },
    { id: 'salmonsteak', name: '무지개 연어구이', ings: ['salmon'], steps: ['grill'], avg: 66, spr: 'plate', pal: P.salmon, hidden: true,
      hint: '무지개 연어는 불에 구우면 일곱 빛깔로 빛나.' },
    { id: 'mushgrill', name: '발광버섯 꼬치', ings: ['mushroom'], steps: ['grill'], avg: 52, spr: 'skewer', pal: P.mush, hidden: true,
      hint: '발광버섯은 숯불에 구우면 더 환하게 빛나.' },
    { id: 'applecompote', name: '황혼사과 조림', ings: ['apple'], steps: ['boil'], avg: 48, spr: 'bowl', pal: P.apple, hidden: true,
      hint: '황혼사과를 냄비에 졸이면 노을 맛이 난대.' },
    { id: 'minoroast', name: '미노타우로스 로스트', ings: ['minotaur'], steps: ['grill'], avg: 136, spr: 'plate', pal: P.meat, hidden: true,
      hint: '미노타우로스 우둔은 불 앞에서 오래 버텨야 하는 고기야.' },
    { id: 'clamsoup', name: '세이렌 조개탕', ings: ['clam'], steps: ['boil'], avg: 118, spr: 'bowl', pal: P.soupC, hidden: true,
      hint: '세이렌 조개는 끓이면 노래하듯 국물이 우러나.' },
    { id: 'fairyberry', name: '반짝 요정딸기', ings: ['strawberry'], steps: ['infuse'], avg: 110, spr: 'jelly', pal: P.jellyR, hidden: true,
      hint: '요정딸기에 마력을 불어넣으면 반짝이는 디저트가 된대.' },
    { id: 'krakengrill', name: '크라켄 숯불구이', ings: ['kraken'], steps: ['grill'], avg: 245, spr: 'skewer', pal: P.kraken, hidden: true,
      hint: '크라켄 다리는 통째로 숯불에 올려야 제맛이지.' },
    // ── 2단계: 재료 2 + 조리법 2 (1단계 레시피를 2개 찾으면 연구 가능) ──
    { id: 'stew', name: '멧돼지 감자 스튜', ings: ['boar', 'potato'], steps: ['chop', 'boil'], avg: 54, spr: 'bowl', pal: P.soupB, hidden: true,
      hint: '고기와 감자를 썰어 한 냄비에 끓인 그 요리 알아?' },
    { id: 'bread', name: '허브 들판빵', ings: ['flour', 'herb'], steps: ['knead', 'grill'], avg: 32, spr: 'bread', pal: P.herbBread, hidden: true,
      hint: '밀가루 반죽에 허브를 넣고 구우면 향긋한 빵이 되지.' },
    { id: 'carrotonion', name: '당근 양파 볶음', ings: ['carrot', 'onion'], steps: ['chop', 'fry'], avg: 40, spr: 'plate', pal: P.onion, hidden: true,
      hint: '당근과 양파를 썰어 기름에 볶으면 달큰해져.' },
    { id: 'skewer', name: '코카트리스 꼬치', ings: ['cockatrice', 'onion'], steps: ['chop', 'grill'], avg: 76, spr: 'skewer', pal: P.skewer, hidden: true,
      hint: '닭다리랑 양파를 썰어 꼬치에 끼워 구운 거, 모험가들 간식이야.' },
    { id: 'pudding', name: '슬라임 우유 푸딩', ings: ['slime', 'milk'], steps: ['boil', 'infuse'], avg: 65, spr: 'jelly', pal: P.jellyW, hidden: true,
      hint: '슬라임과 우유를 끓이고 마력을 더하면 흔들리는 푸딩!' },
    { id: 'salmonsalt', name: '무지개 연어 소금구이', ings: ['salmon', 'salt'], steps: ['chop', 'grill'], avg: 80, spr: 'plate', pal: P.salmon, hidden: true,
      hint: '연어를 썰어 소금을 뿌려 구운 요리, 바닷가 명물이래.' },
    { id: 'applepie', name: '황혼사과 파이', ings: ['apple', 'flour'], steps: ['knead', 'grill'], avg: 65, spr: 'pie', pal: P.pie, hidden: true,
      hint: '해 질 녘 과일을 반죽에 넣고 구우면 어떨까.' },
    { id: 'firestir', name: '불꽃 멧돼지 볶음', ings: ['boar', 'pepper'], steps: ['chop', 'fry'], avg: 80, spr: 'plate', pal: P.fire, hidden: true,
      hint: '혀가 타들어 갈 듯한 붉은 고기 볶음이 먹고 싶다.' },
    { id: 'herbchicken', name: '바람허브 닭구이', ings: ['cockatrice', 'herb'], steps: ['chop', 'grill'], avg: 74, spr: 'plate', pal: P.chicken, hidden: true,
      hint: '닭다리에 허브를 썰어 올려 구우면 바람 향이 난대.' },
    { id: 'mushsoup', name: '발광버섯 크림수프', ings: ['mushroom', 'milk'], steps: ['chop', 'boil'], avg: 98, spr: 'bowl', pal: P.soupW, hidden: true,
      hint: '밤처럼 빛나는 하얀 수프가 있다던데… 버섯이랑 우유?' },
    { id: 'clamonion', name: '세이렌 조개 술찜', ings: ['clam', 'onion'], steps: ['chop', 'boil'], avg: 138, spr: 'bowl', pal: P.soupC, hidden: true,
      hint: '노래하는 조개와 눈물양파를 함께 끓인 술찜이 있대.' },
    { id: 'berrycream', name: '요정딸기 크림', ings: ['strawberry', 'milk'], steps: ['chop', 'infuse'], avg: 155, spr: 'jelly', pal: P.jellyR, hidden: true,
      hint: '요정딸기와 우유에 마력을 섞은 크림, 귀족들이 좋아해.' },
    { id: 'honeychicken', name: '천공꿀 닭구이', ings: ['cockatrice', 'honey'], steps: ['grill', 'infuse'], avg: 270, spr: 'plate', pal: P.chicken, hidden: true,
      hint: '구름 위의 달콤함을 바른, 날개 달린 고기.' },
    { id: 'minosteak', name: '미궁 스테이크', ings: ['minotaur', 'truffle'], steps: ['grill', 'infuse'], avg: 285, spr: 'plate', pal: P.meat, hidden: true,
      hint: '미궁의 고기에 그림자의 향을 더하면 왕도 울고 간다더라.' },
    { id: 'krakenfire', name: '화염 크라켄', ings: ['kraken', 'pepper'], steps: ['chop', 'grill'], avg: 290, spr: 'skewer', pal: P.kraken, hidden: true,
      hint: '거대한 바다 괴물의 다리를 불의 열매랑 굽는다면…' },
    // ── 3단계: 재료 3 + 조리법 3 (2단계 레시피를 3개 찾으면 연구 가능) ──
    { id: 'royalstew', name: '왕실 멧돼지 스튜', ings: ['boar', 'potato', 'carrot'], steps: ['chop', 'boil', 'infuse'], avg: 78, spr: 'bowl', pal: P.soupB, hidden: true,
      hint: '스튜에 당근을 더하고 마력을 불어넣은 왕실 요리가 있다지.' },
    { id: 'surfturf', name: '바다와 대지 플래터', ings: ['boar', 'salmon', 'potato'], steps: ['chop', 'grill', 'fry'], avg: 120, spr: 'plate', pal: P.salmon, hidden: true,
      hint: '바다 것과 땅 것을 한 접시에 올린 요리가 유행이래.' },
    { id: 'seafood', name: '세이렌 해물찜', ings: ['clam', 'salmon', 'onion'], steps: ['chop', 'boil', 'infuse'], avg: 205, spr: 'bowl', pal: P.soupC, hidden: true,
      hint: '노래하는 조개랑 무지개 생선을 같이 찐 요리, 먹어 봤어?' },
    { id: 'berrytart', name: '요정딸기 타르트', ings: ['strawberry', 'flour', 'milk'], steps: ['knead', 'grill', 'infuse'], avg: 170, spr: 'pie', pal: P.tart, hidden: true,
      hint: '요정이 키운 붉은 열매로 만든 디저트를 찾고 있어.' },
    { id: 'krakenskewer', name: '화염 크라켄 꼬치', ings: ['kraken', 'pepper', 'onion'], steps: ['chop', 'grill', 'fry'], avg: 310, spr: 'skewer', pal: P.kraken, hidden: true,
      hint: '크라켄과 불도마뱀 고추, 양파를 꿴 꼬치는 전설이야.' },
    { id: 'yggbread', name: '세계수 황금빵', ings: ['ygg', 'honey', 'milk'], steps: ['knead', 'grill', 'infuse'], avg: 790, spr: 'bread', pal: P.gold, hidden: true,
      hint: '세계수의 이삭으로 빵을 구우면 축복이 깃든다고 해.' },
    { id: 'dragonomelet', name: '불사조 오믈렛', ings: ['dragonegg', 'milk', 'salt'], steps: ['chop', 'fry', 'infuse'], avg: 1200, spr: 'omelet', pal: P.omelet, hidden: true,
      hint: '용의 알… 감히 그걸 요리할 수 있는 셰프가 있을까.' },
  ];

  // 레시피 등급 (발견 시 판정)
  const RECIPE_GRADES = [
    { id: 'C', mult: 0.9, w: 25 },
    { id: 'B', mult: 1.0, w: 30 },
    { id: 'A', mult: 1.1, w: 22 },
    { id: 'S', mult: 1.25, w: 13 },
    { id: 'SS', mult: 1.4, w: 7 },
    { id: 'SSS', mult: 1.7, w: 3 },
  ];

  // 재료 궁합 (♥ 좋은 짝 / ✕ 나쁜 짝)
  const GOOD_PAIRS = [
    ['boar', 'potato'], ['salmon', 'salt'], ['cockatrice', 'herb'], ['apple', 'flour'], ['milk', 'slime'],
    ['pepper', 'boar'], ['mushroom', 'milk'], ['kraken', 'pepper'], ['strawberry', 'milk'], ['minotaur', 'truffle'],
    ['honey', 'cockatrice'], ['clam', 'onion'], ['ygg', 'honey'], ['dragonegg', 'milk'], ['carrot', 'onion'],
  ];
  const BAD_PAIRS = [
    ['pepper', 'strawberry'], ['pepper', 'honey'], ['salmon', 'apple'], ['slime', 'boar'], ['truffle', 'strawberry'],
    ['onion', 'strawberry'], ['mushroom', 'apple'], ['slime', 'pepper'], ['kraken', 'apple'], ['slime', 'salmon'],
    ['honey', 'onion'], ['slime', 'minotaur'],
  ];

  // 족보 (Balatro식 배율). 판정 로직은 core.detectCombos
  const COMBOS = {
    sweetsalty: { name: '단짠단짠', mult: 1.5, desc: '단맛 3 이상 + 짠맛 2 이상' },
    surfturf: { name: '바다와 대지', mult: 1.6, desc: '해산물 + 고기' },
    spicy: { name: '화끈한 한 접시', mult: 1.3, desc: '매운맛 3 이상' },
    umami: { name: '감칠맛 폭탄', mult: 1.4, desc: '감칠맛 6 이상' },
    elem4: { name: '사원소 조화', mult: 1.5, desc: '원소 4종 이상' },
    elem5: { name: '오원소 조화', mult: 3.0, desc: '원소 5종 이상' },
    luxury: { name: '고급 식탁', mult: 2.5, desc: '모든 재료가 희귀 이상' },
    lightdark: { name: '빛과 어둠', mult: 4.0, desc: '빛 + 어둠: 반반 확률로 대성공 또는 괴식' },
    weird: { name: '괴식', mult: 0.3, desc: '나쁜 짝 2쌍 이상 (오크는 오히려 좋아함)' },
  };

  // 손님 종족. likes: 카테고리/맛/원소 선호 가중치
  const SPECIES = [
    { id: 'human', name: '평민', w: 40, wealth: 0.85, patience: 1.0, likes: {},
      skin: ['#f2c9a0', '#e0a878', '#c68a5a'], hair: ['#4a2a1a', '#8a5a2a', '#2a1a14', '#c08a3a'], cloth: ['#5a8ac6', '#a85a3a', '#6a9a4a', '#c6a03a'] },
    { id: 'adventurer', name: '모험가', w: 25, wealth: 1.0, patience: 0.9, likes: { meat: 0.7, spicy: 0.4 },
      skin: ['#f2c9a0', '#d8a070'], hair: ['#6a3a1a', '#2a1a14'], cloth: ['#7a5a3a', '#4a6a4a', '#8a3a3a'] },
    { id: 'elf', name: '엘프', w: 10, wealth: 1.2, patience: 1.1, likes: { veg: 0.6, fruit: 0.8, light: 0.3 }, refuse: ['meat'],
      skin: ['#f8e0c8', '#f0d0b0'], hair: ['#f0e08a', '#d8f0c0', '#e8e8f0'], cloth: ['#4a9a6a', '#6ab0a0', '#e8e0b0'] },
    { id: 'dwarf', name: '드워프', w: 10, wealth: 1.1, patience: 0.8, likes: { meat: 0.9, umami: 0.4 },
      skin: ['#e8b090', '#d09070'], hair: ['#c0602a', '#8a4a1a', '#e0e0d0'], cloth: ['#6a6a8a', '#8a5a3a'] },
    { id: 'orc', name: '오크', w: 8, wealth: 0.9, patience: 0.7, likes: { meat: 0.6 }, loveWeird: true,
      skin: ['#7aa84a', '#6a9a5a'], hair: ['#1a1a14', '#3a2a1a'], cloth: ['#6a4a2a', '#4a4a4a'] },
    { id: 'noble', name: '귀족', w: 7, wealth: 1.8, patience: 1.2, likes: { rare: 0.9 }, snob: true,
      skin: ['#f8e0c8', '#f2c9a0'], hair: ['#f0d070', '#2a1a14', '#a04a2a'], cloth: ['#7a3aa0', '#a02a4a', '#2a4a9a'] },
  ];

  // 특수 손님 (이벤트로 등장)
  const SPECIALS = {
    critic: { name: '수상한 마법사', realName: '미식 마도사', wealth: 1.4, patience: 1.0, skin: '#f2c9a0', hair: '#e0e0e0', cloth: '#4a3a8a' },
    goblin: { name: '황금 고블린', wealth: 1.0, patience: 1.2, skin: '#e8c040', hair: '#8a6a1a', cloth: '#a0602a', tip: 5 },
  };

  // 주간 보스 손님 (Balatro 보스 블라인드처럼 하루 전체 규칙이 바뀐다)
  const BOSSES = [
    { id: 'king', name: '미각을 잃은 왕', rule: '오늘은 족보 배율이 무시되고, 조리 등급 효과가 2배가 됩니다.', mods: { noCombos: true, cookPow: 2 }, pay: 6,
      skin: '#f2c9a0', hair: '#e0e0e0', cloth: '#b02a2a' },
    { id: 'princess', name: '편식 공주', rule: '오늘은 아무도 채소가 든 요리를 주문하지 않습니다.', mods: { noVeg: true }, pay: 6,
      skin: '#f8e0c8', hair: '#f0a0c0', cloth: '#f080b0' },
    { id: 'witch', name: '시간의 마녀', rule: '오늘은 모든 손님의 인내심이 40% 줄어듭니다.', mods: { patience: 0.6 }, pay: 6,
      skin: '#e0d0e8', hair: '#3a1a4a', cloth: '#2a1a3a' },
    { id: 'troll', name: '대식가 트롤', rule: '트롤은 3인분을 주문합니다. 재료 3배, 값은 4배.', mods: { troll: true }, pay: 4,
      skin: '#8a9a8a', hair: '#4a5a4a', cloth: '#6a5a3a' },
  ];

  // 셰프의 비기 (Balatro 조커형 유물). 슬롯 5칸
  const RELICS = [
    { id: 'ladle', name: '할머니의 국자', cost: 120, desc: '끓이기가 들어간 요리 +30G (배율 전에 더함)' },
    { id: 'greedplate', name: '탐욕의 금접시', cost: 200, desc: '손님 수 ×0.8, 모든 판매 ×1.8' },
    { id: 'phoenix', name: '불사조 깃털', cost: 150, desc: '하루 첫 MISS를 GOOD으로 바꿔 줌' },
    { id: 'apron', name: '광신도의 앞치마', cost: 180, desc: '같은 요리를 연달아 팔면 판매가 +5%씩 누적' },
    { id: 'dice', name: '도박사의 주사위', cost: 160, desc: '판매할 때마다 ×0.5 ~ ×3.0 무작위' },
    { id: 'mithril', name: '미스릴 식칼', cost: 140, desc: '썰기·반죽 판정 범위 +40%' },
    { id: 'flint', name: '정령의 부싯돌', cost: 140, desc: '굽기·끓이기·튀기기 판정 범위 +35%' },
    { id: 'lute', name: '음유시인의 류트', cost: 130, desc: '손님 수 ×1.15' },
    { id: 'register', name: '황금 계산대', cost: 170, desc: '판매마다 보유 비기 1개당 +4G' },
    { id: 'hourglass', name: '모래시계', cost: 150, desc: '손님 인내심 +30%' },
    { id: 'scale', name: '연금술사의 저울', cost: 160, desc: '시장 가격 -15%' },
    { id: 'drum', name: '피버의 북', cost: 190, desc: '피버 게이지가 3칸이면 가득 참 (원래 5칸)' },
    { id: 'clover', name: '네잎 클로버', cost: 210, desc: '황금 변이 확률 ×3, 빛과 어둠 성공 확률 70%' },
    { id: 'orcseal', name: '오크 족장의 인장', cost: 150, desc: '괴식이 누구에게나 ×2 (오크는 ×3)' },
  ];

  const MARKETING = [
    { id: 'none', name: '홍보 안 함', cost: 0, desc: '오늘은 입소문에 맡긴다.', mult: 1.0 },
    { id: 'flyer', name: '전단지 돌리기', cost: 30, desc: '손님 ×1.1, 평민이 더 많이 온다.', mult: 1.1, boost: { human: 1.6 } },
    { id: 'guild', name: '모험가 길드 게시판', cost: 60, desc: '손님 ×1.15, 모험가·드워프가 더 많이 온다.', mult: 1.15, boost: { adventurer: 2, dwarf: 1.6 } },
    { id: 'bard', name: '음유시인 공연', cost: 90, desc: '손님 ×1.3, 종족 고루.', mult: 1.3 },
    { id: 'tasting', name: '귀족 시식회', cost: 150, desc: '귀족 ×3. 귀족 평균 만족 4점 이상이면 평판 +0.2, 아니면 -0.2.', mult: 1.05, boost: { noble: 3 } },
  ];

  const UPGRADES = [
    { id: 'seats1', name: '테이블 추가', cost: 300, desc: '좌석 4 → 6' },
    { id: 'seats2', name: '창가 테라스', cost: 800, desc: '좌석 6 → 8', req: 'seats1' },
    { id: 'fridge', name: '마법 냉장고', cost: 400, desc: '재료 신선도가 절반 속도로 줄어든다' },
    { id: 'stove', name: '정령 화덕', cost: 350, desc: '모든 조리 판정 범위 +20%' },
    { id: 'menu5', name: '메뉴판 확장', cost: 250, desc: '메뉴 4칸 → 5칸' },
    { id: 'staff', name: '고블린 알바 고용', cost: 150, desc: '숙련도 ★3 이상 요리를 대신 만든다 (GOOD 등급). 일급 25G' },
  ];

  // 밤에 굴리는 다음 날 이벤트. type: good / bad / neutral / choice
  const EVENTS = [
    { id: 'merchant', type: 'good', w: 10, title: '떠돌이 상인 방문', text: '내일 특별 매대에 희귀 이상 재료 하나가 반값으로 더 나온다.' },
    { id: 'festival', type: 'good', w: 8, title: '마을 수확제', text: '내일 손님 ×1.4' },
    { id: 'krakenflood', type: 'good', w: 7, title: '크라켄 대량 출몰', text: '해산물 시세 -50% (2일)', priceCat: { sea: 0.5 }, days: 2 },
    { id: 'meteor', type: 'good', w: 6, title: '유성우', text: '창고 앞에 별빛을 머금은 재료가 떨어졌다!' },
    { id: 'goblin', type: 'good', w: 6, title: '황금 고블린 목격담', text: '내일 팁을 마구 뿌리는 황금 고블린이 온다는 소문.' },
    { id: 'critic', type: 'neutral', w: 6, title: '미식 마도사 출몰 소문', text: '변장한 미식 마도사가 내일 온다. 만족시키면 사흘간 대박, 실망시키면…' },
    { id: 'slimeraid', type: 'bad', w: 7, title: '슬라임 습격', text: '밤사이 슬라임이 채소·과일 일부를 먹었다… 대신 슬라임 젤리 3개를 붙잡았다.' },
    { id: 'drought', type: 'bad', w: 6, title: '흉작', text: '채소·과일 시세 ×1.6 (3일)', priceCat: { veg: 1.6, fruit: 1.6 }, days: 3 },
    { id: 'rain', type: 'bad', w: 6, title: '장마', text: '내일 손님 ×0.75. 대신 끓인 요리는 ×1.3에 팔린다.' },
    { id: 'blockade', type: 'bad', w: 5, title: '마왕군 보급로 차단', text: '고기 시세 ×1.5 (3일)', priceCat: { meat: 1.5 }, days: 3 },
    { id: 'rival', type: 'bad', w: 6, title: '마왕 버거 할인 행사', text: '경쟁점 할인 때문에 내일 손님 ×0.8' },
    { id: 'suspicious', type: 'choice', w: 5, title: '수상한 상인', text: '"용의 눈물"이라는 병을 150G에 팔겠다고 한다. 진품이면 전설 재료가 들어 있다는데…' },
  ];

  // 주간 트렌드. test: 요리가 트렌드에 맞는지 판정 조건
  const TRENDS = [
    { id: 'spicy', name: '매운맛 열풍', test: { taste: 'spicy', min: 2 } },
    { id: 'sea', name: '해산물 붐', test: { cat: 'sea' } },
    { id: 'sweet', name: '디저트 열풍', test: { taste: 'sweet', min: 3 } },
    { id: 'meat', name: '고기 축제', test: { cat: 'meat' } },
    { id: 'veggie', name: '엘프 채식 주간', test: { noCat: 'meat' } },
    { id: 'soup', name: '뜨끈한 국물', test: { step: 'boil' } },
  ];
  // 요일별 트렌드 단계: 태동 → 유행 → 과열
  const TREND_PHASES = [
    { name: '태동', mult: 1.2 }, { name: '태동', mult: 1.2 },
    { name: '유행', mult: 1.5 }, { name: '유행', mult: 1.5 }, { name: '유행', mult: 1.5 },
    { name: '과열', mult: 1.25 }, { name: '과열', mult: 1.25 },
  ];

  const TITLES = [
    { id: 'firstday', name: '신장개업', desc: '첫 장사를 마쳤다' },
    { id: 'perfect10', name: '불꽃 손목', desc: '하루에 PERFECT 10회' },
    { id: 'fever', name: '피버 타임!', desc: '처음으로 피버 발동' },
    { id: 'discover1', name: '세계 최초', desc: '처음으로 레시피를 발견했다' },
    { id: 'discover5', name: '연구광', desc: '레시피 5개 발견' },
    { id: 'orc', name: '오크의 입맛을 사로잡은 자', desc: '오크에게 괴식을 팔았다' },
    { id: 'golden', name: '황금손', desc: '황금 변이 재료로 요리했다' },
    { id: 'loan1', name: '첫 상환', desc: '첫 주 빚을 갚았다' },
    { id: 'boss', name: '보스 격파', desc: '보스 손님을 만족시켰다' },
    { id: 'rich', name: '이세계 부자', desc: '소지금 3,000G 돌파' },
    { id: 'combo3', name: '족보 장인', desc: '한 접시에 족보 3개' },
    { id: 'critic', name: '미식 마도사의 인정', desc: '미식 마도사를 만족시켰다' },
    { id: 'debtfree', name: '빚 청산', desc: '길드 대출을 모두 갚았다' },
  ];

  // 주차별 상환금 (리썰 컴퍼니식으로 점점 오른다)
  // v0.1.1 [난이도 변경] 300/500/800/1200/1700 → 800/1500/2400/3600/5000
  //   근거: 자동 조리 8일 시뮬레이션에서 평균 실력(PERFECT 25%)도 300G 상환 후 1,417G가 남아 긴장감이 없었음.
  //   800G 상환 후에는 917G가 남고, 같은 방식으로는 2주차 1,500G를 못 갚는다 → 연구·홍보·확장이 필요.
  const LOAN_SCHEDULE = [800, 1500, 2400, 3600, 5000];

  const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

  // 밸런스 상수 (한곳에서 조정)
  const BAL = {
    startGold: 500,
    startRep: 2.5,
    baseVisitors: 8,
    // 설계 문서는 첫날 ×2.5였지만, 150초 장사에서는 손님이 너무 몰려 ×2.0으로 낮춤
    openingBuff: [2.0, 1.7, 1.4, 1.2],
    serviceSeconds: 150,      // 11:00 ~ 21:00 를 150초로 압축
    openHour: 11, closeHour: 21,
    basePatience: 30,         // 초
    queuePatience: 22,
    eatSeconds: 3.2,
    feverSeconds: 15, feverNeed: 5, feverMult: 2,   // v0.1.1: 20초 → 15초. 게이지는 PERFECT +1 / GOOD 유지 / MISS 초기화 (main.js onGrade)
    basicMargin: 1.3,         // 기본 제안가 = 원가 × 1.3
    seats: 4, menuSlots: 4, relicSlots: 5,
    marketSpecialSlots: 6,
    rerollBase: 10, rerollStep: 10,
    relicRerollBase: 15, relicRerollStep: 10,
    mutationChance: 0.02,
    eventChance: 0.7,
    staffWage: 25, staffCookSeconds: 7,
    masteryThresholds: [5, 15, 30, 50, 80],
    patentDays: 7, patentMult: 1.3,
    // v0.3.0
    tierUnlock: { 2: 2, 3: 3 },   // 2단계 연구 = 1단계 레시피 2개 발견, 3단계 연구 = 2단계 레시피 3개 발견
    stockBuffer: 1.1,             // 장보기 계획: 예상 손님 × 1.1 을 메뉴 수로 나눈 만큼 요리별로 준비
    startGift: [['potato', 10]],  // 개업 선물 (시작 메뉴 '구운 땅굴감자' 재료)
  };

  return {
    RARITY, CATS, ELEMENTS, TASTES, QUALITY_PRICE, QUALITY_SAT, QUALITY_WEIGHTS,
    INGREDIENTS, TECH, GRADES, RECIPES, RECIPE_GRADES, GOOD_PAIRS, BAD_PAIRS, COMBOS,
    SPECIES, SPECIALS, BOSSES, RELICS, MARKETING, UPGRADES, EVENTS, TRENDS, TREND_PHASES,
    TITLES, LOAN_SCHEDULE, WEEKDAYS, BAL,
  };
});
