// 글 내용(HTML) 다루기. 저장할 때는 정해 둔 태그만 남기고 나머지(색, 크기, 스크립트 …)는 버림
// 편집 중에는 형광펜이 <span style>이고, 저장할 때는 <mark>
export const MARK = 'rgb(206, 192, 255)';      // 형광펜 표시용. 실제로 보이는 색은 style.css의 --w-mark
const TAG = { P: 'p', DIV: 'p', H1: 'h2', H2: 'h2', H3: 'h3', BLOCKQUOTE: 'blockquote', UL: 'ul', OL: 'ol', LI: 'li', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', MARK: 'mark' };
const BLOCK = 'p,div,h1,h2,h3,blockquote,ul,ol';

export const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const parse = html => new DOMParser().parseFromString(html, 'text/html').body;

export function clean(node) {
  return [...node.childNodes].map(n => {
    if (n.nodeType === 3) return esc(n.data);
    if (n.nodeType !== 1 || n.matches('script,style')) return '';
    if (n.tagName === 'BR') return '<br>';
    const inside = clean(n);
    if (n.tagName === 'A') { const to = n.getAttribute('href') ?? ''; return /^#n-[a-z0-9]+$/.test(to) && inside ? `<a href="${to}">${inside}</a>` : inside; }
    const tag = n.tagName === 'SPAN' && n.style.backgroundColor === MARK ? 'mark' : TAG[n.tagName];
    if (!tag || (tag === 'p' && n.querySelector(BLOCK))) return inside;
    return inside || tag === 'p' ? `<${tag}>${inside || '<br>'}</${tag}>` : '';
  }).join('');
}
export const forEdit = html => clean(parse(html)).replace(/<mark>/g, `<span style="background-color: ${MARK}">`).replace(/<\/mark>/g, '</span>') || '<p><br></p>';
export const safe = html => clean(parse(html));
export const plain = html => safe(html).replace(/<a href[^>]*>|<\/a>/g, '');      // 첨삭 밑줄까지 뺀 글

// 글자만. 줄은 문단마다
export function toText(html) {
  return safe(html).replace(/<li>/g, '- ').replace(/<br><\/(p|li|h2|h3|blockquote)>/g, '</$1>').replace(/<br>|<\/(p|li|h2|h3|blockquote)>/g, '\n')
    .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;|\u00a0/g, ' ').replace(/&amp;/g, '&').trimEnd();
}
export const fromText = text => text.split('\n').map(l => `<p>${esc(l) || '<br>'}</p>`).join('');
export const count = parts => parts.reduce((n, p) => n + toText(p.html).replace(/\n/g, '').length, 0);
