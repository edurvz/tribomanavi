// Partes interativas: "Quem é você?", mapa da guerra (com simulador e reserva), perfil, cartão, ranking e conquistas.
// Carrega antes do site.js, que chama Interativo.montar(dados, ajudantes) quando os dados chegam.
window.Interativo = (() => {
  let dados, A; // A = ajudantes do site.js (esc, num, tres, cvImg...)
  const $ = (s) => document.querySelector(s);
  const comMovimento = () => window.gsap && matchMedia("(prefers-reduced-motion: no-preference)").matches;
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // ---------- Quem é você (fica só neste aparelho) ----------
  const CHAVE = "tribo-eu";
  const lerEu = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
  const gravarEu = (tag) => { try { tag ? localStorage.setItem(CHAVE, tag) : localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: vale só nesta página */ } };
  let euTag = lerEu();
  const membro = (tag) => (dados.membros || []).find((m) => m.tag === tag);
  const eu = () => membro(euTag);
  const opcoes = (sel) => [...(dados.membros || [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((m) => `<option value="${A.esc(m.tag)}"${m.tag === sel ? " selected" : ""}>${A.esc(m.nome)}</option>`).join("");

  const temGuerra = (g) => g && ["preparation", "inWar"].includes(g.estado);
  const atacada = (b) => b.estrelas > 0 || b.destruicao > 0;

  // O que fazer agora, pelas regras de guerra do clã (guerra.html): espelho primeiro, depois cobertura, livre nas últimas 12 h.
  function plano(g, j) {
    const espelho = g.bases.find((b) => b.posicao === j.posicao);
    const jaFoi = new Set(j.ataques.map((a) => a.alvo?.posicao));
    const restam = g.ataquesPorMembro - j.ataques.length;
    const perto = (lista) => lista.filter((b) => b.estrelas < 3 && !jaFoi.has(b.posicao))
      .sort((a, b) => Math.abs(a.posicao - j.posicao) - Math.abs(b.posicao - j.posicao)).slice(0, 4);
    const nome = (b) => `base ${b.posicao}, ${A.esc(b.nome)}`;
    if (g.estado === "preparation") return { titulo: espelho ? `Seu espelho é a ${nome(espelho)}` : "Você está escalado", texto: `A batalha começa em ${A.contador(g.inicio)}.`, alvos: espelho ? [espelho] : [] };
    if (!restam) return { titulo: "Você já fez a sua parte", texto: `${plural(j.ataques.reduce((s, a) => s + a.estrelas, 0), "estrela", "estrelas")} em ${plural(j.ataques.length, "ataque", "ataques")}.`, alvos: [] };
    const falta = `Você tem ${plural(restam, "ataque", "ataques")}. A guerra termina em ${A.contador(g.fim)}.`;
    const livre = Date.parse(g.fim) - Date.now() < 12 * 36e5;
    if (!j.ataques.length && espelho && espelho.estrelas < 3 && !livre)
      return { titulo: `Ataque seu espelho: ${nome(espelho)}`, texto: falta, alvos: [espelho] };
    const cobrir = perto(livre ? g.bases : g.bases.filter(atacada));
    if (cobrir.length) return { titulo: livre ? "Ataques liberados: feche as 3 estrelas" : "Faça a cobertura: feche as 3 estrelas", texto: falta, alvos: cobrir };
    return { titulo: livre ? "Ataques liberados: escolha qualquer vila" : "Nenhuma vila para cobrir agora", texto: falta, alvos: [] };
  }

  function painelEu() {
    const el = $("#eu");
    if (!el || (document.activeElement?.tagName === "SELECT" && el.contains(document.activeElement))) return; // não troca a lista na mão de quem escolhe
    el.hidden = false;
    const m = eu(), g = dados.guerra;
    if (!m) {
      el.innerHTML = `<form class="eu-escolha"><div><h2>Quem é você na tribo?</h2><p>Escolha seu nome e veja aqui o que falta fazer na guerra. Fica salvo só neste aparelho.</p></div>
        <label><span>Seu nome no jogo</span><select required><option value="">Escolha…</option>${opcoes()}</select></label><button class="btn">Sou eu</button></form>`;
      el.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        euTag = el.querySelector("select").value;
        gravarEu(euTag);
        painelEu();
        el.querySelector("h2")?.focus();
        if (comMovimento()) gsap.from(el.children, { y: 14, autoAlpha: 0, duration: .4, stagger: .06, ease: "power3.out" });
      });
      return;
    }
    const j = temGuerra(g) && g.jogadores.find((x) => x.tag === m.tag);
    const p = j ? plano(g, j)
      : temGuerra(g) ? { titulo: "Você está fora desta guerra", texto: m.perfil?.querGuerra === false ? "Seu perfil no jogo está marcado como fora da guerra. Para a próxima, mude para dentro." : "Fique de olho na próxima escalação.", alvos: [] }
      : { titulo: "Sem guerra agora", texto: m.perfil?.querGuerra === false ? "Seu perfil no jogo está marcado como fora da guerra." : "Assim que a próxima começar, seu alvo aparece aqui.", alvos: [] };
    const r = dados.raid, meu = r?.estado === "ongoing" && (r.participantes.find((x) => x.tag === m.tag) || { ataques: 0 });
    const medalhas = minhas(m.tag);
    el.innerHTML = `<div class="eu-quem">${A.cvImg(m.cv)}<div><h2 tabindex="-1">${A.esc(m.nome)}</h2><p class="nota">${A.esc(m.funcao)} · CV ${m.cv}</p></div></div>
      <div class="eu-plano"><h3>${p.titulo}</h3><p>${p.texto}</p>
        ${p.alvos.length ? `<ul class="alvos">${p.alvos.map((b) => `<li><a href="guerra.html${location.search}#base-${b.posicao}">${A.cvImg(b.cv)}<span class="pos">${b.posicao}</span>${A.tres(b.estrelas)}</a></li>`).join("")}</ul>` : ""}
        ${meu ? `<p>Raid da Capital: ${meu.ataques ? `você usou ${meu.ataques} de ${meu.limite} ataques` : "você ainda não atacou"}.</p>` : ""}
        ${medalhas.length ? `<p class="nota">Suas conquistas: ${medalhas.map((c) => A.esc(c.nome)).join(", ")}.</p>` : ""}</div>
      <div class="eu-acoes"><button type="button" class="btn btn-pequeno" data-cartao>Meu cartão</button><button type="button" class="btn btn-azul btn-pequeno" data-trocar>Trocar jogador</button></div>`;
    el.querySelector("[data-cartao]").addEventListener("click", () => abrirCartao(m));
    el.querySelector("[data-trocar]").addEventListener("click", () => { euTag = null; gravarEu(null); painelEu(); el.querySelector("select").focus(); });
    A.tick();
  }

  // ---------- Janelas ----------
  function janela(id, rotulo) {
    let d = document.getElementById(id);
    if (!d) {
      d = document.createElement("dialog");
      d.id = id;
      d.className = "painel painel-forte perfil";
      d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });
      document.body.append(d);
    }
    d.setAttribute("aria-label", rotulo);
    return d;
  }
  const FECHAR = `<button type="button" class="btn btn-azul btn-pequeno fechar" data-fechar aria-label="Fechar janela">Fechar</button>`;
  function mostrar(d) {
    if (!d.open) d.showModal();
    if (comMovimento()) gsap.fromTo(d, { y: 24, scale: .96 }, { y: 0, scale: 1, duration: .3, ease: "power4.out", clearProps: "transform", overwrite: true });
  }

  // ---------- Perfil do jogador ----------
  const HEROIS = { "Barbarian King": "Rei Bárbaro", "Archer Queen": "Rainha Arqueira", "Grand Warden": "Grande Guardião", "Royal Champion": "Campeã Real", "Minion Prince": "Príncipe Servo", "Dragon Duke": "Duque Dracônico" };
  const EXT = (icone) => (["estrela", "trofeu"].includes(icone) ? "png" : "webp"); // esses dois já são pequenos
  const minhas = (tag) => (dados.conquistas || []).filter((c) => c.quem.includes(tag));
  function perfil(m) {
    const d = janela("perfil", "Perfil de " + m.nome), p = m.perfil, medalhas = minhas(m.tag), mes = dados.ranking?.jogadores.find((x) => x.tag === m.tag);
    const dado = (rotulo, valor) => `<div><dt>${rotulo}</dt><dd>${valor}</dd></div>`;
    d.innerHTML = `${FECHAR}<header>${A.cvImg(m.cv)}<div><h2>${A.esc(m.nome)}</h2><p class="nota">${A.esc(m.funcao)} · CV ${m.cv} · ${A.esc(m.tag)}</p></div></header>
      ${p && typeof p.querGuerra === "boolean" ? `<p class="disp-selo ${p.querGuerra ? "dentro" : "fora"}">${p.querGuerra ? "Dentro da guerra" : "Fora da guerra"}</p>` : ""}
      <dl>${p ? dado("Estrelas de guerra", A.num(p.estrelasGuerra)) : ""}${dado("Troféus agora", A.num(m.trofeus))}${p ? dado("Recorde de troféus", A.num(p.recordeTrofeus)) : ""}${dado("Tropas doadas", A.num(m.doou))}</dl>
      ${mes ? `<h3>Guerras do mês</h3><p>${plural(mes.guerras, "guerra", "guerras")}, ${plural(mes.estrelas, "estrela", "estrelas")}, ${plural(mes.tres, "ataque", "ataques")} de 3 estrelas${mes.possiveis ? `. Usou ${mes.usados} de ${mes.possiveis} ataques` : ""}.</p>` : ""}
      ${medalhas.length ? `<h3>Conquistas</h3><ul class="medalhas-perfil">${medalhas.map((c) => `<li><img src="${A.ICONE}${c.icone}.${EXT(c.icone)}" alt="" width="28" height="28">${A.esc(c.nome)}</li>`).join("")}</ul>` : ""}
      ${p ? `<h3>Heróis</h3><ul class="herois">${p.herois.map((h) => `<li><span class="nome">${A.esc(HEROIS[h.nome] || h.nome)}</span><b>${h.nivel}<small> de ${h.maximo}</small></b></li>`).join("") || "<li>Nenhum herói ainda.</li>"}</ul>`
        : `<p>O jogo não devolveu os heróis deste jogador agora. Tente de novo em alguns minutos.</p>`}
      <div class="acoes"><button type="button" class="btn btn-pequeno" data-cartao>Fazer cartão</button>
      <a class="btn btn-azul btn-pequeno" href="https://link.clashofclans.com/pt?action=OpenPlayerProfile&amp;tag=${encodeURIComponent(m.tag)}">Abrir no jogo</a></div>`;
    d.querySelector("[data-cartao]").addEventListener("click", () => { d.close(); abrirCartao(m); });
    mostrar(d);
  }

  // ---------- Cartão do jogador (imagem para compartilhar) ----------
  const imagem = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  async function desenharCartao(m) {
    const L = 1080, H = 1350, c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = L; c.height = H;
    const [fundo, logo, cv] = await Promise.all([imagem("assets/jogo/forja.jpg"), imagem("assets/mascara-fundo-escuro.png"), imagem(`${A.ICONE}cv/${m.cv}.png`),
      document.fonts.load('80px "Lilita One"'), document.fonts.load('800 40px "Nunito"')]);
    x.fillStyle = "#0d0d0d"; x.fillRect(0, 0, L, H);
    if (fundo) { // mesma película escura do banner
      const e = Math.max(L / fundo.width, 820 / fundo.height);
      x.save(); x.beginPath(); x.rect(0, 0, L, 820); x.clip();
      x.drawImage(fundo, (L - fundo.width * e) / 2, (820 - fundo.height * e) / 2, fundo.width * e, fundo.height * e);
      x.fillStyle = "rgba(13,13,13,.62)"; x.fillRect(0, 0, L, 820); x.restore();
    }
    x.fillStyle = "#ff5a1f"; x.fillRect(0, 820, L, 12);
    const caber = (img, cx, cy, larg, alt) => { if (!img) return; const e = Math.min(larg / img.width, alt / img.height); x.drawImage(img, cx - img.width * e / 2, cy - img.height * e / 2, img.width * e, img.height * e); };
    const titulo = (t, tx, ty, tam, max, cor = "#fff") => {
      do x.font = `${tam}px "Lilita One"`; while (x.measureText(t).width > max && (tam -= 4) > 28);
      x.lineJoin = "round"; x.lineWidth = tam * .16; x.strokeStyle = "#000"; x.strokeText(t, tx, ty, max); x.fillStyle = cor; x.fillText(t, tx, ty, max);
    };
    caber(logo, 120, 130, 130, 170);
    x.textAlign = "left"; titulo("Tribo Manavi", 215, 150, 72, 800);
    x.textAlign = "center";
    caber(cv, L / 2, 480, 560, 500);
    titulo(m.nome, L / 2, 945, 116, 960);
    x.font = '800 40px "Nunito"'; x.fillStyle = "#ff8a57";
    x.fillText(`${m.funcao} · CV ${m.cv}`, L / 2, 1008);
    const n = [["Estrelas de guerra", m.perfil?.estrelasGuerra], ["Troféus", m.trofeus], ["Tropas doadas", m.doou]].filter((i) => i[1] !== undefined);
    n.forEach(([rotulo, valor], i) => {
      const cx = L * (i + .5) / n.length;
      titulo(A.num(valor), cx, 1125, 82, L / n.length - 40);
      x.font = '700 32px "Nunito"'; x.fillStyle = "#e8e8e8"; x.fillText(rotulo, cx, 1172);
    });
    const med = minhas(m.tag).map((q) => q.nome).slice(0, 3).join("  ·  ");
    if (med) { x.font = '800 34px "Nunito"'; x.fillStyle = "#ff8a57"; x.fillText(med, L / 2, 1245, 960); }
    x.font = '600 24px "Nunito"'; x.fillStyle = "#b5b5b5";
    x.fillText("tribomanavi.com.br · conteúdo de fã não oficial, não endossado pela Supercell", L / 2, 1310, 1000);
    return new Promise((ok) => c.toBlob(ok, "image/png"));
  }
  let urlCartao;
  async function abrirCartao(m) {
    const d = janela("cartao", "Cartão de " + m.nome);
    d.innerHTML = `${FECHAR}<h2>Cartão do jogador</h2><p class="cartao-espera">Desenhando o cartão…</p>`;
    mostrar(d);
    const blob = await desenharCartao(m);
    if (!blob) { d.querySelector(".cartao-espera").textContent = "Não deu para criar a imagem neste navegador."; return; }
    if (urlCartao) URL.revokeObjectURL(urlCartao);
    urlCartao = URL.createObjectURL(blob);
    const arquivo = new File([blob], `cartao-${m.tag.slice(1)}.png`, { type: "image/png" });
    const pode = navigator.canShare?.({ files: [arquivo] });
    d.querySelector(".cartao-espera").outerHTML = `<img class="cartao-img" src="${urlCartao}" alt="Cartão de ${A.esc(m.nome)}: CV ${m.cv}, ${A.num(m.trofeus)} troféus" width="1080" height="1350">
      <div class="acoes">${pode ? `<button type="button" class="btn btn-pequeno" data-enviar>Compartilhar</button>` : ""}<a class="btn ${pode ? "btn-azul " : ""}btn-pequeno" href="${urlCartao}" download="${arquivo.name}">Baixar imagem</a></div>`;
    d.querySelector("[data-enviar]")?.addEventListener("click", () => navigator.share({ files: [arquivo] }).catch(() => {})); // cancelar não é erro
  }

  // ---------- Ranking do mês e conquistas ----------
  const nomeMes = (mes) => new Date(mes + "-15T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const comSinal = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  const trofeu = (i) => `<img class="trofeu" src="assets/trofeu-${i + 1}.svg" alt="" width="96" height="96" loading="lazy" decoding="async">`;
  function tabelaRank(r) { // pontos somados no servidor: ferramentas/mes.py
    const pts = (x) => A.num(x.pontos).replace("-", "−"), un = (x) => (Math.abs(x.pontos) === 1 ? "ponto" : "pontos");
    const usou = (x) => (x.possiveis ? `usou ${x.usados} de ${x.possiveis} ataques` : plural(x.guerras, "guerra", "guerras"));
    const linha = (x, i) => `<li${x.tag === euTag ? ' class="sou-eu"' : ""}><span class="pos">${i + 1}</span>${A.cvImg(x.cv)}
      <span class="rk-nome"><b>${A.esc(x.nome)}</b><small>${plural(x.estrelas, "estrela", "estrelas")} · ${usou(x)}</small></span>
      <span class="bonus-total"><b>${pts(x)}</b><small>${un(x)}</small></span></li>`;
    const degrau = (x, i) => `<li class="lugar-${i + 1}${x.tag === euTag ? " sou-eu" : ""}"><span class="podio-topo">${trofeu(i)}${A.cvImg(x.cv)}</span>
      <span class="rk-nome"><b>${A.esc(x.nome)}</b></span>
      <span class="degrau"><b class="jogo">${i + 1}º</b><span class="podio-total">${pts(x)}<small> ${un(x)}</small></span><small>${plural(x.estrelas, "estrela", "estrelas")}<br>${x.possiveis ? `${x.usados} de ${x.possiveis} ataques` : plural(x.guerras, "guerra", "guerras")}</small></span></li>`;
    const M = 5, l = r.jogadores.map((x) => ({ pontos: x.estrelas, ...x })); // dados antigos em cache não têm pontos
    return `<div class="painel lista-rank"><ol class="podio">${l.slice(0, 3).map(degrau).join("")}</ol>${l.length > 3 ? `<ol start="4">${l.slice(3, M).map((x, i) => linha(x, i + 3)).join("")}</ol>` : ""}${l.length > M ? `<details><summary>Ver todos os ${l.length} jogadores</summary><ol start="${M + 1}">${l.slice(M).map((x, i) => linha(x, i + M)).join("")}</ol></details>` : ""}</div>`;
  }
  let mesVisto = null; // mês escolhido nas setas; null = o mais recente com resultado
  function ranking() {
    const el = $("#ranking"), sub = $("#ranking-sub"), r = dados.ranking;
    if (!el) return;
    const fim = r?.historico || [];
    const meses = r ? [...(r.jogadores.length || !fim.length ? [r] : []), ...fim] : []; // do mais novo para o mais antigo
    if (!meses.length || !meses[0].jogadores.length) {
      el.innerHTML = `<div class="painel"><p>O ranking começa a contar na próxima guerra que terminar. O jogo não guarda as guerras antigas por jogador.</p></div>`;
      return;
    }
    const n = Math.max(0, meses.findIndex((m) => m.mes === mesVisto)), m = meses[n], parcial = m === r;
    const conta = "Os pontos das guerras normais também contam para o bônus da próxima Liga.";
    sub.textContent = parcial ? `Parcial, em ${plural(m.guerras, "guerra terminada", "guerras terminadas")}. ${conta}`
      : `Resultado final, em ${plural(m.guerras, "guerra", "guerras")}.${m.mes === "2026-12" ? " O site começou a registrar as guerras em 23 de dezembro." : ""}${!r.jogadores.length && !n ? ` O ranking de ${nomeMes(r.mes)} começa quando terminar a primeira guerra do mês.` : ""}`;
    const seta = (passo, nome) => `<button type="button" class="mes-seta" data-passo="${passo}" aria-label="${nome}"${meses[n + passo] ? "" : " disabled"}></button>`;
    const nav = meses.length > 1 ? `<div class="mes-nav">${seta(1, "Mês anterior")}<h3 aria-live="polite">${nomeMes(m.mes)}</h3>${seta(-1, "Mês seguinte")}</div>` : `<div class="mes-nav"><h3>${nomeMes(m.mes)}</h3></div>`;
    const nota = `<p class="nota">Cada ataque vale pela <a href="guerra.html#t-pontos">tabela de pontos da guerra</a>: alvo, hora e estrelas. Na Liga de Guerra e nas guerras em que o site não acompanhou a hora, 3 estrelas valem 3 pontos, 2 estrelas valem 1 e ataque não usado tira 3. No empate, vale quem fez mais estrelas.</p>`;
    el.innerHTML = nav + tabelaRank(m) + nota + galeria(fim, m.mes);
    el.querySelectorAll("[data-passo]").forEach((b) => b.addEventListener("click", () => verMes(meses[n + +b.dataset.passo].mes, `[data-passo="${b.dataset.passo}"]`)));
    el.querySelectorAll("[data-mes]").forEach((b) => b.addEventListener("click", () => {
      verMes(b.dataset.mes, ".mes-nav button:enabled");
      $("#t-rank").scrollIntoView({ behavior: comMovimento() ? "smooth" : "auto", block: "start" });
    }));
  }
  function verMes(mes, foco) {
    mesVisto = mes;
    ranking();
    const alvo = $("#ranking " + foco);
    (alvo && !alvo.disabled ? alvo : $("#ranking .mes-nav button:enabled"))?.focus({ preventScroll: true });
    if (comMovimento()) gsap.from("#ranking .podio li", { y: 24, autoAlpha: 0, duration: .35, stagger: .07, ease: "back.out(1.6)", clearProps: "transform,opacity,visibility" });
  }
  function galeria(fim, visto) { // um campeão por mês fechado; o toque abre o mês inteiro
    const quem = (x, i) => (x ? `<span class="gal-nome">${trofeu(i)}<span>${A.esc(x.nome)}</span></span>` : "");
    const cartao = (m) => `<li><button type="button" data-mes="${m.mes}"${m.mes === visto ? ' aria-current="true"' : ""}>
      <span class="gal-mes">${nomeMes(m.mes)}</span>${m.jogadores.slice(0, 3).map(quem).join("")}</button></li>`;
    const M = 3;
    return `<div class="galeria"><h3>Galeria de campeões</h3>${fim.length
      ? `<ul>${fim.slice(0, M).map(cartao).join("")}</ul>${fim.length > M ? `<details><summary>Ver todos os ${fim.length} meses</summary><ul>${fim.slice(M).map(cartao).join("")}</ul></details>` : ""}`
      : `<p class="nota">Quando o mês virar, o pódio final fica guardado aqui para sempre.</p>`}</div>`;
  }
  // ---------- Listas de pontos: cada linha abre o extrato ----------
  function listaPontos(l, M, selo, vazio) {
    const linha = (x, i) => `<li class="${x.ganha ? "ganha" : ""}${x.tag === euTag ? " sou-eu" : ""}"><details><summary><span class="pos">${i + 1}</span>${A.cvImg(x.cv)}
      <span class="rk-nome"><b>${A.esc(x.nome)}</b><small>${selo(x)}${plural(x.guerras, "guerra", "guerras")} · ${plural(x.estrelas, "estrela", "estrelas")}</small></span>
      <span class="bonus-total"><b>${A.num(x.pontos).replace("-", "−")}</b><small>${Math.abs(x.pontos) === 1 ? "ponto" : "pontos"}</small></span></summary>
      ${x.extrato.length ? `<ul class="pontos">${x.extrato.map((r) => `<li${r.pontos < 0 ? ' class="perde"' : ""}><span>${A.esc(r.regra)}${r.vezes > 1 ? ` <small>${r.vezes} vezes</small>` : ""}</span> <b>${comSinal(r.pontos)}</b></li>`).join("")}</ul>` : `<p class="nota">${vazio}</p>`}</details></li>`;
    return `<div class="painel lista-rank lista-bonus"><ol>${l.slice(0, M).map(linha).join("")}</ol>${l.length > M ? `<details class="resto"><summary>Ver todos os ${l.length} jogadores</summary><ol>${l.slice(M).map((x, i) => linha(x, i + M)).join("")}</ol></details>` : ""}</div>`;
  }
  // ---------- Pontos da guerra normal (somados no servidor: ferramentas/pontos.py) ----------
  function pontosGuerra() {
    const el = $("#pontos-guerra"), sub = $("#pontos-sub"), p = dados.pontos;
    if (!el) return;
    if (!p?.jogadores.length) { sub.textContent = "A classificação aparece aqui na próxima guerra e se atualiza sozinha."; return; }
    sub.textContent = `Soma de ${nomeMes(p.mes)}, em ${plural(p.guerras, "guerra", "guerras")}.${p.parcial ? " A guerra atual já conta e ainda pode mudar." : ""}`;
    el.innerHTML = listaPontos(p.jogadores, 5, () => "", "Ainda sem pontos neste mês.") + `<p class="nota">Toque em um nome para ver de onde vieram os pontos.</p>`;
  }
  // ---------- Bônus da Liga (pontos somados no servidor: ferramentas/bonus.py) ----------
  function bonus() {
    const el = $("#bonus"), sub = $("#bonus-sub"), b = dados.bonus;
    if (!el) return;
    if (!b?.jogadores.length) { sub.textContent = "A classificação aparece aqui na primeira batalha da próxima Liga e se atualiza sozinha até o fim."; return; }
    const ganham = b.jogadores.filter((x) => x.ganha).length;
    const mes = new Date(b.temporada + "-15T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    const conta = b.vagas === null ? "O jogo não informou a liga do clã, então o número de bônus fica com a liderança."
      : `O clã tem ${b.vagas} bônus: ${b.vagas - b.vitorias} da liga e ${b.vitorias} por ${b.vitorias === 1 ? "vitória" : "vitórias"}.`;
    sub.textContent = b.encerrada
      ? `Liga de ${mes} encerrada. ${b.vagas === null ? "" : ganham === 1 ? "O ganhador está marcado abaixo. " : "Os ganhadores estão marcados abaixo. "}${conta}`
      : `Parcial de ${mes}: ainda pode mudar até a última guerra. ${conta}`;
    // Quem ganha aparece sempre; o resto fica recolhido para a página não esticar.
    const selo = (x) => (x.ganha ? `<em>${b.encerrada ? "Ganhou o bônus" : "Levaria hoje"}</em> · ` : "");
    el.innerHTML = `${listaPontos(b.jogadores, Math.max(ganham, 5), selo, "Ainda sem pontos nesta Liga.")}
      <p class="nota">Toque em um nome para ver de onde vieram os pontos. A entrega das medalhas é feita pela liderança dentro do jogo.</p>`;
  }
  function conquistas() {
    const el = $("#conquistas");
    if (!el || !dados.conquistas) return;
    el.innerHTML = dados.conquistas.map((c) => {
      const tenho = c.quem.includes(euTag);
      return `<li><details class="medalha${c.quem.length ? "" : " vazia"}"><summary><img src="${A.ICONE}${c.icone}.${EXT(c.icone)}" alt="" width="44" height="44" loading="lazy" decoding="async"><span><b>${A.esc(c.nome)}</b><small>${c.quem.length ? `${plural(c.quem.length, "membro", "membros")}${tenho ? ", você também" : ""}` : "ninguém ainda"}</small></span></summary>
        <p>${A.esc(c.regra)}.</p><p class="nota">${c.quem.length ? c.quem.map((t) => A.esc(membro(t)?.nome)).join(", ") : c.historico ? "Conta a partir das guerras e Raids que o site for registrando." : "Seja o primeiro."}</p></details></li>`;
    }).join("");
  }

  // ---------- Reserva de alvo ----------
  const reserva = { ativo: false, eu: null, alvos: {} };
  async function api(corpo) {
    const g = dados.guerra;
    const r = await fetch(corpo ? "api/alvos" : "api/alvos?guerra=" + encodeURIComponent(g.id || ""),
      corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : { cache: "no-store" })
      .then(async (x) => ({ ok: x.ok, codigo: x.status, ...(await x.json()) }), () => ({ ok: false }))
      .catch(() => ({ ok: false }));
    if (r.ok) { for (const k of ["ativo", "eu", "alvos"]) if (k in r) reserva[k] = r[k]; }
    return r;
  }
  // Reserva cumprida (quem reservou já atacou) ou base fechada não conta mais.
  function donoDe(b) {
    const d = reserva.alvos[b.posicao], g = dados.guerra;
    if (!d || b.estrelas === 3) return null;
    return g.jogadores.find((j) => j.tag === d.tag)?.ataques.some((a) => a.alvo?.posicao === b.posicao) ? null : d;
  }
  function pedirCodigo(posicao) {
    const d = janela("codigo", "Confirmar quem você é");
    d.innerHTML = `${FECHAR}<h2>Confirme que é você</h2>
      <p>Só na primeira vez. No jogo, abra <b>Configurações</b>, depois <b>Mais configurações</b>, e copie o código de <b>API Token</b>. Ele vale por pouco tempo e o site não guarda.</p>
      <form class="codigo"><label><span>Seu nome no jogo</span><select required><option value="">Escolha…</option>${opcoes(euTag)}</select></label>
      <label><span>Código do jogo</span><input required autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"></label>
      <p class="erro" role="alert"></p><button class="btn">Confirmar e reservar</button></form>`;
    const f = d.querySelector("form"), botao = f.querySelector("button"), erro = f.querySelector(".erro");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      botao.disabled = true; erro.textContent = "";
      const tag = f.querySelector("select").value;
      const r = await api({ acao: "entrar", tag, codigo: f.querySelector("input").value.trim() });
      botao.disabled = false;
      if (!r.ok) { erro.textContent = r.erro || "Sem conexão. Tente de novo."; return; }
      euTag = tag; gravarEu(tag);
      d.close();
      agir("reservar", posicao);
    });
    mostrar(d);
  }

  // ---------- Mapa da guerra ----------
  const mapa = { modo: "nossos", aberta: null, sim: null };
  const g_ = () => dados.guerra;
  const lista = (lado) => (lado === "eles" ? g_().bases : g_().jogadores);
  const estrelasDe = (lado, v) => lado === "eles" ? v.estrelas : v.sofreu || 0;
  const vila = (lado, pos) => lista(lado).find((v) => v.posicao === pos);

  function rotulo(lado, v) {
    const n = mapa.sim ? mapa.sim[lado][v.posicao] ?? estrelasDe(lado, v) : estrelasDe(lado, v);
    return { n, texto: `Base ${v.posicao}, ${v.nome}, CV ${v.cv}, ${n} de 3 estrelas${mapa.sim ? ". Tocar soma uma estrela na simulação" : ""}` };
  }
  function vilaHtml(lado, v) {
    const r = rotulo(lado, v), dono = lado === "eles" && !mapa.sim && donoDe(v);
    return `<li><button type="button" class="vila${v.tag && v.tag === euTag ? " sou-eu" : ""}${r.n === 3 ? " fechada" : ""}${mapa.sim && r.n !== estrelasDe(lado, v) ? " simulada" : ""}" data-lado="${lado}" data-pos="${v.posicao}" aria-label="${A.esc(r.texto)}${dono ? `. Reservada por ${A.esc(dono.nome)}` : ""}">
      <span class="vila-img">${A.cvImg(v.cv)}<span class="pos">${v.posicao}</span></span>
      <span class="vila-txt"><span class="vila-nome">${A.esc(v.nome)}</span>${dono ? `<span class="vila-dono">${A.esc(dono.nome)}</span>` : A.tres(r.n)}</span></button></li>`;
  }
  function desenharVilas() {
    for (const lado of ["nos", "eles"]) $(`#mapa .mapa-lado.${lado}`).innerHTML = lista(lado).map((v) => vilaHtml(lado, v)).join("");
  }
  function ataques() { // [{de, para, lado, estrelas}] do modo atual
    if (mapa.sim) return [];
    const lado = mapa.modo === "nossos" ? "nos" : "eles";
    return lista(lado).flatMap((v) => (v.ataques || []).filter((a) => a.alvo).map((a) => ({ lado, de: v.posicao, para: a.alvo.posicao, estrelas: a.estrelas })));
  }
  function desenharLinhas(animar) {
    const svg = $("#mapa svg"), caixa = svg.getBoundingClientRect();
    const ponto = (lado, pos) => {
      const r = $(`#mapa [data-lado="${lado}"][data-pos="${pos}"] .vila-img`).getBoundingClientRect();
      return [(lado === "nos" ? r.right : r.left) - caixa.left, r.top + r.height / 2 - caixa.top];
    };
    svg.setAttribute("viewBox", `0 0 ${caixa.width} ${caixa.height}`);
    svg.innerHTML = ataques().map((a) => {
      const [x1, y1] = ponto(a.lado, a.de), [x2, y2] = ponto(a.lado === "nos" ? "eles" : "nos", a.para), meio = (x1 + x2) / 2;
      return `<g class="e${a.estrelas}" data-nos="${a.lado === "nos" ? a.de : a.para}" data-eles="${a.lado === "nos" ? a.para : a.de}"><path d="M${x1} ${y1}C${meio} ${y1} ${meio} ${y2} ${x2} ${y2}" pathLength="1"/><circle cx="${x2}" cy="${y2}" r="5"/></g>`;
    }).join("");
    destacar();
    if (animar && comMovimento()) {
      gsap.fromTo("#mapa path", { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .7, stagger: .05, ease: "power3.out", clearProps: "strokeDasharray,strokeDashoffset" });
      gsap.from("#mapa circle", { scale: 0, transformOrigin: "50% 50%", duration: .3, delay: .45, stagger: .05, ease: "power3.out" });
    }
  }
  function destacar() {
    const a = mapa.aberta;
    document.querySelectorAll("#mapa svg g").forEach((g) => g.classList.toggle("apagada", !!a && g.dataset[a.lado] !== String(a.pos)));
    document.querySelectorAll("#mapa .vila").forEach((b) => b.classList.toggle("aberta", !!a && b.dataset.lado === a.lado && b.dataset.pos === String(a.pos)));
  }

  function linhaAtaque(quem, a) { return `<li><span class="nome">${A.esc(quem)}</span>${A.tres(a.estrelas)}<b>${A.num(a.destruicao)}%</b></li>`; }
  function detalhe(aviso) {
    const el = $("#mapa-detalhe"), a = mapa.aberta, g = g_();
    el.hidden = !a;
    destacar();
    if (!a) return;
    const v = vila(a.lado, a.pos), outro = a.lado === "eles" ? "nos" : "eles";
    const recebidos = lista(outro).flatMap((x) => (x.ataques || []).filter((t) => t.alvo?.posicao === a.pos).map((t) => linhaAtaque(x.nome, t)));
    const feitos = (v.ataques || []).map((t) => linhaAtaque(t.alvo ? `na ${t.alvo.posicao}, ${t.alvo.nome}` : "alvo desconhecido", t));
    let bloco = "";
    if (a.lado === "eles" && reserva.ativo && temGuerra(g) && v.estrelas < 3) {
      const dono = donoDe(v), meu = dono && dono.tag === reserva.eu?.tag;
      const lider = ["Líder", "Colíder"].includes(membro(reserva.eu?.tag)?.funcao);
      bloco = dono ? `<p class="reservada">${meu ? "Você reservou esta base." : `Reservada por <b>${A.esc(dono.nome)}</b>.`}</p>${meu || lider ? `<button type="button" class="btn btn-azul btn-pequeno" data-acao="liberar">Liberar a base</button>` : ""}`
        : `<button type="button" class="btn btn-pequeno" data-acao="reservar">Reservar esta base</button>`;
    }
    el.innerHTML = `<button type="button" class="md-fechar" aria-label="Fechar detalhes da base"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg></button>
      <h3>${v.posicao}. ${A.esc(v.nome)}</h3><p class="nota">CV ${v.cv}${a.lado === "nos" ? ` · ${v.ataques.length} de ${g.ataquesPorMembro} ataques usados` : ""}</p>
      ${feitos.length ? `<h4>Atacou</h4><ul>${feitos.join("")}</ul>` : ""}
      <h4>${recebidos.length ? "Quem atacou esta vila" : "Ninguém atacou esta vila ainda"}</h4>${recebidos.length ? `<ul>${recebidos.join("")}</ul>` : ""}
      ${bloco}<p class="erro" role="alert">${A.esc(aviso || "")}</p>`;
    // No computador o balão fica no meio do mapa, na altura da vila tocada, sem passar das bordas.
    const cx = $("#mapa").getBoundingClientRect(), b = $("#mapa .vila.aberta").getBoundingClientRect();
    el.style.top = Math.max(0, Math.min(cx.height - el.offsetHeight, b.top - cx.top + b.height / 2 - el.offsetHeight / 2)) + "px";
  }
  function abrir(lado, pos) {
    const mesma = mapa.aberta?.lado === lado && mapa.aberta.pos === pos;
    mapa.aberta = mesma ? null : { lado, pos };
    detalhe();
    if (!mesma && comMovimento()) gsap.fromTo("#mapa-detalhe", { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .25, ease: "power4.out", clearProps: "transform,opacity,visibility", overwrite: true });
  }
  async function agir(acao, posicao) {
    if (acao === "reservar" && !reserva.eu) return pedirCodigo(posicao);
    const botao = $("#mapa-detalhe [data-acao]");
    if (botao) botao.disabled = true;
    const r = await api({ acao, posicao, guerra: g_().id });
    if (r.codigo === 401) { reserva.eu = null; return pedirCodigo(posicao); }
    if (r.codigo === 409) await api(); // alguém foi mais rápido: mostra a lista atual
    desenharVilas();
    detalhe(r.ok ? "" : r.erro || "Sem conexão. Tente de novo.");
  }

  // ---------- Simulador: cada toque soma uma estrela, dentro dos ataques que ainda restam ----------
  const total = () => g_().tamanho * g_().ataquesPorMembro;
  const LADO_PLACAR = { eles: "nos", nos: "eles" }; // estrela em vila deles soma para nós
  const restam = (ladoVila) => Math.max(0, total() - g_()[LADO_PLACAR[ladoVila]].ataques);
  const gastos = (lado) => Object.keys(mapa.sim[lado]).length;
  const pontos = (lado) => g_()[LADO_PLACAR[lado]].estrelas + Object.entries(mapa.sim[lado]).reduce((s, [p, n]) => s + n - estrelasDe(lado, vila(lado, +p)), 0);
  const maximo = (lado) => g_()[LADO_PLACAR[lado]].estrelas + lista(lado).map((v) => 3 - estrelasDe(lado, v)).sort((a, b) => b - a).slice(0, restam(lado)).reduce((s, n) => s + n, 0);
  function simular(lado, pos) {
    const s = mapa.sim[lado], base = estrelasDe(lado, vila(lado, pos)), n = (s[pos] ?? base) + 1;
    let aviso = "";
    if (base === 3) aviso = "Essa vila já levou 3 estrelas.";
    else if (n > 3) delete s[pos];
    else if (!(pos in s) && gastos(lado) >= restam(lado)) aviso = lado === "eles" ? "Nossos ataques acabaram nesta simulação." : "Os ataques deles acabaram nesta simulação.";
    else s[pos] = n;
    atualizarSim(aviso);
    $(`#mapa [data-lado="${lado}"][data-pos="${pos}"]`).focus({ preventScroll: true });
  }
  function atualizarSim(aviso = "") {
    desenharVilas();
    const a = pontos("eles"), b = pontos("nos"), g = g_(), teto = maximo("nos");
    const verd = a > b ? ["win", "Vitória"] : a < b ? ["lose", "Derrota"] : ["tie", "Empate em estrelas: a destruição decide"];
    $("#sim-barra").innerHTML = `<p class="sim-placar"><span>${A.esc(g.nos.nome)} <b class="placar-num">${a}</b></span><span>×</span><span><b class="placar-num">${b}</b> ${A.esc(g.eles.nome)}</span></p>
      <p class="resultado ${verd[0]}">${verd[1]}</p>${aviso ? `<p class="erro">${aviso}</p>` : ""}`;
    $("#simulador").innerHTML = `      <p>Toque nas vilas para somar estrelas. Sobram ${restam("eles") - gastos("eles")} ataques nossos e ${restam("nos") - gastos("nos")} deles.</p>
      <p class="nota">${maximo("eles") > teto ? `Eles ainda podem chegar a ${teto} estrelas. Com ${teto + 1}, a vitória é nossa.` : `Eles ainda podem chegar a ${teto} estrelas e nós a ${maximo("eles")}.`}</p>
      <div class="acoes"><button type="button" class="btn btn-pequeno" data-sim="tudo">Fechar tudo que der</button><button type="button" class="btn btn-azul btn-pequeno" data-sim="limpar">Limpar</button></div>`;
  }
  function trocarModo(modo) {
    mapa.modo = modo;
    mapa.aberta = null;
    mapa.sim = modo === "simular" ? { nos: {}, eles: {} } : null;
    document.querySelectorAll("#mapa-modos button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === modo));
    $("#simulador").hidden = $("#sim-barra").hidden = !mapa.sim;
    $("#mapa-legenda").hidden = !!mapa.sim;
    detalhe();
    if (mapa.sim) atualizarSim(); else desenharVilas();
    desenharLinhas(true);
  }

  let mapaLigado = null; // id da guerra desenhada: os botões são ligados uma vez, e dado novo só redesenha
  function montarMapa() {
    const caixa = $("#mapa"), g = g_();
    if (!caixa) return;
    const outraGuerra = mapaLigado !== null && mapaLigado !== (g?.id || "");
    if (outraGuerra) { mapa.aberta = null; if (mapa.sim) mapa.sim = { nos: {}, eles: {} }; }
    const resumo = $("#mapa-resumo");
    // O dados.json antigo de reserva não tem os alvos; sem eles não há mapa.
    if (!g || g.estado === "notInWar" || !g.bases) { caixa.closest("section").classList.add("sem-guerra"); resumo.textContent = temGuerra(g) ? "O mapa não carregou agora. Tente de novo em alguns minutos." : "O mapa aparece aqui quando a próxima guerra começar."; return; }
    caixa.closest("section").classList.remove("sem-guerra");
    const faltam = g.bases.filter((b) => b.estrelas < 3).length;
    resumo.textContent = g.estado === "preparation" ? "A batalha ainda não começou. Toque numa vila para ver quem é o adversário."
      : `${faltam ? `${faltam} de ${g.bases.length} bases inimigas ainda sem 3 estrelas.` : "Todas as bases inimigas levaram 3 estrelas."} Toque numa vila para ver os ataques.`;
    $('#mapa-modos [data-modo="simular"]').hidden = g.estado !== "inWar";
    $("#mapa-nos").textContent = g.nos.nome; $("#mapa-eles").textContent = g.eles.nome;
    if (mapaLigado !== null) {
      mapaLigado = g.id || "";
      if (mapa.sim) atualizarSim(); else desenharVilas();
      desenharLinhas();
      detalhe();
      return;
    }
    mapaLigado = g.id || "";
    desenharVilas();
    caixa.addEventListener("click", (e) => {
      const v = e.target.closest(".vila"), acao = e.target.closest("[data-acao]");
      if (v) mapa.sim ? simular(v.dataset.lado, +v.dataset.pos) : abrir(v.dataset.lado, +v.dataset.pos);
      else if (acao) agir(acao.dataset.acao, mapa.aberta.pos);
      else if (e.target.closest(".md-fechar")) {
        const { lado, pos } = mapa.aberta;
        abrir(lado, pos);
        $(`#mapa [data-lado="${lado}"][data-pos="${pos}"]`).focus({ preventScroll: true });
      }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mapa.aberta && !$("dialog[open]")) { mapa.aberta = null; detalhe(); } });
    $("#mapa-modos").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) trocarModo(b.dataset.modo); });
    $("#simulador").addEventListener("click", (e) => {
      const q = e.target.closest("[data-sim]")?.dataset.sim;
      if (!q) return;
      mapa.sim = { nos: {}, eles: {} };
      if (q === "tudo") lista("eles").filter((v) => v.estrelas < 3).sort((a, b) => a.estrelas - b.estrelas).slice(0, restam("eles")).forEach((v) => (mapa.sim.eles[v.posicao] = 3));
      atualizarSim();
    });
    new ResizeObserver(() => { desenharLinhas(); if (mapa.aberta) detalhe(); }).observe(caixa);
    desenharLinhas(true);
    const irPara = () => {
      const m = /^#base-(\d+)$/.exec(location.hash);
      if (!m || !vila("eles", +m[1])) return;
      if (mapa.modo !== "nossos") trocarModo("nossos");
      mapa.aberta = null;
      abrir("eles", +m[1]);
      $("#mapa .vila.aberta").scrollIntoView({ block: "center" });
    };
    irPara();
    addEventListener("hashchange", irPara);

    const atualizar = async () => { // não redesenha enquanto a pessoa simula ou digita
      if (document.hidden || !temGuerra(g_())) return;
      const antes = JSON.stringify(reserva);
      await api();
      if (JSON.stringify(reserva) === antes || mapa.sim) return;
      const foco = document.activeElement?.closest?.(".vila")?.dataset;
      desenharVilas();
      detalhe();
      if (foco) $(`#mapa [data-lado="${foco.lado}"][data-pos="${foco.pos}"]`)?.focus({ preventScroll: true });
    };
    atualizar();
    setInterval(atualizar, 60000);
    document.addEventListener("visibilitychange", atualizar);
  }

  function montar(d, ajudantes) {
    dados = d; A = ajudantes;
    painelEu(); ranking(); pontosGuerra(); bonus(); conquistas(); montarMapa();
  }
  return { montar, perfil, souEu: (tag) => tag === euTag };
})();
