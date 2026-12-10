// 설정 화면: 백업 저장, 백업 불러오기
import { config, menuName } from './config.js';
import { h, sure, toast } from './dom.js';
import { lastBackup, saveBackup, readBackup, restore, wasRestored } from './backup.js';

const day = at => { const d = new Date(at); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
function ago(at) {
  if (!at) return '아직 없음';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  return days <= 0 ? '오늘 저장함' : days === 1 ? '어제 저장함' : `${days}일 전에 저장함`;
}

export async function renderSettings(view) {
  const d = config.drafts.settings;
  const last = h('small', { text: ago(await lastBackup()) });
  const row = (name, side, onclick) => h('li.custom-item', {}, h('button.custom-row', { onclick }, h('span', { text: name }), side, h('i', { icon: 'next' })));

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: '' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';              // 같은 파일을 다시 골라도 되게
    if (!f) return;
    const b = await readBackup(f);
    if (!b) { toast('이 앱의 백업 파일이 아니에요'); return; }
    if (!await sure('백업을 불러올까요?', `${day(b.at)}에 저장한 내용으로 모두 바뀌어요. 지금 있는 내용은 파일로 먼저 저장해 둘게요.`, '불러오기')) return;
    try {
      await saveBackup('불러오기전');
      await new Promise(r => setTimeout(r, 1200));      // 파일 저장이 끝난 뒤에 앱을 새로 엶
      await restore(b);
    } catch { toast('불러오지 못했어요. 내용은 그대로예요'); }
  });

  view.append(h('main.draft', {}, h('section.draft-card', {},
    h('h1', { text: menuName('settings') }),
    h('p', { text: d.text }),
    h('ul', {},
      row('백업 저장', last, async () => { await saveBackup(); last.textContent = ago(Date.now()); toast('백업 파일을 저장했어요'); }),
      row('백업 불러오기', h('small', { text: '파일 고르기' }), () => file.click()),
      ...d.rows.map(r => h('li', {}, h('span', { text: r }), h('small', { text: '준비 중' })))),
    h('small.set-note', { text: '글, 메모, 포스트잇, 사진, 꾸미기까지 모두 파일 하나에 담겨요. 파일에는 쓴 내용이 그대로 들어 있으니 다른 사람에게 보내지 마세요.' }), file)));
  if (await wasRestored()) toast('백업을 불러왔어요');
}
