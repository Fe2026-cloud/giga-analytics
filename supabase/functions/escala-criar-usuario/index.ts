// Edge Function: escala-criar-usuario
// Chamada pela escala (Configurações → Acessos). Só o administrador da escala pode usar.
//   · e-mail sem conta: cria a conta com senha temporária ALEATÓRIA (devolvida uma única vez),
//     obriga a troca no 1º acesso e NÃO dá acesso ao GIGA+ Analytics (perfil desativado).
//   · e-mail que já tem conta: só libera o acesso; a senha e o perfil do GIGA+ não mudam.
//   · acao 'nova_senha': gera outra senha temporária para quem já está liberado (nunca para administradores).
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
    if (corpo.acao === 'nova_senha') {
      const { data: alvo } = await admin.from('esc_acessos').select('papel').eq('email', email).maybeSingle();
      if (!alvo) return resp({ error: 'Esse e-mail não está liberado na escala.' }, 400);
      if (alvo.papel === 'admin' || email === chamador) return resp({ error: 'Senha de administrador não é redefinida por aqui.' }, 403);
      let id = '';
      for (let pagina = 1; pagina <= 20 && !id; pagina++) {
        const { data: l, error: el } = await admin.auth.admin.listUsers({ page: pagina, perPage: 200 });
        if (el) return resp({ error: el.message }, 500);
        id = l.users.find((u: { email?: string }) => u.email?.toLowerCase() === email)?.id || '';
        if (l.users.length < 200) break;
      }
      if (!id) return resp({ error: 'Esse e-mail ainda não tem conta. Use Editar e depois Cadastrar / salvar.' }, 400);
      const { data: perfil } = await admin.from('perfis').select('papel').eq('id', id).maybeSingle();
      if (perfil?.papel === 'administrador') return resp({ error: 'Essa conta administra o GIGA+; a senha não é redefinida por aqui.' }, 403);
      const nova = senhaTemporaria();
      const { data: u } = await admin.auth.admin.getUserById(id);
      const { error: es } = await admin.auth.admin.updateUserById(id, { password: nova, user_metadata: { ...(u?.user?.user_metadata || {}), escala_trocar_senha: true } });
      if (es) return resp({ error: es.message }, 400);
      await admin.from('esc_auditoria').insert({ email: chamador, acao: 'nova_senha', detalhe: { para: email } });
      return resp({ ok: true, senha: nova });
    }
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
