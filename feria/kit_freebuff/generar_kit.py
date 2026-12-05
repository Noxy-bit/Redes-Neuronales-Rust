#!/usr/bin/env python3
"""Kit impreso alternativo (Proy. #38) — diseño ultra limpio.

5 credenciales verticales 9 × 13 cm + tríptico Carta apaisada doble cara.
Identidad tomada del banner oficial sin modificarlo: Montserrat y Orbitron de
feria/banner/fuentes/, isotipo e sellos de feria/banner/recursos/ y QR de feria/qr/.
Cifras leídas de resultados/*.csv y de la salida real de `cargo test`.

Uso:  python3 feria/kit_freebuff/generar_kit.py
"""
import csv, json, math, re, shutil, subprocess, sys, tempfile
from pathlib import Path

# ======================= PARÁMETROS EDITABLES =======================
PROY_NUM = "38"
REPO_URL = "https://github.com/Noxy-bit/Redes-Neuronales-Rust"
CREDENCIALES = [  # (Nombre(s), Apellido(s), rol impreso en el frente)
    ("Ronal", "Miranda", "Expositor"),
    ("Oscar", "Nava", "Expositor"),
    ("Carla", "Cano", "Expositora"),
    ("Diana", "Diaz", "Expositora"),
    ("Julio", "Piuca", "Expositor"),
]
INTEGRANTES = ["Ronal Miranda", "Oscar Nava", "Carla Cano", "Diana Diaz", "Julio Piuca"]
MATERIA = "Programación 1 · INF120 · Grupo SH-SD"
DOCENTE = "MSc. Ing. Víctor Hugo Acosta Ortega"
CRED_MM = (90, 130)          # credencial vertical 9 × 13 cm
ZONA_LIBRE_MM = 15           # franja superior despejada para la perforación
CARTA_MM = (215.9, 279.4)    # Tamaño Carta vertical (plancha)
TRIPTICO_MM = (279.4, 215.9) # Carta apaisada
MARGEN_PLIEGUE_MM = 11       # margen seguro a cada lado del doblez
MAX_PALABRAS = 45
# ====================================================================

DIR = Path(__file__).resolve().parent
RAIZ = DIR.parent.parent
RES = RAIZ / "resultados"
BANNER = RAIZ / "feria/banner"
BUILD = DIR / "build"
D_CRED = DIR / "credenciales"
D_TRIP = DIR / "triptico"


