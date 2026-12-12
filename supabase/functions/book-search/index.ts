// 책 찾기를 서버가 대신 해 줌. 카카오 키는 Supabase의 비밀 설정(KAKAO_KEY)에만 있고 앱에는 없음
// 받는 것 { q: 찾는 낱말 }  돌려주는 것 { documents: [...] } (카카오 책 검색 그대로)
// 로그인하고 허락된 사람만, 한 사람이 하루 LIMIT번까지
import { createClient } from 'npm:@supabase/supabase-js@2';

const LIMIT = 200;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: '로그인이 필요해요' }, 401);
    const { data: ok } = await admin.from('allowed').select('email').eq('email', (user.email ?? '').toLowerCase()).maybeSingle();
    if (!ok) return json({ error: '허락되지 않은 계정이에요' }, 403);

    const { q } = await req.json().catch(() => ({ q: '' }));
    const word = String(q ?? '').trim().slice(0, 100);
    if (!word) return json({ documents: [] });

    const { data: used } = await admin.rpc('bump_usage', { p_user: user.id });
    if ((used ?? 0) > LIMIT) return json({ error: '오늘 찾을 수 있는 횟수를 다 썼어요' }, 429);

    const key = Deno.env.get('KAKAO_KEY');
    if (!key) return json({ error: '서버에 카카오 키가 없어요' }, 500);
    const r = await fetch('https://dapi.kakao.com/v3/search/book?size=24&query=' + encodeURIComponent(word), {
      headers: { Authorization: 'KakaoAK ' + key },
      signal: AbortSignal.timeout(10000),
    });
    if (r.status === 429) return json({ error: '오늘 찾을 수 있는 횟수를 다 썼어요' }, 429);
    if (!r.ok) return json({ error: '카카오에서 책을 찾지 못했어요' }, 502);
    const j = await r.json();
    // 앱에 필요한 칸만
    const documents = (j.documents ?? []).map((d: Record<string, unknown>) => ({ title: d.title, authors: d.authors, publisher: d.publisher, isbn: d.isbn, thumbnail: d.thumbnail }));
    return json({ documents });
  } catch (e) {
    console.error(e);
    return json({ error: '서버에서 문제가 생겼어요' }, 500);
  }
});
