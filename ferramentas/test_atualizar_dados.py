"""Testes do montar(). Rodar: python ferramentas/test_atualizar_dados.py
Com --exemplo grava ferramentas/exemplo.json (dados falsos para ver o site: index.html?exemplo).
"""
import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import atualizar_dados as A
import bonus
import mes
import pontos

TAG = A.TAG


def api_tempo(d):
    return d.strftime("%Y%m%dT%H%M%S.000Z")


AGORA = datetime.now(timezone.utc).replace(microsecond=0)


def membro_api(i, role="member"):
    return {"tag": f"#P{i}", "name": f"Jogador {i}", "role": role, "expLevel": 100 + i,
            "townHallLevel": 12 + i % 6, "trophies": 3000 + i * 50,
            "donations": i * 40, "donationsReceived": i * 10,
            "league": {"name": "Gold League I", "iconUrls": {"small": "https://exemplo/liga.png"}}}


CLAN = {
    "tag": TAG, "name": "Tribo Manavi (exemplo)", "clanLevel": 15, "members": 10,
    "warLeague": {"name": "Cristal I"}, "warWins": 120, "warLosses": 30, "warTies": 4,
    "warWinStreak": 5, "requiredTownhallLevel": 12, "requiredTrophies": 2500,
    "description": "Descrição de exemplo.", "location": {"name": "Brazil"},
    "clanCapital": {"capitalHallLevel": 8},
    "memberList": [membro_api(1, "leader"), membro_api(2, "coLeader")]
                  + [membro_api(i) for i in range(3, 11)],
}


def guerra_api(state, nos_primeiro=True, eles="Clã Rival"):
    nos = {"tag": TAG, "name": "Tribo Manavi", "stars": 14, "destructionPercentage": 71.25,
           "attacks": 7, "members": [
               {"tag": f"#P{i}", "name": f"Jogador {i}", "townhallLevel": 15, "mapPosition": i,
                # Só o jogador 5 sai do espelho: ataca a base 4.
                "attacks": [{"stars": 3 if i < 4 else 2, "destructionPercentage": 100 if i < 4 else 80,
                             "order": i, "defenderTag": f"#E{4 if i == 5 else i}"}]
                if i < 8 else []}
               for i in range(1, 11)]}
    rival = {"tag": "#R" + eles[:2].upper().strip(), "name": eles, "stars": 12, "destructionPercentage": 65.0,
             "attacks": 8, "members": [
                 {"tag": f"#E{i}", "name": f"Inimigo {i}", "townhallLevel": 15, "mapPosition": i,
                  **({"bestOpponentAttack": {"stars": 3 if i < 4 else 2, "destructionPercentage": 100 if i < 4 else 80}} if i < 8 else {})}
                 for i in range(1, 11)]}
    return {"state": state, "teamSize": 10, "attacksPerMember": 2,
            "preparationStartTime": api_tempo(AGORA - timedelta(hours=30)),
            "startTime": api_tempo(AGORA - timedelta(hours=7)),
            "endTime": api_tempo(AGORA + timedelta(hours=17)),
            "clan": nos if nos_primeiro else rival,
            "opponent": rival if nos_primeiro else nos}


HISTORICO = {"items": [
    {"result": "win", "endTime": api_tempo(AGORA - timedelta(days=2)), "teamSize": 15,
     "clan": {"stars": 40, "destructionPercentage": 90.1},
     "opponent": {"name": "Outro Clã", "stars": 35, "destructionPercentage": 80.0}},
    {"result": None, "endTime": api_tempo(AGORA - timedelta(days=9)), "teamSize": 15,
     "clan": {"stars": 30}, "opponent": {}},  # entrada de CWL: deve sumir
]}

RAIDS = {"items": [{"state": "ended", "startTime": api_tempo(AGORA - timedelta(days=5)),
                    "endTime": api_tempo(AGORA - timedelta(days=2)), "capitalTotalLoot": 250000,
                    "raidsCompleted": 4, "totalAttacks": 30,
                    "members": [{"tag": "#P1", "name": "Jogador 1", "attacks": 5, "attackLimit": 5,
                                 "bonusAttackLimit": 1, "capitalResourcesLooted": 20000},
                                {"tag": "#P2", "name": "Jogador 2", "attacks": 6, "attackLimit": 5,
                                 "bonusAttackLimit": 1, "capitalResourcesLooted": 30000}]}]}
for semana, quem in ((1, (1, 2, 3)), (2, (2, 99))):  # 99 já saiu do clã
    RAIDS["items"].append({
        "state": "ended", "startTime": api_tempo(AGORA - timedelta(days=5 + 7 * semana)),
        "endTime": api_tempo(AGORA - timedelta(days=2 + 7 * semana)), "capitalTotalLoot": 200000 - semana * 10000,
        "raidsCompleted": 3, "totalAttacks": 6 * len(quem),
        "members": [{"tag": f"#P{i}", "name": f"Jogador {i}", "attacks": 6, "attackLimit": 5,
                     "bonusAttackLimit": 1, "capitalResourcesLooted": 10000} for i in quem]})

