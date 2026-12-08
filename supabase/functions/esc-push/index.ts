// Envia as notificações de mudança de escala. Chamada a cada minuto pelo pg_cron (cabeçalho x-cron).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = "https://fe2026-cloud.github.io/giga-analytics/escala-telecom/";
const ESPERA_MIN = 5; // só avisa depois de 5 minutos sem nova edição

const nome = (c: string) => {
  const [t, sa] = c.split("+");
  const base = ({ T1: "1º turno", T2: "2º turno", F: "Folga", BH: "Banco de horas", FE: "Férias", AF: "Afastado", "": "sem escala" } as Record<string, string>)[t] ?? t;
  return sa ? base + " + sobreaviso" : base;
};
function texto(m: Record<string, { depois: string }>) {
  const dias = Object.keys(m).sort();
  const linhas = dias.slice(0, 3).map((d) => `${d.slice(8)}/${d.slice(5, 7)}: ${nome(m[d].depois)}`);
  if (dias.length > 3) linhas.push(`e mais ${dias.length - 3} dia(s)`);
  return linhas.join("\n");
}

Deno.serve(async (req) => {
  const { data: s } = await sb.from("esc_push_segredo").select("*").eq("id", 1).single();
  if (!s || req.headers.get("x-cron") !== s.cron) return new Response("não autorizado", { status: 401 });
  if (!s.vapid_privada) {
    const k = webpush.generateVAPIDKeys();
    await sb.from("esc_push_segredo").update({ vapid_publica: k.publicKey, vapid_privada: k.privateKey }).eq("id", 1);
    s.vapid_publica = k.publicKey; s.vapid_privada = k.privateKey;
  }
  webpush.setVapidDetails(SITE, s.vapid_publica, s.vapid_privada);
  const limite = new Date(Date.now() - ESPERA_MIN * 60000).toISOString();
  // apagar já devolvendo as linhas evita que duas execuções enviem o mesmo aviso
  const { data: fila } = await sb.from("esc_push_fila").delete().lte("atualizado_em", limite).select();
  let enviados = 0, falhas = 0;
  for (const f of fila ?? []) {
    const { data: tk } = await sb.from("esc_tokens").select("ativo").eq("token", f.token).single();
    if (!tk?.ativo) continue;
    const { data: subs } = await sb.from("esc_push").select("*").eq("token", f.token);
    const corpo = JSON.stringify({ titulo: "Sua escala mudou", texto: texto(f.mudancas), url: "ver.html?t=" + f.token });
    for (const a of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, corpo, { TTL: 86400, urgency: "high" });
        enviados++;
      } catch (e) {
        const st = (e as { statusCode?: number }).statusCode;
        if (st === 404 || st === 410) await sb.from("esc_push").delete().eq("endpoint", a.endpoint);
        else console.error("push falhou", st, String(e));
        falhas++;
      }
    }
  }
  return Response.json({ fila: fila?.length ?? 0, enviados, falhas });
});
