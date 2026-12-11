// 홈 오른쪽의 정보 칸. 무엇을 어떤 순서로 볼지 고를 수 있음
// ws:_core:info = [{ id, type }]. 내용은 ws:_core:card:<id> (예전 대시보드 위젯의 내용도 그대로 이어받음)
import { config } from './config.js';
import { h, toast } from './dom.js';
import { createStore } from './store.js';
import { widgets } from './widgets.js';

const store = createStore('_core');

async function load() {
  const saved = await store.get('info', null);
  if (saved) return saved.filter(c => widgets[c.type]);
  // 처음 한 번: 대시보드에 올려 둔 할 일, 다짐, 사진을 이어받음
  const old = await store.get('board3', []);
  const idOf = type => (Array.isArray(old) ? old : []).find(c => c?.type === type)?.id ?? type;
  const kept = ['motto', 'photo'].filter(t => idOf(t) !== t);
  const has = await Promise.all(kept.map(t => store.get('card:' + idOf(t), null)));
  const first = [...config.info, ...kept.filter((t, i) => has[i])].map(type => ({ id: idOf(type), type }));
  await store.set('info', first);
  return first;
}

export async function createInfo() {
  let cards = await load(), offs = [], editing = false;
  const list = h('div.info-list'), edit = h('button.round', { onclick: () => { editing = !editing; draw(); } });
  const keep = async () => { await store.set('info', cards); draw(); };
  const save = async (id, v) => { try { if (v == null) await store.del('card:' + id); else await store.set('card:' + id, v); return true; } catch { toast('저장 공간이 부족해요'); return false; } };
  const btn = (icon, name, onclick, off) => h('button.mini', { icon, title: name, 'aria-label': name, onclick, disabled: off ? '' : null });

  function drawEdit() {
    const move = (i, d) => { [cards[i], cards[i + d]] = [cards[i + d], cards[i]]; keep(); };
    const rest = Object.keys(widgets).filter(t => !cards.some(c => c.type === t));
    list.replaceChildren(h('p.info-hint', { text: '보고 싶은 것만 켜고, 화살표로 순서를 바꿔요' }),
      ...cards.map((c, i) => h('div.info-row', {}, h('label', {}, h('input', { type: 'checkbox', checked: '', onchange: async () => { cards = cards.filter(x => x !== c); await store.set('infoIds', { ...await store.get('infoIds', {}), [c.type]: c.id }); keep(); } }), h('span', { text: widgets[c.type].name })),
        btn('up', '위로', () => move(i, -1), !i), btn('down', '아래로', () => move(i, 1), i === cards.length - 1))),
      ...rest.map(type => h('div.info-row.off', {}, h('label', {}, h('input', { type: 'checkbox', onchange: async () => { const ids = await store.get('infoIds', {}); cards = [...cards, { id: ids[type] ?? type, type }]; keep(); } })      /* 껐다 켜도 적어 둔 것이 그대로 */, h('span', { text: widgets[type].name })))));
  }
  async function draw() {
    offs.forEach(f => f()); offs = [];
    edit.innerHTML = ''; edit.append(...h('i', { icon: editing ? 'check' : 'tune' }).childNodes);
    edit.title = editing ? '다 골랐어요' : '볼 것 고르기'; edit.setAttribute('aria-label', edit.title);
    if (editing) return drawEdit();
    const mine = offs;
    list.replaceChildren(...cards.map(c => {
      const w = widgets[c.type], box = h('div.card-body');
      store.get('card:' + c.id, null).then(v => w.draw(box, v, x => save(c.id, x))).then(f => { if (!f) return; if (offs === mine) mine.push(f); else f(); });
      return h(`section.info-card.info-${c.type}`, { 'aria-label': w.name }, w.title ? h('h3', { text: w.title }) : null, box);
    }), ...(cards.length ? [] : [h('p.info-hint', { text: '오른쪽 위 버튼을 눌러 보고 싶은 것을 골라 주세요' })]));
  }
  await draw();
  return { el: h('aside.info', { 'aria-label': config.names.info }, h('header', {}, h('h2', { text: config.names.info }), edit), list), off: () => { offs.forEach(f => f()); offs = []; } };
}