PERFIS = {f"#P{i}": {"warPreference": "out" if i % 3 == 0 else "in", "warStars": i * 111, 
                     "bestTrophies": 5000 + i, "achievements": [{"name": "Games Champion", "value": 40000 + i}],
                     "heroes": [{"name": "Barbarian King", "level": 70 + i, "maxLevel": 100, "village": "home"},
                                {"name": "Archer Queen", "level": 72 + i, "maxLevel": 100, "village": "home"},
                                {"name": "Battle Machine", "level": 30, "maxLevel": 35, "village": "builderBase"}]}
          for i in range(1, 10)}  # o jogador 10 fica sem perfil (busca falhou)


class Montar(unittest.TestCase):
    def dados(self, **kw):
        base = dict(clan=CLAN, guerra=guerra_api("inWar"), historico=HISTORICO,
                    liga=None, guerras_liga=[], raids=RAIDS, agora="2026-12-12T12:00:00Z", perfis=PERFIS)
        base.update(kw)
        return A.montar(**base)

    def test_tempo(self):
        self.assertEqual(A.tempo("20261212T120000.000Z"), "2026-12-12T12:00:00Z")
        self.assertIsNone(A.tempo(None))

    def test_cla_e_membros(self):
        d = self.dados()
        self.assertEqual(d["cla"]["cvMinimo"], 12)
        self.assertEqual(len(d["membros"]), 10)
        self.assertEqual(d["membros"][0]["nome"], "Jogador 10")  # mais troféus primeiro
        self.assertEqual(d["membros"][-1]["funcao"], "Líder")

    def test_guerra_faltam_e_mvp(self):
        g = self.dados()["guerra"]
        self.assertEqual(g["nos"]["tag"], TAG)
        # 2 ataques por membro: todos têm no máximo 1, então todos faltam
        self.assertEqual(len(g["faltam"]), 10)
        self.assertEqual(self.dados()["destaques"]["mvp"]["estrelas"], 3)

    def test_guerra_invertida(self):
        g = self.dados(guerra=guerra_api("inWar", nos_primeiro=False))["guerra"]
        self.assertEqual(g["nos"]["tag"], TAG)
        self.assertEqual(g["eles"]["nome"], "Clã Rival")

    def test_preparacao_sem_faltam_nem_mvp(self):
        d = self.dados(guerra=guerra_api("preparation"))
        self.assertEqual(d["guerra"]["faltam"], [])
        self.assertIsNone(d["destaques"]["mvp"])

    def test_fora_de_guerra(self):
        d = self.dados(guerra={"state": "notInWar"})
        self.assertEqual(d["guerra"], {"estado": "notInWar"})

    def test_bases_inimigas(self):
        b = self.dados()["guerra"]["bases"]
        self.assertEqual(len(b), 10)
        self.assertEqual([x["estrelas"] for x in b[:4]], [3, 3, 3, 2])
        self.assertEqual(b[9]["estrelas"], 0)  # nunca atacada

    def test_liga_do_membro(self):
        m = self.dados()["membros"][0]
        self.assertEqual(m["liga"]["icone"], "https://exemplo/liga.png")
        sem = dict(CLAN, memberList=[{k: v for k, v in membro_api(1).items() if k != "league"}])
        self.assertIsNone(self.dados(clan=sem)["membros"][0]["liga"])

    def test_historico_ignora_cwl(self):
        h = self.dados()["historico"]
        self.assertEqual(len(h), 1)
        self.assertEqual(h[0]["adversario"], "Outro Clã")

    def test_cwl_preenche_guerra(self):
        liga = {"state": "inWar", "season": "2026-12",
                "clans": [{"name": "Tribo Manavi"}, {"name": "A"}], "rounds": []}
        acabada = guerra_api("warEnded", eles="A")
        viva = guerra_api("inWar", nos_primeiro=False, eles="B")
        outra = guerra_api("warEnded", eles="C")
        outra["clan"] = dict(outra["opponent"], tag="#D", name="D", stars=20, destructionPercentage=90)
        liga["clans"] = [{"tag": TAG, "name": "Tribo Manavi"}, {"tag": "#RA", "name": "A"},
                         {"tag": "#RC", "name": "C"}, {"tag": "#D", "name": "D"}]
        d = self.dados(guerra={"state": "notInWar"}, liga=liga, guerras_liga=[acabada, outra, viva])
        self.assertEqual(d["guerra"]["tipo"], "cwl")
        self.assertEqual(d["guerra"]["eles"]["nome"], "B")
        self.assertEqual(d["liga"]["rodadas"][0]["resultado"], "win")
        self.assertIsNone(d["liga"]["rodadas"][1]["resultado"])
        self.assertEqual(len(d["liga"]["rodadas"]), 2)  # a guerra de D contra C não é nossa
        t = {c["nome"]: c for c in d["liga"]["tabela"]}
        # Nós: 14 da vitória sobre A + 10 de bônus + 14 da guerra em andamento.
        self.assertEqual(t["Tribo Manavi"]["estrelas"], 38)
        self.assertEqual(t["D"]["estrelas"], 30)
        self.assertEqual(d["liga"]["tabela"][0]["nome"], "Tribo Manavi")
        self.assertTrue(d["liga"]["tabela"][0]["nos"])

    def test_raid(self):
        r = self.dados()["raid"]
        self.assertEqual(r["participantes"][0]["nome"], "Jogador 2")
        self.assertEqual(r["participantes"][0]["limite"], 6)
        self.assertIsNone(self.dados(raids={"items": []})["raid"])

    def test_quem_atacou_quem(self):
        j = self.dados()["guerra"]["jogadores"]
        self.assertEqual(j[2]["ataques"][0]["alvo"], {"nome": "Inimigo 3", "posicao": 3})
        self.assertTrue(j[2]["ataques"][0]["espelho"])
        self.assertFalse(j[4]["ataques"][0]["espelho"])

    def test_espelho_so_no_primeiro_ataque(self):
        w = guerra_api("inWar")
        # Fora de ordem de propósito: o 1º ataque é o de menor "order".
        w["clan"]["members"][0]["attacks"] = [
            {"stars": 1, "destructionPercentage": 50, "order": 9, "defenderTag": "#E8"},
            {"stars": 3, "destructionPercentage": 100, "order": 2, "defenderTag": "#E1"}]
        a = self.dados(guerra=w)["guerra"]["jogadores"][0]["ataques"]
        self.assertEqual([(x["alvo"]["posicao"], x["espelho"]) for x in a], [(1, True), (8, None)])

    def test_posicao_na_cwl_ignora_buracos(self):
        w = guerra_api("inWar")
        for lado in ("clan", "opponent"):
            for m in w[lado]["members"]:
                m["mapPosition"] *= 3
        g = A.montar_guerra(w, "cwl")
        self.assertEqual([b["posicao"] for b in g["bases"]], list(range(1, 11)))
        self.assertIsNone(g["jogadores"][0]["ataques"][0]["espelho"])

    def test_vagas(self):
        self.assertEqual(self.dados()["cla"]["vagas"], 40)
        self.assertEqual(self.dados(clan=dict(CLAN, members=50))["cla"]["vagas"], 0)

    def test_perfil(self):
        m = {x["tag"]: x for x in self.dados()["membros"]}
        self.assertTrue(m["#P1"]["perfil"]["querGuerra"])
        self.assertFalse(m["#P3"]["perfil"]["querGuerra"])
        self.assertEqual([h["nome"] for h in m["#P1"]["perfil"]["herois"]], ["Barbarian King", "Archer Queen"])
        self.assertIsNone(m["#P10"]["perfil"])

    def test_perfil_que_falha_nao_derruba(self):
        original = A.buscar
        def falso(caminho, token, espera=20):
            if caminho.endswith("P2"):
                raise TimeoutError("lento")
            return {"warStars": 7}
        A.buscar = falso
        try:
            p = A.buscar_perfis(CLAN, "x")
        finally:
            A.buscar = original
        self.assertIsNone(p["#P2"])
        self.assertEqual(p["#P1"]["warStars"], 7)

    def test_raids_anteriores(self):
        self.assertEqual(len(self.dados()["raidsAnteriores"]), 2)

    def test_mapa_tem_os_dois_lados(self):
        w = guerra_api("inWar")
        w["opponent"]["members"][1]["attacks"] = [
            {"stars": 2, "destructionPercentage": 70, "order": 3, "defenderTag": "#P4"}]
        w["clan"]["members"][3]["bestOpponentAttack"] = {"stars": 2, "destructionPercentage": 70}
        g = self.dados(guerra=w)["guerra"]
        self.assertEqual(g["bases"][1]["ataques"][0]["alvo"], {"nome": "Jogador 4", "posicao": 4})
        self.assertEqual((g["jogadores"][3]["sofreu"], g["jogadores"][0]["sofreu"]), (2, 0))
        self.assertRegex(g["id"], r"^#[0-9A-Z]+:.+Z$")


