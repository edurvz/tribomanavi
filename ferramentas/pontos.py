"""Pontos da guerra normal: quem atacou no alvo certo e na hora certa, pelas regras de guerra.html.

O jogo não informa a hora do ataque, só a ordem. Por isso guardar() anota no banco qual era o último ataque
antes e depois da marca de 12 horas: a ordem de cada ataque diz de que lado da marca ele caiu.
Quem garante uma anotação perto da marca é a visita automática a api/marca.py.
Mudou um ponto aqui? Mude também a tabela de regras em guerra.html.
"""
import json
from datetime import datetime, timedelta

import banco
from mes import mes_anterior, mes_de

# Cada ataque cai em uma linha só: alvo, hora e estrelas juntos. Com 1 estrela ou nenhuma, não pontua.
PONTOS = {
    "Espelho antes das 12 horas finais, 3 estrelas": 4,
    "Espelho antes das 12 horas finais, 2 estrelas": 3,
    "Cobertura antes das 12 horas finais, 3 estrelas": 3,
    "Cobertura antes das 12 horas finais, 2 estrelas": 1,
    "Alvo livre nas 12 horas finais, 3 estrelas": 3,
    "Alvo livre nas 12 horas finais, 2 estrelas": 1,
    "Alvo livre nas 12 horas finais, 3ª estrela em vila que já tinha 2": 1,
    "Horário não confirmado, 3 estrelas": 3,
    "Horário não confirmado, 2 estrelas": 1,
    "Horário não confirmado, 3ª estrela em vila que já tinha 2": 1,
    "Alvo errado antes das 12 horas finais": -2,
    "Ataque não usado": -3,
}
LIVRE = 12   # horas finais em que o alvo é livre
FOLGA = 3    # minutos: a API do jogo mostra o ataque com um pequeno atraso


def marca(g, minutos=0):
    fim = datetime.strptime(g["fim"], "%Y-%m-%dT%H:%M:%SZ")
    return (fim - timedelta(hours=LIVRE) + timedelta(minutes=minutos)).strftime("%Y-%m-%dT%H:%M:%SZ")


def registro(g):
    """Guerra no formato do site -> só o que a pontuação usa."""
    return {
        "fim": g["fim"], "final": g["estado"] == "warEnded", "porMembro": g["ataquesPorMembro"],
        "jogadores": {j["tag"]: {"posicao": j["posicao"], "ataques": [
            {"ordem": a["ordem"], "alvo": a["alvo"]["posicao"], "estrelas": a["estrelas"], "destruicao": a["destruicao"]}
            for a in j["ataques"] if a["alvo"]]} for j in g["jogadores"]},
    }


def guardar(g, agora):
    """Anota a guerra normal em andamento ou encerrada. Amistosa curta, sem as 12 horas de regra, fica fora."""
    if not banco.ativo() or g["estado"] not in ("inWar", "warEnded") or g["tipo"] != "normal" or marca(g) <= g["inicio"]:
        return
    r, chave = registro(g), "pontos:" + mes_de(g["fim"])
    ultimo = max((a["ordem"] for j in r["jogadores"].values() for a in j["ataques"]), default=0)
    cmds = [["HSET", chave, "g:" + g["id"], json.dumps(r)]]
    if agora <= marca(g):
        cmds.append(["HSET", chave, "antes:" + g["id"], ultimo])
    elif agora >= marca(g, FOLGA):
        cmds.append(["HSETNX", chave, "depois:" + g["id"], ultimo])
    banco.comandos(*cmds)


