"""Diapositivas oficiales Proy-128 — rediseño visual: 13 slides 16:9 con ilustraciones SVG."""
import subprocess, shutil
from pathlib import Path

BASE = Path(__file__).parent
FIG = "../../tesis/figuras"
LOG = "../../assets/logos"
RN = "../logos"
OUT = BASE / "Proy-128-Diapositivas.PDF"

CSS = """
@page { size: 1280px 720px; margin: 0; }
* { margin:0; padding:0; box-sizing:border-box; }
html, body { margin:0; padding:0; font-family: 'DejaVu Sans', 'Liberation Sans', sans-serif; }
.slide { width:1280px; height:720px; page-break-after:always; overflow:hidden; position:relative; padding:40px 56px; }
.slide.dark { background:#070B1E; color:#E7ECF5; }
.slide.light { background:#F8FAFC; color:#131B2E; }
.accent { color:#00D4FF; } .purp { color:#A855F7; } .indigo { color:#6366F1; } .rust { color:#F97316; }
h2 { font-size:34px; font-weight:800; margin-bottom:10px; }
.light h2 { color:#131B2E; }
.dark h2 { color:#fff; }
.kpi .v { font-size:54px; font-weight:800; line-height:1.05; }
.kpi .l { font-size:15px; opacity:0.8; margin-top:4px; }
.slide svg { max-width:100%; }
.foot { position:absolute; bottom:14px; left:56px; right:56px; font-size:11px; opacity:0.5; display:flex; justify-content:space-between; }
img.fig { display:block; margin:auto; }
"""

def slide(cls, inner, num=None, total=13):
    foot = ""
    if num:
        foot = f'<div class="foot"><span>Redes Neuronales desde Cero — Proyecto N.º 128</span><span>{num} / {total}</span></div>'
    return f'<div class="slide {cls}">{inner}{foot}</div>'

# ============ SVG HELPERS ============
def svg_ruta():
    stops = [("1","Problema","#F97316"),("2","Propuesta Rust","#6366F1"),("3","Demos en vivo","#00D4FF"),("4","Validación","#A855F7"),("5","Conclusiones","#10b981")]
    xs = [110, 340, 570, 800, 1030]
    parts = [f'<svg width="1160" height="240" viewBox="0 0 1160 240">',
             '<path d="M110,100 C240,60 320,140 450,100 S660,60 790,100 S1000,140 1080,96" fill="none" stroke="#C7D2FE" stroke-width="7" stroke-linecap="round" stroke-dasharray="1,16"/>']
    for (n, lbl, c), x in zip(stops, xs):
        y = 100 if x in (110, 570, 1030) else (86 if x == 340 else 108)
        parts.append(f'<circle cx="{x}" cy="{y}" r="34" fill="{c}"/>')
        parts.append(f'<text x="{x}" y="{y+9}" text-anchor="middle" font-size="27" font-weight="800" fill="#fff">{n}</text>')
        parts.append(f'<text x="{x}" y="{y+72}" text-anchor="middle" font-size="21" font-weight="700" fill="#131B2E">{lbl}</text>')
    parts.append('</svg>')
    return "".join(parts)

def svg_embudo():
    niveles = [("Global","#6366F1",420),("Bolivia · Ley 164","#A855F7",340),("Santa Cruz","#00b4d8",260),("FICCT","#F97316",180)]
    out = ['<svg width="560" height="430" viewBox="0 0 560 430">']
    y = 20
    for lbl, c, w in niveles:
        x = (560 - w) / 2
        out.append(f'<rect x="{x}" y="{y}" width="{w}" height="82" rx="20" fill="{c}" opacity="0.92"/>')
        out.append(f'<text x="280" y="{y+52}" text-anchor="middle" font-size="24" font-weight="800" fill="#fff">{lbl}</text>')
        y += 98
    out.append('<path d="M280,412 l-14,-20 h28 z" fill="#F97316"/>')
    out.append('</svg>')
    return "".join(out)

