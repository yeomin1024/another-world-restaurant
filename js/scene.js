// VERSION: v0.12.0 — 2026-12-20 — 정비(밤) 장면에 식당 안 상인·희귀 상인(SC.MERCH, drawMerchant, SC.merchantAt)을 그린다. 정비는 밤 조명, 장사는 낮
// VERSION: v0.11.0 — 2026-12-19 — 보물상자(뽑기, 클릭 SC.chestAt, 뽑을 게 있으면 반짝임)·귀빈석 테이블 색·특수 효과 장식 이름 표시·테이블 종류 일반화
// v0.10.0 — 2026-12-19 — 격자 배치 장면: 가구(테이블·조리대·계산대·입구·장식)를 layout.js 목록대로 그리고, 충돌·좌석·구역을 배치에서 계산. 편집 오버레이(격자·고스트·가구 집기). 위에서 내려다본 큰 테이블 + 양옆 의자 스타일
// v0.9.0 — 2026-12-19 — 아바타(방향키 이동)·구역(조리실/계산대/입구) 재배치·충돌·말풍선(주문/서빙/계산)·클릭 선택(SC.pickAt)
// v0.4.0 — 2026-12-18 — 먹튀 손님 도망(flee) 표시·클릭 선택, 조리 중 화덕은 항상 불 켜짐
// v0.1.0: 웹 테스트 버전 첫 빌드: 캔버스 식당 장면 (시간대별 하늘·조명, 손님, 말풍선, 떠오르는 숫자)
// 논리 해상도 256×144 를 CSS로 키워서(image-rendering: pixelated) 픽셀 느낌을 낸다. 배치는 8px 격자(32×18), 벽 5줄 + 입구 통로 1줄 + 바닥 12줄.
// SC.render(view): main.js가 넘겨주는 view만 읽는다 (게임 상태를 직접 바꾸지 않음). SC.setLayout(items): 배치가 바뀔 때마다 main.js가 호출한다.
(function () {
  'use strict';
  const W = 256, H = 144, L = window.AWR_LAYOUT, CELL = L.CELL;
  const SC = {
    W, H, floaters: [], cv: null, ctx: null, back: null, items: [], itemsRef: null, D: null,
    SEATS: [], DOOR: { x: 220, y: 44 }, START: { x: 128, y: 100 }, BOUNDS: { x1: 3, y1: 41, x2: 253, y2: 142 },
    ZONES: { kitchen: { label: '조리대' }, register: { label: '계산대' } },
  };
  const WINDOWS = [[20, 8, 32, 22], [92, 8, 32, 22], [164, 8, 32, 22]];
  const ZONE_R = 11;   // 조리대·계산대 가장자리에서 이 거리 안이면 '곁'에 있는 것
  // 배치가 바뀔 때: 좌석·입구·줄 서는 자리·충돌 격자·시작 위치를 다시 계산한다
  SC.setLayout = (items) => {
    SC.items = items; SC.itemsRef = items;
    const D = SC.D = L.derive(items);
    SC.SEATS = D.seats; SC.DOOR = D.door; SC.queuePos = D.queuePos; SC.payPos = D.payPos;
    SC.ZONES.kitchen.rect = D.kitchen; SC.ZONES.register.rect = D.register;
    const door = items.find((i) => i.type === 'door'), seen = L.flood(D.grid, door);
    let best = null, bd = 1e9;
    for (let j = 0; j < L.ROWS; j++) for (let i = 0; i < L.COLS; i++) if (seen[j * L.COLS + i]) { const d = Math.hypot(i * CELL + 4 - 128, j * CELL + 4 - 100); if (d < bd) { bd = d; best = { x: i * CELL + 4, y: j * CELL + 4 }; } }
    SC.START = best || { x: SC.DOOR.x, y: 52 };
  };
  SC.blocked = (x, y) => {
    const b = SC.BOUNDS;
    if (x < b.x1 || x > b.x2 || y < b.y1 || y > b.y2) return true;
    return !!SC.D.grid[Math.floor(y / CELL) * L.COLS + Math.floor(x / CELL)];
  };
  SC.zoneDist = (x, y, name) => L.distToRect(x, y, SC.ZONES[name].rect);
  SC.inZone = (me, name) => SC.zoneDist(me.x, me.y, name) <= ZONE_R;
  // 길찾기 칸(6px)의 한가운데가 이 안이면 그 칸 어디에 서도 구역 안이 되도록 칸 대각선 절반(4.3)보다 더 안쪽으로 잡는다
  SC.zoneTest = (name) => (x, y) => SC.zoneDist(x, y, name) <= ZONE_R - 5;
  // 아바타 이동: 축별로 따로 막혀서 가구를 따라 미끄러진다
  SC.step = (me, dx, dy) => {
    if (dx && !SC.blocked(me.x + dx, me.y)) me.x += dx;
    if (dy && !SC.blocked(me.x, me.y + dy)) me.y += dy;
  };

  const rect = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const mk = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return [cv, cv.getContext('2d')]; };

  // 고정 배경: 벽(창문 구멍) + 바닥
  function makeBack() {
    const [cv, c] = mk();
    for (let x = 0; x < W; x += 8) { rect(c, x, 0, 8, 40, (x / 8) % 2 ? '#c4876a' : '#bb7e62'); rect(c, x, 0, 1, 40, '#a86a50'); }
    rect(c, 0, 0, W, 3, '#6a3a2a'); rect(c, 0, 3, W, 1, '#4a2a1c');
    rect(c, 0, 31, W, 9, '#7a4430'); rect(c, 0, 31, W, 1, '#e0a878'); rect(c, 0, 32, W, 1, '#a86a50');
    for (let x = 4; x < W; x += 12) rect(c, x, 34, 8, 5, '#6a3a28');
    rect(c, 0, 39, W, 1, '#4a2a1c');
    for (let y = 40; y < H; y += 8) {
      const row = (y - 40) / 8;
      rect(c, 0, y, W, 8, row === 0 ? '#a45e42' : row % 2 ? '#8e4a38' : '#85432f'); rect(c, 0, y, W, 1, '#6a3224');
      for (let x = (row % 2) * 20; x < W; x += 40) rect(c, x, y, 1, 8, '#6a3224');
      for (let x = 8 + (row % 3) * 17; x < W; x += 53) rect(c, x, y + 4, 3, 1, '#9a5640');
    }
    WINDOWS.forEach(([x, y, w, h]) => {
      rect(c, x - 3, y - 3, w + 6, h + 6, '#5c3a1e'); rect(c, x - 2, y - 2, w + 4, h + 4, '#d9a060');
      rect(c, x - 4, y + h + 2, w + 8, 3, '#e8b878'); rect(c, x - 4, y + h + 5, w + 8, 1, '#5c3a1e');
    });
    // 메뉴 칠판 (창문 사이)
    rect(c, 134, 9, 22, 19, '#5c3a1e'); rect(c, 136, 11, 18, 15, '#2e3a30');
    for (let i = 0; i < 4; i++) rect(c, 138, 14 + i * 3, 6 + ((i * 5) % 9), 1, '#d8e0d0');
    rect(c, 148, 14, 3, 1, '#f2c94c'); rect(c, 148, 20, 3, 1, '#f2c94c');
    // 창틀 화분
    [[26, 28], [96, 28], [170, 28]].forEach(([x, y], i) => { rect(c, x, y - 4, 6, 4, '#c0603a'); rect(c, x + 1, y - 8, 4, 4, i === 1 ? '#f0a0c0' : '#5cb83f'); });
    WINDOWS.forEach(([x, y, w, h]) => c.clearRect(x, y, w, h));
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
  const STARS = Array.from({ length: 34 }, (_, i) => [20 + ((i * 37) % 176), 10 + ((i * 53) % 18)]);   // v0.12.0 첫 창(x 20~52)에도 하늘이 보이게 범위를 넓힘

  function drawSky(c, hour, now) {
    const [top, bot] = skyAt(hour);
    c.save();
    c.beginPath(); WINDOWS.forEach(([x, y, w, h]) => c.rect(x, y, w, h)); c.clip();
    const gr = c.createLinearGradient(0, 10, 0, 36); gr.addColorStop(0, top); gr.addColorStop(1, bot);
    c.fillStyle = gr; c.fillRect(16, 6, 184, 34);
    const night = hour >= 19.8;
    if (night) {
      STARS.forEach(([x, y], i) => { if ((Math.floor(now / 400) + i) % 5) rect(c, x, y, 1, 1, '#fff8d8'); });
      rect(c, 172, 13, 6, 6, '#f4ecd0'); rect(c, 171, 14, 8, 4, '#f4ecd0'); rect(c, 174, 14, 2, 2, '#d8ccb0');
      rect(c, 186, 20, 3, 3, '#e8a8c8');
    } else {
      const t = Math.max(0, Math.min(1, (hour - 8) / 11));
      const sx = 28 + t * 164, sy = 30 - Math.sin(t * Math.PI) * 18;
      rect(c, sx - 2, sy - 3, 5, 7, '#fff4c0'); rect(c, sx - 3, sy - 2, 7, 5, '#fff4c0');
    }
    // 먼 산과 숲 (두 겹)
    const far = night ? '#2a2a50' : mix('#7aa0b8', top.startsWith('rgb') ? '#7aa0b8' : top, 0.3);
    c.fillStyle = far;
    for (let x = 16; x < 200; x += 2) c.fillRect(x, 28 + Math.round(Math.sin(x / 9) * 3), 2, 12);
    c.fillStyle = night ? '#1a2a30' : '#5a8a4a';
    for (let x = 16; x < 200; x += 3) c.fillRect(x, 32 + ((x * 7) % 5), 3, 8);
    c.restore();
    WINDOWS.forEach(([x, y, w, h]) => { rect(c, x + w / 2 - 1, y, 2, h, '#c98d4b'); rect(c, x, y + h / 2 - 1, w, 2, '#c98d4b'); });
  }

  function text(c, str, x, y, col, align) {
    c.font = '8px Galmuri7, Galmuri9, monospace';
    c.textBaseline = 'top';
    c.textAlign = align || 'center';
    c.fillStyle = '#2a1a14';
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => c.fillText(str, x + dx, y + dy));
    c.fillStyle = col;
    c.fillText(str, x, y);
  }
  // 이름표: 어두운 판 위에 밝은 글씨 (확대돼도 읽히게)
  function plate(c, str, x, y, col) {
    c.font = '8px Galmuri7, Galmuri9, monospace'; c.textBaseline = 'top'; c.textAlign = 'center';
    const w = Math.ceil(c.measureText(str).width) + 4;
    rect(c, Math.round(x - w / 2), y - 1, w, 10, 'rgba(40,22,12,0.82)');
    c.fillStyle = col || '#fff2c8'; c.fillText(str, x, y);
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
  // ───────────────────────── 가구 그리기 (위에서 내려다본 스타일: 윗면 + 앞면) ─────────────────────────
  function chair(c, x, y, back) {
    rect(c, x + 1, y + 1, 6, 6, '#d9a35a'); rect(c, x + 1, y + 6, 6, 1, '#8a5a2a'); rect(c, x + 2, y + 2, 4, 1, '#ecc07a');
    if (back === 'l') rect(c, x, y, 2, 8, '#8a5a2a'); else if (back === 'r') rect(c, x + 6, y, 2, 8, '#8a5a2a');
    else if (back === 't') rect(c, x, y, 8, 2, '#8a5a2a'); else rect(c, x, y + 6, 8, 2, '#8a5a2a');
  }
  function drawCloth(c, it) {
    const px = it.x * CELL, py = it.y * CELL;
    const [cx, cy, cw, chh] = it.rot ? [px, py + 9, 24, 18] : [px + 8, py + 1, 24, 17];
    rect(c, cx - 1, cy + chh + 5, cw + 2, 1, 'rgba(40,20,10,0.35)');
    rect(c, cx, cy, cw, chh, '#f6f3ea'); rect(c, cx, cy, cw, 1, '#ffffff'); rect(c, cx + 1, cy + chh - 1, cw - 2, 1, '#dcd8c8');
    const vip = it.type === 'tableVip';
    rect(c, cx, cy + chh, cw, 5, vip ? '#6a2f8a' : '#2b8c93'); rect(c, cx, cy + chh, cw, 1, vip ? '#f2c94c' : '#c9c5b5');
    for (let x = 2; x < cw; x += 5) rect(c, cx + x, cy + chh + 1, 2, 4, vip ? '#8a4fb0' : '#3aa0a6');
    if (vip) { rect(c, cx, cy, cw, 1, '#f2c94c'); rect(c, cx + 2, cy + 2, 2, 2, '#f2c94c'); rect(c, cx + cw - 4, cy + 2, 2, 2, '#f2c94c'); }
    rect(c, cx + (cw >> 1) - 1, cy + (chh >> 1) - 1, 3, 4, '#e0a040'); rect(c, cx + (cw >> 1) - 1, cy + (chh >> 1) - 3, 3, 2, '#e0507a');
  }
  function drawKitchen(c, it, now, hot) {
    const px = it.x * CELL, py = it.y * CELL, [w, h] = L.size(it), vert = !!it.rot;
    rect(c, px, py, w * CELL, h * CELL, '#b8c2ca'); rect(c, px, py, w * CELL, 1, '#e4eaee');
    const slots = Math.max(w, h) >> 1, kinds = ['stove', 'board', 'pot'];
    for (let i = 0; i < slots; i++) {
      const rx = vert ? px : px + i * 16, ry = vert ? py + i * 16 : py, k = kinds[i % 3];
      rect(c, rx + (vert ? 0 : 15), ry + (vert ? 15 : 0), vert ? 16 : 1, vert ? 1 : 16, '#98a2aa');
      if (k === 'stove') {
        [[3, 3], [9, 3], [3, 9], [9, 9]].slice(0, 4).forEach(([bx, by], n) => {
          rect(c, rx + bx, ry + by, 4, 4, '#2a2a30');
          const lit = hot && n < 2;
          if (lit) { const f = (Math.floor(now / 90) + n) % 3; rect(c, rx + bx, ry + by, 4, 4, ['#ffd060', '#ff9a30', '#e04a20'][f]); rect(c, rx + bx + 1, ry + by + 1, 2, 2, '#fff2a0'); }
          else rect(c, rx + bx + 1, ry + by + 1, 2, 2, '#4a4a56');
        });
      } else if (k === 'board') {
        rect(c, rx + 2, ry + 2, 12, 11, '#e0b070'); rect(c, rx + 2, ry + 12, 12, 1, '#9a6a3a');
        rect(c, rx + 4, ry + 4, 3, 2, '#e8742a'); rect(c, rx + 8, ry + 6, 3, 2, '#5cb83f'); rect(c, rx + 5, ry + 9, 4, 2, '#f2c94c'); rect(c, rx + 12, ry + 3, 1, 6, '#d0d8e0');
      } else {
        rect(c, rx + 3, ry + 3, 10, 9, '#5a6a7a'); rect(c, rx + 2, ry + 3, 12, 2, '#8a9aaa'); rect(c, rx + 4, ry + 6, 2, 4, '#7a8a9a'); rect(c, rx + 1, ry + 6, 2, 2, '#3a4a5a'); rect(c, rx + 13, ry + 6, 2, 2, '#3a4a5a');
        if (hot) for (let n = 0; n < 3; n++) rect(c, rx + 5 + n * 3 + (Math.floor(now / 300 + n) % 2), ry - 1 - ((now / 70 + n * 7) % 9), 1, 2, 'rgba(255,255,255,0.65)');
      }
    }
    rect(c, px, py + h * CELL - 3, w * CELL, 3, '#6a7480'); rect(c, px + w * CELL - 2, py, 2, h * CELL, vert ? '#98a2aa' : 'rgba(0,0,0,0)');
  }
  function drawRegister(c, it, todo, now) {
    const px = it.x * CELL, py = it.y * CELL, [w, h] = L.size(it), vert = !!it.rot;
    rect(c, px, py, w * CELL, h * CELL, '#d9a060'); rect(c, px, py, w * CELL, 1, '#f0c890');
    const slots = Math.max(w, h) >> 1;
    for (let i = 0; i < slots; i++) {
      const rx = vert ? px : px + i * 16, ry = vert ? py + i * 16 : py;
      if (i % 2 === 0) { rect(c, rx + 2, ry + 2, 12, 9, '#3a3a44'); rect(c, rx + 3, ry + 3, 10, 3, '#8ad0a0'); rect(c, rx + 3, ry + 7, 10, 2, '#f2c94c'); }
      else { rect(c, rx + 3, ry + 4, 10, 6, '#c98d4b'); rect(c, rx + 5, ry + 5, 3, 3, '#f2c94c'); rect(c, rx + 9, ry + 6, 3, 3, '#ffe58a'); rect(c, rx + 11, ry + 1, 3, 3, todo && Math.floor(now / 250) % 2 ? '#ff6a5a' : '#e0b040'); }
    }
    rect(c, px, py + h * CELL - 4, w * CELL, 4, '#8a5a32');
  }
  function drawDecor(c, it, lit) {
    const px = it.x * CELL, py = it.y * CELL;
    if (it.type === 'plant') {
      rect(c, px + 3, py + 10, 10, 6, '#c0603a'); rect(c, px + 3, py + 10, 10, 2, '#e07a4a');
      rect(c, px + 2, py + 2, 12, 9, '#4aa034'); rect(c, px + 4, py, 8, 4, '#5cb83f'); rect(c, px + 5, py + 3, 3, 3, '#9be06a'); rect(c, px + 10, py + 5, 2, 2, '#f0a0c0');
    } else if (it.type === 'barrel') {
      rect(c, px + 1, py + 1, 14, 15, '#8a5a32'); rect(c, px + 2, py + 1, 3, 15, '#a8723e'); rect(c, px + 11, py + 1, 3, 15, '#6a4426');
      rect(c, px, py + 4, 16, 2, '#5a5a66'); rect(c, px, py + 11, 16, 2, '#5a5a66'); rect(c, px + 2, py, 12, 2, '#6a4426');
    } else if (it.type === 'lamp') {
      rect(c, px + 3, py + 4, 2, 11, '#5c3a1e'); rect(c, px + 1, py + 14, 6, 2, '#3a2416'); rect(c, px, py, 8, 5, lit ? '#ffd27a' : '#c9a070'); rect(c, px + 2, py + 1, 4, 2, lit ? '#fff2c0' : '#e0c090');
    } else if (it.type === 'rug') {
      const [w, h] = L.size(it), pw = w * CELL, ph = h * CELL;
      rect(c, px, py, pw, ph, '#8a3a4a'); rect(c, px + 2, py + 2, pw - 4, ph - 4, '#c0606a'); rect(c, px + 4, py + 4, pw - 8, ph - 8, '#d98a8a');
      for (let x = 6; x < pw - 6; x += 6) rect(c, px + x, py + 5, 2, ph - 10, '#e8b0a0');
    }
  }
  // 보물상자: 오늘 뽑을 게 남았으면 금빛으로 반짝이며 통통 뛴다 (눌러서 뽑기)
  function drawChest(c, it, ready, now) {
    const px = it.x * CELL, py = it.y * CELL - (ready ? Math.floor(now / 260) % 2 : 0);
    rect(c, px + 1, it.y * CELL + 14, 14, 2, 'rgba(40,20,10,0.35)');
    rect(c, px + 1, py + 7, 14, 8, '#8a5a2a'); rect(c, px + 1, py + 7, 14, 1, '#c08a4a'); rect(c, px + 1, py + 14, 14, 1, '#5a3a1a');
    rect(c, px + 1, py + 2, 14, 6, '#a8723e'); rect(c, px + 2, py + 1, 12, 2, '#c08a4a'); rect(c, px + 1, py + 2, 14, 1, '#d9a35a');
    rect(c, px + 1, py + 7, 14, 1, '#f2c94c'); rect(c, px + 3, py + 2, 2, 13, '#f2c94c'); rect(c, px + 11, py + 2, 2, 13, '#f2c94c');
    rect(c, px + 7, py + 7, 2, 3, '#3a2416'); rect(c, px + 7, py + 8, 2, 1, '#f6d88a');
    if (ready) for (let n = 0; n < 3; n++) { const t = (now / 400 + n * 0.33) % 1; if (t < 0.6) rect(c, px + 2 + n * 5, py - 2 - Math.floor(t * 8), 1, 1, '#fff2a0'); }
  }
  function drawDoor(c, it, open) {
    const px = it.x * CELL;
    rect(c, px - 1, 6, 26, 34, '#5c3a1e'); rect(c, px + 1, 8, 22, 32, '#9a6234'); rect(c, px + 11, 8, 2, 32, '#6a4426');
    rect(c, px + 3, 12, 7, 10, '#f6d88a'); rect(c, px + 14, 12, 7, 10, '#f6d88a'); rect(c, px + 3, 16, 7, 1, '#6a4426'); rect(c, px + 14, 16, 7, 1, '#6a4426');
    rect(c, px + 8, 28, 2, 2, '#f2c94c'); rect(c, px + 14, 28, 2, 2, '#f2c94c');
    rect(c, px + 8, 24, 8, 4, '#3a2416'); rect(c, px + 9, 25, 6, 2, open ? '#6cc24a' : '#e08a4a');
    rect(c, px + 2, 42, 20, 5, '#8a3a2a'); for (let x = 3; x < 21; x += 4) rect(c, px + x, 43, 2, 3, '#b85a3a');
  }
  // 가구 하나가 차지하는 화면 사각형(집기·외곽선용). 테이블은 의자 포함
  SC.boundsOf = (it) => { const r = L.rectPx(it); return it.type === 'door' ? { x1: r.x1 - 1, y1: 6, x2: r.x2 + 1, y2: 48 } : r; };
  const LABEL = { door: '입구', kitchen: '조리대', register: '계산대', chest: '보물상자', tableVip: '귀빈석' };

  // v0.12.0 식당 안 상인: 정비 때만 입구 쪽 통로에 서 있다. 눌러서 상점을 연다. 희귀 상인은 확률로 방문
  SC.MERCH = { shop: { cx: 100, name: '상인' }, rare: { cx: 176, name: '희귀 상인' } };
  SC.merchantRect = (k) => { const cx = SC.MERCH[k].cx; return { x1: cx - 16, y1: 22, x2: cx + 16, y2: 49 }; };
  function drawMerchant(c, k, now) {
    const S = window.AWR_SPR, cx = SC.MERCH[k].cx, rare = k === 'rare', bob = Math.floor(now / 500) % 2;
    const spr = S.person({ type: 'human', skin: '#e0a878', hair: rare ? '#d8d0e8' : '#4a2a1a', cloth: rare ? '#6a3a9a' : '#2f6a4a', apron: true });
    rect(c, cx - 8, 46, 16, 2, 'rgba(58,36,22,0.3)');
    c.drawImage(spr, Math.round(cx - spr.width / 2), 45 - spr.height - bob);
    // 가판대: 줄무늬 차양 + 나무 카운터 + 물건
    for (let i = 0; i < 7; i++) rect(c, cx - 14 + i * 4, 26, 4, 4, i % 2 ? '#fbf7ee' : (rare ? '#9446cc' : '#d84a3a'));
    rect(c, cx - 14, 30, 28, 1, 'rgba(40,22,12,0.4)'); rect(c, cx - 14, 26, 1, 21, '#5c3a1e'); rect(c, cx + 13, 26, 1, 21, '#5c3a1e');
    rect(c, cx - 13, 40, 26, 7, '#8a5a2a'); rect(c, cx - 13, 40, 26, 1, '#c08a4a'); rect(c, cx - 13, 46, 26, 1, '#5a3a1a');
    ['#e8823a', '#6cc24a', '#f2c94c', '#d84a3a'].forEach((col, i) => rect(c, cx - 11 + i * 6, 37, 4, 3, rare ? ['#d070e0', '#70c0f0', '#f2c94c', '#e04a8a'][i] : col));
    if (rare) for (let n = 0; n < 3; n++) { const t = (now / 500 + n * 0.33) % 1; rect(c, cx - 10 + n * 10, 24 - Math.floor(t * 8), 1, 1, '#fff2a0'); }
    plate(c, SC.MERCH[k].name, cx, 13, rare ? '#e8c8ff' : '#fff2c8');
  }
  SC.merchantAt = (clientX, clientY) => {
    const { x, y } = SC.toLocal(clientX, clientY);
    return ['shop', 'rare'].find((k) => { if (!SC.MERCH[k].on) return false; const r = SC.merchantRect(k); return x >= r.x1 && x <= r.x2 && y >= r.y1 - 12 && y <= r.y2; }) || null;
  };

  // view: { hour, customers, tickets(map), cooking, techId, staff, seats, open, fever, me, carry, ..., edit }
  SC.render = (view) => {
    const c = SC.ctx;
    if (!c || !SC.D) return;
    const now = performance.now();
    c.clearRect(0, 0, W, H);
    drawSky(c, view.hour, now);
    c.drawImage(SC.back, 0, 0);
    const lit = view.hour >= 17.5 || view.hour < 7, ed = view.edit, held = ed && ed.heldId;
    drawLantern(c, 72, 4, lit); drawLantern(c, 242, 4, lit);
    SC.MERCH.shop.on = !!view.merchant; SC.MERCH.rare.on = !!view.rareMerchant;
    if (view.merchant && !view.edit) drawMerchant(c, 'shop', now);
    if (view.rareMerchant && !view.edit) drawMerchant(c, 'rare', now);
    const items = SC.items.filter((i) => i.id !== held), S = window.AWR_SPR;
    items.filter((i) => i.type === 'door').forEach((i) => drawDoor(c, i, view.open));
    items.filter((i) => i.type === 'rug').forEach((i) => drawDecor(c, i, lit));
    // y 순서로 가구와 사람을 함께 그린다 (앞쪽 가구가 뒤쪽 사람을 가림)
    const q = [];
    const kit = items.find((i) => i.type === 'kitchen'), reg = items.find((i) => i.type === 'register'), door = items.find((i) => i.type === 'door');
    items.forEach((it) => {
      const r = L.rectPx(it);
      if (L.isTable(it)) {
        const [a, b] = L.seatsOf(it);
        if (it.rot) { q.push({ y: a[1] - 1, f: () => chair(c, it.x * CELL + 8, it.y * CELL, 't') }, { y: r.y2 - 1, f: () => drawCloth(c, it) }, { y: b[1] + 1, f: () => chair(c, it.x * CELL + 8, it.y * CELL + 32, 'b') }); }
        else q.push({ y: a[1] - 1, f: () => chair(c, it.x * CELL, it.y * CELL + 8, 'l') }, { y: a[1] - 1, f: () => chair(c, it.x * CELL + 32, it.y * CELL + 8, 'r') }, { y: r.y2 - 1, f: () => drawCloth(c, it) });
      } else if (it === kit) q.push({ y: r.y2 - 1, f: () => drawKitchen(c, it, now, !!view.cooking) });
      else if (it === reg) q.push({ y: r.y2 - 1, f: () => drawRegister(c, it, !!view.registerTodo, now) });
      else if (it.type === 'chest') q.push({ y: r.y2 - 1, f: () => drawChest(c, it, !!view.chestReady, now) });
      else if (it.type === 'plant' || it.type === 'barrel' || it.type === 'lamp') q.push({ y: r.y2 - 1, f: () => drawDecor(c, it, lit) });
    });
    if (view.staff && kit) {
      const st = S.person({ type: 'staff', skin: '#8ac04a', hair: '#3a2a1a', cloth: '#7a5a3a' }), kr = L.rectPx(kit);
      q.push({ y: kr.y1 + 11, f: () => c.drawImage(st, Math.round((kr.x1 + kr.x2) / 2 - st.width / 2), kr.y1 + 11 - st.height - (view.staffBusy ? Math.floor(now / 150) % 2 : 0)) });
    }
    if (door) { const dcx = door.x * CELL + 12, dir = dcx > 128 ? 1 : -1; q.push({ y: 47, f: () => drawCat(c, dcx + dir * 26 - 5, 47, now) }); }
    const people = view.customers.filter((cu) => cu.state !== 'gone').map((cu) => ({ y: cu.y, cu })).concat(view.me ? [{ y: view.me.y + 0.1, me: view.me }] : []);
    const tops = new Map();
    q.concat(people).sort((a, b) => a.y - b.y).forEach((e) => {
      if (e.f) e.f(); else tops.set(e, e.me ? drawMe(c, e.me, now, view) : drawCustomer(c, e.cu, now));
    });
    // 조명
    if (view.hour >= 17 && view.hour < 19) { c.fillStyle = `rgba(255,140,60,${0.12 * ((view.hour - 17) / 2)})`; c.fillRect(0, 0, W, H); }
    else if (view.hour >= 19) {
      const a = Math.min(0.42, 0.12 + (view.hour - 19) * 0.15);
      c.fillStyle = `rgba(24,30,80,${a})`; c.fillRect(0, 0, W, H);
      c.save(); c.globalCompositeOperation = 'lighter';
      [[72, 14, 44], [242, 14, 40], [128, 70, 70]].concat(items.filter((i) => i.type === 'lamp').map((i) => [i.x * CELL + 4, i.y * CELL + 4, 28])).forEach(([x, y, r]) => {
        const g = c.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(255,200,110,0.30)'); g.addColorStop(1, 'rgba(255,200,110,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      });
      c.restore();
    } else if (view.hour < 10) { c.fillStyle = 'rgba(255,240,200,0.06)'; c.fillRect(0, 0, W, H); }
    if (view.fever) { c.fillStyle = `rgba(255,120,40,${0.08 + 0.05 * Math.sin(now / 120)})`; c.fillRect(0, 0, W, H); }
    drawZones(c, view, now, items);
    // 말풍선
    people.forEach((e) => { if (!e.me) drawCustomerUI(c, e.cu, tops.get(e).top, now, view); });
    if (view.me && view.prompt) {
      const mine = people.find((e) => e.me), top = tops.get(mine).top;
      const w = Math.max(20, view.prompt.length * 7 + 8), px = Math.max(2, Math.min(W - w - 2, Math.round(view.me.x - w / 2))), py = Math.max(2, top - (view.carry && view.carry.length ? 30 : 20));
      rect(c, px - 1, py - 1, w + 2, 12, '#3a2416'); rect(c, px, py, w, 10, '#fff2a0');
      text(c, view.prompt, px + w / 2, py + 1, '#3a2416');
    }
    if (ed) drawEdit(c, ed, now);
    SC.floaters = SC.floaters.filter((f) => now - f.t0 < 1300);
    SC.floaters.forEach((f) => { const k = (now - f.t0) / 1300; text(c, f.str, f.x, f.y - 22 - k * 16, f.col); });
  };
  // 구역 이름표: 조리대·계산대·입구. 할 일이 있으면 테두리가 반짝인다
  function drawZones(c, view, now, items) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 180);
    [['kitchen', view.kitchenTodo, view.at === 'kitchen'], ['register', view.registerTodo, view.at === 'register']].forEach(([k, todo, here]) => {
      const it = items.find((i) => i.type === k);
      if (!it || view.edit) return;
      const r = L.rectPx(it);
      if (todo || here) { c.strokeStyle = todo ? `rgba(255,224,112,${0.6 + 0.4 * pulse})` : 'rgba(255,240,200,0.7)'; c.lineWidth = 1; c.strokeRect(r.x1 - 1.5, r.y1 - 1.5, r.x2 - r.x1 + 3, r.y2 - r.y1 + 3); }
      if (view.me) plate(c, SC.ZONES[k].label, Math.max(14, Math.min(W - 14, (r.x1 + r.x2) / 2)), Math.max(41, r.y1 - 11), todo ? '#ffe070' : '#fff2c8');
    });
  }
  // 꾸미기 화면: 격자, 입구 통로, 가구 이름, 집은 가구(고스트)
  function drawEdit(c, ed, now) {
    c.strokeStyle = 'rgba(255,255,255,0.13)'; c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= W; x += CELL) { c.moveTo(x + 0.5, 48); c.lineTo(x + 0.5, H); }
    for (let y = 48; y <= H; y += CELL) { c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); }
    c.stroke();
    c.fillStyle = 'rgba(255,240,160,0.10)'; c.fillRect(0, 40, W, 8);
    SC.items.forEach((it) => {
      if (it.id === ed.heldId) return;
      const r = SC.boundsOf(it), on = ed.hoverId === it.id;
      if (on) { c.strokeStyle = '#fff2a0'; c.lineWidth = 1; c.strokeRect(r.x1 + 0.5, r.y1 + 0.5, r.x2 - r.x1 - 1, r.y2 - r.y1 - 1); }
      if (LABEL[it.type] && it.type !== 'door') plate(c, LABEL[it.type], (r.x1 + r.x2) / 2, r.y1 - 11 < 41 ? r.y2 + 2 : r.y1 - 11, on ? '#fff2a0' : '#ffffff');
    });
    plate(c, '입구 통로', 30, 41, '#fff2c8');
    const g = ed.ghost;
    if (!g) return;
    const probe = { type: g.type, x: g.x, y: g.y, rot: g.rot }, r = SC.boundsOf(probe), col = g.ok ? '106,194,74' : '224,74,58';
    c.fillStyle = `rgba(${col},${0.28 + 0.08 * Math.sin(now / 150)})`; c.fillRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
    c.strokeStyle = `rgb(${col})`; c.lineWidth = 1; c.strokeRect(r.x1 + 0.5, r.y1 + 0.5, r.x2 - r.x1 - 1, r.y2 - r.y1 - 1);
    c.save(); c.globalAlpha = 0.78;
    const t = { ...probe, id: -1 };
    if (L.isTable(t)) { if (t.rot) { chair(c, t.x * CELL + 8, t.y * CELL, 't'); chair(c, t.x * CELL + 8, t.y * CELL + 32, 'b'); } else { chair(c, t.x * CELL, t.y * CELL + 8, 'l'); chair(c, t.x * CELL + 32, t.y * CELL + 8, 'r'); } drawCloth(c, t); }
    else if (g.type === 'kitchen') drawKitchen(c, t, now, false);
    else if (g.type === 'register') drawRegister(c, t, false, now);
    else if (g.type === 'chest') drawChest(c, t, false, now);
    else if (g.type === 'door') drawDoor(c, t, false);
    else drawDecor(c, t, false);
    c.restore();
    if (!g.ok && g.reason) text(c, g.reason, Math.max(40, Math.min(W - 40, (r.x1 + r.x2) / 2)), Math.max(49, r.y1 - 10), '#ffb0a0');
  }
  // 편집용: 화면 좌표 → 타일, 그 자리의 가구 찾기 (앞쪽에 그려진 것 우선, 러그는 맨 뒤)
  // 보물상자를 눌렀나
  SC.chestAt = (clientX, clientY) => { const r = SC.D && SC.D.chest; if (!r) return false; const { x, y } = SC.toLocal(clientX, clientY); return x >= r.x1 - 3 && x <= r.x2 + 3 && y >= r.y1 - 6 && y <= r.y2 + 3; };
  SC.tileAt = (clientX, clientY) => { const p = SC.toLocal(clientX, clientY); return { tx: Math.floor(p.x / CELL), ty: Math.floor(p.y / CELL), x: p.x, y: p.y }; };
  SC.itemAt = (clientX, clientY) => {
    const { x, y } = SC.toLocal(clientX, clientY);
    const hit = SC.items.filter((it) => { const r = SC.boundsOf(it); return x >= r.x1 && x < r.x2 && y >= r.y1 && y < r.y2; });
    hit.sort((a, b) => (a.type === 'rug') - (b.type === 'rug') || SC.boundsOf(b).y2 - SC.boundsOf(a).y2);
    return hit[0] || null;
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
    for (const k of ['kitchen', 'register']) if (SC.zoneDist(x, y, k) <= 3) return { kind: k, x, y };
    return { kind: 'floor', x, y };
  };

  SC.init = (cv) => {
    SC.cv = cv; SC.ctx = cv.getContext('2d');
    cv.width = W; cv.height = H;
    SC.ctx.imageSmoothingEnabled = false;
    SC.back = makeBack();
  };
  SC.floater = (x, y, str, col, big) => { SC.floaters.push({ x, y, str, col: col || '#fff2a0', t0: performance.now(), big: !!big }); };
  SC.setLayout(L.ensure(null, 2).items);   // main.js가 저장된 배치로 바로 덮어쓴다

  window.AWR_SCENE = SC;
})();
