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
    return m && ARQ[m[1]] ? `${ICONE}cwl/${ARQ[m[1]]}-${m[2].length}.png` : `${ICONE}guerra.png`;
  }
  // Arte oficial do Centro de Vila (existe do 2 ao 18 em assets/jogo/cv/).
  const cvImg = (cv) => cv >= 2 && cv <= 18 ? `<img class="cv-img" src="${ICONE}cv/${cv}.png" alt="" width="48" height="48" loading="lazy">` : "";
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
    lista.push({ nome: "Raid da Capital", icone: ICONE + "raid.png", ini: ri, fim: rf });
    const cwlAtiva = ["preparation", "inWar"].includes(dados?.liga?.estado);
    const iconeLiga = ligaIcone(dados?.cla?.liga);
    // Com a CWL rolando, o dado real (fim da rodada atual) vale mais que a regra do calendário.
    const fimRodada = dados?.guerra?.tipo === "cwl" && Date.parse(dados.guerra.fim);
    if (cwlAtiva && fimRodada) lista.push({ nome: "CWL: rodada atual", icone: iconeLiga, ini: agora, fim: fimRodada, ativo: true });
    else { const [ci, cf] = janelaMensal(agora, 1, 11); lista.push({ nome: "Liga de Guerra de Clãs", icone: iconeLiga, ini: ci, fim: cf, ativo: cwlAtiva || undefined }); }
    const [ji, jf] = janelaMensal(agora, 22, 28);
    lista.push({ nome: "Jogos do Clã", icone: ICONE + "jogos-do-cla.png", ini: ji, fim: jf });
    const fs = ultimaSegunda(agora);
    lista.push({ nome: "Fim da temporada", icone: ICONE + "taca.png", ini: fs, fim: fs });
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
    ? `<img class="${classe}" src="${esc(url)}" alt="Brasão de ${esc(nome)}" width="112" height="112">`
    : `<img class="${classe} sem-brasao" src="${ICONE}guerra.png" alt="" width="112" height="112">`;
  function lado(t, classe) {
    return `<div class="lado ${classe}">${brasao(t.brasao, t.nome)}<span class="lado-nome">${esc(t.nome)}</span>
      <span class="estrelas"><span class="placar-num">${t.estrelas}</span>${estrela}</span></div>`;
  }
  const resultadoDe = (a, b) => a.estrelas !== b.estrelas ? (a.estrelas > b.estrelas ? "win" : "lose") : a.destruicao !== b.destruicao ? (a.destruicao > b.destruicao ? "win" : "lose") : "tie";
  function placar(g) {
    if (!g || g.estado === "notInWar")
      return `<div class="placar-vazio"><img src="${ICONE}guerra.png" alt="" width="96" height="96"><p class="resultado">Sem guerra agora</p><p>Assim que a liderança declarar a próxima, ela aparece aqui.</p></div>`;
    const tipo = g.tipo === "cwl" ? "Liga de Guerra de Clãs" : "Guerra de clãs";
    const total = (g.tamanho || 0) * (g.ataquesPorMembro || 1);
    let rodape;
    if (g.estado === "preparation") rodape = `<p class="tempo">Dia de preparação · a batalha começa em ${contador(g.inicio)}</p>`;
    else if (g.estado === "inWar") rodape = `<p class="tempo">Dia de batalha · termina em ${contador(g.fim)}</p>`;
    else { const res = resultadoDe(g.nos, g.eles); rodape = `<p class="resultado ${res}">${RESULTADO[res]}!</p>`; }
    return `<p class="placar-tipo">${tipo} · ${g.tamanho} contra ${g.tamanho}</p>
      <div class="placar-lados">${lado(g.nos, "nos")}
        <div class="centro"><img src="${ICONE}guerra.png" alt="" width="96" height="96"><span>×</span></div>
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
    }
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

  // ---------- Guerra ao vivo: bases que faltam e quem não atacou ----------
  function guerra(dados) {
    const g = dados.guerra, emGuerra = g && g.estado !== "notInWar";
    const bz = $("#bases");
    if (bz) {
      const bases = g?.bases;
      if (!emGuerra) { bz.innerHTML = ""; $("#bases-resumo").textContent = "Sem guerra agora."; }
      else if (!bases) { bz.innerHTML = ""; $("#bases-resumo").textContent = "As bases inimigas aparecem a partir da próxima atualização automática."; }
      else {
        const faltam = bases.filter((b) => b.estrelas < 3).length;
        $("#bases-resumo").textContent = g.estado === "preparation" ? `${bases.length} bases inimigas. A batalha ainda não começou.`
          : faltam ? `${faltam} de ${bases.length} bases ainda sem 3 estrelas.` : `Todas as ${bases.length} bases levaram 3 estrelas!`;
        bz.innerHTML = bases.map((b) => `<li class="painel base${b.estrelas === 3 ? " feita" : ""}">
          <span class="pos">${b.posicao}</span>${cvImg(b.cv) || `<span class="cv">CV ${b.cv}</span>`}
          <span class="base-nome">${esc(b.nome)}</span>${tres(b.estrelas)}<span class="nota">${b.estrelas || b.destruicao ? num(b.destruicao) + "%" : "intacta"}</span></li>`).join("");
      }
    }
    const fz = $("#guerra-faltam");
    if (fz) {
      const quem = (g?.jogadores || []).filter((j) => j.ataques.length < g.ataquesPorMembro);
      fz.innerHTML = !emGuerra ? "<li>Sem guerra agora.</li>" : g.estado === "preparation" ? "<li>A batalha ainda não começou.</li>"
        : quem.length ? quem.map((j) => `<li>${cvImg(j.cv)}<span class="nome">${esc(j.nome)}</span><span class="restam">${g.ataquesPorMembro - j.ataques.length} ataque${g.ataquesPorMembro - j.ataques.length > 1 ? "s" : ""}</span></li>`).join("")
        : "<li>Todo mundo já atacou.</li>";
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
    const th = $("#historico tbody");
    if (th) th.innerHTML = (dados.historico || []).map((h) =>
      `<tr><td>${dataCurta(h.fim)}</td><td><span class="cla-cel">${brasao(h.brasao, h.adversario, "mini")}<span class="nome">${esc(h.adversario)}</span></span></td><td>${h.tamanho} × ${h.tamanho}</td><td>${h.nossasEstrelas}★ × ${h.estrelasDeles}★</td><td>${num(h.nossaDestruicao)}% × ${num(h.destruicaoDeles)}%</td><td><span class="selo ${h.resultado}">${RESULTADO[h.resultado] || "–"}</span></td></tr>`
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
      `<tr><td>${dataCurta(x.inicio)} a ${dataCurta(x.fim)}</td><td><b>${num(x.ouro)}</b></td><td>${x.raids}</td><td>${num(x.ataques)}</td><td>${x.participantes}</td></tr>`).join("")
      || `<tr><td class="vazio" colspan="5">Sem Raids anteriores registrados.</td></tr>`;
    const pr = $("#raid-participacao"), part = dados.participacaoRaids;
    if (pr) {
      const linhas = (lista) => `<ul>${lista.map((m) => `<li>${cvImg(m.cv)}<span class="nome">${esc(m.nome)}</span><span class="nota">${num(m.ouro)} de ouro</span><b class="vezes">${m.raids} de ${part.total}</b></li>`).join("")}</ul>`;
      const m = part?.membros || [], MOSTRAR = 10;
      pr.innerHTML = m.length ? linhas(m.slice(0, MOSTRAR)) + (m.length > MOSTRAR ? `<details><summary>Ver todos os ${m.length} membros</summary>${linhas(m.slice(MOSTRAR))}</details>` : "")
        : "<p>Sem Raids encerrados registrados.</p>";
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
      d.doador && item(`${ICONE}batalha.png`, "Maior doador", esc(d.doador.nome), `${num(d.doador.doou)} tropas doadas`),
      d.mvp && item(`${ICONE}estrela.png`, "MVP da guerra", esc(d.mvp.nome), `${d.mvp.estrelas} estrelas · ${num(d.mvp.destruicao)}% somados`),
      g?.faltam?.length && g.estado !== "preparation" && item(`${ICONE}guerra.png`, "Faltam atacar", `${g.faltam.length} jogador${g.faltam.length > 1 ? "es" : ""}`, `<a href="guerra.html">Ver quem</a>`),
    ].filter(Boolean).join("") || `<li class="painel">Sem destaques ainda.</li>`;

    const lid = $("#lideranca");
    if (lid) lid.innerHTML = (dados.membros || []).filter((m) => m.funcao === "Líder" || m.funcao === "Colíder")
      .sort((a, b) => (a.funcao === "Líder" ? -1 : 1) - (b.funcao === "Líder" ? -1 : 1))
      .map((m) => `<li>${cvCelula(m.cv)}<span class="nome">${esc(m.nome)}</span><span class="funcao">${m.funcao}</span></li>`).join("") || "<li>–</li>";

    tabelaMembros(dados.membros || []);
  }

  // ---------- Perfil do jogador, aberto pelo nome na tabela ----------
  const HEROIS = { "Barbarian King": "Rei Bárbaro", "Archer Queen": "Rainha Arqueira", "Grand Warden": "Grande Guardião", "Royal Champion": "Campeã Real", "Minion Prince": "Príncipe Servo" };
  function abrirPerfil(m) {
    const dlg = $("#perfil"), p = m.perfil;
    const dado = (rotulo, valor) => `<div><dt>${rotulo}</dt><dd>${valor}</dd></div>`;
    dlg.innerHTML = `<form method="dialog"><button class="btn btn-azul btn-pequeno" aria-label="Fechar perfil">Fechar</button></form>
      <header>${cvImg(m.cv)}<div><h2 id="perfil-nome">${esc(m.nome)}</h2><p class="nota">${esc(m.funcao)} · CV ${m.cv} · ${esc(m.tag)}</p></div></header>
      ${p ? `${typeof p.querGuerra === "boolean" ? `<p class="disp-selo ${p.querGuerra ? "dentro" : "fora"}">${p.querGuerra ? "Dentro da guerra" : "Fora da guerra"}</p>` : ""}
      <dl>${dado("Estrelas de guerra", num(p.estrelasGuerra))}${dado("Ataques vencidos", num(p.ataquesVencidos))}${dado("Defesas vencidas", num(p.defesasVencidas))}
        ${dado("Troféus agora", num(m.trofeus))}${dado("Recorde de troféus", num(p.recordeTrofeus))}${dado("Tropas doadas", num(m.doou))}</dl>
      <h3>Heróis</h3>
      <ul class="herois">${p.herois.map((h) => `<li><span class="nome">${esc(HEROIS[h.nome] || h.nome)}</span><b>${h.nivel}<small> de ${h.maximo}</small></b></li>`).join("") || "<li>Nenhum herói ainda.</li>"}</ul>`
      : `<p>O jogo não devolveu os detalhes deste jogador agora. Tente de novo em alguns minutos.</p>`}
      <a class="btn btn-pequeno" href="https://link.clashofclans.com/pt?action=OpenPlayerProfile&amp;tag=${encodeURIComponent(m.tag)}">Abrir no jogo</a>`;
    dlg.showModal();
    if (window.gsap && matchMedia("(prefers-reduced-motion: no-preference)").matches)
      gsap.fromTo(dlg, { y: 24, scale: .96 }, { y: 0, scale: 1, duration: .25, ease: "back.out(1.6)", clearProps: "transform", overwrite: true });
  }

  function tabelaMembros(membros) {
    const t = $("#membros");
    if (!t) return;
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
        `<tr><td><span class="pos">${i + 1}</span></td><td><button type="button" class="nome abre-perfil" data-tag="${esc(m.tag)}" aria-haspopup="dialog">${esc(m.nome)}</button><span class="funcao">${esc(m.funcao)}</span></td><td>${cvCelula(m.cv)}</td><td><span class="cel-icone">${trofeu(m)}<b>${num(m.trofeus)}</b></span></td><td><b>${num(m.doou)}</b></td><td>${num(m.recebeu)}</td></tr>`).join("");
      t.querySelectorAll("th").forEach((th) => {
        const b = th.querySelector("button");
        if (b?.dataset.chave === chave) th.setAttribute("aria-sort", desc ? "descending" : "ascending");
        else th.removeAttribute("aria-sort");
      });
    };
    t.querySelector("tbody").addEventListener("click", (e) => {
      const b = e.target.closest(".abre-perfil");
      if (b) abrirPerfil(membros.find((m) => m.tag === b.dataset.tag));
    });
    // Clique fora do cartão (no fundo escuro) também fecha.
    $("#perfil").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
    t.querySelectorAll("th button").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.chave === chave) desc = !desc;
      else { chave = b.dataset.chave; desc = typeof membros[0]?.[chave] === "number"; }
      desenhar();
    }));
    desenhar();
  }

  function status(dados) {
    const el = $("#status");
    if (!dados) { el.textContent = "Não foi possível carregar os dados do clã agora. Tente recarregar a página."; return; }
    if (!dados.atualizado) { el.textContent = "Aguardando a primeira atualização automática dos dados do clã."; return; }
    const min = Math.round((Date.now() - Date.parse(dados.atualizado)) / 60000);
    const ha = min < 1 ? "agora mesmo" : min < 60 ? `há ${min} min` : `há ${Math.round(min / 60)} h`;
    el.textContent = (dados.exemplo ? "DADOS DE EXEMPLO (falsos) · " : "") + `Atualizado ${ha}`;
    if (!dados.exemplo && min <= 120) el.classList.add("ok");
  }

  // ---------- Movimento (GSAP). Sem GSAP ou com movimento reduzido, tudo já está visível. ----------
  function animar() {
    if (!window.gsap) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      if ($(".banner")) tl.from(".banner-logo", { scale: .8, rotation: -4, autoAlpha: 0, duration: .7, ease: "back.out(1.6)" })
        .from(".banner-texto > *", { y: 18, autoAlpha: 0, duration: .45, stagger: .06 }, "<.15")
        .from(".trofeus img", { scale: 0, rotation: 12, duration: .6, ease: "back.out(2)" }, "<.1");
      if ($(".placar-lados")) {
        tl.from(".lado.nos", { x: -70, autoAlpha: 0, duration: .55 }, "<.15")
          .from(".lado.eles", { x: 70, autoAlpha: 0, duration: .55 }, "<")
          .from(".centro", { scale: 0, duration: .5, ease: "back.out(2.2)" }, "<.2")
          .from(".estrelas", { scale: 0, duration: .45, stagger: .1, ease: "back.out(2.5)" }, "<.1")
          .from(".barra i", { scaleX: 0, transformOrigin: (i) => (i ? "right" : "left"), duration: .8, stagger: .1 }, "<");
      }
      if (window.ScrollTrigger) {
        gsap.registerPlugin(ScrollTrigger);
        gsap.utils.toArray("main section").forEach((s) => {
          if (s.classList.contains("banner")) return;
          const partes = s.querySelectorAll(":scope > h2, :scope > .painel, :scope > ul > li, :scope > ol > li, :scope > div > ul > li, :scope > .rolagem, :scope > .duas > *");
          if (!partes.length) return;
          gsap.from(partes, { y: 24, autoAlpha: 0, duration: .5, stagger: .05, ease: "power2.out", scrollTrigger: { trigger: s, start: "top 90%", once: true } });
        });
      }
    });
  }

  // Primeiro os dados ao vivo da função da Vercel; se falhar, o dados.json do repositório.
  const pegar = (url, opcoes) => fetch(url, opcoes).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const carregar = new URLSearchParams(location.search).has("exemplo")
    ? pegar("ferramentas/exemplo.json", { cache: "no-store" })
    : pegar("api/dados").then((d) => (d?.atualizado ? d : pegar("dados.json", { cache: "no-store" })));
  carregar
    .then((dados) => {
      status(dados);
      if (dados?.atualizado) preencher(dados);
      else document.querySelectorAll("#guerra-resumo, #raid-resumo").forEach((el) => (el.innerHTML = "<p>Aguardando os dados do clã.</p>"));
      desenharEventos($("#eventos-proximos"), dados, 4);
      desenharEventos($("#eventos-todos"), dados, 10);
      tick();
      setInterval(tick, 1000);
      animar();
    });
})();