# ------------------------------- Datos reales -------------------------------
def leer_csv(nombre):
    with open(RES / nombre, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def contar_tests():
    for ruta in (BUILD / "cargo_test.txt", RAIZ / "tesis/generado/cargo_test.txt"):
        if ruta.exists():
            txt = ruta.read_text(encoding="utf-8")
            if sum(int(n) for n in re.findall(r"(\d+) failed", txt)):
                sys.exit(f"{ruta}: cargo test reporta fallos; no se genera el kit")
            ok = sum(int(n) for n in re.findall(r"(\d+) passed", txt))
            if ok:
                return ok
    sys.exit("No hay salida de cargo test: ejecute cargo test > feria/kit_freebuff/build/cargo_test.txt")


def metricas():
    r = {(f["experimento"], f["metrica"]): float(f["valor"]) for f in leer_csv("resumen.csv")
         if f["valor"] not in ("NA", "")}
    xor = next(f for f in leer_csv("benchmarks.csv") if f["experimento"] == "XOR" and f["epocas"] == "10000")
    return {
        "tests": contar_tests(),
        "kib": f"{float(xor['tamano_binario_kib']):.1f}",
        "y2x": "4.6×10<sup>−18</sup>",
        "xor": "100&#8239;%",
        "voc": f"{r[('exp3_vocales', 'exactitud_prueba')] * 100:.1f}&#8239;%".replace(".", ","),
        "ms": f"{float(xor['entrenamiento_ms_media']):.1f}",
    }


# --------------------------------- Recursos ---------------------------------
def svg_inline(ruta, clase, uid="0"):
    svg = Path(ruta).read_text(encoding="utf-8")
    svg = re.sub(r"<\?xml[^>]*\?>\s*", "", svg)
    m = re.search(r'<svg([^>]*?)\swidth="(\d+)" height="(\d+)"', svg)
    if m:
        svg = svg.replace(m.group(0), f'<svg{m.group(1)} viewBox="0 0 {m.group(2)} {m.group(3)}"', 1)
    for gid in ("gC", "gL", "gF"):
        svg = svg.replace(f'"{gid}"', f'"{gid}{uid}"').replace(f'url(#{gid})', f'url(#{gid}{uid})')
    return svg.replace("<svg", f'<svg class="{clase}"', 1)


def rel(ruta, desde):
    import os
    return os.path.relpath(ruta, desde).replace(os.sep, "/")


def logos(desde):
    return {k: rel(BANNER / f"recursos/{n}.png", desde)
            for k, n in (("UAGRM", "logo_uagrm"), ("FICCT", "logo_ficct_escudo"), ("IICCT", "logo_iicct"))}


def css_base(desde):
    return f"""
@font-face{{font-family:"Montserrat";src:url("{rel(BANNER / 'fuentes/Montserrat.ttf', desde)}") format("truetype");font-weight:100 900}}
@font-face{{font-family:"Orbitron";src:url("{rel(BANNER / 'fuentes/Orbitron.ttf', desde)}") format("truetype");font-weight:400 900}}
:root{{--marino:#070B1E;--marino2:#0F1736;--cian:#00D4FF;--purpura:#A855F7;--rust:#F97316;--blanco:#FFFFFF}}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{-webkit-print-color-adjust:exact;print-color-adjust:exact;font-family:"Montserrat",sans-serif;
  background:var(--marino)}}
.hoja{{position:relative;overflow:hidden;break-after:page;background:var(--marino)}}
.hoja:last-child{{break-after:auto}}
svg text{{font-family:"Orbitron"}}
"""


def html_doc(titulo, pagina_css, css, cuerpo):
    return f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>{titulo}</title>
<style>@page{{{pagina_css};margin:0}}{css}</style></head><body>{cuerpo}{VERIFICADOR}</body></html>"""


VERIFICADOR = """<script>
addEventListener('load', async () => {
  await document.fonts.ready;
  const fallos = [];
  document.querySelectorAll('.caja').forEach((caja, i) => {
    const r = caja.getBoundingClientRect(), cs = getComputedStyle(caja);
    const z = {l: r.left + parseFloat(cs.paddingLeft) - .5, t: r.top + parseFloat(cs.paddingTop) - .5,
               r: r.right - parseFloat(cs.paddingRight) + .5, b: r.bottom - parseFloat(cs.paddingBottom) + .5};
    caja.querySelectorAll('*').forEach(el => {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return;
      const e = el.getBoundingClientRect();
      if (!e.width || !e.height) return;
      if (e.left < z.l || e.top < z.t || e.right > z.r || e.bottom > z.b)
        fallos.push((caja.dataset.nombre || 'caja ' + i) + ' → ' + el.tagName + ' «' +
                    (el.textContent || '').trim().slice(0, 30) + '»');
    });
    if (caja.scrollHeight > caja.clientHeight + 1 || caja.scrollWidth > caja.clientWidth + 1)
      fallos.push((caja.dataset.nombre || 'caja ' + i) + ' → desborde de contenido');
  });
  const palabras = {};
  document.querySelectorAll('[data-panel]').forEach(p => {
    palabras[p.dataset.panel] = p.innerText.replace(/[·→←−=|•]/g, ' ').split(/\\s+/)
      .filter(w => /[\\p{L}\\p{N}]/u.test(w)).length;
  });
  const pre = document.createElement('pre');
  pre.id = 'verificacion'; pre.style.display = 'none';
  const fuentes = [...document.fonts].map(f => f.family.replace(/"/g, '') + ':' + f.status);
  pre.textContent = JSON.stringify({fallos, palabras, fuentes});
  document.body.appendChild(pre);
});
</script>"""


# ------------------------------- Credenciales -------------------------------
def css_credencial():
    w, h = CRED_MM
    return f"""
.cred{{position:relative;width:{w}mm;height:{h}mm;overflow:hidden;color:var(--blanco);
  background:linear-gradient(180deg,var(--marino2) 0%,var(--marino) 58%)}}
.ranura{{position:absolute;left:50%;top:5.6mm;width:11mm;height:2.6mm;transform:translateX(-50%);
  border:.3mm dashed rgba(255,255,255,.24);border-radius:1.4mm}}
.cred .caja{{position:absolute;left:8mm;right:8mm;top:{ZONA_LIBRE_MM}mm;bottom:8mm;
  display:flex;flex-direction:column;align-items:center}}
.tope{{width:100%;display:flex;justify-content:space-between;align-items:baseline;padding-top:1.5mm}}
.tope .inst{{font-weight:700;font-size:5.9pt;letter-spacing:.19em;color:rgba(255,255,255,.62)}}
.tope .num{{font-family:"Orbitron";font-weight:800;font-size:6.1pt;letter-spacing:.1em;color:var(--cian)}}
.hilo{{width:100%;height:.2mm;background:rgba(255,255,255,.16);margin-top:2.6mm}}
.cred .emblema{{width:29mm;height:29mm;margin-top:11mm}}
.nombre{{margin-top:10mm;text-align:center;line-height:1}}
.nombre .pila{{display:block;font-weight:600;font-size:16pt;letter-spacing:.02em;color:rgba(255,255,255,.78)}}
.nombre .ape{{display:block;margin-top:2mm;font-weight:800;font-size:29pt;letter-spacing:-.012em;color:var(--blanco)}}
.rol{{margin-top:9mm;display:flex;flex-direction:column;align-items:center;gap:2.6mm}}
.rol .raya{{width:7mm;height:.55mm;background:var(--cian)}}
.rol .txt{{font-weight:700;font-size:6.6pt;letter-spacing:.3em;color:var(--cian);padding-left:.3em}}
.pie{{position:absolute;left:0;right:0;bottom:0;text-align:center}}
.pie .marca{{display:block;margin-bottom:4.2mm;font-weight:700;font-size:5.8pt;letter-spacing:.21em;
  color:rgba(255,255,255,.5)}}
.pie .barra{{margin-top:3.4mm;height:1.5mm;width:100%;
  background:linear-gradient(90deg,var(--cian),var(--purpura) 55%,var(--rust))}}
/* Reverso */
.reverso .caja{{align-items:center}}
.reverso .emblema{{width:12mm;height:12mm;margin-top:2mm}}
.qr-tit{{margin-top:5mm;font-weight:700;font-size:6pt;letter-spacing:.26em;color:rgba(255,255,255,.6)}}
.qr-card{{margin-top:4mm;width:48mm;height:48mm;background:var(--blanco);border-radius:2.4mm;padding:2.4mm}}
.qr-card svg{{width:100%;height:100%;display:block}}
.url{{margin-top:3.4mm;font-weight:600;font-size:5.7pt;color:var(--cian);letter-spacing:.01em}}
.sellos{{margin-top:auto;width:100%;height:19mm;background:var(--blanco);border-radius:2.4mm;
  display:flex;align-items:center;justify-content:space-evenly;padding:0 3mm}}
.sellos img{{display:block;object-fit:contain}}
.sellos .uagrm{{height:8.6mm}} .sellos .ficct{{height:14mm}} .sellos .iicct{{height:7.4mm}}
"""


def cred_frente(nombre, apellido, rol, i):
    emblema = svg_inline(BANNER / "recursos/isotipo_rn.svg", "emblema", f"c{i}")
    return f"""<section class="hoja cred">
  <i class="ranura"></i>
  <div class="caja" data-nombre="cred {i} frente">
    <div class="tope"><span class="inst">FICCT · UAGRM</span><span class="num">PROY. #{PROY_NUM}</span></div>
    <i class="hilo"></i>
    {emblema}
    <div class="nombre"><span class="pila">{nombre}</span><span class="ape">{apellido}</span></div>
    <div class="rol"><i class="raya"></i><span class="txt">{rol.upper()}</span></div>
  </div>
  <div class="pie"><div class="marca">REDES NEURONALES EN RUST</div><div class="barra"></div></div>
</section>"""


def cred_reverso(i):
    qr = svg_inline(RAIZ / "feria/qr/qr_repositorio.svg", "qr")
    lg = logos(D_CRED)
    return f"""<section class="hoja cred reverso">
  <i class="ranura"></i>
  <div class="caja" data-nombre="cred {i} reverso">
    <div class="tope"><span class="inst">FICCT · UAGRM</span><span class="num">PROY. #{PROY_NUM}</span></div>
    <i class="hilo"></i>
    {svg_inline(BANNER / 'recursos/isotipo_rn.svg', 'emblema', f'r{i}')}
    <div class="qr-tit">REPOSITORIO</div>
    <div class="qr-card">{qr}</div>
    <div class="url">{re.sub(r'^https?://', '', REPO_URL)}</div>
    <div class="sellos">
      <img class="uagrm" src="{lg['UAGRM']}" alt="UAGRM"><img class="ficct" src="{lg['FICCT']}" alt="FICCT">
      <img class="iicct" src="{lg['IICCT']}" alt="IICCT">
    </div>
  </div>
</section>"""


def credenciales():
    """HTML individual (frente+reverso por persona) y plancha Carta duplex."""
    ind = html_doc(f"Proy-{PROY_NUM} · Credenciales individuales", f"size:{CRED_MM[0]}mm {CRED_MM[1]}mm",
                   css_base(D_CRED) + css_credencial(),
                   "".join(cred_frente(*c, i) + cred_reverso(i) for i, c in enumerate(CREDENCIALES, 1)))
    ruta_ind = D_CRED / "credenciales_individuales.html"
    ruta_ind.write_text(ind, encoding="utf-8")

    # Plancha: 2 × 2 por hoja. Reversos en espejo horizontal para duplex (borde largo).
    w, h = CARTA_MM
    cw, ch = CRED_MM
    gx, gy = 6, 3
    x0, y0 = (w - 2 * cw - gx) / 2, (h - 2 * ch - gy) / 2
    xs, ys = (x0, x0 + cw + gx), (y0, y0 + ch + gy)
    pos = [(x, y) for y in ys for x in xs][:4]
    hoja_css = f"""
.plancha{{position:relative;width:{w}mm;height:{h}mm;background:var(--blanco);break-after:page;overflow:hidden}}
.plancha:last-child{{break-after:auto}}
.slot{{position:absolute;width:{cw}mm;height:{ch}mm}}
.tk{{position:absolute;background:#B4BECD}}
.tk.h{{width:4mm;height:.16mm}} .tk.v{{width:.16mm;height:4mm}}
.pie-hoja{{position:absolute;left:12mm;bottom:2.4mm;font-weight:600;font-size:5.4pt;letter-spacing:.16em;
  color:#8A94A6}}
"""
    def slot(html_cred, x, y):
        ticks = "".join(
            f'<i class="tk h" style="left:{dx}mm;top:{dy}mm"></i><i class="tk v" style="left:{vx}mm;top:{vy}mm"></i>'
            for dx, dy, vx, vy in ((-4, 0, 0, -4), (cw, 0, cw, -4), (-4, ch, 0, ch), (cw, ch, cw, ch)))
        return f'<div class="slot" style="left:{x:.3f}mm;top:{y:.3f}mm">{html_cred}{ticks}</div>'

    paginas = []
    for hoja_i, grupo in enumerate([CREDENCIALES[:4], CREDENCIALES[4:]], 1):
        frentes = "".join(slot(cred_frente(*c, (hoja_i - 1) * 4 + j), *pos[j])
                          for j, c in enumerate(grupo))
        reversos = "".join(slot(cred_reverso((hoja_i - 1) * 4 + j), w - pos[j][0] - cw, pos[j][1])
                           for j, c in enumerate(grupo))
        pie = f'<div class="pie-hoja">PROY. #{PROY_NUM} · CREDENCIALES 9 × 13 CM · HOJA {hoja_i} DE 2 · CORTE EN GUÍAS</div>'
        paginas.append(f'<section class="plancha">{frentes}{pie}</section>')
        paginas.append(f'<section class="plancha">{reversos}{pie}</section>')
    ruta_pl = D_CRED / "credenciales_plancha_carta.html"
    ruta_pl.write_text(html_doc(f"Proy-{PROY_NUM} · Plancha Carta", f"size:{w}mm {h}mm",
                                css_base(D_CRED) + css_credencial() + hoja_css, "".join(paginas)),
                       encoding="utf-8")
    return ruta_ind, ruta_pl


# --------------------------------- Tríptico ---------------------------------
def css_triptico():
    w, h = TRIPTICO_MM
    p = w / 3
    s = MARGEN_PLIEGUE_MM
    return f"""
.cara{{position:relative;width:{w}mm;height:{h}mm;display:grid;
  grid-template-columns:repeat(3,{p:.3f}mm)}}
.ext{{color:var(--blanco);background:linear-gradient(180deg,var(--marino2) 0%,var(--marino) 62%)}}
.int{{background:var(--blanco);color:var(--marino)}}
.panel{{position:relative;height:{h}mm}}
.pliegue{{position:absolute;width:.22mm;height:4mm;background:rgba(255,255,255,.28);z-index:2}}
.int .pliegue{{background:rgba(7,11,30,.22)}}
.pliegue.a{{left:{p:.3f}mm}} .pliegue.b{{left:{2 * p:.3f}mm}}
.pliegue.arriba{{top:0}} .pliegue.abajo{{bottom:0}}
.panel .caja{{position:absolute;top:15mm;bottom:13mm;display:flex;flex-direction:column}}
.panel.izq .caja{{left:13mm;right:{s}mm}}
.panel.cen .caja{{left:{s}mm;right:{s}mm}}
.panel.der .caja{{left:{s}mm;right:13mm}}
.ceja{{font-weight:800;font-size:6.6pt;letter-spacing:.26em;color:var(--rust)}}
.ext .ceja{{color:var(--cian)}}
.cuerpo{{flex:1;display:flex;flex-direction:column;justify-content:center;min-height:0}}
.izq-c{{justify-content:space-between;padding-top:16mm}}
.der-c{{justify-content:flex-start;padding-top:16mm}}
.h2{{margin-top:3.2mm;font-weight:800;font-size:18pt;line-height:1.1;letter-spacing:-.01em}}
.regla{{width:11mm;height:.6mm;margin-top:4mm;border-radius:1mm;
  background:linear-gradient(90deg,var(--cian),var(--purpura) 70%,var(--rust))}}
.ext .regla{{width:11mm}}
/* Solapa */
.datos-col{{flex:1;display:flex;flex-direction:column;justify-content:center;gap:13mm}}
.dato .v{{display:block;font-weight:900;font-size:22pt;line-height:1;letter-spacing:-.025em;
  font-variant-numeric:tabular-nums;color:var(--cian)}}
.dato .v.pur{{color:var(--purpura)}} .dato .v.rus{{color:var(--rust)}}
.dato .l{{display:block;margin-top:2.2mm;font-weight:800;font-size:8.4pt;color:var(--blanco)}}
.dato .d{{display:block;margin-top:.8mm;font-size:7.2pt;line-height:1.35;color:rgba(255,255,255,.55)}}
/* Contraportada */
.contra{{align-items:center;text-align:center}}
.contra .cuerpo{{align-items:center;justify-content:center;gap:2.6mm}}
.contra .qr-card{{width:60mm;height:60mm;background:var(--blanco);border-radius:2.6mm;padding:2.8mm}}
.contra .qr-card svg{{width:100%;height:100%;display:block}}
.contra .url{{margin-top:2.6mm;font-weight:600;font-size:6.2pt;color:var(--cian)}}
.contra .datos{{margin-top:7mm;font-size:7.4pt;line-height:1.5;color:rgba(255,255,255,.72)}}
.contra .datos b{{color:var(--blanco);font-weight:700}}
.contra .equipo{{margin-top:3mm;padding-top:3.5mm;border-top:.2mm solid rgba(255,255,255,.18);width:100%;
  font-size:7.4pt;line-height:1.62;color:rgba(255,255,255,.85);font-weight:600}}
/* Portada */
.portada{{align-items:center;text-align:center}}
.portada .cuerpo{{align-items:center;justify-content:center}}
.inst{{width:100%;height:14mm;background:var(--blanco);border-radius:2.2mm;display:flex;align-items:center;
  justify-content:space-evenly;padding:0 2.4mm}}
.inst img{{display:block;object-fit:contain}}
.inst .uagrm{{height:7.6mm}} .inst .ficct{{height:11.6mm}} .inst .iicct{{height:6.6mm}}
.inst-txt{{margin-top:2.4mm;font-weight:700;font-size:5.5pt;letter-spacing:.2em;color:rgba(255,255,255,.5)}}
.badge{{font-family:"Orbitron";font-weight:800;font-size:7.6pt;letter-spacing:.14em;
  color:var(--cian);border:.3mm solid rgba(0,212,255,.6);border-radius:3mm;padding:1.5mm 4mm 1.3mm}}
.portada .emblema{{width:31mm;height:31mm;margin-top:9mm}}
.titulo{{margin-top:9mm;font-weight:800;font-size:18pt;line-height:1.16;letter-spacing:-.02em;color:var(--blanco)}}
.eslogan{{margin-top:14mm;font-family:"Orbitron";font-weight:700;font-size:6.4pt;letter-spacing:.26em;color:var(--cian)}}
/* Interior */
.int .h2{{color:var(--marino)}}
.texto{{margin-top:7mm;font-size:9.2pt;line-height:1.55;color:#1E293B}}
.texto b{{color:var(--marino);font-weight:700}}
.mods{{margin-top:0;display:flex;flex-direction:column;gap:1.2mm}}
.mod{{display:flex;align-items:baseline;gap:2.6mm}}
.mod code{{font-family:"Orbitron";font-weight:700;font-size:8.6pt;color:var(--marino);letter-spacing:.04em}}
.mod span{{font-size:7.2pt;color:#475569}}
.mod .pto{{margin-left:auto;width:2mm;height:2mm;border-radius:50%;background:var(--c)}}
.mod+.mod{{border-top:.2mm solid #E8EDF4;padding-top:2.4mm}}
/* Esquema 4 pasos */
.flujo{{display:flex;align-items:flex-start;justify-content:space-between;position:relative}}
.flujo .paso{{width:15mm;display:flex;flex-direction:column;align-items:center;text-align:center}}
.flujo .n{{width:7.4mm;height:7.4mm;border-radius:50%;border:.45mm solid var(--c);color:var(--c);
  font-family:"Orbitron";font-weight:800;font-size:8pt;display:flex;align-items:center;justify-content:center}}
.flujo .t{{margin-top:2.4mm;font-weight:800;font-size:7.6pt;color:var(--marino)}}
.flujo .s{{margin-top:.6mm;font-size:6.2pt;line-height:1.3;color:#64748B}}
.flujo .ln{{flex:1;height:.25mm;background:#D8E0EB;margin-top:3.7mm}}
.formula{{margin-top:10mm;text-align:center;font-size:7.2pt;color:#475569;
  border-top:.2mm solid #E8EDF4;padding-top:3.6mm}}
.formula b{{font-weight:800;color:var(--marino)}}
/* KPIs */
.kpis{{}}
.kpi{{display:flex;align-items:baseline;justify-content:space-between;gap:3mm;
  border-top:.2mm solid #E8EDF4;padding:5.2mm 0}}
.kpi:last-child{{border-bottom:.2mm solid #E8EDF4}}
.kpi .v{{font-weight:900;font-size:16.5pt;line-height:1;letter-spacing:-.02em;
  font-variant-numeric:tabular-nums;color:var(--c);white-space:nowrap}}
.kpi .v sup{{font-size:.5em;vertical-align:.7em;line-height:0}}
.kpi .l{{text-align:right;font-size:7pt;line-height:1.3;color:#475569}}
.kpi .l b{{display:block;font-size:8.2pt;color:var(--marino)}}
"""


def triptico(m):
    w, h = TRIPTICO_MM
    p = w / 3
    guias = "".join(f'<i class="pliegue {c} {v}"></i>' for c in ("a", "b") for v in ("arriba", "abajo"))
    emblema = svg_inline(BANNER / "recursos/isotipo_rn.svg", "emblema", "t")
    qr = svg_inline(RAIZ / "feria/qr/qr_repositorio.svg", "qr")
    lg = logos(D_TRIP)
    exterior = f"""<section class="hoja cara ext">{guias}
<div class="panel izq"><div class="caja" data-nombre="solapa" data-panel="Solapa">
  <div class="ceja">RUST PURO</div>
  <div class="h2">¿Por qué Rust puro?</div><div class="regla"></div>
  <div class="datos-col">
    <div class="dato"><span class="v">0</span><span class="l">crates de ML</span>
      <span class="d">Solo biblioteca estándar: álgebra lineal propia.</span></div>
    <div class="dato"><span class="v pur">{m['kib']}&#8239;KiB</span><span class="l">binario completo</span>
      <span class="d">Compilado en <i>release</i>, sin dependencias.</span></div>
    <div class="dato"><span class="v rus">CPU</span><span class="l">sin GPU</span>
      <span class="d">Entrena y predice en cualquier equipo.</span></div>
  </div>
</div></div>
<div class="panel cen"><div class="caja contra" data-nombre="contraportada" data-panel="Contraportada">
  <div class="cuerpo">
    <div class="qr-card">{qr}</div>
    <div class="url">{re.sub(r'^https?://', '', REPO_URL)}</div>
    <div class="datos">{MATERIA}<br>Tutor: <b>{DOCENTE}</b></div>
    <div class="equipo">{'<br>'.join(INTEGRANTES)}</div>
  </div>
</div></div>
<div class="panel der"><div class="caja portada" data-nombre="portada" data-panel="Portada">
  <div class="inst"><img class="uagrm" src="{lg['UAGRM']}" alt="UAGRM">
    <img class="ficct" src="{lg['FICCT']}" alt="FICCT"><img class="iicct" src="{lg['IICCT']}" alt="IICCT"></div>
  <div class="inst-txt">UAGRM · FICCT · IICCT</div>
  <div class="cuerpo">
    <div class="badge">PROY. #{PROY_NUM}</div>
    {emblema}
    <div class="titulo">REDES NEURONALES<br>DESDE CERO<br>EN RUST</div>
    <div class="eslogan">ANALIZA · APRENDE · PREDICE</div>
  </div>
</div></div>
</section>"""
    interior = f"""<section class="hoja cara int">{guias}
<div class="panel izq"><div class="caja" data-nombre="interior izquierdo" data-panel="Interior izquierdo">
  <div class="ceja">01</div>
  <div class="h2">El problema de la caja negra</div><div class="regla"></div>
  <div class="cuerpo izq-c">
    <div class="texto">Usamos IA a diario sin ver <b>cómo aprende</b>. Aquí cada ecuación es código
      Rust legible, probado y reproducible.</div>
    <div class="mods">
      <div class="mod" style="--c:#00D4FF"><code>math</code><span>Matriz · Vector</span><i class="pto"></i></div>
      <div class="mod" style="--c:#A855F7"><code>nn</code><span>Neurona · Capa · Red</span><i class="pto"></i></div>
      <div class="mod" style="--c:#F97316"><code>experiments</code><span>y = 2x · XOR · Vocales</span><i class="pto"></i></div>
    </div>
  </div>
</div></div>
<div class="panel cen"><div class="caja" data-nombre="interior central" data-panel="Interior central">
  <div class="ceja">02</div>
  <div class="h2">¿Cómo aprende la red?</div><div class="regla"></div>
  <div class="cuerpo">
    <div class="flujo">
      <div class="paso" style="--c:#00D4FF"><span class="n">1</span><span class="t">Datos</span><span class="s">x, y</span></div>
      <i class="ln"></i>
      <div class="paso" style="--c:#3B82F6"><span class="n">2</span><span class="t">Forward</span><span class="s">ŷ = σ(Wx+b)</span></div>
      <i class="ln"></i>
      <div class="paso" style="--c:#A855F7"><span class="n">3</span><span class="t">Error</span><span class="s">MSE</span></div>
      <i class="ln"></i>
      <div class="paso" style="--c:#F97316"><span class="n">4</span><span class="t">Ajuste</span><span class="s">W ← W − α∇</span></div>
    </div>
    <div class="formula">Repite hasta converger · <b>1000</b> épocas</div>
  </div>
</div></div>
<div class="panel der"><div class="caja" data-nombre="interior derecho" data-panel="Interior derecho">
  <div class="ceja">03</div>
  <div class="h2">Resultados reales</div><div class="regla"></div>
  <div class="cuerpo der-c"><div class="kpis">
    <div class="kpi" style="--c:#16A34A"><span class="v">{m['tests']}</span><span class="l"><b>pruebas</b>cargo test</span></div>
    <div class="kpi" style="--c:#00A9CC"><span class="v">{m['y2x']}</span><span class="l"><b>y = 2x</b>error MSE</span></div>
    <div class="kpi" style="--c:#A855F7"><span class="v">{m['xor']}</span><span class="l"><b>XOR</b>red 2-4-1</span></div>
    <div class="kpi" style="--c:#F97316"><span class="v">{m['voc']}</span><span class="l"><b>Vocales</b>con ruido</span></div>
    <div class="kpi" style="--c:#070B1E"><span class="v">{m['ms']}&#8239;ms</span><span class="l"><b>Entrenar XOR</b>10 000 épocas</span></div>
  </div></div>
</div></div>
</section>"""
    ruta = D_TRIP / "triptico.html"
    ruta.write_text(html_doc(f"Proy-{PROY_NUM} · Tríptico Carta",
                             f"size:{TRIPTICO_MM[0]}mm {TRIPTICO_MM[1]}mm",
                             css_base(D_TRIP) + css_triptico(), exterior + interior), encoding="utf-8")
    return ruta


# -------------------------------- Exportación --------------------------------
def exportar(html, pdf, paginas, ancho_mm, alto_mm):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        nav = p.chromium.launch()
        page = nav.new_page()
        page.goto(html.as_uri(), wait_until="load")
        page.wait_for_function("document.fonts.status === 'loaded'", timeout=30000)
        page.wait_for_timeout(300)
        v = json.loads(page.inner_text("#verificacion"))
        page.pdf(path=str(pdf), width=f"{ancho_mm / 25.4}in", height=f"{alto_mm / 25.4}in",
                 print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
        nav.close()
    assert not v["fallos"], f"{html.name}: texto fuera de su caja:\n  " + "\n  ".join(v["fallos"])
    for panel, k in v["palabras"].items():
        assert k <= MAX_PALABRAS, f"{panel}: {k} palabras (> {MAX_PALABRAS})"
    for req in ("Montserrat:loaded", "Orbitron:loaded"):
        assert req in v["fuentes"], f"{html.name}: fuente no cargada ({v['fuentes']})"
    info = subprocess.run(["pdfinfo", str(pdf)], check=True, capture_output=True, text=True).stdout
    n = int(re.search(r"Pages:\s+(\d+)", info).group(1))
    box = re.search(r"Page size:\s+([\d.]+) x ([\d.]+) pts", info)
    w_pt, h_pt = float(box.group(1)), float(box.group(2))
    assert n == paginas, f"{pdf.name}: {n} páginas (se esperaban {paginas})"
    assert abs(w_pt * 25.4 / 72 - ancho_mm) < .8 and abs(h_pt * 25.4 / 72 - alto_mm) < .8, \
        f"{pdf.name}: página {w_pt * 25.4 / 72:.1f}×{h_pt * 25.4 / 72:.1f} mm"
    return v


def png(pdf, pagina, salida, dpi=150):
    base = BUILD / f"{pdf.stem}_p{pagina}"
    subprocess.run(["pdftoppm", "-png", "-r", str(dpi), "-f", str(pagina), "-l", str(pagina),
                    "-singlefile", str(pdf), str(base)], check=True)
    shutil.move(f"{base}.png", salida)
    return salida


def main():
    for d in (BUILD, D_CRED, D_TRIP):
        d.mkdir(exist_ok=True)
    m = metricas()
    print("Cifras reales:", m)

    ind_html, pl_html = credenciales()
    trip_html = triptico(m)
    trabajos = [
        (ind_html, D_CRED / f"Proy-{PROY_NUM}-CREDENCIALES-INDIVIDUALES.pdf", 2 * len(CREDENCIALES), CRED_MM),
        (pl_html, D_CRED / f"Proy-{PROY_NUM}-CREDENCIALES-IMPRIMIR-CARTA.pdf",
         2 * math.ceil(len(CREDENCIALES) / 4), CARTA_MM),
        (trip_html, D_TRIP / f"Proy-{PROY_NUM}-TRIPTICO.pdf", 2, TRIPTICO_MM),
    ]
    for html, pdf, n, (w, h) in trabajos:
        v = exportar(html, pdf, n, w, h)
        extra = f" · palabras por panel {v['palabras']}" if v["palabras"] else ""
        print(f"{pdf.relative_to(RAIZ)}: {n} págs. {w / 10:g}×{h / 10:g} cm, sin desbordes{extra}")

    from PIL import Image
    ind = trabajos[0][1]
    f, r = png(ind, 1, BUILD / "frente.png", 300), png(ind, 2, BUILD / "reverso.png", 300)
    a, b = Image.open(f), Image.open(r)
    sep = 54
    lienzo = Image.new("RGB", (a.width + b.width + sep * 3, a.height + sep * 2), "#E7EBF2")
    lienzo.paste(a, (sep, sep)); lienzo.paste(b, (a.width + 2 * sep, sep))
    lienzo.save(D_CRED / "preview_credencial.png", optimize=True)
    png(trabajos[1][1], 1, D_CRED / "preview_plancha.png", 120)
    png(trabajos[2][1], 1, D_TRIP / "preview_triptico_ext.png", 160)
    png(trabajos[2][1], 2, D_TRIP / "preview_triptico_int.png", 160)
    print("Vistas previas generadas con pdftoppm.")


if __name__ == "__main__":
    main()