def svg_arbol():
    return '''<svg width="560" height="470" viewBox="0 0 560 470">
<defs><linearGradient id="copag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6366F1"/><stop offset="1" stop-color="#A855F7"/></linearGradient></defs>
<!-- copa -->
<ellipse cx="280" cy="92" rx="175" ry="82" fill="url(#copag)" opacity="0.94"/>
<ellipse cx="150" cy="120" rx="80" ry="52" fill="url(#copag)" opacity="0.9"/>
<ellipse cx="410" cy="120" rx="80" ry="52" fill="url(#copag)" opacity="0.9"/>
<!-- tronco -->
<path d="M255,175 h50 l14,180 h-78 z" fill="#070B1E"/>
<!-- raices -->
<path d="M255,355 l-95,52 l22,14 l80,-40 z" fill="#070B1E"/>
<path d="M305,355 l95,52 l-22,14 l-80,-40 z" fill="#070B1E"/>
<path d="M270,355 l-30,60 l18,8 l32,-52 z" fill="#070B1E"/>
<path d="M290,355 l30,60 l-18,8 l-32,-52 z" fill="#070B1E"/>
<!-- textos copa: efectos -->
<text x="280" y="52" text-anchor="middle" font-size="19" font-weight="800" fill="#fff">EFECTOS</text>
<text x="280" y="86" text-anchor="middle" font-size="16.5" font-weight="600" fill="#fff">Sin capacidad de depurar</text>
<text x="280" y="112" text-anchor="middle" font-size="16.5" font-weight="600" fill="#fff">Solo usuarios, no creadores</text>
<text x="280" y="138" text-anchor="middle" font-size="16.5" font-weight="600" fill="#fff">Brecha en primeros semestres</text>
<!-- tronco: banda con el problema central -->
<rect x="95" y="232" width="370" height="64" rx="14" fill="#070B1E" stroke="#00D4FF" stroke-width="2"/>
<text x="280" y="257" text-anchor="middle" font-size="13.5" font-weight="800" fill="#00D4FF" letter-spacing="2">PROBLEMA CENTRAL</text>
<text x="280" y="282" text-anchor="middle" font-size="17" font-weight="700" fill="#fff">IA sin comprender sus fundamentos</text>
<!-- raices: causas -->
<text x="96" y="424" text-anchor="middle" font-size="14.5" font-weight="700" fill="#4338CA">Frameworks caja negra</text>
<text x="466" y="424" text-anchor="middle" font-size="14.5" font-weight="700" fill="#4338CA">Dependencia de GPU</text>
<text x="280" y="452" text-anchor="middle" font-size="14.5" font-weight="700" fill="#4338CA">Matemática desconectada</text>
</svg>'''

def svg_escalera():
    pasos = ["Álgebra","Activaciones","Entrenamiento","Pruebas","Demos","Rendimiento"]
    cols = ["#6366F1","#6366F1","#A855F7","#00b4d8","#F97316","#10b981"]
    out = ['<svg width="1120" height="380" viewBox="0 0 1120 380">']
    for i, (lbl, c) in enumerate(zip(pasos, cols)):
        x = 30 + i * 180
        h = 90 + i * 42
        y = 360 - h
        out.append(f'<rect x="{x}" y="{y}" width="160" height="{h}" rx="12" fill="{c}" opacity="0.92"/>')
        out.append(f'<circle cx="{x+80}" cy="{y-24}" r="19" fill="#10b981"/>')
        out.append(f'<text x="{x+80}" y="{y-17}" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">✓</text>')
        out.append(f'<text x="{x+80}" y="{y+52}" text-anchor="middle" font-size="21" font-weight="800" fill="#fff">{i+1}</text>')
        out.append(f'<text x="{x+80}" y="{y+84}" text-anchor="middle" font-size="16.5" font-weight="700" fill="#fff">{lbl}</text>')
    out.append('</svg>')
    return "".join(out)

