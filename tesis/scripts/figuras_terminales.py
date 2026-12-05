"""Figuras didacticas: esquema entrada-calculo-salida + tarjeta de terminal con salida real."""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
import numpy as np

PLOMO = '#9A3412'; MARINO = '#C2410C'; PIZARRA = '#111827'; CLARO = '#FFF7ED'; TEXTO = '#111827'
plt.rcParams['font.family'] = 'DejaVu Sans'
MONO = 'DejaVu Sans Mono'

def caja(ax, x, y, w, h, titulo, lineas, fc=CLARO, ec=MARINO):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.008,rounding_size=0.03',
                                fc=fc, ec=ec, lw=1.6, mutation_aspect=0.5))
    ax.text(x + w/2, y + h - 0.045, titulo, ha='center', va='top', fontsize=10.5,
            fontweight='bold', color=MARINO)
    ax.text(x + 0.012, y + h - 0.16, lineas, ha='left', va='top', fontsize=8.4,
            color=TEXTO, linespacing=1.42)

def flecha(ax, x1, y1, x2, y2):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle='-|>', mutation_scale=14,
                                 lw=1.8, color=PLOMO))

def terminal(ax, x, y, w, h, titulo, lineas):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.008,rounding_size=0.025',
                                fc=PIZARRA, ec='#9A3412', lw=1.4, mutation_aspect=0.5))
    for i, c in enumerate(['#e06c60', '#e5c07b', '#FB923C']):
        ax.add_patch(plt.Circle((x + 0.022 + i*0.022, y + h - 0.045), 0.011, color=c, zorder=5))
    ax.text(x + w - 0.018, y + h - 0.058, titulo, ha='right', va='top', fontsize=7.8,
            color='#FDBA74', family=MONO)
    yy = y + h - 0.105
    for ln in lineas:
        col = '#F3F4F6'
        if ln.startswith('$'): col = '#FB923C'
        elif ln.startswith('  ·'): col = '#9CA3AF'
        elif 'Meta alcanzada: true' in ln or 'reconoce' in ln or 'clasificado' in ln: col = '#FDBA74'
        ax.text(x + 0.018, yy, ln, ha='left', va='top', fontsize=7.2, color=col,
                family=MONO, zorder=5)
        yy -= 0.0485

def lienzo(ancho=11.6, alto=4.8):
    fig, ax = plt.subplots(figsize=(ancho, alto), dpi=300)
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis('off')
    fig.subplots_adjust(left=0.01, right=0.99, top=0.99, bottom=0.01)
    return fig, ax

# ---------------- LINEAL ----------------
fig, ax = lienzo()
ax.text(0.015, 0.97, 'Experimento 1 — Regresión lineal  y = 2x', fontsize=12.5,
        fontweight='bold', color=MARINO, va='top')
caja(ax, 0.015, 0.15, 0.17, 0.68, 'ENTRADA', 'x ∈ {1, 2, 3,\n  4, 7, 8}\n\nobjetivo:\ny = 2x')
caja(ax, 0.22, 0.15, 0.20, 0.68, 'CÁLCULO', '1 neurona lineal\nŷ = w·x + b\n\ndescenso de\ngradiente sobre\nMSE, α = 0.02')
caja(ax, 0.455, 0.15, 0.155, 0.68, 'SALIDA', 'peso w y\nbias b\nfinal,\npredicciones\npor época')
flecha(ax, 0.19, 0.49, 0.215, 0.49); flecha(ax, 0.425, 0.49, 0.45, 0.49)
terminal(ax, 0.635, 0.06, 0.35, 0.86, 'cargo run --release -- lineal', [
 '$ cargo run --release -- lineal',
 'Experimento: aprender y = 2x',
 'Época    0 | peso = 0.0000000 | bias = 0.0000000',
 '           | MSE = 95.333335876464844',
 '  ·',
 '  ·',
 'Época 1151 | peso = 1.9999996 | bias = 0.0000019',
 '           | MSE = 0.000000000000947',
 ' 1 | esperado  2.000 | predicción 2.00000',
 ' 8 | esperado 16.000 | predicción 16.00000',
 '',
 'Entrenamiento terminado en 1151 épocas.',
 'Meta alcanzada: true (MSE = 9.47e-13)'])
fig.savefig('figuras/fig_terminal_lineal.png', dpi=300, facecolor='white')
plt.close(fig)

# ---------------- BOOLEANO ----------------
fig, ax = lienzo()
ax.text(0.015, 0.97, 'Experimento 2 — Clasificación booleana (falso / verdadero)', fontsize=12.5,
        fontweight='bold', color=MARINO, va='top')
caja(ax, 0.015, 0.15, 0.17, 0.68, 'ENTRADA', 'bits de\nentrenamiento:\n0 → falso\n1 → verdadero')
caja(ax, 0.22, 0.15, 0.20, 0.68, 'CÁLCULO', '1 neurona con\nsigmoid σ(z)\n\ndescenso de\ngradiente, 250\népocas, umbral 0.5')
caja(ax, 0.455, 0.15, 0.155, 0.68, 'SALIDA', 'probabilidad\nde verdadero\ny clase\npor entrada')
flecha(ax, 0.19, 0.49, 0.215, 0.49); flecha(ax, 0.425, 0.49, 0.45, 0.49)
terminal(ax, 0.635, 0.06, 0.35, 0.86, 'cargo run --release -- booleano', [
 '$ cargo run --release -- booleano',
 'Experimento: clasificar falso (0) y',
 'verdadero (1) — sigmoid, umbral 0.5',
 'Época   1 | ∇w=-0.250000 ∇b=+0.000000',
 '   w: +0.000000 → +0.125000',
 '  ·',
 '  ·',
 'Época 250 | w: +6.299379 → +6.307747',
 '           b: -2.936351 → -2.940580',
 '',
 'Predicciones finales:',
 'Entrada 0 | esp. falso     | p=0.0502',
 '  → clasificado: falso',
 'Entrada 1 | esp. verdadero | p=0.9667',
 '  → clasificado: verdadero'])
