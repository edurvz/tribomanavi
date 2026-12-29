"""Site completo no PC, sem chave e sem internet: jogo e banco falsos, em memória.

Rodar: python ferramentas/servidor_teste.py  ->  http://localhost:6291
Usa os dados de exemplo.json. Na reserva de alvo, o código de teste é "teste123".
"""
import importlib.util
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("api_alvos", RAIZ / "api" / "alvos.py")
alvos = importlib.util.module_from_spec(spec)
spec.loader.exec_module(alvos)


class BancoFalso:
    """Só os comandos que o site usa."""
    def __init__(self):
        self.d = {}

    def comandos(self, *lista):
        return [getattr(self, c[0].lower())(*map(str, c[1:])) for c in lista]

    def set(self, k, v, *resto):
        if "NX" in resto and k in self.d:
            return None
        self.d[k] = v
        return "OK"

    def incr(self, k):
        self.d[k] = int(self.d.get(k, 0)) + 1
        return self.d[k]

    def expire(self, k, s):
        return 1

    def hset(self, k, *pares):
        self.d.setdefault(k, {}).update(zip(pares[::2], pares[1::2]))
        return len(pares) // 2

    def hsetnx(self, k, campo, v):
        h = self.d.setdefault(k, {})
        if campo in h:
            return 0
        h[campo] = v
        return 1

    def hdel(self, k, *campos):
        return sum(self.d.get(k, {}).pop(c, None) is not None for c in campos)

    def hgetall(self, k):
        return [x for par in self.d.get(k, {}).items() for x in par]


def jogo_falso(guerra, papeis):
    """papeis: tag -> função no clã ("member", "leader"...); None = não é do clã."""
    def buscar(caminho, token, espera=20, corpo=None):
        tag = "#" + caminho.split("%23")[1].split("/")[0]
        if caminho.endswith("/verifytoken"):
            return {"status": "ok" if corpo["token"] == "teste123" else "invalid"}
        return {"name": "Jogador " + tag[2:], "role": papeis.get(tag),
                "clan": {"tag": alvos.jogo.TAG if papeis.get(tag) else "#OUTRO"}}
    alvos.jogo.buscar = buscar
    alvos.jogo.guerra_atual = lambda token: guerra


def ligar_banco():
    b = BancoFalso()
    alvos.banco.ativo, alvos.banco.comandos = (lambda: True), b.comandos
    return b


class Servidor(alvos.handler, SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/api/alvos"):
            return alvos.handler.do_GET(self)
        if self.path.startswith("/api/dados"):
            return self.responder(200, EXEMPLO)
        return SimpleHTTPRequestHandler.do_GET(self)

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    os.environ["COC_TOKEN"] = "teste"
    os.chdir(RAIZ)
    EXEMPLO = json.loads((RAIZ / "ferramentas" / "exemplo.json").read_text(encoding="utf-8"))
    ligar_banco()
    jogo_falso(EXEMPLO["guerra"], {f"#P{i}": "leader" if i == 1 else "member" for i in range(1, 11)})
    print("http://localhost:6291", file=sys.stderr)
    ThreadingHTTPServer(("127.0.0.1", 6291), Servidor).serve_forever()
