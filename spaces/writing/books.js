// 읽은 책: 진짜 표지로 꽂아 두고, 읽은 날·별점·느낌·문장을 적음. 책장의 '작품 | 읽은 책'에서 바꿈
import { config } from './config.js';
import { uid, today, num } from './data.js';
import { chip } from './panels.js';
import { findBooks } from './bookfind.js';
import { dayPick, dayLabel } from './daypick.js';

const STATES = Object.entries(config.books.states), RUNS = Object.entries(config.books.runs);
// 시리즈: vol = 몇 권까지 읽었는지 (없으면 한 권짜리 책), total = 전체 권수 (안 적어도 됨)
const volText = b => !b.vol ? '' : b.total ? `${num(b.vol)} / ${num(b.total)}권` : `${num(b.vol)}권까지`;
const VOL = /[\s,]+(?:vol\.?\s*|제\s*)?(\d{1,3})\s*권?$/i;      // '원피스 45', 'Slam Dunk, Vol. 1'
function setVol(b, n) {
  b.vol = n > 0 ? Math.min(n, 9999) : null;
  if (b.vol && b.total && b.vol > b.total) b.total = b.vol;
}
// 한 권 더. 처음 누르면 시리즈가 되고, 제목 끝의 권수는 떼어 냄
function oneMore(b) {
  const m = !b.vol && b.title.match(VOL);
  if (m) { b.title = b.title.slice(0, m.index); setVol(b, +m[1]); } else setVol(b, (b.vol ?? 0) + 1);
}
const dayText = d => dayLabel(d, true);      // 올해는 연도 빼고. 월까지만 적은 책은 '2024년 3월'

