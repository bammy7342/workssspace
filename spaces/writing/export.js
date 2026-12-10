// 내보내기: 워드(.doc), 글자만(.txt), PDF(인쇄 창)
import { plain, toText, esc } from './text.js';

const fileName = t => (t.trim() || '제목 없음').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60);
function download(name, type, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// 긴 글이면 챕터 제목도 같이
const body = ({ title, type, parts }) => `<h1>${esc(title.trim() || '제목 없음')}</h1>` + parts.map((p, i) =>
  (type === 'long' ? `<h2 class="chapter">${esc(p.title.trim() || `${i + 1}장`)}</h2>` : '') + plain(p.html)).join('');
const css = font => `body{font-family:${font};font-size:11.5pt;line-height:1.8;color:#222}h1{font-size:22pt;margin:0 0 18pt}h2{font-size:15pt;margin:18pt 0 6pt}
  p{margin:0 0 6pt}blockquote{margin:8pt 0;padding-left:12pt;border-left:3pt solid #bbb;color:#555}mark{background:#ded4ff;color:inherit}`;
const html = (d, font, head = '') => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(fileName(d.title))}</title>${head}<style>${css(font)}</style></head><body>${body(d)}</body></html>`;

export const toWord = d => download(fileName(d.title) + '.doc', 'application/msword', html(d, "'Malgun Gothic', sans-serif"));
export const toTxt = d => download(fileName(d.title) + '.txt', 'text/plain', [d.title.trim() || '제목 없음',
  ...d.parts.map((p, i) => (d.type === 'long' ? `[${p.title.trim() || `${i + 1}장`}]\n\n` : '') + toText(p.html))].join('\n\n').replace(/\n/g, '\r\n'));
export function toPdf(d, font, fontsCss) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  f.srcdoc = html(d, font.replace(/"/g, "'"), `<link rel="stylesheet" href="${esc(fontsCss)}"><style>@page{margin:22mm}.chapter:not(:first-of-type){break-before:page}</style>`);
  f.onload = async () => {
    await f.contentDocument.fonts.ready;
    f.contentWindow.onafterprint = () => setTimeout(() => f.remove(), 500);
    f.contentWindow.print();
  };
  document.body.append(f);
}
