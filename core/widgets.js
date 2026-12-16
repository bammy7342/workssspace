// 홈 오른쪽 정보 칸에 넣는 것. 새 종류 = 여기에 하나 추가하면 고르는 목록에 나옴
//   name   고르는 목록의 이름      title  칸 위쪽 글씨 (없으면 안 보임)
//   draw(box, data, save)  내용 그리기. data = 이 위젯에 저장된 값, save(값) = 저장
//                          정리할 게 있으면 함수를 돌려줌
import { config } from './config.js';
import { h } from './dom.js';
import { photoInput } from './photo.js';
import { openPanel, when } from './memo-panel.js';
import { memos, label, isEmpty } from './memo-data.js';
import { fetchOften, rates } from './net.js';
import { dayOf, daysIn } from './days.js';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

const retry = (box, run) => box.replaceChildren(h('p.info-hint', { text: '지금은 가져올 수 없어요' }), h('button.chip', { text: '다시 해 보기', onclick: run }));

// 날씨 번호(WMO) → [이름, 그림]
const SKY = [[0, '맑음', 'sun'], [2, '구름 조금', 'suncloud'], [3, '흐림', 'cloud'], [48, '안개', 'fog'], [67, '비', 'rain'], [77, '눈', 'snow'], [82, '소나기', 'rain'], [86, '눈', 'snow'], [99, '천둥 번개', 'storm']];
const skyOf = code => SKY.find(([max]) => code <= max) ?? SKY[0];

