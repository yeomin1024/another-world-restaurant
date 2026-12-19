// VERSION: v0.11.0 — 2026-12-19 — 보물상자(뽑기) 가구, 특수 효과 가구(귀빈석 테이블·화분·스탠드·러그·와인 통: 좌석별 인내심·팁 배율 seatFx), 테이블 종류(table 플래그) 일반화
// v0.10.0 — 2026-12-19 — 식당 배치(격자 8px) 순수 로직: 가구 목록·충돌·길 막힘 검사·좌석/구역 계산·자동 배치 (UMD, 노드 테스트 가능)
// 좌표는 타일(8px) 단위. 아이템 = { id, type, x, y, rot } (x,y = 왼쪽 위 타일, rot 0|1: 1이면 가로세로가 바뀐다)
// 규칙: 벽(0~4행)·입구 통로(5행)에는 가구를 둘 수 없고, 입구에서 모든 좌석·조리대·계산대까지 걸어갈 길이 반드시 있어야 한다.
// 연구·교육용 게임 로직이며 금융 조언이 아니다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AWR_LAYOUT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CELL = 8, COLS = 32, ROWS = 18, WALL_ROWS = 5, AISLE = 5, FIRST_ROW = 6;
  const REACH_SEAT = 20, REACH_STATION = 10;   // 좌석: 발 위치에서 20px 안, 조리대·계산대: 가장자리 10px 안까지 걸어갈 수 있어야 한다
  // 가구 목록. cost 가 있으면 [꾸미기]에서 살 수 있는 장식(실제 효과 없음, 꾸미기용), solid=false 는 위를 걸을 수 있다
  const TYPES = {
    door: { name: '입구', w: 3, h: 1, solid: false, fixed: true },
    kitchen: { name: '조리대', w: 6, h: 2, solid: true, fixed: true, rotatable: true },
    register: { name: '계산대', w: 4, h: 2, solid: true, fixed: true, rotatable: true },
    chest: { name: '보물상자', w: 2, h: 2, solid: true, fixed: true },
    table: { name: '테이블', w: 5, h: 3, solid: true, fixed: true, rotatable: true, table: true },
    // 아래는 상점에서 파는 특수 효과 가구. fx: 좌석 효과(patience 인내심 배율, tip 팁 배율), r: 효과가 닿는 거리(px). 효과는 최대 patience ×1.4 · tip ×1.5까지만 쌓인다
    tableVip: { name: '귀빈석 테이블', w: 5, h: 3, solid: true, rotatable: true, table: true, cost: 400, fx: { patience: 1.2, tip: 1.3 }, r: 0, desc: '앉은 손님 인내심 +20% · 팁 +30% (좌석 2개 추가)' },
    plant: { name: '화분', w: 2, h: 2, solid: true, cost: 120, fx: { patience: 1.06 }, r: 24, desc: '곁 좌석 손님 인내심 +6%' },
    lamp: { name: '스탠드', w: 1, h: 2, solid: true, cost: 150, fx: { tip: 1.06 }, r: 28, desc: '곁 좌석 손님 팁 +6%' },
    barrel: { name: '와인 통', w: 2, h: 2, solid: true, cost: 100, fx: { tip: 1.04, patience: 1.03 }, r: 24, desc: '곁 좌석 손님 팁 +4% · 인내심 +3%' },
    rug: { name: '러그', w: 4, h: 3, solid: false, cost: 200, floor: true, rotatable: true, fx: { patience: 1.04, tip: 1.04 }, r: 8, desc: '위·곁 좌석 손님 인내심 +4% · 팁 +4%' },
  };
  const isTable = (it) => !!TYPES[it.type].table;
  const FX_CAP = { patience: 1.4, tip: 1.5 };
  const DECOR = Object.keys(TYPES).filter((k) => TYPES[k].cost);
  const size = (it) => { const t = TYPES[it.type]; return it.rot && t.rotatable ? [t.h, t.w] : [t.w, t.h]; };
  const rectPx = (it) => { const [w, h] = size(it); return { x1: it.x * CELL, y1: it.y * CELL, x2: (it.x + w) * CELL, y2: (it.y + h) * CELL }; };
  const distToRect = (px, py, r) => Math.hypot(Math.max(r.x1 - px, 0, px - r.x2), Math.max(r.y1 - py, 0, py - r.y2));
  // 테이블 좌석(앉은 손님의 발 위치) 두 곳: 가로(rot 0)면 왼쪽·오른쪽 의자, 세로(rot 1)면 위·아래 의자
  const seatsOf = (it) => it.rot
    ? [[it.x * CELL + 12, (it.y + 1) * CELL], [it.x * CELL + 12, (it.y + 5) * CELL]]
    : [[it.x * CELL + 4, (it.y + 2) * CELL], [(it.x + 4) * CELL + 4, (it.y + 2) * CELL]];

  // 기본 배치 (테이블은 3열 × 2행 자리 순서대로 채운다)
  const TABLE_SLOTS = [[1, 7], [8, 7], [1, 12], [8, 12], [15, 7], [15, 12]];
  const DEFAULTS = { door: { x: 26, y: 4, rot: 0 }, kitchen: { x: 30, y: 7, rot: 1 }, register: { x: 24, y: 14, rot: 0 }, chest: { x: 21, y: 8, rot: 0 } };
  const FIXED = ['door', 'kitchen', 'register', 'chest'];

  function grid(items, skipId) {
    const g = new Uint8Array(COLS * ROWS);
    for (let y = 0; y < WALL_ROWS; y++) for (let x = 0; x < COLS; x++) g[y * COLS + x] = 1;
    items.forEach((it) => {
      if (it.id === skipId || !TYPES[it.type].solid) return;
      const [w, h] = size(it);
      for (let j = it.y; j < it.y + h; j++) for (let i = it.x; i < it.x + w; i++) if (i >= 0 && j >= 0 && i < COLS && j < ROWS) g[j * COLS + i] = 1;
    });
    return g;
  }
  // 입구 앞에서 시작해 걸어갈 수 있는 칸을 모두 찾는다 (4방향)
  function flood(g, door) {
    const seen = new Uint8Array(COLS * ROWS), q = [];
    const push = (i, j) => { if (i < 0 || j < 0 || i >= COLS || j >= ROWS || seen[j * COLS + i] || g[j * COLS + i]) return; seen[j * COLS + i] = 1; q.push([i, j]); };
    for (let i = door.x; i < door.x + 3; i++) push(i, AISLE);
    for (let h = 0; h < q.length; h++) { const [i, j] = q[h]; push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); }
    return seen;
  }
  // 배치 검사: { ok, reason }
  function validate(items, skipId) {
    const door = items.find((i) => i.type === 'door');
    if (!door) return { ok: false, reason: '입구가 없어요' };
    for (const it of items) {
      const t = TYPES[it.type], [w, h] = size(it);
      if (!t) return { ok: false, reason: '알 수 없는 가구' };
      if (it.type === 'door') { if (it.y !== 4 || it.x < 0 || it.x + w > COLS) return { ok: false, reason: '입구는 위쪽 벽에만 둘 수 있어요', id: it.id }; continue; }
      if (it.x < 0 || it.x + w > COLS || it.y < FIRST_ROW || it.y + h > ROWS) return { ok: false, reason: '식당 밖이에요', id: it.id };
    }
    for (let a = 0; a < items.length; a++) {
      for (let b = a + 1; b < items.length; b++) {
        const A = items[a], B = items[b];
        if (A.type === 'door' || B.type === 'door') continue;
        const ta = TYPES[A.type], tb = TYPES[B.type];
        if (!((ta.solid && tb.solid) || (ta.floor && tb.floor))) continue;   // 러그는 다른 가구 아래에 깔 수 있다
        const [aw, ah] = size(A), [bw, bh] = size(B);
        if (A.x < B.x + bw && B.x < A.x + aw && A.y < B.y + bh && B.y < A.y + ah) return { ok: false, reason: '다른 가구와 겹쳐요', id: A.id };
      }
    }
    const g = grid(items, skipId), seen = flood(g, door);
    const near = (test, r) => { for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (seen[j * COLS + i] && test(i * CELL + 4, j * CELL + 4) <= r) return true; return false; };
    for (const it of items) {
      if (it.id === skipId) continue;
      if (isTable(it)) for (const [sx, sy] of seatsOf(it)) if (!near((x, y) => Math.hypot(x - sx, y - sy), REACH_SEAT)) return { ok: false, reason: '의자 옆으로 걸어갈 길이 막혀요', id: it.id };
      if (it.type === 'kitchen' || it.type === 'register' || it.type === 'chest') { const r = rectPx(it); if (!near((x, y) => distToRect(x, y, r), REACH_STATION)) return { ok: false, reason: `${TYPES[it.type].name}로 갈 길이 막혀요`, id: it.id }; }
    }
    return { ok: true, reason: '' };
  }
  const nextId = (items) => items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
  // 빈 곳 찾기 (위→아래, 왼→오). 못 찾으면 null
  function findSpot(items, type, rot) {
    const probe = { id: nextId(items), type, x: 0, y: 0, rot: rot || 0 };
    const [w, h] = size(probe);
    for (let y = FIRST_ROW; y + h <= ROWS; y++) for (let x = 0; x + w <= COLS; x++) {
      probe.x = x; probe.y = y;
      if (validate(items.concat([{ ...probe }])).ok) return { x, y, rot: probe.rot };
    }
    return null;
  }
  // 저장에 배치가 없거나 테이블이 모자라면 채운다 (가게 확장으로 테이블이 늘면 빈 자리에 자동으로 놓인다). 새 배열을 돌려준다
  function ensure(layout, nTables) {
    let items = layout && Array.isArray(layout.items) ? layout.items.map((i) => ({ ...i })) : [];
    FIXED.forEach((tp) => { if (!items.some((i) => i.type === tp)) items.push({ id: nextId(items), type: tp, ...DEFAULTS[tp] }); });
    if (!validate(items).ok) items = items.filter((i) => TYPES[i.type] && (TYPES[i.type].cost || i.type === 'table'));   // 망가진 저장: 고정 가구만 기본으로 되돌린다
    FIXED.forEach((tp) => { if (!items.some((i) => i.type === tp)) items.push({ id: nextId(items), type: tp, ...DEFAULTS[tp] }); });
    let have = items.filter((i) => i.type === 'table').length;
    while (have < nTables) {
      let spot = TABLE_SLOTS.map(([x, y]) => ({ x, y, rot: 0 })).find((s) => validate(items.concat([{ id: nextId(items), type: 'table', ...s }])).ok);
      if (!spot) spot = findSpot(items, 'table', 0) || findSpot(items, 'table', 1);
      if (!spot) break;
      items.push({ id: nextId(items), type: 'table', ...spot }); have++;
    }
    if (!validate(items).ok) { items = []; FIXED.forEach((tp) => items.push({ id: nextId(items), type: tp, ...DEFAULTS[tp] })); for (let k = 0; k < nTables; k++) items.push({ id: nextId(items), type: 'table', x: TABLE_SLOTS[k][0], y: TABLE_SLOTS[k][1], rot: 0 }); }
    return { items };
  }
  // 옮기기/돌리기: 성공하면 새 목록, 실패하면 이유
  function move(items, id, x, y, rot) {
    const it = items.find((i) => i.id === id);
    if (!it) return { ok: false, reason: '가구를 찾을 수 없어요' };
    const t = TYPES[it.type];
    const next = items.map((i) => (i.id === id ? { ...i, x, y: it.type === 'door' ? 4 : y, rot: t.rotatable ? (rot ? 1 : 0) : 0 } : i));
    const v = validate(next);
    return v.ok ? { ok: true, items: next } : v;
  }
  function add(items, type, x, y, rot) {
    if (!TYPES[type] || !TYPES[type].cost) return { ok: false, reason: '살 수 없는 가구' };
    const next = items.concat([{ id: nextId(items), type, x, y, rot: TYPES[type].rotatable && rot ? 1 : 0 }]);
    const v = validate(next);
    return v.ok ? { ok: true, items: next } : v;
  }
  const remove = (items, id) => { const it = items.find((i) => i.id === id); return it && TYPES[it.type].cost ? items.filter((i) => i.id !== id) : null; };
  // 장면·게임이 쓰는 파생 값: 좌석, 입구, 조리대·계산대 사각형, 줄 서는 자리
  function derive(items) {
    const door = items.find((i) => i.type === 'door'), kit = items.find((i) => i.type === 'kitchen'), reg = items.find((i) => i.type === 'register');
    const seats = [], seatFx = [], decor = items.filter((i) => TYPES[i.type].fx && !isTable(i));
    items.filter(isTable).forEach((t) => seatsOf(t).forEach((s) => {
      const fx = { patience: 1, tip: 1 }, own = TYPES[t.type].fx;
      if (own) { fx.patience *= own.patience || 1; fx.tip *= own.tip || 1; }
      decor.forEach((d) => { const T = TYPES[d.type]; if (distToRect(s[0], s[1], rectPx(d)) <= T.r) { fx.patience *= T.fx.patience || 1; fx.tip *= T.fx.tip || 1; } });
      fx.patience = Math.min(FX_CAP.patience, Math.round(fx.patience * 1000) / 1000); fx.tip = Math.min(FX_CAP.tip, Math.round(fx.tip * 1000) / 1000);
      seats.push(s); seatFx.push(fx);
    }));
    const dcx = door.x * CELL + 12, rg = rectPx(reg), kr = rectPx(kit), ch = items.find((i) => i.type === 'chest');
    const dir = dcx > 128 ? -1 : 1;
    const below = rg.y2 + 10 <= 142;
    return {
      seats, seatFx, chest: ch ? rectPx(ch) : null, door: { x: dcx, y: 44 }, kitchen: kr, register: rg, grid: grid(items),
      queuePos: (i) => ({ x: Math.max(8, Math.min(248, dcx + dir * (16 + i * 12))), y: 47 }),
      payPos: (i) => ({ x: Math.min(246, rg.x1 + 6 + i * 12), y: below ? rg.y2 + 8 : rg.y1 - 2 }),
    };
  }
  return { isTable, CELL, COLS, ROWS, WALL_ROWS, AISLE, FIRST_ROW, TYPES, DECOR, TABLE_SLOTS, size, rectPx, distToRect, seatsOf, validate, ensure, move, add, remove, findSpot, derive, grid, flood };
});