def registro(dia, ataques, tipo="normal", final=True, por=2, mes_="12"):
    return {"id": f"#X{dia}", "fim": f"2026-{mes_}-{dia:02d}T12:00:00Z", "tipo": tipo, "porMembro": por,
            "final": final, "jogadores": ataques}


class Mes(unittest.TestCase):
    AGORA = "2026-12-20T12:00:00Z"

    def dados(self, registros, raids, por_guerra=()):
        d = A.montar(clan=CLAN, guerra=guerra_api("inWar"), historico=HISTORICO, liga=None, guerras_liga=[],
                     raids=RAIDS, agora=self.AGORA, perfis=PERFIS)
        return mes.completar(d, registros, raids, self.AGORA, por_guerra)

    def quem(self, d, nome):
        return next(c for c in d["conquistas"] if c["nome"] == nome)["quem"]

    def test_mes_no_horario_de_brasilia(self):
        self.assertEqual(mes.mes_de("2027-01-01T00:30:00Z"), "2026-12")
        self.assertEqual(mes.mes_anterior("2027-01"), "2026-12")

    def test_sem_banco(self):
        d = self.dados(None, None)
        self.assertIsNone(d["ranking"])
        self.assertIsNone(d["participacaoRaids"])
        self.assertFalse(next(c for c in d["conquistas"] if c["nome"] == "Sempre presente")["ativa"])
        self.assertEqual(self.quem(d, "Raid completo"), ["#P2"])  # essa não depende do banco

    def test_ranking(self):
        cheio, meio = [[3, 100, True], [2, 80, None]], [[3, 100, False]]
        regs = [registro(1, {"#P1": cheio, "#P2": meio, "#FORA": cheio}), registro(3, {"#P1": cheio, "#P2": meio}),
                registro(5, {"#P1": cheio, "#P2": meio}, final=False),      # foto antes do fim: conta estrela, não falta
                registro(28, {"#P2": cheio}, mes_="11"),                    # mês passado: fora do ranking
                registro(25, {"#P2": cheio}, final=False)]                  # ainda rolando: fora
        r = self.dados(regs, {})["ranking"]
        self.assertEqual(r["guerras"], 3)
        self.assertEqual([x["tag"] for x in r["jogadores"]], ["#P1", "#P2"])
        self.assertEqual([(x["estrelas"], x["usados"], x["possiveis"]) for x in r["jogadores"]], [(15, 4, 4), (9, 2, 4)])
        self.assertEqual(r["jogadores"][0]["media"], 2.5)

    def test_ranking_regua_unica(self):
        tres, dois = [[3, 100, True], [3, 80, None]], [[2, 70, True]]
        regs = [registro(1, {"#P1": tres, "#P2": dois}), registro(3, {"#P1": tres, "#P2": dois}),
                registro(8, {"#P1": [], "#P2": [[3, 100, True]]}, tipo="cwl", por=1), registro(28, {"#P3": dois}, mes_="11")]
        r = self.dados(regs, {}, {"#X3": {"#P1": 0, "#P2": 7}})["ranking"]
        # Dia 3 vale pelas regras (P1 só bateu em vila fechada); o resto, pelo resultado, com falta descontada.
        self.assertEqual([(x["tag"], x["pontos"], x["estrelas"]) for x in r["jogadores"]], [("#P2", 7 - 2 + 3, 7), ("#P1", 6 + 0 - 3, 12)])
        self.assertEqual([(h["mes"], h["jogadores"][0]["pontos"]) for h in r["historico"]], [("2026-11", 1 - 3)])
        P = pontos.PONTOS
        self.assertEqual((mes.VALOR[3], mes.VALOR[2], mes.FALTA),
                         (P["Horário não confirmado, 3 estrelas"], P["Horário não confirmado, 2 estrelas"], P["Ataque não usado"]))

    def test_arquivo_dos_meses(self):
        from servidor_teste import BancoFalso
        b, originais = BancoFalso(), (mes.banco.ativo, mes.banco.comandos)
        def rank(*meses, pontos=5):
            return {"historico": [{"mes": m, "guerras": 1, "jogadores": [{"tag": f"#P{i}", "pontos": pontos} for i in range(5)]} for m in meses]}
        def guarda(r, agora):
            mes.arquivar(r, agora)
            return [(h["mes"], h["jogadores"][0]["pontos"]) for h in r["historico"]]
        mes.banco.ativo, mes.banco.comandos = (lambda: True), b.comandos
        try:
            guarda(rank("2026-12"), "2027-01-01T03:10:00Z")
            self.assertEqual(guarda(rank("2026-12", pontos=8), "2027-01-02T12:00:00Z"), [("2026-12", 8)])  # ainda corrige
            self.assertEqual(guarda(rank("2026-12", pontos=1), "2027-01-20T12:00:00Z"), [("2026-12", 8)])  # congelado
            self.assertEqual(guarda(rank("2027-01"), "2027-02-05T12:00:00Z"), [("2027-01", 5), ("2026-12", 8)])
            self.assertEqual(guarda(rank(), "2027-03-05T12:00:00Z"), [("2027-01", 5), ("2026-12", 8)])  # mês sem guerra não apaga nada
            for m in range(1, 13):
                b.hset("ranking-final", f"2028-{m:02d}", json.dumps(rank(f"2028-{m:02d}")["historico"][0]))
            r = rank()
            mes.arquivar(r, "2029-01-05T12:00:00Z")
            self.assertEqual([len(h["jogadores"]) for h in r["historico"]], [5] * 12 + [3, 3])
        finally:
            mes.banco.ativo, mes.banco.comandos = originais

    def test_conquistas_seguidas(self):
        cheio = [[3, 100, True], [2, 80, None]]
        regs = [registro(28, {"#P1": [], "#P2": cheio, "#P3": cheio}, mes_="11"), registro(1, {"#P1": cheio, "#P2": cheio}),
                registro(3, {"#P1": cheio, "#P2": cheio}), registro(5, {"#P1": cheio, "#P2": [[3, 100, False], [3, 90, None]]})]
        d = self.dados(regs, {})
        self.assertEqual(self.quem(d, "Sempre presente"), ["#P1", "#P2"])  # a falta antiga do P1 já passou; P3 só jogou uma
        self.assertEqual(self.quem(d, "Fiel ao espelho"), ["#P1"])

    def test_participacao(self):
        raids = {"2026-12-04T07:00:00Z": {"#P1": [6, 100], "#P2": [6, 50]}, "2026-12-11T07:00:00Z": {"#P1": [5, 100]},
                 "2026-12-18T07:00:00Z": {"#P1": [1, 10], "#SAIU": [6, 9]}}
        d = self.dados([], raids)
        self.assertEqual(d["participacaoRaids"]["total"], 3)
        self.assertEqual([(x["tag"], x["raids"]) for x in d["participacaoRaids"]["membros"][:2]], [("#P1", 3), ("#P2", 1)])
        self.assertEqual(self.quem(d, "Firme no Raid"), ["#P1"])


