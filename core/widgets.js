// 대시보드에 올리는 위젯 종류. 새 종류 = 여기에 하나 추가하면 추가 메뉴에 나옴
//   name   추가 메뉴의 이름      size  처음 크기: s 작게, w 가로로 길게, t 세로로 길게, l 크게
//   look   'white' 'black' 'glass' 'photo'      once  하나만 올릴 수 있음
//   title  카드 위쪽 글씨 (없으면 안 보임)
//   draw(box, data, save)  내용 그리기. data = 이 위젯에 저장된 값, save(값) = 저장
//                          정리할 게 있으면 함수를 돌려줌
import { config } from './config.js';
import { h, toast } from './dom.js';
import { openPanel, when } from './memo-panel.js';
import { listTopics } from './topics.js';
import { tint } from './registry.js';
import { memos, label, isEmpty, enterTo } from './memo-data.js';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 사진을 작게 줄여 글자(data URL)로 바꿈. 저장 공간이 약 5MB라서 꼭 줄여야 함
async function shrink(file, max = 1000) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = h('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .8);
}

export const widgets = {
  clock: {
    name: '시계', size: 's', look: 'black',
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
    name: '사진', size: 'l', look: 'photo',
    draw(box, data, save) {
      const file = h('input', { type: 'file', accept: 'image/*', hidden: '' });
      const pick = h('button.photo-pick', { icon: 'photo', onclick: () => file.click() });
      const label = h('span');
      pick.append(label);
      const img = h('img', { alt: '내가 고른 사진', draggable: 'false' });
      const show = src => {
        box.classList.toggle('has-photo', !!src);
        label.textContent = src ? '바꾸기' : '사진 고르기';
        if (src) { img.src = src; box.prepend(img); }
      };
      file.addEventListener('change', async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        let src;
        try { src = await shrink(f); } catch { toast('이 사진은 열 수 없어요. JPG나 PNG로 골라 주세요'); return; }
        if (await save(src)) show(src);
      });
      box.append(pick, file);
      show(data);
    },
  },

  calendar: {
    name: '달력', size: 't', look: 'white',
    draw(box) {
      const now = new Date();
      let y = now.getFullYear(), m = now.getMonth();
      const title = h('b'), days = h('div.cal-days');
      const fill = () => {
        const t = new Date();
        title.textContent = `${y}년 ${m + 1}월`;
        const blank = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
        days.replaceChildren(...DAYS.map(d => h('small', { text: d })),
          ...Array.from({ length: blank }, () => h('i')),
          ...Array.from({ length: last }, (_, i) => {
            const today = y === t.getFullYear() && m === t.getMonth() && i + 1 === t.getDate();
            return h('span', { text: i + 1, 'aria-current': today ? 'date' : null });
          }));
      };
      const move = n => { const d = new Date(y, m + n, 1); y = d.getFullYear(); m = d.getMonth(); fill(); };
      fill();
      box.append(h('div.cal-head', {}, title,
        h('button.mini', { icon: 'prev', 'aria-label': '지난달', onclick: () => move(-1) }),
        h('button.mini', { icon: 'next', 'aria-label': '다음 달', onclick: () => move(1) })), days);
      const timer = setInterval(() => { if (new Date().getDate() !== now.getDate()) { now.setTime(Date.now()); fill(); } }, 60000);
      return () => clearInterval(timer);
    },
  },

  memo: {
    name: config.names.write, title: config.names.write, size: 's', look: 'white',
    draw(box, data, save) {                      // data = 저장 전에 쓰던 { title, text }
      const title = h('input.memo-title', { placeholder: '제목', 'aria-label': '제목' });
      const text = h('textarea.memo-quick', { placeholder: '내용', 'aria-label': '내용' });
      title.value = data?.title ?? '';
      text.value = (typeof data === 'string' ? data : data?.text) ?? '';
      for (const el of [title, text]) el.addEventListener('input', () => save({ title: title.value, text: text.value }));
      enterTo(title, text);
      const keep = async () => {
        const m = { title: title.value.trim(), text: text.value.trim() };
        if (isEmpty(m)) { title.focus(); return; }
        await memos.add(m);
        title.value = text.value = '';
        await save(null);
        btn.textContent = '저장했어요';
        clearTimeout(timer);
        timer = setTimeout(() => { btn.textContent = '저장'; }, 1500);
        title.focus();
      };
      text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) keep(); });
      const btn = h('button.memo-keep', { text: '저장', title: 'Ctrl + Enter', onclick: keep });
      let timer = 0;
      box.append(h('div.memo-line', {}, title, btn), text);
    },
  },

  recent: {
    name: `최근 ${config.names.memo}`, title: `최근 ${config.names.memo}`, size: 's', look: 'glass', once: true,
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

  topics: {
    name: `내 ${config.names.topic}`, title: `내 ${config.names.topic}`, size: 's', look: 'glass', once: true,
    async draw(box) {
      const all = await listTopics();
      box.append(h('div.topic-tags', {}, ...all.map(t => {
        const a = h('a.topic-tag', { href: `#/s/${t.id}`, text: t.title });
        a.style.setProperty('--tint', tint(t.color));
        return a;
      })));
    },
  },

  todo: {
    name: '할 일', title: '할 일', size: 's', look: 'white',
    draw(box, data, save) {
      let items = data || [];                    // [{ text, done }]
      const list = h('div.todo-list');
      const keep = () => { save(items); fill(); };
      const fill = () => list.replaceChildren(...items.map((it, i) => {
        const check = h('input', { type: 'checkbox' });
        check.checked = it.done;
        check.addEventListener('change', () => { items = items.map((x, j) => j === i ? { ...x, done: check.checked } : x); keep(); });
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
        items = [...items, { text, done: false }];
        keep();
      });
      fill();
      box.append(list, form);
    },
  },

  motto: {
    name: '한 줄 다짐', size: 's', look: 'glass',
    draw(box, data, save) {
      const ta = h('textarea.motto', { rows: 1, maxlength: 60, placeholder: '늘 보고 싶은 문장', 'aria-label': '한 줄 다짐', spellcheck: 'false' });
      ta.value = data || '';
      ta.addEventListener('input', () => save(ta.value.replace(/\s*\n\s*/g, ' ')));
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ta.blur(); } });
      box.append(ta);
    },
  },
};
