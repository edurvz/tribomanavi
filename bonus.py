"""Pontos do bônus da Liga de Guerra (CWL): quem leva as medalhas, só com o que a API do jogo informa.

guardar() fala com o banco (a API esquece a Liga dias depois do fim); o resto é função pura.
Mudou um ponto aqui? Mude também a tabela de regras em liga.html.
"""
import json

import banco
from mes import mes_anterior, mes_de

PONTOS = {
    "3 estrelas no espelho com CV superior": 5,
    "3 estrelas em CV superior fora do espelho": 4,
    "3 estrelas em CV igual": 4,
    "3 estrelas em CV inferior": 2,
    "2 estrelas em CV superior": 4,
    "2 estrelas em CV igual": 2,
    "CV acima do espelho sem fechar 3 estrelas": -2,
    "Ataque perdido": -5,
    "Defesa perfeita: 3 estrelas pretas": 6,
    "Ótima defesa: 2 estrelas pretas": 4,
    "Boa defesa: 1 estrela preta": 2,
    "Não perdeu nenhum ataque na Liga": 3,
    "Cada 100 tropas doadas durante a Liga": 1,
}
DEFESA = ["Defesa perfeita: 3 estrelas pretas", "Ótima defesa: 2 estrelas pretas", "Boa defesa: 1 estrela preta"]
MAX_DOACAO = 7  # teto de pontos por doação

# Bônus fixos de cada liga em 15x15 (em 30x30 dobra). Cada guerra vencida dá mais um.
FIXOS = {"Bronze": 1, "Silver": 1, "Gold": 2, "Crystal": 2, "Master": 3, "Champion": 4, "Titan": 5, "Legend": 6}


def registro(g, venceu):
    """Guerra da CWL no formato do site -> só o que a pontuação usa."""
    bases = {b["posicao"]: b for b in g["bases"]}
    atacados = {a["alvo"]["posicao"] for b in g["bases"] for a in b["ataques"] if a["alvo"]}
    jogadores = {}
    for j in g["jogadores"]:
        a = j["ataques"][0] if j["ataques"] else None
        alvo = a and a["alvo"] and a["alvo"]["posicao"]
        jogadores[j["tag"]] = {
            "nome": j["nome"], "cv": j["cv"], "cvEspelho": (bases.get(j["posicao"]) or {}).get("cv"),
            "ataque": a and {"estrelas": a["estrelas"], "destruicao": a["destruicao"],
                             "cv": (bases.get(alvo) or {}).get("cv"), "espelho": alvo == j["posicao"]},
            # None = a vila não foi atacada: sem ataque não há defesa para pontuar.
            "sofreu": j["sofreu"] if j["posicao"] in atacados else None,
        }
    return {"fim": g["fim"], "final": g["estado"] == "warEnded", "venceu": venceu, "tamanho": g["tamanho"], "jogadores": jogadores}


def regras_da_guerra(j, final):
    """Nomes das regras que valeram para o jogador nesta guerra."""
    r, a = [], j["ataque"]
    if a and a["cv"] and j["cv"]:
        dif = a["cv"] - j["cv"]
        if a["estrelas"] == 3:
            r.append("3 estrelas em CV inferior" if dif < 0 else "3 estrelas em CV igual" if dif == 0
                     else "3 estrelas no espelho com CV superior" if a["espelho"] else "3 estrelas em CV superior fora do espelho")
        elif a["estrelas"] == 2 and dif >= 0:
            r.append("2 estrelas em CV superior" if dif else "2 estrelas em CV igual")
        if a["estrelas"] < 3 and j["cvEspelho"] and a["cv"] > j["cvEspelho"]:
            r.append("CV acima do espelho sem fechar 3 estrelas")
    # Falta e defesa só valem com a guerra encerrada: até lá tudo pode mudar.
    if final and not a:
        r.append("Ataque perdido")
    if final and j["sofreu"] is not None and j["sofreu"] < 3:
        r.append(DEFESA[j["sofreu"]])
    return r


def doado(fotos):
    """tag -> tropas doadas entre a primeira e a última foto. O contador do jogo zera na virada da temporada."""
    total = {}
    for antes, depois in zip(fotos, fotos[1:]):
        for tag, agora in depois.items():
            base = antes.get(tag, agora)  # entrou no clã no meio: conta a partir daqui
            total[tag] = total.get(tag, 0) + (agora - base if agora >= base else agora)
    return total


