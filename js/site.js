// Lê dados.json (gerado pelo GitHub Actions) e preenche a página.
// ?exemplo na URL usa dados falsos de ferramentas/exemplo.json, para testar o visual.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => (n ?? 0).toLocaleString("pt-BR");
  const H = 3600e3, D = 24 * H;
  const dataHora = (t) => new Date(t).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const dataCurta = (t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
  const contador = (iso) => `<span class="contador" data-ate="${esc(iso)}">–</span>`;
  const RESULTADO = { win: "Vitória", lose: "Derrota", tie: "Empate" };

  // Menu: marca a página atual.
  const pagina = document.body.dataset.pagina;
  document.querySelectorAll(".topo nav a").forEach((a) => {
    if (a.getAttribute("href") === pagina + ".html") a.setAttribute("aria-current", "page");
  });

  // Botões que não dependem dos dados.
  const copiar = $("#copiar-tag");
  if (copiar) copiar.addEventListener("click", async () => {
    const tag = $("#tag").textContent;
    try { await navigator.clipboard.writeText(tag); copiar.textContent = "Copiado!"; }
    catch { getSelection().selectAllChildren($("#tag")); copiar.textContent = "Selecionado: Ctrl+C"; }
    setTimeout(() => (copiar.textContent = "Copiar tag"), 2500);
  });
  const whats = $("#btn-whats");
  if (whats && whats.href.includes("NUMERO_DO_LIDER")) $("#whats-aviso").hidden = false;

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
  function ultimaSegunda(agora) { // fim da temporada de troféus: última segunda do mês, 05:00 UTC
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
    lista.push({ nome: "Raid da Capital", ini: ri, fim: rf });
    let [ci, cf] = janelaMensal(agora, 1, 11);
    const cwlAtiva = ["preparation", "inWar"].includes(dados?.liga?.estado);
    // Com a CWL rolando, o dado real (fim da rodada atual) vale mais que a regra do calendário.
    const fimRodada = dados?.guerra?.tipo === "cwl" && Date.parse(dados.guerra.fim);
    if (cwlAtiva && fimRodada) lista.push({ nome: "CWL · rodada atual", ini: agora, fim: fimRodada, ativo: true });
    else lista.push({ nome: "Liga de Guerra de Clãs", ini: ci, fim: cf, ativo: cwlAtiva || undefined });
    const [ji, jf] = janelaMensal(agora, 22, 28);
    lista.push({ nome: "Jogos do Clã", ini: ji, fim: jf });
    const fs = ultimaSegunda(agora);
    lista.push({ nome: "Fim da temporada de troféus", ini: fs, fim: fs });
    for (const e of lista) if (e.ativo === undefined) e.ativo = agora >= e.ini && agora < e.fim;
    return lista.sort((a, b) => (b.ativo - a.ativo) || (a.ini - b.ini));
  }
  function desenharEventos(alvo, dados, limite) {
    if (!alvo) return;
    alvo.innerHTML = eventos(dados).slice(0, limite).map((e) => {
      const iso = new Date(e.ativo ? e.fim : e.ini).toISOString();
      const quando = e.ativo ? `Acontecendo agora · termina em ${contador(iso)}` : `${e.ini === e.fim ? "Em" : "Começa em"} ${contador(iso)}`;
      return `<li class="${e.ativo ? "ativo" : ""}"><h3>${esc(e.nome)}</h3><p>${quando}</p><p class="nota">${dataHora(e.ativo ? e.fim : e.ini)}</p></li>`;
    }).join("");
  }

  // ---------- Contadores (atualizam a cada segundo) ----------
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

  // ---------- Partes que usam dados.json ----------
  function resumoGuerra(g) {
    if (!g || g.estado === "notInWar") return "<p>Sem guerra no momento.</p>";
    const tipo = g.tipo === "cwl" ? "CWL · " : "";
    const total = (g.tamanho || 0) * (g.ataquesPorMembro || 1);
    const placar = `<p class="placar">${esc(g.nos.nome)} ${g.nos.estrelas}★ × ${g.eles.estrelas}★ ${esc(g.eles.nome)}</p>
      <p>Destruição: ${num(g.nos.destruicao)}% × ${num(g.eles.destruicao)}% · ataques usados: ${g.nos.ataques}/${total}</p>`;
    if (g.estado === "preparation")
      return `<p>${tipo}Dia de preparação contra <strong>${esc(g.eles.nome)}</strong> (${g.tamanho}×${g.tamanho}).</p><p>A guerra começa em ${contador(g.inicio)}</p>`;
    if (g.estado === "inWar") return `<p>${tipo}Em guerra · termina em ${contador(g.fim)}</p>${placar}`;
    const a = g.nos, b = g.eles;
    const res = a.estrelas !== b.estrelas ? (a.estrelas > b.estrelas ? "win" : "lose") : a.destruicao !== b.destruicao ? (a.destruicao > b.destruicao ? "win" : "lose") : "tie";
    return `<p>${tipo}Guerra encerrada: <strong class="${res}">${RESULTADO[res]}</strong></p>${placar}`;
  }

  function preencher(dados) {
    // Campos simples: <x data-campo="cla.nivel">
    document.querySelectorAll("[data-campo]").forEach((el) => {
      const v = el.dataset.campo.split(".").reduce((o, k) => o?.[k], dados);
      if (v !== undefined && v !== null && v !== "") el.textContent = typeof v === "number" ? num(v) : v;
    });
    const c = dados.cla || {};
    const brasao = $("#cla-brasao");
    if (brasao && c.brasao) { brasao.src = c.brasao; brasao.alt = "Brasão do clã"; brasao.hidden = false; }
    if ($("#cla-nome") && c.nome) $("#cla-nome").textContent = c.nome;

    const g = dados.guerra;
    if ($("#guerra-resumo")) $("#guerra-resumo").innerHTML = resumoGuerra(g);
    if ($("#guerra-faltam")) $("#guerra-faltam").textContent =
      !g || g.estado === "notInWar" || g.estado === "preparation" ? "–" : g.faltam.length ? g.faltam.join(", ") : "Todos já atacaram.";
    const tj = $("#guerra-jogadores tbody");
    if (tj) tj.innerHTML = (g?.jogadores || []).map((j) =>
      `<tr><td>${j.posicao}</td><td>${esc(j.nome)}</td><td>${j.cv ?? "–"}</td><td>${j.ataques.length}/${g.ataquesPorMembro}</td><td>${j.ataques.map((a) => `${a.estrelas}★ ${num(a.destruicao)}%`).join(" · ") || "–"}</td></tr>`
    ).join("") || `<tr><td colspan="5">Sem guerra no momento.</td></tr>`;

    const cwl = $("#cwl");
    if (cwl && dados.liga) {
      const l = dados.liga;
      cwl.innerHTML = `<p>Temporada ${esc(l.temporada)} · grupo: ${l.clas.map(esc).join(", ")}</p>
        <div class="rolagem"><table><thead><tr><th scope="col">Rodada</th><th scope="col">Adversário</th><th scope="col">Placar</th><th scope="col">Resultado</th></tr></thead><tbody>
        ${l.rodadas.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.adversario)}</td><td>${r.nossasEstrelas}★ × ${r.estrelasDeles}★</td><td class="${r.resultado || ""}">${RESULTADO[r.resultado] || (r.estado === "inWar" ? "Em andamento" : "Preparação")}</td></tr>`).join("")}
        </tbody></table></div>`;
    }

    if ($("#historico-total")) $("#historico-total").textContent =
      `${num(c.vitorias)} vitórias · ${num(c.derrotas)} derrotas · ${num(c.empates)} empates · sequência atual: ${num(c.sequencia)}`;
    const th = $("#historico tbody");
    if (th) th.innerHTML = (dados.historico || []).map((h) =>
      `<tr><td>${dataCurta(h.fim)}</td><td>${esc(h.adversario)}</td><td>${h.tamanho}×${h.tamanho}</td><td>${h.nossasEstrelas}★ × ${h.estrelasDeles}★</td><td>${num(h.nossaDestruicao)}% × ${num(h.destruicaoDeles)}%</td><td class="${h.resultado}">${RESULTADO[h.resultado] || "–"}</td></tr>`
    ).join("") || `<tr><td colspan="6">Sem guerras registradas.</td></tr>`;

    const r = dados.raid;
    if ($("#raid-resumo")) $("#raid-resumo").innerHTML = r
      ? `<p>${r.estado === "ongoing" ? "Em andamento" : "Encerrado"} · ${dataCurta(r.inicio)} a ${dataCurta(r.fim)}</p><p class="placar">${num(r.ouro)} de Ouro da Capital</p><p>${r.raids} distritos completos · ${r.ataques} ataques</p>`
      : "<p>Nenhum Raid registrado ainda.</p>";
    const tr = $("#raid tbody");
    if (tr) tr.innerHTML = (r?.participantes || []).map((p) =>
      `<tr><td>${esc(p.nome)}</td><td>${p.ataques}/${p.limite}</td><td>${num(p.ouro)}</td></tr>`).join("");

    const dz = $("#destaques"), d = dados.destaques || {};
    if (dz) dz.innerHTML = [
      d.doador && `<li><h3>Maior doador</h3><p><strong>${esc(d.doador.nome)}</strong> · ${num(d.doador.doou)} tropas doadas</p></li>`,
      d.mvp && `<li><h3>MVP da guerra</h3><p><strong>${esc(d.mvp.nome)}</strong> · ${d.mvp.estrelas}★, ${num(d.mvp.destruicao)}% somados</p></li>`,
      g?.faltam?.length && `<li><h3>Faltam atacar</h3><p>${g.faltam.length} jogador(es). <a href="guerra.html">Ver quem →</a></p></li>`,
    ].filter(Boolean).join("") || "<li>Sem destaques ainda.</li>";

    const lid = $("#lideranca");
    if (lid) lid.innerHTML = (dados.membros || []).filter((m) => m.funcao === "Líder" || m.funcao === "Colíder")
      .sort((a, b) => (a.funcao === "Líder" ? -1 : 1) - (b.funcao === "Líder" ? -1 : 1))
      .map((m) => `<li><strong>${esc(m.nome)}</strong> · ${m.funcao} · CV${m.cv}</li>`).join("") || "<li>–</li>";

    tabelaMembros(dados.membros || []);
  }

  function tabelaMembros(membros) {
    const t = $("#membros");
    if (!t) return;
    let chave = "trofeus", desc = true;
    const desenhar = () => {
      const lista = [...membros].sort((a, b) => {
        const x = a[chave], y = b[chave];
        const r = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
        return desc ? -r : r;
      });
      t.querySelector("tbody").innerHTML = lista.map((m) =>
        `<tr><td>${esc(m.nome)}</td><td>${esc(m.funcao)}</td><td>${m.cv ?? "–"}</td><td>${num(m.trofeus)}</td><td>${num(m.doou)}</td><td>${num(m.recebeu)}</td></tr>`).join("");
      t.querySelectorAll("th").forEach((th) => {
        const b = th.querySelector("button");
        if (b.dataset.chave === chave) th.setAttribute("aria-sort", desc ? "descending" : "ascending");
        else th.removeAttribute("aria-sort");
      });
    };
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
    el.textContent = (dados.exemplo ? "DADOS DE EXEMPLO (falsos) · " : "") + `Dados do clã atualizados ${ha}.`;
    if (!dados.exemplo && min <= 120) el.classList.add("ok");
  }

  const url = new URLSearchParams(location.search).has("exemplo") ? "ferramentas/exemplo.json" : "dados.json";
  fetch(url, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((dados) => {
      status(dados);
      if (dados?.atualizado) preencher(dados);
      else document.querySelectorAll("#guerra-resumo, #raid-resumo").forEach((el) => (el.innerHTML = "<p>Aguardando dados.</p>"));
      desenharEventos($("#eventos-proximos"), dados, 3);
      desenharEventos($("#eventos-todos"), dados, 10);
      tick();
      setInterval(tick, 1000);
    });
})();
