// 진짜 책 찾기. 보내는 것은 찾는 낱말(과 카카오 키)뿐
// 1) 로그인해 있으면 서버가 대신 카카오에서 찾음 (키는 서버에만 있음. supabase/functions/book-search)
// 2) 아니면 내가 넣은 카카오 키로 직접  3) 키도 없으면 오픈 라이브러리 (한국 책은 적음)
// 돌려주는 것 [{ title, by, publisher, isbn, cover, small }]   cover = 큰 표지 주소, small = 큰 것이 안 열릴 때 쓰는 작은 표지
const get = async (url, headers) => {
  const r = await fetch(url, { headers, referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Object.assign(new Error('책 찾기 실패'), { status: r.status });
  return r.json();
};
const safe = u => /^https?:\/\//.test(u ?? '') ? u.replace(/^http:/, 'https:') : '';

const fromKakao = j => (j?.documents ?? []).map(d => {
    let big = '';
    try { big = new URL(d.thumbnail).searchParams.get('fname') ?? ''; } catch {}      // 작은 그림 주소 안에 원래 그림 주소가 들어 있음
    return { title: d.title, by: (d.authors ?? []).join(', '), publisher: d.publisher ?? '', isbn: (d.isbn ?? '').split(' ').filter(Boolean).at(-1) ?? '', cover: safe(big) || safe(d.thumbnail), small: safe(d.thumbnail) };
});
const kakao = async (word, key) => fromKakao(await get('https://dapi.kakao.com/v3/search/book?size=24&query=' + encodeURIComponent(word), { Authorization: 'KakaoAK ' + key }));
async function openLibrary(word) {
  const j = await get('https://openlibrary.org/search.json?limit=24&fields=title,author_name,cover_i&q=' + encodeURIComponent(word));
  const pic = (id, size) => id > 0 ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : '';
  return (j.docs ?? []).map(d => ({ title: d.title, by: (d.author_name ?? []).slice(0, 3).join(', '), publisher: '', isbn: '', cover: pic(d.cover_i, 'L'), small: pic(d.cover_i, 'M') }));
}
// server = ctx.server
export async function findBooks(word, key, server) {
  if (server?.ready()) return fromKakao(await server.call('book-search', { q: word }));
  return key ? kakao(word, key) : openLibrary(word);
}
