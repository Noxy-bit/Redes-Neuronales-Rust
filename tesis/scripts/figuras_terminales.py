"""Figuras didacticas: esquema entrada-calculo-salida + tarjeta de terminal con salida real."""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
import numpy as np

PLOMO = '#37415c'; MARINO = '#1b3a6b'; PIZARRA = '#232a38'; CLARO = '#e8ecf3'
plt.rcParams['font.family'] = 'DejaVu Sans'
MONO = 'DejaVu Sans Mono'

def caja(ax, x, y, w, h, titulo, lineas, fc='white', ec=MARINO):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.008,rounding_size=0.03',
                                fc=fc, ec=ec, lw=1.4, mutation_aspect=0.5))
    ax.text(x + w/2, y + h - 0.055, titulo, ha='center', va='top', fontsize=8.5,
            fontweight='bold', color=MARINO)
    ax.text(x + 0.045, y + h - 0.16, lineas, ha='left', va='top', fontsize=7.2,
            color='#222222', linespacing=1.5)

def flecha(ax, x1, y1, x2, y2):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle='-|>', mutation_scale=13,
                                 lw=1.6, color=PLOMO))

def terminal(ax, x, y, w, h, titulo, lineas):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.008,rounding_size=0.025',
                                fc=PIZARRA, ec='#10141c', lw=1.2, mutation_aspect=0.5))
    for i, c in enumerate(['#e06c60', '#e5c07b', '#98c379']):
        ax.add_patch(plt.Circle((x + 0.05 + i*0.045, y + h - 0.045), 0.013, color=c, zorder=5))
    ax.text(x + w - 0.04, y + h - 0.062, titulo, ha='right', va='top', fontsize=7,
            color='#8a94a8', family=MONO)
    yy = y + h - 0.115
    for ln in lineas:
        col = '#d7e0ea'
        if ln.startswith('$'): col = '#98c379'
        elif ln.startswith('  ·'): col = '#6b7890' if False else '#6b7890'
        elif 'Meta alcanzada: true' in ln or 'reconoce' in ln or 'clasificado' in ln: col = '#98c379'
        ax.text(x + 0.045, yy, ln, ha='left', va='top', fontsize=6.4, color=col,
                family=MONO, zorder=5)
        yy -= 0.0475

def lienzo(ancho=11.4, alto=4.6):
    fig, ax = plt.subplots(figsize=(ancho, alto), dpi=300)
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis('off')
    fig.subplots_adjust(left=0.01, right=0.99, top=0.99, bottom=0.01)
    return fig, ax

# ---------------- LINEAL ----------------
fig, ax = lienzo()
ax.text(0.02, 0.97, 'Experimento 1 — Regresión lineal  y = 2x', fontsize=10.5,
        fontweight='bold', color=MARINO, va='top')