def svg_neurona():
    return '''<svg width="1060" height="430" viewBox="0 0 1080 435" style="overflow:visible">
<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#6366F1"/></marker>
<marker id="arr2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#F97316"/></marker></defs>
<!-- entradas -->
<circle cx="90" cy="120" r="34" fill="#6366F1"/><text x="90" y="128" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">x₁</text>
<circle cx="90" cy="215" r="34" fill="#6366F1"/><text x="90" y="223" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">x₂</text>
<circle cx="90" cy="310" r="34" fill="#6366F1"/><text x="90" y="318" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">xₙ</text>
<text x="90" y="60" text-anchor="middle" font-size="20" font-weight="800" fill="#131B2E">Entradas</text>
<text x="90" y="272" text-anchor="middle" font-size="19" fill="#5B6B8C">⋮</text>
<!-- conexiones con pesos -->
<line x1="124" y1="120" x2="380" y2="200" stroke="#6366F1" stroke-width="3.5" marker-end="url(#arr)"/>
<line x1="124" y1="215" x2="380" y2="215" stroke="#6366F1" stroke-width="3.5" marker-end="url(#arr)"/>
<line x1="124" y1="310" x2="380" y2="232" stroke="#6366F1" stroke-width="3.5" marker-end="url(#arr)"/>
<text x="230" y="140" font-size="19" font-weight="700" fill="#4338CA">w₁</text>
<text x="240" y="205" font-size="19" font-weight="700" fill="#4338CA">w₂</text>
<text x="230" y="300" font-size="19" font-weight="700" fill="#4338CA">wₙ + bias b</text>
<text x="250" y="60" text-anchor="middle" font-size="20" font-weight="800" fill="#131B2E">Pesos + Bias</text>
<!-- suma -->
<circle cx="450" cy="215" r="52" fill="#070B1E"/>
<text x="450" y="208" text-anchor="middle" font-size="26" font-weight="800" fill="#00D4FF">Σ</text>
<text x="450" y="234" text-anchor="middle" font-size="14.5" fill="#9FB2D0">z = Σwᵢxᵢ+b</text>
<!-- activacion -->
<line x1="502" y1="215" x2="586" y2="215" stroke="#6366F1" stroke-width="3.5" marker-end="url(#arr)"/>
<rect x="590" y="165" width="150" height="100" rx="16" fill="#A855F7"/>
<text x="665" y="208" text-anchor="middle" font-size="21" font-weight="800" fill="#fff">Activación</text>
<text x="665" y="238" text-anchor="middle" font-size="18" fill="#F3E8FF">σ(z)</text>
<!-- salida/error -->
<line x1="740" y1="215" x2="824" y2="215" stroke="#6366F1" stroke-width="3.5" marker-end="url(#arr)"/>
<circle cx="888" cy="215" r="56" fill="#F97316"/>
<text x="888" y="207" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">Error</text>
<text x="888" y="233" text-anchor="middle" font-size="16" fill="#FFF7ED">MSE</text>
<text x="888" y="120" text-anchor="middle" font-size="20" font-weight="800" fill="#131B2E">¿Qué tan mal?</text>
<!-- flecha de regreso: ajuste -->
<path d="M888,275 C888,390 450,400 450,290" fill="none" stroke="#F97316" stroke-width="4.5" stroke-dasharray="12,8" marker-end="url(#arr2)"/>
<text x="660" y="398" text-anchor="middle" font-size="21" font-weight="800" fill="#C2410C">Ajuste por gradiente: w ← w − α·∂L/∂w</text>
</svg>'''

def svg_torre():
    capas = [("experiments","lineal · booleano · vocales","#F97316"),("learning","MSE · gradiente · optimizador","#A855F7"),("neural","neurona · capa · red","#6366F1"),("math","matrices · vectores","#00b4d8")]
    out = ['<svg width="560" height="430" viewBox="0 0 560 430">']
    y = 24
    for i, (m, d, c) in enumerate(capas):
        w = 300 + i * 42
        x = (560 - w) / 2
        out.append(f'<rect x="{x}" y="{y}" width="{w}" height="86" rx="14" fill="{c}" opacity="0.93"/>')
        out.append(f'<text x="280" y="{y+38}" text-anchor="middle" font-size="24" font-weight="800" fill="#fff" font-family="monospace">{m}</text>')
        out.append(f'<text x="280" y="{y+66}" text-anchor="middle" font-size="15.5" fill="#F1F5F9">{d}</text>')
        y += 100
    out.append('</svg>')
    return "".join(out)