def vagas(nome_liga, guerras):
    """Quantos bônus o clã tem para dar. None se a liga for desconhecida."""
    fixos = FIXOS.get((nome_liga or "").split(" ")[0])
    if fixos is None:
        return None
    return fixos * (2 if any(g["tamanho"] == 30 for g in guerras) else 1) + sum(bool(g["venceu"]) for g in guerras)


def calcular(membros, temporada, nome_liga, guerras, fotos, encerrada):
    """Classificação do bônus. Só entra quem foi escalado e continua no clã."""
    if not guerras:
        return None
    doacoes, linhas = doado(fotos), []
    for m in membros:
        jogos = [(g, g["jogadores"][m["tag"]]) for g in guerras if m["tag"] in g["jogadores"]]
        if not jogos:
            continue
        vezes = {}
        for g, j in jogos:
            for regra in regras_da_guerra(j, g["final"]):
                vezes[regra] = vezes.get(regra, 0) + 1
        if encerrada and all(j["ataque"] for _, j in jogos):
            vezes["Não perdeu nenhum ataque na Liga"] = 1
        centenas = min(MAX_DOACAO, doacoes.get(m["tag"], 0) // 100)
        if centenas:
            vezes["Cada 100 tropas doadas durante a Liga"] = centenas
        extrato = [{"regra": r, "vezes": vezes[r], "pontos": p * vezes[r]} for r, p in PONTOS.items() if r in vezes]
        ataques = [j["ataque"] for _, j in jogos if j["ataque"]]
        linhas.append({
            "tag": m["tag"], "nome": m["nome"], "cv": m["cv"], "guerras": len(jogos),
            "estrelas": sum(a["estrelas"] for a in ataques), "destruicao": sum(a["destruicao"] for a in ataques),
            "pontos": sum(x["pontos"] for x in extrato), "extrato": extrato,
        })
    linhas.sort(key=lambda x: (-x["pontos"], -x["estrelas"], -x["destruicao"], x["nome"].lower()))
    n = vagas(nome_liga, guerras)
    for i, x in enumerate(linhas):
        x["ganha"] = n is not None and i < n and x["pontos"] > 0
    return {"temporada": temporada, "encerrada": encerrada, "vagas": n,
            "vitorias": sum(bool(g["venceu"]) for g in guerras), "jogadores": linhas}


def acabou(liga, guerras):
    """guerras = as nossas. '#0' é rodada que o jogo ainda não sorteou."""
    rodadas = (liga or {}).get("rounds", [])
    sorteadas = rodadas and all("#0" not in r.get("warTags", []) for r in rodadas)
    return not liga or liga.get("state") == "ended" or bool(
        sorteadas and len(guerras) >= len(rodadas) and all(g["final"] for g in guerras))


def montar(membros, nome_liga, liga, registros, agora):
    """registros: id -> registro() das nossas guerras vindas da API agora. Junta com o que já estava guardado."""
    temporada = (liga or {}).get("season")
    if not banco.ativo():
        return calcular(membros, temporada, nome_liga, list(registros.values()), [], acabou(liga, list(registros.values())))
    cmds = []
    if temporada:
        chave = "cwl:" + temporada
        cmds = [["HSET", chave, "g:" + i, json.dumps(r)] for i, r in registros.items()]
        if not acabou(liga, list(registros.values())):
            # A liga do clã muda quando a CWL termina; a que vale para o bônus é a do começo.
            foto = json.dumps({m["tag"]: m["doou"] for m in membros})
            cmds += [["HSETNX", chave, "liga", nome_liga or ""], ["HSETNX", chave, "d:0", foto], ["HSET", chave, "d:" + agora[:10], foto]]
    atual = mes_de(agora)
    meses = [temporada] if temporada else [atual, mes_anterior(atual)]
    lidos = banco.comandos(*cmds, *[["HGETALL", "cwl:" + t] for t in meses])[-len(meses):]
    for t, r in zip(meses, lidos):
        h = banco.pares(r)
        guerras = [json.loads(v) for k, v in h.items() if k.startswith("g:")]
        if guerras:
            fotos = [json.loads(h[k]) for k in sorted(h) if k.startswith("d:")]
            return calcular(membros, t, h.get("liga") or nome_liga, guerras, fotos, acabou(liga, guerras))
    return None