def regras_da_guerra(g, antes, depois):
    """tag -> nomes das regras que valeram. antes/depois: ordem do último ataque visto de cada lado da marca."""
    saida = {tag: [] for tag in g["jogadores"]}
    melhor = {}  # base -> melhor resultado nosso até aqui
    em_ordem = sorted(((a["ordem"], tag, i, a) for tag, j in g["jogadores"].items() for i, a in enumerate(j["ataques"])),
                      key=lambda x: x[0])
    for ordem, tag, i, a in em_ordem:
        alvo, espelho, r = a["alvo"], g["jogadores"][tag]["posicao"], saida[tag]
        tipo = None
        if melhor.get(alvo) == 3:
            pass  # vila já fechada: não ganha nem perde, em qualquer horário
        elif depois is not None and ordem > depois:
            tipo = "Alvo livre nas 12 horas finais"
        elif ordem > antes:
            tipo = "Horário não confirmado"
        elif i == 0 and alvo == espelho:
            tipo = "Espelho antes das 12 horas finais"
        # Espelho fechado por outro: o 1º ataque vira cobertura, sem culpa do jogador.
        elif alvo == espelho or (melhor.get(espelho) == 3 if i == 0 else alvo in melhor):
            tipo = "Cobertura antes das 12 horas finais"
        else:
            r.append("Alvo errado antes das 12 horas finais")
        if tipo and a["estrelas"] >= 2:
            so_a_terceira = ordem > antes and a["estrelas"] == 3 and melhor.get(alvo) == 2
            r.append(f'{tipo}, ' + ("3ª estrela em vila que já tinha 2" if so_a_terceira else f'{a["estrelas"]} estrelas'))
        melhor[alvo] = max(melhor.get(alvo, 0), a["estrelas"])
    if g["final"]:
        for tag, j in g["jogadores"].items():
            saida[tag] += ["Ataque não usado"] * (g["porMembro"] - len(j["ataques"]))
    return saida


def calcular(membros, mes, guerras):
    """guerras: lista de (registro, antes, depois). Só entra quem foi escalado e continua no clã."""
    contas = [(g, regras_da_guerra(g, antes, depois)) for g, antes, depois in guerras]
    linhas = []
    for m in membros:
        jogos = [(g["jogadores"][m["tag"]], regras[m["tag"]]) for g, regras in contas if m["tag"] in regras]
        if not jogos:
            continue
        nomes = [r for _, regras in jogos for r in regras]
        ataques = [a for j, _ in jogos for a in j["ataques"]]
        extrato = [{"regra": r, "vezes": nomes.count(r), "pontos": p * nomes.count(r)} for r, p in PONTOS.items() if r in nomes]
        linhas.append({
            "tag": m["tag"], "nome": m["nome"], "cv": m["cv"], "guerras": len(jogos),
            "estrelas": sum(a["estrelas"] for a in ataques), "destruicao": sum(a["destruicao"] for a in ataques),
            "pontos": sum(x["pontos"] for x in extrato), "extrato": extrato,
        })
    linhas.sort(key=lambda x: (-x["pontos"], -x["estrelas"], -x["destruicao"], x["nome"].lower()))
    return {"mes": mes, "guerras": len(guerras), "parcial": any(not g["final"] for g, _, _ in guerras), "jogadores": linhas}


def abrir(lido):
    """Hash pontos:<mês> do banco -> {id: guerra guardada}."""
    h, saida = banco.pares(lido), {}
    for k, v in h.items():
        if k.startswith("g:"):
            depois = h.get("depois:" + k[2:])
            saida[k[2:]] = (json.loads(v), int(h.get("antes:" + k[2:], 0)), None if depois is None else int(depois))
    return saida


def ler(agora):
    """{mês: {id: guerra guardada}}, do mês atual e depois do anterior. Vazio sem banco."""
    if not banco.ativo():
        return {}
    meses = [mes_de(agora), mes_anterior(mes_de(agora))]
    return {mes: abrir(lido) for mes, lido in zip(meses, banco.comandos(*[["HGETALL", "pontos:" + m] for m in meses]))}


def montar(membros, lidas):
    """Pontos do mês; enquanto ele não tem guerra, continua o anterior. None sem banco ou sem guerra."""
    return next((calcular(membros, mes, list(guerras.values())) for mes, guerras in lidas.items() if guerras), None)


def por_guerra(lidas):
    """{id: {tag: pontos}} de cada guerra guardada, para o ranking do mês."""
    return {id_: {tag: sum(PONTOS[r] for r in nomes) for tag, nomes in regras_da_guerra(*guerra).items()}
            for guerras in lidas.values() for id_, guerra in guerras.items()}
