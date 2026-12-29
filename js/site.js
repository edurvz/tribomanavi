// Lê os dados do clã (api/dados ao vivo, ou dados.json de reserva) e preenche a página.
// ?exemplo na URL usa dados falsos de ferramentas/exemplo.json, para testar o visual.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => (n ?? 0).toLocaleString("pt-BR");
  const D = 864e5;
  const ICONE = "assets/jogo/";
  const dataHora = (t) => new Date(t).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const dataCurta = (t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
  const contador = (iso) => `<span class="contador" data-ate="${esc(iso)}">–</span>`;
  const RESULTADO = { win: "Vitória", lose: "Derrota", tie: "Empate" };
  const estrela = `<img src="${ICONE}estrela.png" alt="" width="48" height="48">`;

  // A API devolve o nome da liga em inglês ("Crystal League III").
  const LIGAS = { Bronze: "Bronze", Silver: "Prata", Gold: "Ouro", Crystal: "Cristal", Master: "Mestre", Champion: "Campeão" };
  const ARQ = { Bronze: "bronze", Silver: "prata", Gold: "ouro", Crystal: "cristal", Master: "mestre", Champion: "campeao" };
  const liga = (s) => !s ? "–" : s === "Unranked" ? "Sem liga" : s.replace(/^(\w+) League\s*/, (_, n) => (LIGAS[n] || n) + " ");
  // Troféu oficial da liga de guerra do clã; fora de liga, o escudo de guerra.
  function ligaIcone(s) {
    const m = /^(\w+) League (I{1,3})$/.exec(s || "");
    return m && ARQ[m[1]] ? `${ICONE}cwl/${ARQ[m[1]]}-${m[2].length}.webp` : `${ICONE}guerra.webp`;
  }
  // Arte oficial do Centro de Vila (existe do 2 ao 18 em assets/jogo/cv/).
  const cvImg = (cv) => cv >= 2 && cv <= 18 ? `<img class="cv-img" src="${ICONE}cv/${cv}.webp" alt="" width="48" height="48" loading="lazy" decoding="async">` : "";
  const cvCelula = (cv) => `<span class="cv-cel">${cvImg(cv)}<span class="cv">CV ${cv ?? "–"}</span></span>`;
  // Três estrelas como no fim de ataque: cheias as conquistadas, vazias as que faltam.
  const tres = (n) => `<span class="tres" role="img" aria-label="${n} de 3 estrelas">${[0, 1, 2].map((i) => i < n ? estrela : `<i class="vazia"></i>`).join("")}</span>`;

  // Menu: marca a página atual.
  const pagina = document.body.dataset.pagina;
  document.querySelectorAll(".lateral nav a").forEach((a) => {
    if (a.getAttribute("href") !== pagina + ".html") return;
    a.setAttribute("aria-current", "page");
    if (matchMedia("(max-width: 900px)").matches) a.scrollIntoView({ block: "nearest", inline: "center" });
  });
  // Mantém ?exemplo ao navegar, para testar o site todo com dados falsos.
  if (location.search.includes("exemplo")) document.querySelectorAll('a[href$=".html"]').forEach((a) => (a.href += "?exemplo"));

  const copiar = $("#copiar-tag");
  if (copiar) copiar.addEventListener("click", async () => {
    const tag = $("#tag").textContent;
    try { await navigator.clipboard.writeText(tag); copiar.textContent = "Copiada!"; }
    catch { getSelection().selectAllChildren($("#tag")); copiar.textContent = "Selecionada: Ctrl+C"; }
    setTimeout(() => (copiar.textContent = "Copiar tag"), 2500);
  });

  // ---------- Eventos: calendário pela regra do jogo (UTC) ----------
  function janelaSemanal(agora) { // Raid: sexta 07:00 até segunda 07:00 UTC
    const d = new Date(agora);
    let ini = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7) - ((d.getUTCDay() + 2) % 7) * D;
    if (ini > agora) ini -= 7 * D;
    if (agora >= ini + 3 * D) ini += 7 * D;
    return [ini, ini + 3 * D];
  }
  function janelaMensal(agora, diaIni, diaFim) { // ex.: Jogos do Clã 22 a 28, 08:00 UTC
    const d = new Date(agora);
    for (let m = 0; m < 2; m++) {
      const ini = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, diaIni, 8);
      const fim = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, diaFim, 8);
      if (agora < fim) return [ini, fim];
    }
  }
  function ultimaSegunda(agora) { // fim da temporada: última segunda do mês, 05:00 UTC
    const d = new Date(agora);
    for (let m = 0; m < 2; m++) {
      const ult = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m + 1, 0, 5));
      const t = ult.getTime() - ((ult.getUTCDay() + 6) % 7) * D;
      if (t > agora) return t;
    }
  }
  function eventos(dados) {
    const agora = Date.now();
    const lista = [];
    let [ri, rf] = janelaSemanal(agora);
    const r = dados?.raid;
    if (r?.estado === "ongoing" && r.fim) [ri, rf] = [Date.parse(r.inicio), Date.parse(r.fim)];
    lista.push({ nome: "Raid da Capital", icone: ICONE + "raid.webp", ini: ri, fim: rf });
    const cwlAtiva = ["preparation", "inWar"].includes(dados?.liga?.estado);
    const iconeLiga = ligaIcone(dados?.cla?.liga);
    // Com a CWL rolando, o dado real (fim da rodada atual) vale mais que a regra do calendário.
    const fimRodada = dados?.guerra?.tipo === "cwl" && Date.parse(dados.guerra.fim);
    if (cwlAtiva && fimRodada) lista.push({ nome: "CWL: rodada atual", icone: iconeLiga, ini: agora, fim: fimRodada, ativo: true });
    else { const [ci, cf] = janelaMensal(agora, 1, 11); lista.push({ nome: "Liga de Guerra de Clãs", icone: iconeLiga, ini: ci, fim: cf, ativo: cwlAtiva || undefined }); }
    const [ji, jf] = janelaMensal(agora, 22, 28);
    lista.push({ nome: "Jogos do Clã", icone: ICONE + "jogos-do-cla.webp", ini: ji, fim: jf });
    const fs = ultimaSegunda(agora);
    lista.push({ nome: "Fim da temporada", icone: ICONE + "taca.webp", ini: fs, fim: fs });
    for (const e of lista) if (e.ativo === undefined) e.ativo = agora >= e.ini && agora < e.fim;
    return lista.sort((a, b) => (b.ativo - a.ativo) || (a.ini - b.ini));
  }
  function desenharEventos(alvo, dados, limite) {
    if (!alvo) return;
    alvo.innerHTML = eventos(dados).slice(0, limite).map((e) => {
      const alvoT = e.ativo ? e.fim : e.ini;
      const quando = e.ativo ? `Acontecendo · termina em ${contador(new Date(alvoT).toISOString())}`
        : `${e.ini === e.fim ? "Em" : "Começa em"} ${contador(new Date(alvoT).toISOString())}`;
      return `<li class="painel evento${e.ativo ? " ativo" : ""}">
        <div class="icone"><img src="${e.icone}" alt="" width="72" height="72"></div>
        <div><h3>${esc(e.nome)}</h3><p class="quando">${quando}</p><p class="nota">${dataHora(alvoT)}</p></div></li>`;
    }).join("");
  }

  function tick() {
    document.querySelectorAll("[data-ate]").forEach((el) => {
      let s = Math.max(0, Math.floor((Date.parse(el.dataset.ate) - Date.now()) / 1000));
      const d = Math.floor(s / 86400); s %= 86400;
      const h = Math.floor(s / 3600); s %= 3600;
      const m = Math.floor(s / 60); s %= 60;
      const p = (n) => String(n).padStart(2, "0");
      el.textContent = (d ? d + "d " : "") + `${p(h)}h ${p(m)}m ${p(s)}s`;
    });
  }

  // ---------- Placar da guerra, como na tela de guerra do jogo ----------
  const brasao = (url, nome, classe = "brasao") => url
    ? `<img class="${classe}" src="${esc(url)}" alt="Brasão de ${esc(nome)}" width="112" height="112" loading="lazy" decoding="async">`
    : `<img class="${classe} sem-brasao" src="${ICONE}guerra.webp" alt="" width="112" height="112">`;
  function lado(t, classe) {
    return `<div class="lado ${classe}">${brasao(t.brasao, t.nome)}<span class="lado-nome">${esc(t.nome)}</span>
      <span class="estrelas"><span class="placar-num">${t.estrelas}</span>${estrela}</span></div>`;
  }
  const resultadoDe = (a, b) => a.estrelas !== b.estrelas ? (a.estrelas > b.estrelas ? "win" : "lose") : a.destruicao !== b.destruicao ? (a.destruicao > b.destruicao ? "win" : "lose") : "tie";
  function placar(g) {
    if (!g || g.estado === "notInWar")
      return `<div class="placar-vazio"><img src="${ICONE}guerra.webp" alt="" width="96" height="96"><p class="resultado">Sem guerra agora</p><p>Assim que a liderança declarar a próxima, ela aparece aqui.</p></div>`;
    const tipo = g.tipo === "cwl" ? "Liga de Guerra de Clãs" : "Guerra de clãs";
    const total = (g.tamanho || 0) * (g.ataquesPorMembro || 1);
    let rodape;
    if (g.estado === "preparation") rodape = `<p class="tempo">Dia de preparação · a batalha começa em ${contador(g.inicio)}</p>`;
    else if (g.estado === "inWar") rodape = `<p class="tempo">Dia de batalha · termina em ${contador(g.fim)}</p>`;
    else { const res = resultadoDe(g.nos, g.eles); rodape = `<p class="resultado ${res}">${RESULTADO[res]}!</p>`; }
    return `<p class="placar-tipo">${tipo} · ${g.tamanho} contra ${g.tamanho}</p>
      <div class="placar-lados">${lado(g.nos, "nos")}
        <div class="centro"><img src="${ICONE}guerra.webp" alt="" width="96" height="96"><span>×</span></div>
        ${lado(g.eles, "eles")}</div>
      <div class="destruicao">
        <div class="barra" title="Destruição"><i style="width:${Math.min(100, g.nos.destruicao)}%"></i><b>${num(g.nos.destruicao)}%</b></div>
        <div class="barra deles" title="Destruição"><i style="width:${Math.min(100, g.eles.destruicao)}%"></i><b>${num(g.eles.destruicao)}%</b></div>
      </div>
      <p class="nota">Ataques usados: ${g.nos.ataques} de ${total}</p>
      ${rodape}`;
  }

  // ---------- Início ----------
  function inicio(dados) {
    const c = dados.cla || {}, g = dados.guerra;
    const vivo = $("#aovivo");
    if (vivo && g && ["inWar", "preparation"].includes(g.estado)) {
      const nome = g.tipo === "cwl" ? "CWL" : "Guerra";
      vivo.innerHTML = g.estado === "inWar" ? `${nome} em andamento · termina em ${contador(g.fim)}` : `${nome} em preparação · batalha em ${contador(g.inicio)}`;
      vivo.hidden = false;
    } else if (vivo) vivo.hidden = true;
    if ($("#derrotas-empates")) $("#derrotas-empates").textContent = `${num(c.derrotas)} derrotas · ${num(c.empates)} empates`;

    const ul = $("#ultimas"), h = dados.historico || [];
    if (ul) {
      const v = c.vitorias || 0, total = v + (c.derrotas || 0) + (c.empates || 0);
      const linha = (x) => `<li class="linha-guerra ${x.resultado || ""}">
          <span class="lg-data">${dataCurta(x.fim)}<small>${x.tamanho}×${x.tamanho}</small></span>
          <span class="lg-adv">${brasao(x.brasao, x.adversario, "mini")}<b>${esc(x.adversario)}</b></span>
          <span class="lg-placar"><b>${x.nossasEstrelas}</b> × <b>${x.estrelasDeles}</b><small>${num(x.nossaDestruicao)}% × ${num(x.destruicaoDeles)}%</small></span>
          <span class="selo ${x.resultado || ""}">${RESULTADO[x.resultado] || "–"}</span></li>`;
      const resumo = total ? `<div class="painel resumo-guerras"><div><p class="resultado">${num(v)} vitórias em ${num(total)} guerras</p><p>${num(c.derrotas)} derrotas · ${num(c.empates)} empates · sequência atual: ${num(c.sequencia)}</p></div><strong class="placar-num">${Math.round((v / total) * 100)}%</strong></div>` : "";
      const MOSTRAR = 5;
      ul.innerHTML = resumo + (h.length
        ? `<div class="painel lista-guerras"><ul>${h.slice(0, MOSTRAR).map(linha).join("")}</ul>${h.length > MOSTRAR ? `<details><summary>Ver todas as ${h.length} guerras registradas</summary><ul>${h.slice(MOSTRAR).map(linha).join("")}</ul></details>` : ""}</div>`
        : `<div class="painel"><p>Sem guerras registradas ainda.</p></div>`);
    }

  }

  // ---------- Guerra ao vivo: quem não atacou, quem atacou quem, quem quer guerra ----------
  function guerra(dados) {
    const g = dados.guerra, emGuerra = g && g.estado !== "notInWar";
    const fz = $("#guerra-faltam");
    if (fz) {
      const quem = (g?.jogadores || []).filter((j) => j.ataques.length < g.ataquesPorMembro);
      const item = (j) => { const n = g.ataquesPorMembro - j.ataques.length; return `<li>${cvImg(j.cv)}<span class="nome">${esc(j.nome)}</span><span class="restam">${n} ataque${n > 1 ? "s" : ""}</span></li>`; };
      const ul = (l) => `<ul class="faltam">${l.map(item).join("")}</ul>`, MOSTRAR = 6;
      fz.innerHTML = !emGuerra ? "<p>Sem guerra agora.</p>" : g.estado === "preparation" ? "<p>A batalha ainda não começou.</p>"
        : !quem.length ? "<p>Todo mundo já atacou.</p>"
        : ul(quem.slice(0, MOSTRAR)) + (quem.length > MOSTRAR ? `<details><summary>Ver todos os ${quem.length}</summary>${ul(quem.slice(MOSTRAR))}</details>` : "");
    }
    // Cada ataque com o alvo; "espelho" só vem preenchido no 1º ataque da guerra normal.
    const ataque = (a) => `<div class="ataque">${tres(a.estrelas)}<b>${num(a.destruicao)}%</b>${a.alvo ? `<span>na <span class="pos">${a.alvo.posicao}</span> ${esc(a.alvo.nome)}</span>` : ""}${
      a.espelho === true ? `<span class="marca-espelho sim">Espelho</span>` : a.espelho === false ? `<span class="marca-espelho">Fora do espelho</span>` : ""}</div>`;
    if ($("#nota-espelho")) $("#nota-espelho").hidden = !(g?.jogadores || []).some((j) => j.ataques.some((a) => typeof a.espelho === "boolean"));
    const tj = $("#guerra-jogadores tbody");
    if (tj) tj.innerHTML = (g?.jogadores || []).map((j) =>
      `<tr><td><span class="pos">${j.posicao}</span></td><td class="nome">${esc(j.nome)}</td><td>${cvCelula(j.cv)}</td><td>${j.ataques.length} de ${g.ataquesPorMembro}</td><td>${j.ataques.map(ataque).join("") || "–"}</td></tr>`
    ).join("") || `<tr><td class="vazio" colspan="5">Sem guerra agora.</td></tr>`;

    const disp = $("#disponiveis");
    if (disp) {
      const com = (dados.membros || []).filter((m) => typeof m.perfil?.querGuerra === "boolean").sort((a, b) => b.cv - a.cv);
      const grupo = (titulo, classe, lista) => `<div class="painel disp ${classe}"><h3>${titulo} <b>${lista.length}</b></h3>
        <ul>${lista.map((m) => `<li>${cvImg(m.cv)}<span class="nome">${esc(m.nome)}</span></li>`).join("") || "<li>Ninguém.</li>"}</ul></div>`;
      disp.innerHTML = com.length ? grupo("Dentro", "dentro", com.filter((m) => m.perfil.querGuerra)) + grupo("Fora", "fora", com.filter((m) => !m.perfil.querGuerra))
        : `<div class="painel"><p>Sem essa informação agora.</p></div>`;
    }

    const c = dados.cla || {};
    if ($("#historico-total")) $("#historico-total").textContent =
      `${num(c.vitorias)} vitórias · ${num(c.derrotas)} derrotas · ${num(c.empates)} empates · sequência atual: ${num(c.sequencia)}`;
    const mais = $("#historico-mais"), MOSTRAR_GUERRAS = 8;
    if (mais && (dados.historico || []).length > MOSTRAR_GUERRAS) {
      const tabela = $("#historico");
      if (mais.hidden) { tabela.classList.add("curta"); mais.hidden = false; }
      mais.onclick = () => {
        const curta = tabela.classList.toggle("curta");
        mais.setAttribute("aria-expanded", String(!curta));
        mais.textContent = curta ? "Ver todas as guerras" : "Mostrar só as últimas";
        if (curta) $("#t-hist").scrollIntoView({ block: "center" });
      };
    }
    const th = $("#historico tbody");
    if (th) th.innerHTML = (dados.historico || []).map((h) =>
      `<tr><td>${dataCurta(h.fim)}</td><td><span class="cla-cel">${brasao(h.brasao, h.adversario, "mini")}<span class="nome">${esc(h.adversario)}</span></span></td><td>${h.tamanho} × ${h.tamanho}</td><td>${h.nossasEstrelas} × ${h.estrelasDeles}</td><td>${num(h.nossaDestruicao)}% × ${num(h.destruicaoDeles)}%</td><td><span class="selo ${h.resultado}">${RESULTADO[h.resultado] || "–"}</span></td></tr>`
    ).join("") || `<tr><td class="vazio" colspan="6">Sem guerras registradas.</td></tr>`;
  }

  // ---------- Liga de Guerra de Clãs ----------
  function ligaPagina(dados) {
    const st = $("#liga-status");
    if (!st) return;
    const l = dados.liga, c = dados.cla || {};
    if (!l) {
      const [ini] = janelaMensal(Date.now(), 1, 11);
      st.innerHTML = `Fora da CWL agora. Liga atual do clã: <b>${liga(c.liga)}</b>. A próxima começa em ${contador(new Date(ini).toISOString())}.`;
      $("#rodadas").innerHTML = `<li class="painel">As rodadas aparecem aqui quando a Liga começar.</li>`;
      return;
    }
    const feitas = l.rodadas.filter((r) => r.estado === "warEnded").length;
    st.innerHTML = `Temporada ${esc(l.temporada)} · <b>${liga(c.liga)}</b> · ${l.clas.length} clãs no grupo · ${feitas} de 7 rodadas jogadas`;
    const tb = $("#liga-tabela tbody");
    if (l.tabela?.length) tb.innerHTML = l.tabela.map((x, i) =>
      `<tr${x.nos ? ' class="nos"' : ""}><td><span class="pos">${i + 1}</span></td><td><span class="cla-cel">${brasao(x.brasao, x.nome, "mini")}<span class="nome">${esc(x.nome)}</span></span></td><td><span class="cel-estrela">${estrela}${num(x.estrelas)}</span></td><td>${num(x.destruicao)}%</td><td>${x.vitorias} de ${x.jogadas}</td></tr>`).join("");
    else tb.innerHTML = `<tr><td class="vazio" colspan="5">A tabela aparece a partir da próxima atualização automática.</td></tr>`;
    $("#rodadas").innerHTML = l.rodadas.map((r, i) => `<li class="painel rodada ${r.resultado || "viva"}">
      <span class="rodada-num">Rodada ${i + 1}</span>${brasao(r.brasao, r.adversario, "mini")}
      <span class="nome">${esc(r.adversario)}</span>
      <span class="placar-curto"><b class="placar-num">${r.nossasEstrelas}</b> × <b class="placar-num">${r.estrelasDeles}</b></span>
      <span class="selo ${r.resultado || ""}">${RESULTADO[r.resultado] || (r.estado === "inWar" ? "Em batalha" : "Preparação")}</span></li>`).join("");
  }

  function preencher(dados) {
    document.querySelectorAll("[data-campo]").forEach((el) => {
      const campo = el.dataset.campo;
      const v = campo.split(".").reduce((o, k) => o?.[k], dados);
      if (v === undefined || v === null || v === "") return;
      el.textContent = campo === "cla.liga" ? liga(v) : typeof v === "number" ? num(v) : v;
    });
    const c = dados.cla || {}, g = dados.guerra;
    document.querySelectorAll("img.icone-liga").forEach((img) => (img.src = ligaIcone(c.liga)));
    if ($("#guerra-resumo")) $("#guerra-resumo").innerHTML = placar(g);
    inicio(dados);
    guerra(dados);
    ligaPagina(dados);
    Interativo.montar(dados, { esc, num, tres, cvImg, contador, estrela, tick, ICONE });

    const r = dados.raid;
    if ($("#raid-resumo")) $("#raid-resumo").innerHTML = r
      ? `<p class="placar-num">${num(r.ouro)}</p><p>de Ouro da Capital saqueado · ${r.raids} distritos completos · ${r.ataques} ataques</p><p class="nota">${r.estado === "ongoing" ? "Raid em andamento" : "Raid encerrado"} · ${dataCurta(r.inicio)} a ${dataCurta(r.fim)}</p>`
      : "<p>Nenhum Raid registrado ainda.</p>";
    const tr = $("#raid tbody");
    if (tr) tr.innerHTML = (r?.participantes || []).map((p) =>
      `<tr><td class="nome">${esc(p.nome)}</td><td>${p.ataques} de ${p.limite}</td><td>${num(p.ouro)}</td></tr>`).join("")
      || `<tr><td class="vazio" colspan="3">Ninguém atacou ainda.</td></tr>`;

    const ra = $("#raids-anteriores tbody");
    if (ra) ra.innerHTML = (dados.raidsAnteriores || []).map((x) =>
      `<tr><td>${dataCurta(x.inicio)} a ${dataCurta(x.fim)}</td><td><b>${num(x.ouro)}</b></td><td>${x.raids}</td><td>${num(x.ataques)}</td></tr>`).join("")
      || `<tr><td class="vazio" colspan="4">Sem Raids anteriores registrados.</td></tr>`;
    const pr = $("#raid-participacao"), part = dados.participacaoRaids;
    if (pr) {
      const linhas = (lista) => `<ul>${lista.map((m) => `<li>${cvImg(m.cv)}<span class="nome">${esc(m.nome)}</span><span class="nota">${num(m.ouro)} de ouro</span><b class="vezes">${m.raids} de ${part.total}</b></li>`).join("")}</ul>`;
      const m = part?.membros || [], MOSTRAR = 10;
      pr.innerHTML = m.length ? linhas(m.slice(0, MOSTRAR)) + (m.length > MOSTRAR ? `<details><summary>Ver todos os ${m.length} membros</summary>${linhas(m.slice(MOSTRAR))}</details>` : "")
        : "<p>A conta começa no próximo Raid que terminar. O jogo não guarda quem participou dos antigos.</p>";
    }

    const vg = $("#vagas"), cl = dados.cla || {};
    if (vg && typeof cl.vagas === "number") {
      vg.innerHTML = cl.vagas ? `<b class="placar-num">${cl.vagas}</b><span>${cl.vagas === 1 ? "vaga aberta" : "vagas abertas"} agora<small>${cl.membros} de ${cl.membros + cl.vagas} membros</small></span>`
        : `<span>Clã cheio agora<small>Fale com a liderança para saber da próxima vaga.</small></span>`;
      vg.hidden = false;
    }

    const dz = $("#destaques"), d = dados.destaques || {};
    const item = (icone, titulo, valor, extra) => `<li class="painel destaque"><div class="icone"><img src="${icone}" alt="" width="58" height="58"></div><div><h3>${titulo}</h3><strong>${valor}</strong><span class="nota">${extra}</span></div></li>`;
    if (dz) dz.innerHTML = [
      d.doador && item(`${ICONE}batalha.webp`, "Maior doador", esc(d.doador.nome), `${num(d.doador.doou)} tropas doadas`),
      d.mvp && item(`${ICONE}estrela.png`, "MVP da guerra", esc(d.mvp.nome), `${d.mvp.estrelas} estrelas · ${num(d.mvp.destruicao)}% somados`),
      g?.faltam?.length && g.estado !== "preparation" && item(`${ICONE}guerra.webp`, "Faltam atacar", `${g.faltam.length} jogador${g.faltam.length > 1 ? "es" : ""}`, `<a href="guerra.html">Ver quem</a>`),
    ].filter(Boolean).join("") || `<li class="painel">Sem destaques ainda.</li>`;

    const lid = $("#lideranca");
    if (lid) lid.innerHTML = (dados.membros || []).filter((m) => m.funcao === "Líder" || m.funcao === "Colíder")
      .sort((a, b) => (a.funcao === "Líder" ? -1 : 1) - (b.funcao === "Líder" ? -1 : 1))
      .map((m) => `<li>${cvCelula(m.cv)}<span class="nome">${esc(m.nome)}</span><span class="funcao">${m.funcao}</span></li>`).join("") || "<li>–</li>";

    tabelaMembros(dados.membros || []);
  }

  let membros = [], redesenharMembros = null; // a tabela liga os botões uma vez e guarda a ordem escolhida
  function tabelaMembros(lista) {
    const t = $("#membros");
    if (!t) return;
    membros = lista;
    if (redesenharMembros) return redesenharMembros();
    let chave = "trofeus", desc = true;
    // Liga ranqueada do jogador (ícone que a API manda) + troféu ao lado do número.
    const ligaJ = (m) => m.liga?.icone ? `<img class="liga-img" src="${esc(m.liga.icone)}" alt="${esc(m.liga.nome)}" title="${esc(m.liga.nome)}" width="36" height="36" loading="lazy">` : "";
    const trofeu = (m) => `${ligaJ(m)}<img class="trofeu-img" src="${ICONE}trofeu.png" alt="" width="24" height="24" loading="lazy">`;
    const desenhar = () => {
      const lista = [...membros].sort((a, b) => {
        const x = a[chave], y = b[chave];
        const r = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
        return desc ? -r : r;
      });
      t.querySelector("tbody").innerHTML = lista.map((m, i) =>
        `<tr${Interativo.souEu(m.tag) ? ' class="nos"' : ""}><td><span class="pos">${i + 1}</span></td><td><button type="button" class="nome abre-perfil" data-tag="${esc(m.tag)}" aria-haspopup="dialog">${esc(m.nome)}</button><span class="funcao">${esc(m.funcao)}</span></td><td>${cvCelula(m.cv)}</td><td><span class="cel-icone">${trofeu(m)}<b>${num(m.trofeus)}</b></span></td><td><b>${num(m.doou)}</b></td><td>${num(m.recebeu)}</td></tr>`).join("");
      t.querySelectorAll("th").forEach((th) => {
        const b = th.querySelector("button");
        if (b?.dataset.chave === chave) th.setAttribute("aria-sort", desc ? "descending" : "ascending");
        else th.removeAttribute("aria-sort");
      });
    };
    t.querySelector("tbody").addEventListener("click", (e) => {
      const b = e.target.closest(".abre-perfil");
      if (b) Interativo.perfil(membros.find((m) => m.tag === b.dataset.tag));
    });
    t.querySelectorAll("th button").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.chave === chave) desc = !desc;
      else { chave = b.dataset.chave; desc = typeof membros[0]?.[chave] === "number"; }
      desenhar();
    }));
    redesenharMembros = desenhar;
    desenhar();
  }

  let buscando = false;
  function status(dados) {
    const el = $("#status");
    if (!dados) { el.textContent = "Não foi possível carregar os dados do clã agora. Tente recarregar a página."; return; }
    if (!dados.atualizado) { el.textContent = "Aguardando a primeira atualização automática dos dados do clã."; return; }
    const min = Math.round((Date.now() - Date.parse(dados.atualizado)) / 60000);
    const ha = min < 1 ? "agora mesmo" : min < 60 ? `há ${min} min` : `há ${Math.round(min / 60)} h`;
    const texto = (dados.exemplo ? "DADOS DE EXEMPLO (falsos) · " : "") + `Atualizado ${ha}` + (buscando ? " · buscando novos…" : "");
    if (el.textContent !== texto) el.textContent = texto;
    el.classList.toggle("ok", !dados.exemplo && min <= 120);
  }

  // ---------- Movimento (GSAP) ----------
  // Só carrega depois que a página já mostrou os dados. Celular fraco, economia de dados ou movimento reduzido: não carrega.
  function carregarMovimento() {
    if (navigator.connection?.saveData || navigator.deviceMemory <= 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const script = (nome) => new Promise((ok, falha) => {
      const el = document.createElement("script");
      el.src = `https://cdn.jsdelivr.net/npm/gsap@3.12.7/dist/${nome}.min.js`;
      el.onload = ok; el.onerror = falha;
      document.head.append(el);
    });
    script("gsap").then(() => script("ScrollTrigger")).then(animar, () => {}); // sem GSAP tudo já está visível
  }
  function animar() {
    gsap.registerPlugin(ScrollTrigger);
    gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
      // Nada que a pessoa já esteja vendo some para animar: no topo só há um leve impulso.
      gsap.from(".banner-logo, .trofeus img, .placar-lados .centro", { scale: .9, duration: .5, stagger: .06, ease: "back.out(2)" });
      gsap.utils.toArray("main section").forEach((s) => {
        if (s.classList.contains("banner") || s.getBoundingClientRect().top < innerHeight) return;
        const partes = s.querySelectorAll(":scope > h2, :scope > .painel, :scope > ul > li, :scope > ol > li, :scope > div > ul > li, :scope > .rolagem, :scope > .duas > *");
        if (!partes.length) return;
        gsap.from(partes, { y: 24, autoAlpha: 0, duration: .5, stagger: .05, ease: "power2.out", scrollTrigger: { trigger: s, start: "top 90%", once: true } });
      });
    });
  }

  // ---------- Dados: mostra na hora o que este aparelho guardou e troca quando chega o novo ----------
  const GUARDADO = "tribo-dados", VELHO = 6 * 60000, espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pegar = (url, opcoes) => fetch(url, opcoes).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const idade = (d) => Date.now() - Date.parse(d.atualizado);
  const semHora = (d) => JSON.stringify({ ...d, atualizado: "" });
  let atual = null;

  function pintar(dados) {
    const primeira = !atual, mudou = primeira || semHora(dados) !== semHora(atual);
    // Lista que a pessoa abriu continua aberta depois da troca.
    const chave = (d) => (d.parentElement.closest("[id]")?.id || "") + "|" + (d.querySelector("summary b") || d.querySelector("summary"))?.textContent;
    const abertas = mudou && !primeira ? new Set([...document.querySelectorAll("main details[open]")].map(chave)) : new Set();
    if (mudou) {
      preencher(dados);
      desenharEventos($("#eventos-proximos"), dados, 4);
      desenharEventos($("#eventos-todos"), dados, 10);
      tick();
      if (abertas.size) document.querySelectorAll("main details").forEach((d) => { if (abertas.has(chave(d))) d.open = true; });
      window.ScrollTrigger?.refresh();
    }
    atual = dados;
    status(dados);
    if (!primeira) return;
    setInterval(tick, 1000);
    carregarMovimento();
  }
  function receber(dados) {
    if (!dados?.atualizado || (atual && Date.parse(dados.atualizado) <= Date.parse(atual.atualizado))) return;
    pintar(dados);
    try { localStorage.setItem(GUARDADO, JSON.stringify(dados)); } catch { /* sem espaço: só não abre na hora da próxima vez */ }
  }
  // O servidor entrega o que tem e busca o novo por trás; aqui se pede de novo até ele chegar.
  let ultima = 0;
  async function renovar(pedir) {
    if (buscando || !atual || idade(atual) < VELHO || Date.now() - ultima < VELHO) return;
    ultima = Date.now(); buscando = true; status(atual);
    if (pedir) receber(await pegar("api/dados", { cache: "no-store" }));
    for (const ms of [2500, 4000, 8000]) {
      if (idade(atual) < VELHO) break;
      await espera(ms);
      receber(await pegar("api/dados", { cache: "no-store" }));
    }
    buscando = false; status(atual);
  }
  function semDados(dados) {
    status(dados);
    document.querySelectorAll("#guerra-resumo, #raid-resumo").forEach((el) => (el.innerHTML = "<p>Aguardando os dados do clã.</p>"));
    desenharEventos($("#eventos-proximos"), dados, 4);
    desenharEventos($("#eventos-todos"), dados, 10);
    tick(); setInterval(tick, 1000);
  }
  async function iniciar() {
    if (new URLSearchParams(location.search).has("exemplo")) {
      const d = await pegar("ferramentas/exemplo.json", { cache: "no-store" });
      return d ? pintar(d) : semDados(d);
    }
    try {
      const g = JSON.parse(localStorage.getItem(GUARDADO));
      if (g?.atualizado && idade(g) < 2 * D) pintar(g);
    } catch { atual = null; try { localStorage.removeItem(GUARDADO); } catch { /* sem armazenamento */ } }
    const d = await pegar("api/dados"); // já começou a baixar no <head> (preload)
    receber(d);
    if (!atual) { // API fora do ar: o dados.json do repositório
      const reserva = await pegar("dados.json", { cache: "no-store" });
      if (!reserva?.atualizado) return semDados(reserva);
      pintar(reserva);
    }
    renovar(false);
    const conferir = () => { if (!document.hidden) { status(atual); renovar(true); } };
    setInterval(conferir, 60000);
    document.addEventListener("visibilitychange", conferir);
  }
  iniciar();
})();
