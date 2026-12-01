"""Diapositivas oficiales Proy-128 — 12 slides 16:9 (1280x720) -> PDF con Chrome headless."""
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
body { font-family: 'DejaVu Sans', 'Liberation Sans', sans-serif; }
.slide { width:1280px; height:720px; page-break-after:always; overflow:hidden; position:relative; padding:44px 60px; }
.slide.dark { background:#070B1E; color:#E7ECF5; }
.slide.light { background:#F8FAFC; color:#131B2E; }
.accent { color:#00D4FF; }
.purp { color:#A855F7; }
.indigo { color:#6366F1; }
.rust { color:#F97316; }
h1 { font-size:52px; font-weight:800; letter-spacing:-0.5px; }
h2 { font-size:30px; font-weight:800; margin-bottom:14px; }
h2 .n { display:inline-block; min-width:44px; height:44px; line-height:44px; text-align:center; border-radius:11px;
        background:linear-gradient(135deg,#6366F1,#A855F7); color:#fff; font-size:22px; margin-right:12px; vertical-align:2px; }
.light h2 { color:#131B2E; border-bottom:3px solid #6366F1; padding-bottom:8px; }
.kicker { font-size:13px; letter-spacing:2.5px; text-transform:uppercase; color:#00D4FF; font-weight:700; margin-bottom:6px; }
.light .kicker { color:#6366F1; }
ul.b { list-style:none; }
ul.b li { font-size:17px; padding-left:24px; position:relative; margin-bottom:9px; line-height:1.32; }
ul.b li::before { content:"▸"; position:absolute; left:0; color:#00D4FF; font-weight:800; }
.light ul.b li::before { color:#6366F1; }
ul.b li b { color:inherit; }
.grid { display:flex; gap:18px; }
.card { border-radius:14px; padding:16px 18px; }
.dark .card { background:rgba(255,255,255,0.05); border:1px solid rgba(0,212,255,0.25); }
.light .card { background:#fff; border:1px solid #E2E8F0; box-shadow:0 2px 8px rgba(19,27,46,0.06); }
.kpi { text-align:center; }
.kpi .v { font-size:34px; font-weight:800; }
.kpi .l { font-size:12.5px; opacity:0.85; margin-top:2px; line-height:1.25; }
img.fig { display:block; }
.tag { display:inline-block; font-size:11px; font-weight:700; padding:3px 10px; border-radius:20px; background:#065f46; color:#d1fae5; letter-spacing:0.6px; }
.foot { position:absolute; bottom:16px; left:60px; right:60px; font-size:10.5px; opacity:0.55; display:flex; justify-content:space-between; }
.logos img { object-fit:contain; }
"""

def slide(cls, inner, num=None, total=12, dark=False):
    foot = ""
    if num:
        foot = f'<div class="foot"><span>Redes Neuronales desde Cero — Proyecto N.º 128</span><span>{num} / {total}</span></div>'
    return f'<div class="slide {cls}">{inner}{foot}</div>'

S = []

# ---------- SLIDE 1: PORTADA ----------
S.append(slide("dark", f'''
<div style="display:flex;align-items:center;gap:26px;margin-bottom:20px;">
  <img src="{LOG}/logo_uagrm.jpeg" style="height:64px;border-radius:8px;">
  <img src="{LOG}/logo_ficct_escudo_transparente.png" style="height:74px;">
  <img src="{LOG}/logo_iicct.jpeg" style="height:64px;border-radius:8px;">
  <div style="flex:1"></div>
  <img src="{RN}/logo_rn_claro.svg" style="height:92px;">
</div>
<div style="text-align:center;margin-top:44px;">
  <div class="kicker" style="font-size:15px;">Feria Facultativa de Proyectos de Investigación y Emprendimiento · FICCT 2-2026</div>
  <h1 style="margin:14px 0 6px 0;">Redes Neuronales <span class="accent">desde Cero</span></h1>
  <div style="font-size:19px;color:#9FB2D0;margin-bottom:22px;">Una red neuronal artificial implementada en <span class="rust" style="font-weight:700;">Rust puro</span>, sin librerías externas de Machine Learning</div>
  <div style="display:inline-block;background:linear-gradient(135deg,#6366F1,#A855F7);border-radius:12px;padding:10px 34px;font-size:23px;font-weight:800;">Proyecto N.º 128</div>
</div>
<div style="position:absolute;bottom:52px;left:60px;right:60px;">
  <div class="grid" style="justify-content:center;text-align:center;font-size:14.5px;color:#C6D2E8;">
    <div><b style="color:#00D4FF;">Área:</b> Programación &nbsp;·&nbsp; <b style="color:#00D4FF;">Categoría:</b> Básico</div>
    <div><b style="color:#00D4FF;">Materia:</b> Programación 1 — INF120 · Grupo SH</div>
  </div>
  <div style="text-align:center;margin-top:12px;font-size:14.5px;color:#C6D2E8;">
    <b style="color:#fff;">Integrantes:</b> Oscar Alejandro Nava Orihuela · Alejandro Copa Machaca<br>
    <b style="color:#fff;">Docente tutor:</b> MSc. Ing. Víctor Hugo Acosta Ortega &nbsp;·&nbsp; <b style="color:#fff;">Coordinador IICCT:</b> MSc. Edwin Vargas Yapura<br>
    <span style="color:#8FA0C0;font-size:13px;">Santa Cruz de la Sierra — Bolivia, 2026</span>
  </div>
</div>''', num=1))

# ---------- SLIDE 2: SUMARIO Y MOTIVACION ----------
S.append(slide("light", '''
<h2><span class="n">∑</span>Sumario y motivación</h2>
<div style="display:flex;gap:26px;margin-top:14px;">
  <div style="flex:1.05;">
    <div class="grid" style="flex-wrap:wrap;gap:12px;">
      ''' + "".join(f'''<div class="card" style="width:47%;display:flex;align-items:center;gap:11px;padding:11px 14px;">
        <div style="min-width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,#6366F1,#A855F7);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:16px;">{i}</div>
        <div style="font-size:15.5px;font-weight:600;color:#131B2E;">{t}</div></div>''' for i, t in enumerate([
        "Equipo y contexto del proyecto", "Problema y pregunta de investigación", "Objetivos (general y específicos)",
        "Fundamentos: cómo aprende una neurona", "Arquitectura en Rust puro", "Experimentos oficiales en vivo",
        "Validación extendida (XOR y ruido)", "Software, herramientas e IA generativa", "Conclusiones y próximos pasos"], 1)) + '''
    </div>
  </div>
  <div style="flex:0.95;">
    <div class="card" style="border-left:6px solid #F97316;background:#FFF7ED;height:100%;">
      <div style="font-size:20px;font-weight:800;color:#C2410C;margin-bottom:10px;">¿Por qué elegimos este tema?</div>
      <ul class="b">
        <li>Romper la <b>«caja negra»</b> de la inteligencia artificial desde 2.º semestre.</li>
        <li>Aplicar directamente <b>Programación 1, Álgebra Lineal y Cálculo</b> en un proyecto real.</li>
        <li>Demostrar que <b>Rust puro</b> basta: sin frameworks, sin GPU, sin dependencias externas.</li>
        <li>Comprender cada multiplicación, cada gradiente y cada época: <b>IA auditable</b>.</li>
      </ul>
    </div>
  </div>
</div>''', num=2))

# ---------- SLIDE 3: EQUIPO ----------
S.append(slide("light", f'''
<h2><span class="n">3</span>Equipo — Grupo SH</h2>
<div style="display:flex;gap:30px;margin-top:26px;">
  <div class="card" style="flex:1;padding:26px;">
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:14px;">
      <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#6366F1,#A855F7);color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;">ON</div>
      <div><div style="font-size:21px;font-weight:800;">Oscar Alejandro Nava Orihuela</div>
      <div style="font-size:13.5px;color:#5B6B8C;">Líder · Investigador · Expositor</div></div>
    </div>
    <ul class="b" style="font-size:15px;">
      <li>Registro <b>226037215</b> — Ingeniería Informática</li>
      <li>ORCID <b>0009-0001-0485-3030</b></li>
      <li>Motor complementario, auditoría del repositorio oficial y propuesta de limpieza</li>
    </ul>
  </div>
  <div class="card" style="flex:1;padding:26px;">
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:14px;">
      <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#00D4FF,#6366F1);color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;">AC</div>
      <div><div style="font-size:21px;font-weight:800;">Alejandro Copa Machaca</div>
      <div style="font-size:13.5px;color:#5B6B8C;">Investigador · Expositor</div></div>
    </div>
    <ul class="b" style="font-size:15px;">
      <li>Registro <b>226035921</b> — Ingeniería Informática</li>
      <li>ORCID <b>0009-0002-2765-3629</b></li>
      <li>Experimentos, pruebas unitarias, prueba de escritorio y material visual</li>
    </ul>
  </div>
</div>
<div class="card" style="margin-top:24px;background:#EEF2FF;border-left:6px solid #6366F1;">
  <span style="font-size:16px;"><b>Programación 1 — INF120 · Grupo SH</b> &nbsp;·&nbsp; Docente tutor: MSc. Ing. Víctor Hugo Acosta Ortega &nbsp;·&nbsp; Ambos integrantes dominan la exposición completa del proyecto.</span>
</div>''', num=3))

# ---------- SLIDE 4: CONTEXTO ----------
S.append(slide("light", '''
<h2><span class="n">4</span>Contexto y resumen visual</h2>
<div style="display:flex;gap:22px;margin-top:12px;">
  <div style="flex:1.15;">
    <div style="display:flex;flex-direction:column;gap:10px;">
      ''' + "".join(f'''<div class="card" style="display:flex;gap:13px;align-items:center;padding:11px 15px;">
        <div style="min-width:88px;font-size:12px;font-weight:800;color:{c};text-transform:uppercase;letter-spacing:0.5px;">{n}</div>
        <div style="font-size:14.5px;line-height:1.3;">{t}</div></div>''' for n, c, t in [
        ("Internacional", "#6366F1", "La IA crece más rápido que la comprensión de sus fundamentos (Stanford AI Index; UNESCO: brecha de capacidades en IA)."),
        ("Bolivia", "#A855F7", "La Ley N.º 164 promueve el software libre en el Estado: las herramientas abiertas son política nacional."),
        ("Santa Cruz", "#00b4d8", "Ecosistema tecnológico en crecimiento que demanda ingenieros con base matemática sólida."),
        ("FICCT", "#F97316", "Estudiantes de primeros semestres usan IA como «caja negra» sin comprender su matemática."),
      ]) + '''
    </div>
  </div>
  <div style="flex:1;">
    <div class="card" style="background:#070B1E;color:#fff;height:100%;display:flex;flex-direction:column;justify-content:center;">
      <div style="font-size:13px;letter-spacing:2px;color:#00D4FF;font-weight:700;text-align:center;margin-bottom:14px;">EL PROYECTO EN 3 CIFRAS</div>
      <div class="grid" style="justify-content:space-around;">
        <div class="kpi"><div class="v accent">0</div><div class="l">librerías externas<br>de ML</div></div>
        <div class="kpi"><div class="v" style="color:#A855F7;">499.7<span style="font-size:16px;"> KiB</span></div><div class="l">binario release<br>completo</div></div>
        <div class="kpi"><div class="v" style="color:#F97316;">7.34<span style="font-size:16px;"> ms</span></div><div class="l">cómputo total<br>sin GPU</div></div>
      </div>
      <div style="text-align:center;margin-top:16px;font-size:13.5px;color:#9FB2D0;">Una red neuronal completa, entrenada y explicable,<br>con las matemáticas de Programación 1.</div>
    </div>
  </div>
</div>''', num=4))

# ---------- SLIDE 5: PROBLEMA ----------
S.append(slide("light", f'''
<h2><span class="n">5</span>Planteamiento del problema</h2>
<div style="display:flex;gap:24px;margin-top:8px;">
  <div style="flex:1.35;text-align:center;">
    <img class="fig" src="{FIG}/diag01_arbol_problemas.png" style="max-width:100%;max-height:470px;margin:auto;">
    <div style="font-size:11.5px;color:#5B6B8C;margin-top:4px;">Árbol de problemas: causas, problema central y efectos</div>
  </div>
  <div style="flex:1;display:flex;flex-direction:column;gap:14px;justify-content:center;">
    <div class="card" style="border-left:6px solid #F97316;">
      <div style="font-size:13px;font-weight:800;color:#C2410C;text-transform:uppercase;letter-spacing:1px;">Problema central</div>
      <div style="font-size:16.5px;font-weight:600;margin-top:5px;">Las redes neuronales se enseñan como «caja negra»: se usan frameworks sin comprender la matemática que los sostiene.</div>
    </div>
    <div class="card" style="background:#EEF2FF;border-left:6px solid #6366F1;">
      <div style="font-size:13px;font-weight:800;color:#4338CA;text-transform:uppercase;letter-spacing:1px;">Pregunta de investigación</div>
      <div style="font-size:15.5px;margin-top:5px;font-style:italic;">¿De qué manera la implementación de una red neuronal desde cero en Rust integra los contenidos de Programación 1 con auditabilidad y eficiencia?</div>
    </div>
  </div>
</div>''', num=5))

# ---------- SLIDE 6: OBJETIVOS ----------
S.append(slide("light", '''
<h2><span class="n">6</span>Objetivos</h2>
<div class="card" style="background:linear-gradient(135deg,#070B1E,#1e2a52);color:#fff;margin:8px 0 18px 0;padding:18px 22px;">
  <div style="font-size:12.5px;letter-spacing:2px;color:#00D4FF;font-weight:800;">OBJETIVO GENERAL</div>
  <div style="font-size:18.5px;font-weight:600;margin-top:5px;">Implementar una red neuronal artificial desde cero en Rust puro —sin librerías externas— que aprenda de verdad y cuya matemática sea completamente auditable.</div>
</div>
<div class="grid" style="flex-wrap:wrap;">
  ''' + "".join(f'''<div class="card" style="width:31.5%;padding:13px 15px;">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <span style="font-size:13px;font-weight:800;color:#6366F1;">OE{i}</span><span class="tag">Completado</span></div>
    <div style="font-size:14px;margin-top:5px;line-height:1.3;">{t}</div></div>''' for i, t in enumerate([
    "Implementar álgebra lineal (matrices y vectores) en Rust desde cero",
    "Construir neurona, capa y red con activaciones Sigmoid, ReLU y softmax",
    "Programar descenso de gradiente y retropropagación multicapa",
    "Validar con experimentos reales: y=2x, booleano, vocales y XOR",
    "Verificar con pruebas unitarias y comprobación numérica de gradientes",
    "Documentar con rigor académico y material de divulgación para la feria"], 1)) + '''
</div>''', num=6))

# ---------- SLIDE 7: FUNDAMENTOS ----------
S.append(slide("light", f'''
<h2><span class="n">7</span>Cómo aprende una neurona</h2>
<div style="display:flex;gap:20px;margin-top:4px;align-items:center;">
  <div style="flex:1;text-align:center;">
    <img class="fig" src="{FIG}/fig_neurona_anatomia.png" style="max-width:100%;max-height:300px;margin:auto;">
    <div style="font-size:11.5px;color:#5B6B8C;">Anatomía: entradas, pesos, bias y activación</div>
  </div>
  <div style="flex:1.1;text-align:center;">
    <img class="fig" src="{FIG}/fig_ciclo_aprendizaje.png" style="max-width:100%;max-height:300px;margin:auto;">
    <div style="font-size:11.5px;color:#5B6B8C;">El ciclo de aprendizaje en 5 pasos</div>
  </div>
</div>
<div class="grid" style="margin-top:14px;">
  <div class="card" style="flex:1;"><b>Suma ponderada</b><br><span style="font-size:13.5px;">z = Σ wᵢxᵢ + b — Álgebra Lineal directa</span></div>
  <div class="card" style="flex:1;"><b>Activación</b><br><span style="font-size:13.5px;">Sigmoid, ReLU y softmax multiclase</span></div>
  <div class="card" style="flex:1;"><b>Error y gradiente</b><br><span style="font-size:13.5px;">MSE + regla de la cadena — Cálculo</span></div>
  <div class="card" style="flex:1;"><b>Descenso</b><br><span style="font-size:13.5px;">w ← w − α·∂L/∂w, época tras época</span></div>
</div>''', num=7))

# ---------- SLIDE 8: ARQUITECTURA ----------
S.append(slide("light", f'''
<h2><span class="n">8</span>Arquitectura en Rust puro</h2>
<div style="display:flex;gap:22px;margin-top:6px;">
  <div style="flex:1.5;text-align:center;">
    <img class="fig" src="{FIG}/diag02_arquitectura_rust.png" style="max-width:100%;max-height:430px;margin:auto;">
    <div style="font-size:11.5px;color:#5B6B8C;">Arquitectura modular del proyecto</div>
  </div>
  <div style="flex:1;display:flex;flex-direction:column;gap:10px;justify-content:center;">
    <div class="grid" style="flex-wrap:wrap;gap:9px;">
      ''' + "".join(f'''<div class="card" style="width:47%;padding:9px 12px;"><b style="color:#6366F1;font-family:monospace;">{m}</b><br><span style="font-size:12.5px;">{d}</span></div>'''
      for m, d in [("math","matrices y vectores genéricos"),("neural","neurona, capa y red"),("learning","MSE, gradiente, optimizador"),("experiments","lineal, booleano, vocales")]) + '''
    </div>
    <div class="card" style="border-left:6px solid #F97316;background:#FFF7ED;">
      <b style="color:#C2410C;">¿Por qué Rust?</b>
      <ul class="b" style="margin-top:5px;font-size:13.5px;">
        <li>Seguridad de memoria <b>sin recolector de basura</b></li>
        <li>Velocidad nativa comparable a C/C++</li>
        <li>El compilador audita cada referencia</li>
      </ul>
    </div>
  </div>
</div>''', num=8))

# ---------- SLIDE 9: EXPERIMENTOS ----------
S.append(slide("light", f'''
<h2><span class="n">9</span>Experimentos oficiales — resultados reales</h2>
<div style="display:flex;gap:16px;margin-top:6px;">
  <div style="flex:1;text-align:center;">
    <div style="font-size:14.5px;font-weight:800;color:#6366F1;">Exp. 1 — Regresión y = 2x</div>
    <img class="fig" src="{FIG}/fig12_oficial_lineal.png" style="max-width:100%;max-height:210px;margin:auto;">
    <div class="card" style="margin-top:6px;padding:8px;"><span style="font-size:13px;">MSE <b>9.47×10⁻¹³</b> · w = <b>1.9999996</b><br>meta en <b>1151 épocas</b></span></div>
  </div>
  <div style="flex:1;text-align:center;">
    <div style="font-size:14.5px;font-weight:800;color:#A855F7;">Exp. 2 — Clasificación booleana</div>
    <img class="fig" src="{FIG}/fig13_oficial_booleano.png" style="max-width:100%;max-height:210px;margin:auto;">
    <div class="card" style="margin-top:6px;padding:8px;"><span style="font-size:13px;">exactitud <b>100 %</b><br>p(1) = <b>0.97</b> vs p(0) = <b>0.05</b></span></div>
  </div>
  <div style="flex:1.25;text-align:center;">
    <div style="font-size:14.5px;font-weight:800;color:#F97316;">Exp. 3 — Vocales 5×5 con softmax</div>
    <img class="fig" src="{FIG}/fig_flujo_vocal.png" style="max-width:100%;max-height:210px;margin:auto;">
    <div class="card" style="margin-top:6px;padding:8px;"><span style="font-size:13px;">vocal «a» reconocida con <b>99.32 %</b><br>demo completa en <b>7.34 ms</b> de cómputo</span></div>
  </div>
</div>
<div class="card" style="margin-top:12px;background:#EEF2FF;text-align:center;">
  <span style="font-size:14.5px;">Las tres demos corren en vivo con <b style="font-family:monospace;">cargo run --release -- lineal | booleano | vocal a</b> — sin GPU, sin red, sin frameworks.</span>
</div>''', num=9))

# ---------- SLIDE 10: VALIDACION ----------
S.append(slide("light", f'''
<h2><span class="n">10</span>Validación extendida del motor complementario</h2>
<div style="display:flex;gap:16px;margin-top:6px;">
  <div style="flex:1;text-align:center;">
    <div style="font-size:14.5px;font-weight:800;color:#6366F1;">XOR: perceptrón vs multicapa</div>
    <img class="fig" src="{FIG}/fig06_exp2_xor_frontera.png" style="max-width:100%;max-height:225px;margin:auto;">
    <div class="card" style="margin-top:5px;padding:8px;"><span style="font-size:13px;">red 2-4-1: <b>100 %</b> exactitud<br>perceptrón simple: <b>25 %</b> (fracasa, como en 1969)</span></div>
  </div>
  <div style="flex:1;text-align:center;">
    <div style="font-size:14.5px;font-weight:800;color:#A855F7;">Vocales con ruido: generalización</div>
    <img class="fig" src="{FIG}/fig09_exp3_matriz_confusion.png" style="max-width:100%;max-height:225px;margin:auto;">
    <div class="card" style="margin-top:5px;padding:8px;"><span style="font-size:13px;"><b>97.6 %</b> en 250 muestras de prueba<br>con 1–5 píxeles invertidos</span></div>
  </div>
  <div style="flex:0.95;display:flex;flex-direction:column;gap:10px;justify-content:center;">
    <div class="card" style="text-align:center;background:#070B1E;color:#fff;">
      <div class="kpi"><div class="v accent">52</div><div class="l">pruebas automatizadas del motor<br>(valores a mano + gradient checking)</div></div>
    </div>
    <div class="card" style="text-align:center;background:#070B1E;color:#fff;">
      <div class="kpi"><div class="v" style="color:#A855F7;">30</div><div class="l">pruebas de la propuesta de limpieza<br>del repositorio oficial</div></div>
    </div>
    <div class="card" style="text-align:center;border-left:6px solid #F97316;">
      <span style="font-size:12.5px;">Verificación numérica de gradientes en redes 2-4-1, 3-5-4-2 y 25-10-5</span>
    </div>
  </div>
</div>''', num=10))

# ---------- SLIDE 11: SOFTWARE / HERRAMIENTAS / IA ----------
S.append(slide("light", f'''
<h2><span class="n">11</span>Software, herramientas e IA generativa</h2>
<div style="display:flex;gap:20px;margin-top:8px;">
  <div class="card" style="flex:0.9;text-align:center;padding:18px;">
    <div style="font-size:13px;font-weight:800;color:#6366F1;letter-spacing:1px;">ENLACE AL SOFTWARE</div>
    <img src="{FIG}/qr_repositorio.png" style="width:150px;margin:10px auto;display:block;">
    <div style="font-size:12.5px;font-family:monospace;line-height:1.5;">github.com/lanorrron/neural-network<br>github.com/Noxy-bit/Redes-Neuronales-Rust</div>
    <div style="font-size:11.5px;font-family:monospace;background:#F1F5F9;border-radius:8px;padding:7px;margin-top:8px;">cargo run --release --<br>lineal | booleano | vocal a</div>
  </div>
  <div style="flex:1.1;">
    <div class="card" style="margin-bottom:12px;">
      <div style="font-size:13px;font-weight:800;color:#6366F1;letter-spacing:1px;margin-bottom:8px;">HERRAMIENTAS</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        ''' + "".join(f'<span style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:20px;padding:5px 13px;font-size:13px;font-weight:600;">{h}</span>'
        for h in ["Rust + Cargo","Git & GitHub","LaTeX (XeLaTeX)","Python · matplotlib","draw.io","Zotero + OnlyOffice"]) + '''
      </div>
    </div>
    <div class="card" style="border-left:6px solid #A855F7;">
      <div style="font-size:13px;font-weight:800;color:#7E22CE;letter-spacing:1px;margin-bottom:6px;">USO DE IA GENERATIVA — ÉTICO Y TRANSPARENTE</div>
      <ul class="b" style="font-size:13.5px;">
        <li>Asistentes (<b>Gemini</b> y <b>Devin</b>) como apoyo en estructuración editorial, diseño del branding y automatización de scripts.</li>
        <li>La <b>autoría, la validación matemática y la verificación experimental</b> permanecen en el equipo.</li>
        <li>Toda métrica mostrada proviene de ejecuciones reales del binario.</li>
      </ul>
    </div>
  </div>
</div>''', num=11))

# ---------- SLIDE 12: CIERRE ----------
S.append(slide("dark", f'''
<h2 style="color:#fff;border-bottom:3px solid #00D4FF;padding-bottom:8px;"><span class="n">12</span>Conclusiones y próximos pasos</h2>
<div style="display:flex;gap:22px;margin-top:14px;">
  <div style="flex:1.35;">
    <div class="card" style="margin-bottom:12px;">
      <div style="font-size:12.5px;letter-spacing:2px;color:#00D4FF;font-weight:800;margin-bottom:8px;">CONCLUSIONES</div>
      <ul class="b">
        <li><b>6/6 objetivos completados:</b> la red aprende y generaliza, escrita íntegramente desde cero.</li>
        <li>La IA puede ser <b>auditable y eficiente sin GPU</b>: 499.7 KiB, 7.34 ms de cómputo.</li>
        <li>Programación 1 basta para abrir la caja negra: el proyecto es un <b>puente directo con INF120</b>.</li>
      </ul>
    </div>
    <div class="card">
      <div style="font-size:12.5px;letter-spacing:2px;color:#A855F7;font-weight:800;margin-bottom:8px;">PRÓXIMOS PASOS</div>
      <ul class="b">
        <li>Extender el reconocimiento a los dígitos <b>0–9</b> con el mismo motor.</li>
        <li>Proponer un <b>laboratorio abierto de INF120</b> para futuros semilleros.</li>
      </ul>
    </div>
  </div>
  <div style="flex:1;text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center;">
    <img src="{RN}/logo_rn_claro.svg" style="height:150px;">
    <div style="font-size:23px;font-weight:800;margin-top:14px;"><span class="accent">Analiza</span> · <span class="purp">Aprende</span> · <span class="rust">Predice</span></div>
    <div style="font-size:17px;color:#9FB2D0;margin-top:8px;">Muchas gracias</div>
    <div style="font-size:12.5px;color:#8FA0C0;margin-top:16px;">Proyecto N.º 128 · Programación 1 — INF120 · Grupo SH<br>FICCT — UAGRM · 2026</div>
  </div>
</div>''', num=12))

html = "<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + CSS + "</style></head><body>" + "\n".join(S) + "</body></html>"
(BASE / "diapositivas.html").write_text(html)

def chrome():
    for c in ["google-chrome", "chromium-browser", "chromium"]:
        if shutil.which(c):
            return shutil.which(c)
    raise RuntimeError("no chrome")

subprocess.run([chrome(), "--headless=new", "--disable-gpu", "--allow-file-access-from-files",
                "--no-pdf-header-footer", f"--print-to-pdf={OUT}",
                (BASE / "diapositivas.html").as_uri()], check=True, capture_output=True)
print("PDF generado:", OUT)
