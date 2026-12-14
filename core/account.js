// 설정의 '계정' 칸: 구글로 로그인, 서버 저장 상태, 로그아웃, 탈퇴
import { h, sure, toast } from './dom.js';
import { hasServer, state, signIn, onAuth } from './server.js';
import { syncState, onSync, push, logOut, deleteMe } from './sync.js';

const TEXT = {
  none: '서버를 준비하고 있어요. 지금은 이 컴퓨터에만 저장돼요.',
  out: '로그인하면 글과 책 기록이 서버에도 저장돼서, 다른 컴퓨터에서도 이어 쓸 수 있어요. 관리자가 허락한 계정만 쓸 수 있어요.',
  wait: '아직 허락되지 않은 계정이에요. 관리자에게 이 이메일을 알려 주세요.',
  photo: '사진(표지 사진)은 아직 서버에 올라가지 않아요. 가끔 백업 파일도 저장해 주세요.',
};
const when = at => {
  if (!at) return '';
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

export function accountCard() {
  const card = h('section.set-card.account-card');
  const btn = (cls, text, onclick) => h('button.' + cls, { text, onclick });

  function draw() {
    const s = state(), y = syncState();
    const rows = [h('h2', { text: '계정' })];
    if (!hasServer()) rows.push(h('p.info-hint', { text: TEXT.none }));
    else if (!s.user) {
      rows.push(h('div.set-row', {}, h('h3', { text: '로그인' }), h('p.set-note', { text: TEXT.out }),
        btn('pill-ink', '구글로 로그인', async () => { try { await signIn(); } catch { toast('로그인 화면을 열지 못했어요. 인터넷을 확인해 주세요'); } })));
    } else {
      rows.push(h('div.set-row', {}, h('h3', {}, s.user.name || '내 계정', h('small', { text: s.user.email })),
        h('p.set-note', { text: !s.allowed ? TEXT.wait : y.error || (y.left ? `서버에 올릴 것 ${y.left}개가 남아 있어요` : `서버에 저장돼 있어요${y.at ? ' · ' + when(y.at) : ''}`) }),
        s.allowed ? btn('pill-soft', '지금 맞추기', async () => { await push(); toast(syncState().error || '서버와 맞췄어요'); }) : null,
        btn('pill-soft', '로그아웃', async () => {
          if (await sure('로그아웃할까요?', '이 컴퓨터에서 내 글, 기록, 사진을 지워요. 서버에 저장돼 있어서 다시 로그인하면 돌아와요. 아직 못 올린 것이 있으면 백업 파일부터 만들어요.', '로그아웃')) await logOut();
        })));
      if (s.allowed) {
        rows.push(h('p.info-hint', { text: TEXT.photo }));
        rows.push(h('div.set-row.danger', {}, h('h3', { text: '탈퇴' }), h('p.set-note', { text: '계정과 서버의 내 자료를 모두 지워요. 되돌릴 수 없어요.' }),
          btn('pill-soft', '탈퇴하기', async () => {
            if (!await sure('정말 탈퇴할까요?', '계정과 서버에 저장된 글, 세계, 책 기록, 사진이 모두 지워지고 되돌릴 수 없어요. 필요하면 먼저 아래 백업을 저장해 주세요.', '탈퇴')) return;
            try { await deleteMe(); } catch { toast('탈퇴하지 못했어요. 잠시 뒤에 다시 해 주세요'); }
          })));
      }
    }
    rows.push(h('a.set-link', { href: 'privacy.html', target: '_blank', rel: 'noopener', text: '개인정보 안내' }));
    card.replaceChildren(...rows);
  }
  draw();
  const offs = [onAuth(draw), onSync(draw)];
  return { el: card, off: () => offs.forEach(f => f()) };
}
