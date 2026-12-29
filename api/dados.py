"""Função da Vercel: devolve os dados do clã ao vivo, buscados na API do jogo.

A CDN da Vercel guarda a resposta por 5 min (s-maxage), então a API é chamada
no máximo uma vez a cada 5 min. Depois disso ninguém espera: o visitante recebe na hora
o que estava guardado, a CDN busca o novo por trás, e js/site.js pede de novo em
poucos segundos e troca na tela. Precisa da
variável de ambiente COC_TOKEN no projeto da Vercel (a mesma chave do GitHub).
Se falhar, responde erro e o site cai no dados.json do repositório.
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ferramentas"))
from atualizar_dados import coletar  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        token = os.environ.get("COC_TOKEN")
        try:
            if not token:
                raise RuntimeError("Falta a variável COC_TOKEN na Vercel.")
            corpo = json.dumps(coletar(token), ensure_ascii=False).encode("utf-8")
            codigo, cache = 200, "public, s-maxage=300, stale-while-revalidate=86400, stale-if-error=86400"
        except Exception as e:  # qualquer falha: o site usa o dados.json de reserva
            corpo = json.dumps({"erro": str(e)}, ensure_ascii=False).encode("utf-8")
            codigo, cache = 502, "no-store"
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(corpo)
