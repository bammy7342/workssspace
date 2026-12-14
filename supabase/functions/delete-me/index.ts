// 탈퇴: 로그인한 사람의 계정과 서버에 저장된 자료를 모두 지움 (사진 보관함의 내 폴더, kv. usage는 계정을 지우면 같이 지워짐)
// 순서: 사진 → kv → 계정. 사진을 다 지우지 못하면 거기서 멈추고 오류를 돌려줌 (kv와 계정은 그대로 → 다시 탈퇴하면 남은 사진부터)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// photos/<계정 id>/ 안을 1,000개씩 지움. 목록 보기나 지우기가 한 번이라도 실패하면 오류를 던져서 탈퇴를 멈춤
// 지웠는데 같은 파일이 다시 나오면(실제로는 안 지워짐) 끝없이 돌지 않게 멈춤
async function removePhotos(storage: any, uid: string) {
  const bucket = storage.from('photos');
  let last = '';
  for (;;) {
    const { data: files, error: e1 } = await bucket.list(uid, { limit: 1000 });
    if (e1) throw new Error('사진 목록을 보지 못함: ' + (e1.message ?? e1));
    if (!files?.length) return;
    const first = files[0].name;
    if (first === last) throw new Error('사진이 지워지지 않음: ' + first);
    last = first;
    const { error: e2 } = await bucket.remove(files.map((f: any) => `${uid}/${f.name}`));
    if (e2) throw new Error('사진을 지우지 못함: ' + (e2.message ?? e2));
    if (files.length < 1000) return;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: '로그인이 필요해요' }, 401);
    await removePhotos(admin.storage, user.id);
    const { error: e1 } = await admin.from('kv').delete().eq('user_id', user.id);
    if (e1) throw e1;
    const { error: e2 } = await admin.auth.admin.deleteUser(user.id);
    if (e2) throw e2;
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: '탈퇴하지 못했어요. 잠시 뒤 다시 해 주세요' }, 500);
  }
});
