// 탈퇴: 로그인한 사람의 계정과 서버에 저장된 자료를 모두 지움 (kv, usage는 계정을 지우면 같이 지워짐)
import { createClient } from 'npm:@supabase/supabase-js@2';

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
    const { error: e1 } = await admin.from('kv').delete().eq('user_id', user.id);
    if (e1) throw e1;
    const { error: e2 } = await admin.auth.admin.deleteUser(user.id);
    if (e2) throw e2;
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: '탈퇴하지 못했어요' }, 500);
  }
});