S = []

# ---------- SLIDE 1: PORTADA ----------
S.append(slide("dark", f'''
<div style="display:flex;align-items:center;gap:24px;">
  <img src="{LOG}/logo_uagrm.jpeg" style="height:58px;border-radius:8px;">
  <img src="{LOG}/logo_ficct_escudo_transparente.png" style="height:68px;">
  <img src="{LOG}/logo_iicct.jpeg" style="height:58px;border-radius:8px;">
</div>
<div style="text-align:center;margin-top:58px;">
  <img src="{RN}/logo_rn_oscuro.svg" style="height:150px;">
  <h1 style="font-size:56px;font-weight:800;margin:22px 0 8px 0;">Redes Neuronales <span class="accent">desde Cero</span></h1>
  <div style="font-size:21px;color:#9FB2D0;margin-bottom:24px;">en <span class="rust" style="font-weight:800;">Rust puro</span> · 0 librerías externas de Machine Learning</div>
  <div style="display:inline-block;background:linear-gradient(135deg,#6366F1,#A855F7);border-radius:14px;padding:12px 40px;font-size:26px;font-weight:800;">Proyecto N.º 128</div>
</div>
<div style="position:absolute;bottom:40px;left:56px;right:56px;text-align:center;font-size:13.5px;color:#8FA0C0;line-height:1.7;">
  Programación · Básico · Programación 1 — INF120 · Grupo SH<br>
  <b style="color:#C6D2E8;">Ronal Miranda Vasquez (Líder) · Oscar Alejandro Nava Orihuela · Alejandro Copa Machaca</b><br>
  Tutor: MSc. Ing. Víctor Hugo Acosta Ortega · Coord. IICCT: MSc. Edwin Vargas Yapura · Santa Cruz, 2026
</div>''', num=1))

# ---------- SLIDE 2: SUMARIO ----------
S.append(slide("light", f'''
<h2>Ruta de la presentación</h2>
<div style="margin-top:30px;">{svg_ruta()}</div>
<div style="margin-top:34px;background:#070B1E;border-radius:16px;padding:26px 34px;color:#fff;display:flex;align-items:center;gap:26px;">
  <div style="min-width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#F97316,#A855F7);display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;color:#fff;">?</div>
  <div>
    <div style="font-size:15px;letter-spacing:2px;color:#00D4FF;font-weight:800;">¿POR QUÉ ESTE TEMA?</div>
    <div style="font-size:23px;font-weight:700;margin-top:4px;">Abrir la caja negra de la IA desde 2.º semestre, <span class="rust">sin librerías externas</span>.</div>
  </div>
</div>''', num=2))

