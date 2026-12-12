// 날짜 적기: 칸에 바로 치거나(2024.3.15 / 20240315 / 2024.3), 달력 버튼으로 아래에 작은 달력을 펼쳐서 고름
// 달력 = ‹ 연도 › / 1~12월 / 그달의 날. 연도를 누르면 12년이 한눈에 나와서 바로 고름
// 날까지 적으면 'YYYY-MM-DD', 월까지만이면 'YYYY-MM' (오래전에 읽어서 날이 기억 안 날 때), 모르면 null
// 오늘 뒤의 날은 못 고름
import { today } from './data.js';

const pad = n => String(n).padStart(2, '0');
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

// '2026-12-01' → '2026년 12월 1일', '2024-03' → '2024년 3월'. short면 올해는 연도를 뺌
export function dayLabel(at, short = false) {
  if (!at) return '';
  const [y, m, d] = at.split('-').map(Number);
  return `${short && y === new Date().getFullYear() ? '' : y + '년 '}${m}월${d ? ` ${d}일` : ''}`;
}
// 칸에 보이는 모양: '2024. 3. 15' / '2024. 3'
const typed = at => at ? at.split('-').map(Number).join('. ') : '';

// 친 글자 → 'YYYY-MM-DD' / 'YYYY-MM' / null(비움). 알아보지 못하면 undefined
//   2024.3.15  2024-03-15  2024년 3월 15일  20240315  24.3.15  2024.3  202403  3.15(올해)
export function readDay(text, now = today()) {
  const t = text.trim();
  if (!t) return null;
  let n = t.match(/\d+/g) ?? [];
  if (n.length === 1 && n[0].length === 8) n = [n[0].slice(0, 4), n[0].slice(4, 6), n[0].slice(6)];
  else if (n.length === 1 && n[0].length === 6) n = [n[0].slice(0, 4), n[0].slice(4)];
  const [ty] = now.split('-').map(Number);
  if (n.length === 2 && n[0].length <= 2 && n[1].length <= 2 && +n[0] <= 12) n = [String(ty), ...n];      // 3.15 = 올해 3월 15일
  if (n.length < 2 || n.length > 3) return undefined;
  let [y, m, d] = n.map(Number);
  if (n[0].length <= 2) y += 2000 + (y > ty % 100 ? -100 : 0);      // 24 → 2024, 98 → 1998
  if (y < 1900 || m < 1 || m > 12) return undefined;
  if (d != null && (d < 1 || d > new Date(y, m, 0).getDate())) return undefined;
  const at = `${y}-${pad(m)}${d != null ? '-' + pad(d) : ''}`;
  return at.slice(0, 7) > now.slice(0, 7) || (d != null && at > now) ? undefined : at;     // 앞으로의 날은 안 됨
}

