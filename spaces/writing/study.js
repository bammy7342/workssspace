// 책장 오른쪽의 '공부' 칸: 오늘의 글쓰기 공부(config의 lessons) + 공부 노트. 노트는 적는 대로 저장됨
import { config } from './config.js';
import { uid, when } from './data.js';

const DAY = 864e5, dayNo = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY);
// 주소만 적어도 열리게. 웹 주소가 아니면 null
const linkOf = t => { try { const u = new URL(/^[a-z]+:/i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u : null; } catch { return null; } };

export async function createStudy(app, data) {
  const { h, ic } = app, names = config.study, all = config.lessons;
  const el = h('aside.w-study', { 'aria-label': names.title });
  let at = dayNo() % all.length;

  async function list() {
    const notes = await data.studies(), today = dayNo() % all.length;
    const lesson = h('section.w-lesson');
    const drawLesson = () => {
      const l = all[at], move = d => { at = (at + d + all.length) % all.length; drawLesson(); };
      lesson.replaceChildren(
        h('header', {}, h('h3', { text: at === today ? names.today : names.other }), app.tool('prev', '앞의 공부', () => move(-1)), app.tool('next', '다음 공부', () => move(1))),
        h('b', { text: l.name }), h('p', { text: l.text }),
        h('div.w-try', {}, h('small', { text: '해 보기' }), h('p', { text: l.try })),
        h('button.w-link', { text: '노트에 적기', onclick: () => edit({ title: l.name, text: '', link: '' }) }));
    };
    drawLesson();
    el.replaceChildren(h('h2', { text: names.title }), h('div.w-studylist', {}, lesson,
      h('section.w-studynotes', {}, h('header', {}, h('h3', { text: `${names.notes}${notes.length ? ' ' + notes.length : ''}` }), app.tool('plus', '새 노트', () => edit({ title: '', text: '', link: '' }))),
        ...notes.map(n => h('button.w-studynote', { onclick: () => edit(n) }, h('b', { text: n.title.trim() || n.text.trim().split('\n')[0] || n.link }),
          n.title.trim() && n.text.trim() ? h('p', { text: n.text.trim() }) : null, h('small', { text: [when(n.at), linkOf(n.link)?.hostname.replace(/^www\./, '')].filter(Boolean).join(' · ') }))),
        ...(notes.length ? [] : [h('p.w-hint', { text: names.empty })]))));
  }

  function edit(old) {
    const mark = app.savedMark(), note = { id: uid(), ...old }, keep = () => mark.wait(() => data.saveStudy(note));      // 칠 때마다 저장하고 '저장됨' 표시
    const title = h('input.w-studytitle', { placeholder: '무엇을 알아봤나요?', 'aria-label': '제목', maxlength: 80 }), text = h('textarea.w-studytext', { placeholder: '알게 된 것을 적어요', 'aria-label': '내용' });
    const link = h('input.w-input', { placeholder: '참고한 주소 (없어도 돼요)', 'aria-label': '참고한 주소', maxlength: 600 });
    const open = h('a.w-btn', { target: '_blank', rel: 'noopener noreferrer', text: '열기' });
    const drawLink = () => { const u = linkOf(note.link.trim()); open.hidden = !u; if (u) open.href = u.href; };
    for (const [k, box] of [['title', title], ['text', text], ['link', link]]) { box.value = note[k]; box.addEventListener('input', () => { note[k] = box.value; drawLink(); keep(); }); }
    drawLink();
    el.replaceChildren(h('header.w-studybar', {}, app.tool('back', '공부로 돌아가기', list), h('i.w-push'), mark.el,
      old.id ? app.tool('trash', '노트 지우기', async () => {
        await data.dropStudy(note.id); await list();
        app.toast('노트를 지웠어요', '되돌리기', async () => { await data.saveStudy(note, note.at); if (el.isConnected) list(); });
      }) : null), title, text, h('div.w-studylink', {}, link, open));
    (title.value ? text : title).focus();
  }
  await list();
  return el;
}
