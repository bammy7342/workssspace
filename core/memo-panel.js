// 컨트롤 센터: 오른쪽에서 나오는 팝업. 첫 화면은 큰 아이콘(tiles), 메모와 포스트잇도 이 안에서 봄
// 어느 화면에서든 openPanel()로 엶
import { config } from './config.js';
import { h, sure } from './dom.js';
import { listTopics } from './topics.js';
import { createStore } from './store.js';
import { memos, stickies, label, isEmpty, oldFolders, autosave, enterTo } from './memo-data.js';
import { here, newSticky, goSticky, isHidden, setHidden } from './stickies.js';

const draft = createStore('memo');     // 저장 전에 쓰던 메모 (ws:memo:draft)
const { names } = config;
let close = null;

export const closePanel = () => close?.();
export const isPanelOpen = () => !!close;

export function when(t) {
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString())
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const md = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()}년 ${md}`;
}

// 분류: 't:주제id' / 'f:예전 폴더 이름' / ''
const tagOf = m => m.topic ? `t:${m.topic}` : m.folder ? `f:${m.folder}` : '';
const fromTag = v => ({
  topic: v.startsWith('t:') ? v.slice(2) : null,
  folder: v.startsWith('f:') ? v.slice(2) : null,
});

// tab: 'control'(첫 화면), 'memo', 'sticky' / id: 바로 열 메모 / topic: 새 메모에 붙일 주제
export async function openPanel({ tab = 'memo', id = null, topic = null } = {}) {
  await close?.();
  const topics = await listTopics();
  const labels = new Map([
    ...topics.map(t => [`t:${t.id}`, t.title]),
    ...(await oldFolders()).map(f => [`f:${f}`, f]),
  ]);
  const canStick = topics.some(t => t.id === here());     // 포스트잇은 ideapage 안에서만 새로 붙일 수 있음
  const placeName = p => topics.find(t => t.id === p)?.title ?? config.menu.find(m => m.id === p)?.label;      // 없어진 화면이면 빈 값 → 떼어 둔 것처럼 보임
  const picker = value => {
    const s = h('select.memo-tag', { 'aria-label': names.topic }, h('option', { value: '', text: `${names.topic} 없음` }),
      ...[...labels].map(([v, t]) => h('option', { value: v, text: t })));
    s.value = labels.has(value) ? value : '';
    return s;
  };

  const tabs = { memo: names.memo, sticky: names.sticky };
  const tabBtns = Object.entries(tabs).map(([k, text]) =>
    h('button', { role: 'tab', text, 'data-tab': k, onclick: () => { tab = k; showList(); } }));
  const body = h('div.panel-body');
  const head = h('header.panel-head');
  const panel = h('aside.panel', { 'aria-label': names.control }, head, body);

  const shut = h('button.round', { icon: 'close', 'aria-label': '닫기', onclick: () => close?.() });
  const back = h('button.round', { icon: 'back', title: names.control, 'aria-label': `${names.control}로 돌아가기`, onclick: () => showControl() });
  const tabBar = h('div.panel-tabs', { role: 'tablist' }, ...tabBtns);
  // 위쪽 줄: 첫 화면은 이름, 메모·포스트잇은 뒤로가기와 고르기
  function drawHead() {
    const first = tab === 'control';
    panel.classList.toggle('panel-control', first);
    head.replaceChildren(...(first ? [h('h2', { text: names.control })] : [back, tabBar]), shut);
    tabBtns.forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  }

  const data = () => tab === 'memo' ? memos : stickies;
  let filter = '';
  let editing = null;      // 고치는 중인 것 { id, list, flush, title, text }

  async function leaveEdit() {
    if (!editing) return;
    const { id: was, list, flush } = editing;
    editing = null;
    await flush.stop();
    const m = await list.find(was);
    if (m && isEmpty(m)) await list.remove(was);   // 빈 것은 남기지 않음
  }

  // ── 컨트롤 센터 첫 화면 ── 기능 추가 = 한 줄
  const tiles = hidden => [
    { icon: 'memo',   label: names.memo,            run: () => { tab = 'memo'; showList(); } },
    { icon: 'sticky', label: names.sticky,          run: () => { tab = 'sticky'; showList(); } },
    canStick && { icon: 'stickynew', label: `새 ${names.sticky}`, run: async () => { await close?.(); newSticky(); } },
    { icon: hidden ? 'eyeoff' : 'eye', label: `${names.sticky} ${hidden ? '보이기' : '숨기기'}`, on: hidden, run: async () => { await setHidden(!hidden); showControl(); } },
  ];
  async function showControl() {
    await leaveEdit();
    tab = 'control';
    drawHead();
    body.replaceChildren(h('div.tiles', {}, ...tiles(await isHidden()).filter(Boolean).map(t => {
      const b = h('button.tile', { icon: t.icon, 'aria-pressed': t.on == null ? null : String(t.on), onclick: t.run });
      b.append(h('span', { text: t.label }));
      return b;
    })));
  }

  // ── 목록 ──
  const listBox = h('div.memo-list');
  const chips = h('div.chips');

  const memoCard = m => {
    const { title, rest } = label(m);
    return h('button.memo-card', { onclick: () => showEdit(m.id) },
      h('b', { text: title }), rest ? h('span', { text: rest }) : null,
      h('small', { text: [when(m.at), labels.get(tagOf(m))].filter(Boolean).join(' · ') }));
  };
  // 포스트잇: 제목, 위치, 시간만 보임. 화살표를 누르면 붙어 있는 화면으로 바로가기 (내용은 거기서만 봄)
  // 예전에 떼어 둔 것은 ideapage 안에서 +를 누르면 그 화면에 붙음
  const stickyCard = s => {
    const place = s.stick && placeName(s.stick.place);
    const go = async () => {
      if (!place) await stickies.patch(s.id, { stick: { place: here(), x: .3, y: .3, open: true } });
      const at = place ? s.stick.place : here();
      await close?.();
      goSticky(s.id, at, topics.some(t => t.id === at));
    };
    const what = place ? `${place} 화면으로 바로가기` : '이 화면에 붙이기';
    return h('div.memo-card.sticky-row', {},
      h('b', { text: s.title.trim() || '제목 없음' }),
      h('small', { text: `${place || '떼어 둠'} · ${when(s.at)}` }),
      place || canStick ? h('button.round', { icon: place ? 'arrow' : 'plus', title: what, 'aria-label': what, onclick: go }) : null);
  };

  async function drawList() {
    const all = (await data().list()).sort((a, b) => b.at - a.at);
    const used = tab === 'memo' ? [...new Set(all.map(tagOf))].filter(v => labels.has(v)) : [];
    if (!used.includes(filter)) filter = '';
    chips.replaceChildren(...(used.length ? ['', ...used] : []).map(v =>
      h('button.chip', { text: v ? labels.get(v) : '전체', 'aria-pressed': String(v === filter), onclick: () => { filter = v; drawList(); } })));
    const show = all.filter(m => !filter || tagOf(m) === filter);
    listBox.replaceChildren(...show.map(tab === 'memo' ? memoCard : stickyCard));
    if (!show.length) listBox.append(h('p.memo-empty', { text: tab === 'memo' ? `아직 적은 ${names.memo}가 없어요` : `아직 ${names.sticky}이 없어요` }));
  }

  // 메모 적는 칸
  async function memoForm() {
    const title = h('input.memo-title', { placeholder: '제목', 'aria-label': '제목' });
    const text = h('textarea.memo-write', { rows: 4, placeholder: '내용', 'aria-label': '내용' });
    const was = await draft.get('draft', null);
    title.value = was?.title ?? '';
    text.value = (typeof was === 'string' ? was : was?.text) ?? '';
    const keep = () => draft.set('draft', { title: title.value, text: text.value });
    title.addEventListener('input', keep);
    text.addEventListener('input', keep);
    enterTo(title, text);
    const tag = picker(topic ? `t:${topic}` : '');
    const save = async () => {
      const m = { title: title.value.trim(), text: text.value.trim() };
      if (isEmpty(m)) { title.focus(); return; }
      title.value = text.value = '';
      await draft.del('draft');
      await memos.add({ ...m, ...fromTag(tag.value) });
      title.focus();
    };
    text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); });
    return h('div.memo-new', {}, title, text, h('div.memo-row', {}, tag, h('button.solid', { text: '저장', title: 'Ctrl + Enter', onclick: save })));
  }

  async function showList() {
    await leaveEdit();
    drawHead();
    const top = tab === 'memo' ? await memoForm()
      : canStick ? h('button.solid.sticky-new', { text: `새 ${names.sticky} 붙이기`, onclick: () => newSticky() })
      : h('p.sticky-hint', { text: `새 ${names.sticky}은 ${names.topic} 안에서 붙일 수 있어요` });
    body.replaceChildren(top, chips, listBox);
    await drawList();
    top.querySelector('input')?.focus({ preventScroll: true });
  }

  // ── 메모 고치기 ──
  async function showEdit(mid) {
    tab = 'memo';
    await leaveEdit();
    const list = data();
    const m = await list.find(mid);
    if (!m) return showList();
    drawHead();
    const title = h('input.memo-title', { placeholder: '제목', 'aria-label': '제목' });
    const text = h('textarea.memo-write', { placeholder: '내용', 'aria-label': '내용' });
    title.value = m.title;
    text.value = m.text;
    const flush = autosave(list, mid, title, text, panel);
    editing = { id: mid, list, flush, title, text };

    const tag = picker(tagOf(m));
    tag.addEventListener('change', () => memos.patch(mid, fromTag(tag.value), panel));
    const del = h('button.line.danger', { text: '삭제', onclick: async () => {
      if (!isEmpty({ title: title.value, text: text.value }) && !await sure(`${names.memo}를 지울까요?`, '지우면 되돌릴 수 없어요.')) return;
      editing = null;
      await flush.stop();
      await list.remove(mid);
      showList();
    } });
    body.replaceChildren(
      h('div.memo-row', {}, h('button.line', { text: '← 목록', onclick: showList }), tag),
      h('div.memo-new.memo-edit', {}, title, text),
      h('div.memo-row', {}, h('span'), del));
    if (isEmpty(m)) title.focus({ preventScroll: true });
  }

  const changed = list => async src => {
    if (!editing) { if (tab !== 'control' && list === data()) await drawList(); return; }
    if (list !== editing.list || src === panel || editing.flush.busy()) return;
    const cur = editing;
    const m = await list.find(cur.id);
    if (editing !== cur) return;
    if (m) { cur.title.value = m.title; cur.text.value = m.text; } else showList();
  };
  const offs = [memos, stickies].map(l => l.onChange(changed(l)));
  const onKey = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close?.(); };
  addEventListener('keydown', onKey);
  // 첫 화면일 때는 바깥을 누르면 닫힘. 메모를 쓰는 중에는 안 닫힘
  const outside = e => { if (tab === 'control' && !e.target.closest('.panel, .tools')) close?.(); };

  const mine = close = async () => {
    if (close === mine) close = null;
    offs.forEach(f => f());
    removeEventListener('keydown', onKey);
    removeEventListener('pointerdown', outside);
    panel.remove();
    await leaveEdit();
  };
  document.getElementById('app').append(panel);
  addEventListener('pointerdown', outside);
  await (id ? showEdit(id) : tab === 'control' ? showControl() : showList());
}
