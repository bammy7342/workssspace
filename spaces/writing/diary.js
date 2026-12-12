// 일기: 서재 위쪽의 '일기' 칸. 왼쪽 = 달력과 이달에 쓴 일기, 오른쪽 = 고른 날의 일기 쓰기
// 날짜 하나에 일기 하나 (data.js의 diary:<날짜>). 들어오면 오늘 일기가 열림. 오늘보다 뒤의 날은 못 고름
// 글씨 크기·줄 간격은 다른 글과 같이 씀 (look.js)
import { config } from './config.js';
import { today, num } from './data.js';
import { toText } from './text.js';
import { createBody } from './body.js';
import { createLook } from './look.js';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const pad = n => String(n).padStart(2, '0');
const label = day => { const [y, m, d] = day.split('-').map(Number); return `${y === new Date().getFullYear() ? '' : y + '년 '}${m}월 ${d}일 ${WEEK[new Date(y, m - 1, d).getDay()]}요일`; };
const peekOf = e => toText(e.html).replace(/\s+/g, ' ').trim();

// tabs = 위쪽 칸 버튼, first = 처음 열 날 (없으면 오늘). { el, close() }
export async function createDiary(app, data, tabs, first) {
  const { h, ic } = app, C = config.diary, now = today();
  let day = first && /^\d{4}-\d{2}-\d{2}$/.test(first) && first <= now ? first : now;
  let [y, m] = day.split('-').map(Number), have = await data.diaryDays(), entry = null, timer = 0, saving = Promise.resolve(), body = null, html = '';

  const total = h('span'), cal = h('div.w-diarycal'), list = h('div.w-diarylist'), state = h('small.w-diarystate');
  const title = h('h2.w-diarytitle'), host = h('div.w-diarybody');
  const paper = h('section.w-diarypaper', {}, h('div.w-diaryhead', {}, title, state), host);
  paper.style.setProperty('--w-font', (app.fonts.find(f => f.id === config.font) ?? app.fonts[0]).css);
  const look = await createLook(app, data, paper, () => {});

  // 쓰는 대로 0.6초 뒤 저장. 다른 날로 가거나 나갈 때는 바로
  function flush() {
    if (!timer) return saving;
    clearTimeout(timer); timer = 0;
    const d = day, now2 = html;
    return saving = saving.then(async () => {
      entry = await data.saveDiary(d, now2);
      have = entry ? [...new Set([...have, d])].sort() : have.filter(x => x !== d);
      state.textContent = '저장됨';
      drawCal(); await drawList(); drawTotal();
    }).catch(() => { state.textContent = '저장하지 못했어요'; });
  }
  addEventListener('pagehide', flush);

  async function open(d) {
    await flush();
    day = d; [y, m] = d.split('-').map(Number);
    entry = await data.diary(d);
    title.textContent = label(d);
    state.textContent = '';
    html = entry?.html ?? '';
    body = createBody(app, paper, { html, onInput: v => { html = v; state.textContent = ''; clearTimeout(timer); timer = setTimeout(flush, 600); } });
    body.el.setAttribute('aria-label', `${label(d)} 일기`);
    body.el.dataset.hint = d === now ? C.empty : C.none;
    host.replaceChildren(body.el, body.menu);
    drawCal(); await drawList();
    body.el.focus();
  }

  function drawCal() {
    const month = `${y}-${pad(m)}`, blank = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate();
    const move = n => { const t = new Date(y, m - 1 + n, 1); y = t.getFullYear(); m = t.getMonth() + 1; drawCal(); drawList(); };
    const later = month >= now.slice(0, 7);
    cal.replaceChildren(
      h('div.w-dayhead', {}, app.tool('prev', '지난달', () => move(-1)), h('b', { text: `${y}년 ${m}월` }), app.tool('next', '다음 달', () => move(1), later ? { disabled: '' } : {})),
      h('div.w-days', { role: 'group', 'aria-label': '날' }, ...WEEK.map(w => h('small', { text: w })),
        ...Array.from({ length: blank }, () => h('i')),
        ...Array.from({ length: last }, (_, i) => {
          const d = `${month}-${pad(i + 1)}`;
          return h('button', { text: String(i + 1), class: have.includes(d) ? 'has' : null, 'aria-pressed': String(d === day), 'aria-current': d === now ? 'date' : null,
            'aria-label': `${m}월 ${i + 1}일${have.includes(d) ? ', 일기 있음' : ''}`, disabled: d > now ? '' : null, onclick: () => open(d) });
        })));
  }

  async function drawList() {
    const month = `${y}-${pad(m)}`, days = have.filter(d => d.startsWith(month)).reverse();
    const rows = [];
    for (const d of days) {
      const e = d === day ? entry : await data.diary(d);
      if (!e) continue;
      rows.push(h('button.w-diaryrow', { 'aria-pressed': String(d === day), onclick: () => open(d) }, h('b', { text: label(d) }), h('span', { text: peekOf(e) || ' ' })));
    }
    list.replaceChildren(h('p.w-diarymonth', { text: `${m}월에 쓴 일기 ${num(rows.length)}편` }), ...(rows.length ? rows : [h('p.w-dayhint', { text: '이달에는 아직 쓴 일기가 없어요' })]));
  }
  const drawTotal = () => { total.textContent = `지금까지 ${num(have.length)}편`; };

  const el = h('div.w-shelfpage.w-diary', {},
    h('header', {}, h('div', {}, tabs, h('small', {}, total)),
      h('button.w-textbtn', { title: '글씨 크기, 줄 간격, 글 너비', onclick: () => look.toggle() }, ic('type'), h('span', { text: '글씨' })),
      h('button.w-btn.main.w-big', { onclick: () => open(now) }, ic('pen'), h('span', { text: '오늘 일기' }))),
    h('div.w-diarygrid', {}, h('aside.w-diaryside', {}, cal, list), h('div.w-diarymain', {}, look.box, paper)));
  drawTotal();
  await open(day);

  return {
    el,
    async close() { removeEventListener('pagehide', flush); await flush(); },
  };
}
