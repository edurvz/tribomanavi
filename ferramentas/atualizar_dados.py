"""Busca os dados do clã na API do Clash of Clans e grava dados.json.

Roda no GitHub Actions (ver .github/workflows/dados.yml) e na função da Vercel api/dados.py,
que busca os dados ao vivo quando alguém abre o site.
Só biblioteca padrão. Precisa da variável COC_TOKEN (chave da API).
Passa pelo proxy da RoyaleAPI porque a chave fica presa a um IP fixo:
na chave, cadastre o IP 45.79.218.79.
"""
import json
import logging
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import banco  # noqa: E402
import bonus  # noqa: E402
import mes  # noqa: E402
import pontos  # noqa: E402

TAG = "#2R2RV022J"
BASE = os.environ.get("COC_API_BASE", "https://cocproxy.royaleapi.dev/v1")
SAIDA = Path(__file__).resolve().parent.parent / "dados.json"

MAX_MEMBROS = 50  # limite do jogo por clã
SEMANAS_RAID = 6  # quantos Raids entram na conta de participação

FUNCOES = {"leader": "Líder", "coLeader": "Colíder", "admin": "Ancião", "member": "Membro"}


def tempo(s):
    """'20261212T120000.000Z' -> '2026-12-12T12:00:00Z' (o JS entende esse)."""
    if not s:
        return None
    d = datetime.strptime(s, "%Y%m%dT%H%M%S.%fZ")
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def buscar(caminho, token, espera=20, corpo=None):
    """GET na API (POST quando tem corpo). Devolve None em 404 (ex.: clã fora da CWL)."""
    req = urllib.request.Request(
        BASE + caminho,
        data=None if corpo is None else json.dumps(corpo).encode("utf-8"),
        headers={"Authorization": "Bearer " + token, "Accept": "application/json", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=espera) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def lado(t):
    return {
        "nome": t.get("name"),
        "tag": t.get("tag"),
        "estrelas": t.get("stars", 0),
        "destruicao": round(t.get("destructionPercentage", 0), 1),
        "ataques": t.get("attacks", 0),
        "brasao": (t.get("badgeUrls") or {}).get("medium"),
    }


def montar_guerra(w, tipo):
    """Guerra crua da API -> formato do site, sempre com o nosso clã em 'nos'."""
    if not w or w.get("state") in (None, "notInWar"):
        return {"estado": "notInWar"}
    nos, eles = w["clan"], w["opponent"]
    if eles.get("tag") == TAG:
        nos, eles = eles, nos
    por_membro = w.get("attacksPerMember", 1)

    def em_ordem(t):
        # Na CWL a mapPosition pula números; a posição real no mapa é a ordem dela.
        return list(enumerate(sorted(t.get("members", []), key=lambda m: m.get("mapPosition") or 0), 1))

    def mapa(t):
        return {m.get("tag"): {"nome": m["name"], "posicao": p} for p, m in em_ordem(t)}

    def sofrido(m):
        melhor = m.get("bestOpponentAttack") or {}
        return melhor.get("stars", 0), melhor.get("destructionPercentage", 0)

    def ataques(m, posicao, alvos, nossos):
        lista = []
        for i, a in enumerate(sorted(m.get("attacks", []), key=lambda a: a.get("order", 0))):
            alvo = alvos.get(a.get("defenderTag"))
            lista.append({
                "estrelas": a["stars"],
                "destruicao": a["destructionPercentage"],
                "ordem": a.get("order", 0),
                "alvo": alvo,
                # Regra do clã: na guerra normal, o 1º ataque é na base da mesma posição.
                "espelho": alvo["posicao"] == posicao if nossos and alvo and i == 0 and tipo == "normal" else None,
            })
        return lista

    alvos_deles, alvos_nossos = mapa(eles), mapa(nos)
    jogadores = [
        {"tag": m.get("tag"), "nome": m["name"], "cv": m.get("townhallLevel"), "posicao": p,
         "ataques": ataques(m, p, alvos_deles, True), "sofreu": sofrido(m)[0], "sofreuDestruicao": sofrido(m)[1]}
        for p, m in em_ordem(nos)
    ]
    faltam = []
    if w["state"] in ("inWar", "warEnded"):
        faltam = [j["nome"] for j in jogadores if len(j["ataques"]) < por_membro]
    return {
        "id": f'{eles.get("tag")}:{tempo(w.get("preparationStartTime"))}',
        "estado": w["state"],
        "tipo": tipo,
        "tamanho": w.get("teamSize"),
        "ataquesPorMembro": por_membro,
        "preparacao": tempo(w.get("preparationStartTime")),
        "inicio": tempo(w.get("startTime")),
        "fim": tempo(w.get("endTime")),
        "nos": lado(nos),
        "eles": lado(eles),
        "faltam": faltam,
        "jogadores": jogadores,
        # Bases inimigas e a melhor estrela que cada uma já levou: o que falta para 3★.
        "bases": [
            {
                "nome": m["name"],
                "cv": m.get("townhallLevel"),
                "posicao": p,
                "estrelas": sofrido(m)[0],
                "destruicao": sofrido(m)[1],
                "ataques": ataques(m, p, alvos_nossos, False),
            }
            for p, m in em_ordem(eles)
        ],
    }


def resultado(g):
    if g["estado"] != "warEnded":
        return None
    a, b = g["nos"], g["eles"]
    if (a["estrelas"], a["destruicao"]) > (b["estrelas"], b["destruicao"]):
        return "win"
    if (a["estrelas"], a["destruicao"]) < (b["estrelas"], b["destruicao"]):
        return "lose"
    return "tie"


def liga_jogador(m):
    """Liga de troféus do membro com o ícone oficial que a própria API manda."""
    l = m.get("leagueTier") or m.get("league") or {}
    icones = l.get("iconUrls") or {}
    return {"nome": l.get("name"), "icone": icones.get("small") or icones.get("tiny")} if l else None


def tabela_cwl(liga, guerras):
    """Classificação do grupo: estrelas + 10 por vitória (regra da CWL), desempate pela destruição."""
    clas = {
        c["tag"]: {"nome": c["name"], "tag": c["tag"], "brasao": (c.get("badgeUrls") or {}).get("small"),
                   "estrelas": 0, "destruicao": 0.0, "vitorias": 0, "jogadas": 0}
        for c in liga.get("clans", [])
    }
    for w in guerras:
        if w.get("state") not in ("inWar", "warEnded"):
            continue
        a, b = w["clan"], w["opponent"]
        for x in (a, b):
            if x["tag"] in clas:
                c = clas[x["tag"]]
                c["estrelas"] += x.get("stars", 0)
                c["destruicao"] += x.get("destructionPercentage", 0) * w.get("teamSize", 0)
        if w["state"] == "warEnded":
            for x, y in ((a, b), (b, a)):
                if x["tag"] in clas:
                    clas[x["tag"]]["jogadas"] += 1
                    if (x.get("stars", 0), x.get("destructionPercentage", 0)) > (y.get("stars", 0), y.get("destructionPercentage", 0)):
                        clas[x["tag"]]["vitorias"] += 1
                        clas[x["tag"]]["estrelas"] += 10
    linhas = sorted(clas.values(), key=lambda c: (-c["estrelas"], -c["destruicao"]))
    for c in linhas:
        c["destruicao"] = round(c["destruicao"])
        c["nos"] = c["tag"] == TAG
    return linhas


def montar_perfil(p):
    """Detalhe do jogador (/players/). None quando a busca dele falhou."""
    if not p:
        return None
    return {
        "querGuerra": {"in": True, "out": False}.get(p.get("warPreference")),
        "estrelasGuerra": p.get("warStars", 0),
        "recordeTrofeus": p.get("bestTrophies", 0),
        # Pontos dos Jogos do Clã na vida toda: a API não dá os do mês, bonus.py faz a diferença.
        "pontosJogos": next((a["value"] for a in p.get("achievements", []) if a.get("name") == "Games Champion"), None),
        "herois": [
            {"nome": h["name"], "nivel": h.get("level"), "maximo": h.get("maxLevel")}
            for h in p.get("heroes", []) if h.get("village") == "home"
        ],
    }


def montar(clan, guerra, historico, liga, guerras_liga, raids, agora, perfis=None):
    """Junta tudo no dados.json. Função pura: é o que os testes exercitam."""
    perfis = perfis or {}
    membros = [
        {
            "nome": m["name"],
            "tag": m["tag"],
            "cv": m.get("townHallLevel"),
            "funcao": FUNCOES.get(m.get("role"), m.get("role")),
            "trofeus": m.get("trophies", 0),
            "doou": m.get("donations", 0),
            "recebeu": m.get("donationsReceived", 0),
            "xp": m.get("expLevel"),
            "liga": liga_jogador(m),
            "perfil": montar_perfil(perfis.get(m["tag"])),
        }
        for m in clan.get("memberList", [])
    ]

    g = montar_guerra(guerra, "normal")
    rodadas = []
    if liga:
        nossas = [w for w in guerras_liga if TAG in (w["clan"].get("tag"), w["opponent"].get("tag"))]
        cwl = [montar_guerra(w, "cwl") for w in nossas]
        for c in cwl:
            rodadas.append({
                "adversario": c["eles"]["nome"],
                "brasao": c["eles"].get("brasao"),
                "estado": c["estado"],
                "nossaDestruicao": c["nos"]["destruicao"],
                "destruicaoDeles": c["eles"]["destruicao"],
                "nossasEstrelas": c["nos"]["estrelas"],
                "estrelasDeles": c["eles"]["estrelas"],
                "resultado": resultado(c),
            })
        # Durante a CWL a guerra "normal" vem vazia: mostra a rodada em andamento.
        if g["estado"] == "notInWar" and cwl:
            ordem = {"inWar": 0, "preparation": 1, "warEnded": 2}
            vivas = [c for c in cwl if c["estado"] in ("inWar", "preparation")]
            g = min(vivas, key=lambda c: ordem[c["estado"]]) if vivas else cwl[-1]

    historico_site = [
        {
            "resultado": h.get("result"),
            "fim": tempo(h.get("endTime")),
            "tamanho": h.get("teamSize"),
            "adversario": h["opponent"].get("name"),
            "brasao": (h["opponent"].get("badgeUrls") or {}).get("small"),
            "nossasEstrelas": h["clan"].get("stars", 0),
            "estrelasDeles": h["opponent"].get("stars", 0),
            "nossaDestruicao": round(h["clan"].get("destructionPercentage", 0), 1),
            "destruicaoDeles": round(h["opponent"].get("destructionPercentage", 0), 1),
        }
        for h in (historico or {}).get("items", [])
        if h.get("opponent", {}).get("name")  # entradas da CWL vêm sem adversário
    ]

    raid = None
    itens = (raids or {}).get("items") or []
    if itens:
        r = itens[0]
        raid = {
            "estado": r.get("state"),
            "inicio": tempo(r.get("startTime")),
            "fim": tempo(r.get("endTime")),
            "ouro": r.get("capitalTotalLoot", 0),
            "raids": r.get("raidsCompleted", 0),
            "ataques": r.get("totalAttacks", 0),
            "participantes": sorted(
                (
                    {
                        "tag": p.get("tag"),
                        "nome": p["name"],
                        "ataques": p.get("attacks", 0),
                        "limite": p.get("attackLimit", 0) + p.get("bonusAttackLimit", 0),
                        "ouro": p.get("capitalResourcesLooted", 0),
                    }
                    for p in r.get("members", [])
                ),
                key=lambda p: -p["ouro"],
            ),
        }

    doador = max(membros, key=lambda m: m["doou"], default=None)
    mvp = None
    if g["estado"] in ("inWar", "warEnded"):
        pontos = [
            (sum(a["estrelas"] for a in j["ataques"]),
             sum(a["destruicao"] for a in j["ataques"]), j["nome"])
            for j in g["jogadores"] if j["ataques"]
        ]
        if pontos:
            e, d, n = max(pontos)
            mvp = {"nome": n, "estrelas": e, "destruicao": d}

    return {
        "atualizado": agora,
        "cla": {
            "nome": clan.get("name"),
            "tag": clan.get("tag"),
            "nivel": clan.get("clanLevel"),
            "liga": (clan.get("warLeague") or {}).get("name"),
            "descricao": clan.get("description", ""),
            "membros": clan.get("members", len(membros)),
            "vagas": max(0, MAX_MEMBROS - clan.get("members", len(membros))),
            "vitorias": clan.get("warWins", 0),
            "derrotas": clan.get("warLosses", 0),
            "empates": clan.get("warTies", 0),
            "sequencia": clan.get("warWinStreak", 0),
            "cvMinimo": clan.get("requiredTownhallLevel"),
            "trofeusMinimos": clan.get("requiredTrophies"),
            "brasao": (clan.get("badgeUrls") or {}).get("medium"),
            "local": (clan.get("location") or {}).get("name"),
            "capital": (clan.get("clanCapital") or {}).get("capitalHallLevel"),
        },
        "membros": sorted(membros, key=lambda m: -m["trofeus"]),
        "guerra": g,
        "historico": historico_site,
        "liga": liga and {
            "estado": liga.get("state"),
            "temporada": liga.get("season"),
            "clas": [c["name"] for c in liga.get("clans", [])],
            "rodadas": rodadas,
            "tabela": tabela_cwl(liga, guerras_liga),
        },
        "raid": raid,
        "raidsAnteriores": [
            {
                "inicio": tempo(r.get("startTime")),
                "fim": tempo(r.get("endTime")),
                "ouro": r.get("capitalTotalLoot", 0),
                "raids": r.get("raidsCompleted", 0),
                "ataques": r.get("totalAttacks", 0),
            }
            for r in itens[1:]
        ],
        "destaques": {
            "doador": doador and {"nome": doador["nome"], "doou": doador["doou"]},
            "mvp": mvp,
        },
    }


def buscar_perfis(clan, token):
    """Detalhe de cada membro, em paralelo. Um que falhe só fica sem perfil; não derruba o site."""
    def um(tag):
        try:
            return tag, buscar("/players/" + urllib.parse.quote(tag), token, espera=6)
        except (OSError, ValueError):  # rede, erro HTTP, tempo esgotado ou resposta inválida
            return tag, None

    with ThreadPoolExecutor(max_workers=10) as fila:
        return dict(fila.map(um, [m["tag"] for m in clan.get("memberList", [])]))


def guerra_atual(token):
    """A guerra que está valendo, sem buscar o resto do clã. Na CWL, a rodada em batalha vem antes da em preparação."""
    t = urllib.parse.quote(TAG)
    g = montar_guerra(buscar(f"/clans/{t}/currentwar", token), "normal")
    if g["estado"] != "notInWar":
        return g
    liga = buscar(f"/clans/{t}/currentwar/leaguegroup", token)
    achada = g
    for rodada in reversed((liga or {}).get("rounds", [])):
        for wt in rodada.get("warTags", []):
            w = None if wt == "#0" else buscar("/clanwarleagues/wars/" + urllib.parse.quote(wt), token)
            if w and TAG in (w["clan"].get("tag"), w["opponent"].get("tag")):
                atual = montar_guerra(w, "cwl")
                if atual["estado"] == "inWar" or achada["estado"] == "notInWar":
                    achada = atual
                break
        if achada["estado"] in ("inWar", "warEnded"):
            break
    return achada


def coletar(token):
    """Busca tudo na API e devolve o dicionário do site. Usado pelo GitHub Actions e pela função da Vercel (api/dados.py)."""
    t = urllib.parse.quote(TAG)
    clan = buscar(f"/clans/{t}", token)
    if not clan:
        raise RuntimeError("Clã não encontrado: " + TAG)
    # Em paralelo: na Liga são até 28 guerras, e uma por uma o visitante esperaria vários segundos.
    with ThreadPoolExecutor(max_workers=10) as fila:
        def juntas(caminhos):
            return list(fila.map(lambda c: buscar(c, token), caminhos))
        guerra, historico, liga, raids = juntas([
            f"/clans/{t}/currentwar", f"/clans/{t}/warlog?limit=50", f"/clans/{t}/currentwar/leaguegroup",
            f"/clans/{t}/capitalraidseasons?limit={SEMANAS_RAID}"])
        tags = [wt for r in (liga or {}).get("rounds", []) for wt in r.get("warTags", []) if wt != "#0"]
        # todas as guerras do grupo: a tabela precisa delas
        guerras_liga = [w for w in juntas("/clanwarleagues/wars/" + urllib.parse.quote(wt) for wt in tags) if w]
    perfis = buscar_perfis(clan, token)
    agora = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    dados = montar(clan, guerra, historico, liga, guerras_liga, raids, agora, perfis)
    guerras = [montar_guerra(guerra, "normal")] + [
        montar_guerra(w, "cwl") for w in guerras_liga if TAG in (w["clan"].get("tag"), w["opponent"].get("tag"))]
    try:
        registros, raids_guardados = mes.guardar(guerras, dados["raid"], agora)
    except (OSError, ValueError, banco.Erro) as e:  # o banco nunca pode derrubar o site
        logging.warning("histórico do mês indisponível: %s", e)
        registros, raids_guardados = None, None
    try:
        pontos.guardar(guerras[0], agora)
        lidas = pontos.ler(agora)
        dados["pontos"], por_guerra = pontos.montar(dados["membros"], lidas), pontos.por_guerra(lidas)
    except (OSError, ValueError, banco.Erro) as e:
        logging.warning("pontos da guerra indisponíveis: %s", e)
        dados["pontos"], por_guerra = None, None
    mes.completar(dados, registros, raids_guardados, agora, por_guerra or {})
    try:
        if por_guerra is not None:  # sem os pontos das guerras a conta sairia errada: não congela o mês assim
            mes.arquivar(dados["ranking"], agora)
    except (OSError, ValueError, banco.Erro) as e:
        logging.warning("ranking dos meses anteriores indisponível: %s", e)
    cwl = {g["id"]: bonus.registro(g, resultado(g) == "win") for g in guerras[1:] if g["estado"] in ("inWar", "warEnded")}
    try:
        dados["bonus"] = bonus.montar(dados["membros"], dados["cla"]["liga"], liga, cwl, agora)
    except (OSError, ValueError, banco.Erro) as e:
        logging.warning("bônus da Liga indisponível: %s", e)
        dados["bonus"] = None
    return dados


def main():
    token = os.environ.get("COC_TOKEN")
    if not token:
        sys.exit("Falta a variável COC_TOKEN.")
    try:
        dados = coletar(token)
    except RuntimeError as e:
        sys.exit(str(e))
    # Grava num temporário e troca: se algo falhar, o dados.json antigo fica intacto.
    tmp = SAIDA.with_suffix(".tmp")
    tmp.write_text(json.dumps(dados, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(SAIDA)
    print(f"ok: {len(dados['membros'])} membros, guerra {dados['guerra']['estado']}")


if __name__ == "__main__":
    main()
