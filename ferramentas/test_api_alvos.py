"""Testa a reserva de alvo (api/alvos.py) por HTTP, com jogo e banco falsos."""
import http.client
import json
import os
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

import servidor_teste as T
import test_atualizar_dados as D

os.environ["COC_TOKEN"] = "teste"


class Alvos(unittest.TestCase):
    def setUp(self):
        self.banco = T.ligar_banco()
        w = D.guerra_api("inWar")
        # Jogador 1 gastou os dois ataques.
        w["clan"]["members"][0]["attacks"].append({"stars": 1, "destructionPercentage": 40, "order": 30, "defenderTag": "#E9"})
        self.g = D.A.montar_guerra(w, "normal")
        T.jogo_falso(self.g, {"#P1": "leader", "#P4": "member", "#P8": "member", "#P9": "member", "#P50": "member"})
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), T.alvos.handler)
        self.srv.RequestHandlerClass.log_message = lambda *a: None
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()

    def pedir(self, metodo, corpo=None, cookie="", caminho="/api/alvos", **cab):
        c = http.client.HTTPConnection("127.0.0.1", self.srv.server_port)
        cab = {"Content-Type": "application/json", "Cookie": cookie, **{k.replace("_", "-"): v for k, v in cab.items()}}
        c.request(metodo, caminho, None if corpo is None else json.dumps(corpo), cab)
        r = c.getresponse()
        dados = json.load(r)
        c.close()
        return r.status, dados, (r.getheader("Set-Cookie") or "").split(";")[0]

    def entrar(self, tag, codigo="teste123"):
        return self.pedir("POST", {"acao": "entrar", "tag": tag, "codigo": codigo})

    def acao(self, cookie, acao, pos):
        return self.pedir("POST", {"acao": acao, "posicao": pos, "guerra": self.g["id"]}, cookie)

    def test_entrar(self):
        self.assertEqual(self.entrar("#P8")[0], 200)
        self.assertEqual(self.entrar("#P8", "errado1")[0], 403)
        self.assertEqual(self.entrar("#P77")[0], 403)          # não é do clã
        self.assertEqual(self.entrar("../x")[0], 400)

    def test_limite_de_tentativas(self):
        codigos = [self.entrar("#P8", "errado1")[0] for _ in range(10)]
        self.assertEqual(codigos, [403] * 8 + [429] * 2)

    def test_reserva_disputa_e_troca(self):
        p8, p9 = self.entrar("#P8")[2], self.entrar("#P9")[2]
        self.assertEqual(self.acao(p8, "reservar", 8)[1]["alvos"]["8"]["tag"], "#P8")
        cod, corpo, _ = self.acao(p9, "reservar", 8)
        self.assertEqual((cod, corpo["erro"]), (409, "Jogador 8 já reservou essa base."))
        self.assertEqual(list(self.acao(p8, "reservar", 5)[1]["alvos"]), ["5"])  # trocar solta a anterior
        self.assertEqual(self.acao(p9, "reservar", 8)[0], 200)
        visto = self.pedir("GET", caminho="/api/alvos?guerra=" + self.g["id"].replace("#", "%23"))[1]
        self.assertEqual((sorted(visto["alvos"]), visto["eu"]), (["5", "8"], None))

    def test_recusas(self):
        self.assertEqual(self.acao("", "reservar", 8)[0], 401)
        self.assertEqual(self.acao(self.entrar("#P1")[2], "reservar", 8)[0], 409)    # sem ataques
        self.assertEqual(self.acao(self.entrar("#P50")[2], "reservar", 8)[0], 403)   # fora da escalação
        p4 = self.entrar("#P4")[2]
        self.assertEqual(self.acao(p4, "reservar", 1)[0], 409)                       # base já tem 3 estrelas
        self.assertEqual(self.acao(p4, "reservar", 4)[0], 409)                       # já atacou essa
        self.assertEqual(self.acao(p4, "reservar", "4")[0], 400)

    def test_liberar(self):
        p8, p9, lider = self.entrar("#P8")[2], self.entrar("#P9")[2], self.entrar("#P1")[2]
        self.acao(p8, "reservar", 8)
        self.assertEqual(self.acao(p9, "liberar", 8)[0], 403)
        self.assertEqual(self.acao(lider, "liberar", 8)[1]["alvos"], {})

    def test_sessao_adulterada(self):
        bom = self.entrar("#P8")[2]
        texto, assinatura = bom.split("=", 1)[1].split(".")
        outro = T.alvos.criar_sessao("#P1", "x", "outra-chave")
        for ruim in (f"{texto}.{'0' * 64}", outro, texto, "lixo", f"{outro.split('.')[0]}.{assinatura}"):
            self.assertEqual(self.acao("tribo_sessao=" + ruim, "reservar", 8)[0], 401, ruim)

    def test_outro_site_e_corpo_ruim(self):
        self.assertEqual(self.pedir("POST", {"acao": "sair"}, Origin="https://mal.example")[0], 403)
        self.assertEqual(self.pedir("POST", {"acao": "sair"}, Content_Type="text/plain")[0], 415)
        self.assertEqual(self.pedir("POST", ["x"])[0], 400)

    def test_sem_banco(self):
        T.alvos.banco.ativo = lambda: False
        self.assertEqual(self.pedir("GET")[1], {"ativo": False, "eu": None, "alvos": {}})


if __name__ == "__main__":
    unittest.main()
