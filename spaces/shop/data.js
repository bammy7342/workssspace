// 가게 자료. 저장 자리 (ctx.store, 서버에도 같이 올라감)
//   manuals          매뉴얼 목록 [{ id, title, pages(페이지 수), at(고친 시간 ms) }]
//   manual:<id>      매뉴얼 하나 { id, title, ver, note, pages: [페이지], at }
//     페이지 = { id, title, cols(한 줄에 놓을 표 개수), blocks: [표] }
//     표     = { id, title, wide(한 줄 전체), head: [이름표 칸], rows: [{ id, c: [칸 글자], mark: ''|'a'|'b', m(이 칸부터 끝까지 합침, 없으면 null) }] }
// 칸 개수는 head 길이와 같게 맞춤 (fix)
import { config } from './config.js';

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// 모양이 어긋난 자료를 바로잡음 (예전 자료, 붙여 넣기, 서버에서 받은 것)
export function fix(doc) {
  doc.title ??= config.manual.title;
  doc.ver ??= '';
  doc.note ??= config.manual.note;
  doc.pages = Array.isArray(doc.pages) && doc.pages.length ? doc.pages : [newPage()];
  for (const p of doc.pages) {
    p.id ??= newId();
    p.title ??= '';
    p.cols = config.manual.cols.includes(p.cols) ? p.cols : config.manual.pageCols;
    p.blocks = Array.isArray(p.blocks) ? p.blocks : [];
    for (const b of p.blocks) fixBlock(b);
  }
  return doc;
}

export function fixBlock(b) {
  b.id ??= newId();
  b.title ??= '';
  b.wide = !!b.wide;
  b.head = Array.isArray(b.head) && b.head.length ? b.head.map(String) : [''];
  b.rows = Array.isArray(b.rows) ? b.rows : [];
  const n = b.head.length;
  for (const r of b.rows) {
    r.id ??= newId();
    r.c = (Array.isArray(r.c) ? r.c : []).map(v => String(v ?? '')).slice(0, n);
    while (r.c.length < n) r.c.push('');
    r.mark = config.marks.some(k => k.id === r.mark) ? r.mark : '';
    r.m = Number.isInteger(r.m) && r.m >= 0 && r.m < n ? r.m : null;
  }
  return b;
}

export const newPage = (title = '') => ({ id: newId(), title, cols: config.manual.pageCols, blocks: [] });

export function fromTemplate(t) {
  return fixBlock({ title: t.title, head: [...t.head], rows: t.rows.map(c => ({ c: [...c] })) });
}

// 복사본: 모든 id를 새로
export function copyBlock(b) {
  const c = JSON.parse(JSON.stringify(b));
  c.id = newId();
  c.rows.forEach(r => { r.id = newId(); });
  return c;
}
export function copyPage(p) {
  const c = JSON.parse(JSON.stringify(p));
  c.id = newId();
  c.blocks = c.blocks.map(copyBlock);
  return c;
}

export function createData(store) {
  const list = () => store.get('manuals', []);
  const saveList = l => store.set('manuals', l);
  const entry = doc => ({ id: doc.id, title: doc.title, pages: doc.pages.length, at: doc.at });

  return {
    list: async () => (await list()).sort((a, b) => b.at - a.at),
    async get(id) {
      const doc = await store.get('manual:' + id, null);
      return doc ? fix(doc) : null;
    },
    async create(from) {
      const doc = fix(JSON.parse(JSON.stringify(from)));
      doc.id = newId();
      doc.at = Date.now();
      doc.pages = doc.pages.map(copyPage);
      await store.set('manual:' + doc.id, doc);
      await saveList([...(await list()), entry(doc)]);
      return doc;
    },
    async save(doc) {
      doc.at = Date.now();
      await store.set('manual:' + doc.id, doc);
      const l = await list();
      const i = l.findIndex(e => e.id === doc.id);
      if (i < 0) l.push(entry(doc)); else l[i] = entry(doc);
      await saveList(l);
    },
    async remove(id) {
      await store.del('manual:' + id);
      await saveList((await list()).filter(e => e.id !== id));
    },
  };
}
