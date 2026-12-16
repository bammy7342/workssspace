// 매장 앱 백업 가져오기. 가게만 따로 떼어 만든 '새 매장 앱'의 백업 파일을 이 가게에 넣음
// 파일 = { kind: 'shop-backup', version: 1, appId, at, data: { 'shop:<key>': 값, '_idea:<key>': 값, '_core:<key>': 값 } }
//   앱 이름은 보지 않고 kind로만 알아봄
// 넣는 방법
//   - 매장 앱의 첫 가게('' 자리)는 여기서 가게 하나('a' + appId)로 들어감. 같은 앱 백업을 다시 가져오면 같은 가게에 덮어씀
//   - 매장 앱에서 더한 다른 가게는 id 그대로
//   - 목록(매뉴얼·정산·발주서)은 id로 합치고, 같은 id의 내용은 가져온 것으로 바꿈
//   - 계획(_idea)은 ctx.idea.add로 브레인스토밍에 넣음 (가게에서 시작한 것으로)
//   - _core(테마 등)는 넣지 않음
const KIND = 'shop-backup', VERSION = 1;

export async function readShopBackup(file) {
  try {
    const b = JSON.parse(await file.text());
    const ok = b.kind === KIND && b.version >= 1 && b.version <= VERSION && typeof b.appId === 'string' && /^[\w-]+$/.test(b.appId)
      && b.data && typeof b.data === 'object';
    return ok ? b : null;
  } catch { return null; }
}

const mergeById = (old, add) => {
  const out = Array.isArray(old) ? [...old] : [];
  for (const e of Array.isArray(add) ? add : []) {
    const i = out.findIndex(x => x.id === e.id);
    if (i < 0) out.push(e); else out[i] = e;
  }
  return out;
};

// 무엇이 얼마나 들어 있는지 + 실제로 넣을 일
export function planImport(b, stores) {
  const first = 'a' + b.appId;
  const sidOf = s => (s ? s : first);
  const tail = s => ':' + sidOf(s);
  const shop = {}, trees = [];
  for (const [k, v] of Object.entries(b.data)) {
    if (k.startsWith('shop:')) shop[k.slice(5)] = v;
    else if (k.startsWith('_idea:tree:') && v && typeof v === 'object') trees.push(v);
  }
  const puts = {}, lists = {};
  let months = 0, orders = 0, manuals = 0;
  for (const [k, v] of Object.entries(shop)) {
    let m;
    if (k === 'stores' || k === 'tab') continue;
    if (k === 'manuals') lists.manuals = v;
    else if (/^manual:[\w-]+$/.test(k)) { puts[k] = v; manuals++; }
    else if ((m = /^settles(?::([\w-]+))?$/.exec(k))) lists['settles' + tail(m[1])] = v;
    else if ((m = /^settle:(?:([\w-]+):)?(\d{4}-\d{2})$/.exec(k))) { puts[`settle${tail(m[1])}:${m[2]}`] = v; months++; }
    else if ((m = /^orders(?::([\w-]+))?$/.exec(k))) lists['orders' + tail(m[1])] = v;
    else if ((m = /^order:items(?::([\w-]+))?$/.exec(k))) puts['order:items' + tail(m[1])] = v;
    else if (/^order:[\w-]+$/.test(k) && v && typeof v === 'object') { puts[k] = { ...v, sid: sidOf(v.sid) }; orders++; }
  }
  // 가게 이름: 이미 있는 다른 가게와 이름이 같으면 뒤에 '(매장 앱)'
  const theirs = Array.isArray(shop.stores) && shop.stores.length ? shop.stores : [{ id: '', name: '우리 가게' }];
  const add = theirs.map(s => {
    const id = sidOf(s.id), mine = stores.find(x => x.id === id);
    let name = String(s.name || '매장');
    if (!mine && stores.some(x => x.name === name)) name += ' (매장 앱)';
    return { id, name: mine ? mine.name : name };
  });
  return { add, puts, lists, trees, count: { manuals, months, orders, trees: trees.length, stores: add.filter(s => !stores.some(x => x.id === s.id)).length } };
}

export async function runImport(ctx, plan) {
  const st = ctx.store;
  const stores = await st.get('stores', null) ?? [{ id: '', name: '우리 가게' }];
  await st.set('stores', mergeById(stores, plan.add));
  for (const [k, v] of Object.entries(plan.puts)) await st.set(k, v);
  for (const [k, v] of Object.entries(plan.lists)) await st.set(k, mergeById(await st.get(k, []), v));
  for (const t of plan.trees) await ctx.idea.add(t);
}

// 가게 화면의 버튼이 부름. 끝나면 done()
export function importButton(ctx, done) {
  const { h } = ctx;
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: '' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    const b = await readShopBackup(f);
    if (!b) { ctx.toast('매장 앱의 백업 파일이 아니에요'); return; }
    const stores = await ctx.store.get('stores', null) ?? [{ id: '', name: '우리 가게' }];
    const plan = planImport(b, stores);
    const c = plan.count, d = new Date(b.at || Date.now());
    const what = [`매뉴얼 ${c.manuals}개`, `정산 ${c.months}달`, `발주서 ${c.orders}장`, `계획 ${c.trees}개`].join(', ');
    const where = plan.add.map(s => `'${s.name}'`).join(', ');
    if (!await ctx.sure('매장 앱 백업을 가져올까요?',
      `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일에 저장한 백업이에요. ${what}가 ${where} 가게로 들어가요. 계획은 ${ctx.names.idea}에 들어가요. 전에 가져온 적이 있으면 그 내용은 이 백업으로 바뀌어요.`, '가져오기')) return;
    try {
      await runImport(ctx, plan);
      ctx.toast(`가져왔어요: ${what}`);
      done();
    } catch (e) { console.warn(e); ctx.toast('가져오는 중에 문제가 생겼어요. 저장 공간이 가득 찼을 수 있어요'); }
  });
  return h('span.s-import', {}, file,
    h('button.s-btn.quiet', { icon: 'down', title: '매장 앱에서 저장한 백업 파일을 이 가게에 넣어요', onclick: () => file.click() }, h('span', { text: '매장 앱 가져오기' })));
}
