"""Histórico que a API do jogo não guarda: guerras e Raids por jogador, ranking do mês e conquistas.

guardar() fala com o banco; o resto é função pura (é o que os testes exercitam).
"""
import json
from datetime import datetime, timedelta

import banco

# Regras das conquistas. Mudou aqui, muda no site.
DOACAO = 1000        # tropas doadas na temporada
VETERANO = 1000      # estrelas de guerra na carreira
LENDA = 2000
TRES_ESTRELAS = 5    # ataques de 3 estrelas no mês
SEGUIDAS = 3         # guerras ou Raids seguidos
# Ranking: valor do ataque quando não dá para saber alvo e hora (Liga e guerra antiga). Igual a pontos.py.
VALOR = {3: 3, 2: 1}
FALTA = -3
MESES_COMPLETOS = 12 # meses antigos com a lista inteira; antes disso vai só o pódio
RAIDS_CONTA = 6      # quantos Raids entram na participação


def mes_de(iso):
    """Mês no horário de Brasília: guerra que acaba 01/01 às 00h30 UTC ainda é de dezembro."""
    return (datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ") - timedelta(hours=3)).strftime("%Y-%m")


def mes_anterior(mes):
    return (datetime.strptime(mes + "-01", "%Y-%m-%d") - timedelta(days=1)).strftime("%Y-%m")


def registro(g):
    return {
        "id": g["id"], "fim": g["fim"], "tipo": g["tipo"], "porMembro": g["ataquesPorMembro"],
        # Só a guerra encerrada prova que alguém deixou de atacar.
        "final": g["estado"] == "warEnded",
        "jogadores": {j["tag"]: [[a["estrelas"], a["destruicao"], a["espelho"]] for a in j["ataques"]] for j in g["jogadores"]},
    }


def guardar(guerras, raid, agora):
    """Guarda a foto atual e devolve (registros de guerra, Raids). (None, None) sem banco."""
    if not banco.ativo():
        return None, None
    cmds = [["HSET", "guerras:" + mes_de(g["fim"]), g["id"], json.dumps(registro(g))]
            for g in guerras if g["estado"] in ("inWar", "warEnded")]
    if raid and raid["estado"] == "ended" and raid["participantes"]:
        foto = {p["tag"]: [p["ataques"], p["ouro"]] for p in raid["participantes"]}
        cmds.append(["HSET", "raids", raid["inicio"], json.dumps(foto)])
    atual = mes_de(agora)
    lidos = banco.comandos(*cmds, ["HGETALL", "guerras:" + mes_anterior(atual)], ["HGETALL", "guerras:" + atual],
                           ["HGETALL", "raids"])[-3:]
    registros = [json.loads(v) for r in lidos[:2] for v in banco.pares(r).values()]
    return registros, {k: json.loads(v) for k, v in banco.pares(lidos[2]).items()}


def ranking(membros, registros, mes, por_guerra):
    """Pontos das guerras já terminadas do mês, na mesma régua: pelas regras de pontos.py quando a guerra
    foi acompanhada, senão só pelo resultado. Cada ataque conta uma vez."""
    do_mes = [r for r in registros if mes_de(r["fim"]) == mes]
    linhas = []
    for m in membros:
        jogos = [(r, r["jogadores"][m["tag"]]) for r in do_mes if m["tag"] in r["jogadores"]]
        if not jogos:
            continue
        ataques = [a for _, lista in jogos for a in lista]
        finais = [(r, lista) for r, lista in jogos if r["final"]]
        linhas.append({
            "tag": m["tag"], "nome": m["nome"], "cv": m["cv"], "guerras": len(jogos),
            "pontos": sum(por_guerra[r["id"]].get(m["tag"], 0) if r["id"] in por_guerra else
                          sum(VALOR.get(a[0], 0) for a in lista) + (FALTA * (r["porMembro"] - len(lista)) if r["final"] else 0)
                          for r, lista in jogos),
            "estrelas": sum(a[0] for a in ataques),
            "tres": sum(a[0] == 3 for a in ataques),
            "media": round(sum(a[0] for a in ataques) / len(ataques), 2) if ataques else 0,
            "destruicao": round(sum(a[1] for a in ataques) / len(ataques)) if ataques else 0,
            "usados": sum(len(lista) for _, lista in finais),
            "possiveis": sum(r["porMembro"] for r, _ in finais),
        })
    linhas.sort(key=lambda x: (-x["pontos"], -x["estrelas"], -x["media"], -x["destruicao"]))
    return {"mes": mes, "guerras": len(do_mes), "jogadores": linhas}


def arquivar(rank, agora):
    """Guarda para sempre o resultado do mês que fechou e devolve todos os meses guardados.
    Nos dois primeiros dias ainda corrige (a última guerra pode ter acabado na virada); depois fica congelado,
    mesmo que alguém saia do clã."""
    if not rank or not banco.ativo():
        return
    cmds = [["HSET" if int(agora[8:10]) <= 2 else "HSETNX", "ranking-final", r["mes"], json.dumps(r)] for r in rank["historico"]]
    guardados = banco.pares(banco.comandos(*cmds, ["HGETALL", "ranking-final"])[-1])
    meses = [json.loads(guardados[m]) for m in sorted(guardados, reverse=True)]
    rank["historico"] = meses[:MESES_COMPLETOS] + [r | {"jogadores": r["jogadores"][:3]} for r in meses[MESES_COMPLETOS:]]


def seguidas(tag, registros, vale):
    """True se nas últimas SEGUIDAS guerras em que o jogador entrou a regra valeu em todas."""
    ultimas = [(r, r["jogadores"][tag]) for r in sorted(registros, key=lambda r: r["fim"], reverse=True)
               if tag in r["jogadores"]][:SEGUIDAS]
    return len(ultimas) == SEGUIDAS and all(vale(r, a) for r, a in ultimas)


def conquistas(dados, registros, raids, rank):
    membros, g = dados["membros"], dados["guerra"]
    tags = {m["tag"] for m in membros}
    com_banco = registros is not None
    finais = [r for r in registros or [] if r["final"]]
    normais = [r for r in finais if r["tipo"] == "normal"]
    recentes = sorted(raids or {}, reverse=True)[:SEGUIDAS]
    participantes = (dados["raid"] or {}).get("participantes", [])

    def item(nome, regra, icone, quem, historico=False):
        return {"nome": nome, "regra": regra, "icone": icone, "quem": sorted(set(quem) & tags),
                "historico": historico, "ativa": com_banco or not historico}

    return [
        item("Mão aberta", f"Doou {DOACAO} tropas ou mais na temporada", "batalha",
             [m["tag"] for m in membros if m["doou"] >= DOACAO]),
        item("Veterano de guerra", f"{VETERANO} estrelas de guerra na carreira", "trofeu",
             [m["tag"] for m in membros if (m["perfil"] or {}).get("estrelasGuerra", 0) >= VETERANO]),
        item("Lenda da tribo", f"{LENDA} estrelas de guerra na carreira", "taca",
             [m["tag"] for m in membros if (m["perfil"] or {}).get("estrelasGuerra", 0) >= LENDA]),
        item("Guerra perfeita", "Todos os ataques da guerra com 3 estrelas", "estrela",
             [j["tag"] for j in g.get("jogadores", [])
              if len(j["ataques"]) == g["ataquesPorMembro"] and all(a["estrelas"] == 3 for a in j["ataques"])]),
        item("Raid completo", "Usou todos os ataques do último Raid", "raid",
             [p["tag"] for p in participantes if p["limite"] and p["ataques"] >= p["limite"]]),
        item("Sempre presente", f"{SEGUIDAS} guerras seguidas sem deixar ataque", "guerra",
             [t for t in tags if seguidas(t, finais, lambda r, a: len(a) >= r["porMembro"])], True),
        item("Fiel ao espelho", f"{SEGUIDAS} guerras seguidas com o 1º ataque no espelho", "guerra",
             [t for t in tags if seguidas(t, normais, lambda r, a: bool(a) and a[0][2] is True)], True),
        item("Trituradora", f"{TRES_ESTRELAS} ataques de 3 estrelas no mês", "estrela",
             [x["tag"] for x in rank["jogadores"] if x["tres"] >= TRES_ESTRELAS] if rank else [], True),
        item("Firme no Raid", f"Atacou em {SEGUIDAS} Raids seguidos", "raid",
             [t for t in tags if len(recentes) == SEGUIDAS and all(raids[r].get(t, [0])[0] for r in recentes)], True),
    ]


def participacao(membros, raids):
    """Em quantos dos Raids guardados cada membro atacou."""
    usados = [raids[k] for k in sorted(raids, reverse=True)[:RAIDS_CONTA]]
    linhas = []
    for m in membros:
        meus = [r[m["tag"]] for r in usados if r.get(m["tag"], [0])[0]]
        linhas.append({"tag": m["tag"], "nome": m["nome"], "cv": m["cv"], "raids": len(meus), "ouro": sum(x[1] for x in meus)})
    return {"total": len(usados), "membros": sorted(linhas, key=lambda x: (-x["raids"], -x["ouro"]))}


def completar(dados, registros, raids, agora, por_guerra=()):
    """Junta ranking, conquistas e participação aos dados do site."""
    passados = [r for r in registros or [] if r["final"] or r["fim"] <= agora]
    rank = None if registros is None else ranking(dados["membros"], passados, mes_de(agora), por_guerra)
    if rank:  # meses fechados, do mais novo para o mais antigo; arquivar() troca pelos que estão no banco
        antes = ranking(dados["membros"], passados, mes_anterior(mes_de(agora)), por_guerra)
        rank["historico"] = [antes] if antes["jogadores"] else []
    dados["ranking"] = rank
    dados["conquistas"] = conquistas(dados, None if registros is None else passados, raids, rank)
    dados["participacaoRaids"] = participacao(dados["membros"], raids) if raids else None
    return dados