export const widgets = {
  // 날씨: Open-Meteo (열쇠 없이 무료, 혼자 쓰는 동안. 돈을 버는 서비스가 되면 유료 약관 확인). data = 고른 도시 이름
  weather: {
    name: '날씨',
    async draw(box, data, save) {
      let city = config.cities.find(c => c[0] === data) ?? config.cities[0], off = false;
      const run = async () => {
        const [name, lat, lon] = city;
        const got = await fetchOften('weather:' + name, `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=5`, 30);
        if (off || name !== city[0]) return;
        const pick = h('select.city', { 'aria-label': '도시' }, ...config.cities.map(c => h('option', { value: c[0], text: c[0] })));
        pick.value = name;
        pick.addEventListener('change', () => { city = config.cities.find(c => c[0] === pick.value); save(city[0]); run(); });
        if (!got) { retry(box, run); box.prepend(pick); return; }
        const { current: c, daily: d } = got.data, deg = v => Math.round(v) + '°', [, text, icon] = skyOf(c.weather_code);
        box.replaceChildren(
          h('div.sky', {}, h('i', { icon }), h('b', { text: deg(c.temperature_2m) }), h('span', {}, pick, h('small', { text: `${text} · 체감 ${deg(c.apparent_temperature)}` }))),
          h('div.sky-days', {}, ...d.time.slice(0, 5).map((t, i) => h('span', { title: `${skyOf(d.weather_code[i])[1]}, 비 올 확률 ${d.precipitation_probability_max[i] ?? 0}%` },
            h('small', { text: i ? DAYS[new Date(t + 'T00:00').getDay()] : '오늘' }), h('i', { icon: skyOf(d.weather_code[i])[2] }), h('b', { text: deg(d.temperature_2m_max[i]) }), h('small', { text: deg(d.temperature_2m_min[i]) })))),
          h('small.from', { text: `${got.stale ? '인터넷이 안 돼서 앞서 받은 정보예요 · ' : ''}${when(got.at)} 기준 · Open-Meteo` }));
      };
      box.replaceChildren(h('p.card-wait', { text: `${city[0]} 날씨를 가져오는 중…` }));      // 받는 동안 빈칸으로 두지 않음
      await run();
      const timer = setInterval(run, 30 * 60000);
      return () => { off = true; clearInterval(timer); };
    },
  },

  // 환율: Frankfurter (유럽중앙은행 기준, 하루 한 번, 열쇠 없이 무료)
  rate: {
    name: '환율', title: '환율',
    async draw(box) {
      const run = async () => {
        const got = await rates();
        if (!got) return retry(box, run);
        const last = got.date;
        box.replaceChildren(...config.money.map(([code, name, unit]) => {
          const list = got.of(code, unit), now = list.at(-1), diff = now - (list.at(-2) ?? now);
          const lo = Math.min(...list), hi = Math.max(...list), line = list.map((v, i) => `${i / Math.max(1, list.length - 1) * 60},${18 - (v - lo) / (hi - lo || 1) * 16}`).join(' ');
          const graph = h('i.spark', { title: '최근 한 달' });
          graph.innerHTML = `<svg viewBox="0 -1 60 21" preserveAspectRatio="none"><polyline points="${line}"/></svg>`;
          const won = v => v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
          return h('div.money', {}, h('span', {}, h('b', { text: name }), h('small', { text: `${unit} ${code}` })), graph,
            h('span', {}, h('b', { text: won(now) + '원' }), h('small', { text: `${diff >= 0 ? '▲' : '▼'} ${won(Math.abs(diff))}` })));
        }), h('small.from', { text: `${got.stale ? '인터넷이 안 돼서 앞서 받은 정보예요 · ' : ''}${last.getMonth() + 1}월 ${last.getDate()}일 기준, 하루 한 번 · 유럽중앙은행` }));
      };
      box.replaceChildren(h('p.card-wait', { text: '환율을 가져오는 중…' }));
      await run();
    },
  },

  clock: {
    name: '시계',
    draw(box) {
      const time = h('b'), date = h('span');
      const tick = () => {
        const d = new Date();
        time.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
        date.textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`;
      };
      tick();
      box.append(h('div.clock', {}, date, time));
      const timer = setInterval(tick, 1000);
      return () => clearInterval(timer);
    },
  },

  photo: {
    name: '사진',
    draw(box, data, save) {
      const file = photoInput(async src => { if (await save(src)) show(src); });
      const pick = h('button.photo-pick', { icon: 'photo', onclick: () => file.click() });
      const label = h('span');
      pick.append(label);
      const img = h('img', { alt: '내가 고른 사진', draggable: 'false' });
      const show = src => {
        box.classList.toggle('has-photo', !!src);
        label.textContent = src ? '바꾸기' : '사진 고르기';
        if (src) { img.src = src; box.prepend(img); }
      };
      box.append(pick, file);
      show(data);
    },
  },

  // 달력: 날짜마다 그날 한 일(일기, 쓴 글, 다 읽은 책, 끝낸 할 일)이 점으로. 날짜를 누르면 아래에 목록 (core/days.js가 각 작업공간에 물어봄)
  calendar: {
    name: '달력',
    draw(box) {
      const now = new Date();
      let y = now.getFullYear(), m = now.getMonth(), picked = dayOf(), got = [], asking = 0;
      const title = h('b'), days = h('div.cal-days'), list = h('div.cal-list');
      const month = () => `${y}-${String(m + 1).padStart(2, '0')}`;
      const fill = () => {
        const t = dayOf();
        title.textContent = `${y}년 ${m + 1}월`;
        const blank = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
        days.replaceChildren(...DAYS.map(d => h('small', { text: d })),
          ...Array.from({ length: blank }, () => h('i')),
          ...Array.from({ length: last }, (_, i) => {
            const day = `${month()}-${String(i + 1).padStart(2, '0')}`, n = got.filter(x => x.day === day).length;
            return h('button', { text: i + 1, 'aria-current': day === t ? 'date' : null, 'aria-pressed': String(day === picked), 'aria-label': `${m + 1}월 ${i + 1}일${n ? `, ${n}개` : ''}`,
              class: n ? 'has' : null, onclick: () => { picked = day; fill(); } });
          }));
        // 고른 날의 것 + 월까지만 아는 것(다 읽은 책 등)은 그달 전체에
        const [, pm, pd] = picked.split('-').map(Number), inDay = picked.startsWith(month()) ? got.filter(x => x.day === picked) : [], inMonth = got.filter(x => x.day === month());
        const row = x => h(x.href ? 'a.cal-row' : 'div.cal-row', { href: x.href ?? null }, h('small', { text: x.kind }), h('span', { text: x.title }), x.note ? h('i', { text: x.note }) : null);
        list.replaceChildren(
          ...(picked.startsWith(month()) ? [h('p.cal-day', { text: `${pm}월 ${pd}일` }), ...(inDay.length ? inDay.map(row) : [h('p.info-hint', { text: '이날 남긴 것이 없어요' })])] : []),
          ...(inMonth.length ? [h('p.cal-day', { text: `${m + 1}월 전체` }), ...inMonth.map(row)] : []));
      };
      const load = async () => {
        const mine = ++asking, want = month();
        got = [];
        fill();
        const all = await daysIn(want).catch(() => []);
        if (mine === asking) { got = all; fill(); }
      };
      const move = n => { const d = new Date(y, m + n, 1); y = d.getFullYear(); m = d.getMonth(); load(); };
      load();
      box.append(h('div.cal-head', {}, title,
        h('button.mini', { icon: 'prev', 'aria-label': '지난달', onclick: () => move(-1) }),
        h('button.mini', { icon: 'next', 'aria-label': '다음 달', onclick: () => move(1) })), days, list);
      const timer = setInterval(() => { if (new Date().getDate() !== now.getDate()) { now.setTime(Date.now()); fill(); } }, 60000);
      return () => clearInterval(timer);
    },
  },

  recent: {
    name: `최근 ${config.names.memo}`, title: `최근 ${config.names.memo}`,
    async draw(box) {
      const fill = async () => {
        const all = (await memos.list()).filter(m => !isEmpty(m))
          .sort((a, b) => b.at - a.at).slice(0, config.recent);
        box.replaceChildren(...(all.length
          ? all.map(m => h('button.row', { onclick: () => openPanel({ id: m.id }) },
            h('span', { text: label(m).title }), h('small', { text: when(m.at) })))
          : [h('p.empty', { text: `아직 적은 ${config.names.memo}가 없어요` })]));
      };
      await fill();
      return memos.onChange(fill);
    },
  },

  todo: {
    name: '할 일', title: '할 일',
    draw(box, data, save) {
      let items = data || [];                    // [{ text, done, made, doneOn }]. made·doneOn = 만든 날·끝낸 날 ('YYYY-MM-DD', 홈 달력에 나옴)
      const list = h('div.todo-list');
      const keep = () => { save(items); fill(); };
      const fill = () => list.replaceChildren(...items.map((it, i) => {
        const check = h('input', { type: 'checkbox' });
        check.checked = it.done;
        check.addEventListener('change', () => { items = items.map((x, j) => j === i ? { ...x, done: check.checked, doneOn: check.checked ? dayOf() : null } : x); keep(); });
        return h('div.todo', {}, h('label', {}, check, h('span', { text: it.text })),
          h('button.mini', { icon: 'close', 'aria-label': `${it.text} 지우기`, onclick: () => { items = items.filter((_, j) => j !== i); keep(); } }));
      }));
      const input = h('input', { placeholder: '할 일 적기', 'aria-label': '할 일 적기', maxlength: 80 });
      const form = h('form.todo-new', {}, input, h('button.mini', { type: 'submit', icon: 'plus', 'aria-label': '할 일 추가' }));
      form.addEventListener('submit', e => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        items = [...items, { text, done: false, made: dayOf() }];
        keep();
      });
      fill();
      box.append(list, form);
    },
  },

  motto: {
    name: '한 줄 다짐',
    draw(box, data, save) {
      const ta = h('textarea.motto', { rows: 1, maxlength: 60, placeholder: '늘 보고 싶은 문장', 'aria-label': '한 줄 다짐', spellcheck: 'false' });
      ta.value = data || '';
      ta.addEventListener('input', () => save(ta.value.replace(/\s*\n\s*/g, ' ')));
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ta.blur(); } });
      box.append(ta);
    },
  },
};
