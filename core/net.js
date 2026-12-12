// 밖에서 가져오는 정보. 받은 것은 기억해 두고, 오래됐을 때만 다시 받음. 인터넷이 안 되면 기억해 둔 것을 보여 줌
// 보내는 것은 어떤 정보가 필요한지뿐이고, 내 글이나 이름은 나가지 않음
import { config } from './config.js';
import { createStore } from './store.js';

const net = createStore('_net', { local: true });     // 임시 저장이라 이 컴퓨터에만
// trim = 받은 것에서 남길 것만 (저장 공간을 아끼려고). 돌려주는 것 { at, data, stale } 또는 null
export async function fetchOften(key, url, minutes, trim = x => x) {
  const old = await net.get(key, null);
  if (old && Date.now() - old.at < minutes * 60000) return old;
  try {
    const r = await fetch(url, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error(r.status);
    const now = { at: Date.now(), data: trim(await r.json()) };
    await net.set(key, now).catch(() => {});
    return now;
  } catch { return old && { ...old, stale: true }; }
}
const ymd = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');

// ── 환율: Frankfurter (유럽중앙은행 기준, 하루 한 번, 열쇠 없이 무료) ──
// { date, stale, of(돈 기호, 단위) → [한 달 동안의 원화 값 …] } 또는 null
export async function rates() {
  const from = new Date(); from.setDate(from.getDate() - 30);
  const got = await fetchOften('rate', `https://api.frankfurter.dev/v1/${ymd(from)}..?base=USD&symbols=${['KRW', ...config.money.map(m => m[0]).filter(c => c !== 'USD')].join()}`, 180);
  const days = got && Object.entries(got.data.rates).sort();
  if (!days?.length) return null;
  return { date: new Date(days.at(-1)[0] + 'T00:00'), stale: got.stale, of: (code, unit = 1) => days.map(([, r]) => unit * r.KRW / (code === 'USD' ? 1 : r[code])).filter(Number.isFinite) };
}

// ── 뉴스: 신문사가 공개한 목록(RSS)의 제목. 브라우저가 바로 읽을 수 없어서 rss2json이 바꿔 줌 (열쇠 없이 무료) ──
const plain = t => new DOMParser().parseFromString(String(t ?? ''), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
const SKIP = /^\[(알림|포토|사진|영상|인사|부고|게시판|표|그래픽|올댓)|운세|날씨/;
const tidy = t => plain(t).replace(/^\[(속보|단독)\]\s*/, '').replace(/\((종합|속보)\d*보?\)$/, '').trim();
const trim = j => (j.items ?? []).map(i => ({ title: tidy(i.title), raw: plain(i.title), link: String(i.link), at: Date.parse(String(i.pubDate).replace(' ', 'T') + 'Z') || 0 }))
  .filter(i => i.title && !SKIP.test(i.raw) && /^https?:\/\//.test(i.link)).map(({ raw, ...i }) => i);
const pairs = t => { const s = t.replace(/[^\p{L}\p{N}]/gu, ''); return new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2))); };

// 같은 소식인지: 제목의 두 글자씩이 많이 겹치면
const alike = (a, b) => { let same = 0; for (const x of a.bits) if (b.bits.has(x)) same++; return same >= 4 && same / Math.min(a.bits.size, b.bits.size) > .3; };

// 나라마다 하나씩 { <나라 id>: { title, link, from, at } }. 주요 뉴스 = 여러 신문사가 같이 다룬 소식. 같으면 새로운 것
export async function news() {
  const { feeds, places } = config.world;
  const got = await Promise.all(feeds.map(([from, url, only]) => fetchOften('news:' + url, 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(url), 60, trim)
    .then(r => (r?.data ?? []).map(i => ({ ...i, from, only, bits: pairs(i.title) })))));
  const all = got.flat();
  for (const i of all) {
    i.score = new Set(all.filter(j => j.from !== i.from && alike(i, j)).map(j => j.from)).size;
    // 제목에 가장 먼저 나오는 나라의 소식으로 봄
    i.place = i.only ?? places.map(p => [p.id, p.words ? i.title.search(new RegExp(p.words)) : -1]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1])[0]?.[0];
  }
  const last = await net.get('news:last', {}), out = {}, used = [];
  for (const p of [...places].sort((a, b) => !a.words - !b.words)) {      // 우리나라는 맨 나중에. 다른 나라 칸에 나온 소식은 빼고
    const top = all.filter(i => i.place === p.id && !used.some(u => alike(u, i))).sort((a, b) => b.score - a.score || b.at - a.at)[0];
    if (top) used.push(top);
    out[p.id] = top ? { title: top.title, link: top.link, from: top.from, at: top.at } : last[p.id];      // 오늘 그 나라 소식이 없으면 앞서 보던 것
  }
  if (all.length) await net.set('news:last', out).catch(() => {});
  return Object.values(out).some(Boolean) ? out : null;
}
