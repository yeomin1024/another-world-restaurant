// VERSION: v0.7.0 — 2026-12-18 — 장보기 단계를 '파밍 뽑기(하루 1회 무료) → 상점에서 필요한 만큼 사기' 두 단계로 나눔, 끝 인사에 의뢰·평판 레벨 안내
// v0.6.0 — 2026-12-18 — 연구 안내에 논레시피·단서 50% 미만 반영 (v0.4.0 — 연구 안내를 '구성 재료+맛내는 재료·단서' 방식으로 수정
// v0.3.0: 새 흐름에 맞춰 문구·강조 대상 수정 (필요한 만큼 사기, 재료+조리법 연구, 가게 닫기, 메뉴별 반응)
// v0.2.0: 첫 플레이 안내 튜토리얼 (단계별 강조·대화창·건너뛰기·장사 중 일시정지)
// 연구/학습용 프로토타입의 일부. 게임 상태는 건드리지 않고, main.js가 넘겨준 api로 읽기·탭 전환만 한다.
// 진행 위치는 G.tut = { i, mark } 로 게임 상태 안에 저장된다 → 저장·이어하기·핫리로드에도 이어진다.
(function () {
  'use strict';

  // ── 단계 정의 ──
  // phase : 이 단계가 보일 게임 단계. 현재 단계와 다르면 그 단계가 맞는 다음 단계로 건너뛴다.
  // target: 강조할 요소를 돌려주는 함수 (없으면 강조 없음)
  // next  : true면 '다음' 버튼으로 넘어간다
  // until : (G, mark) => true가 되면 자동으로 넘어간다
  // wait  : 대화창을 숨기고 until만 기다린다
  // pause : 장사 중이면 이 단계를 읽는 동안 시간을 멈춘다
  // enter : 단계에 들어갈 때 한 번 (탭 전환·기준값 기록)
  const q = (s) => document.querySelector(s);
  const STEPS = [
    { id: 'intro', phase: 'prep', next: true,
      text: () => '어서 와요, 새 주인님! 저는 이 식당을 지키는 수호묘 치즈예요. 처음엔 메뉴 하나(구운 땅굴감자)로 시작해요. 하루는 아침 준비 → 장사 → 밤 정산 순서로 흘러가요.' },
    { id: 'hud', phase: 'prep', next: true, target: () => q('#hud .hud-stats'),
      text: (api) => `위쪽 표시줄이에요. 금화, 평판 레벨(손님 호감도가 쌓이면 올라요), 이번 주에 갚을 빚이 보여요. 7일째 밤까지 ${api.loanText()}를 모아야 해요! 소리·기록은 [설정]에 있어요.` },
    { id: 'farm', phase: 'prep', target: () => q('.farm-go'),
      enter: (api) => api.setTab('market'),
      until: (G, mark, api) => api.farmDraws() >= 3,
      text: (api) => `먼저 재료 모으기! 밭·목장·바다에서 하루에 한 번 무료로 재료를 뽑아요. [한 번에 뽑기]를 누르면 세 곳을 슬롯머신처럼 한꺼번에 돌려요. 처음엔 낮은 등급 몇 가지만 나오고, 스테이지가 오르면 종류가 늘어요. 재료에 마우스를 올리면 어디서 얻는지 보여요.` },
    { id: 'buy', phase: 'prep', target: () => q('.need-box'),
      enter: (api, mark, G) => { api.setTab('shop'); mark.spent = G.ds.spent; },
      until: (G, mark, api) => G.ds.spent > (mark.spent || 0) || api.needBuy() === 0,
      text: () => '뽑기로 모자란 재료는 [상점]에서 사요. 여기엔 오늘 메뉴에 필요한 재료만 모았어요. [필요한 만큼 사기]를 눌러 보세요. 상점은 평판 레벨이 오를수록 더 좋은 재료를 팔아요.' },
    { id: 'menuTab', phase: 'prep', target: () => q('[data-act=tab][data-id=menu]'),
      until: (G, mark, api) => api.tab() === 'menu',
      text: () => '잘했어요! 이번엔 [메뉴판] 탭을 눌러 보세요.' },
    { id: 'menu', phase: 'prep', next: true, target: () => { const r = q('.tab-body [data-act=menuPrice]'); return r && r.closest('.card'); },
      enter: (api) => api.setTab('menu'),
      text: () => '오늘 팔 요리와 가격이에요. 처음 가격은 평균가이고, 평균가의 50~150% 안에서 조절할 수 있어요. 싸면 손님 호감도가 오르고 비싸면 내려가요. 아래 막대는 손님 반응 확률이에요. 내일부터는 어제 손님 반응과 조언도 나와요.' },
    { id: 'research', phase: 'prep', next: true, target: () => q('[data-act=tab][data-id=research]'),
      text: () => '[연구] 탭에서는 재료와 조리법(굽기·썰기·끓이기…)을 골라 새 레시피를 찾아요. 단서는 손님이 가끔 재료 일부만 귀띔해 줘요. 레시피에 없는 재료를 섞으면 “이상한 ○○”, 어느 레시피도 아니면 개성이 있는 논레시피가 돼요(대히트일 수도, 실패작일 수도!). 조리법은 [상점]에서 더 살 수 있어요. 오늘은 일단 장사부터!' },
    { id: 'start', phase: 'prep', target: () => q('[data-act=startService]'),
      until: (G) => G.phase === 'service',
      text: () => '준비 끝! [장사 시작]을 눌러 가게 문을 열어요.' },
    { id: 'waitTicket', phase: 'service', target: () => q('#stage .frame'),
      until: (G) => !!(G.svc && G.svc.tickets.length),
      text: () => '손님이 들어오고 있어요. 손님 머리 위 막대는 인내심이에요. 다 떨어지면 화내며 떠나니까 서둘러야 해요. 주문이 들어오면 알려 드릴게요.' },
    { id: 'cook', phase: 'service', pause: true, target: () => q('.ticket:not([disabled])'),
      until: (G) => !!(G.svc && G.svc.cooking) || G.ds.served > 0,
      text: () => '주문이 들어왔어요! 주문표를 누르거나 숫자키 [1]을 눌러 요리를 시작하세요. 이 말을 읽는 동안은 시간이 멈춰 있어요.' },
    { id: 'minigame', phase: 'service', target: () => q('#station'),
      until: (G) => G.ds.served > 0,
      text: () => '요리의 조리법 수만큼 미니게임이 나와요(굽기·썰기 등). 모두 해야 요리가 완성돼요. 화면 안내대로 [Space]·클릭·화살표 키를 누르세요. 금색 칸에 맞추면 PERFECT! 내 요리를 기다리는 손님은 인내심이 줄지 않아요.' },
    { id: 'sale', phase: 'service', next: true, pause: true, target: () => q('#svc-top .combo'),
      text: () => '첫 판매예요! 조리 등급·재료 궁합·트렌드가 차례로 곱해져서 값이 올라가요. PERFECT를 모아 피버 게이지를 채우면 잠깐 동안 판매가 ×2!' },
    { id: 'solo', phase: 'service', next: true, pause: true,
      text: () => '이제 혼자 해 봐요. 위쪽 숫자는 남은 재료로 만들 수 있는 그릇 수예요. 재료가 다 떨어지면 가게가 자동으로 닫히고, [가게 닫기]로 일찍 마칠 수도 있어요.' },
    { id: 'waitNight', phase: 'service', wait: true, until: (G) => G.phase === 'night' },
    { id: 'night', phase: 'night', next: true, target: () => q('#panel .reactions') || q('#panel'),
      text: () => '하루 결산이에요. [오늘 얻은 것]에는 단서·파밍 재료가 모여 있고, [메뉴별 손님 반응]이 제일 중요해요! 요리마다 얼마나 팔렸고 만족했는지, 내일 뭘 고치면 좋을지 알려 줘요. 내일 아침에도 다시 보여 드려요.' },
    { id: 'sleep', phase: 'night', target: () => q('[data-act=sleep]'),
      until: (G) => G.phase === 'prep' && G.day >= 2,
      text: () => '[잠자리에 들기]를 누르면 자동 저장되고 다음 날 아침이 와요.' },
    { id: 'end', phase: 'prep', next: true,
      text: (api) => `튜토리얼 끝! 매일 아침 [한 번에 뽑기]를 잊지 마세요. 위쪽 [의뢰]를 깨면 바로 보상을 받고, 평판 레벨이 오르면 상점 재료·가게 확장이 새로 열려요. [메뉴판] 맨 위 어제 손님 반응을 보고 가격을 고치고, 7일째 밤 빚 상환(${api.loanText()})도 잊지 말아요. 오늘부터 강화·가게 탭도 열렸어요. 화이팅이에요, 주인님!` },
  ];

  function create(api) {
    // api: { G(), tab(), setTab(id), loanText(), needBuy(), farmDraws(), face(), log, onDone(reason), reduced }
    const root = q('#tut'), spot = root.querySelector('.tut-spot'), box = root.querySelector('.tut-box');
    const elText = box.querySelector('.tut-text'), elStep = box.querySelector('.tut-step'), elPause = box.querySelector('.tut-pause');
    const elNext = box.querySelector('[data-act=tutNext]');
    box.querySelector('.tut-face').innerHTML = api.face();
    let shown = -1, full = '', typeT = null, scrolledFor = -1;

    const st = () => { const G = api.G(); return G && G.tut; };
    const step = () => { const t = st(); return t ? STEPS[t.i] : null; };
    const visibleSteps = STEPS.filter((s) => !s.wait).length;

    function enter(i) {
      const G = api.G();
      G.tut.i = i; G.tut.mark = {};
      const s = STEPS[i];
      if (s.enter) s.enter(api, G.tut.mark, G);
      api.log.info('TUTORIAL', '단계 진입', { step: s.id, index: `${i + 1}/${STEPS.length}`, phase: G.phase });
    }
    function start() {
      const G = api.G();
      G.tut = { i: 0, mark: {} };
      api.log.info('TUTORIAL', '튜토리얼 시작', { steps: STEPS.length });
      enter(0);
      sync();
    }
    function end(reason) {
      const G = api.G(), s = step();
      if (G) G.tut = null;
      api.log.info('TUTORIAL', reason === 'skip' ? '튜토리얼 건너뜀' : '튜토리얼 완료', { at: s ? s.id : '-' });
      hide();
      api.onDone(reason);
    }
    // 현재 단계가 지금 게임 단계와 맞지 않으면(예: 장사가 끝나 버림) 맞는 다음 단계로 이동
    function realign() {
      const G = api.G(), t = st();
      let s = STEPS[t.i];
      let guard = 0;
      while (s && guard++ < STEPS.length) {
        if (s.until && s.until(G, t.mark, api)) { if (t.i + 1 >= STEPS.length) { end('done'); return false; } enter(t.i + 1); s = STEPS[t.i]; continue; }
        if (s.phase && s.phase !== G.phase) {
          const j = STEPS.findIndex((x, k) => k > t.i && x.phase === G.phase);
          if (j < 0) { end('done'); return false; }
          api.log.info('TUTORIAL', '게임 단계가 바뀌어 건너뜀', { from: s.id, to: STEPS[j].id });
          enter(j); s = STEPS[t.i]; continue;
        }
        break;
      }
      return true;
    }
    // 매 UI 틱·행동 뒤에 부른다: 조건 확인 → 대화창 갱신 → 위치 갱신
    function sync() {
      const G = api.G();
      if (!G || !G.tut) { hide(); return; }
      if (!realign()) return;
      const s = step();
      const modalOpen = !q('#modal').hidden;
      if (s.wait || modalOpen) { root.hidden = true; return; }
      root.hidden = false;
      if (shown !== G.tut.i) {
        shown = G.tut.i;
        const n = STEPS.slice(0, shown + 1).filter((x) => !x.wait).length;
        elStep.textContent = `${n}/${visibleSteps}`;
        elNext.hidden = !s.next;
        elNext.textContent = shown === STEPS.length - 1 ? '시작하기 ▶' : '다음 ▶';
        elPause.hidden = !s.pause;
        type(s.text(api));
      }
      elPause.hidden = !(s.pause && G.phase === 'service');
      layout();
    }
    function type(str) {
      full = str;
      clearInterval(typeT);
      if (api.reduced) { elText.textContent = full; return; }
      let n = 0;
      elText.textContent = '';
      typeT = setInterval(() => {
        n += 2;
        elText.textContent = full.slice(0, n);
        if (n >= full.length) clearInterval(typeT);
      }, 22);
    }
    function finishType() { clearInterval(typeT); elText.textContent = full; }

    function layout() {
      if (root.hidden) return;
      const s = step();
      const el = s && s.target ? s.target() : null;
      const r = el && el.getClientRects().length ? el.getBoundingClientRect() : null;
      const G = api.G();
      if (r && scrolledFor !== G.tut.i) {
        scrolledFor = G.tut.i;
        // 아래 고정 바(장사 시작 줄)와 장사 중 위에 고정되는 장면에 가리지 않도록 여유를 두고 판단
        const topSafe = G.phase === 'service' && innerWidth <= 900 ? (q('#stage') ? q('#stage').getBoundingClientRect().bottom : 0) : 0;
        if (r.top < topSafe + 8 || r.bottom > innerHeight - 110) el.scrollIntoView({ block: 'center', behavior: api.reduced ? 'auto' : 'smooth' });
      }
      if (r) {
        const pad = 6;
        Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
        spot.hidden = false;
      } else spot.hidden = true;
      // 대화창 위치: 넓은 화면은 장면 아래 시스템 창 자리, 좁은 화면은 강조 대상과 겹치지 않는 위/아래
      const feed = q('#stage .sysfeed');
      const fr = feed && feed.getClientRects().length ? feed.getBoundingClientRect() : null;
      box.style.left = box.style.right = box.style.top = box.style.bottom = box.style.width = '';
      if (fr && innerWidth > 900 && fr.height >= 120) {
        Object.assign(box.style, { left: `${fr.left}px`, width: `${fr.width}px`, top: `${Math.max(8, Math.min(fr.top, innerHeight - box.offsetHeight - 8))}px` });
      } else {
        const lower = r && (r.top + r.height / 2) > innerHeight * 0.5;
        Object.assign(box.style, lower ? { left: '8px', right: '8px', top: '8px' } : { left: '8px', right: '8px', bottom: '8px' });
      }
    }
    function hide() { root.hidden = true; shown = -1; scrolledFor = -1; clearInterval(typeT); }

    // '다음' 버튼: 타자 중이면 먼저 문장을 다 보여준다
    function next() {
      const G = api.G(), s = step();
      if (!s) return;
      if (elText.textContent.length < full.length) { finishType(); return; }
      if (!s.next) return;
      if (G.tut.i + 1 >= STEPS.length) { end('done'); return; }
      enter(G.tut.i + 1);
      sync();
    }
    box.querySelector('.tut-text').addEventListener('click', finishType);
    addEventListener('resize', () => layout());
    document.addEventListener('scroll', () => layout(), true);

    return {
      STEPS,
      start, next, sync, layout, hide,
      skip: () => end('skip'),
      active: () => !!st(),
      // 장사 중 '읽는 단계'에서는 시간을 멈춘다 (모달이 떠 있어 대화창이 숨었을 때는 멈추지 않음)
      paused: () => { const G = api.G(), s = step(); return !!(s && s.pause && G.phase === 'service' && !root.hidden); },
      current: () => { const s = step(); return s ? s.id : null; },
    };
  }

  window.AWR_TUT = { create, STEPS };
})();