// { main: 왼쪽에 들어갈 것 }. tabs = '읽은 책 | 작품' 버튼
export async function createBooks(app, data, tabs) {
  const { h, ic } = app;
  let all = [], word = '';
  const list = h('div.w-bookrows'), total = h('span');
  const search = h('input', { placeholder: '책 찾기', 'aria-label': '내 책 찾기', type: 'search' });
  search.addEventListener('input', () => { word = search.value.trim().toLowerCase(); draw(); });

  // 표지: 내 사진 → 가져온 표지 → 제목이 적힌 색 표지
  function cover(b) {
    const el = h('span.w-jacket');
    const plain = () => { el.style.setProperty('--tone', config.covers[[...b.title].reduce((n, c) => n + c.charCodeAt(0), 0) % config.covers.length]); el.replaceChildren(h('b', { text: b.title }), h('em', { text: b.by })); };
    const show = (src, next) => { const img = h('img', { alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', src, onerror: next }); el.replaceChildren(img); };
    const web = () => b.cover ? show(b.cover, () => b.small && b.small !== b.cover ? show(b.small, plain) : plain()) : plain();
    if (b.photo) data.photo(b.id).then(src => src ? show(src, web) : web()); else web();
    return el;
  }
  const stars = n => n ? h('i.w-stars', { text: '★'.repeat(n), 'aria-label': `별 ${n}개` }) : null;

  function draw() {
    const hit = all.filter(b => !word || [b.title, b.by, b.note, b.lines].some(t => t?.toLowerCase().includes(word)));
    const done = hit.filter(b => b.state === 'done'), years = [...new Set(done.map(b => b.at?.slice(0, 4) ?? ''))].sort().reverse();
    const rows = [[config.books.states.now, hit.filter(b => b.state === 'now')], ...years.map(y => [y ? `${y}년` : '읽은 날을 안 적은 책', done.filter(b => (b.at?.slice(0, 4) ?? '') === y).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '') || b.made - a.made)]),
      [config.books.states.want, hit.filter(b => b.state === 'want')]].filter(r => r[1].length);
    list.replaceChildren(...rows.map(([name, books]) => h('section', {}, h('h2', {}, name, h('small', { text: ` ${num(books.reduce((n, b) => n + (b.state === 'done' && b.vol || 1), 0))}권` })),
      h('div.w-bookgrid', {}, ...books.map(b => h('div.w-bookslot', {}, h('button.w-bookitem', { onclick: () => open(b) }, cover(b), h('b', { text: b.title }), b.vol ? h('small.w-vol', { text: [volText(b), config.books.runs[b.run]].filter(Boolean).join(' · ') }) : null, h('small', { text: b.by }),
        h('small', {}, stars(b.stars), b.state === 'done' && b.at ? dayText(b.at) : b.state === 'now' && b.start ? `${dayText(b.start)}부터` : '')),
        b.vol && b.vol !== b.total ? app.tool('plus', `${b.title} 한 권 더 읽음`, async () => { oneMore(b); await data.saveBook(b); draw(); }) : null))))));
    if (!rows.length) list.append(h('div.w-ai', {}, ic('book'), h('p', { text: word ? '찾는 책이 없어요' : config.books.empty }), word ? null : h('button.w-btn.main', { text: '첫 책 추가하기', onclick: find })));
    total.textContent = `지금까지 ${num(all.reduce((n, b) => n + (b.state === 'want' ? 0 : b.vol ?? (b.state === 'done' ? 1 : 0)), 0))}권`;
  }
  const reload = async () => { all = await data.books(); draw(); };

  // ── 책 추가 ──
  async function askKey() {
    const old = await data.bookKey();
    const got = await app.choose('.w-keyhelp', '카카오 키 넣기', end => {
      const input = h('input.w-input', { placeholder: 'REST API 키 붙여 넣기', 'aria-label': 'REST API 키', autocomplete: 'off', spellcheck: 'false', maxlength: 80 });
      input.value = old;
      return [h('b', { text: '한국 책을 잘 찾으려면' }), h('p', { text: '카카오의 무료 키를 한 번만 넣으면 돼요.' }),
        h('ol', {}, h('li', {}, h('a', { href: 'https://developers.kakao.com/console/app', target: '_blank', rel: 'noopener noreferrer', text: '카카오 개발자 사이트' }), '에 카카오 계정으로 들어가요'), h('li', { text: '앱을 하나 만들어요 (이름은 아무거나)' }), h('li', { text: "그 앱의 '앱 키'에서 REST API 키를 복사해요" }), h('li', { text: '여기에 붙여 넣고 저장해요' })),
        input, h('p.w-hint', { text: '키는 이 컴퓨터에만 저장되고 깃허브, 백업 파일, 서버에는 들어가지 않아요. 다른 사람에게 주지 마세요.' }),
        h('div.w-buttons', {}, h('button.w-btn', { text: '취소', onclick: () => end(null) }), h('button.w-btn.main', { text: '저장', onclick: () => end({ key: input.value.trim() }) }))];
    });
    if (got) await data.setBookKey(got.key);
    return !!got;
  }
  async function find() {
    let key = await data.bookKey(), turn = 0, wait = 0;
    const picked = await app.choose('.w-find', '책 추가', end => {
      const input = h('input.w-input', { placeholder: '책 제목이나 작가', 'aria-label': '책 제목이나 작가', maxlength: 100 }), out = h('div.w-found'), foot = h('div.w-findfoot');
      const say = text => out.replaceChildren(h('p.w-empty', { text }));
      // 로그인해 있으면 서버가 대신 찾으므로 키가 필요 없음
      const drawFoot = () => app.server.ready() ? foot.replaceChildren(h('small', { text: '카카오 책 검색에서 찾아요' })) : foot.replaceChildren(h('small', { text: key ? '카카오 책 검색에서 찾아요' : '오픈 라이브러리에서 찾아요. 한국 책은 적게 나와요. 설정에서 로그인하면 키 없이 한국 책을 잘 찾아요' }),
        h('button.w-link', { text: key ? '카카오 키 바꾸기' : '내 키로 한국 책 찾기', onclick: async () => { if (await askKey()) { key = await data.bookKey(); drawFoot(); go(); } input.focus(); } }));
      const go = async () => {
        const w = input.value.trim(), my = ++turn;
        if (!w) { out.replaceChildren(); return; }
        const self = h('button.w-foundbook.w-self', { onclick: () => end({ title: w, by: '', publisher: '', isbn: '', cover: '', small: '' }) }, h('span.w-jacket', {}, ic('plus')), h('b', { text: `'${w}' 직접 추가` }), h('small', { text: '표지는 나중에 사진으로' }));
        if (!out.children.length || out.querySelector('.w-empty')) say('찾는 중이에요');
        try {
          const found = await findBooks(w, key, app.server);
          if (my !== turn) return;
          out.replaceChildren(...found.map(b => h('button.w-foundbook', { onclick: () => end(b) }, cover(b), h('b', { text: b.title }), h('small', { text: [b.by, b.publisher].filter(Boolean).join(' · ') }),
            all.some(x => b.isbn ? x.isbn === b.isbn : x.title === b.title && x.by === b.by) ? h('small.w-have', { text: '이미 있어요' }) : null)), self);
        } catch (e) {
          if (my !== turn) return;
          const viaServer = app.server.ready();
          out.replaceChildren(h('p.w-empty', { text: [401, 403].includes(e.status) ? (viaServer ? '서버에서 책을 찾지 못했어요. 설정에서 다시 로그인해 주세요.' : '카카오 키가 맞지 않아요. 아래에서 다시 넣어 주세요.') : e.status === 429 ? '오늘 찾을 수 있는 횟수를 다 썼어요. 내일 다시 되니, 지금은 직접 추가해 주세요.' : '지금은 책을 찾을 수 없어요. 인터넷을 확인하거나 직접 추가해 주세요.' }), self);
        }
      };
      input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(go, 450); });
      input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); clearTimeout(wait); go(); } });
      drawFoot();
      setTimeout(() => input.focus());
      return [h('b', { text: '책 추가' }), input, out, foot];
    });
    clearTimeout(wait); turn++;
    if (!picked || !list.isConnected) return;
    const b = { id: uid(), ...picked, state: 'done', at: null, stars: 0, note: '', lines: '', made: Date.now() };
    await data.saveBook(b); await reload();
    open(b);
  }

  // ── 책 하나. 고치는 대로 저장 ──
  async function open(b) {
    const mark = app.savedMark(), save = () => mark.wait(() => data.saveBook(b));      // 고칠 때마다 바로 저장하고 '저장됨' 표시
    const todo = await app.choose('.w-bookcard', b.title, end => {
      const pic = h('div'), states = h('div.w-chips', { role: 'group', 'aria-label': '읽은 상태' }), rate = h('div.w-rate', { role: 'group', 'aria-label': '별점' });
      const { days } = config.books;
      const day = dayPick(app, b.at, v => { b.at = v; save(); }, { label: '다 읽은 날', days }), dayRow = h('div.w-dayrow.w-dayline', {}, h('span', { text: '다 읽은 날' }), day.el);
      const begin = dayPick(app, b.start, v => { b.start = v; save(); }, { label: '읽기 시작한 날', days }), startRow = h('div.w-dayrow.w-dayline', {}, h('span', { text: '읽기 시작한 날' }), begin.el);
      const thisDay = () => days ? today() : today().slice(0, 7);
      const field = (key, name, hint) => { const t = h('textarea.w-input', { placeholder: hint, 'aria-label': name }); t.value = b[key] ?? ''; t.addEventListener('input', () => { b[key] = t.value; save(); }); return h('label.w-field', {}, h('span', { text: name }), t); };
      const name = h('input.w-itemname', { 'aria-label': '제목', maxlength: 120 });
      name.addEventListener('input', () => { b.title = name.value.trim() || b.title; save(); });
      const vols = h('div.w-dayrow'), runs = h('div.w-dayrow'), count = (key, label, hint) => {
        const i = h('input.w-input.w-count', { type: 'number', min: 0, max: 9999, placeholder: hint, 'aria-label': label });
        i.value = b[key] ?? '';
        i.addEventListener('change', () => { const n = parseInt(i.value, 10); if (key === 'vol') setVol(b, n); else { b.total = n > 0 ? Math.min(n, 9999) : null; setVol(b, b.vol ?? 0); } save(); drawTop(); });
        return i;
      };
      const drawTop = () => {
        pic.replaceChildren(cover(b));
        name.value = b.title;
        vols.replaceChildren(...(b.vol ? [h('span', { text: '읽은 권수' }), count('vol', '읽은 권수', ''), app.tool('plus', '한 권 더', () => { oneMore(b); save(); drawTop(); }), h('span', { text: '전체' }), count('total', '전체 권수', '몰라요')]
          : [h('button.w-link', { text: '+ 만화나 시리즈예요', title: '여러 권을 표지 하나로 묶어요', onclick: () => { oneMore(b); save(); drawTop(); } })]));
        runs.hidden = !b.vol;
        runs.replaceChildren(h('span', { text: '시리즈' }), h('div.w-chips', { role: 'group', 'aria-label': '시리즈 상태' }, ...RUNS.map(([k, n]) => chip(app, n, b.run === k, () => { b.run = b.run === k ? null : k; save(); drawTop(); }))));
        states.replaceChildren(...STATES.map(([k, name]) => chip(app, name, b.state === k, () => { b.state = k; if (k === 'done' && !b.at) day.set(b.at = thisDay()); if (k === 'now' && !b.start) begin.set(b.start = thisDay()); save(); drawTop(); })));
        dayRow.hidden = rate.hidden = b.state !== 'done';
        startRow.hidden = b.state !== 'now';
        rate.replaceChildren(...[1, 2, 3, 4, 5].map(n => h('button', { text: '★', 'aria-label': `별 ${n}개`, 'aria-pressed': String(n <= b.stars), onclick: () => { b.stars = b.stars === n ? 0 : n; save(); drawTop(); } })));
      };
      drawTop();
      const photo = h('button.w-link', { text: '표지를 내 사진으로', onclick: () => app.pickPhoto(async src => {
        try { await data.setBookPhoto(b, src); } catch { app.toast('저장 공간이 부족해서 사진을 넣지 못했어요'); }
        drawTop();
      }, { max: 600, ratio: 2 / 3 }) });
      return [h('div.w-bookside', {}, pic, photo), h('div.w-bookinfo', {}, name, h('small', { text: [b.by, b.publisher].filter(Boolean).join(' · ') }), states, vols, runs, dayRow, startRow, rate,
        field('note', '느낌', '한 줄이라도 좋아요'), field('lines', '기억에 남는 문장', '옮겨 적고 싶은 문장'),
        h('div.w-buttons', {}, h('button.w-btn.w-danger', { text: '이 책 빼기', onclick: () => end('drop') }), h('i.w-push'), mark.el, h('button.w-btn.main', { text: '다 됐어요', onclick: () => end(null) })))];
    });
    if (todo === 'drop') {
      const undo = await data.dropBook(b.id);
      app.toast('책을 뺐어요', '되돌리기', async () => { await undo(); reload(); });
    }
    await reload();
  }

  await reload();
  return h('div.w-shelfpage', {}, h('header', {}, h('div', {}, tabs, h('small', {}, total)), h('label.w-search', {}, ic('search'), search),
    h('button.w-btn.main.w-big', { onclick: find }, ic('plus'), h('span', { text: '책 추가' }))), list);
}
