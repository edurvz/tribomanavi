"""Função da Vercel: anota os ataques da guerra normal perto da marca de 12 horas (ferramentas/pontos.py).

Um serviço de agendamento visita este endereço a cada 5 min. Só busca a guerra, então é bem mais leve
que api/dados.py. Não mostra dado nenhum e não aceita parâmetro.
"""
import logging
import os
import sys
import urllib.parse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ferramentas"))
import atualizar_dados as jogo  # noqa: E402
import pontos  # noqa: E402


def anotar(token):
    agora = datetime.now(timezone.utc)  # antes da busca: um ataque só conta como visto na hora certa
    g = jogo.montar_guerra(jogo.buscar(f"/clans/{urllib.parse.quote(jogo.TAG)}/currentwar", token), "normal")
    pontos.guardar(g, agora.strftime("%Y-%m-%dT%H:%M:%SZ"))


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            anotar(os.environ["COC_TOKEN"])
            codigo, corpo, cache = 200, b"ok", "public, s-maxage=60"  # visita repetida não gasta a API
        except Exception as e:
            logging.warning("marca não anotada: %s", e)
            codigo, corpo, cache = 502, b"erro", "no-store"
        self.send_response(codigo)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(corpo)
