"""Banco Redis (Upstash) por HTTP, só com a biblioteca padrão.

As variáveis entram sozinhas no projeto quando o banco é conectado em Vercel > Storage.
Sem elas o site funciona igual, só sem reserva de alvo e sem histórico do mês.
"""
import json
import os
import urllib.request


class Erro(Exception):
    pass


def _acesso():
    for url, chave in (("KV_REST_API_URL", "KV_REST_API_TOKEN"), ("UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN")):
        if os.environ.get(url) and os.environ.get(chave):
            return os.environ[url].rstrip("/"), os.environ[chave]
    return None


def ativo():
    return _acesso() is not None


def comandos(*lista):
    """Roda os comandos em ordem e devolve a lista de resultados."""
    acesso = _acesso()
    if not acesso:
        raise Erro("banco não configurado")
    url, chave = acesso
    req = urllib.request.Request(
        url + "/pipeline",
        data=json.dumps([[str(x) for x in c] for c in lista]).encode("utf-8"),
        headers={"Authorization": "Bearer " + chave, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=5) as r:
        respostas = json.load(r)
    for x in respostas:
        if "error" in x:
            raise Erro(x["error"])
    return [x.get("result") for x in respostas]


def pares(resultado):
    """HGETALL vem como [campo, valor, campo, valor]."""
    r = resultado or []
    return dict(zip(r[::2], r[1::2]))
