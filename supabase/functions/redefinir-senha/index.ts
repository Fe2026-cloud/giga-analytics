// Edge Function: redefinir-senha
// Chamada pela tela de Administração (botão "Gerar nova senha"). Gera uma senha temporária
// ALEATÓRIA para outra conta, devolvida uma única vez, e obriga a troca no próximo acesso.
// Só um administrador ativo pode usar; a própria senha não é redefinida por aqui.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// sem caracteres que se confundem (0/O, 1/l/I), para dar para ditar por telefone
function senhaTemporaria(n = 10) {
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
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  try {
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    if (!jwt) return jsonResponse({ error: 'Sem autorização.' }, 401);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: quem, error: erroQuem } = await admin.auth.getUser(jwt);
    if (erroQuem || !quem?.user) return jsonResponse({ error: 'Sessão inválida. Entre de novo.' }, 401);

    const { data: eu } = await admin.from('perfis').select('papel, ativo').eq('id', quem.user.id).maybeSingle();
    if (eu?.papel !== 'administrador' || !eu.ativo) {
      return jsonResponse({ error: 'Só um administrador pode gerar uma nova senha.' }, 403);
    }

    const corpo = await req.json();
    const id = String(corpo.user_id || '');
    if (!id) return jsonResponse({ error: 'Usuário não informado.' }, 400);
    if (id === quem.user.id) return jsonResponse({ error: 'A sua própria senha não é redefinida por aqui.' }, 400);

    const { data: alvo } = await admin.from('perfis').select('email, ativo, deve_trocar_senha').eq('id', id).maybeSingle();
    if (!alvo) return jsonResponse({ error: 'Usuário não encontrado.' }, 404);

    const { data: conta, error: erroConta } = await admin.auth.admin.getUserById(id);
    if (erroConta || !conta?.user) return jsonResponse({ error: 'Conta de login não encontrada.' }, 404);

    // o mesmo login vale para a Escala; a troca obrigatória é marcada no app que a pessoa usa
    const { data: escala } = await admin.from('esc_acessos').select('email')
      .eq('email', String(alvo.email || '').toLowerCase()).maybeSingle();
    const usaEscala = !!escala;
    const soEscala = usaEscala && !alvo.ativo;

    if (!soEscala) {
      const { error: erroPerfil } = await admin.from('perfis').update({ deve_trocar_senha: true }).eq('id', id);
      if (erroPerfil) return jsonResponse({ error: 'A senha não foi alterada: ' + erroPerfil.message }, 500);
    }

    const senha = senhaTemporaria();
    const mudanca: { password: string; user_metadata?: Record<string, unknown> } = { password: senha };
    if (soEscala) mudanca.user_metadata = { ...(conta.user.user_metadata || {}), escala_trocar_senha: true };

    const { error: erroSenha } = await admin.auth.admin.updateUserById(id, mudanca);
    if (erroSenha) {
      if (!soEscala) await admin.from('perfis').update({ deve_trocar_senha: alvo.deve_trocar_senha }).eq('id', id);
      return jsonResponse({ error: 'A senha não foi alterada: ' + erroSenha.message }, 400);
    }

    return jsonResponse({ ok: true, senha, usa_escala: usaEscala, ativo_no_giga: !!alvo.ativo });
  } catch (e) {
    return jsonResponse({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
