#!/usr/bin/env python3
"""Turn the outer dark frame of the FICCT shield into real transparency.

BFS starts only at the four outer corners and walks through dark pixels.  The
white oval rim stops the flood, so the black lettering and the inner detail of
the shield stay opaque.  A one-pixel soft ring and an alpha crop finish the job.
"""
from collections import deque
from pathlib import Path

from PIL import Image

RUTA = Path(__file__).resolve().parents[1] / "assets/logos/logo_ficct_escudo_transparente.png"


def es_oscuro(p):
    return max(p[:3]) < 45


def main():
    imagen = Image.open(RUTA).convert("RGBA")
    ancho, alto = imagen.size
    pixeles = imagen.load()
    fondo = bytearray(ancho * alto)
    cola = deque()

    for x, y in ((0, 0), (ancho - 1, 0), (0, alto - 1), (ancho - 1, alto - 1)):
        if es_oscuro(pixeles[x, y]):
            fondo[y * ancho + x] = 1
            cola.append((x, y))

    while cola:
        x, y = cola.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < ancho and 0 <= ny < alto:
                indice = ny * ancho + nx
                if not fondo[indice] and es_oscuro(pixeles[nx, ny]):
                    fondo[indice] = 1
                    cola.append((nx, ny))

    borrados = sum(fondo)
    for indice, marcado in enumerate(fondo):
        if marcado:
            x, y = indice % ancho, indice // ancho
            r, g, b, _ = pixeles[x, y]
            pixeles[x, y] = (r, g, b, 0)

    # One-pixel anti-aliased transition on the outside of the flood-fill mask.
    borde = set()
    for indice, marcado in enumerate(fondo):
        if not marcado:
            continue
        x, y = indice % ancho, indice // ancho
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = x + dx, y + dy
                if 0 <= nx < ancho and 0 <= ny < alto and not fondo[ny * ancho + nx]:
                    borde.add(ny * ancho + nx)

    for indice in borde:
        x, y = indice % ancho, indice // ancho
        r, g, b, a = pixeles[x, y]
        pixeles[x, y] = (r, g, b, min(a, 128))

    recorte = imagen.getchannel("A").getbbox()
    imagen = imagen.crop(recorte)
    imagen.save(RUTA)

    alpha = imagen.getchannel("A")
    ancho2, alto2 = imagen.size
    esquinas = [
        alpha.getpixel((0, 0)),
        alpha.getpixel((ancho2 - 1, 0)),
        alpha.getpixel((0, alto2 - 1)),
        alpha.getpixel((ancho2 - 1, alto2 - 1)),
    ]
    centro = alpha.getpixel((ancho2 // 2, alto2 // 2))
    assert all(a == 0 for a in esquinas), esquinas
    assert centro == 255, centro
    print(
        f"OK: {borrados} px transparentes, {len(borde)} px de borde suavizado, "
        f"recorte {recorte} -> {imagen.size}; esquinas={esquinas}, centro={centro}"
    )


if __name__ == "__main__":
    main()
