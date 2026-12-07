// Edge Function: escala-criar-usuario
// Chamada pela escala (Configurações → Acessos). Só o administrador da escala pode usar.
//   · e-mail sem conta: cria a conta com senha temporária ALEATÓRIA (devolvida uma única vez),
//     obriga a troca no 1º acesso e NÃO dá acesso ao GIGA+ Analytics (perfil desativado).
//   · e-mail que já tem conta: só libera o acesso; a senha e o perfil do GIGA+ não mudam.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PAPEIS = ['admin', 'editor', 'leitor'];
const TABELAS = ['rls', 'rln', 'inf', 'ls', 'fn', 'ge'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const resp = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function senhaTemporaria(n = 14) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const limite = 256 - (256 % A.length);
  let s = '';
  while (s.length < n || !/[A-Z]/.test(s) || !/[a-z]/.test(s) || !/[0-9]/.test(s)) {
    if (s.length >= n) s = '';
    const b = crypto.getRandomValues(new Uint8Array(1))[0];
    if (b < limite) s += A[b % A.length];
  }
  return s;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    if (!jwt) return resp({ error: 'Sem autorização.' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: quem, error: eq } = await admin.auth.getUser(jwt);
    const chamador = quem?.user?.email?.toLowerCase();
    if (eq || !chamador) return resp({ error: 'Sessão inválida. Entre de novo.' }, 401);
    const { data: eu } = await admin.from('esc_acessos').select('papel').eq('email', chamador).maybeSingle();
    if (eu?.papel !== 'admin') return resp({ error: 'Só o administrador da escala pode cadastrar.' }, 403);

    const corpo = await req.json();
    const email = String(corpo.email || '').trim().toLowerCase();
    const nome = String(corpo.nome || '').trim().slice(0, 120);
    const papel = String(corpo.papel || '');
    const boards = papel === 'admin' ? [] : (Array.isArray(corpo.boards) ? corpo.boards.filter((b: string) => TABELAS.includes(b)) : []);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resp({ error: 'E-mail inválido.' }, 400);
    if (!PAPEIS.includes(papel)) return resp({ error: 'Perfil inválido.' }, 400);
    if (papel !== 'admin' && !boards.length) return resp({ error: 'Marque pelo menos uma tabela.' }, 400);
    if (email === chamador && papel !== 'admin') return resp({ error: 'Você não pode tirar o seu próprio acesso de administrador.' }, 400);

    const senha = senhaTemporaria();
    const { data: novo, error: ec } = await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { nome_completo: nome || email, escala_trocar_senha: true },
    });
    const jaExiste = !!ec && /already|registered|exists/i.test(ec.message);
    if (ec && !jaExiste) return resp({ error: ec.message }, 400);

    if (!jaExiste && novo?.user) {
      // conta nova só para a escala: bloqueia o GIGA+ Analytics (leitura e gravação)
      const { error: ep } = await admin.from('perfis').update({ ativo: false, papel: 'visualizacao' }).eq('id', novo.user.id);
      if (ep) {
        await admin.auth.admin.deleteUser(novo.user.id);
        return resp({ error: 'Não foi possível bloquear o acesso ao GIGA+; a conta não foi criada.' }, 500);
      }
    }

    const { error: ea } = await admin.from('esc_acessos')
      .upsert({ email, nome: nome || null, papel, boards, criado_por: chamador }, { onConflict: 'email' });
    if (ea) return resp({ error: 'Conta ' + (jaExiste ? 'já existia' : 'criada') + ', mas o acesso não foi liberado: ' + ea.message }, 500);

    return resp(jaExiste ? { ok: true, criada: false } : { ok: true, criada: true, senha });
  } catch (e) {
    return resp({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