def jogo(estrelas=None, cv_alvo=15, espelho=True, sofreu=None, cv=15, cv_espelho=15):
    return {"nome": "x", "cv": cv, "cvEspelho": cv_espelho, "sofreu": sofreu,
            "ataque": None if estrelas is None else {"estrelas": estrelas, "destruicao": 90, "cv": cv_alvo, "espelho": espelho}}


def rodada(jogadores, final=True, venceu=False, tamanho=15):
    return {"fim": "2027-01-03T12:00:00Z", "final": final, "venceu": venceu, "tamanho": tamanho, "jogadores": jogadores}


class Bonus(unittest.TestCase):
    MEMBROS = [{"tag": f"#P{i}", "nome": f"J{i}", "cv": 15, "doou": 0} for i in range(1, 5)]

    def pontos(self, j, final=True):
        return sum(bonus.PONTOS[r] for r in bonus.regras_da_guerra(j, final))

    def test_tabela_de_pontos(self):
        for esperado, j in [
            (5, jogo(3, 16, cv_espelho=16)), (4, jogo(3, 16, espelho=False)), (4, jogo(3)), (4, jogo(3, espelho=False)),
            (2, jogo(3, 14)), (4, jogo(2, 16, cv_espelho=16)), (2, jogo(2, 16, espelho=False)), (2, jogo(2)),
            (0, jogo(2, 14)), (0, jogo(1)), (-2, jogo(1, 16, espelho=False)), (-5, jogo()),
            (10, jogo(3, sofreu=0)), (8, jogo(3, sofreu=1)), (6, jogo(3, sofreu=2)), (4, jogo(3, sofreu=3)),
        ]:
            self.assertEqual(self.pontos(j), esperado, j)

    def test_guerra_rolando_nao_da_falta_nem_defesa(self):
        self.assertEqual(self.pontos(jogo(sofreu=0), final=False), 0)
        self.assertEqual(self.pontos(jogo(3, sofreu=0), final=False), 4)

    def test_registro_da_guerra(self):
        w = guerra_api("warEnded")
        w["attacksPerMember"] = 1
        w["opponent"]["members"][0]["attacks"] = [{"stars": 0, "destructionPercentage": 0, "order": 1, "defenderTag": "#P9"}]
        r = bonus.registro(A.montar_guerra(w, "cwl"), True)["jogadores"]
        self.assertEqual((r["#P9"]["sofreu"], r["#P8"]["sofreu"]), (0, None))  # atacada com 0 estrela x nunca atacada
        self.assertTrue(r["#P1"]["ataque"]["espelho"])
        self.assertFalse(r["#P5"]["ataque"]["espelho"])
        self.assertIsNone(r["#P8"]["ataque"])

    def test_doacoes_com_contador_zerando(self):
        self.assertEqual(bonus.doado([{"#P1": 500}, {"#P1": 700, "#P2": 90}, {"#P1": 50, "#P2": 100}]), {"#P1": 250, "#P2": 10})
        self.assertEqual(bonus.doado([{"#P1": 500}]), {})

    def test_vagas(self):
        g = [rodada({}, venceu=True), rodada({}, venceu=True), rodada({})]
        self.assertEqual(bonus.vagas("Crystal League III", g), 4)
        self.assertEqual(bonus.vagas("Master League I", [rodada({}, tamanho=30)]), 6)
        self.assertIsNone(bonus.vagas("Unranked", g))

    def test_ganhadores(self):
        g = [rodada({"#P1": jogo(3), "#P2": jogo(3, sofreu=0), "#P3": jogo(), "#SAIU": jogo(3, sofreu=0)})]
        b = bonus.calcular(self.MEMBROS, "2027-01", "Crystal League III", g, [{"#P1": 0}, {"#P1": 5000}], True)
        self.assertEqual([(x["tag"], x["pontos"], x["ganha"]) for x in b["jogadores"]],
                         [("#P1", 14, True), ("#P2", 13, True), ("#P3", -5, False)])  # 4 + 3 sem falta + teto de 7
        so_faltas = bonus.calcular(self.MEMBROS, "2027-01", "Crystal League III", [rodada({"#P3": jogo()})], [], True)
        self.assertFalse(so_faltas["jogadores"][0]["ganha"])  # sobra bônus, mas quem está negativo não leva

    def test_empate_por_estrelas(self):
        g = [rodada({"#P1": jogo(2, 16, cv_espelho=16), "#P2": jogo(3)})]
        b = bonus.calcular(self.MEMBROS, "2027-01", None, g, [], False)
        self.assertEqual([x["tag"] for x in b["jogadores"]], ["#P2", "#P1"])

    def test_edicao_dos_jogos(self):
        for agora, esperado in [("2026-12-22T07:59:00Z", "2026-12"), ("2026-12-22T08:00:00Z", "2027-01"),
                                ("2027-01-10T00:00:00Z", "2027-01"), ("2026-11-29T00:00:00Z", "2026-12")]:
            self.assertEqual(bonus.edicao_dos_jogos(agora), esperado)
        self.assertEqual([A.montar_perfil(p)["pontosJogos"] for p in (PERFIS["#P1"], {"warStars": 1})], [40001, None])

    def test_banco_soma_o_mes_anterior(self):
        from servidor_teste import BancoFalso
        b, originais = BancoFalso(), (bonus.banco.ativo, bonus.banco.comandos)
        bonus.banco.ativo, bonus.banco.comandos = (lambda: True), b.comandos
        try:
            m = [{"tag": f"#P{i}", "nome": f"J{i}", "cv": 15, "doou": 0, "perfil": {"pontosJogos": 1000 * i}} for i in range(1, 5)]
            bonus.montar(m, "Crystal League III", None, {}, "2027-01-20T12:00:00Z")
            for x, fez in zip(m, (4000, 1000, 999, 0)):
                x["perfil"]["pontosJogos"] += fez
            m[3]["perfil"] = None  # busca do perfil falhou: não pode apagar nem derrubar
            guerras = [registro(5, {"#P1": [[3, 100, True], [2, 80, None]], "#P2": []}), registro(7, {"#P1": [[3, 100, True]]}, tipo="cwl", por=1)]
            for g in guerras:
                g["fim"] = g["fim"].replace("2026-12", "2027-01")
                b.hset("guerras:2027-01", g["id"], json.dumps(g))
            for inicio, foto in {"2027-01-08T07:00:00Z": {"#P1": [6, 1], "#P2": [4, 1]}, "2027-01-15T07:00:00Z": {"#P1": [6, 1]},
                                 "2027-02-05T07:00:00Z": {"#P1": [6, 1]}}.items():
                b.hset("raids", inicio, json.dumps(foto))
            viva = {"season": "2027-02", "state": "inWar", "rounds": [{"warTags": ["#A"]}]}
            liga = {"a": rodada({"#P1": jogo(3), "#P2": jogo(3), "#P3": jogo(3)}, venceu=True)}
            def nota(r):
                return {x["tag"]: {e["regra"]: e["pontos"] for e in x["extrato"]} for x in r["jogadores"]}
            r = bonus.montar(m, "Crystal League III", viva, liga, "2027-02-10T12:00:00Z")
            n = nota(r)
            self.assertEqual((n["#P1"][bonus.GUERRAS], n["#P2"][bonus.GUERRAS]), (4, -6))  # guerra da Liga não conta de novo
            self.assertNotIn(bonus.GUERRAS, n["#P3"])
            self.assertEqual(n["#P1"]["Raid da Capital com os 6 ataques"], 4)  # só os dois Raids de janeiro
            self.assertEqual(n["#P2"]["Raid da Capital com menos de 6 ataques"], 1)
            self.assertEqual((n["#P1"]["Jogos do Clã com 4.000 pontos ou mais"], n["#P2"]["Jogos do Clã com 1.000 a 3.999 pontos"]), (5, 2))
            self.assertEqual(len(n["#P3"]), 2)  # 999 pontos nos Jogos não contam: só o ataque e não ter faltado
            for x in m[:3]:
                x["perfil"]["pontosJogos"] += 4000  # Jogos de fevereiro
            depois = nota(bonus.montar(m, "Master League III", None, {}, "2027-02-25T12:00:00Z"))
            self.assertEqual(depois, n)  # resultado fechado não muda mais
            self.assertEqual(nota(bonus.montar(m, "Master League III", None, {}, "2027-03-01T12:00:00Z")), n)
        finally:
            bonus.banco.ativo, bonus.banco.comandos = originais

    def test_banco_guarda_a_liga_ate_o_fim(self):
        from servidor_teste import BancoFalso
        b, originais = BancoFalso(), (bonus.banco.ativo, bonus.banco.comandos)
        bonus.banco.ativo, bonus.banco.comandos = (lambda: True), b.comandos
        try:
            viva = {"season": "2027-01", "state": "inWar", "rounds": [{"warTags": ["#A"]}, {"warTags": ["#0"]}]}
            m = [dict(self.MEMBROS[0], doou=100)]
            bonus.montar(m, "Crystal League III", viva, {"a": rodada({"#P1": jogo(3)}, final=False)}, "2027-01-02T12:00:00Z")
            m[0]["doou"] = 350
            r = bonus.montar(m, "Crystal League III", viva, {"a": rodada({"#P1": jogo(3)}, venceu=True)}, "2027-01-04T12:00:00Z")
            self.assertEqual((r["encerrada"], r["vagas"], r["jogadores"][0]["pontos"]), (False, 3, 6))
            # A API esqueceu a Liga e o clã subiu: o resultado e as vagas continuam os da temporada jogada.
            m[0]["doou"] = 9999
            r = bonus.montar(m, "Master League III", None, {}, "2027-02-01T00:30:00Z")
            self.assertEqual((r["temporada"], r["encerrada"], r["vagas"], r["jogadores"][0]["pontos"]), ("2027-01", True, 3, 9))
            nova = {"season": "2027-02", "state": "preparation", "rounds": [{"warTags": ["#0"]}]}
            self.assertIsNone(bonus.montar(m, "Master League III", nova, {}, "2027-02-01T12:00:00Z"))
        finally:
            bonus.banco.ativo, bonus.banco.comandos = originais


