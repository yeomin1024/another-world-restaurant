// VERSION: v0.6.0 — 컵(마실것) 그림, 논레시피 그림 추가 (v0.4.0 — 2026-12-18 — dish()가 변형 레시피 id('base~extra')도 원래 레시피 그림으로 찾음
// v0.2.0: 튜토리얼 안내역 고양이 얼굴(catface) 추가
// v0.1.0: 문자 격자 → 픽셀 스프라이트 (자동 외곽선·황금 변이·손님 생성)
// 모든 그림은 이 파일에서 직접 그린 오리지널 픽셀 아트다. 외부 이미지 없음.
// 격자 글자 = 팔레트 키, '.' = 투명, 's' = 외곽선을 두르지 않는 픽셀(김·반짝이).
(function () {
  'use strict';
  const OUTLINE = '#3a2416';
  const BASE_PAL = { k: '#2a1a14', w: '#ffffff', g: '#9a9a9a', y: '#f2c94c', s: 'rgba(255,255,255,0.75)' };

  const T = {
    // ── 재료 ──
    root: ['....d..d....', '...dfd.fd...', '....edde....', '...caaaab...', '...ckaakb...', '...aaaaab...', '....aaab....', '....acab....', '.....aab....', '.....ab.....', '......b.....'],
    potato: ['............', '...caaaa....', '..caaaaab...', '.caabaaaab..', '.aaaaaabab..', '.abaaaaaab..', '..aaaaabb...', '...bbbbb....'],
    onion: ['.....d......', '.....dd.....', '....cca.....', '...caaab....', '..caaaaab...', '..caacaab...', '..aaaaaab...', '...aaabb....', '....e.e.....'],
    sack: ['....d..d....', '.....dd.....', '....dddd....', '...caaaaa...', '..caaaaaab..', '..aawwwaab..', '..aawaaaab..', '..aawwwaab..', '..aaaaaabb..', '...bbbbbb...'],
    steak: ['............', '...caaaaa...', '..caccaaab..', '.caawaaaaab.', '.aaaawaaaab.', '.aaaaaawaab.', '.aaaaaaaabb.', '..abbbbbbb..'],
    slime: ['............', '.....cc.....', '....caac....', '...caaaab...', '..cakaakab..', '..aaaaaaab..', '.aaaawaaabb.', '.abbbbbbbbb.'],
    crystal: ['.....c......', '....cab.....', '...caaab....', '..ccaaabb...', '..caaaabb...', '...caabb....', '....abb.....', '.....b......'],
    leaf: ['......d.....', '.....dfd....', '....dfdde...', '...dfdde.d..', '..dfdde.dfd.', '...ddedfde..', '....eedde...', '.....ee.....', '.....e......'],
    drumstick: ['........ww..', '.......wwww.', '........ww..', '.......ab...', '....caab....', '...caaaab...', '..caaaaab...', '..aaaaaab...', '..aaaaabb...', '...abbbb....'],
    fish: ['............', '....caaa....', '..ccaaaaa.d.', '.akaaaaaaadd', 'aaaaaaaaaddd', '.abbbbbbaadd', '..bbbbbbb.d.', '....bbbb....'],
    pepper: ['........e...', '.......de...', '......caad..', '.....caab...', '.....aab....', '....caab....', '....aab.....', '...aab......', '..aab.......', '..ab........', '.b..........'],
    round: ['.....e......', '.....ed.....', '...caeaa....', '..ccaaaab...', '..caaaaab...', '..aaaaaab...', '..aaaaabb...', '...aaabb....', '....bbb.....'],
    bottle: ['.....kk.....', '.....kk.....', '.....ww.....', '....wccw....', '...wwwwwg...', '...wddddg...', '...wdwwdg...', '...wddddg...', '...wwwwwg...', '....gggg....'],
    mushroom: ['....aaaa....', '..aacwcaaa..', '.acaaaawaab.', '.aaawaaaaab.', '..bbbbbbbb..', '....dfdd....', '....dfde....', '....dfde....', '...edddee...'],
    berry: ['....dddd....', '...dfddde...', '...acaaab...', '..acwaawab..', '..aaaawaab..', '...awaaab...', '...aaaabb...', '....aabb....', '.....bb.....'],
    clam: ['............', '....aaaa....', '..acacacab..', '.acacacacab.', '.aaaaaaaaab.', '.abababababb', '..wwwwwwww..', '...bbbbbb...'],
    truffle: ['............', '....aaa.....', '..aacaaab...', '.acaaabaab..', '.aaabaaaab..', '.aaaaaabab..', '..abaaabb...', '...bbbbb....'],
    tentacle: ['..aa........', '.acab.......', '.aaab.......', '..aaab......', '..awaab.....', '...aaab.....', '...awaab....', '....aaaab...', '....awaaab..', '.....aaaab..', '......abb...'],
    honey: ['....kkkk....', '....gggg....', '...caaaaa...', '..caaaaaab..', '..cddddddb..', '..adwdddab..', '..addddddb..', '..aaaaaabb..', '...bbbbbb...'],
    wheat: ['..d..d..d...', '.dfd.fd.fd..', '..de.de.de..', '.dfd.fd.fd..', '..de.de.de..', '...dddddd...', '....eeee....', '....dddd....', '...d.dd.d...', '..d..dd..d..'],
    egg: ['....aaa.....', '...caaab....', '..caadaab...', '..cdaaaab...', '..aaaadab...', '..adaaaab...', '..aaadabb...', '...abbbb....'],
    // ── 요리 ──
    bowl: ['...s...s....', '....s...s...', '..acadacda..', '.eaadacaade.', '.feeeeeeeee.', '..feeeeeee..', '...eeeeee...', '....eeee....'],
    plate: ['............', '....caaa....', '..ccaaaaab..', '..aaaaaabbd.', '.waaaaabbddw', 'wwwwwwwwwwww', '.gwwwwwwwwg.', '..gggggggg..'],
    skewer: ['..........g.', '.........g..', '......cab...', '.....caab...', '.....aabg...', '....dfd.....', '...ddddg....', '...ddd......', '..cabg......', '.caab.......', '.aab........', 'g...........'],
    pie: ['............', '....d..d....', '..caddcaad..', '.caaaaaaaab.', '.aafafafaab.', '.bfbfbfbfbb.', '..bbbbbbbb..'],
    jelly: ['.....d......', '....cac.....', '...caaab....', '...aaaab....', '..caaaaab...', '..aaaaabb...', '.wwwwwwwwww.', '..gggggggg..'],
    bread: ['............', '....caaa....', '..ccaaaaab..', '.cawacawaab.', '.aaaaaaaaab.', '.abbbbbbbbb.', '..bbbbbbbb..'],
    cup: ['............', '..wwwwwwww..', '..waaaaaaw.d', '..waacaaaw.d', '..waaaaaaw.d', '...waaaaw.d.', '...wwwwww...', '..gggggggg..'],
    omelet: ['............', '...caaaaa...', '..ccaaaaab..', '.acaadaaaab.', '.aaaaaaaabb.', 'wwbbbbbbbbww', '.gwwwwwwwwg.', '..gggggggg..'],
    // ── 아이콘 ──
    coin: ['..bbbb..', '.baaaab.', 'bacaaaab', 'bacbbaab', 'bacaaaab', 'baaaaabb', '.baaabb.', '..bbbb..'],
    star: ['...ab...', '...ab...', 'aaacaaab', '.aacaab.', '..aaab..', '.aab.ab.', '.ab...b.'],
    heart: ['.aa..aa.', 'acaaaaab', 'acaaaaab', '.aaaaab.', '..aaab..', '...ab...'],
    orb: ['..aaaa..', '.acaaab.', 'acaaaaab', 'aaaaaaab', '.aaaaab.', '..bbbb..', '.dddddd.'],
    bag: ['...bb...', '..b..b..', '...bb...', '.caaaab.', 'caaaaaab', 'aaacaaab', 'aaaaaabb', '.bbbbbb.'],
    // v0.2.0 튜토리얼 안내역 '수호묘 치즈' 얼굴 (장면 속 잠자는 고양이와 같은 털색)
    catface: ['.a............a.', '.aa..........aa.', '.aba........aba.', '.abaa.dddd.aaba.', '.aaaaaadaaaaaaa.', 'aaaaaaaaaaaaaaaa', 'daakwaaaaaaakwad', 'aaakkaaaaaaakkaa', 'daaaacceeccaaaad', 'aaaaccccccccaaaa', '.aaacckcckccaaa.', '..aaaccccccaaa..', '...aaaaaaaaaa...', '..s..........s..'],
    question: ['..aaaa..', '.aa..aa.', '.....aa.', '....aa..', '...aa...', '...aa...', '........', '...aa...'],
  };

  const ICON_PAL = {
    coin: { a: '#f2c94c', b: '#b8862a', c: '#fff2a0' },
    star: { a: '#f2c94c', b: '#c9902a', c: '#fff2a0' },
    starOff: { a: '#8a7a6a', b: '#5a4a3a', c: '#a89a8a' },
    heart: { a: '#e04a5a', b: '#a02a3a', c: '#ff9aa0' },
    orb: { a: '#8ad0f0', b: '#3a8ab0', c: '#ffffff', d: '#8a5a2a' },
    bag: { a: '#c9a070', b: '#8a6a3a', c: '#e8d0a0' },
    question: { a: '#c9b08a' },
    catface: { a: '#e8923a', b: '#f4b0a0', c: '#ffe2b8', d: '#c06a20', e: '#e0607a' },
  };
  const GOLD_PAL = { a: '#f2c94c', b: '#b8862a', c: '#fff4b0', d: '#e8b030', e: '#a07818', f: '#fff0a0', w: '#fff8d8', k: '#7a5218' };

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    return '#' + [ch(n >> 16), ch((n >> 8) & 255), ch(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  // 격자 → 캔버스 (1px 외곽선 포함)
  function build(rows, pal, outline) {
    const P = Object.assign({}, BASE_PAL, pal);
    const h = rows.length, w = Math.max(...rows.map((r) => r.length));
    const cv = document.createElement('canvas');
    cv.width = w + 2; cv.height = h + 2;
    const ctx = cv.getContext('2d');
    const solid = Array.from({ length: h + 2 }, () => new Array(w + 2).fill(false));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x] || '.';
        if (ch === '.' || !P[ch]) continue;
        ctx.fillStyle = P[ch];
        ctx.fillRect(x + 1, y + 1, 1, 1);
        if (ch !== 's') solid[y + 1][x + 1] = true;
      }
    }
    if (outline !== false) {
      ctx.fillStyle = outline || OUTLINE;
      for (let y = 0; y < h + 2; y++) {
        for (let x = 0; x < w + 2; x++) {
          if (solid[y][x]) continue;
          const n = (yy, xx) => yy >= 0 && yy < h + 2 && xx >= 0 && xx < w + 2 && solid[yy][xx];
          if (n(y - 1, x) || n(y + 1, x) || n(y, x - 1) || n(y, x + 1)) ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return cv;
  }

  const cache = new Map();
  const urls = new Map();
  function get(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }

  function ing(id, golden) {
    const D = window.AWR_DATA;
    const it = D.INGREDIENTS.find((i) => i.id === id);
    if (!it) return icon('question');
    return get(`ing:${id}:${golden ? 'g' : ''}`, () => build(T[it.spr], golden ? Object.assign({}, it.pal, GOLD_PAL) : it.pal));
  }
  function dish(rid) {
    const D = window.AWR_DATA;
    if (String(rid).startsWith('nr~')) return get('dish:nr', () => build(T[D.NR_DISH.spr], D.NR_DISH.pal));   // v0.6.0 논레시피
    const r = D.RECIPES.find((x) => x.id === String(rid).split('~')[0]);   // 변형 레시피(이상한 ○○)는 원래 레시피 그림을 쓴다
    if (!r) return icon('question');
    return get(`dish:${r.id}`, () => build(T[r.spr], r.pal));
  }
  function icon(name, palName) {
    return get(`icon:${name}:${palName || ''}`, () => build(T[name], ICON_PAL[palName || name] || {}));
  }
  function silhouette(rid) {
    const D = window.AWR_DATA;
    const r = D.RECIPES.find((x) => x.id === rid);
    const flat = {};
    'abcdefgkwy'.split('').forEach((k) => { flat[k] = '#6a5040'; });
    flat.s = 'rgba(0,0,0,0)';
    return get(`sil:${rid}`, () => build(T[r.spr], flat, '#4a3424'));
  }

  // ── 손님·셰프 스프라이트 (10×14 기본 격자를 종족별로 고친다) ──
  const BODY = [
    '...hhhh...', '..hhhhhh..', '..hssssh..', '..skssks..', '..ssssss..', '...ssss...',
    '..cccccc..', '.sccccccs.', '.sccccccs.', '..cddddc..', '..pppppp..', '..pp..pp..', '..pp..pp..', '.kkk..kkk.',
  ];
  function personRows(look) {
    let r = BODY.map((row) => row.split(''));
    const set = (y, x, ch) => { if (r[y]) r[y][x] = ch; };
    const line = (y, str) => { r[y] = str.split(''); };
    switch (look.type) {
      case 'elf': set(2, 1, 's'); set(2, 8, 's'); set(1, 0, 's'); set(1, 9, 's'); set(4, 2, 'h'); set(4, 7, 'h'); break;
      case 'dwarf':
        line(0, '...gggg...'); line(1, '..gggggg..'); line(4, '..hsssshh.'); line(5, '..hhhhhh..'); line(6, '..hhhhhh..'); line(7, '.shhhhhhs.');
        r.splice(11, 1); break;
      case 'orc': line(0, '....hh....'); line(1, '..shhhhs..'); line(5, '...wssw...'); break;
      case 'noble': line(0, '..y.yy.y..'); line(1, '..yyyyyy..'); line(6, '..cyyyyc..'); break;
      case 'adventurer': line(0, '...gggg...'); line(1, '..gggggg..'); line(2, '..gssssg..'); set(5, 9, 'y'); set(6, 9, 'g'); set(7, 9, 'g'); break;
      case 'critic':
        line(0, '.xxxxxxxx.'); line(4, '..wsssswh.'); line(5, '..wwwwww..'); line(6, '..cwwwwc..');
        r = [' ....x.....', '....xx....', '...xxx....', '..xxxxx...'].map((s) => s.trim().padEnd(10, '.').split('')).concat(r);
        break;
      case 'goblin': set(2, 0, 's'); set(2, 1, 's'); set(2, 8, 's'); set(2, 9, 's'); r.splice(10, 1); r.splice(11, 1); break;
      case 'king':
        line(0, '..y.yy.y..'); line(1, '..yyyyyy..'); line(4, '..wsssswh.'); line(5, '...wwww...');
        [6, 7, 8, 9, 10, 11].forEach((y) => { set(y, 0, 'r'); set(y, 9, 'r'); }); break;
      case 'princess':
        line(0, '...yxxy...'); line(4, '.hssssssh.'); line(9, '..cccccc..'); line(10, '.cccccccc.'); line(11, '.cccccccc.'); line(12, 'cccccccccc'); line(13, '..kk..kk..'); break;
      case 'witch':
        line(0, 'xxxxxxxxxx'); line(4, '.hssssssh.'); line(5, '.hhssssh..');
        r = ['....xx....', '...xxx....', '..xxxx....'].map((s) => s.split('')).concat(r); break;
      case 'troll': line(0, '..........'); line(1, '...hhhh...'); line(5, '..wsssssw.'); break;
      case 'chef':
        line(1, '..hhhhhh..'); line(6, '..wwwwww..'); line(7, '.swwwwwws.'); line(8, '.swwddwws.'); line(9, '..wddddw..');
        r = ['..wwwwww..', '.wwwwwwww.', '..wwwwww..'].map((s) => s.split('')).concat(r); break;
      case 'staff':
        set(2, 0, 's'); set(2, 1, 's'); set(2, 8, 's'); set(2, 9, 's'); line(7, '.swwwwwws.'); line(8, '.swwwwwws.'); r.splice(10, 1); r.splice(11, 1); break;
      default: if (look.apron) { line(8, '.swwwwwws.'); line(9, '..wwwwww..'); }
    }
    return r.map((row) => row.join(''));
  }
  function person(look) {
    const key = `p:${look.type}:${look.skin}:${look.hair}:${look.cloth}:${look.apron ? 1 : 0}`;
    return get(key, () => build(personRows(look), {
      h: look.hair, s: look.skin, c: look.cloth, d: shade(look.cloth, 0.7), p: look.pants || '#4a3a3a',
      x: look.acc || '#4a3a8a', r: '#b02a2a', k: '#2a1a14', w: '#fbf7ee', g: '#a8b0b8', y: '#f2c94c',
    }));
  }

  function url(cv) {
    if (!urls.has(cv)) urls.set(cv, cv.toDataURL());
    return urls.get(cv);
  }
  // DOM용 <img> 태그 문자열. size = 화면 픽셀 크기
  function img(cv, size, cls) {
    const w = Math.round(size * (cv.width / Math.max(cv.width, cv.height)));
    const h = Math.round(size * (cv.height / Math.max(cv.width, cv.height)));
    return `<img class="spr ${cls || ''}" src="${url(cv)}" width="${w}" height="${h}" alt="">`;
  }

  window.AWR_SPR = { build, ing, dish, icon, silhouette, person, url, img, shade, T };
})();