caja(ax, 0.015, 0.18, 0.16, 0.62, 'ENTRADA', 'x ∈ {1, 2, 3,\n  4, 7, 8}\n\nobjetivo:\ny = 2x')
caja(ax, 0.225, 0.18, 0.20, 0.62, 'CÁLCULO', '1 neurona lineal\nŷ = w·x + b\n\ndescenso de\ngradiente sobre\nMSE, lr = 0.01')
caja(ax, 0.475, 0.18, 0.14, 0.62, 'SALIDA', 'peso w y\nbias b\nfinal,\npredicciones\npor época')
flecha(ax, 0.178, 0.49, 0.222, 0.49); flecha(ax, 0.428, 0.49, 0.472, 0.49)
terminal(ax, 0.648, 0.09, 0.335, 0.82, 'cargo run --release -- lineal', [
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
ax.text(0.02, 0.97, 'Experimento 2 — Clasificación booleana (falso / verdadero)', fontsize=10.5,
        fontweight='bold', color=MARINO, va='top')
caja(ax, 0.015, 0.18, 0.16, 0.62, 'ENTRADA', 'bits de\nentrenamiento:\n0 → falso\n1 → verdadero')
caja(ax, 0.225, 0.18, 0.20, 0.62, 'CÁLCULO', '1 neurona con\nsigmoid σ(z)\n\ndescenso de\ngradiente, 250\népocas, umbral 0.5')
caja(ax, 0.475, 0.18, 0.14, 0.62, 'SALIDA', 'probabilidad\nde verdadero\ny clase\npor entrada')
flecha(ax, 0.178, 0.49, 0.222, 0.49); flecha(ax, 0.428, 0.49, 0.472, 0.49)
terminal(ax, 0.648, 0.09, 0.335, 0.82, 'cargo run --release -- booleano', [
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
ax.text(0.02, 0.97, 'Experimento 3 — Reconocimiento de la vocal «a» (patrones 5×5)', fontsize=10.5,
        fontweight='bold', color=MARINO, va='top')
caja(ax, 0.015, 0.18, 0.16, 0.62, 'ENTRADA', 'vocal digitada\npor el usuario\n\npatrón binario\n5×5 → vector de\n25 entradas')
caja(ax, 0.225, 0.18, 0.20, 0.62, 'CÁLCULO', '5 neuronas con\nsoftmax estable\n\nentrenamiento\n500 épocas por\nmini-lotes')
caja(ax, 0.475, 0.18, 0.14, 0.62, 'SALIDA', 'probabilidades\npor clase\nA, E, I,\nO, U')
flecha(ax, 0.178, 0.49, 0.222, 0.49); flecha(ax, 0.428, 0.49, 0.472, 0.49)
terminal(ax, 0.648, 0.09, 0.335, 0.82, 'cargo run --release -- a', [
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
fig, ax = plt.subplots(figsize=(10.6, 3.6), dpi=300)
ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis('off')
fig.subplots_adjust(left=0.01, right=0.99, top=0.99, bottom=0.01)
ax.text(0.012, 0.95, 'Codificación de las vocales: patrón 5×5 → vector de 25 entradas', fontsize=10,
        fontweight='bold', color=MARINO, va='top')
x0 = 0.02
for k, (vocal, filas) in enumerate(pats.items()):
    gx = x0 + k * 0.115
    ax.text(gx + 0.045, 0.82, vocal, ha='center', fontsize=10, fontweight='bold', color=PLOMO)
    cell = 0.0165
    for i, fila in enumerate(filas):
        for j, ch in enumerate(fila):
            col = MARINO if ch == '#' else '#eef1f6'
            ax.add_patch(plt.Rectangle((gx + j*cell, 0.60 - i*cell*2.95), cell*0.92, cell*2.75,
                                       fc=col, ec='white', lw=0.4))
ax.annotate('', xy=(0.62, 0.55), xytext=(0.595, 0.55),
            arrowprops=dict(arrowstyle='-|>', lw=1.8, color=PLOMO))
bx = 0.635
ax.add_patch(FancyBboxPatch((bx, 0.28), 0.355, 0.5, boxstyle='round,pad=0.015,rounding_size=0.02',
                            fc='#f4f6fa', ec=PLOMO, lw=1.1, mutation_aspect=0.6))
ax.text(bx + 0.02, 0.72, 'Aplanado fila por fila (encode)', fontsize=8, fontweight='bold', color=MARINO, va='center')
ax.text(bx + 0.02, 0.60, 'fila 0: . # # # .   →  0 1 1 1 0\nfila 1: # . . . #   →  1 0 0 0 1\nfila 2: # # # # #   →  1 1 1 1 1\n      ...\nvector final: x ∈ {0, 1}²⁵  (25 entradas)', fontsize=6.8,
        family=MONO, color='#222222', va='center', linespacing=1.6)
ax.text(bx + 0.02, 0.36, 'Validación: solo A, E, I, O, U; cualquier otra entrada\ndevuelve un error controlado (Result), sin interrumpir el programa.',
        fontsize=6.9, color='#444444', va='center', linespacing=1.5)
ax.text(0.02, 0.13, 'Los cinco patrones se dibujan como arreglos de tamaño fijo [[&str; 5]; 5]; el símbolo # representa un píxel\nencendido (1) y el punto, un píxel apagado (0). El recorrido por filas es el mismo que se enseña para matrices en la asignatura.',
        fontsize=7.2, color='#555555', va='top', linespacing=1.5)
fig.savefig('figuras/fig_datos_vocales.png', dpi=300, facecolor='white')
plt.close(fig)
print('4 figuras OK')
