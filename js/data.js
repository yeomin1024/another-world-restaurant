// VERSION: v0.9.0 — 2026-12-19 — 직접 서비스 상수(orderSeconds·payWait·payLateFav·carryMax·avatarSpeed·reach), 장사 240초·인내 40초 [난이도]
// v0.8.0 — 2026-12-19 — 파밍 한 번에 뽑기(슬롯 연출)·재료 스테이지 해금·뽑기 Lv 등급 상한, 조리법(TECH) 부활과 레시피별 조리법, 유행 1개 시작, 단서 가능 재료 우선·스테이지 최소 보장, 논레시피 개성(FLAIR)·아이템 (v0.7.0 — 파밍 하루 1회 뽑기(BAL.farm)·식료품 상점, 다단계 가게 확장(UPGRADES max/cost/rep), 평판 레벨 보상(REP_LEVELS), 일일·주간 의뢰(QUESTS), 손님 수·상환 재조정 · 플레이 테스트 밸런스: 구매 50% 지점 1.25(buyMid)·평판 문턱·상점 등급 해금 분산·팔로워 상한·의뢰 스케일·상환 800/2000/5000/15000/40000
// v0.6.0 — 2026-12-18 — 파밍 장소(밭·목장·바다)·등급 10~1·평판 레벨·손님 규모/호감도 확률·메뉴 시너지·음식 유형·논레시피·희귀 상점 데이터 (v0.5.1 — 강화 밸런스: 골드 공식 BAL.enhanceGold 상수화·완화, 성공 확률 후반 상향 (v0.5.0: 등급 10단계(재료·레시피), 재료 61종·레시피 70여 개, 유행 여러 개(재료 또는 맛 한 가지)·기간제, 숙련 강화 상수
// v0.4.0: 조리법·단계 삭제, 재료를 '구성 재료/맛내는 재료'로 나눔, 레시피 재구성(개수 제한 없음), 유행=재료+맛, 돌발 손님 데이터
// v0.3.0: 레시피를 1·2·3단계(재료 1·2·3개 + 조리법 같은 수)로 재구성, 단계 해금·장보기 여유분 추가
// v0.1.1: [난이도] 상환 일정 상향, 피버 15초로 단축 (자세한 근거는 CHANGELOG.md)
// v0.1.0: 게임 데이터(재료·레시피·족보·손님·유물·이벤트) 정의
// 이 파일은 데이터만 담는다. 계산 로직은 core.js, 화면은 main.js.
// 브라우저에서는 window.AWR_DATA, Node 테스트에서는 require('./data.js')로 읽는다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AWR_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 등급 10~1 (v0.6.0: '보통·희귀' 같은 이름을 없애고 숫자로 — 10등급이 가장 흔하고 1등급이 가장 귀하다. 내부 id 0~9는 그대로).
  // 등급(희귀도) 10단계 (v0.5.0). 재료의 등급이자, 레시피 등급(= 쓰는 재료 중 가장 높은 등급)의 기준이다.
  // 10~6등급(id 0~4)은 밭·목장·바다에서 뽑히고, 5~1등급(id 5~9)은 희귀 상점에 weight 비율로 등장. qty = 매대 수량 범위
  const RARITY = [
    { id: 0, name: '10등급', no: 10, color: '#8f8577', weight: 0, qty: [6, 12] },
    { id: 1, name: '9등급', no: 9, color: '#5aa23c', weight: 40, qty: [5, 9] },
    { id: 2, name: '8등급', no: 8, color: '#2f9a8a', weight: 28, qty: [4, 7] },
    { id: 3, name: '7등급', no: 7, color: '#2f6fd0', weight: 20, qty: [3, 6] },
    { id: 4, name: '6등급', no: 6, color: '#6a4fd0', weight: 14, qty: [2, 5] },
    { id: 5, name: '5등급', no: 5, color: '#9446cc', weight: 9, qty: [1, 3] },
    { id: 6, name: '4등급', no: 4, color: '#d0489a', weight: 5, qty: [1, 3] },
    { id: 7, name: '3등급', no: 3, color: '#e0801f', weight: 3, qty: [1, 2] },
    { id: 8, name: '2등급', no: 2, color: '#e0453a', weight: 1.5, qty: [1, 1] },
    { id: 9, name: '1등급', no: 1, color: '#c8a000', weight: 0.6, qty: [1, 1] },
  ];

  // v0.6.0 파밍 장소: 재료를 얻는 곳. 화면에는 종류(채소·고기…) 대신 이것만 표시한다 (cat은 손님 취향·이벤트용 내부 값)
  const PLACES = { farm: '밭', ranch: '목장', sea: '바다' };
  const CATS = { veg: '채소', fruit: '과일', meat: '고기', sea: '해산물', grain: '곡물', spice: '향신료', dairy: '유제품', special: '특수' };
  const ELEMENTS = { fire: '불', water: '물', wind: '바람', earth: '땅', light: '빛', dark: '어둠' };
  const TASTES = { sweet: '단맛', salty: '짠맛', sour: '신맛', bitter: '쓴맛', umami: '감칠맛', spicy: '매운맛' };

  // 품질 ★1~5: 구매가 배율과 만족도 배율
  const QUALITY_PRICE = [0, 0.8, 0.9, 1.0, 1.25, 1.6];
  const QUALITY_SAT = [0, 0.85, 1.0, 1.1, 1.25, 1.5];
  const QUALITY_WEIGHTS = [0, 10, 30, 35, 18, 7];

  // 재료. role: 생략하면 '구성 재료'(main), 'season'이면 '맛내는 재료'. 구성 재료는 맛(t)이 없는 것도 있다.
  //   spr = 스프라이트 템플릿 이름, pal = 팔레트, shelf = 신선도(일), t = 맛 수치
  const INGREDIENTS = [
    // 일반 (기본 식자재 코너에 항상 진열)
    { id: 'carrot', name: '만드라고라 당근', real: '당근', cat: 'veg', rar: 0, price: 8, el: 'earth', shelf: 4, t: { sweet: 1 }, spr: 'root',
      pal: { a: '#e8742a', b: '#b04e17', c: '#ffab5e', d: '#5cb83f', e: '#2f7a25', f: '#9be06a', k: '#3a2416' }, desc: '뽑을 때 비명을 지른다. 썰 때는 귀를 막을 것.' },
    { id: 'potato', name: '땅굴감자', real: '감자', cat: 'veg', rar: 0, price: 6, el: 'earth', shelf: 5, t: {}, spr: 'potato',
      pal: { a: '#c9a26b', b: '#94703f', c: '#e6c993' }, desc: '밤마다 창고를 굴러다닌다.' },
    { id: 'onion', name: '눈물양파', real: '양파', cat: 'veg', rar: 0, price: 6, el: 'water', shelf: 5, t: { sweet: 1, sour: 1 }, spr: 'onion',
      pal: { a: '#d9a3c9', b: '#a86a96', c: '#f3d2ea', d: '#6cbf4a', e: '#8a6a4a' }, desc: '썰면 마력 섞인 눈물이 흐른다.' },
    { id: 'flour', name: '들판밀 가루', real: '밀가루', cat: 'grain', rar: 0, price: 5, el: 'earth', shelf: 10, t: {}, spr: 'sack',
      pal: { a: '#e8d3a8', b: '#b89b68', c: '#f7ead0', d: '#d9b35a', w: '#ffffff' }, desc: '어디서나 구할 수 있는 기본 곡물.' },
    { id: 'boar', name: '돌진멧돼지 고기', real: '돼지고기', cat: 'meat', rar: 0, price: 14, el: 'fire', shelf: 2, t: { umami: 2, salty: 1 }, spr: 'steak',
      pal: { a: '#d0605a', b: '#963a36', c: '#ee8f86', w: '#f7e6dc' }, desc: '한 번 달리면 멈추지 않는 멧돼지의 살코기.' },
    { id: 'slime', name: '슬라임 젤리', real: '젤라틴', cat: 'special', rar: 0, price: 7, el: 'water', shelf: 6, t: {}, spr: 'slime',
      pal: { a: '#5fc6d9', b: '#2f8aa8', c: '#a9eef7', w: '#ffffff', k: '#1d3b4a' }, desc: '말랑말랑. 가끔 아직 살아 있다.' },
    { id: 'salt', name: '마나 소금', real: '소금', cat: 'spice', rar: 0, price: 4, el: 'light', shelf: 99, t: { salty: 2 }, spr: 'crystal',
      pal: { a: '#bcd8f5', b: '#7fa6d6', c: '#ffffff' }, desc: '마력이 결정이 된 소금. 상하지 않는다.' },
    { id: 'herb', name: '바람허브', real: '허브', cat: 'spice', rar: 0, price: 5, el: 'wind', shelf: 3, t: { bitter: 1 }, spr: 'leaf',
      pal: { d: '#6cc24a', e: '#3b8a2e', f: '#b4ec8a' }, desc: '바람이 불면 향이 멀리 퍼진다.' },
    { id: 'sugar', name: '달빛 설탕', real: '설탕', cat: 'spice', rar: 0, price: 4, el: 'light', shelf: 99, t: { sweet: 2 }, spr: 'crystal',
      pal: { a: '#fff1dc', b: '#d9c19a', c: '#ffffff' }, desc: '달빛에 말려 만든 설탕. 단맛이 깔끔하다.' },
    { id: 'mustard', name: '화룡 겨자', real: '겨자', cat: 'spice', rar: 0, price: 6, el: 'fire', shelf: 12, t: { spicy: 2 }, spr: 'honey',
      pal: { a: '#e8c030', b: '#a88a10', c: '#fff090', d: '#f2d850', w: '#ffffff', g: '#c9a070', k: '#7a5a20' }, desc: '코끝이 찡하다. 용이 재채기할 때 나온다는 소문.' },
    { id: 'vinegar', name: '요정 식초', real: '식초', cat: 'spice', rar: 0, price: 5, el: 'water', shelf: 99, t: { sour: 2 }, spr: 'bottle',
      pal: { d: '#a0e0b0', w: '#f4fff0', g: '#c9c2b4', c: '#ffffff', k: '#7a5a3a' }, desc: '새콤한 향이 요정의 날갯짓처럼 퍼진다.' },
    // 고급
    { id: 'cockatrice', name: '코카트리스 닭다리', real: '닭고기', cat: 'meat', rar: 1, price: 24, el: 'wind', shelf: 2, t: { umami: 2 }, spr: 'drumstick',
      pal: { a: '#e0a15a', b: '#a86c2e', c: '#f5c98a', w: '#f7f1e3' }, desc: '덜 익히면 먹은 사람이 잠깐 돌처럼 굳는다.' },
    { id: 'salmon', name: '무지개 연어', real: '연어', cat: 'sea', rar: 2, price: 28, el: 'water', shelf: 2, t: { umami: 2, sweet: 1 }, spr: 'fish',
      pal: { a: '#f08a7a', b: '#b85a6a', c: '#ffd0a0', d: '#7ab8f0', k: '#2a1a1a' }, desc: '비늘에 일곱 빛깔이 돈다.' },
    { id: 'pepper', name: '불도마뱀 고추', real: '고추', cat: 'spice', rar: 2, price: 18, el: 'fire', shelf: 6, t: { spicy: 3 }, spr: 'pepper',
      pal: { a: '#e0342a', b: '#9e1f1a', c: '#ff7a5a', d: '#5cb83f', e: '#2f7a25' }, desc: '만지면 손끝이 뜨겁다.' },
    { id: 'apple', name: '황혼사과', real: '사과', cat: 'fruit', rar: 1, price: 20, el: 'light', shelf: 5, t: { sweet: 2, sour: 1 }, spr: 'round',
      pal: { a: '#e8603a', b: '#a83a2a', c: '#ffb07a', d: '#5cb83f', e: '#6a4a2a' }, desc: '해 질 녘에 가장 달다.' },
    { id: 'milk', name: '바이콘 우유', real: '우유', cat: 'dairy', rar: 1, price: 18, el: 'light', shelf: 3, t: { sweet: 1, umami: 1 }, spr: 'bottle',
      pal: { d: '#7a9ee0', w: '#fbf7ee', g: '#c9c2b4', c: '#ffffff', k: '#7a5a3a' }, desc: '뿔이 둘 달린 말의 우유. 아주 진하다.' },
    { id: 'mushroom', name: '발광버섯', real: '버섯', cat: 'veg', rar: 1, price: 22, el: 'dark', shelf: 4, t: { umami: 2 }, spr: 'mushroom',
      pal: { a: '#7a5ad9', b: '#4a3a9a', c: '#b9a3ff', w: '#e9fff0', d: '#efe6d0', e: '#b8aa8a', f: '#ffffff' }, desc: '어두운 곳에서 은은하게 빛난다.' },
    // 희귀
    { id: 'strawberry', name: '요정딸기', real: '딸기', cat: 'fruit', rar: 3, price: 48, el: 'wind', shelf: 2, t: { sweet: 3, sour: 1 }, spr: 'berry',
      pal: { a: '#f0507a', b: '#b02a52', c: '#ff9ab4', d: '#5cb83f', e: '#2f7a25', f: '#9be06a', w: '#fff2a0' }, desc: '요정이 한 알씩 키운다. 씨앗이 반짝인다.' },
    { id: 'minotaur', name: '미노타우로스 우둔', real: '소고기', cat: 'meat', rar: 4, price: 60, el: 'earth', shelf: 3, t: { umami: 3, salty: 1 }, spr: 'steak',
      pal: { a: '#b8343a', b: '#7a1f26', c: '#e0686a', w: '#f5e1d6' }, desc: '미궁 깊은 곳에서 온 최상급 소고기.' },
    { id: 'clam', name: '세이렌 조개', real: '조개', cat: 'sea', rar: 3, price: 52, el: 'water', shelf: 2, t: { salty: 2, umami: 2 }, spr: 'clam',
      pal: { a: '#f2c6a8', b: '#c08a6a', c: '#fff0e0', w: '#f8f4ff' }, desc: '귀에 대면 노랫소리가 들린다.' },
    { id: 'truffle', name: '그림자 송로', real: '송로버섯', cat: 'veg', rar: 4, price: 65, el: 'dark', shelf: 4, t: { umami: 3, bitter: 1 }, spr: 'truffle',
      pal: { a: '#5a4a5e', b: '#2e2232', c: '#8a7a9a' }, desc: '그림자 속에서만 자란다.' },
    // 영웅
    { id: 'kraken', name: '크라켄 다리', real: '문어', cat: 'sea', rar: 5, price: 110, el: 'water', shelf: 2, t: { umami: 3, salty: 1 }, spr: 'tentacle',
      pal: { a: '#c0508a', b: '#82305e', c: '#f08ac0', w: '#ffd6ea' }, desc: '다리 하나가 어른 키만 하다.' },
    { id: 'honey', name: '천공벌꿀', real: '꿀', cat: 'spice', rar: 5, price: 95, el: 'light', shelf: 30, t: { sweet: 4 }, spr: 'honey',
      pal: { a: '#f2b632', b: '#b87a12', c: '#ffe08a', d: '#fff3c4', w: '#ffffff', g: '#c9a070', k: '#7a5230' }, desc: '구름 위 벌집에서 딴 꿀.' },
    // 전설
    { id: 'ygg', name: '세계수 밀', real: '밀', cat: 'grain', rar: 7, price: 240, el: 'light', shelf: 20, t: { sweet: 1, umami: 1 }, spr: 'wheat',
      pal: { d: '#f2c94c', e: '#b8892a', f: '#fff0a0' }, desc: '세계수 가지에서 떨어진 황금 이삭.' },
    // 신화
    { id: 'dragonegg', name: '용알', real: '달걀', cat: 'special', rar: 9, price: 520, el: 'fire', shelf: 7, t: { umami: 4, sweet: 1 }, spr: 'egg',
      pal: { a: '#e0583a', b: '#9a2f1f', c: '#ffa07a', d: '#f2c94c' }, desc: '아직 따뜻하다. 어미가 찾으러 올지도 모른다.' },
    // ── v0.5.0 추가 재료 (등급 0~9) ──
    { id: 'corn', name: '번개옥수수', real: '옥수수', cat: 'veg', rar: 0, price: 6, el: 'wind', shelf: 4, t: { sweet: 1 }, spr: 'wheat',
      pal: { d: '#f2d23c', e: '#b89a1a', f: '#fff0a0' }, desc: '튀기면 번쩍 하고 터진다.' },
    { id: 'rice', name: '구름쌀', real: '쌀', cat: 'grain', rar: 0, price: 5, el: 'wind', shelf: 20, t: {}, spr: 'sack',
      pal: { a: '#f4f0e4', b: '#c8c0a8', c: '#ffffff', d: '#d9b35a', w: '#ffffff' }, desc: '구름 위 논에서 자란 폭신한 쌀.' },
    { id: 'egg', name: '풀닭 달걀', real: '달걀', cat: 'special', rar: 0, price: 8, el: 'wind', shelf: 7, t: { umami: 1 }, spr: 'egg',
      pal: { a: '#f6ead0', b: '#c9b48a', c: '#fff8e8', d: '#e8c870' }, desc: '매일 아침 한 알씩 낳는 성실한 풀닭.' },
    { id: 'cabbage', name: '구르는 양배추', real: '양배추', cat: 'veg', rar: 0, price: 5, el: 'earth', shelf: 5, t: {}, spr: 'onion',
      pal: { a: '#9ad870', b: '#5a9a3a', c: '#d4f4b0', d: '#6cc24a', e: '#3b8a2e' }, desc: '혼자 데굴데굴 굴러 시장에 온다.' },
    { id: 'pumpkin', name: '유령호박', real: '호박', cat: 'veg', rar: 1, price: 14, el: 'dark', shelf: 6, t: { sweet: 1 }, spr: 'round',
      pal: { a: '#e8883a', b: '#a85a1a', c: '#ffc080', d: '#5cb83f', e: '#6a4a2a' }, desc: '밤에 속삭이는 소리가 난다.' },
    { id: 'shrimp', name: '모래새우', real: '새우', cat: 'sea', rar: 1, price: 16, el: 'earth', shelf: 2, t: { umami: 1, salty: 1 }, spr: 'fish',
      pal: { a: '#f0a070', b: '#b86a4a', c: '#ffd0a8', d: '#e0745a', k: '#2a1a1a' }, desc: '사막 모래 속을 헤엄친다.' },
    { id: 'goatcheese', name: '산양 치즈', real: '치즈', cat: 'dairy', rar: 1, price: 17, el: 'earth', shelf: 8, t: { umami: 2, salty: 1 }, spr: 'potato',
      pal: { a: '#f2d878', b: '#b8982a', c: '#fff0a8' }, desc: '절벽 산양의 젖으로 숙성했다.' },
    { id: 'soy', name: '도깨비 간장', real: '간장', cat: 'spice', rar: 1, price: 12, el: 'dark', shelf: 99, t: { salty: 1, umami: 1 }, spr: 'bottle',
      pal: { d: '#4a2a1a', w: '#f0e0c8', g: '#c9c2b4', c: '#8a5a3a', k: '#3a2416' }, desc: '도깨비가 백 년 묵혀 만든 간장.' },
    { id: 'garlic', name: '흡혈 마늘', real: '마늘', cat: 'spice', rar: 1, price: 12, el: 'dark', shelf: 10, t: { umami: 1, spicy: 1 }, spr: 'onion',
      pal: { a: '#f4eede', b: '#c8bca0', c: '#ffffff', d: '#9ac870', e: '#8a7a5a' }, desc: '먹으면 송곳니가 근질근질하다.' },
    { id: 'lamb', name: '구름양 고기', real: '양고기', cat: 'meat', rar: 2, price: 32, el: 'wind', shelf: 2, t: { umami: 2, sweet: 1 }, spr: 'steak',
      pal: { a: '#e08a7a', b: '#a85a50', c: '#f4b8a8', w: '#fbefe6' }, desc: '푹신한 구름을 먹고 자란 양.' },
    { id: 'eel', name: '번개 장어', real: '장어', cat: 'sea', rar: 2, price: 34, el: 'wind', shelf: 2, t: { umami: 2, sweet: 1 }, spr: 'fish',
      pal: { a: '#6a8ab0', b: '#3a5a80', c: '#a8c8e8', d: '#f2d870', k: '#1a1a2a' }, desc: '잡을 때 찌릿하다.' },
    { id: 'peach', name: '달빛 복숭아', real: '복숭아', cat: 'fruit', rar: 2, price: 30, el: 'light', shelf: 4, t: { sweet: 2 }, spr: 'round',
      pal: { a: '#f8b0a0', b: '#c87a70', c: '#ffe0d0', d: '#7ac24a', e: '#6a4a2a' }, desc: '달빛을 받아야 익는다.' },
    { id: 'butter', name: '천둥소 버터', real: '버터', cat: 'dairy', rar: 2, price: 30, el: 'wind', shelf: 6, t: { umami: 1, sweet: 1 }, spr: 'honey',
      pal: { a: '#f8e070', b: '#c0a028', c: '#fff4a8', d: '#fbe888', w: '#ffffff', g: '#c9a070', k: '#7a5a30' }, desc: '천둥이 칠 때 가장 잘 휘저어진다.' },
    { id: 'ginger', name: '불씨 생강', real: '생강', cat: 'spice', rar: 2, price: 26, el: 'fire', shelf: 12, t: { spicy: 2 }, spr: 'root',
      pal: { a: '#e8c070', b: '#a88a3a', c: '#fff0b0', d: '#8ac24a', e: '#4a8a2a', f: '#b4ec8a', k: '#3a2416' }, desc: '뿌리에서 작은 불씨가 튄다.' },
    { id: 'crab', name: '갑옷게', real: '게', cat: 'sea', rar: 3, price: 55, el: 'earth', shelf: 2, t: { umami: 2, salty: 1 }, spr: 'clam',
      pal: { a: '#e0583a', b: '#9a2f1f', c: '#ffa07a', w: '#fff0e0' }, desc: '등딱지가 기사 갑옷 같다.' },
    { id: 'venison', name: '달사슴 등심', real: '사슴고기', cat: 'meat', rar: 3, price: 58, el: 'light', shelf: 3, t: { umami: 3 }, spr: 'steak',
      pal: { a: '#a8503a', b: '#6a2a1a', c: '#d08a6a', w: '#f0ddd0' }, desc: '달 뜬 밤에만 숲을 걷는 사슴.' },
    { id: 'grape', name: '노을 포도', real: '포도', cat: 'fruit', rar: 3, price: 50, el: 'dark', shelf: 3, t: { sweet: 2, sour: 1 }, spr: 'berry',
      pal: { a: '#7a4ab0', b: '#4a2a80', c: '#b89ae0', d: '#5cb83f', e: '#2f7a25', f: '#9be06a', w: '#e0d0ff' }, desc: '노을빛이 알알이 박혔다.' },
    { id: 'wine', name: '달그림자 와인', real: '와인', cat: 'spice', rar: 3, price: 48, el: 'dark', shelf: 99, t: { sour: 2, bitter: 1 }, spr: 'bottle',
      pal: { d: '#7a1a3a', w: '#f4e8f0', g: '#c9c2b4', c: '#c04a6a', k: '#3a1a2a' }, desc: '달그림자 속에서 오래 잠들어 있었다.' },
    { id: 'wyvern', name: '와이번 날개', real: '와이번 고기', cat: 'meat', rar: 4, price: 90, el: 'wind', shelf: 3, t: { umami: 3, spicy: 1 }, spr: 'drumstick',
      pal: { a: '#6a9a4a', b: '#3a6a2a', c: '#a8d080', w: '#e8f0d8' }, desc: '쫄깃한 날개살에 은은한 매운 향.' },
    { id: 'mango', name: '태양 망고', real: '망고', cat: 'fruit', rar: 4, price: 85, el: 'fire', shelf: 4, t: { sweet: 3 }, spr: 'round',
      pal: { a: '#f8a830', b: '#c07010', c: '#ffd880', d: '#5cb83f', e: '#6a4a2a' }, desc: '한 입 먹으면 한낮 같다.' },
    { id: 'saffron', name: '사프란', real: '사프란', cat: 'spice', rar: 4, price: 80, el: 'light', shelf: 40, t: { bitter: 2, sweet: 1 }, spr: 'leaf',
      pal: { d: '#e86a2a', e: '#a83a1a', f: '#ffb070' }, desc: '금보다 비싼 붉은 꽃술.' },
    { id: 'unicorn', name: '유니콘 안심', real: '유니콘 고기', cat: 'meat', rar: 5, price: 140, el: 'light', shelf: 2, t: { umami: 3, sweet: 1 }, spr: 'steak',
      pal: { a: '#f8d0e0', b: '#c090a8', c: '#ffeef6', w: '#ffffff' }, desc: '순백의 살결. 먹어도 되는지는 아무도 모른다.' },
    { id: 'caviar', name: '심해 캐비어', real: '캐비어', cat: 'sea', rar: 5, price: 150, el: 'water', shelf: 6, t: { umami: 3, salty: 2 }, spr: 'truffle',
      pal: { a: '#2a3a4a', b: '#0e1a26', c: '#5a7a9a' }, desc: '심해 어둠 속에서 반짝이는 알.' },
    { id: 'phoenixchili', name: '불사조 고추', real: '불사조 고추', cat: 'spice', rar: 5, price: 130, el: 'fire', shelf: 8, t: { spicy: 4 }, spr: 'pepper',
      pal: { a: '#ff5a1a', b: '#c0300a', c: '#ffb04a', d: '#f2c94c', e: '#c9902a' }, desc: '먹으면 재가 되었다가 다시 태어나는 맛.' },
    { id: 'starfruit', name: '별조각 과일', real: '별과일', cat: 'fruit', rar: 6, price: 180, el: 'light', shelf: 3, t: { sweet: 3, sour: 1 }, spr: 'round',
      pal: { a: '#f8e060', b: '#c0a020', c: '#fff8b0', d: '#8ad0f0', e: '#3a8ab0' }, desc: '떨어진 별 조각이 열매로 굳었다.' },
    { id: 'griffin', name: '그리핀 허벅지', real: '그리핀 고기', cat: 'meat', rar: 6, price: 190, el: 'wind', shelf: 2, t: { umami: 4 }, spr: 'drumstick',
      pal: { a: '#d8a050', b: '#9a6a2a', c: '#f5d090', w: '#f7f1e3' }, desc: '하늘을 지배하는 근육의 맛.' },
    { id: 'moonsalt', name: '월광 소금', real: '월광 소금', cat: 'spice', rar: 6, price: 170, el: 'light', shelf: 99, t: { salty: 3, sweet: 1 }, spr: 'crystal',
      pal: { a: '#d8e0ff', b: '#9aa8e0', c: '#ffffff' }, desc: '달빛이 바다에 녹아 결정이 되었다.' },
    { id: 'ambrosia', name: '암브로시아', real: '암브로시아', cat: 'fruit', rar: 7, price: 300, el: 'light', shelf: 10, t: { sweet: 4, umami: 1 }, spr: 'berry',
      pal: { a: '#ffe08a', b: '#c9a02a', c: '#fff8d0', d: '#f2c94c', e: '#c9902a', f: '#fff0a0', w: '#ffffff' }, desc: '신들이 먹던 과일. 한 입에 하루가 달콤하다.' },
    { id: 'leviathan', name: '리바이어던 뱃살', real: '리바이어던 고기', cat: 'sea', rar: 7, price: 330, el: 'water', shelf: 2, t: { umami: 4, sweet: 1 }, spr: 'tentacle',
      pal: { a: '#3a6ab0', b: '#1a3a80', c: '#7aa8e8', w: '#d0e4ff' }, desc: '바다 전체를 먹여 살리는 거대한 뱃살.' },
    { id: 'dragonheart', name: '용심장', real: '용 고기', cat: 'meat', rar: 8, price: 520, el: 'fire', shelf: 4, t: { umami: 5, spicy: 1 }, spr: 'steak',
      pal: { a: '#c01a2a', b: '#7a0a14', c: '#f05a6a', w: '#ffd0d6' }, desc: '아직 뛰고 있다.' },
    { id: 'stardew', name: '별이슬', real: '별이슬', cat: 'spice', rar: 8, price: 480, el: 'light', shelf: 30, t: { sweet: 3, sour: 2 }, spr: 'bottle',
      pal: { d: '#8ad0f0', w: '#f4fcff', g: '#c9c2b4', c: '#ffffff', k: '#3a6a8a' }, desc: '새벽 별빛이 맺힌 한 방울.' },
    { id: 'creationsalt', name: '창세의 소금', real: '창세의 소금', cat: 'spice', rar: 9, price: 900, el: 'light', shelf: 99, t: { salty: 4, umami: 2 }, spr: 'crystal',
      pal: { a: '#fff0c0', b: '#e0b860', c: '#ffffff' }, desc: '세상이 처음 간을 맞출 때 쓴 소금.' },
    { id: 'worldfruit', name: '세계수 열매', real: '세계수 열매', cat: 'fruit', rar: 9, price: 950, el: 'light', shelf: 7, t: { sweet: 4, sour: 2, umami: 2 }, spr: 'round',
      pal: { a: '#9ae870', b: '#4a9a3a', c: '#e0ffc0', d: '#f2c94c', e: '#6a4a2a' }, desc: '세계수가 천 년에 한 번 맺는 열매.' },
  ];

  // v0.8.0 조리법(TECH) 부활. 레시피 = 재료 + 조리법(1개 이상). 조리법마다 미니게임이 정해져 있어 같은 레시피는 늘 같은 게임을 한다.
  //   조리법이 여러 개면 미니게임을 모두 끝내야 요리가 나온다. lv(1~max)가 오르면 미니게임이 어려워지고(판정·속도·개수), 그 조리법을 쓰는 요리의 평균가가 오른다.
  //   game: rhythm 박자 / timing 바늘 멈추기(stops번) / hold 온도 유지 / sequence 룬 입력 / mash 연타
  //   base = 레벨 1 기준 값, perLv = 레벨이 1 오를 때마다 바뀌는 양. start = 처음부터 가진 조리법, price/rep = 상점 구입가·필요 평판 레벨
  const TECH = {
    chop: { name: '썰기', game: 'rhythm', verb: '썰어요', start: true, base: { notes: 4, speed: 1.0 }, perLv: { notes: 0.5, speed: 0.06 }, zoneLv: 0.06, desc: '다가오는 조각이 선에 닿을 때 누르는 박자 게임' },
    grill: { name: '굽기', game: 'timing', verb: '구워요', start: true, base: { speed: 1.3, perfect: 0.07, good: 0.22, stops: 1 }, perLv: { speed: 0.07 }, zoneLv: 0.07, desc: '움직이는 바늘을 금색 칸에서 멈추는 타이밍 게임' },
    boil: { name: '끓이기', game: 'timing', verb: '끓여요', start: true, base: { speed: 0.85, perfect: 0.09, good: 0.26, stops: 2 }, perLv: { speed: 0.05 }, zoneLv: 0.07, desc: '바늘을 두 번 연달아 멈추는 느긋한 타이밍 게임' },
    fry: { name: '튀기기', game: 'hold', verb: '튀겨요', price: 300, rep: 1, base: { band: 0.2, need: 1.3, limit: 5 }, perLv: { need: 0.08, limit: -0.15 }, zoneLv: 0.07, desc: '꾹 눌러 기름 온도를 금색 칸에 붙잡아 두는 게임' },
    knead: { name: '반죽', game: 'mash', verb: '반죽해요', price: 300, rep: 1, base: { taps: 14, time: 4.2 }, perLv: { taps: 3, time: -0.15 }, zoneLv: 0.05, desc: '제한 시간 안에 버튼을 빠르게 연타하는 게임' },
    infuse: { name: '마력 주입', game: 'sequence', verb: '마력을 불어넣어요', price: 900, rep: 3, base: { len: 4, time: 3.2 }, perLv: { len: 0.5, time: -0.2 }, zoneLv: 0.05, desc: '화살표 룬을 순서대로 입력하는 게임' },
  };
  const TECH_ORDER = ['grill', 'chop', 'boil', 'fry', 'knead', 'infuse'];
  // 조리법 강화: lv → lv+1 비용(골드)과 필요한 평판 레벨. 최고 레벨 TECH_MAX
  const TECH_MAX = 5;
  const TECH_UP = { cost: [150, 400, 900, 2000], rep: [1, 2, 4, 6] };
  // 레벨별 실제 미니게임 값 (순수 계산). zone = 레벨이 오를수록 좁아지는 판정 배율(최소 0.6)
  function techParams(id, lv) {
    const t = TECH[id], l = Math.max(1, lv || 1) - 1, p = Object.assign({}, t.base);
    Object.entries(t.perLv).forEach(([k, v]) => { p[k] = p[k] + v * l; });
    if (p.notes != null) p.notes = Math.round(p.notes);
    if (p.len != null) p.len = Math.round(p.len);
    if (p.taps != null) p.taps = Math.round(p.taps);
    p.zone = Math.max(0.6, 1 - t.zoneLv * l);
    p.game = t.game; p.name = t.name;
    return p;
  }

  // 조리 등급
  const GRADES = {
    P: { name: 'PERFECT', mult: 1.3 },
    G: { name: 'GOOD', mult: 1.0 },
    M: { name: 'MISS', mult: 0.6 },
  };

  // 레시피 (v0.4.0). 조리법도 단계도 없다.
  //   ings = 구성 재료(1개 이상, 개수 제한 없음) / seasons = 꼭 필요한 맛내는 재료(없을 수도 있음)
  //   avg = 시장 평균가, start = 처음부터 아는 레시피
  //   연구는 '구성 재료 묶음 + 맛내는 재료 묶음'이 정확히 같으면 그 레시피를 발견한다.
  //   레시피 재료를 모두 포함하되 다른 재료가 더 들어 있으면 '이상한 ○○' 변형 레시피로 등록된다 (core.research).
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
    // ── 구성 재료 하나로 ──
    { id: 'bakedpotato', name: '구운 땅굴감자', ings: ['potato'], avg: 18, spr: 'bread', pal: P.potato, start: true },
    { id: 'boarsteak', name: '멧돼지 숯불구이', ings: ['boar'], avg: 36, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'carrotsoup', name: '만드라고라 수프', ings: ['carrot'], avg: 22, spr: 'bowl', pal: P.soupO, hidden: true },
    { id: 'oniontempura', name: '눈물양파 튀김', ings: ['onion'], avg: 18, spr: 'plate', pal: P.onion, hidden: true },
    { id: 'flatbread', name: '들판 납작빵', ings: ['flour'], avg: 15, spr: 'bread', pal: P.bread, hidden: true },
    { id: 'slimejelly', name: '탱글 슬라임 젤리', ings: ['slime'], avg: 20, spr: 'jelly', pal: P.jellyB, hidden: true },
    { id: 'chickenfry', name: '코카트리스 튀김', ings: ['cockatrice'], avg: 58, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'salmonsteak', name: '무지개 연어구이', ings: ['salmon'], avg: 66, spr: 'plate', pal: P.salmon, hidden: true },
    { id: 'mushgrill', name: '발광버섯 꼬치', ings: ['mushroom'], avg: 52, spr: 'skewer', pal: P.mush, hidden: true },
    { id: 'applecompote', name: '황혼사과 조림', ings: ['apple'], avg: 48, spr: 'bowl', pal: P.apple, hidden: true },
    { id: 'minoroast', name: '미노타우로스 로스트', ings: ['minotaur'], avg: 136, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'clamsoup', name: '세이렌 조개탕', ings: ['clam'], avg: 118, spr: 'bowl', pal: P.soupC, hidden: true },
    { id: 'fairyberry', name: '반짝 요정딸기', ings: ['strawberry'], avg: 110, spr: 'jelly', pal: P.jellyR, hidden: true },
    { id: 'krakengrill', name: '크라켄 숯불구이', ings: ['kraken'], avg: 245, spr: 'skewer', pal: P.kraken, hidden: true },
    // ── 구성 재료 하나 + 맛내는 재료 ──
    { id: 'sweetpotato', name: '달콤 감자 조림', ings: ['potato'], seasons: ['sugar'], avg: 24, spr: 'bread', pal: P.potato, hidden: true },
    { id: 'herbbread', name: '허브 들판빵', ings: ['flour'], seasons: ['herb'], avg: 32, spr: 'bread', pal: P.herbBread, hidden: true },
    { id: 'mustardboar', name: '겨자 멧돼지 구이', ings: ['boar'], seasons: ['mustard'], avg: 50, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'firestir', name: '불꽃 멧돼지 볶음', ings: ['boar'], seasons: ['pepper'], avg: 80, spr: 'plate', pal: P.fire, hidden: true },
    { id: 'spicychicken', name: '매콤 닭구이', ings: ['cockatrice'], seasons: ['mustard'], avg: 66, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'herbchicken', name: '바람허브 닭구이', ings: ['cockatrice'], seasons: ['herb'], avg: 74, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'salmonsalt', name: '무지개 연어 소금구이', ings: ['salmon'], seasons: ['salt'], avg: 80, spr: 'plate', pal: P.salmon, hidden: true },
    { id: 'salmonsour', name: '새콤 연어 마리네', ings: ['salmon'], seasons: ['vinegar'], avg: 72, spr: 'plate', pal: P.salmon, hidden: true },
    { id: 'sugarapple', name: '설탕 사과 졸임', ings: ['apple'], seasons: ['sugar'], avg: 55, spr: 'bowl', pal: P.apple, hidden: true },
    { id: 'honeychicken', name: '천공꿀 닭구이', ings: ['cockatrice'], seasons: ['honey'], avg: 270, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'krakenfire', name: '화염 크라켄', ings: ['kraken'], seasons: ['pepper'], avg: 290, spr: 'skewer', pal: P.kraken, hidden: true },
    // ── 구성 재료 둘 ──
    { id: 'stew', name: '멧돼지 감자 스튜', ings: ['boar', 'potato'], avg: 54, spr: 'bowl', pal: P.soupB, hidden: true },
    { id: 'carrotonion', name: '당근 양파 볶음', ings: ['carrot', 'onion'], avg: 40, spr: 'plate', pal: P.onion, hidden: true },
    { id: 'skewer', name: '코카트리스 꼬치', ings: ['cockatrice', 'onion'], avg: 76, spr: 'skewer', pal: P.skewer, hidden: true },
    { id: 'pudding', name: '슬라임 우유 푸딩', ings: ['slime', 'milk'], avg: 65, spr: 'jelly', pal: P.jellyW, hidden: true },
    { id: 'applepie', name: '황혼사과 파이', ings: ['apple', 'flour'], avg: 65, spr: 'pie', pal: P.pie, hidden: true },
    { id: 'mushsoup', name: '발광버섯 크림수프', ings: ['mushroom', 'milk'], avg: 98, spr: 'bowl', pal: P.soupW, hidden: true },
    { id: 'clamonion', name: '세이렌 조개 술찜', ings: ['clam', 'onion'], avg: 138, spr: 'bowl', pal: P.soupC, hidden: true },
    { id: 'berrycream', name: '요정딸기 크림', ings: ['strawberry', 'milk'], avg: 155, spr: 'jelly', pal: P.jellyR, hidden: true },
    { id: 'minosteak', name: '미궁 스테이크', ings: ['minotaur', 'truffle'], avg: 285, spr: 'plate', pal: P.meat, hidden: true },
    // ── 구성 재료 셋 이상 / 맛내는 재료 포함 ──
    { id: 'royalstew', name: '왕실 멧돼지 스튜', ings: ['boar', 'potato', 'carrot'], avg: 78, spr: 'bowl', pal: P.soupB, hidden: true },
    { id: 'surfturf', name: '바다와 대지 플래터', ings: ['boar', 'salmon', 'potato'], avg: 120, spr: 'plate', pal: P.salmon, hidden: true },
    { id: 'seafood', name: '세이렌 해물찜', ings: ['clam', 'salmon', 'onion'], avg: 205, spr: 'bowl', pal: P.soupC, hidden: true },
    { id: 'berrytart', name: '요정딸기 타르트', ings: ['strawberry', 'flour', 'milk'], seasons: ['sugar'], avg: 170, spr: 'pie', pal: P.tart, hidden: true },
    { id: 'krakenskewer', name: '화염 크라켄 꼬치', ings: ['kraken', 'onion'], seasons: ['pepper'], avg: 310, spr: 'skewer', pal: P.kraken, hidden: true },
    { id: 'yggbread', name: '세계수 황금빵', ings: ['ygg', 'milk'], seasons: ['honey'], avg: 790, spr: 'bread', pal: P.gold, hidden: true },
    { id: 'dragonomelet', name: '불사조 오믈렛', ings: ['dragonegg', 'milk'], seasons: ['salt'], avg: 1200, spr: 'omelet', pal: P.omelet, hidden: true },
    // ── v0.5.0 추가 레시피 (등급이 높을수록 귀한 재료) ──
    { id: 'cornsoup', name: '번개옥수수 수프', ings: ['corn'], avg: 18, spr: 'bowl', pal: P.soupO, hidden: true },
    { id: 'ricebowl', name: '구름쌀 주먹밥', ings: ['rice'], avg: 14, spr: 'bread', pal: P.bread, hidden: true },
    { id: 'friedegg', name: '풀닭 달걀말이', ings: ['egg'], avg: 20, spr: 'omelet', pal: P.omelet, hidden: true },
    { id: 'cabbageroll', name: '양배추 고기말이', ings: ['cabbage', 'boar'], avg: 44, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'eggrice', name: '달걀 볶음밥', ings: ['rice', 'egg'], avg: 36, spr: 'bowl', pal: P.soupB, hidden: true },
    { id: 'pumpkinsoup', name: '유령호박 수프', ings: ['pumpkin'], avg: 42, spr: 'bowl', pal: P.soupO, hidden: true },
    { id: 'shrimpfry', name: '모래새우 튀김', ings: ['shrimp'], avg: 48, spr: 'plate', pal: P.fries, hidden: true },
    { id: 'cheesepotato', name: '치즈 감자구이', ings: ['potato', 'goatcheese'], avg: 56, spr: 'bread', pal: P.potato, hidden: true },
    { id: 'soyboar', name: '간장 멧돼지 조림', ings: ['boar'], seasons: ['soy'], avg: 52, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'garlicchicken', name: '마늘 닭구이', ings: ['cockatrice'], seasons: ['garlic'], avg: 78, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'lambroast', name: '구름양 로스트', ings: ['lamb'], avg: 90, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'eelgrill', name: '번개 장어구이', ings: ['eel'], seasons: ['soy'], avg: 120, spr: 'plate', pal: P.salmon, hidden: true },
    { id: 'peachtart', name: '복숭아 타르트', ings: ['peach', 'flour'], seasons: ['sugar'], avg: 100, spr: 'pie', pal: P.tart, hidden: true },
    { id: 'butterbread', name: '버터 들판빵', ings: ['flour', 'butter'], avg: 62, spr: 'bread', pal: P.herbBread, hidden: true },
    { id: 'gingerlamb', name: '생강 양고기 구이', ings: ['lamb'], seasons: ['ginger'], avg: 118, spr: 'plate', pal: P.fire, hidden: true },
    { id: 'crabsoup', name: '갑옷게 양파탕', ings: ['crab', 'onion'], avg: 150, spr: 'bowl', pal: P.soupC, hidden: true },
    { id: 'venisonsteak', name: '달사슴 스테이크', ings: ['venison'], seasons: ['wine'], avg: 190, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'grapejelly', name: '노을 포도 젤리', ings: ['grape', 'slime'], seasons: ['sugar'], avg: 130, spr: 'jelly', pal: P.jellyR, hidden: true },
    { id: 'wineboar', name: '와인 멧돼지 찜', ings: ['boar', 'grape'], seasons: ['wine'], avg: 176, spr: 'bowl', pal: P.soupB, hidden: true },
    { id: 'wyvernwing', name: '와이번 날개 구이', ings: ['wyvern'], seasons: ['ginger'], avg: 230, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'mangopudding', name: '망고 푸딩', ings: ['mango', 'milk'], avg: 210, spr: 'jelly', pal: P.jellyW, hidden: true },
    { id: 'saffronrice', name: '사프란 해물밥', ings: ['rice', 'shrimp', 'crab'], seasons: ['saffron'], avg: 260, spr: 'bowl', pal: P.soupC, hidden: true },
    { id: 'unicornsteak', name: '유니콘 스테이크', ings: ['unicorn', 'truffle'], seasons: ['wine'], avg: 400, spr: 'plate', pal: P.meat, hidden: true },
    { id: 'caviartoast', name: '캐비어 토스트', ings: ['caviar', 'flour', 'butter'], avg: 380, spr: 'bread', pal: P.gold, hidden: true },
    { id: 'phoenixwings', name: '불사조 윙', ings: ['wyvern'], seasons: ['phoenixchili'], avg: 360, spr: 'plate', pal: P.fire, hidden: true },
    { id: 'starsalad', name: '별조각 샐러드', ings: ['starfruit', 'peach'], seasons: ['moonsalt'], avg: 470, spr: 'bowl', pal: P.soupG, hidden: true },
    { id: 'griffinroast', name: '그리핀 로스트', ings: ['griffin', 'pumpkin'], seasons: ['moonsalt'], avg: 520, spr: 'plate', pal: P.chicken, hidden: true },
    { id: 'ambrosiacake', name: '암브로시아 케이크', ings: ['ambrosia', 'flour', 'egg', 'butter'], seasons: ['sugar'], avg: 720, spr: 'pie', pal: P.tart, hidden: true },
    { id: 'leviathansashimi', name: '리바이어던 사시미', ings: ['leviathan'], seasons: ['soy'], avg: 760, spr: 'plate', pal: P.salmon, hidden: true },
    { id: 'dragonheartsteak', name: '용심장 스테이크', ings: ['dragonheart', 'minotaur'], seasons: ['stardew'], avg: 1500, spr: 'plate', pal: P.fire, hidden: true },
    { id: 'creationfeast', name: '창세의 만찬', ings: ['worldfruit', 'dragonegg', 'leviathan'], seasons: ['creationsalt'], avg: 2600, spr: 'plate', pal: P.gold, hidden: true },
  ];

  // 레시피 품질 (발견 시 판정, 10단계). 적정가 배율. (레시피 '등급'은 재료 등급에서 정해지며 core.recTier)
  const RECIPE_GRADES = [
    { id: 'F', mult: 0.8, w: 8 },
    { id: 'E', mult: 0.85, w: 12 },
    { id: 'D', mult: 0.9, w: 16 },
    { id: 'C', mult: 0.95, w: 18 },
    { id: 'B', mult: 1.0, w: 16 },
    { id: 'A', mult: 1.1, w: 12 },
    { id: 'S', mult: 1.25, w: 9 },
    { id: 'SS', mult: 1.4, w: 5 },
    { id: 'SSS', mult: 1.7, w: 3 },
    { id: 'EX', mult: 2.0, w: 1 },
  ];

  // 재료 궁합 (♥ 좋은 짝 / ✕ 나쁜 짝)
  const GOOD_PAIRS = [
    ['boar', 'potato'], ['salmon', 'salt'], ['cockatrice', 'herb'], ['apple', 'flour'], ['milk', 'slime'],
    ['pepper', 'boar'], ['mushroom', 'milk'], ['kraken', 'pepper'], ['strawberry', 'milk'], ['minotaur', 'truffle'],
    ['honey', 'cockatrice'], ['clam', 'onion'], ['ygg', 'honey'], ['dragonegg', 'milk'], ['carrot', 'onion'],
    ['lamb', 'ginger'], ['venison', 'wine'], ['egg', 'rice'], ['crab', 'onion'], ['potato', 'goatcheese'], ['eel', 'soy'], ['wyvern', 'phoenixchili'], ['unicorn', 'truffle'], ['flour', 'butter'], ['starfruit', 'peach'],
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
    luxury: { name: '고급 식탁', mult: 2.5, desc: '모든 재료가 6등급 이상' },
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

  // v0.4.0 돌발 손님: 평범한 손님 사이에 갑자기 끼어든다. 주차(=난이도)가 오를수록 종류가 늘고 자주 나온다.
  //   weekMin = 이 주차부터 등장, w = 등장 가중치, patience = 인내심 배율, wealth = 재력 배율
  //   rude: 진상 — 조리가 훌륭하지 않으면 값을 깎고 난리. thief: 먹튀 — 다 먹고 도망, 도망가는 걸 눌러 잡으면 값을 받는다.
  //   gourmet: 미식가 — 비싼 요리를 고르고, 이상한 재료를 간파한다. 완벽하게 만들면 극찬(×2.2).
  const SURPRISES = {
    rude: { name: '진상 손님', weekMin: 1, w: 4, patience: 0.55, wealth: 0.9, tag: '진상', desc: '인내심이 짧고, 조리가 훌륭하지 않으면 값을 깎아 달라며 난리를 칩니다. PERFECT에 가깝게 만들면 오히려 감동합니다.' },
    gourmet: { name: '미식가', weekMin: 2, w: 3, patience: 1.3, wealth: 1.7, tag: '미식가', desc: '비싼 요리를 고르고, 레시피에 없는 재료를 귀신같이 알아챕니다. 완벽하게 만들면 극찬(×2.2)합니다.' },
    thief: { name: '먹튀 손님', weekMin: 3, w: 3, patience: 1.0, wealth: 1.0, tag: '먹튀', desc: '다 먹고 값을 내지 않고 도망칩니다. 도망치는 순간 손님을 눌러 잡으면 값을 받습니다.' },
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
    { id: 'ladle', name: '할머니의 국자', cost: 120, desc: '재료가 3개 이상 든 푸짐한 요리 +30G (배율 전에 더함)' },
    { id: 'greedplate', name: '탐욕의 금접시', cost: 200, desc: '손님 수 ×0.8, 모든 판매 ×1.8' },
    { id: 'phoenix', name: '불사조 깃털', cost: 150, desc: '하루 첫 MISS를 GOOD으로 바꿔 줌' },
    { id: 'apron', name: '광신도의 앞치마', cost: 180, desc: '같은 요리를 연달아 팔면 판매가 +5%씩 누적' },
    { id: 'dice', name: '도박사의 주사위', cost: 160, desc: '판매할 때마다 ×0.5 ~ ×3.0 무작위' },
    { id: 'mithril', name: '미스릴 식칼', cost: 140, desc: '손질(박자) 미니게임 판정 범위 +40%' },
    { id: 'flint', name: '정령의 부싯돌', cost: 140, desc: '불 조절·온도 맞추기 판정 범위 +35%' },
    { id: 'lute', name: '음유시인의 류트', cost: 130, desc: '손님 수 ×1.15' },
    { id: 'register', name: '황금 계산대', cost: 170, desc: '판매마다 보유 비기 1개당 +4G' },
    { id: 'hourglass', name: '모래시계', cost: 150, desc: '손님 인내심 +30%' },
    { id: 'scale', name: '연금술사의 저울', cost: 160, desc: '시장 가격 -15%' },
    { id: 'drum', name: '피버의 북', cost: 190, desc: '피버 게이지가 3칸이면 가득 참 (원래 5칸)' },
    { id: 'clover', name: '네잎 클로버', cost: 210, desc: '황금 변이 확률 ×3, 빛과 어둠 성공 확률 70%' },
    { id: 'orcseal', name: '오크 족장의 인장', cost: 150, desc: '괴식이 누구에게나 ×2 (오크는 ×3)' },
    // v0.6.0 맛 추가 아이템: 모든 요리의 해당 맛 합계에 더해진다 (유행·족보·미식가·손님 취향 판정에 쓰임)
    { id: 'jarSpicy', name: '불도마뱀 향신 병', cost: 130, desc: '모든 요리에 매운맛 +1', taste: ['spicy', 1] },
    { id: 'jarSweet', name: '달빛 시럽 병', cost: 130, desc: '모든 요리에 단맛 +1', taste: ['sweet', 1] },
    { id: 'jarSalty', name: '마나 소금 병', cost: 130, desc: '모든 요리에 짠맛 +1', taste: ['salty', 1] },
    { id: 'jarSour', name: '요정 식초 병', cost: 130, desc: '모든 요리에 신맛 +1', taste: ['sour', 1] },
    { id: 'jarUmami', name: '도깨비 육수 병', cost: 160, desc: '모든 요리에 감칠맛 +2', taste: ['umami', 2] },
    // v0.8.0 논레시피 아이템: 즉흥 요리의 개성(대히트·무난·실패작)을 조절한다
    { id: 'improvhat', name: '즉흥 요리사의 모자', cost: 150, desc: '논레시피: 대히트 확률 +20%p, 실패작 확률 -15%p (만들 때·[개량]할 때)' },
    { id: 'nrbook', name: '비밀 요리 노트', cost: 140, desc: '논레시피 평균가 ×1.3 (공식 레시피처럼 비싸게 팔린다)' },
    { id: 'tastering', name: '시식가의 반지', cost: 120, desc: '논레시피가 실패작이 되면 한 번 더 굴린다. 논레시피 손님 반응 점수 +0.3' },
    // v0.6.0 손님 증가 아이템
    { id: 'bell', name: '입소문 종', cost: 140, desc: '손님 ×1.2 (인내심 -10%)' },
    { id: 'banner', name: '신장개업 깃발', cost: 120, desc: '매일 손님 +3명' },
    { id: 'lantern', name: '길잡이 등불', cost: 170, desc: '손님 ×1.1, 2인 이상 손님이 올 확률 ×1.5' },
  ];

  const MARKETING = [
    { id: 'none', name: '홍보 안 함', cost: 0, desc: '오늘은 입소문에 맡긴다.', mult: 1.0 },
    { id: 'flyer', name: '전단지 돌리기', cost: 30, desc: '손님 ×1.1, 평민이 더 많이 온다.', mult: 1.1, boost: { human: 1.6 } },
    { id: 'guild', name: '모험가 길드 게시판', cost: 60, desc: '손님 ×1.15, 모험가·드워프가 더 많이 온다.', mult: 1.15, boost: { adventurer: 2, dwarf: 1.6 } },
    { id: 'bard', name: '음유시인 공연', cost: 90, desc: '손님 ×1.3, 종족 고루.', mult: 1.3 },
    { id: 'tasting', name: '귀족 시식회', cost: 150, desc: '귀족 ×3. 귀족 평균 반응이 만족(4) 이상이면 호감도 +30, 아니면 -30.', mult: 1.05, boost: { noble: 3 } },
  ];

  // v0.7.0 가게 확장: 한 번 사고 끝나던 것을 여러 단계로. 레벨 n→n+1 비용 cost[n], 필요한 평판 레벨 rep[n]
  //   효과 계산은 core.upEffect / seatCount / menuSlotCount / staffSpec / farmSpec 에서 한다
  const UPGRADES = [
    { id: 'tables', name: '테이블', max: 4, cost: [300, 900, 2500, 6000], rep: [1, 3, 5, 7], desc: '좌석이 2석씩 늘어 손님을 더 받는다 (4 → 12석)' },
    { id: 'menu', name: '메뉴판', max: 4, cost: [250, 800, 2200, 5500], rep: [1, 3, 5, 7], desc: '메뉴 칸이 1칸씩 늘어난다 (4 → 8칸)' },
    { id: 'sign', name: '간판', max: 5, cost: [250, 800, 2200, 5500, 12000], rep: [1, 3, 5, 7, 9], desc: '눈에 띄어 매일 손님 +2명씩' },
    { id: 'decor', name: '인테리어', max: 5, cost: [400, 1200, 3000, 7000, 15000], rep: [2, 3, 5, 7, 9], desc: '아늑해져 손님 반응 점수 +0.1, 인내심 +6%씩' },
    { id: 'stove', name: '정령 화덕', max: 5, cost: [300, 900, 2200, 5000, 10000], rep: [1, 2, 4, 6, 8], desc: '조리 판정 범위 +8%씩' },
    { id: 'fridge', name: '마법 냉장고', max: 3, cost: [350, 1200, 4000], rep: [1, 4, 7], desc: '재료가 천천히 상한다 (하루 1 → 0.66 → 0.5 → 0.33)' },
    { id: 'staff', name: '고블린 알바', max: 4, cost: [200, 800, 2400, 6000], rep: [2, 4, 6, 8], desc: '알바가 주문을 대신 만든다. 레벨이 오를수록 더 많은 요리를 더 빨리, 가끔 PERFECT로' },
    { id: 'farm', name: '밭 개간', max: 4, cost: [250, 800, 2400, 6000], rep: [1, 3, 5, 7], desc: '밭 뽑기: 재료 묶음 +1, 수량 +20%, 더 높은 등급(최대 4등급까지)이 더 잘 나옴, 대박 확률 ↑ (3단계부터 하루 2번)' },
    { id: 'ranch', name: '목장 확장', max: 4, cost: [250, 800, 2400, 6000], rep: [1, 3, 5, 7], desc: '목장 뽑기: 재료 묶음 +1, 수량 +20%, 더 높은 등급(최대 4등급까지)이 더 잘 나옴, 대박 확률 ↑ (3단계부터 하루 2번)' },
    { id: 'sea', name: '어선 정비', max: 4, cost: [250, 800, 2400, 6000], rep: [1, 3, 5, 7], desc: '바다 뽑기: 재료 묶음 +1, 수량 +20%, 더 높은 등급(최대 4등급까지)이 더 잘 나옴, 대박 확률 ↑ (3단계부터 하루 2번)' },
  ];
  // 알바 레벨별 능력: 숙련 minMastery 이상 요리를, sec초 걸려 GOOD(확률 perfect로 PERFECT)로 만든다. wage = 하루 일급
  const STAFF = [null,
    { minMastery: 3, sec: 7, perfect: 0, wage: 25 },
    { minMastery: 2, sec: 5.5, perfect: 0.1, wage: 40 },
    { minMastery: 1, sec: 4.5, perfect: 0.2, wage: 60 },
    { minMastery: 0, sec: 3.5, perfect: 0.3, wage: 85 },
  ];

  // v0.7.0 평판 레벨 보상: 레벨에 처음 닿으면 골드를 받고, 상점 진열이 넓어진다 (shopRar = 식료품 상점에서 파는 최고 등급 id)
  //   가게 확장 단계도 평판 레벨이 필요하다 (UPGRADES.rep) → 레벨 업마다 새로 열리는 것이 생긴다
  const REP_LEVELS = [
    // v0.7.0 (밸런스) 상점 등급 해금을 몇 주에 걸쳐 나눔: 예전 안(Lv3에 7등급·Lv4에 6등급)은 3~6일째에 고급 레시피를 대량으로 팔 수 있어
    // 35일 자동 플레이에서 11일째 하루 매출 2.8만G까지 치솟았다. 높은 등급 재료는 그 전에도 파밍 뽑기로 조금씩 나온다
    { lv: 1, gold: 0, shopRar: 1 },
    { lv: 2, gold: 100, shopRar: 1 },
    { lv: 3, gold: 150, shopRar: 2 },
    { lv: 4, gold: 200, shopRar: 2, rare: true },
    { lv: 5, gold: 300, shopRar: 3 },
    { lv: 6, gold: 400, shopRar: 3 },
    { lv: 7, gold: 500, shopRar: 4 },
    { lv: 8, gold: 650, shopRar: 4 },
    { lv: 9, gold: 800, shopRar: 4 },
    { lv: 10, gold: 1000, shopRar: 4 },
  ];

  // v0.7.0 의뢰: 하루 2개(일일)·한 주 3개(주간). n = 주차별 목표치(1~5주차, 그 뒤는 5주차 값), ev = 진행이 오르는 사건
  //   type: 이 음식 유형을 팔 때만 / need: 이 유형의 레시피를 알아야 나온다
  const QUESTS = {
    daily: [
      // scale: 가게가 커져도 의뢰가 시시해지지 않게 목표를 키운다 → n = max(표의 값, 오늘 예상 손님 팀 수 × vis, 어제 매출 × rev)
      { id: 'serve', text: '요리 {n}그릇 팔기', ev: 'serve', n: [8, 12, 16, 20, 24], scale: { vis: 0.7 } },
      { id: 'perfect', text: 'PERFECT {n}번', ev: 'perfect', n: [4, 6, 8, 10, 12], scale: { vis: 0.35 } },
      { id: 'happy', text: '만족 이상 반응 {n}번', ev: 'happy', n: [5, 8, 11, 14, 17], scale: { vis: 0.45 } },
      { id: 'side', text: '사이드 {n}그릇 팔기', ev: 'serve', type: 'side', need: 'side', n: [3, 4, 5, 6, 8], scale: { vis: 0.15 } },
      { id: 'drink', text: '마실것 {n}잔 팔기', ev: 'serve', type: 'drink', need: 'drink', n: [3, 4, 5, 6, 8], scale: { vis: 0.15 } },
      { id: 'trend', text: '유행에 걸린 요리 {n}그릇 팔기', ev: 'trend', n: [3, 5, 7, 9, 11], scale: { vis: 0.2 } },
      { id: 'party', text: '2인 이상 손님 {n}팀 대접', ev: 'party', n: [1, 2, 2, 3, 3], scale: { vis: 0.12 } },
      { id: 'earn', text: '오늘 {n}G 벌기', ev: 'earn', n: [500, 900, 1400, 2000, 2800], scale: { rev: 1.0 } },
    ],
    weekly: [
      { id: 'discover', text: '새 레시피 {n}개 발견', ev: 'discover', n: [2, 3, 3, 4, 4] },
      { id: 'ecstatic', text: '매우 만족 {n}번', ev: 'ecstatic', n: [10, 18, 26, 34, 42], scale: { vis: 1.0 } },
      { id: 'enhance', text: '숙련 강화 성공 {n}번', ev: 'enhance', n: [2, 3, 4, 5, 6] },
      { id: 'wearn', text: '이번 주 {n}G 벌기', ev: 'earn', n: [3500, 7000, 11000, 16000, 22000], scale: { rev: 6 } },
      { id: 'wserve', text: '이번 주 {n}그릇 팔기', ev: 'serve', n: [60, 100, 140, 180, 220], scale: { vis: 4.5 } },
      { id: 'rare', text: '6등급 이상 재료가 든 요리 {n}그릇 팔기', ev: 'rare', n: [3, 8, 15, 22, 30], scale: { vis: 1.2 } },
      { id: 'jackpot', text: '파밍 뽑기 {n}번', ev: 'farm', n: [12, 15, 18, 20, 21] },
    ],
    // 보상: 일일 = 골드 max(gold + week × goldWeek, 어제 매출 × rev) + 호감도 fav / 주간 = 같은 식 + 5등급 이상 재료 1개
    // v0.7.0 플레이 테스트: 고정 보상(100~260G)은 2주차부터 하루 매출의 1~2%라 아무 의미가 없어서, 어제 매출에 비례하는 하한을 둠
    reward: { daily: { gold: 60, goldWeek: 40, fav: 4, rev: 0.06 }, weekly: { gold: 250, goldWeek: 200, fav: 15, rev: 0.3 } },
  };

  // 밤에 굴리는 다음 날 이벤트. type: good / bad / neutral / choice
  const EVENTS = [
    { id: 'merchant', type: 'good', w: 10, title: '떠돌이 상인 방문', text: '내일 희귀 상점에 5등급 이상 재료 하나가 반값으로 더 나온다. (희귀 상점이 아직 안 열렸어도 이 물건은 살 수 있다)' },
    { id: 'festival', type: 'good', w: 8, title: '마을 수확제', text: '내일 손님 ×1.4' },
    { id: 'krakenflood', type: 'good', w: 7, title: '크라켄 대량 출몰', text: '해산물 시세 -50% (2일)', priceCat: { sea: 0.5 }, days: 2 },
    { id: 'meteor', type: 'good', w: 6, title: '유성우', text: '창고 앞에 별빛을 머금은 재료가 떨어졌다!' },
    { id: 'goblin', type: 'good', w: 6, title: '황금 고블린 목격담', text: '내일 팁을 마구 뿌리는 황금 고블린이 온다는 소문.' },
    { id: 'critic', type: 'neutral', w: 6, title: '미식 마도사 출몰 소문', text: '변장한 미식 마도사가 내일 온다. 만족시키면 사흘간 대박, 실망시키면…' },
    { id: 'slimeraid', type: 'bad', w: 7, title: '슬라임 습격', text: '밤사이 슬라임이 밭작물 일부를 먹었다… 대신 슬라임 젤리 3개를 붙잡았다.' },
    { id: 'drought', type: 'bad', w: 6, title: '흉작', text: '채소·과일 시세 ×1.6 (3일)', priceCat: { veg: 1.6, fruit: 1.6 }, days: 3 },
    { id: 'rain', type: 'bad', w: 6, title: '장마', text: '내일 손님 ×0.75. 대신 물 원소 재료가 든 촉촉한 요리는 ×1.3에 팔린다.' },
    { id: 'blockade', type: 'bad', w: 5, title: '마왕군 보급로 차단', text: '고기 시세 ×1.5 (3일)', priceCat: { meat: 1.5 }, days: 3 },
    { id: 'rival', type: 'bad', w: 6, title: '마왕 버거 할인 행사', text: '경쟁점 할인 때문에 내일 손님 ×0.8' },
    { id: 'suspicious', type: 'choice', w: 5, title: '수상한 상인', text: '"용의 눈물"이라는 병을 150G에 팔겠다고 한다. 진품이면 전설 재료가 들어 있다는데…' },
  ];

  // 유행 (v0.5.0): 여러 개가 동시에 돌고, 각각 '재료 종류 / 특정 재료 / 맛' 중 한 가지 조건만 갖는다. 기간(2~4일)이 지나면 새 유행으로 바뀐다.
  //   kind: 'cat' 그 종류의 구성 재료가 들어간 요리 / 'ing' 그 재료가 들어간 요리 / 'taste' 요리 전체 맛 합계가 min 이상
  const TREND_PLACES = [['farm', '밭 풍년'], ['ranch', '목장 번창'], ['sea', '바다 대풍']];
  const TREND_INGS = ['potato', 'boar', 'onion', 'carrot', 'cockatrice', 'salmon', 'mushroom', 'apple', 'milk', 'strawberry', 'egg', 'rice', 'pumpkin', 'peach'];
  const TREND_TASTES = [['spicy', 2, '매운맛 열풍'], ['sweet', 3, '달콤한 맛 열풍'], ['salty', 2, '짭짤한 맛 열풍'], ['sour', 2, '새콤한 맛 열풍'], ['bitter', 1, '쌉싸름한 맛 열풍'], ['umami', 4, '감칠맛 열풍']];
  const TRENDS = [
    ...TREND_PLACES.map(([place, name]) => ({ id: `place-${place}`, kind: 'place', place, name, label: `${PLACES[place]}에서 난 재료` })),
    ...TREND_INGS.map((id) => { const it = INGREDIENTS.find((x) => x.id === id); return { id: `ing-${id}`, kind: 'ing', ing: id, name: `${it.name} 열풍`, label: it.name }; }),
    ...TREND_TASTES.map(([taste, min, name]) => ({ id: `taste-${taste}`, kind: 'taste', taste, min, name, label: `${TASTES[taste]} ${min} 이상` })),
  ];
  // 유행 단계: 시작 첫날 태동, 마지막 날(기간 3일 이상) 과열, 나머지 유행
  const TREND_PHASES = { 태동: 1.2, 유행: 1.5, 과열: 1.25 };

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
  // v0.7.0 (위험·밸런스 변경): 800/1500/2400/3600/5000 → 800/2000/5000/15000/40000. 35일 자동 플레이에서 2주차부터 빚이 부담이 안 되던 문제
  // (처음 하는 플레이어 흉내 봇도 28일째 상환 직전 약 9.9만G, 35일째 약 24만G를 갖고 있었다)
  const LOAN_SCHEDULE = [800, 2000, 5000, 15000, 40000];

  const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

  // 밸런스 상수 (한곳에서 조정)
  const BAL = {
    startGold: 500,
    startRep: 2.5,
    baseVisitors: 8,
    // 설계 문서는 첫날 ×2.5였지만, 150초 장사에서는 손님이 너무 몰려 ×2.0으로 낮춤
    openingBuff: [1.5, 1.35, 1.2, 1.1],   // v0.7.0: 기본 손님이 늘어 2.0/1.7/1.4/1.2 → 1.5/1.35/1.2/1.1 (5일째 손님 절벽 완화)
    serviceSeconds: 240,      // 11:00 ~ 21:00 를 240초로 압축 (v0.9.0: 150 → 240. 이제 걸어 다니며 주문·조리·서빙·계산을 직접 해서 한 손님에 드는 시간이 길어졌다) [난이도]
    openHour: 11, closeHour: 21,
    basePatience: 40,         // 초 (v0.9.0: 30 → 40. 서빙까지 걸어 다니는 시간 반영) [난이도]
    queuePatience: 22,
    eatSeconds: 3.2,
    // v0.9.0 직접 서비스: 아바타가 걸어 다니며 주문 받기(손님 곁) → 조리(조리실) → 서빙(손님 곁) → 계산(계산대)을 한다.
    //   orderSeconds = 손님이 자리에 앉아 '주문 받아 주세요' 하고 기다리는 최대 시간(손님 인내 배율 적용). 넘기면 화나서 나가고 호감도가 깎인다(leaveAngry)
    //   payFrac = 다 먹은 손님이 계산대에서 기다리는 시간(초). 넘기면 팁 없이 기본값만 내고 가며 호감도 소폭 하락
    //   carryMax = 한 번에 들 수 있는 접시 수, avatarSpeed = 걷는 속도(px/초, 장면은 256×144), reach = 손님·구역에 닿는 거리(px)
    orderSeconds: 22, payWait: 14, payLateFav: -0.5, carryMax: 2, avatarSpeed: 84, reach: 24,
    feverSeconds: 15, feverNeed: 5, feverMult: 2,   // v0.1.1: 20초 → 15초. 게이지는 PERFECT +1 / GOOD 유지 / MISS 초기화 (main.js onGrade)
    basicMargin: 1.3,         // 기본 제안가 = 원가 × 1.3
    relicSlots: 5,   // v0.7.0: seats·menuSlots·marketSpecialSlots·reroll*·staffWage·staffCookSeconds 삭제 (좌석·메뉴·알바는 UPGRADES/STAFF 단계로, 희귀 상점 새로고침 없음)
    relicRerollBase: 15, relicRerollStep: 10,
    mutationChance: 0.02,
    eventChance: 0.7,
    patentDays: 7, patentMult: 1.3,
    // v0.3.0
    buyMid: 1.25,                 // v0.7.0 구매 확률 50% 지점 = 지불 의향 × 1.25 (이전 1.1, 위험 아님·밸런스)
    stockBuffer: 1.1,             // 장보기 계획: 예상 손님 × 1.1 을 메뉴 수로 나눈 만큼 요리별로 준비
    startGift: [['potato', 10]],  // 개업 선물 (튜토리얼에서 연구·등록하는 첫 레시피 '구운 땅굴감자'의 재료)
    // v0.5.0
    // v0.8.0 유행은 1개로 시작해 스테이지(=주차)가 지날수록 trendStep 스테이지마다 1개씩 늘고 trendMax에서 멈춘다. 남은 일수는 화면에 보여 주지 않는다
    trendCount: 1, trendStep: 2, trendMax: 4, trendDur: [1, 6], trendCombo: 0.15,   // 시작 유행 수, 늘어나는 간격(스테이지), 최대 수, 기간(일), 유행이 겹칠 때 추가 배율
    masteryMax: 10,                                        // 숙련도 강화 최대 레벨
    // v0.5.1 강화 밸런스: 레벨 n → n+1 성공 확률. 후반(Lv6~)을 상향해 기대 시도 횟수를 4.3회→3.4회(Lv9→10)로 줄임
    enhanceChance: [0.9, 0.85, 0.8, 0.7, 0.6, 0.5, 0.42, 0.35, 0.28, 0.2],
    // 강화 골드 = max(min, 레시피 평균가 × (base + step × 현재Lv)). v0.5.0은 0.6 + 0.4×Lv (최대까지 평균가의 약 63배) → 0.4 + 0.1×Lv (약 18배)
    enhanceGold: { base: 0.4, step: 0.1, min: 20 },
    enhancePity: 0.05,                                     // 실패가 쌓일 때마다 다음 시도 성공 확률 +5%p
    masteryPrice: 0.03, masteryZone: 0.04,                 // 숙련 1레벨당 적정가 +3%, 조리 판정 범위 +4%
    // v0.4.0
    idleGap: 5,                   // 손님이 없을 때 다음 손님까지 최대 이만큼(장사 시간 초)만 쉰다. 더 길면 건너뛴다
    clueChance: 0.08,             // 손님이 주문하러 올 때 단서를 흘릴 확률 (v0.8.0: 0.2 → 0.08. 가능한 재료 위주로 나오고 스테이지 최소 개수(clue.minPerStage)가 바닥을 받쳐 준다)
    // v0.8.0 단서: feasible = 재료·조리법을 지금 구할 수 있는 레시피에서 단서가 나올 확률(나머지는 아직 못 구하는 레시피 = 미리 보는 목표).
    //   minPerStage = 스테이지(7일)마다 최소로 들려주는 단서 수(스테이지 번호별, 그 뒤는 마지막 값). 모자라면 그날 손님이 더 자주 흘리고, 밤에 소문으로 채운다
    clue: { feasible: 0.8, minPerStage: [8, 9, 10, 11, 12], behindBoost: 2 },
    variantFairPenalty: 0.1,      // 레시피에 없는 재료 1개당 적정가 -10% (최소 variantFairMin)
    variantFairMin: 0.45,
    variantSatPenalty: 0.5,       // 레시피에 없는 재료 1개당 만족도 -0.5
    surpriseChance: [0.04, 0.08, 0.12, 0.16, 0.2],   // 주차별 평범한 손님이 돌발 손님일 확률 (난이도)
    thiefRunSeconds: 3.5,         // 먹튀가 도망쳐 문에 닿기까지 잡을 수 있는 시간
    // v0.8.0 파밍 = 밭·목장·바다를 [한 번에 뽑기]로 동시에 뽑는다(슬롯 연출). 뽑힌 재료는 바로 창고로 간다.
    //   items = 뽑기 1회에 나오는 재료 묶음 수(장소 Lv0). v0.7.0은 5/4/4묶음에 종류 보장이라 첫날부터 너무 많이 쏟아졌다 → 3/2/2묶음, 수량도 줄임.
    //   weight/qty = 등급 id 0~6의 가중치·묶음 수량. 뽑을 수 있는 최고 등급 = maxRarBase + maxRarPerLv × 뽑기 Lv (Lv0 = 8등급까지 → Lv4 = 4등급까지)
    //   hiBoost = 뽑기 Lv마다 높은 등급(id 3~)의 가중치가 ×(1+hiBoost×Lv)^(등급-2) 로 커진다 → 높은 등급은 뽑기 업그레이드로 많이·잘 나온다
    //   jackpot = 묶음마다 '상한보다 높은 등급' 재료가 덤으로 붙을 확률(대박). 처음엔 0.6%, Lv마다 +1.2%p
    farm: { items: { farm: 3, ranch: 2, sea: 2 }, itemsPerLv: 1, weight: [10, 6, 4, 2.5, 1.5, 0.9, 0.5], qty: [[2, 5], [2, 4], [1, 3], [1, 2], [1, 2], [1, 1], [1, 1]], qtyPerLv: 0.2,
      maxRarBase: 2, maxRarPerLv: 1, hiBoost: 0.25, jackpot: 0.006, jackpotPerLv: 0.012, twiceLv: 3, menuBoost: 3 },
    // v0.7.0 식료품 상점: 평판 레벨이 연 등급(REP_LEVELS.shopRar)까지의 10~6등급 재료를 수량 제한 없이 판다 (★3 기준가)
    shopQ: 3,
    // 희귀 상점(5~1등급, 평판 Lv4부터 = REP_LEVELS의 rare): 유행 수요에 따라 시세가 달라진다
    rareSlots: 8, rareMinRar: 5,
    demand: { 태동: 1.1, 유행: 1.3, 과열: 1.5, idle: 0.97 },   // 유행에 걸린 재료는 시세 ×, 안 걸린 재료는 ×0.97
    sellRate: 0.5,                                  // 재료를 상점에 팔 때 시세의 50%
    // v0.6.0 평판 레벨: 호감도를 쌓으면 레벨이 오른다 (내려가지 않음). 평판 별점(rep)은 레벨에서 정해진다
    // v0.7.0 (밸런스): [0,30,80,150,250,400,600,900,1300,1800] → 아래. 35일 자동 플레이에서 17일째 Lv10이 되던 문제. 목표: Lv3 ≈ 4일, Lv5 ≈ 10일, Lv7 ≈ 17일, Lv10 ≈ 30일 이후
    favLevels: [0, 40, 130, 380, 750, 1300, 2200, 3300, 5000, 7500],   // 레벨 n에 필요한 누적 호감도 (index = n-1)
    repMin: 2.5, repMax: 5,                          // 평판 별점: Lv1 = 2.5 → Lv10 = 5.0
    // v0.6.0 손님 호감도(반응) 5단계: 점수(1~5)를 중심으로 한 종 모양 확률로 굴린다
    reactSigma: 0.8,
    reactFav: [-4, -1.5, 1, 3, 6],                   // 반응 1~5단계가 올리는 호감도
    priceRange: [0.5, 1.5],                          // 가격 조절 범위 = 평균가(적정가) × 이 값
    priceScoreSlope: 2.0, priceScoreMin: -1.6, priceScoreMax: 1.0,   // 평균가보다 비싸면 점수 -, 싸면 +
    masteryScore: 0.1,                               // 숙련 1레벨당 반응 점수 +0.1
    synergyScore: 0.25,                              // 메뉴 시너지 1개당 반응 점수 +
    // v0.6.0 손님 규모와 상인
    merchantChance: 0.05,                            // 평범한 손님이 떠돌이 상인일 확률
    merchantLoot: 0.5,                               // 상인이 전리품을 줄 확률(규모가 크면 상승)
    nonRecipeMult: 2.0, nonRecipeSat: 0.5,           // 논레시피 평균가 = 재료 시세 합 × 2.0 (공식 레시피는 ×2.6~3). nonRecipeSat은 v0.7.0까지의 고정 감점(v0.8.0은 FLAIR 개성으로 대체, 테스트 호환용)
    // v0.8.0 논레시피 개성: 만들 때 대히트/무난/실패작이 정해진다. 재료 맛이 어울릴수록(맛 가짓수·좋은 궁합) 대히트가 늘고, 아이템·[개량]으로 조절한다
    nr: { hit: 0.2, flop: 0.3, tasteStep: 0.05, goodPair: 0.08, badPair: 0.1, techStep: 0.03, harmMin: -0.15, harmMax: 0.2, probMin: 0.05, probMax: 0.6, likeEach: 0.3, likeMax: 0.6, refineStep: 0.04, refineGold: 0.5 },
    // v0.8.0 조리법: 레벨 1 오를 때마다 그 조리법을 쓰는 요리 평균가 +tech.priceLv (여러 조리법이면 평균). 처음 가진 조리법은 TECH.start
    tech: { priceLv: 0.06 },
    // v0.6.0 유행 기간: 짧게 끝날 수도 길게 갈 수도 있다
    trendDurW: [[1, 22], [2, 24], [3, 20], [4, 14], [5, 12], [6, 8]],   // [일수, 가중치]
    trendFade: 0.08,                                 // 유행이 예정보다 일찍 식을 확률(하루마다)
    // v0.7.0 손님 수 = (visitBase + visitPerLv × (평판Lv-1) + 팔로워 손님(√ 체감, 상한) + 간판 2×Lv) × 배율
    //   v0.6.0은 8 + 팔로워/50 에 평판 배율(0.6+0.2×평판)이라 신장개업이 끝나면 하루 8~13명 → 장사가 텅 비었다
    // followerK·followerCap: 팔로워 손님 = min(cap, floor(√팔로워 × k)). v0.7.0 이전엔 팔로워 40명당 +1명(상한 없음)이라 10일째 손님이 60팀까지 불어났다
    visitBase: 11, visitPerLv: 1.5, followerK: 0.4, followerCap: 12, signPer: 2,
    tierZone: 0.03,                                  // 레시피 등급(0~9)마다 조리 판정 범위 -3% (귀한 요리는 손이 더 간다)
  };


  // ───────────────────────── v0.6.0 후처리·신규 데이터 ─────────────────────────
  // 1) 파밍 장소: 구성/맛내기·원소 구분 대신 어디서 얻는지만 남긴다 (종류 cat은 손님 취향·이벤트용 내부 값)
  const PLACE_OVERRIDE = { salt: 'sea', moonsalt: 'sea', creationsalt: 'sea', stardew: 'sea', honey: 'ranch' };
  const PLACE_OF_CAT = { veg: 'farm', fruit: 'farm', grain: 'farm', spice: 'farm', meat: 'ranch', dairy: 'ranch', special: 'ranch', sea: 'sea' };
  INGREDIENTS.forEach((i) => { i.place = PLACE_OVERRIDE[i.id] || PLACE_OF_CAT[i.cat]; });

  // 2) 레시피는 재료만으로 조합한다: 맛내는 재료(seasons)를 일반 재료로 합친다
  RECIPES.forEach((r) => { r.ings = r.ings.concat(r.seasons || []); delete r.seasons; });

  // 3) 마실 것 레시피 (음식 유형: main 메인 / side 사이드 / drink 마실것)
  Object.assign(P, {
    cup: { a: '#f0a040', c: '#ffd890', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
    cupM: { a: '#fbf7ee', c: '#ffffff', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
    cupG: { a: '#7a3a8a', c: '#b070c0', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
    cupR: { a: '#c0304a', c: '#f07a90', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
    cupY: { a: '#f2d24c', c: '#fff0a0', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
    cupGr: { a: '#6cc24a', c: '#b0e890', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
    cupB: { a: '#4a9ae0', c: '#a0d0ff', w: '#e8f4ff', d: '#c9c2b4', g: '#c9c2b4' },
  });
  const DRINKS = [
    ['herbtea', '바람허브 차', ['herb'], 'cupGr'], ['milkdrink', '바이콘 우유 한 잔', ['milk'], 'cupM'],
    ['applejuice', '사과 허브 에이드', ['apple', 'herb'], 'cupR'], ['carrotjuice', '당근 사과 주스', ['carrot', 'apple'], 'cup'],
    ['peachade', '달빛 복숭아 에이드', ['peach', 'sugar'], 'cup'], ['gingertea', '불씨 생강 꿀차', ['ginger', 'honey'], 'cupY'],
    ['grapejuice', '노을 포도 주스', ['grape'], 'cupG'], ['strawsoda', '요정딸기 소다', ['strawberry', 'sugar'], 'cupR'],
    ['redwine', '달그림자 와인', ['wine'], 'cupR'], ['mulledwine', '향신 데운 와인', ['wine', 'ginger'], 'cupR'],
    ['mangojuice', '태양 망고 주스', ['mango'], 'cupY'], ['honeytea', '천공꿀 차', ['honey'], 'cupY'],
    ['saffrontea', '사프란 차', ['saffron'], 'cup'], ['starnectar', '별조각 넥타', ['starfruit'], 'cupB'],
    ['ambrosianectar', '암브로시아 넥타', ['ambrosia'], 'cupY'], ['stardewtea', '별이슬 차', ['stardew'], 'cupB'],
    ['worldnectar', '세계수 열매 넥타', ['worldfruit'], 'cupGr'],
  ];
  DRINKS.forEach(([id, name, ings, pal]) => {
    const cost = ings.reduce((a, x) => a + INGREDIENTS.find((i) => i.id === x).price, 0);
    RECIPES.push({ id, name, ings, avg: Math.max(10, Math.round(cost * 2.8)), spr: 'cup', pal: P[pal], hidden: true, type: 'drink' });
  });
  // v0.8.0 레시피별 조리법. 처음 가진 조리법(굽기·썰기·끓이기)으로 만드는 레시피가 많고, 튀기기·반죽·마력 주입은 상점에서 사야 한다.
  const RECIPE_TECHS = {
    bakedpotato: 'grill', boarsteak: 'grill', carrotsoup: 'boil', oniontempura: 'fry', flatbread: 'knead', slimejelly: 'boil', chickenfry: 'fry',
    salmonsteak: 'grill', mushgrill: 'grill', applecompote: 'boil', minoroast: 'grill', clamsoup: 'boil', fairyberry: 'infuse', krakengrill: 'grill',
    sweetpotato: 'boil', herbbread: 'knead,grill', mustardboar: 'grill', firestir: 'chop,fry', spicychicken: 'grill', herbchicken: 'chop,grill',
    salmonsalt: 'chop,grill', salmonsour: 'chop', sugarapple: 'boil', honeychicken: 'grill,infuse', krakenfire: 'chop,grill', stew: 'chop,boil',
    carrotonion: 'chop,fry', skewer: 'chop,grill', pudding: 'boil,infuse', applepie: 'knead,grill', mushsoup: 'chop,boil', clamonion: 'chop,boil',
    berrycream: 'chop,infuse', minosteak: 'grill,infuse', royalstew: 'chop,boil,infuse', surfturf: 'chop,grill,fry', seafood: 'chop,boil,infuse',
    berrytart: 'knead,grill,infuse', krakenskewer: 'chop,grill,fry', yggbread: 'knead,grill,infuse', dragonomelet: 'chop,fry,infuse',
    cornsoup: 'boil', ricebowl: 'boil', friedegg: 'fry', cabbageroll: 'chop,boil', eggrice: 'chop,fry', pumpkinsoup: 'boil', shrimpfry: 'fry',
    cheesepotato: 'grill', soyboar: 'boil', garlicchicken: 'grill', lambroast: 'grill', eelgrill: 'grill', peachtart: 'knead,grill', butterbread: 'knead,grill',
    gingerlamb: 'grill', crabsoup: 'chop,boil', venisonsteak: 'grill', grapejelly: 'boil', wineboar: 'chop,boil', wyvernwing: 'grill', mangopudding: 'boil',
    saffronrice: 'chop,boil', unicornsteak: 'grill,infuse', caviartoast: 'chop,grill', phoenixwings: 'fry,infuse', starsalad: 'chop', griffinroast: 'grill,infuse',
    ambrosiacake: 'knead,grill,infuse', leviathansashimi: 'chop', dragonheartsteak: 'grill,infuse', creationfeast: 'chop,grill,infuse',
    herbtea: 'boil', milkdrink: 'boil', applejuice: 'chop', carrotjuice: 'chop', peachade: 'chop', gingertea: 'boil', grapejuice: 'chop', strawsoda: 'infuse',
    redwine: 'infuse', mulledwine: 'boil', mangojuice: 'chop', honeytea: 'boil', saffrontea: 'boil', starnectar: 'infuse', ambrosianectar: 'infuse',
    stardewtea: 'boil', worldnectar: 'infuse',
  };
  RECIPES.forEach((r) => { r.techs = (RECIPE_TECHS[r.id] || 'grill').split(','); });

  // v0.8.0 재료 스테이지: 파밍 장소마다 처음에는 몇 종류만 뽑기·상점에 나오고, 스테이지(=주차)가 지날 때마다 정해진 개수가 추가된다.
  //   순서는 낮은 등급·쓰임새 많은 재료부터. 5등급 이상(id 5~)은 스테이지가 아니라 뽑기 Lv·희귀 상점·대박으로만 나온다.
  const STAGE_ORDER = {
    farm: ['potato', 'carrot', 'onion', 'flour', 'herb', 'sugar', 'corn', 'cabbage', 'apple', 'mushroom', 'rice', 'mustard', 'vinegar', 'pumpkin', 'garlic', 'soy', 'pepper', 'peach', 'ginger', 'strawberry', 'grape', 'wine', 'truffle', 'mango', 'saffron'],
    ranch: ['boar', 'egg', 'slime', 'cockatrice', 'milk', 'goatcheese', 'lamb', 'butter', 'venison', 'minotaur', 'wyvern'],
    sea: ['salt', 'shrimp', 'salmon', 'eel', 'clam', 'crab'],
  };
  // 스테이지 s에 열려 있는 재료 수 = start + per × (s-1)
  const UNLOCK = { farm: { start: 4, per: 2 }, ranch: { start: 2, per: 1 }, sea: { start: 2, per: 1 } };
  INGREDIENTS.forEach((i) => {
    const order = STAGE_ORDER[i.place] || [], at = order.indexOf(i.id), u = UNLOCK[i.place];
    i.stage = at < 0 ? 1 : at < u.start ? 1 : 1 + Math.ceil((at + 1 - u.start) / u.per);   // 5등급 이상은 스테이지 제한 없음(1)
  });

  // 사이드(곁들임): 수프·빵·간단한 것·디저트. 나머지는 메인
  const SIDES = ['carrotsoup', 'oniontempura', 'flatbread', 'slimejelly', 'applecompote', 'herbbread', 'sugarapple', 'carrotonion', 'pudding', 'applepie', 'mushsoup',
    'cornsoup', 'ricebowl', 'friedegg', 'pumpkinsoup', 'butterbread', 'caviartoast', 'starsalad', 'grapejelly', 'mangopudding', 'berrycream', 'berrytart', 'fairyberry', 'peachtart', 'ambrosiacake', 'sweetpotato', 'cheesepotato', 'cabbageroll'];
  RECIPES.forEach((r) => { if (!r.type) r.type = SIDES.includes(r.id) ? 'side' : 'main'; });
  const DISH_TYPES = { main: '메인', side: '사이드', drink: '마실것' };
  // 논레시피(어느 레시피도 아닌 조합)의 그림
  const NR_DISH = { spr: 'plate', pal: P.potato };

  // v0.8.0 논레시피 개성: 논레시피를 처음 만들 때(또는 [개량]할 때) 굴려서 정해진다. score = 손님 반응 점수 보정, price = 평균가 배율
  const FLAIR = {
    hit: { name: '대히트', score: 1.0, price: 1.25, desc: '재료 궁합이 기막힌 즉흥 요리! 반응 점수 +1.0, 평균가 ×1.25' },
    fine: { name: '무난', score: 0.2, price: 1.0, desc: '평범하게 맛있는 즉흥 요리. 반응 점수 +0.2' },
    flop: { name: '실패작', score: -0.8, price: 0.85, desc: '뭔가 어긋난 맛. 반응 점수 -0.8, 평균가 ×0.85 — [개량]하거나 취향 저격 재료를 바꿔 보세요' },
  };

  // 4) 메뉴 시너지: 조건을 모두 채우면 그 요리를 주문한 손님의 호감도가 더 오른다 (fav = 판매 1건당 추가 호감도, 반응 점수도 +)
  //   types = 메뉴에 이 유형이 모두 있어야 함 / recipes = 이 요리가 모두 메뉴에 있어야 함. 적용 대상은 시너지에 속한 요리(types면 그 유형 전부)
  const SYNERGIES = [
    { id: 'set', name: '든든한 한 상', desc: '메인 + 사이드 + 마실것이 모두 메뉴에 있다', types: ['main', 'side', 'drink'], fav: 2 },
    { id: 'soupbread', name: '수프와 빵', desc: '만드라고라 수프 + 들판 납작빵', recipes: ['carrotsoup', 'flatbread'], fav: 1.5 },
    { id: 'steakwine', name: '스테이크엔 와인', desc: '달사슴 스테이크 + 달그림자 와인', recipes: ['venisonsteak', 'redwine'], fav: 3 },
    { id: 'boarwine', name: '멧돼지엔 와인', desc: '멧돼지 숯불구이 + 달그림자 와인', recipes: ['boarsteak', 'redwine'], fav: 2 },
    { id: 'fryade', name: '튀김엔 에이드', desc: '코카트리스 튀김 + 사과 허브 에이드', recipes: ['chickenfry', 'applejuice'], fav: 2 },
    { id: 'sweettea', name: '달콤한 오후', desc: '요정딸기 타르트 + 바이콘 우유 한 잔', recipes: ['berrytart', 'milkdrink'], fav: 2.5 },
    { id: 'stewtea', name: '스튜와 차', desc: '멧돼지 감자 스튜 + 바람허브 차', recipes: ['stew', 'herbtea'], fav: 1.5 },
    { id: 'seabreeze', name: '바다 한 상', desc: '무지개 연어구이 + 모래새우 튀김 + 노을 포도 주스', recipes: ['salmonsteak', 'shrimpfry', 'grapejuice'], fav: 3 },
    { id: 'royal', name: '왕실 만찬', desc: '미노타우로스 로스트 + 암브로시아 케이크 + 암브로시아 넥타', recipes: ['minoroast', 'ambrosiacake', 'ambrosianectar'], fav: 6 },
    { id: 'honeypair', name: '꿀 한 쌍', desc: '천공꿀 닭구이 + 천공꿀 차', recipes: ['honeychicken', 'honeytea'], fav: 4 },
  ];

  // 5) 손님 규모: 클수록 드물고 손님 특성 효과(취향·돌발 특성·호감도 변화·상인 전리품)가 커진다. 종족은 구성원마다 섞인다
  const PARTIES = [
    { id: 'solo', name: '1인', min: 1, max: 1, w: 62, power: 1 },
    { id: 'small', name: '2~4인', min: 2, max: 4, w: 28, power: 1.5 },
    { id: 'large', name: '대형', min: 5, max: 8, w: 8, power: 2.2 },
    { id: 'crowd', name: '단체', min: 9, max: 14, w: 2, power: 3 },
  ];
  // 6) 손님 호감도(반응) 5단계
  const REACTIONS = [
    { lv: 1, name: '매우 불만족', color: '#d84a3a' }, { lv: 2, name: '불만족', color: '#e8883a' }, { lv: 3, name: '보통', color: '#c9b08a' },
    { lv: 4, name: '만족', color: '#6cc24a' }, { lv: 5, name: '매우 만족', color: '#f2c94c' },
  ];
  // 7) 미식가의 입맛: 메뉴에 이 입맛에 맞는 요리가 있어야 하고, 입맛에 맞지 않는 요리는 주문하지 않는다
  //   taste = 맛 합계 min 이상 / place = 그 파밍 장소 재료가 든 요리 / type = 음식 유형 / rare = 6등급 이상(id 4+) 재료가 든 요리
  const GOURMET_WANTS = [
    { kind: 'taste', taste: 'spicy', min: 2, label: '매운 요리 (매운맛 2 이상)' }, { kind: 'taste', taste: 'sweet', min: 2, label: '달콤한 요리 (단맛 2 이상)' },
    { kind: 'taste', taste: 'salty', min: 2, label: '짭짤한 요리 (짠맛 2 이상)' }, { kind: 'taste', taste: 'sour', min: 1, label: '새콤한 요리 (신맛 1 이상)' },
    { kind: 'taste', taste: 'umami', min: 3, label: '깊은 감칠맛 (감칠맛 3 이상)' },
    { kind: 'place', place: 'farm', label: '밭에서 난 재료가 든 요리' }, { kind: 'place', place: 'ranch', label: '목장에서 난 재료가 든 요리' }, { kind: 'place', place: 'sea', label: '바다에서 난 재료가 든 요리' },
    { kind: 'type', type: 'side', label: '사이드 요리' }, { kind: 'type', type: 'drink', label: '마실것' },
    { kind: 'rare', label: '귀한 재료(6등급 이상)가 든 요리' },
  ];

  return {
    RARITY, PLACES, CATS, ELEMENTS, TASTES, QUALITY_PRICE, QUALITY_SAT, QUALITY_WEIGHTS,
    INGREDIENTS, TECH, TECH_ORDER, TECH_MAX, TECH_UP, techParams, GRADES, RECIPES, RECIPE_GRADES, GOOD_PAIRS, BAD_PAIRS, COMBOS,
    SPECIES, SPECIALS, SURPRISES, BOSSES, RELICS, MARKETING, UPGRADES, STAFF, REP_LEVELS, QUESTS, EVENTS, TRENDS, TREND_PHASES,
    TITLES, LOAN_SCHEDULE, WEEKDAYS, BAL,
    DISH_TYPES, NR_DISH, SYNERGIES, PARTIES, REACTIONS, GOURMET_WANTS, FLAIR,
  };
});
