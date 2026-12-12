"""Corta a margem transparente dos ícones oficiais (a arte em si não muda).
Uso: python ferramentas/recortar_icones.py assets/jogo/*.png
Só biblioteca padrão: lê e grava PNG RGBA 8 bits sem entrelaçamento.
"""
import struct
import sys
import zlib


def ler(caminho):
    dados = open(caminho, "rb").read()
    assert dados[:8] == b"\x89PNG\r\n\x1a\n", "não é PNG"
    pos, idat = 8, b""
    while pos < len(dados):
        n, tipo = struct.unpack(">I4s", dados[pos:pos + 8])
        corpo = dados[pos + 8:pos + 8 + n]
        if tipo == b"IHDR":
            w, h, prof, cor, _, _, entrel = struct.unpack(">IIBBBBB", corpo)
            assert (prof, cor, entrel) == (8, 6, 0), f"formato não suportado em {caminho}"
        elif tipo == b"IDAT":
            idat += corpo
        pos += 12 + n
    cru, bpp, linha = zlib.decompress(idat), 4, w * 4
    px, ant = [], bytearray(linha)
    for y in range(h):
        f = cru[y * (linha + 1)]
        lin = bytearray(cru[y * (linha + 1) + 1:(y + 1) * (linha + 1)])
        for i in range(linha):
            a = lin[i - bpp] if i >= bpp else 0
            b = ant[i]
            c = ant[i - bpp] if i >= bpp else 0
            if f == 1: lin[i] = (lin[i] + a) & 255
            elif f == 2: lin[i] = (lin[i] + b) & 255
            elif f == 3: lin[i] = (lin[i] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                lin[i] = (lin[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        px.append(bytes(lin))
        ant = lin
    return w, h, px


def gravar(caminho, w, h, linhas):
    def bloco(tipo, corpo):
        return struct.pack(">I", len(corpo)) + tipo + corpo + struct.pack(">I", zlib.crc32(tipo + corpo))
    cru = b"".join(b"\x00" + l for l in linhas)
    png = b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    png += bloco(b"IDAT", zlib.compress(cru, 9)) + bloco(b"IEND", b"")
    open(caminho, "wb").write(png)


def recortar(caminho, margem=0.04):
    w, h, px = ler(caminho)
    xs, ys = [], []
    for y, l in enumerate(px):
        for x in range(w):
            if l[x * 4 + 3] > 10:
                xs.append(x); ys.append(y)
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    lado = max(x1 - x0, y1 - y0) + 1
    lado += int(lado * margem * 2)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    # Quadrado centrado na arte, completado com transparente onde passar da borda.
    nx0, ny0 = cx - lado // 2, cy - lado // 2
    vazio = b"\x00\x00\x00\x00"
    linhas = []
    for y in range(ny0, ny0 + lado):
        if 0 <= y < h:
            l = px[y]
            linhas.append(b"".join(l[x * 4:x * 4 + 4] if 0 <= x < w else vazio for x in range(nx0, nx0 + lado)))
        else:
            linhas.append(vazio * lado)
    gravar(caminho, lado, lado, linhas)
    print(f"{caminho}: {w}x{h} -> {lado}x{lado}")


if __name__ == "__main__":
    for c in sys.argv[1:]:
        recortar(c)
