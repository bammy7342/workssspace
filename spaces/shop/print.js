// 매뉴얼 인쇄·PDF: A4 가로 한 장에 페이지 하나. 브라우저 인쇄 창에서 'PDF로 저장'을 고르면 PDF
// 색은 지금 고른 포인트 색을 그대로 씀 (어둡게 모드여도 종이는 밝게)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function sheet(doc, p) {
  const block = b => {
    const n = b.head.length;
    const row = r => {
      const shown = r.m == null ? n : r.m + 1;
      let tds = '';
      for (let c = 0; c < shown; c++) tds += `<td${c === r.m ? ` colspan="${n - r.m}"` : ''}>${esc(r.c[c])}</td>`;
      return `<tr${r.mark ? ` class="${r.mark}"` : ''}>${tds}</tr>`;
    };
    return `<section class="block${b.wide ? ' wide' : ''}"><h2>${esc(b.title) || '&nbsp;'}</h2><table>
      <thead><tr>${b.head.map(v => `<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(row).join('')}</tbody></table></section>`;
  };
  return `<div class="page"><header><h1>${esc(p.title || doc.title)}</h1><span>${esc(doc.ver)}</span></header>
    <div class="blocks" style="--cols:${p.cols}">${p.blocks.map(block).join('')}</div>
    ${doc.note ? `<footer>${esc(doc.note)}</footer>` : ''}</div>`;
}

export function printManual(ctx, doc, pages) {
  const css = getComputedStyle(document.documentElement);
  const main = css.getPropertyValue('--main').trim() || '#ff7a4d';
  const onMain = css.getPropertyValue('--on-main').trim() || '#ffffff';
  const font = (css.getPropertyValue('--font-ui').trim() || 'sans-serif').replace(/"/g, "'");
  const style = `@page{size:A4 landscape;margin:9mm}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    body{margin:0;font-family:${font};font-size:8.5pt;line-height:1.35;color:#17171a}
    .page{break-after:page}.page:last-child{break-after:auto}
    header{display:flex;justify-content:space-between;align-items:baseline;gap:12pt;padding-bottom:3pt;margin-bottom:7pt;border-bottom:1.6pt solid ${main}}
    h1{margin:0;font-size:15pt;color:color-mix(in srgb,${main} 72%,#000)}header span{color:#666;font-size:8pt}
    .blocks{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:7pt;align-items:start}
    .block{break-inside:avoid;border:.6pt solid #c9c9ce;border-radius:3pt;overflow:hidden}.block.wide{grid-column:1/-1}
    h2{margin:0;padding:3pt 6pt;background:${main};color:${onMain};font-size:9.5pt;text-align:center}
    table{width:100%;border-collapse:collapse}
    th,td{border:.5pt solid #d2d2d6;padding:2pt 4pt;text-align:center;white-space:pre-wrap;word-break:keep-all}
    tr>:first-child{border-left:0}tr>:last-child{border-right:0}tbody tr:last-child td{border-bottom:0}
    th{background:color-mix(in srgb,${main} 30%,#fff);font-weight:700}td:first-child{font-weight:600}
    tr.a td{background:color-mix(in srgb,${main} 11%,#fff)}tr.b td{background:#ededef}
    footer{margin-top:8pt;padding-top:3pt;border-top:.6pt solid #ccc;color:#666;font-size:7.5pt;text-align:center}`;
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
    <link rel="stylesheet" href="${esc(ctx.fontsCss)}"><style>${style}</style></head><body>${pages.map(p => sheet(doc, p)).join('')}</body></html>`;
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  f.srcdoc = html;
  f.onload = async () => {
    await f.contentDocument.fonts.ready;
    f.contentWindow.onafterprint = () => setTimeout(() => f.remove(), 500);
    f.contentWindow.print();
  };
  document.body.append(f);
}