def guerra_pontos(ataques, final=False):
    """ataques: (ordem, posição de quem ataca, alvo, estrelas). Jogador #Pn é a posição n."""
    return {"fim": "2026-12-29T14:00:00Z", "final": final, "porMembro": 2, "jogadores": {
        f"#P{p}": {"posicao": p, "ataques": [{"ordem": o, "alvo": v, "estrelas": e, "destruicao": 90}
                                             for o, q, v, e in ataques if q == p]} for p in range(1, 6)}}


class Pontos(unittest.TestCase):
    ESPELHO3, ESPELHO2, COBERTURA3, COBERTURA2, LIVRE3, LIVRE2, LIVRE_3A, DUVIDA3, DUVIDA2, DUVIDA_3A, ERRADO, FALTA = pontos.PONTOS

    def regras(self, ataques, antes=99, depois=None, **k):
        return pontos.regras_da_guerra(guerra_pontos(ataques, **k), antes, depois)

    def test_alvo_e_ordem_antes_da_marca(self):
        r = self.regras([(1, 1, 1, 2), (2, 2, 1, 3), (3, 1, 2, 3), (4, 3, 3, 2), (5, 3, 1, 3), (6, 4, 4, 1), (7, 4, 3, 2)])
        self.assertEqual(r["#P1"], [self.ESPELHO2, self.ERRADO])   # base 2 ainda não tinha sido atacada
        self.assertEqual(r["#P2"], [self.ERRADO])                  # 1º ataque fora do espelho: 3 estrelas não compensam
        self.assertEqual(r["#P3"], [self.ESPELHO2])                # base 1 já fechada: não ganha nem perde
        self.assertEqual(r["#P4"], [self.COBERTURA2])              # 1 estrela no espelho não pontua

    def test_espelho_fechado_por_outro_nao_pune(self):
        r = self.regras([(1, 1, 2, 3), (2, 2, 4, 3)])
        self.assertEqual(r["#P2"], [self.COBERTURA3])

    def test_lado_da_marca(self):
        ataques = [(1, 1, 1, 3), (2, 2, 3, 2), (3, 3, 4, 2), (4, 4, 5, 3), (5, 5, 2, 2)]
        r = self.regras(ataques, antes=2, depois=3)
        self.assertEqual([r[f"#P{i}"] for i in range(1, 6)],
                         [[self.ESPELHO3], [self.ERRADO], [self.DUVIDA2], [self.LIVRE3], [self.LIVRE2]])
        self.assertEqual(self.regras(ataques, antes=2)["#P4"], [self.DUVIDA3])  # ninguém anotou depois da marca

    def test_terceira_estrela_em_vila_de_2(self):
        ataques = [(1, 1, 1, 2), (2, 2, 2, 1), (3, 3, 1, 3), (4, 4, 2, 3)]
        r = self.regras(ataques, antes=2, depois=2)
        self.assertEqual((r["#P3"], r["#P4"]), ([self.LIVRE_3A], [self.LIVRE3]))  # vila de 1 estrela vale normal
        self.assertEqual(self.regras(ataques, antes=2)["#P3"], [self.DUVIDA_3A])
        cedo = self.regras([(1, 1, 1, 2), (2, 2, 2, 1), (3, 2, 1, 3)])
        self.assertEqual(cedo["#P2"], [self.COBERTURA3])  # antes da marca nada muda

    def test_vila_ja_fechada_vale_zero_em_qualquer_horario(self):
        ataques = [(1, 1, 1, 3), (2, 2, 1, 3), (3, 3, 1, 3), (4, 4, 1, 2)]
        r = self.regras(ataques, antes=2, depois=3)
        self.assertEqual([r[f"#P{i}"] for i in range(1, 5)], [[self.ESPELHO3], [], [], []])

    def test_valores(self):
        self.assertEqual(list(pontos.PONTOS.values()), [4, 3, 3, 1, 3, 1, 1, 3, 1, 1, -2, -3])

    def test_falta_so_com_guerra_encerrada(self):
        self.assertEqual(self.regras([(1, 1, 1, 1)])["#P2"], [])
        r = self.regras([(1, 1, 1, 3)], final=True)
        self.assertEqual((r["#P1"], r["#P2"]), ([self.ESPELHO3, self.FALTA], [self.FALTA] * 2))

    def test_banco_descobre_o_lado_da_marca(self):
        from servidor_teste import BancoFalso
        b, originais = BancoFalso(), (pontos.banco.ativo, pontos.banco.comandos)
        w = guerra_api("inWar")
        w.update(startTime="20261228T140000.000Z", endTime="20261229T140000.000Z")
        nossos = w["clan"]["members"]
        todos = [m["attacks"] for m in nossos]
        def ver(ate, agora, estado="inWar"):
            w["state"] = estado
            for m, a in zip(nossos, todos):
                m["attacks"] = [x for x in a if x["order"] <= ate]
            pontos.guardar(A.montar_guerra(w, "normal"), agora)
        pontos.banco.ativo, pontos.banco.comandos = (lambda: True), b.comandos
        try:
            membros = [{"tag": f"#P{i}", "nome": f"J{i}", "cv": 15} for i in range(1, 11)]
            self.assertIsNone(pontos.montar(membros, pontos.ler("2026-12-28T15:00:00Z")))
            ver(1, "2026-12-28T20:00:00Z")
            ver(4, "2026-12-29T01:58:00Z")
            ver(5, "2026-12-29T02:01:00Z")   # dentro da folga: não prova nada
            ver(6, "2026-12-29T02:04:00Z")
            ver(7, "2026-12-29T09:00:00Z")   # não pode mudar a marca
            ver(7, "2026-12-29T14:10:00Z", "warEnded")
            r = pontos.montar(membros, pontos.ler("2027-01-01T12:00:00Z"))  # janeiro sem guerra: mostra dezembro
            regras = {x["tag"]: [e["regra"] for e in x["extrato"]] for x in r["jogadores"]}
            self.assertEqual((r["mes"], r["guerras"], r["parcial"]), ("2026-12", 1, False))
            self.assertIn(self.ESPELHO2, regras["#P4"])
            self.assertIn(self.DUVIDA2, regras["#P5"])
            self.assertIn(self.DUVIDA2, regras["#P6"])
            self.assertIn(self.LIVRE2, regras["#P7"])
            self.assertEqual(next(x["pontos"] for x in r["jogadores"] if x["tag"] == "#P1"), 1)  # 4 - 3
            self.assertEqual(r["jogadores"][-1]["pontos"], -6)
            por_guerra = pontos.por_guerra(pontos.ler("2027-01-01T12:00:00Z"))
            self.assertEqual({t: p for g in por_guerra.values() for t, p in g.items() if t == "#P1"}, {"#P1": 1})
            w.update(startTime="20261230T140000.000Z", endTime="20261230T150000.000Z", state="inWar")  # amistosa de 1 h
            pontos.guardar(A.montar_guerra(w, "normal"), "2026-12-30T14:30:00Z")
            self.assertEqual(pontos.montar(membros, pontos.ler("2026-12-30T14:30:00Z"))["guerras"], 1)
        finally:
            pontos.banco.ativo, pontos.banco.comandos = originais


