"""Testa a função da Vercel (api/dados.py) sem rede: sem chave dá 502, com dados dá 200 e cache de 5 min."""
import importlib.util
import json
import os
import threading
import unittest
import urllib.error
import urllib.request
from http.server import HTTPServer
from pathlib import Path

spec = importlib.util.spec_from_file_location("api_dados", Path(__file__).resolve().parent.parent / "api" / "dados.py")
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


def chamar():
    srv = HTTPServer(("127.0.0.1", 0), api.handler)
    threading.Thread(target=srv.handle_request, daemon=True).start()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{srv.server_port}/api/dados") as r:
            return r.status, r.headers["Cache-Control"], json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, e.headers["Cache-Control"], json.load(e)
    finally:
        srv.server_close()


class TesteApi(unittest.TestCase):
    def test_sem_chave(self):
        os.environ.pop("COC_TOKEN", None)
        codigo, cache, corpo = chamar()
        self.assertEqual(codigo, 502)
        self.assertEqual(cache, "no-store")
        self.assertIn("COC_TOKEN", corpo["erro"])

    def test_com_dados(self):
        os.environ["COC_TOKEN"] = "teste"
        original = api.coletar
        api.coletar = lambda token: {"atualizado": "2026-12-12T00:00:00Z", "token_ok": token == "teste"}
        try:
            codigo, cache, corpo = chamar()
        finally:
            api.coletar = original
            os.environ.pop("COC_TOKEN", None)
        self.assertEqual(codigo, 200)
        self.assertIn("s-maxage=300", cache)
        self.assertIn("stale-while-revalidate", cache)  # ninguém espera a busca; site.js troca pelo novo em segundos
        self.assertIn("stale-if-error", cache)  # jogo em manutenção: continua o último dado bom
        self.assertTrue(corpo["token_ok"])

    def test_marca(self):
        spec = importlib.util.spec_from_file_location("api_marca", Path(__file__).resolve().parent.parent / "api" / "marca.py")
        marca = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(marca)

        def visitar():
            srv = HTTPServer(("127.0.0.1", 0), marca.handler)
            threading.Thread(target=srv.handle_request, daemon=True).start()
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{srv.server_port}/api/marca") as r:
                    return r.status, r.read()
            except urllib.error.HTTPError as e:
                return e.code, e.read()
            finally:
                srv.server_close()

        original, vistos = (marca.jogo.buscar, marca.pontos.guardar), []
        marca.jogo.buscar, marca.pontos.guardar = (lambda c, t: {"state": "notInWar"}), (lambda g, a: vistos.append(g))
        try:
            os.environ.pop("COC_TOKEN", None)
            self.assertEqual(visitar(), (502, b"erro"))
            os.environ["COC_TOKEN"] = "teste"
            self.assertEqual(visitar(), (200, b"ok"))
            self.assertEqual(vistos, [{"estado": "notInWar"}])
        finally:
            marca.jogo.buscar, marca.pontos.guardar = original
            os.environ.pop("COC_TOKEN", None)


if __name__ == "__main__":
    unittest.main()