# ---------- SLIDE 3: EQUIPO ----------
S.append(slide("light", '''
<h2>Equipo — Grupo SH</h2>
<div style="display:flex;gap:24px;margin-top:34px;">
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:18px;padding:24px;box-shadow:0 3px 12px rgba(19,27,46,0.07);">
    <div style="display:flex;align-items:center;gap:14px;">
      <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#F97316,#C2410C);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;">RM</div>
      <div>
        <div style="font-size:19px;font-weight:800;line-height:1.2;">Ronal Miranda Vasquez</div>
        <div style="font-size:13.5px;color:#C2410C;font-weight:700;">Líder · Investigador · Expositor</div>
      </div>
    </div>
    <div style="margin-top:14px;font-size:14.5px;color:#33415C;line-height:1.6;">
      Reg. <b>226159787</b> · Ing. Informática<br>ORCID <b>0009-0003-9735-4920</b>
    </div>
  </div>
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:18px;padding:24px;box-shadow:0 3px 12px rgba(19,27,46,0.07);">
    <div style="display:flex;align-items:center;gap:14px;">
      <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#6366F1,#A855F7);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;">ON</div>
      <div>
        <div style="font-size:19px;font-weight:800;line-height:1.2;">Oscar Alejandro Nava Orihuela</div>
        <div style="font-size:13.5px;color:#6366F1;font-weight:700;">Investigador · Expositor</div>
      </div>
    </div>
    <div style="margin-top:14px;font-size:14.5px;color:#33415C;line-height:1.6;">
      Reg. <b>226037215</b> · Ing. Informática<br>ORCID <b>0009-0001-0485-3030</b>
    </div>
  </div>
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:18px;padding:24px;box-shadow:0 3px 12px rgba(19,27,46,0.07);">
    <div style="display:flex;align-items:center;gap:14px;">
      <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#00D4FF,#6366F1);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;">AC</div>
      <div>
        <div style="font-size:19px;font-weight:800;line-height:1.2;">Alejandro Copa Machaca</div>
        <div style="font-size:13.5px;color:#00b4d8;font-weight:700;">Investigador · Expositor</div>
      </div>
    </div>
    <div style="margin-top:14px;font-size:14.5px;color:#33415C;line-height:1.6;">
      Reg. <b>226035921</b> · Ing. en Sistemas<br>ORCID <b>0009-0002-2765-3629</b>
    </div>
  </div>
</div>
<div style="margin-top:30px;text-align:center;font-size:17px;color:#5B6B8C;">Programación 1 — INF120 · Grupo SH · Tutor: <b style="color:#131B2E;">MSc. Ing. Víctor Hugo Acosta Ortega</b></div>''', num=3))

# ---------- SLIDE 4: CONTEXTO ----------
S.append(slide("light", f'''
<h2>Contexto y el proyecto en un vistazo</h2>
<div style="display:flex;gap:24px;margin-top:4px;align-items:center;">
  <div style="flex:1.1;">{svg_embudo()}</div>
  <div style="flex:1;display:flex;flex-direction:column;gap:18px;">
    <div style="background:#070B1E;border-radius:16px;padding:18px 26px;color:#fff;display:flex;align-items:center;gap:22px;">
      <div class="kpi"><div class="v accent">0</div></div>
      <div style="font-size:19px;">librerías externas<br>de Machine Learning</div>
    </div>
    <div style="background:#070B1E;border-radius:16px;padding:18px 26px;color:#fff;display:flex;align-items:center;gap:22px;">
      <div class="kpi"><div class="v" style="color:#A855F7;">499.7<span style="font-size:24px;"> KiB</span></div></div>
      <div style="font-size:19px;">tamaño total del binario<br>compilado</div>
    </div>
    <div style="background:#070B1E;border-radius:16px;padding:18px 26px;color:#fff;display:flex;align-items:center;gap:22px;">
      <div class="kpi"><div class="v" style="color:#F97316;">7.34<span style="font-size:24px;"> ms</span></div></div>
      <div style="font-size:19px;">cómputo completo<br>sin GPU</div>
    </div>
  </div>
</div>''', num=4))

# ---------- SLIDE 5: ARBOL ----------
S.append(slide("light", f'''
<h2>El problema, como un árbol</h2>
<div style="display:flex;gap:20px;align-items:center;margin-top:-6px;">
  <div style="flex:1.15;">{svg_arbol()}</div>
  <div style="flex:1;display:flex;flex-direction:column;gap:16px;justify-content:center;">
    <div style="background:#EEF2FF;border-left:7px solid #6366F1;border-radius:12px;padding:18px 22px;">
      <div style="font-size:14px;font-weight:800;color:#4338CA;letter-spacing:1px;">PREGUNTA DE INVESTIGACIÓN</div>
      <div style="font-size:19px;font-weight:600;margin-top:5px;font-style:italic;">¿Cómo implementar una red desde cero en Rust integrando Programación 1, auditabilidad y eficiencia?</div>
    </div>
    <div style="display:flex;gap:12px;">
      <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;font-size:15px;"><b class="indigo" style="color:#6366F1;">Raíces</b> = las causas</div>
      <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;font-size:15px;"><b style="color:#A855F7;">Copa</b> = los efectos</div>
    </div>
  </div>
</div>''', num=5))

