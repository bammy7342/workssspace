// 메모장 공간. 화면 3개: 폴더 선택 → 메모 목록 → 메모 쓰기
// 주소(path):  ''            폴더 선택
//              'f/<폴더id>'      그 폴더의 메모 목록
//              'f/<폴더id>/<메모id>'  메모 쓰기
// 저장: ctx.store 'folders' = [{ id, name, at }], 'notes' = [{ id, folder, text, at }]
// 메모 제목은 따로 없고 첫 줄을 제목으로 씀

let flush = null;   // 쓰는 중인 메모 바로 저장 (화면 바꿀 때, 나갈 때)

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// 작은 DOM 도우미: h('div.a.b', { onclick }, 자식...)
function h(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter(k => k != null));
  return el;
}

function when(t) {
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString())
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const md = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()}년 ${md}`;
}

const firstLine = s => s.split('\n').find(l => l.trim())?.trim() || '';

export async function mount(root, ctx) {
  ctx.loadCss(new URL('./style.css', import.meta.url));
  const st = ctx.store;

  let folders = await st.get('folders', null);
  if (!folders) {                                    // 처음 들어왔을 때 폴더 하나
    folders = [{ id: uid(), name: '기본', at: Date.now() }];
    await st.set('folders', folders);
  }
  let notes = await st.get('notes', []);
  const saveFolders = () => st.set('folders', folders);
  const saveNotes = () => st.set('notes', notes);

  // 공간 안 뒤로가기 (하위 화면에서만. 셸의 뒤로가기는 CSS로 숨김)
  const backBtn = to => h('button.m-back', { type: 'button', onclick: () => ctx.go(to) }, '← 뒤로가기');

  // ── 1. 폴더 선택 ──
  function folderView() {
    const grid = h('div.m-grid');
    for (const f of folders) {
      const n = notes.filter(x => x.folder === f.id).length;
      grid.append(h('button.m-folder', { type: 'button', onclick: () => ctx.go(`f/${f.id}`) },
        h('b', { text: f.name }), h('span', { text: `메모 ${n}개` })));
    }
    grid.append(h('button.m-folder.m-add', {
      type: 'button',
      onclick: async () => {
        const name = prompt('새 폴더 이름')?.trim();
        if (!name) return;
        folders.push({ id: uid(), name, at: Date.now() });
        await saveFolders();
        render(ctx.path);
      },
    }, h('b', { text: '+' }), h('span', { text: '새 폴더' })));
    return h('div.m', {}, h('h1.m-title', { text: '메모장' }), grid);
  }

  // ── 2. 메모 목록 ──
  function listView(f) {
    const list = h('div.m-list');
    const mine = notes.filter(x => x.folder === f.id).sort((a, b) => b.at - a.at);
    for (const x of mine) {
      const [title, ...rest] = x.text.trim().split('\n');
      list.append(h('button.m-note', { type: 'button', onclick: () => ctx.go(`f/${f.id}/${x.id}`) },
        h('b', { text: title.trim() || '빈 메모' }),
        h('span', { text: rest.join(' ').trim() || ' ' }),
        h('small', { text: when(x.at) })));
    }
    if (!mine.length) list.append(h('p.m-empty', { text: '아직 메모가 없어요' }));

    const tools = h('div.m-tools', {},
      h('button', {
        type: 'button',
        onclick: async () => {
          const name = prompt('폴더 이름', f.name)?.trim();
          if (!name) return;
          f.name = name;
          await saveFolders();
          render(ctx.path);
        },
      }, '이름 바꾸기'),
      h('i', { text: '·' }),
      h('button', {
        type: 'button',
        onclick: async () => {
          if (!confirm(`'${f.name}' 폴더와 안의 메모 ${mine.length}개를 지울까요?`)) return;
          folders = folders.filter(y => y !== f);
          notes = notes.filter(y => y.folder !== f.id);
          await Promise.all([saveFolders(), saveNotes()]);
          ctx.go('');
        },
      }, '폴더 삭제'));

    const add = h('button.m-new', {
      type: 'button',
      onclick: async () => {
        const x = { id: uid(), folder: f.id, text: '', at: Date.now() };
        notes.push(x);
        await saveNotes();
        ctx.go(`f/${f.id}/${x.id}`);
      },
    }, '+ 새 메모');

    return h('div.m.m-sub', {}, backBtn(''), h('h1.m-title', { text: f.name }), tools, add, list);
  }

  // ── 3. 메모 쓰기 ──
  function editView(f, x) {
    const stamp = h('p.m-when', { text: when(x.at) });
    const ta = h('textarea.m-text', { placeholder: '첫 줄이 제목이 돼요', spellcheck: 'false' });
    ta.value = x.text;

    let timer = 0;
    const save = () => {
      clearTimeout(timer); timer = 0;
      if (ta.value === x.text) return;
      x.text = ta.value; x.at = Date.now();
      stamp.textContent = when(x.at);
      return saveNotes();
    };
    ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 400); });
    flush = save;

    const del = h('button.m-del', {
      type: 'button',
      onclick: async () => {
        if (x.text.trim() && !confirm('이 메모를 지울까요?')) return;
        flush = null;
        notes = notes.filter(y => y !== x);
        await saveNotes();
        ctx.go(`f/${f.id}`);
      },
    }, '메모 삭제');

    requestAnimationFrame(() => { if (!x.text) ta.focus(); });
    return h('div.m.m-sub.m-edit', {}, backBtn(`f/${f.id}`), stamp, h('div.m-paper', {}, ta), del);
  }

  // 빈 메모는 쓰기 화면을 나가면 지움
  async function leaveEditor() {
    await flush?.();
    flush = null;
    const before = notes.length;
    notes = notes.filter(x => x.text.trim() || location.hash.endsWith(`/${x.id}`));
    if (notes.length !== before) await saveNotes();
  }

  async function render(path) {
    await leaveEditor();
    const [kind, fid, nid] = path.split('/');
    const f = kind === 'f' && folders.find(y => y.id === fid);
    const x = f && nid && notes.find(y => y.id === nid && y.folder === f.id);
    let view;
    if (!path) view = folderView();
    else if (f && !nid) view = listView(f);
    else if (x) view = editView(f, x);
    else { ctx.go(''); return; }
    root.replaceChildren(view);
    root.closest('.space')?.scrollTo(0, 0);
  }

  ctx.onRoute(render);
  await render(ctx.path);
}

export async function unmount() {
  await flush?.();
  flush = null;
}
