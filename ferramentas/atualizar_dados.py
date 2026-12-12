"""Busca os dados do clã na API do Clash of Clans e grava dados.json.

Roda no GitHub Actions (ver .github/workflows/dados.yml) e na função da Vercel api/dados.py,
que busca os dados ao vivo quando alguém abre o site.
Só biblioteca padrão. Precisa da variável COC_TOKEN (chave da API).
Passa pelo proxy da RoyaleAPI porque a chave fica presa a um IP fixo:
na chave, cadastre o IP 45.79.218.79.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

TAG = "#2R2RV022J"
BASE = os.environ.get("COC_API_BASE", "https://cocproxy.royaleapi.dev/v1")
SAIDA = Path(__file__).resolve().parent.parent / "dados.json"

FUNCOES = {"leader": "Líder", "coLeader": "Colíder", "admin": "Ancião", "member": "Membro"}


def tempo(s):
    """'20261212T120000.000Z' -> '2026-12-12T12:00:00Z' (o JS entende esse)."""
    if not s:
        return None
    d = datetime.strptime(s, "%Y%m%dT%H%M%S.%fZ")
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def buscar(caminho, token):
    """GET na API. Devolve None em 404 (ex.: clã fora da CWL)."""
    req = urllib.request.Request(
        BASE + caminho,
        headers={"Authorization": "Bearer " + token, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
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
    jogadores = sorted(
        (
            {
                "nome": m["name"],
                "cv": m.get("townhallLevel"),
                "posicao": m.get("mapPosition"),
                "ataques": [
                    {"estrelas": a["stars"], "destruicao": a["destructionPercentage"]}
                    for a in m.get("attacks", [])
                ],
            }
            for m in nos.get("members", [])
        ),
        key=lambda j: j["posicao"] or 0,
    )
    faltam = []
    if w["state"] in ("inWar", "warEnded"):
        faltam = [j["nome"] for j in jogadores if len(j["ataques"]) < por_membro]
    return {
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
        "bases": sorted(
            (
                {
                    "nome": m["name"],
                    "cv": m.get("townhallLevel"),
                    "posicao": m.get("mapPosition"),
                    "estrelas": (m.get("bestOpponentAttack") or {}).get("stars", 0),
                    "destruicao": (m.get("bestOpponentAttack") or {}).get("destructionPercentage", 0),
                }
                for m in eles.get("members", [])
            ),
            key=lambda b: b["posicao"] or 0,
        ),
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


def montar(clan, guerra, historico, liga, guerras_liga, raids, agora):
    """Junta tudo no dados.json. Função pura: é o que os testes exercitam."""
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
        "destaques": {
            "doador": doador and {"nome": doador["nome"], "doou": doador["doou"]},
            "mvp": mvp,
        },
    }


def coletar(token):
    """Busca tudo na API e devolve o dicionário do site. Usado pelo GitHub Actions e pela função da Vercel (api/dados.py)."""
    t = urllib.parse.quote(TAG)
    clan = buscar(f"/clans/{t}", token)
    if not clan:
        raise RuntimeError("Clã não encontrado: " + TAG)
    guerra = buscar(f"/clans/{t}/currentwar", token)
    historico = buscar(f"/clans/{t}/warlog?limit=50", token)
    liga = buscar(f"/clans/{t}/currentwar/leaguegroup", token)
    guerras_liga = []
    if liga:
        for rodada in liga.get("rounds", []):
            for wt in rodada.get("warTags", []):
                if wt == "#0":
                    continue
                w = buscar("/clanwarleagues/wars/" + urllib.parse.quote(wt), token)
                if w:
                    guerras_liga.append(w)  # todas as guerras do grupo: a tabela precisa delas
    raids = buscar(f"/clans/{t}/capitalraidseasons?limit=1", token)
    agora = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return montar(clan, guerra, historico, liga, guerras_liga, raids, agora)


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
