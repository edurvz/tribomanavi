"""Função da Vercel: reserva de alvo na guerra.

GET  /api/alvos?guerra=<id>   quem reservou cada base e quem está conectado
POST /api/alvos {"acao": ...} entrar | reservar | liberar | sair

Não há senha: o membro prova quem é com o código que o próprio jogo mostra
(Configurações > Mais configurações > Código da API) e a API oficial confere.
O código nunca é guardado. Precisa de COC_TOKEN e do banco (ferramentas/banco.py).
"""
import base64
import hashlib
import hmac
import json
import logging
import os
import re
import sys
import time
import urllib.parse
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ferramentas"))
import atualizar_dados as jogo  # noqa: E402
import banco  # noqa: E402

COOKIE = "tribo_sessao"
SESSAO = 60 * 86400
GUARDA = 4 * 86400        # a reserva some do banco dias depois da guerra
TENTATIVAS, JANELA = 8, 600
ID_GUERRA = re.compile(r"#[0-9A-Z]{2,15}:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ")
TAG_JOGADOR = re.compile(r"#[0-9A-Z]{2,15}")
CODIGO = re.compile(r"[A-Za-z0-9]{4,40}")


class Recusa(Exception):
    def __init__(self, codigo, texto):
        super().__init__(texto)
        self.codigo = codigo


def assinar(texto, token):
    # A chave da API já é um segredo só do servidor; trocar a chave só desconecta todo mundo.
    return hmac.new(token.encode(), b"sessao:" + texto.encode(), hashlib.sha256).hexdigest()


def criar_sessao(tag, nome, token):
    dados = json.dumps({"tag": tag, "nome": nome, "ate": int(time.time()) + SESSAO})
    texto = base64.urlsafe_b64encode(dados.encode()).decode()
    return texto + "." + assinar(texto, token)


def ler_sessao(valor, token):
    texto, _, assinatura = (valor or "").partition(".")
    if not hmac.compare_digest(assinatura.encode(), assinar(texto, token).encode()):
        return None
    s = json.loads(base64.urlsafe_b64decode(texto))
    return {"tag": s["tag"], "nome": s["nome"]} if s["ate"] > time.time() else None


def chave(guerra):
    return "alvos:" + guerra


def listar(guerra):
    return {k: json.loads(v) for k, v in banco.pares(banco.comandos(["HGETALL", chave(guerra)])[0]).items()}


def jogador(tag, token):
    return jogo.buscar("/players/" + urllib.parse.quote(tag), token) or {}


def do_cla(p):
    return (p.get("clan") or {}).get("tag") == jogo.TAG


def entrar(corpo, ip, token):
    tag, codigo = str(corpo.get("tag", "")).upper(), str(corpo.get("codigo", "")).strip()
    if not TAG_JOGADOR.fullmatch(tag) or not CODIGO.fullmatch(codigo):
        raise Recusa(400, "Confira o código e tente de novo.")
    limite = "tentativas:" + hashlib.sha256(ip.encode()).hexdigest()[:20]
    if banco.comandos(["SET", limite, 0, "EX", JANELA, "NX"], ["INCR", limite])[1] > TENTATIVAS:
        raise Recusa(429, "Muitas tentativas. Espere 10 minutos.")
    r = jogo.buscar("/players/" + urllib.parse.quote(tag) + "/verifytoken", token, corpo={"token": codigo})
    if (r or {}).get("status") != "ok":
        raise Recusa(403, "Código errado ou vencido. Gere outro no jogo: cada código vale por pouco tempo.")
    p = jogador(tag, token)
    if not do_cla(p):
        raise Recusa(403, "Só membros da Tribo Manavi podem reservar.")
    return {"tag": tag, "nome": p["name"]}


def posicao_de(corpo):
    p = corpo.get("posicao")
    if isinstance(p, bool) or not isinstance(p, int) or not 1 <= p <= 50:
        raise Recusa(400, "Base inválida.")
    return p


