// VERSION: v0.9.0 — 2026-12-19 — 아바타(방향키 이동)·구역(조리실/계산대/입구) 재배치·충돌·말풍선(주문/서빙/계산)·클릭 선택(SC.pickAt)
// v0.7.0 — 2026-12-18 — 테이블 확장에 맞춰 좌석 12석(3열 × 2행) 배치
// v0.4.0 — 2026-12-18 — 먹튀 손님 도망(flee) 표시·클릭 선택, 조리 중 화덕은 항상 불 켜짐
// v0.1.0: 웹 테스트 버전 첫 빌드: 캔버스 식당 장면 (시간대별 하늘·조명, 손님, 말풍선, 떠오르는 숫자)
// 논리 해상도 256×144 를 CSS로 키워서(image-rendering: pixelated) 픽셀 느낌을 낸다.
// SC.render(view): main.js가 넘겨주는 view만 읽는다 (게임 상태를 직접 바꾸지 않음).
(function () {
  'use strict';
  const W = 256, H = 144;
  const SC = { W, H, floaters: [], cv: null, ctx: null, back: null, front: null };
  // v0.9.0 배치: 조리실(왼쪽 위, 앞 조리대) · 입구(오른쪽 위 문) · 계산대(오른쪽 아래) · 탁자 3열 × 2행(가운데).
  //   좌석 i는 탁자 floor(i/2)의 왼쪽/오른쪽. 4석이면 위쪽 두 탁자부터 채운다. 아바타·손님은 '발 위치(feet)' 좌표로 다룬다.
  const TABLES = [[112, 82], [148, 82], [112, 116], [148, 116], [184, 82], [184, 116]];
  const SEATS = TABLES.flatMap(([x, y]) => [[x - 16, y + 8], [x + 16, y + 8]]);
  const WINDOWS = [[100, 10, 36, 26], [160, 10, 36, 26]];
  SC.SEATS = SEATS;
  SC.TABLES = TABLES;
  SC.DOOR = { x: 240, y: 63 };
  SC.queuePos = (i) => ({ x: 216 - i * 12, y: 70 });          // 입구 밖 대기 줄 (벽을 따라 왼쪽으로)
  SC.payPos = (i) => ({ x: 230 - i * 14, y: 97 });            // 계산대 앞(카운터 뒤쪽)에서 계산을 기다리는 자리
  // 구역: 아바타 발이 이 안에 들어오면 그 일을 할 수 있다
  SC.ZONES = {
    kitchen: { x: 46, y: 96, r: 24, label: '조리실' },          // 앞 조리대 바로 앞
    register: { x1: 198, y1: 112, x2: 254, y2: 142, label: '계산대' },
  };
  SC.START = { x: 150, y: 100 };                                // 아바타 시작 위치 (탁자 사이 통로)
  SC.BOUNDS = { x1: 6, y1: 67, x2: 250, y2: 141 };
  // 막힌 곳(발 좌표 기준): 앞 조리대, 탁자, 계산대 카운터, 왼쪽 아래 통
  const BLOCKS = () => [[0, 60, 94, 86], [204, 96, 256, 112], [0, 120, 42, 144]].concat(TABLES.map(([x, y]) => [x - 14, y - 2, x + 14, y + 10]));
  SC.blocked = (x, y, nT) => {
    const b = SC.BOUNDS;
    if (x < b.x1 || x > b.x2 || y < b.y1 || y > b.y2) return true;
    return BLOCKS().some(([a, c, d, e], i) => (i < 3 || i - 3 < nT) && x >= a && x <= d && y >= c && y <= e);
  };
  SC.inZone = (me, name) => {
    const z = SC.ZONES[name];
    if (name === 'kitchen') return Math.hypot(me.x - z.x, me.y - z.y) <= z.r;
    return me.x >= z.x1 && me.x <= z.x2 && me.y >= z.y1 && me.y <= z.y2;
  };
  // 아바타 이동: 축별로 따로 막혀서 벽·탁자를 따라 미끄러진다
  SC.step = (me, dx, dy, nT) => {
    if (dx && !SC.blocked(me.x + dx, me.y, nT)) me.x += dx;
    if (dy && !SC.blocked(me.x, me.y + dy, nT)) me.y += dy;
  };

  const rect = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const mk = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return [cv, cv.getContext('2d')]; };

  function barrel(c, x, y) {
    rect(c, x, y - 18, 16, 18, '#8a5a32'); rect(c, x + 1, y - 18, 3, 18, '#a8723e'); rect(c, x + 12, y - 18, 3, 18, '#6a4426');
    rect(c, x - 1, y - 15, 18, 2, '#5a5a66'); rect(c, x - 1, y - 5, 18, 2, '#5a5a66'); rect(c, x + 2, y - 20, 12, 2, '#6a4426');
    rect(c, x, y, 16, 2, 'rgba(58,36,22,0.35)');
  }
  function sack(c, x, y, col) {
    rect(c, x + 2, y - 12, 12, 12, col); rect(c, x + 1, y - 9, 14, 8, col); rect(c, x + 5, y - 15, 6, 3, col);
    rect(c, x + 5, y - 13, 6, 1, '#5c3a1e'); rect(c, x + 3, y - 10, 2, 6, 'rgba(255,255,255,0.25)'); rect(c, x + 1, y, 14, 2, 'rgba(58,36,22,0.35)');
  }

  function makeBack() {
    const [cv, c] = mk();
    for (let x = 0; x < W; x += 8) { rect(c, x, 0, 8, 58, (x / 8) % 2 ? '#8a5a32' : '#7f5230'); rect(c, x, 0, 1, 58, '#6a4426'); }
    [[20, 22], [60, 30], [150, 40], [212, 10], [236, 46], [92, 16]].forEach(([x, y]) => rect(c, x, y, 2, 1, '#5c3a1e'));
    rect(c, 0, 0, W, 4, '#5c3a1e'); rect(c, 0, 4, W, 1, '#4a2e18');
    rect(c, 0, 44, W, 14, '#6a4426'); rect(c, 0, 44, W, 2, '#c98d4b'); rect(c, 0, 46, W, 1, '#8a5a32');
    for (let x = 92; x < W; x += 16) rect(c, x, 49, 10, 7, '#5f3c22');
    for (let y = 58; y < H; y += 8) {
      const row = (y - 58) / 8;
      rect(c, 0, y, W, 8, row % 2 ? '#b07a44' : '#a8723e'); rect(c, 0, y, W, 1, '#7a4f2a');
      for (let x = (row % 2) * 24; x < W; x += 48) rect(c, x, y, 1, 8, '#7a4f2a');
      for (let x = 10 + (row % 3) * 13; x < W; x += 61) rect(c, x, y + 4, 3, 1, '#c08a52');
    }
    rect(c, 0, 58, W, 2, '#5c3a1e');
    WINDOWS.forEach(([x, y, w, h]) => {
      rect(c, x - 3, y - 3, w + 6, h + 6, '#5c3a1e'); rect(c, x - 2, y - 2, w + 4, h + 4, '#c98d4b');
      rect(c, x - 4, y + h + 2, w + 8, 3, '#e0a860'); rect(c, x - 4, y + h + 5, w + 8, 1, '#5c3a1e');
    });
    // 창틀 위 화분
    [[104, 36], [126, 36], [170, 36]].forEach(([x, y], i) => {
      rect(c, x, y - 4, 6, 4, '#c0603a'); rect(c, x, y - 4, 6, 1, '#e07a4a');
      rect(c, x + 1, y - 8, 4, 4, i === 1 ? '#f0a0c0' : '#5cb83f'); rect(c, x + 2, y - 9, 2, 1, i === 1 ? '#f8d0e0' : '#9be06a');
    });
    // 주방 선반과 병
    rect(c, 4, 18, 80, 2, '#c98d4b'); rect(c, 4, 20, 80, 1, '#5c3a1e');
    [[40, '#e8b04a'], [48, '#7ab8f0'], [56, '#e0342a'], [64, '#6cc24a'], [72, '#d9a3c9'], [80, '#f2c94c']].forEach(([x, col], i) => {
      const h = 5 + (i % 3);
      rect(c, x - 2, 18 - h, 6, h, col); rect(c, x - 1, 17 - h, 4, 1, '#3a2416'); rect(c, x - 1, 19 - h, 1, h - 2, 'rgba(255,255,255,0.4)');
    });
    [[48, 5], [64, 5], [80, 5]].forEach(([x, y]) => { rect(c, x, y, 1, 4, '#3a2416'); rect(c, x - 2, y + 4, 5, 3, '#5cb83f'); rect(c, x - 1, y + 7, 3, 2, '#3b8a2e'); });
    // 뒷 조리대
    rect(c, 2, 36, 86, 4, '#d9a060'); rect(c, 2, 40, 86, 1, '#5c3a1e'); rect(c, 2, 41, 86, 17, '#8a5a32');
    for (let x = 40; x < 86; x += 16) { rect(c, x, 44, 13, 11, '#7a4c2a'); rect(c, x + 5, 49, 3, 1, '#e0c080'); }
    // 화덕
    rect(c, 6, 24, 30, 34, '#3a3a44'); rect(c, 6, 24, 30, 2, '#5a5a66'); rect(c, 6, 26, 2, 32, '#4a4a54');
    rect(c, 11, 44, 20, 11, '#16161c'); rect(c, 10, 43, 22, 1, '#5a5a66');
    rect(c, 18, 0, 6, 24, '#4a4a54'); rect(c, 18, 0, 1, 24, '#6a6a76');
    // 냄비
    rect(c, 11, 16, 20, 9, '#5a6a7a'); rect(c, 10, 15, 22, 2, '#8a9aaa'); rect(c, 8, 18, 3, 2, '#3a4a5a'); rect(c, 31, 18, 3, 2, '#3a4a5a'); rect(c, 13, 18, 2, 5, '#7a8a9a');
    // 도마와 칼
    rect(c, 44, 33, 22, 3, '#e0b070'); rect(c, 44, 36, 22, 1, '#9a6a3a'); rect(c, 60, 29, 1, 4, '#d0d8e0'); rect(c, 59, 28, 3, 1, '#3a2416');
    rect(c, 48, 31, 4, 2, '#e8742a'); rect(c, 53, 32, 3, 1, '#5cb83f');
    // 메뉴 칠판
    rect(c, 202, 13, 22, 21, '#5c3a1e'); rect(c, 204, 15, 18, 17, '#2e3a30');
    for (let i = 0; i < 4; i++) rect(c, 206, 18 + i * 3, 6 + ((i * 5) % 9), 1, '#d8e0d0');
    rect(c, 216, 18, 3, 1, '#f2c94c'); rect(c, 216, 24, 3, 1, '#f2c94c');
    // 문
    rect(c, 229, 21, 24, 38, '#5c3a1e'); rect(c, 231, 23, 20, 36, '#9a6234'); rect(c, 240, 23, 2, 36, '#6a4426');
    rect(c, 233, 28, 6, 9, '#f6d88a'); rect(c, 244, 28, 6, 9, '#f6d88a'); rect(c, 233, 32, 6, 1, '#6a4426'); rect(c, 244, 32, 6, 1, '#6a4426');
    rect(c, 237, 43, 2, 2, '#f2c94c'); rect(c, 243, 43, 2, 2, '#f2c94c');
    rect(c, 229, 59, 24, 3, '#8a3a2a'); rect(c, 231, 60, 20, 1, '#b85a3a');
    WINDOWS.forEach(([x, y, w, h]) => c.clearRect(x, y, w, h));
    return cv;
  }
  function makeFront() {
    const [cv, c] = mk();
    rect(c, 0, 63, 92, 5, '#e0a868'); rect(c, 0, 63, 92, 1, '#f0c890'); rect(c, 0, 68, 92, 1, '#5c3a1e');
    rect(c, 0, 69, 92, 13, '#9a6234'); for (let x = 6; x < 90; x += 14) rect(c, x, 71, 1, 11, '#7a4c2a');
    rect(c, 90, 63, 2, 19, '#5c3a1e'); rect(c, 0, 82, 92, 2, 'rgba(58,36,22,0.35)');
    barrel(c, 6, 136); barrel(c, 24, 141);
    // 계산대: 카운터(탁자 모양) + 금전함. 손님은 카운터 안쪽(위)에서 계산을 기다리고, 아바타는 앞(아래)에서 받는다
    rect(c, 206, 98, 46, 4, '#e0a868'); rect(c, 206, 98, 46, 1, '#f0c890'); rect(c, 206, 102, 46, 10, '#9a6234'); rect(c, 206, 102, 46, 1, '#5c3a1e');
    for (let x = 210; x < 250; x += 10) rect(c, x, 104, 1, 8, '#7a4c2a');
    rect(c, 206, 112, 46, 2, 'rgba(58,36,22,0.35)');
    rect(c, 242, 90, 10, 8, '#3a3a44'); rect(c, 243, 91, 8, 3, '#8ad0a0'); rect(c, 243, 95, 8, 2, '#f2c94c'); rect(c, 242, 98, 10, 1, '#16161c');
    // 앞쪽 화분
    rect(c, 94, 132, 10, 8, '#c0603a'); rect(c, 94, 132, 10, 2, '#e07a4a');
    rect(c, 95, 122, 3, 10, '#5cb83f'); rect(c, 99, 119, 3, 13, '#4aa034'); rect(c, 102, 124, 2, 8, '#5cb83f'); rect(c, 99, 118, 2, 2, '#9be06a');
    return cv;
  }

  // ── 하늘: 시각(hour)에 따라 색을 섞는다 ──
  const SKY = [
    [6, '#f0b8a0', '#fde6c8'], [9, '#7ec8f0', '#d8f0fa'], [14, '#5ab8f0', '#c8ecfa'], [17, '#f0b060', '#fbe0a0'],
    [19, '#d0605a', '#f0a070'], [20.5, '#3a3a7a', '#7a5a9a'], [22, '#141a40', '#2a2a5a'],
  ];
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
  function skyAt(h) {
    if (h <= SKY[0][0]) return [SKY[0][1], SKY[0][2]];
    for (let i = 1; i < SKY.length; i++) {
      if (h <= SKY[i][0]) { const t = (h - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]); return [mix(SKY[i - 1][1], SKY[i][1], t), mix(SKY[i - 1][2], SKY[i][2], t)]; }
    }
    return [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
  }
  const STARS = Array.from({ length: 26 }, (_, i) => [100 + ((i * 37) % 96), 10 + ((i * 53) % 18)]);

  function drawSky(c, hour, now) {
    const [top, bot] = skyAt(hour);
    c.save();
    c.beginPath(); WINDOWS.forEach(([x, y, w, h]) => c.rect(x, y, w, h)); c.clip();
    const gr = c.createLinearGradient(0, 10, 0, 36); gr.addColorStop(0, top); gr.addColorStop(1, bot);
    c.fillStyle = gr; c.fillRect(96, 6, 104, 34);
    const night = hour >= 19.8;
    if (night) {
      STARS.forEach(([x, y], i) => { if ((Math.floor(now / 400) + i) % 5) rect(c, x, y, 1, 1, '#fff8d8'); });
      rect(c, 172, 13, 6, 6, '#f4ecd0'); rect(c, 171, 14, 8, 4, '#f4ecd0'); rect(c, 174, 14, 2, 2, '#d8ccb0');
      rect(c, 186, 20, 3, 3, '#e8a8c8');
    } else {
      const t = Math.max(0, Math.min(1, (hour - 8) / 11));
      const sx = 104 + t * 88, sy = 30 - Math.sin(t * Math.PI) * 18;
      rect(c, sx - 2, sy - 3, 5, 7, '#fff4c0'); rect(c, sx - 3, sy - 2, 7, 5, '#fff4c0');
    }
    // 먼 산과 숲 (두 겹)
    const far = night ? '#2a2a50' : mix('#7aa0b8', top.startsWith('rgb') ? '#7aa0b8' : top, 0.3);
    c.fillStyle = far;
    for (let x = 96; x < 200; x += 2) c.fillRect(x, 28 + Math.round(Math.sin(x / 9) * 3), 2, 12);
    c.fillStyle = night ? '#1a2a30' : '#5a8a4a';
    for (let x = 96; x < 200; x += 3) c.fillRect(x, 32 + ((x * 7) % 5), 3, 8);
    c.restore();
    WINDOWS.forEach(([x, y, w, h]) => { rect(c, x + w / 2 - 1, y, 2, h, '#c98d4b'); rect(c, x, y + h / 2 - 1, w, 2, '#c98d4b'); });
  }

  function drawTable(c, cx, ty) {
    rect(c, cx - 12, ty + 4, 24, 3, 'rgba(58,36,22,0.35)');
    rect(c, cx - 9, ty + 2, 2, 7, '#6a4426'); rect(c, cx + 7, ty + 2, 2, 7, '#6a4426');
    rect(c, cx - 12, ty - 4, 24, 7, '#7a4c2a'); rect(c, cx - 11, ty - 4, 22, 5, '#c08048'); rect(c, cx - 11, ty - 4, 22, 1, '#e0a868');
    rect(c, cx - 2, ty - 7, 3, 3, '#fbf7ee'); rect(c, cx - 1, ty - 9, 1, 2, '#f2c94c');
  }
  function stool(c, x, y) { rect(c, x - 4, y - 4, 8, 2, '#c08048'); rect(c, x - 3, y - 2, 1, 3, '#6a4426'); rect(c, x + 2, y - 2, 1, 3, '#6a4426'); }

  function text(c, str, x, y, col, align) {
    c.font = '8px Galmuri7, Galmuri9, monospace';
    c.textBaseline = 'top';
    c.textAlign = align || 'center';
    c.fillStyle = '#2a1a14';
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => c.fillText(str, x + dx, y + dy));
    c.fillStyle = col;
    c.fillText(str, x, y);
  }
  function bubble(c, x, y, w, h) {
    rect(c, x - 1, y - 1, w + 2, h + 2, '#3a2416'); rect(c, x, y, w, h, '#fffaf0');
    const m = x + (w >> 1);
    rect(c, m - 1, y + h + 1, 3, 1, '#3a2416'); rect(c, m, y + h + 2, 1, 1, '#3a2416'); rect(c, m - 1, y + h, 3, 1, '#fffaf0');
  }

  function drawCat(c, x, y, now) {
    rect(c, x, y - 4, 10, 4, '#e8923a'); rect(c, x + 1, y - 5, 8, 1, '#e8923a'); rect(c, x + 7, y - 7, 4, 3, '#e8923a');
    rect(c, x + 7, y - 8, 1, 1, '#e8923a'); rect(c, x + 10, y - 8, 1, 1, '#e8923a'); rect(c, x + 8, y - 5, 2, 1, '#3a2416');
    rect(c, x + 2, y - 4, 2, 1, '#c06a20'); rect(c, x + 5, y - 3, 2, 1, '#c06a20');
    const tail = Math.floor(now / 600) % 2;
    rect(c, x - 2, y - 2 - tail, 3, 1, '#e8923a');
    if (Math.floor(now / 1400) % 2) text(c, 'z', x + 12, y - 16 - (Math.floor(now / 200) % 4), '#fbf7ee');
  }

  function drawFire(c, now, strong) {
    const f = Math.floor(now / 90) % 3;
    const cols = ['#ffd060', '#ff9a30', '#e04a20'];
    for (let i = 0; i < 5; i++) {
      const h = (strong ? 7 : 4) + ((i + f) % 3);
      rect(c, 13 + i * 3, 54 - h, 3, h, cols[(i + f) % 3]);
    }
    rect(c, 12, 52, 18, 2, '#ffd060');
    for (let i = 0; i < 3; i++) {
      const sy = 14 - ((now / 60 + i * 9) % 12);
      rect(c, 16 + i * 4 + (Math.floor(now / 300 + i) % 2), sy, 1, 2, 'rgba(255,255,255,0.6)');
    }
  }
  function drawLantern(c, x, y, lit) {
    rect(c, x, 0, 1, y, '#3a2416');
    rect(c, x - 3, y, 7, 2, '#5c3a1e'); rect(c, x - 3, y + 2, 7, 7, lit ? '#ffd27a' : '#c9a070'); rect(c, x - 3, y + 9, 7, 2, '#5c3a1e');
    rect(c, x - 1, y + 4, 3, 3, lit ? '#fff2c0' : '#e0c090');
  }

  function patienceColor(p) { return p > 0.5 ? '#6cc24a' : p > 0.25 ? '#f2c94c' : '#e04a3a'; }

  function drawCustomer(c, cu, now) {
    const S = window.AWR_SPR;
    const spr = S.person(cu.look);
    const walking = cu.state === 'enter' || cu.state === 'leave' || cu.state === 'flee';
    const bob = walking ? Math.floor(now / 120) % 2 : (cu.state === 'eat' ? Math.floor(now / 250) % 2 : 0);
    const scale = cu.look.type === 'troll' ? 1.4 : 1;
    const w = spr.width * scale, h = spr.height * scale;
    const x = Math.round(cu.x - w / 2), y = Math.round(cu.y - h - bob);
    rect(c, Math.round(cu.x - 5), Math.round(cu.y - 1), 10, 2, 'rgba(58,36,22,0.3)');
    c.drawImage(spr, x, y, w, h);
    cu._box = [x, y, w, h];
    return { x: cu.x, top: y };
  }
  function drawCustomerUI(c, cu, top, now, view) {
    const S = window.AWR_SPR;
    const bx = Math.round(cu.x - 8), by = top - 19;
    const near = view.nearId === cu.id;
    const bar = (p) => { rect(c, bx, by + 16, 16, 2, '#3a2416'); rect(c, bx, by + 16, Math.round(16 * Math.max(0, p)), 2, patienceColor(p)); };
    if (cu.state === 'think' || cu.state === 'queue') {
      bubble(c, bx + 2, by + 6, 12, 7);
      const d = Math.floor(now / 300) % 4;
      for (let i = 0; i < 3; i++) rect(c, bx + 4 + i * 3, by + 9, 2, 2, i < d ? '#3a2416' : '#c9b08a');
      if (cu.state === 'queue') { rect(c, bx + 1, by + 16, 14, 2, '#3a2416'); rect(c, bx + 1, by + 16, Math.round(14 * cu.patience), 2, patienceColor(cu.patience)); }
    } else if (cu.state === 'order') {
      // v0.9.0 주문 받아 주세요: 깜빡이는 느낌표 + 남은 시간 막대. 이 안에 못 받으면 화나서 나간다
      bubble(c, bx + 2, by, 12, 14);
      text(c, '!', cu.x, by + 3, Math.floor(now / 260) % 2 ? '#e04a3a' : '#a02a1a');
      bar(cu.orderLeft);
    } else if (cu.state === 'wait' && view.tickets[cu.ticket]) {
      const t = view.tickets[cu.ticket];
      bubble(c, bx, by, 16, 14);
      c.drawImage(S.dish(t.rid), bx + 1, by, 14, 14);
      bar(cu.patience);
      text(c, String(t.no), bx - 4, by - 1, t.cooking ? '#7ad0ff' : '#fff2a0');
      if (t.cooking && Math.floor(now / 250) % 2) rect(c, bx + 15, by - 2, 2, 2, '#7ad0ff');
      if (view.carryIds && view.carryIds.includes(t.id)) text(c, '서빙', cu.x, by - 9, Math.floor(now / 260) % 2 ? '#6cc24a' : '#fff2a0');   // 접시를 들고 있다 → 이 손님에게
    } else if (cu.state === 'pay') {
      bubble(c, bx, by, 16, 14);
      rect(c, bx + 5, by + 3, 6, 6, '#f2c94c'); rect(c, bx + 6, by + 4, 4, 4, '#ffe58a'); rect(c, bx + 7, by + 5, 2, 2, '#c9921a');
      bar(cu.payLeft);
      text(c, '계산', cu.x, by - 9, Math.floor(now / 260) % 2 ? '#f2c94c' : '#fff2a0');
    } else if (cu.state === 'eat') {
      const hy = by + 6 - (Math.floor(now / 150) % 4);
      if (cu.mood === 'love') c.drawImage(S.icon('heart'), bx + 3, hy);
      else if (cu.mood === 'bad') text(c, '…', cu.x, by + 4, '#c9b08a');
      else c.drawImage(S.icon('star'), bx + 3, hy);
    } else if (cu.state === 'flee') {
      // v0.4.0 먹튀: 도망치는 손님을 눌러(또는 곁에서 Space) 잡는다
      bubble(c, bx - 4, by + 2, 24, 12);
      text(c, '먹튀!', cu.x, by + 5, Math.floor(now / 120) % 2 ? '#ff6a5a' : '#fff2a0');
    } else if (cu.state === 'leave' && cu.mood === 'angry') {
      bubble(c, bx + 3, by + 4, 10, 10);
      text(c, '!!', cu.x, by + 5, '#e04a3a');
    }
    // 지금 닿아 있는 손님: 위에서 통통 튀는 화살표
    if (near) { const jy = Math.floor(now / 160) % 2; rect(c, Math.round(cu.x) - 2, by - 14 + jy, 5, 2, '#fff2a0'); rect(c, Math.round(cu.x) - 1, by - 12 + jy, 3, 2, '#fff2a0'); rect(c, Math.round(cu.x), by - 10 + jy, 1, 1, '#fff2a0'); }
  }
  // 아바타(주인): 방향키로 걷는다. 접시를 들면 머리 위에 보인다
  const MELOOK = { type: 'chef', skin: '#f2c9a0', hair: '#6a3a1a', cloth: '#fbf7ee' };
  function drawMe(c, me, now, view) {
    const S = window.AWR_SPR;
    const spr = S.person(MELOOK);
    const bob = me.walking ? Math.floor(now / 100) % 2 : (view.cooking ? Math.floor(now / 110) % 2 : 0);
    const x = Math.round(me.x - spr.width / 2), y = Math.round(me.y - spr.height - bob);
    rect(c, Math.round(me.x - 5), Math.round(me.y - 1), 10, 2, 'rgba(58,36,22,0.3)');
    c.drawImage(spr, x, y);
    (view.carry || []).forEach((rid, i) => { c.drawImage(S.dish(rid), Math.round(me.x) - 7 + i * 8 - ((view.carry.length - 1) * 4), y - 11, 12, 12); });
    return { x: me.x, top: y };
  }
  // 바닥 구역 표시: 조리실·계산대. 할 일이 있으면 반짝인다
  function drawZones(c, view, now) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 180);
    const k = SC.ZONES.kitchen, g = SC.ZONES.register;
    const mat = (x, y, w, h, on, here) => {
      c.fillStyle = on ? `rgba(255,214,90,${0.5 + 0.25 * pulse})` : here ? 'rgba(255,240,200,0.45)' : 'rgba(40,24,12,0.32)';
      c.fillRect(x, y, w, h);
      c.strokeStyle = on ? '#ffe070' : 'rgba(255,236,190,0.6)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    };
    mat(k.x - 26, k.y - 6, 52, 14, view.kitchenTodo, view.at === 'kitchen');
    text(c, k.label, k.x, k.y - 4, view.kitchenTodo ? '#ffffff' : '#fff2c8');
    mat(g.x1 + 2, g.y1 + 3, g.x2 - g.x1 - 4, 14, view.registerTodo, view.at === 'register');
    text(c, g.label, (g.x1 + g.x2) / 2, g.y1 + 5, view.registerTodo ? '#ffffff' : '#fff2c8');
    text(c, '입구', SC.DOOR.x + 1, 9, '#f6e6c4');
  }

  SC.init = (cv) => {
    SC.cv = cv; SC.ctx = cv.getContext('2d');
    cv.width = W; cv.height = H;
    SC.ctx.imageSmoothingEnabled = false;
    SC.back = makeBack(); SC.front = makeFront();
  };
  SC.floater = (x, y, str, col, big) => { SC.floaters.push({ x, y, str, col: col || '#fff2a0', t0: performance.now(), big: !!big }); };

  // view: { hour, customers, tickets(map), cooking, techId, staff, seats, open, fever }
  SC.render = (view) => {
    const c = SC.ctx;
    if (!c) return;
    const now = performance.now();
    c.clearRect(0, 0, W, H);
    drawSky(c, view.hour, now);
    c.drawImage(SC.back, 0, 0);
    const lit = view.hour >= 17.5 || view.hour < 7;
    drawLantern(c, 150, 2, lit); drawLantern(c, 66, 22, lit);
    drawFire(c, now, !!view.cooking);
    // 영업 표지판
    rect(c, 232, 47, 18, 8, '#5c3a1e'); rect(c, 233, 48, 16, 6, view.open ? '#6cc24a' : '#c0603a');
    // 알바 (조리대 뒤). 주인(아바타)은 y 순서로 손님과 함께 그린다
    const S = window.AWR_SPR;
    if (view.staff) {
      const st = S.person({ type: 'staff', skin: '#8ac04a', hair: '#3a2a1a', cloth: '#7a5a3a' });
      c.drawImage(st, 22, 66 - st.height + 3 - (view.staffBusy ? Math.floor(now / 150) % 2 : 0));
    }
    c.drawImage(SC.front, 0, 0);
    drawCat(c, 70, 63, now);
    drawZones(c, view, now);
    // 탁자·의자
    const nTables = Math.ceil(view.seats / 2);
    for (let i = 0; i < nTables; i++) { const [tx, ty] = TABLES[i]; stool(c, tx - 16, ty + 8); stool(c, tx + 16, ty + 8); drawTable(c, tx, ty); }
    // 손님·아바타 (y 순서대로)
    const list = view.customers.filter((cu) => cu.state !== 'gone').map((cu) => ({ cu, y: cu.y })).concat(view.me ? [{ me: view.me, y: view.me.y + 0.1 }] : []).sort((a, b) => a.y - b.y);
    const tops = list.map((e) => (e.me ? drawMe(c, e.me, now, view) : drawCustomer(c, e.cu, now)));
    // 조명
    if (view.hour >= 17 && view.hour < 19) { c.fillStyle = `rgba(255,140,60,${0.12 * ((view.hour - 17) / 2)})`; c.fillRect(0, 0, W, H); }
    else if (view.hour >= 19) {
      const a = Math.min(0.42, 0.12 + (view.hour - 19) * 0.15);
      c.fillStyle = `rgba(24,30,80,${a})`; c.fillRect(0, 0, W, H);
      c.save(); c.globalCompositeOperation = 'lighter';
      [[150, 10, 46], [66, 30, 40], [21, 50, 22]].forEach(([x, y, r]) => {
        const g = c.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(255,200,110,0.30)'); g.addColorStop(1, 'rgba(255,200,110,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      });
      c.restore();
    } else if (view.hour < 10) { c.fillStyle = 'rgba(255,240,200,0.06)'; c.fillRect(0, 0, W, H); }
    if (view.fever) { c.fillStyle = `rgba(255,120,40,${0.08 + 0.05 * Math.sin(now / 120)})`; c.fillRect(0, 0, W, H); }
    // 말풍선
    list.forEach((e, i) => { if (!e.me) drawCustomerUI(c, e.cu, tops[i].top, now, view); });
    // 아바타 머리 위: 지금 할 수 있는 일 (Space)
    if (view.me && view.prompt) {
      const w = Math.max(20, view.prompt.length * 7 + 8), px = Math.max(2, Math.min(W - w - 2, Math.round(view.me.x - w / 2))), py = Math.max(2, tops[list.findIndex((e) => e.me)].top - (view.carry && view.carry.length ? 30 : 20));
      rect(c, px - 1, py - 1, w + 2, 12, '#3a2416'); rect(c, px, py, w, 10, '#fff2a0');
      text(c, view.prompt, px + w / 2, py + 1, '#3a2416');
    }
    // 떠오르는 숫자
    SC.floaters = SC.floaters.filter((f) => now - f.t0 < 1300);
    SC.floaters.forEach((f) => {
      const k = (now - f.t0) / 1300;
      text(c, f.str, f.x, f.y - 22 - k * 16, f.col);
    });
  };

  // 길찾기: 6px 격자 BFS(8방향). test(x,y)가 참인 가장 가까운 칸까지 발 위치 목록을 돌려준다 (못 가면 null)
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  SC.path = (from, test, nT) => {
    const CW = 6, cols = Math.ceil(W / CW), rows = Math.ceil(H / CW);
    const si = Math.max(0, Math.min(cols - 1, Math.floor(from.x / CW))), sj = Math.max(0, Math.min(rows - 1, Math.floor(from.y / CW)));
    const prev = new Int32Array(cols * rows).fill(-2);
    prev[sj * cols + si] = -1;
    const q = [[si, sj]];
    let found = null;
    for (let h = 0; h < q.length && !found; h++) {
      const [i, j] = q[h], cx = i * CW + CW / 2, cy = j * CW + CW / 2;
      if (test(cx, cy)) { found = [i, j]; break; }
      for (const [di, dj] of DIRS) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || prev[nj * cols + ni] !== -2) continue;
        if (SC.blocked(ni * CW + CW / 2, nj * CW + CW / 2, nT)) continue;
        if (di && dj && (SC.blocked(cx + di * CW, cy, nT) || SC.blocked(cx, cy + dj * CW, nT))) continue;   // 모서리를 가로지르지 않는다
        prev[nj * cols + ni] = j * cols + i;
        q.push([ni, nj]);
      }
    }
    if (!found) return null;
    const pts = [];
    for (let k = found[1] * cols + found[0]; k !== -1; k = prev[k]) pts.push({ x: (k % cols) * CW + CW / 2, y: Math.floor(k / cols) * CW + CW / 2 });
    return pts.reverse().slice(1);
  };
  // 화면 좌표 → 장면 좌표(256×144)
  SC.toLocal = (clientX, clientY) => { const r = SC.cv.getBoundingClientRect(); return { x: ((clientX - r.left) / r.width) * W, y: ((clientY - r.top) / r.height) * H }; };
  // 클릭한 곳 → { kind: 'cust'|'kitchen'|'register'|'floor', id?, x, y }
  SC.pickAt = (clientX, clientY, customers) => {
    const { x, y } = SC.toLocal(clientX, clientY);
    const hit = customers.filter((cu) => cu._box && cu.state !== 'gone' && cu.state !== 'leave' && cu.state !== 'enter').find((cu) => {
      const [bx, by, bw, bh] = cu._box;
      return x >= bx - 4 && x <= bx + bw + 4 && y >= by - 20 && y <= by + bh + 2;
    });
    if (hit) return { kind: 'cust', id: hit.id, x, y };
    const k = SC.ZONES.kitchen, g = SC.ZONES.register;
    if (x >= k.x - 28 && x <= k.x + 28 && y >= 60 && y <= k.y + 10) return { kind: 'kitchen', x, y };
    if (x >= g.x1 - 4 && x <= g.x2 && y >= 88 && y <= g.y2) return { kind: 'register', x, y };
    return { kind: 'floor', x, y };
  };

  window.AWR_SCENE = SC;
})();