# ---------- SLIDE 6: OBJETIVOS ----------
S.append(slide("light", f'''
<h2>Objetivos — 6 de 6 completados</h2>
<div style="background:#070B1E;border-radius:14px;padding:16px 24px;color:#fff;margin:4px 0 10px 0;">
  <span style="font-size:14px;letter-spacing:2px;color:#00D4FF;font-weight:800;">OBJETIVO GENERAL&nbsp;&nbsp;</span>
  <span style="font-size:19px;font-weight:600;">Una red neuronal desde cero en Rust puro, auditable y que aprende de verdad.</span>
</div>
<div style="margin-top:-8px;">{svg_escalera()}</div>''', num=6))

# ---------- SLIDE 7: NEURONA ----------
S.append(slide("light", f'''
<h2>Cómo aprende una neurona</h2>
<div style="margin-top:14px;">{svg_neurona()}</div>
<div style="text-align:center;margin-top:10px;font-size:18px;color:#5B6B8C;">Predicción → error → ajuste. Repetido miles de épocas: <b style="color:#131B2E;">eso es aprender</b>.</div>''', num=7))

# ---------- SLIDE 8: ARQUITECTURA ----------
S.append(slide("light", f'''
<h2>Arquitectura en Rust puro</h2>
<div style="display:flex;gap:24px;align-items:center;margin-top:-4px;">
  <div style="flex:1.1;">{svg_torre()}</div>
  <div style="flex:1;text-align:center;">
    <img src="{FIG}/ferris.svg" style="height:120px;">
    <div style="font-size:15px;color:#5B6B8C;margin-bottom:14px;">Ferris, la mascota de Rust</div>
    <div style="display:flex;flex-direction:column;gap:11px;">
      <div style="background:#FFF7ED;border-left:7px solid #F97316;border-radius:12px;padding:13px 18px;font-size:19px;font-weight:700;text-align:left;">Sin GPU</div>
      <div style="background:#EEF2FF;border-left:7px solid #6366F1;border-radius:12px;padding:13px 18px;font-size:19px;font-weight:700;text-align:left;">Memoria segura</div>
      <div style="background:#F3E8FF;border-left:7px solid #A855F7;border-radius:12px;padding:13px 18px;font-size:19px;font-weight:700;text-align:left;">Velocidad nativa</div>
    </div>
  </div>
</div>''', num=8))

# ---------- SLIDE 9: DEMOS 1 Y 2 ----------
S.append(slide("light", f'''
<h2>Demos en vivo — 1 y 2</h2>
<div style="display:flex;gap:22px;margin-top:6px;">
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:16px;">
    <div style="display:flex;justify-content:space-between;align-items:baseline;">
      <div style="font-size:20px;font-weight:800;color:#6366F1;">Regresión y = 2x</div>
      <div style="font-size:15px;color:#5B6B8C;">1151 épocas</div>
    </div>
    <img class="fig" src="{FIG}/fig12_oficial_lineal.png" style="max-width:100%;max-height:330px;margin-top:6px;">
    <div style="display:flex;justify-content:center;gap:20px;margin-top:8px;align-items:baseline;">
      <span style="font-size:36px;font-weight:800;color:#6366F1;">MSE 9.5×10⁻¹³</span>
      <span style="font-size:19px;color:#33415C;">w = <b>1.9999996</b></span>
    </div>
  </div>
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:16px;">
    <div style="display:flex;justify-content:space-between;align-items:baseline;">
      <div style="font-size:20px;font-weight:800;color:#A855F7;">Clasificador booleano</div>
      <div style="font-size:15px;color:#5B6B8C;">0 → falso · 1 → verdadero</div>
    </div>
    <img class="fig" src="{FIG}/fig13_oficial_booleano.png" style="max-width:100%;max-height:330px;margin-top:6px;">
    <div style="display:flex;justify-content:center;gap:20px;margin-top:8px;align-items:baseline;">
      <span style="font-size:36px;font-weight:800;color:#A855F7;">100 %</span>
      <span style="font-size:19px;color:#33415C;">p = <b>0.97</b> vs <b>0.05</b></span>
    </div>
  </div>
</div>''', num=9))