// value = 지금 값, onPick(새 값) = 바뀔 때마다. { el, set(값) }를 돌려줌
// days: false면 연도·월까지만 고름 (달력에 날이 안 나오고, 친 날짜도 월까지만 저장)
export function dayPick(app, value, onPick, { label = '날짜', days = true } = {}) {
  const { h } = app;
  const now = today(), [ty, tm, td] = now.split('-').map(Number);
  let at = value, open = false, view = null, years = null;      // view = 달력에 보이는 연도, years = 연도 고르는 중이면 첫 연도
  const input = h('input.w-input.w-dayin', { type: 'text', inputmode: 'numeric', placeholder: days ? '예: 2024.3.15' : '예: 2024.3', 'aria-label': label, maxlength: 20, autocomplete: 'off' });
  const btn = app.tool('cal', '달력에서 고르기', () => { open = !open; years = null; draw(); }, { type: 'button', 'aria-expanded': 'false' });
  const note = h('small.w-daynote');
  const box = h('div.w-daypick', { hidden: '' });
  const el = h('div.w-daywrap', {}, h('div.w-dayfield', {}, input, btn, note), box);

  const parts = () => (at ?? '').split('-').map(Number);
  const pick = v => { at = v; view = null; note.classList.remove('bad'); onPick(v); };
  const set = (y, m, d) => pick(`${y}-${pad(m)}${d && days ? '-' + pad(d) : ''}`);
  const ago = n => { const t = new Date(ty, tm - 1 - n, n ? 1 : td); return [t.getFullYear(), t.getMonth() + 1, t.getDate()]; };

  // 직접 치기: Enter나 칸을 벗어날 때 알아봄. 못 알아보면 원래대로 돌려놓고 알려 줌
  const commit = () => {
    let v = readDay(input.value);
    if (v === undefined) { note.textContent = readDay(input.value, '9999-12-31') ? '오늘보다 뒤의 날은 적을 수 없어요' : `날짜를 알아보지 못했어요. 예: ${days ? '2024.3.15 또는 ' : ''}2024.3`; note.classList.add('bad'); input.value = typed(at); return; }
    if (v && !days) v = v.slice(0, 7);
    if (v !== at) pick(v);
    draw();
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commit(); input.blur(); } if (e.key === 'Escape' && open) { e.stopPropagation(); open = false; draw(); } });
  input.addEventListener('change', commit);
  input.addEventListener('input', () => { note.classList.remove('bad'); note.textContent = ''; });

  function draw() {
    const [y, m, d] = parts();
    if (document.activeElement !== input) input.value = typed(at);
    if (!note.classList.contains('bad')) note.textContent = days && at && !d ? '날은 몰라요' : '';
    btn.setAttribute('aria-expanded', String(open));
    box.hidden = !open;
    if (!open) return;
    view ??= y || ty;
    const future = (yy, mm, dd = 1) => yy > ty || (yy === ty && (mm > tm || (mm === tm && dd > td)));
    const all = [];
    if (years != null) {
      // 연도 고르기: 12년이 한눈에. 화살표는 12년씩
      all.push(h('div.w-dayhead', {},
        app.tool('prev', '앞의 12년', () => { years -= 12; draw(); }, { type: 'button' }),
        h('b', { text: `${years}년 ~ ${years + 11}년` }),
        app.tool('next', '뒤의 12년', () => { years += 12; draw(); }, { type: 'button', disabled: years + 11 >= ty ? '' : null })));
      all.push(h('div.w-years', { role: 'group', 'aria-label': '연도' }, ...Array.from({ length: 12 }, (_, i) => years + i).map(yy =>
        h('button', { type: 'button', text: String(yy), 'aria-pressed': String(yy === view), disabled: yy > ty ? '' : null, onclick: () => { view = yy; years = null; draw(); } }))));
    } else {
      all.push(h('div.w-dayhead', {},
        app.tool('prev', '전 해', () => { view--; draw(); }, { type: 'button' }),
        h('button.w-yearbtn', { type: 'button', text: `${view}년`, title: '연도를 한눈에 보고 고르기', onclick: () => { years = ty - 11 - Math.floor((ty - view) / 12) * 12; draw(); } }),
        app.tool('next', '다음 해', () => { view++; draw(); }, { type: 'button', disabled: view >= ty ? '' : null })));
      // 월: 고르면 월까지만 저장. 이어서 날을 고르면 날까지
      all.push(h('div.w-months', { role: 'group', 'aria-label': '월' }, ...Array.from({ length: 12 }, (_, i) => i + 1).map(mm =>
        h('button', { type: 'button', text: `${mm}월`, 'aria-pressed': String(view === y && mm === m), disabled: future(view, mm) ? '' : null,
          onclick: () => { const v = view; set(v, mm, v === y && mm === m ? d : null); view = v; if (!days) open = false; draw(); } }))));
      if (days) {
      const cells = [];
      if (view === y && m) {
        const first = new Date(view, m - 1, 1).getDay(), last = new Date(view, m, 0).getDate();
        for (let i = 0; i < first; i++) cells.push(h('i'));
        for (let dd = 1; dd <= last; dd++) cells.push(h('button', { type: 'button', text: String(dd), 'aria-pressed': String(dd === d), disabled: future(view, m, dd) ? '' : null,
          onclick: () => { set(view, m, dd); open = false; draw(); } }));
      } else cells.push(h('p.w-dayhint', { text: '월을 먼저 골라 주세요. 날이 기억 안 나면 월까지만 골라도 돼요' }));
      all.push(h('div.w-days', { role: 'group', 'aria-label': '날' }, ...WEEK.map(w => h('small', { text: w })), ...cells));
      }
    }
    const quick = [
      h('button', { type: 'button', text: days ? '오늘' : '이번 달', onclick: () => { set(...ago(0)); open = false; draw(); } }),
      h('button', { type: 'button', text: days ? '어제' : '지난 달', onclick: () => { if (days) { const t = new Date(Date.now() - 864e5); set(t.getFullYear(), t.getMonth() + 1, t.getDate()); } else set(...ago(1)); open = false; draw(); } }),
      days && m && d ? h('button', { type: 'button', text: '날은 몰라요', onclick: () => { set(y, m, null); draw(); } }) : null,
      h('button', { type: 'button', text: '날짜 모름', onclick: () => { pick(null); open = false; draw(); } }),
      h('button.w-close', { type: 'button', text: '닫기', onclick: () => { open = false; draw(); } }),
    ].filter(Boolean);
    all.push(h('div.w-dayquick', {}, ...quick));
    box.replaceChildren(...all);
  }
  draw();
  return { el, set: v => { at = v; view = null; draw(); } };
}
