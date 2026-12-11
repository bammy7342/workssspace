// 메모, 지난 버전, 내보내기, 글 정보 칸. 모두 [요소…]를 돌려줌
import { config } from './config.js';
import { toText, fromText } from './text.js';
import { newPart, nameOf, num } from './data.js';
import { toWord, toTxt, toPdf } from './export.js';

export const chip = (app, text, on, onclick) => app.h('button.w-chip', { text, 'aria-pressed': String(on), onclick });
export const numOf = i => String(i + 1).padStart(2, '0');
export const partName = (p, i) => p.title.trim() || `${i + 1}장`;

let allMemos = false;
export async function memoView(app, { insert, redraw }) {
  const { h } = app;
  const list = (await app.memos.list({ all: allMemos })).sort((a, b) => b.at - a.at);
  const tab = (text, on) => chip(app, text, allMemos === on, () => { allMemos = on; redraw(); });
  return [h('div.w-chips', {}, tab(app.title, false), tab('전체', true)),
    ...list.map(m => h('div.w-box', {}, m.title.trim() ? h('b', { text: m.title }) : null, m.text.trim() ? h('p', { text: m.text }) : null,
      h('button.w-link', { text: '글에 넣기', onclick: () => insert([m.title.trim(), m.text.trim()].filter(Boolean).join('\n')) }))),
    ...(list.length ? [] : [h('p.w-empty', { text: allMemos ? '아직 메모가 없어요' : `${app.title}에 적은 메모가 없어요` })])];
}