fig.savefig('figuras/fig_terminal_booleano.png', dpi=300, facecolor='white')
plt.close(fig)

# ---------------- VOCAL ----------------
fig, ax = lienzo()
ax.text(0.015, 0.97, 'Experimento 3 — Reconocimiento de la vocal «a» (patrones 5×5)', fontsize=12.5,
        fontweight='bold', color=MARINO, va='top')
caja(ax, 0.015, 0.15, 0.17, 0.68, 'ENTRADA', 'vocal digitada\npor el usuario\n\npatrón binario\n5×5 → vector de\n25 entradas')
caja(ax, 0.22, 0.15, 0.20, 0.68, 'CÁLCULO', '5 neuronas con\nsoftmax estable\n\nentrenamiento\n500 épocas por\nlote completo')
caja(ax, 0.455, 0.15, 0.155, 0.68, 'SALIDA', 'probabilidades\npor clase\nA, E, I,\nO, U')
flecha(ax, 0.19, 0.49, 0.215, 0.49); flecha(ax, 0.425, 0.49, 0.45, 0.49)
terminal(ax, 0.635, 0.06, 0.35, 0.86, 'cargo run --release -- a', [
 '$ cargo run --release -- a',
 'Vocal recibida: A',
 'Patrón usado internamente:',
 '  .###.',
 '  #...#',
 '  #####',
 '  #...#',
 '  #...#',
 '',
 'La red reconoce la vocal: A',
 'Probabilidades:',
 '  A: 99.32%   E: 0.36%',
 '  I:  0.01%   O: 0.30%   U: 0.01%'])
fig.savefig('figuras/fig_terminal_vocal.png', dpi=300, facecolor='white')
plt.close(fig)

# ---------------- DATOS VOCALES ----------------
pats = {
 'A': [".###.", "#...#", "#####", "#...#", "#...#"],
 'E': ["#####", "#....", "####.", "#....", "#####"],
 'I': ["#####", "..#..", "..#..", "..#..", "#####"],
 'O': [".###.", "#...#", "#...#", "#...#", ".###."],
 'U': ["#...#", "#...#", "#...#", "#...#", ".###."],
}
fig, ax = plt.subplots(figsize=(10.8, 3.8), dpi=300)
ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis('off')
fig.subplots_adjust(left=0.01, right=0.99, top=0.99, bottom=0.01)
ax.text(0.012, 0.95, 'Codificación de las vocales: patrón 5×5 → vector de 25 entradas', fontsize=12,
        fontweight='bold', color=MARINO, va='top')
x0 = 0.02
for k, (vocal, filas) in enumerate(pats.items()):
    gx = x0 + k * 0.112
    ax.text(gx + 0.043, 0.81, vocal, ha='center', fontsize=11.5, fontweight='bold', color=PLOMO)
    cell = 0.0165
    for i, fila in enumerate(filas):
        for j, ch in enumerate(fila):
            col = MARINO if ch == '#' else CLARO
            ax.add_patch(plt.Rectangle((gx + j*cell, 0.60 - i*cell*2.95), cell*0.92, cell*2.75,
                                       fc=col, ec='#E5E7EB', lw=0.5))
ax.annotate('', xy=(0.59, 0.55), xytext=(0.568, 0.55),
            arrowprops=dict(arrowstyle='-|>', lw=2.0, color=PLOMO))
bx = 0.602
ax.add_patch(FancyBboxPatch((bx, 0.25), 0.372, 0.54, boxstyle='round,pad=0.012,rounding_size=0.02',
                            fc=CLARO, ec=MARINO, lw=1.3, mutation_aspect=0.6))
ax.text(bx + 0.016, 0.73, 'Aplanado fila por fila (encode)', fontsize=9.5, fontweight='bold', color=MARINO, va='center')
ax.text(bx + 0.016, 0.58, 'fila 0: . # # # .   →  0 1 1 1 0\nfila 1: # . . . #   →  1 0 0 0 1\nfila 2: # # # # #   →  1 1 1 1 1\n      ...\nvector final: x ∈ {0, 1}²⁵  (25 entradas)', fontsize=7.6,
        family=MONO, color=TEXTO, va='center', linespacing=1.55)
ax.text(bx + 0.016, 0.33, 'Validación: solo A, E, I, O, U; cualquier otra entrada\ndevuelve un error controlado (Result), sin interrumpir el programa.',
        fontsize=7.6, color='#4B5563', va='center', linespacing=1.45)
ax.text(0.02, 0.14, 'Los cinco patrones se dibujan como arreglos de tamaño fijo [[&str; 5]; 5]; el símbolo # representa un píxel\nencendido (1) y el punto, un píxel apagado (0). El recorrido por filas es el mismo que se enseña para matrices en la asignatura.',
        fontsize=8.2, color='#4B5563', va='top', linespacing=1.48)
fig.savefig('figuras/fig_datos_vocales.png', dpi=300, facecolor='white')
plt.close(fig)
print('4 figuras OK')
