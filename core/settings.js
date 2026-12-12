// 설정: 계정, 화면(테마, 포인트 색, 글꼴), 앱 설치, 백업
import { config, menuName } from './config.js';
import { h, sure, toast } from './dom.js';
import { lastBackup, saveBackup, readBackup, restore, wasRestored } from './backup.js';
import { fonts, currentFont, setFont, stack } from './fonts.js';
import { installState, install, onInstall } from './install.js';
import { accountCard } from './account.js';
import { themes, theme, setTheme, accent, setAccent, onTheme } from './theme.js';

const day = at => { const d = new Date(at); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
function ago(at) {
  if (!at) return '아직 없음';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  return days <= 0 ? '오늘 저장함' : days === 1 ? '어제 저장함' : `${days}일 전에 저장함`;
}

const APP = {
  app: '지금 앱으로 쓰고 있어요. 인터넷이 없어도 글과 세계를 쓸 수 있어요.',
  ready: '주소창 없이 따로 열리는 앱으로 쓸 수 있어요. 지금 이 브라우저에 있는 글이 앱에서도 그대로 보여요.',
  done: '설치했어요. 바탕화면이나 시작 메뉴에서 열 수 있어요.',
  menu: '이미 설치했다면 바탕화면이나 시작 메뉴에서 열 수 있어요. 아직이라면 크롬 주소창 오른쪽 끝의 설치 그림을 눌러 주세요.',
  file: '지금은 컴퓨터 파일로 열려 있어서 설치할 수 없어요. 크롬에서 웹사이트 주소로 열면 설치할 수 있어요.',
};

export async function renderSettings(view) {
  // 하나를 고르는 줄. now() = 지금 고른 id, look(항목, 버튼) = 버튼 모양 손보기
  const draws = [];
  const choose = (name, list, now, set, look = () => {}) => {
    const all = list.map(x => { const b = h('button.pick', { onclick: () => { set(x.id); draw(); } }, h('span', { text: x.name })); look(x, b); return [x, b]; });
    const draw = () => all.forEach(([x, b]) => b.setAttribute('aria-pressed', String(x.id === now())));
    draw(); draws.push(draw);
    return h('div.set-row', {}, h('h3', { text: name }), h('div.picks', { role: 'group', 'aria-label': name }, ...all.map(([, b]) => b)));
  };
  let font = (await currentFont()).id;

  const last = h('small', { text: ago(await lastBackup()) });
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

  const appNote = h('p.info-hint'), appBtn = h('button.pill-ink', { text: '설치하기', onclick: install });
  const drawApp = () => { const s = installState(); appNote.textContent = APP[s]; appBtn.hidden = s !== 'ready'; };
  drawApp();
  const offApp = onInstall(drawApp);
  const account = accountCard();

  view.append(h('main.page', {}, h('h1', { text: menuName('settings') }), account.el,
    h('section.set-card', {}, h('h2', { text: '화면' }),
      choose('테마', themes, theme, setTheme),
      choose('포인트 색', config.accents, accent, setAccent, (x, b) => b.prepend(h('i.swatch', { 'data-accent': x.id }))),
      choose('글꼴', fonts, () => font, id => { font = id; setFont(id); }, (f, b) => { b.style.fontFamily = stack(f); })),
    h('section.set-card.app-card', {}, h('h2', { text: '앱' }), h('div.set-row', {}, appNote, appBtn)),
    h('section.set-card', {}, h('h2', { text: '백업' }),
      h('div.set-row', {}, h('h3', {}, '백업 저장 ', last), h('button.pill-ink', { text: '저장하기', onclick: async () => { await saveBackup(); last.textContent = ago(Date.now()); toast('백업 파일을 저장했어요'); } })),
      h('div.set-row', {}, h('h3', { text: '백업 불러오기' }), h('button.pill-soft', { text: '파일 고르기', onclick: () => file.click() })),
      h('p.info-hint', { text: '글, 세계, 메모, 포스트잇, 꾸미기까지 모두 파일 하나에 담겨요. 쓴 내용이 그대로 들어 있으니 다른 사람에게 보내지 마세요.' }), file)));
  if (await wasRestored()) toast('백업을 불러왔어요');
  const offTheme = onTheme(() => draws.forEach(d => d()));
  return () => { offTheme(); offApp(); account.off(); };
}