export async function oldView(app, data, id, { restore }) {
  const { h } = app;
  const list = await data.olds(id);
  return [h('p.w-hint', { text: `저장 버튼을 누를 때, 글을 열 때, 쓰는 동안 ${config.versionEvery}분마다 남겨요. 최근 ${config.versions}개까지 있어요.` }),
    ...list.map(v => {
      const t = new Date(v.at), hm = [t.getHours(), t.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
      const text = h('p', { hidden: '', text: v.parts.map((p, i) => (v.type === 'long' ? `[${partName(p, i)}]\n` : '') + toText(p.html)).join('\n\n') });
      const back = h('button.w-link', { hidden: '', text: '이때로 되돌리기', onclick: () => restore(structuredClone(v)) });
      return h('div.w-box', {}, h('button.w-fold', { onclick: () => { text.hidden = back.hidden = !text.hidden; } },
        h('b', { text: `${t.getMonth() + 1}월 ${t.getDate()}일 ${hm}` }), h('small', { text: num(v.chars) + '자' })), text, back);
    }),
    ...(list.length ? [] : [h('p.w-empty', { text: '아직 남은 버전이 없어요' })])];
}

export function outView(app, now, font) {
  const { h } = app;
  return [
    ['워드 파일', '워드와 한글에서 열려요 (.doc)', () => toWord(now())],
    ['글자만', '메모장에서 열려요 (.txt)', () => toTxt(now())],
    ['PDF', '인쇄 창에서 "PDF로 저장"을 고르세요', () => toPdf(now(), font().css, app.fontsCss)],
  ].map(([name, note, run]) => h('button.w-box.w-press', { onclick: run }, h('b', { text: name }), h('small', { text: note })));
}

export async function infoView(app, data, piece, { setType, onFont, redraw, remove }) {
  const { h } = app;
  const folders = await data.folders();
  const set = async props => { Object.assign(piece, props); await data.patch(piece.id, props); redraw(); };
  const group = (name, ...kids) => h('section.w-group', {}, h('h3', { text: name }), h('div.w-chips', {}, ...kids));
  const tag = h('input.w-input.w-tag', { placeholder: '태그 적고 Enter', 'aria-label': '새 태그', maxlength: 20 });
  tag.addEventListener('keydown', e => {
    const t = tag.value.trim().replace(/^#/, '');
    if (e.key === 'Enter' && !e.isComposing && t) set({ tags: [...new Set([...piece.tags, t])] });
  });
  return [
    piece.type === 'world' ? null : group('종류', ...Object.entries(config.types).filter(([k]) => k !== 'world').map(([k, t]) => chip(app, t.name, piece.type === k, () => { if (piece.type !== k) setType(k); }))),
    group('폴더', chip(app, '없음', !piece.folder, () => set({ folder: null })), ...folders.map(f => chip(app, f, piece.folder === f, () => set({ folder: f }))),
      h('button.w-chip.w-quiet', { text: '+ 폴더', onclick: async () => {
        const f = await app.ask('새 폴더', { hint: '폴더 이름', max: 30 });
        if (f) { await data.addFolder(f); set({ folder: f }); }
      } })),
    group('태그', ...piece.tags.map(t => h('button.w-chip', { text: `#${t} ×`, title: '눌러서 빼기', onclick: () => set({ tags: piece.tags.filter(x => x !== t) }) })), tag),
    piece.type === 'world' ? null : group('본문 글꼴', ...app.fonts.map(f => {
      const b = chip(app, f.name, piece.font === f.id, () => { set({ font: f.id }); onFont(); });
      b.style.fontFamily = f.css;
      return b;
    })),
    h('button.w-link.w-danger', { text: '이 작품 지우기', onclick: remove }),
  ].filter(Boolean);
}

export const fontOf = (app, piece) => app.fonts.find(x => x.id === piece.font) ?? app.fonts[0];

// 작품 지우기. 글이 있는 작품의 세계는 '세계만' 작품으로 책장에 남고, 세계만 있는 작품은 세계까지 지움. after는 지운 뒤와 되돌린 뒤에 부름
export async function removePiece(app, data, p, after) {
  const lone = p.type === 'world';
  if (!await app.sure(`'${nameOf(p)}' 작품을 지울까요?`, lone ? '세계 안의 생각과 지난 버전이 모두 지워져요.' : `글과 지난 버전이 같이 지워져요.${p.worlds?.length ? ' 세계는 서재에 따로 남아요.' : ''}`)) return;
  const others = (await data.list()).filter(x => x.id !== p.id).flatMap(x => x.worlds ?? []);
  const undos = [await data.remove(p.id), ...(lone && app.worlds ? await Promise.all((p.worlds ?? []).filter(w => !others.includes(w)).map(app.worlds.remove)) : [])];
  after();
  app.toast('작품을 지웠어요', '되돌리기', async () => { for (const undo of undos.reverse()) await undo(); after(); });
}

// 긴 글의 챕터를 하나로 잇기. 챕터 제목은 글 속 제목으로, 첨삭은 그대로
export function joinParts(parts) {
  const solo = parts.length === 1 && !parts[0].title.trim();
  const html = solo ? parts[0].html : parts.map((p, i) => fromText(partName(p, i)).replace(/(<\/?)p>/g, '$1h2>') + p.html).join('');
  return [{ ...newPart('', html), notes: parts.flatMap(p => p.notes ?? []) }];
}

// 오늘 쓴 글자. 누르면 목표 바꾸기
export async function goalButton(app, data) {
  const { h } = app;
  const label = h('span'), fill = h('i');
  const set = async n => {
    const goal = await data.goal(), now = n ?? await data.todayCount();
    label.textContent = `오늘 ${num(now)} / ${num(goal)}자`;
    fill.style.width = Math.min(100, now / goal * 100) + '%';
  };
  const el = h('button.w-goal', { title: '눌러서 하루 목표 바꾸기', onclick: async () => {
    const v = await app.ask('하루 목표 (글자)', { value: String(await data.goal()), ok: '저장', max: 6 });
    const n = parseInt(v?.replace(/[^0-9]/g, ''), 10);
    if (n > 0) { await data.setGoal(n); set(); }
  } }, label, h('i.w-bar', {}, fill));
  await set();
  return Object.assign(el, { set });
}