# ---------- SLIDE 10: DEMO 3 ----------
S.append(slide("light", f'''
<h2>Demo estrella — reconoce vocales 5×5</h2>
<div style="text-align:center;margin-top:-4px;">
  <img class="fig" src="{FIG}/fig_flujo_vocal.png" style="max-width:97%;max-height:455px;">
</div>
<div style="display:flex;justify-content:center;gap:26px;margin-top:10px;">
  <div style="background:#070B1E;border-radius:16px;padding:12px 34px;text-align:center;">
    <span style="font-size:38px;font-weight:800;color:#00D4FF;">99.32 %</span>
    <span style="font-size:17px;color:#C6D2E8;">&nbsp;confianza en la vocal «a»</span>
  </div>
  <div style="background:#070B1E;border-radius:16px;padding:12px 34px;text-align:center;">
    <span style="font-size:38px;font-weight:800;color:#F97316;">7.34 ms</span>
    <span style="font-size:17px;color:#C6D2E8;">&nbsp;de cómputo total</span>
  </div>
</div>''', num=10))

# ---------- SLIDE 11: VALIDACION ----------
S.append(slide("light", f'''
<h2>Validación — XOR y vocales con ruido</h2>
<div style="display:flex;gap:22px;margin-top:4px;">
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:14px;text-align:center;">
    <div style="font-size:19px;font-weight:800;color:#6366F1;margin-bottom:4px;">Fronteras de decisión XOR</div>
    <img class="fig" src="{FIG}/fig06_exp2_xor_frontera.png" style="max-width:100%;max-height:380px;">
    <div style="font-size:16.5px;margin-top:4px;">Perceptrón <b style="color:#dc2626;">25 %</b> · Multicapa 2-4-1 <b style="color:#059669;">100 %</b></div>
  </div>
  <div style="flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:14px;text-align:center;">
    <div style="font-size:19px;font-weight:800;color:#A855F7;margin-bottom:4px;">Vocales con ruido — generalización</div>
    <img class="fig" src="{FIG}/fig09_exp3_matriz_confusion.png" style="max-width:100%;max-height:380px;">
    <div style="font-size:16.5px;margin-top:4px;"><b style="color:#059669;">97.6 %</b> en 250 muestras de prueba</div>
  </div>
</div>
<div style="background:#070B1E;border-radius:14px;margin-top:12px;padding:13px;text-align:center;color:#fff;font-size:20px;font-weight:700;">
  <span class="accent" style="font-size:26px;">52 + 30</span> pruebas automatizadas aprobadas — con <i>gradient checking</i>
</div>''', num=11))