if __name__ == "__main__":
    if "--exemplo" in sys.argv:
        guerra = guerra_api("inWar")
        guerra["opponent"]["stars"], guerra["opponent"]["attacks"] = 0, 0
        for i, (alvo, e, d) in enumerate([(1, 3, 100), (2, 2, 74), (4, 3, 100), (3, 1, 55), (6, 2, 81), (5, 3, 100)]):
            guerra["opponent"]["members"][i]["attacks"] = [
                {"stars": e, "destructionPercentage": d, "order": 20 + i, "defenderTag": f"#P{alvo}"}]
            guerra["clan"]["members"][alvo - 1]["bestOpponentAttack"] = {"stars": e, "destructionPercentage": d}
            guerra["opponent"]["stars"] += e
            guerra["opponent"]["attacks"] += 1
        # O segundo ataque do jogador 1 cobre a base 5.
        guerra["clan"]["members"][0]["attacks"].append({"stars": 2, "destructionPercentage": 90, "order": 40, "defenderTag": "#E6"})
        guerra["clan"]["stars"], guerra["clan"]["attacks"] = 15, 8
        liga = {"state": "inWar", "season": "2026-12",
                "clans": [{"tag": TAG, "name": "Tribo Manavi"}] + [{"tag": "#R" + n, "name": n} for n in "ABCDEFG"],
                "rounds": []}
        d = A.montar(CLAN, guerra, HISTORICO, liga,
                     [guerra_api("warEnded", eles="A"), guerra_api("inWar", eles="B")],
                     RAIDS, (AGORA - timedelta(minutes=12)).strftime("%Y-%m-%dT%H:%M:%SZ"), PERFIS)
        hoje = AGORA.strftime("%Y-%m-%dT%H:%M:%SZ")
        regs = []
        for n in range(4):
            fim = (AGORA - timedelta(days=2 * n, minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ")
            regs.append({"id": f"#X{n}", "fim": fim, "tipo": "normal", "porMembro": 2, "final": True, "jogadores": {
                f"#P{i}": [[3 if (i + n) % 3 else 2, 100 if (i + n) % 3 else 82, i % 4 != 0], [2, 71, None]][:1 if i == 7 else 2]
                for i in range(1, 11)}})
        raids = {f"2026-12-{dia:02d}T07:00:00Z": {f"#P{i}": [6, 9000 + i * 500] for i in range(1, ate)}
                 for dia, ate in ((4, 9), (11, 7), (18, 10))}
        mes.completar(d, regs, raids, hoje)
        atual = d["ranking"]["jogadores"]
        d["ranking"]["historico"] = [{"mes": m, "guerras": 9 - n, "jogadores": [x | {"pontos": x["pontos"] + 20 - n - 2 * i} for i, x in enumerate(atual[n:] + atual[:n])]}
                                     for n, m in enumerate(("2026-11", "2026-10", "2026-09", "2026-08", "2026-07"))]
        cwl = [rodada({f"#P{i}": jogo(None if (i, n) == (9, 2) else 3 if (i + n) % 3 else 2, 14 + (i * n) % 3, i % 4 != 0,
                                      [None, 0, 1, 2, 3][(i * 2 + n) % 5]) for i in range(1, 11)}, final=n < 4, venceu=n in (0, 2)) for n in range(5)]
        d["bonus"] = bonus.calcular(d["membros"], "2026-12", "Crystal League I", cwl,
                                    [{f"#P{i}": 0 for i in range(1, 11)}, {f"#P{i}": i * 90 for i in range(1, 11)}], False,
                                    bonus.mes_anterior_do_cla(d["membros"], "2026-12", regs, {}, raids, {f"#P{i}": 0 for i in range(1, 11)},
                                                              {f"#P{i}": i * 700 for i in range(1, 11)}))
        d["pontos"] = pontos.calcular(d["membros"], "2026-12", [
            (guerra_pontos([(1, 1, 1, 3), (2, 2, 2, 2), (3, 3, 1, 3), (4, 4, 4, 3), (5, 1, 2, 3), (6, 5, 5, 2), (7, 4, 3, 2)], final=True), 5, 5),
            (pontos.registro(A.montar_guerra(guerra, "normal")), 6, 6)])
        d["exemplo"] = True
        out = Path(__file__).parent / "exemplo.json"
        out.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        print("gravado", out)
    else:
        unittest.main()
