/* =====================================================================
   Apresentação PowerPoint — Preventivas de Rede, no modelo GIGA+
   (mesmas cores, fontes, selo e cartões do modelo corporativo GIGA+:
   capa azul-marinho com bloco azul, slides claros com selo no canto,
   cartões de "números em destaque", encerramento com o logo).
   Usa PptxGenJS (carregado só quando o botão é clicado).
   window.gerarPptGiga(ctx) → baixa o .pptx. ctx vem do index.html.
   ===================================================================== */
(function () {
  const C = { navy: '010185', blue: '003BD6', light: 'B8CAEA', pale: 'E7E9F6', bg: 'F7F7F7', muted: '53579A', ink: '4A4A4C', violet: '40438A' };
  // fontes do modelo GIGA+ (Gotham Light/Book) entram pelo TEMA da apresentação; o texto só referencia o tema (+mj-lt/+mn-lt).
  // Assim, em PCs sem a Gotham o PowerPoint troca a fonte sem quebrar a quebra de linha.
  const FT = '+mj-lt', FB = '+mn-lt';
  const CDN = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
  const COR_TIPO = { 'Clean UP': C.blue, 'Migração': C.navy, 'Retirada de CTO': C.light, 'Retrofit': C.muted, 'Preventiva POP': '00A8FF', 'Outros': 'A5A5A5' };
  const corTipo = t => COR_TIPO[t] || '8E91C9';

  function carregaScript(src) {
    return new Promise((ok, erro) => {
      if (window.PptxGenJS) return ok();
      const s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = () => erro(new Error('Não consegui baixar a biblioteca de PowerPoint (verifique a internet).'));
      document.head.appendChild(s);
    });
  }
  async function dataUrl(url, ms = 12000) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await r.blob();
      return await new Promise((ok, er) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = er; f.readAsDataURL(b); });
    } finally { clearTimeout(t); }
  }
  const semPrefixo = d => d.replace(/^data:/, '');
  async function fotoCover(url, w, h) {                       // recorta a foto no formato do quadro (cover) e devolve JPEG
    const du = await dataUrl(url);
    const img = await new Promise((ok, er) => { const i = new Image(); i.onload = () => ok(i); i.onerror = er; i.src = du; });
    const W = 800, H = Math.round(W * h / w), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), s = Math.max(W / img.width, H / img.height), dw = img.width * s, dh = img.height * s;
    g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    return cv.toDataURL('image/jpeg', 0.82);
  }

  /* retângulo com raios de canto diferentes (formato "cartão" do modelo: canto superior esquerdo grande) */
  function pontosCartao(w, h, rTL, r) {
    return [
      { x: 0, y: rTL, moveTo: true },
      { x: rTL, y: 0, curve: { type: 'arc', hR: rTL, wR: rTL, stAng: 180, swAng: 90 } },
      { x: w - r, y: 0 },
      { x: w, y: r, curve: { type: 'arc', hR: r, wR: r, stAng: 270, swAng: 90 } },
      { x: w, y: h - r },
      { x: w - r, y: h, curve: { type: 'arc', hR: r, wR: r, stAng: 0, swAng: 90 } },
      { x: r, y: h },
      { x: 0, y: h - r, curve: { type: 'arc', hR: r, wR: r, stAng: 90, swAng: 90 } },
      { close: true }
    ];
  }
  const semHtml = s => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

  window.gerarPptGiga = async function (ctx, progresso) {
    const { S, TODOS, FIM, F, fmt, fmt1, pct, dd, ddy, uniq, agrupa, sum, semanasDe, diasDe, tiposEm, leituras, urlEspelho, addDias, dowOf } = ctx;
    const prog = m => { try { progresso && progresso(m); } catch (e) { } };
    if (!S.length) throw new Error('Não há ações para os filtros escolhidos.');
    prog('Carregando biblioteca…');
    await carregaScript(CDN);

    const base = new URL('ppt/', location.href).href;
    const [logoSlogan, logoAzul, logoClaro] = await Promise.all(['giga-claro-slogan.png', 'giga-azul.png', 'giga-claro.png'].map(n => dataUrl(base + n)));

    const pptx = new PptxGenJS();
    pptx.theme = { headFontFace: 'Gotham Light', bodyFontFace: 'Gotham Book' };
    pptx.layout = 'LAYOUT_WIDE';                                // 13,33 × 7,5 pol (igual ao modelo)
    pptx.author = 'GIGA+ Analytics'; pptx.company = 'GIGA+ Fibra — Grupo Alloha'; pptx.title = 'Preventivas de Rede — evolução das ações';

    /* ---------- números do período ---------- */
    const dias = S.map(r => r.dia).sort(), ini = dias[0], fim = dias[dias.length - 1];
    const sem = semanasDe(S), comp = sem.filter(w => !w.parcial), ult = comp[comp.length - 1], ant = comp[comp.length - 2];
    const dia = diasDe(S), diasOp = uniq(S.map(r => r.dia)).length;
    const tipos = tiposEm(S);
    const bairros = uniq(S.map(r => r.bairroKey)).length, cidades = uniq(S.map(r => r.cidade)).length;
    const tecs = uniq(S.map(r => r.tecKey)).length;
    const portas = S.filter(r => r.portas != null), totPortas = sum(portas, r => r.portas);
    const filtros = [F.cluster && 'Cluster ' + F.cluster, F.cidade && F.cidade, F.tipo && F.tipo, F.tec && 'Técnico ' + F.tec].filter(Boolean);
    const periodo = `${ddy(ini)} a ${ddy(fim)}`;
    const varSem = ult && ant && ant.total ? Math.round((ult.total - ant.total) / ant.total * 100) : null;
    let slideN = 0;

    /* ---------- peças do modelo ---------- */
    const selo = s => {
      s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: 11.86, y: 0.66, w: 0.4, h: 0.4, rectRadius: 0.11, fill: { color: C.light }, line: { type: 'none' } });
      s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x: 12.04, y: 0.84, w: 0.43, h: 0.43, rectRadius: 0.12, fill: { color: C.bg, transparency: 100 }, line: { color: C.navy, width: 2.5 } });
    };
    const novo = (titulo, subtitulo) => {                          // slide de conteúdo (fundo claro, selo, logo, nº do slide)
      const s = pptx.addSlide(); s.background = { color: C.bg }; slideN++;
      selo(s);
      s.addText(titulo, { x: 0.89, y: 0.72, w: 10.5, h: 1.15, fontFace: FT, fontSize: 30, color: C.navy, valign: 'top', margin: 0, lineSpacingMultiple: 0.95, fit: 'shrink' });
      if (subtitulo) s.addText(subtitulo, { x: 0.89, y: 1.92, w: 11.4, h: 0.4, fontFace: FB, fontSize: 12, color: C.muted, bold: true, charSpacing: 1, margin: 0 });
      s.addImage({ data: semPrefixo(logoAzul), x: 0.89, y: 6.81, w: 1.05, h: 0.25 });
      s.addText(String(slideN), { x: 11.24, y: 6.7, w: 1.2, h: 0.4, fontFace: FB, fontSize: 12, color: C.muted, align: 'right', margin: 0 });
      return s;
    };
    const nota = (s, t) => s.addText(t, { x: 0.89, y: 6.5, w: 7.6, h: 0.25, fontFace: FB, fontSize: 11, color: C.muted, margin: 0 });
    const painel = (s, titulo, linhas, x = 8.9, y = 2.1, w = 3.55, h = 4.3) => {   // caixa lateral pálida com texto
      s.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.2, fill: { color: C.pale }, line: { type: 'none' } });
      const t = [{ text: titulo, options: { fontFace: FB, fontSize: 15, bold: true, color: C.navy, breakLine: true, paraSpaceAfter: 6 } }];
      linhas.forEach(l => t.push({ text: l, options: { fontFace: FB, fontSize: 12, color: C.ink, breakLine: true, paraSpaceAfter: 7 } }));
      s.addText(t, { x: x + 0.25, y: y + 0.2, w: w - 0.5, h: h - 0.4, valign: 'top', margin: 0, fit: 'shrink' });
    };
    const eixos = { catAxisLabelFontFace: FB, valAxisLabelFontFace: FB, catAxisLabelFontSize: 10, valAxisLabelFontSize: 10, catAxisLabelColor: C.ink, valAxisLabelColor: C.ink,
      valGridLine: { color: 'D9DCEE', size: 0.5 }, catGridLine: { style: 'none' }, valAxisLineShow: false, showLegend: true, legendPos: 'b', legendFontFace: FB, legendFontSize: 10, legendColor: C.ink };

    /* ============ 1. CAPA ============ */
    prog('Montando slides…');
    {
      const s = pptx.addSlide(); s.background = { color: C.navy }; slideN++;
      s.addShape(pptx.shapes.CUSTOM_GEOMETRY, { x: 8.0, y: 2.3, w: 5.33, h: 5.2, fill: { color: C.blue }, line: { type: 'none' },
        points: [{ x: 0, y: 1.5, moveTo: true }, { x: 1.5, y: 0, curve: { type: 'arc', hR: 1.5, wR: 1.5, stAng: 180, swAng: 90 } }, { x: 5.33, y: 0 }, { x: 5.33, y: 5.2 }, { x: 0, y: 5.2 }, { close: true }] });
      s.addText('Preventivas de Rede: evolução das ações', { x: 0.89, y: 1.55, w: 6.9, h: 2.75, fontFace: FT, fontSize: 44, color: C.pale, valign: 'bottom', margin: 0, lineSpacingMultiple: 0.95, fit: 'shrink' });
      s.addText([
        { text: `Gestão Rafael Fraga · Operações`, options: { breakLine: true } },
        { text: `${periodo}${filtros.length ? ' · ' + filtros.join(' · ') : ''}` }
      ], { x: 0.89, y: 4.55, w: 6.6, h: 0.9, fontFace: FB, fontSize: 16, color: C.light, valign: 'top', margin: 0 });
      s.addImage({ data: semPrefixo(logoSlogan), x: 0.89, y: 6.09, w: 2.5, h: 0.81 });
    }

    /* ============ 2. NÚMEROS EM DESTAQUE ============ */
    {
      const s = novo(`${fmt(S.length)} ações preventivas em ${fmt(bairros)} bairros de ${fmt(cidades)} cidades`);
      const cards = [
        { x: 0.89, cor: C.navy, rTL: 0.9, rot: C.light, num: C.pale, txt: C.pale, l: 'Ações registradas', n: fmt(S.length), d: `${fmt(diasOp)} dias com operação · média de ${fmt1(diasOp ? S.length / diasOp : 0)} por dia` },
        { x: 4.82, cor: C.blue, rTL: 0.3, rot: C.light, num: C.pale, txt: C.pale, l: ult ? `Última semana completa (${dd(ult.s)}–${dd(addDias(ult.s, 6))})` : 'Última semana completa', n: ult ? fmt(ult.total) : '—', d: varSem == null ? `${fmt(tecs)} técnicos no período` : `${varSem >= 0 ? '+' : '−'}${Math.abs(varSem)}% contra a semana anterior · ${ult.tecs} técnicos ativos` },
        { x: 8.76, cor: C.light, rTL: 0.3, rot: C.navy, num: C.navy, txt: C.navy, l: 'Portas livres informadas', n: fmt(totPortas), d: `em ${fmt(portas.length)} CTOs · média de ${fmt1(portas.length ? totPortas / portas.length : 0)} por CTO` }
      ];
      cards.forEach(c => {
        s.addShape(pptx.shapes.CUSTOM_GEOMETRY, { x: c.x, y: 2.25, w: 3.68, h: 3.75, fill: { color: c.cor }, line: { type: 'none' }, points: pontosCartao(3.68, 3.75, c.rTL, 0.3) });
        s.addText(c.l, { x: c.x + 0.38, y: 2.63, w: 2.92, h: 0.4, fontFace: FB, fontSize: 12, bold: true, color: c.rot, margin: 0, valign: 'top' });
        s.addText(c.n, { x: c.x + 0.38, y: 3.2, w: 2.92, h: 1.5, fontFace: FT, fontSize: 54, color: c.num, margin: 0, valign: 'middle' });
        s.addText(c.d, { x: c.x + 0.38, y: 4.85, w: 2.92, h: 0.9, fontFace: FB, fontSize: 14, color: c.txt, margin: 0, valign: 'top' });
      });
    }

    /* ============ 3. EVOLUÇÃO SEMANAL ============ */
    {
      const tit = ult ? `Semana de ${dd(ult.s)}: ${fmt(ult.total)} ações${varSem == null ? '' : `, ${varSem >= 0 ? 'alta' : 'queda'} de ${Math.abs(varSem)}% sobre a anterior`}` : 'Evolução semanal das ações preventivas';
      const s = novo(tit, `${sem.length} SEMANAS  ${periodo}`);
      s.addChart(pptx.charts.BAR, tipos.map(t => ({ name: t, labels: sem.map(w => dd(w.s) + (w.parcial ? '*' : '')), values: sem.map(w => w.rs.filter(r => r.tipo === t).length) })),
        Object.assign({ x: 0.89, y: 2.4, w: 7.6, h: 4.05, barDir: 'col', barGrouping: 'stacked', barGapWidthPct: 40, chartColors: tipos.map(corTipo) }, eixos));
      nota(s, 'Semanas de segunda a domingo. * semana ainda incompleta.');
      const L = leituras(S, sem, comp, dia).slice(0, 4).map(x => '• ' + semHtml(x.t));
      painel(s, 'Leituras do período', L, 8.8, 2.0, 3.64, 4.5);
    }

    /* ============ 4. RITMO DIÁRIO ============ */
    {
      const mm = dia.map((_, i) => { const j = dia.slice(Math.max(0, i - 6), i + 1); return +(sum(j, x => x.total) / j.length).toFixed(1); });
      const melhor = dia.reduce((m, x) => x.total > m.total ? x : m, dia[0]);
      const s = novo(`Média de ${fmt1(diasOp ? S.length / diasOp : 0)} ações por dia de operação; pico de ${fmt(melhor.total)} em ${dd(melhor.d)}`, `RITMO DIÁRIO  barras = ações do dia · linha = média móvel de 7 dias`);
      const lab = dia.map(x => dd(x.d));
      s.addChart([
        { type: pptx.charts.BAR, data: [{ name: 'Ações no dia', labels: lab, values: dia.map(x => x.total) }], options: { chartColors: [C.blue], barGapWidthPct: 30 } },
        { type: pptx.charts.LINE, data: [{ name: 'Média móvel 7 dias', labels: lab, values: mm }], options: { chartColors: ['FF9900'], lineSize: 3, lineDataSymbol: 'none' } }
      ], Object.assign({ x: 0.89, y: 2.4, w: 7.6, h: 4.05, catAxisLabelFrequency: Math.max(1, Math.ceil(lab.length / 12)), catAxisLabelRotate: 315 }, eixos));
      nota(s, 'Fins de semana aparecem com poucas ou nenhuma ação.');
      const nomesDow = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'], oc = new Array(7).fill(0), tot = new Array(7).fill(0);
      dia.forEach(x => oc[dowOf(x.d)]++); S.forEach(r => tot[dowOf(r.dia)]++);
      painel(s, 'Média por dia da semana', nomesDow.map((n, i) => `${n}: ${oc[i] ? fmt1(tot[i] / oc[i]) : '—'} ações`));
    }

    /* ============ 5. MIX POR TIPO ============ */
    {
      const porTipo = tipos.map(t => ({ t, n: S.filter(r => r.tipo === t).length })).sort((a, b) => b.n - a.n);
      const s = novo(`${porTipo[0].t} responde por ${pct(porTipo[0].n, S.length)} das ações${porTipo[1] ? `, seguido de ${porTipo[1].t} (${pct(porTipo[1].n, S.length)})` : ''}`, 'MIX POR TIPO DE AÇÃO');
      const grandes = porTipo.filter(x => x.n / S.length >= 0.03), miudos = porTipo.filter(x => x.n / S.length < 0.03);   // fatias minúsculas viram "Demais tipos" (rótulos não se sobrepõem)
      const fatias = miudos.length ? grandes.concat([{ t: 'Demais tipos', n: sum(miudos, x => x.n) }]) : grandes;
      s.addChart(pptx.charts.DOUGHNUT, [{ name: 'Ações', labels: fatias.map(x => x.t), values: fatias.map(x => x.n) }],
        { x: 0.89, y: 2.4, w: 7.6, h: 4.05, holeSize: 58, chartColors: fatias.map(x => corTipo(x.t)), showLegend: true, legendPos: 'r', legendFontFace: FB, legendFontSize: 12, legendColor: C.ink,
          showPercent: true, showValue: false, showLabel: false, dataLabelColor: 'FFFFFF', dataLabelFontSize: 11, dataLabelFontFace: FB, dataBorder: { pt: 1.5, color: C.bg } });
      painel(s, 'Ações por tipo', porTipo.map(x => `${x.t}: ${fmt(x.n)} (${pct(x.n, S.length)})`));
    }

    /* ============ 6. EQUIPE ============ */
    {
      const por = [...agrupa(S, r => r.tecKey).entries()].map(([k, rs]) => ({ k, tec: rs[0].tec, rs, total: rs.length, dias: uniq(rs.map(r => r.dia)).length })).sort((a, b) => b.total - a.total);
      const top = por.slice(0, 10).reverse();                                       // reverso: o maior fica no topo do gráfico horizontal
      const t3 = sum(por.slice(0, 3), x => x.total);
      const s = novo(`${fmt(tecs)} técnicos em campo; os 3 maiores respondem por ${pct(t3, S.length)} das ações`, 'EQUIPE  top 10 técnicos por volume de ações');
      s.addChart(pptx.charts.BAR, tipos.map(t => ({ name: t, labels: top.map(x => x.tec), values: top.map(x => x.rs.filter(r => r.tipo === t).length) })),
        Object.assign({ x: 0.89, y: 2.4, w: 7.6, h: 4.05, barDir: 'bar', barGrouping: 'stacked', barGapWidthPct: 35, chartColors: tipos.map(corTipo) }, eixos));
      nota(s, '"Técnico" é identificado pela conta de e-mail que enviou o formulário.');
      const ativos = por.filter(x => x.rs.some(r => r.dia >= addDias(FIM, -7))).length;
      painel(s, 'Produtividade', [`${fmt(ativos)} técnicos com ação nos últimos 7 dias`, `${fmt1(por.length ? S.length / por.length : 0)} ações por técnico no período`,
        `${fmt1(sum(por, x => x.dias) ? S.length / sum(por, x => x.dias) : 0)} ações por técnico por dia ativo`, `Maior volume: ${por[0].tec} (${fmt(por[0].total)})`]);
    }

    /* ============ 7. TERRITÓRIO ============ */
    {
      const porC = [...agrupa(S, r => r.cidade).entries()].sort((a, b) => b[1].length - a[1].length);
      const porB = [...agrupa(S.filter(r => !r.bairroInvalido && r.bairro !== 'Não informado'), r => r.bairroKey).entries()].map(([k, rs]) => ({ k, bairro: rs[0].bairro, cidade: rs[0].cidade, rs })).sort((a, b) => b.rs.length - a.rs.length);
      const topB = porB.slice(0, 10).reverse();
      const s = novo(`${porC[0][0]} concentra ${pct(porC[0][1].length, S.length)} das ações${porB[0] ? `; maior bairro: ${porB[0].bairro} (${fmt(porB[0].rs.length)})` : ''}`, 'TERRITÓRIO  ações por cidade e top 10 bairros');
      s.addChart(pptx.charts.BAR, tipos.map(t => ({ name: t, labels: porC.map(x => x[0]), values: porC.map(x => x[1].filter(r => r.tipo === t).length) })),
        Object.assign({ x: 0.89, y: 2.4, w: 5.5, h: 4.05, barDir: 'col', barGrouping: 'stacked', barGapWidthPct: 40, chartColors: tipos.map(corTipo), showLegend: false }, eixos, { showLegend: false }));
      s.addChart(pptx.charts.BAR, tipos.map(t => ({ name: t, labels: topB.map(x => x.bairro), values: topB.map(x => x.rs.filter(r => r.tipo === t).length) })),
        Object.assign({ x: 6.6, y: 2.4, w: 5.85, h: 4.05, barDir: 'bar', barGrouping: 'stacked', barGapWidthPct: 35, chartColors: tipos.map(corTipo) }, eixos));
      nota(s, 'Cidade corrigida a partir do bairro quando o formulário veio com a cidade errada.');
    }

    /* ============ 8. REVISITA ============ */
    {
      const fimMs = Date.parse(FIM + 'T00:00:00Z'), DIA = 86400000;
      const porB = [...agrupa(S.filter(r => !r.bairroInvalido && r.bairro !== 'Não informado'), r => r.bairroKey).entries()].map(([k, rs]) => {
        const ord = rs.map(r => r.dia).sort(), f = ord[ord.length - 1];
        return { bairro: rs[0].bairro, cidade: rs[0].cidade, total: rs.length, ult: f, dias: Math.round((fimMs - Date.parse(f + 'T00:00:00Z')) / DIA) };
      });
      const velhos = porB.filter(b => b.dias > 21).sort((a, b) => b.dias - a.dias);
      if (velhos.length) {
        const s = novo(`${fmt(velhos.length)} bairros estão há mais de 21 dias sem ação preventiva`, `FILA DE REVISITA  dias contados até ${ddy(FIM)}`);
        const cab = ['Bairro', 'Cidade', 'Ações no período', 'Última ação', 'Dias sem ação'].map(t => ({ text: t, options: { bold: true, color: C.pale, fill: { color: C.navy }, fontFace: FB, fontSize: 12 } }));
        const linhas = velhos.slice(0, 9).map((b, i) => [b.bairro, b.cidade, String(b.total), ddy(b.ult), String(b.dias)].map((t, j) => ({ text: t, options: { fontFace: FB, fontSize: 12, color: j === 4 ? C.navy : C.ink, bold: j === 4, fill: { color: i % 2 ? C.pale : 'FFFFFF' }, align: j >= 2 ? 'center' : 'left' } })));
        s.addTable([cab.map((c, j) => Object.assign(c, { options: Object.assign(c.options, { align: j >= 2 ? 'center' : 'left' }) })), ...linhas], { x: 0.89, y: 2.4, w: 11.55, colW: [3.5, 2.6, 1.9, 1.9, 1.65], rowH: 0.4, border: { type: 'none' }, margin: [0.04, 0.12, 0.04, 0.12] });
        nota(s, velhos.length > 9 ? `Mostrando os 9 mais antigos de ${fmt(velhos.length)}. Lista completa na aba Território do painel.` : 'Candidatos a revisita.');
      }
    }

    /* ============ 9. RESULTADOS ============ */
    {
      const mig = S.filter(r => r.tipo === 'Migração'), ret = S.filter(r => r.tipo === 'Retirada de CTO'), cu = S.filter(r => r.tipo === 'Clean UP'), rtf = S.filter(r => r.tipo === 'Retrofit');
      const s = novo(`${fmt(totPortas)} portas livres informadas, ${fmt(mig.length)} CTOs migradas e ${fmt(ret.length)} CTOs antigas desativadas`, 'RESULTADOS  portas livres informadas por semana');
      s.addChart(pptx.charts.BAR, [{ name: 'Portas livres informadas', labels: sem.map(w => dd(w.s) + (w.parcial ? '*' : '')), values: sem.map(w => sum(w.rs.filter(r => r.portas != null), r => r.portas)) }],
        Object.assign({ x: 0.89, y: 2.4, w: 7.6, h: 4.05, barDir: 'col', barGapWidthPct: 40, chartColors: [C.blue], showLegend: false }, eixos, { showLegend: false }));
      nota(s, '"Portas livres" é o estado da CTO informado pelo técnico ao fechar a ação.');
      painel(s, 'Entregas do período', [`Clean UP: ${fmt(cu.length)} (${pct(cu.filter(r => r.portas != null).length, cu.length)} informam portas livres)`, `Migrações: ${fmt(mig.length)} CTOs`,
        `Retiradas de CTO: ${fmt(ret.length)} (${fmt(sum(ret, r => r.cabos || 0))} m de cabo removidos)`, `Retrofits: ${fmt(rtf.length)}`]);
    }

    /* ============ 10. EVIDÊNCIAS DE CAMPO (fotos) ============ */
    {
      prog('Buscando fotos…');
      const comF = S.filter(r => r.fotos && r.fotos.some(u => !/\.(mp4|mov)(\?|$)/i.test(u))).sort((a, b) => b.ts - a.ts);
      const cand = [], vistos = new Set();
      comF.forEach(r => { if (!vistos.has(r.tipo) && cand.length < 8) { vistos.add(r.tipo); cand.push(r); } });          // 1º: um de cada tipo
      comF.forEach(r => { if (cand.length < 8 && !cand.includes(r)) cand.push(r); });
      const W = 2.7, H = 3.55;
      const res = await Promise.all(cand.map(async r => { try { return { r, img: await fotoCover(urlEspelho(r.fotos.find(u => !/\.(mp4|mov)(\?|$)/i.test(u))), W, H) }; } catch (e) { return null; } }));
      const ok = res.filter(Boolean).slice(0, 4);
      if (ok.length >= 2) {
        const s = novo('Evidências de campo registradas pelas equipes', `${fmt(S.filter(r => r.fotos && r.fotos.length).length)} AÇÕES COM FOTO  ${fmt(sum(S, r => r.fotos ? r.fotos.length : 0))} fotos no período · as mais recentes de cada tipo`);
        ok.forEach((o, i) => {
          const x = 0.89 + i * 2.9;
          s.addImage({ data: semPrefixo(o.img), x, y: 2.45, w: W, h: H });
          s.addText([{ text: `${o.r.bairro} · ${o.r.tipo}`.toUpperCase(), options: { bold: true, color: C.navy, fontSize: 10, breakLine: true } }, { text: `${ddy(o.r.dia)} · ${o.r.cidade}`, options: { color: C.ink, fontSize: 10 } }],
            { x, y: 6.08, w: W, h: 0.45, fontFace: FB, margin: 0, valign: 'top' });
        });
      }
    }

    /* ============ 11. PRÓXIMOS PASSOS ============ */
    {
      const cu = S.filter(r => r.tipo === 'Clean UP'), comRes = cu.filter(r => r.portas != null).length;
      const regulares = comp.filter(w => w.total >= 30), media = regulares.length ? sum(regulares, w => w.total) / regulares.length : 0, melhor = regulares.length ? Math.max(...regulares.map(w => w.total)) : 0;
      const porTec = [...agrupa(S, r => r.tec).entries()].sort((a, b) => b[1].length - a[1].length);
      const itens = [];
      if (cu.length >= 20) itens.push(`Medir o resultado do Clean UP: só ${pct(comRes, cu.length)} informam as portas livres, e apenas em texto livre. Campos numéricos obrigatórios no formulário.`);
      itens.push('Registrar o ID da CTO no Clean UP: permite medir revisita, cobertura real e comparar antes e depois.');
      itens.push('Trazer o inventário de CTOs por bairro: o painel passa a mostrar cobertura em % e não só recência.');
      if (media) itens.push(`Definir a meta semanal: referência das semanas completas é de ${fmt(media)} ações por semana, com pico de ${fmt(melhor)}.`);
      if (porTec.length > 3) itens.push(`Equilibrar a carga: ${porTec[0][0]} responde por ${pct(porTec[0][1].length, S.length)} das ações; redistribuir bairros reduz o risco de queda de ritmo.`);
      const s = novo('Próximos passos para melhorar a medição e o ritmo');
      s.addText(itens.map(t => ({ text: t, options: { bullet: { code: '25A0' }, breakLine: true, paraSpaceAfter: 12 } })), { x: 0.89, y: 2.15, w: 10.4, h: 4.2, fontFace: FB, fontSize: 18, color: C.ink, valign: 'top', margin: 0, fit: 'shrink' });
    }

    /* ============ 12. ENCERRAMENTO ============ */
    {
      const s = pptx.addSlide(); s.background = { color: C.navy };
      s.addImage({ data: semPrefixo(logoSlogan), x: 4.17, y: 2.55, w: 5.0, h: 1.62 });
      s.addText(`Operações · Preventivas de Rede · dados até ${ddy(FIM)}`, { x: 3.17, y: 4.75, w: 7.0, h: 0.9, fontFace: FB, fontSize: 16, color: C.light, align: 'center', valign: 'top', margin: 0 });
    }

    prog('Gerando arquivo…');
    const nome = `Preventivas_de_Rede_${FIM}.pptx`;
    return { pptx, nome };
  };
})();