# ---------- SLIDE 12: SOFTWARE ----------
S.append(slide("light", f'''
<h2>Software, herramientas e IA generativa</h2>
<div style="display:flex;gap:24px;margin-top:8px;">
  <div style="flex:0.85;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:18px;text-align:center;">
    <div style="font-size:15px;font-weight:800;color:#6366F1;letter-spacing:1px;">CÓDIGO COMPLETO — QR</div>
    <img src="{FIG}/qr_repositorio.png" style="width:185px;margin:10px auto;display:block;">
    <div style="font-size:14.5px;font-family:monospace;">github.com/lanorrron/neural-network</div>
    <div style="font-size:14px;font-family:monospace;background:#070B1E;color:#98c379;border-radius:10px;padding:9px;margin-top:10px;">cargo run --release -- vocal a</div>
  </div>
  <div style="flex:1.15;display:flex;flex-direction:column;gap:14px;">
    <div style="background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:16px;">
      <div style="font-size:15px;font-weight:800;color:#6366F1;letter-spacing:1px;margin-bottom:10px;">HERRAMIENTAS</div>
      <div style="display:flex;flex-wrap:wrap;gap:9px;">
        ''' + "".join(f'<span style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:22px;padding:7px 16px;font-size:16.5px;font-weight:700;">{h}</span>'
        for h in ["Rust / Cargo","GitHub","Python","LaTeX","draw.io","Zotero + OnlyOffice"]) + '''
      </div>
    </div>
    <div style="background:linear-gradient(135deg,#070B1E,#2a1a52);border-radius:16px;padding:16px 20px;color:#fff;">
      <div style="font-size:15px;font-weight:800;color:#A855F7;letter-spacing:1px;">IA GENERATIVA — USO ÉTICO</div>
      <div style="font-size:18px;margin-top:7px;line-height:1.45;"><b>Gemini & Devin</b> · apoyo en diseño visual y estructura editorial</div>
      <div style="font-size:18px;color:#00D4FF;font-weight:700;margin-top:5px;">Matemática y ejecución: 100 % verificadas por el equipo</div>
    </div>
  </div>
</div>''', num=12))

# ---------- SLIDE 13: CIERRE ----------
S.append(slide("dark", f'''
<div style="text-align:center;margin-top:26px;">
  <img src="{RN}/logo_rn_oscuro.svg" style="height:130px;">
  <div style="font-size:30px;font-weight:800;margin-top:16px;"><span class="accent">Analiza</span> · <span class="purp">Aprende</span> · <span class="rust">Predice</span></div>
</div>
<div style="display:flex;gap:18px;margin-top:36px;">
  <div style="flex:1;background:rgba(255,255,255,0.06);border:1px solid rgba(0,212,255,0.3);border-radius:16px;padding:20px;text-align:center;">
    <div style="font-size:44px;font-weight:800;color:#00D4FF;">6/6</div>
    <div style="font-size:17px;margin-top:4px;">objetivos<br>cumplidos</div>
  </div>
  <div style="flex:1;background:rgba(255,255,255,0.06);border:1px solid rgba(168,85,247,0.4);border-radius:16px;padding:20px;text-align:center;">
    <div style="font-size:44px;font-weight:800;color:#A855F7;">499.7<span style="font-size:20px;"> KiB</span></div>
    <div style="font-size:17px;margin-top:4px;">IA real<br>sin GPU</div>
  </div>
  <div style="flex:1;background:rgba(255,255,255,0.06);border:1px solid rgba(249,115,22,0.4);border-radius:16px;padding:20px;text-align:center;">
    <div style="font-size:44px;font-weight:800;color:#F97316;">INF120</div>
    <div style="font-size:17px;margin-top:4px;">laboratorio abierto<br>a futuros semilleros</div>
  </div>
</div>
<div style="text-align:center;margin-top:44px;">
  <div style="font-size:27px;font-weight:700;color:#fff;">Muchas gracias</div>
  <div style="font-size:14px;color:#8FA0C0;margin-top:8px;">Proyecto N.º 128 · Programación 1 — INF120 · Grupo SH · FICCT — UAGRM · 2026</div>
</div>''', num=13))

html = "<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + CSS + "</style></head><body>" + "\n".join(S) + "</body></html>"
(BASE / "diapositivas.html").write_text(html)

def chrome():
    for c in ["brave-browser", "google-chrome", "chromium-browser", "chromium"]:
        if shutil.which(c):
            return shutil.which(c)
    raise RuntimeError("no chrome")

subprocess.run([chrome(), "--headless=new", "--disable-gpu", "--allow-file-access-from-files",
                "--no-pdf-header-footer", f"--print-to-pdf={OUT}",
                (BASE / "diapositivas.html").as_uri()], check=True, capture_output=True)
print("PDF generado")