def reservar(eu, corpo, token):
    pos = posicao_de(corpo)
    g = jogo.guerra_atual(token)
    if g["estado"] not in ("preparation", "inWar"):
        raise Recusa(409, "Não há guerra em andamento.")
    j = next((x for x in g["jogadores"] if x["tag"] == eu["tag"]), None)
    if not j:
        raise Recusa(403, "Você não está escalado nesta guerra.")
    if len(j["ataques"]) >= g["ataquesPorMembro"]:
        raise Recusa(409, "Você já usou todos os seus ataques.")
    base = next((b for b in g["bases"] if b["posicao"] == pos), None)
    if not base:
        raise Recusa(400, "Base inválida.")
    if base["estrelas"] == 3:
        raise Recusa(409, "Essa base já levou 3 estrelas.")
    if any((a["alvo"] or {}).get("posicao") == pos for a in j["ataques"]):
        raise Recusa(409, "Você já atacou essa base. O jogo não deixa repetir.")
    k = chave(g["id"])
    # HSETNX é atômico: se dois tocarem juntos, só o primeiro leva.
    if not banco.comandos(["HSETNX", k, pos, json.dumps(eu, ensure_ascii=False)], ["EXPIRE", k, GUARDA])[0]:
        dono = listar(g["id"]).get(str(pos))
        if dono and dono["tag"] != eu["tag"]:
            raise Recusa(409, f'{dono["nome"]} já reservou essa base.')
    antigas = [p for p, d in listar(g["id"]).items() if d["tag"] == eu["tag"] and p != str(pos)]
    if antigas:  # uma reserva por vez
        banco.comandos(["HDEL", k, *antigas])
    return g["id"]


def liberar(eu, corpo, token):
    pos, guerra = str(posicao_de(corpo)), str(corpo.get("guerra", ""))
    if not ID_GUERRA.fullmatch(guerra):
        raise Recusa(400, "Guerra inválida.")
    dono = listar(guerra).get(pos)
    if dono and dono["tag"] != eu["tag"]:
        p = jogador(eu["tag"], token)
        if not do_cla(p) or p.get("role") not in ("leader", "coLeader"):
            raise Recusa(403, "Só quem reservou ou a liderança pode liberar.")
    banco.comandos(["HDEL", chave(guerra), pos])
    return guerra


class handler(BaseHTTPRequestHandler):
    def responder(self, codigo, corpo, cookie=None):
        dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        if cookie is not None:
            seguro = "" if self.headers.get("Host", "").split(":")[0] in ("localhost", "127.0.0.1") else "; Secure"
            self.send_header("Set-Cookie", f"{COOKIE}={cookie}; Path=/api/alvos; Max-Age={SESSAO if cookie else 0}; HttpOnly; SameSite=Strict{seguro}")
        self.end_headers()
        self.wfile.write(dados)

    def sessao(self, token):
        try:
            c = SimpleCookie(self.headers.get("Cookie", "")).get(COOKIE)
        except CookieError:
            return None
        return ler_sessao(c.value, token) if c else None

    def rodar(self, acao):
        token = os.environ.get("COC_TOKEN")
        if not token or not banco.ativo():
            return self.responder(200, {"ativo": False, "eu": None, "alvos": {}})
        try:
            acao(token)
        except Recusa as e:
            self.responder(e.codigo, {"erro": str(e)})
        except Exception:
            logging.exception("falha em /api/alvos")
            self.responder(502, {"erro": "Não deu para falar com o jogo agora. Tente de novo em instantes."})

    def do_GET(self):
        def acao(token):
            guerra = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("guerra", [""])[0]
            alvos = listar(guerra) if ID_GUERRA.fullmatch(guerra) else {}
            self.responder(200, {"ativo": True, "eu": self.sessao(token), "alvos": alvos})
        self.rodar(acao)

    def do_POST(self):
        def acao(token):
            origem = self.headers.get("Origin")
            if origem and urllib.parse.urlparse(origem).netloc != self.headers.get("Host"):
                raise Recusa(403, "Pedido de outro site.")
            if not self.headers.get("Content-Type", "").startswith("application/json"):
                raise Recusa(415, "Formato inválido.")
            try:
                tamanho = int(self.headers.get("Content-Length") or 0)
                corpo = json.loads(self.rfile.read(tamanho)) if 0 < tamanho <= 2000 else None
            except ValueError:
                corpo = None
            if not isinstance(corpo, dict):
                raise Recusa(400, "Pedido inválido.")
            qual, eu = corpo.get("acao"), self.sessao(token)
            if qual == "sair":
                return self.responder(200, {"ativo": True, "eu": None}, cookie="")
            if qual == "entrar":
                eu = entrar(corpo, self.headers.get("X-Real-Ip") or self.client_address[0], token)
                return self.responder(200, {"ativo": True, "eu": eu}, cookie=criar_sessao(eu["tag"], eu["nome"], token))
            if qual not in ("reservar", "liberar"):
                raise Recusa(400, "Pedido inválido.")
            if not eu:
                raise Recusa(401, "Confirme quem você é para reservar.")
            guerra = (reservar if qual == "reservar" else liberar)(eu, corpo, token)
            self.responder(200, {"ativo": True, "eu": eu, "guerra": guerra, "alvos": listar(guerra)})
        self.rodar(acao)
