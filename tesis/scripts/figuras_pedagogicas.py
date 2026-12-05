#!/usr/bin/env python3
"""Figuras pedagógicas de la tesis (300 DPI, paleta sobria: negro, gris pizarra y azul marino).

Genera en tesis/figuras/:
  - fig_neurona_anatomia.png    anatomía de la neurona (entradas, pesos, bias, suma, activación, salida)
  - fig_ciclo_aprendizaje.png   ciclo de aprendizaje en 5 pasos (inspirado en la explicación del líder)
  - fig_flujo_vocal.png         recorrido de una vocal 5x5 por la capa hasta las probabilidades softmax
"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Circle, FancyArrowPatch, FancyBboxPatch

NEGRO = "#111827"
GRIS = "#4B5563"
MARINO = "#C2410C"
ACENTO = "#9A3412"
GRIS_CLARO = "#FFF7ED"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "text.color": NEGRO,
    "axes.edgecolor": GRIS,
})

# ---------------------------------------------------------------- neurona
def neurona():
    fig, ax = plt.subplots(figsize=(9.2, 4.6), dpi=300)
    ax.set_xlim(0, 10); ax.set_ylim(0, 5); ax.axis("off")

    xs = [0.9, 0.9, 0.9]
    ys = [4.1, 2.5, 0.9]
    etiquetas = ["$x_1$", "$x_2$", "$x_3$"]
    pesos = ["$w_1$", "$w_2$", "$w_3$"]
    for x, y, et in zip(xs, ys, etiquetas):
        c = Circle((x, y), 0.32, facecolor=GRIS_CLARO, edgecolor=NEGRO, linewidth=1.2, zorder=3)
        ax.add_patch(c)
        ax.text(x, y, et, ha="center", va="center", fontsize=12, zorder=4)

    suma = Circle((4.6, 2.5), 0.55, facecolor="white", edgecolor=MARINO, linewidth=2.0, zorder=3)
    ax.add_patch(suma)
    ax.text(4.6, 2.5, r"$\Sigma$", ha="center", va="center", fontsize=20, color=MARINO, zorder=4)

    for y, w in zip(ys, pesos):
        ax.add_patch(FancyArrowPatch((1.25, y), (4.02, 2.5 + (y - 2.5) * 0.28),
                                     arrowstyle="-|>", mutation_scale=13, linewidth=1.1, color=NEGRO))
        ax.text(2.6, 2.5 + (y - 2.5) * 0.62, w, fontsize=11, color=GRIS, ha="center")

    ax.add_patch(FancyArrowPatch((4.6, 0.75), (4.6, 1.9), arrowstyle="-|>", mutation_scale=13,
                                 linewidth=1.1, color=NEGRO))
    ax.text(4.6, 0.45, "bias $b$", fontsize=11, ha="center", color=GRIS)

    act = FancyBboxPatch((5.85, 1.9), 2.0, 1.2, boxstyle="round,pad=0.08",
                         facecolor=MARINO, edgecolor=MARINO, zorder=3)
    ax.add_patch(act)
    ax.text(6.85, 2.5, "activación\n$\\sigma(z)$", ha="center", va="center", fontsize=11.5, color="white", zorder=4)
    ax.add_patch(FancyArrowPatch((5.18, 2.5), (5.85, 2.5), arrowstyle="-|>", mutation_scale=13,
                                 linewidth=1.1, color=NEGRO))
    ax.text(5.5, 2.72, "$z$", fontsize=11, color=GRIS)

    ax.add_patch(FancyArrowPatch((7.92, 2.5), (8.75, 2.5), arrowstyle="-|>", mutation_scale=13,
                                 linewidth=1.1, color=NEGRO))
    salida = Circle((9.25, 2.5), 0.36, facecolor=GRIS_CLARO, edgecolor=NEGRO, linewidth=1.2, zorder=3)
    ax.add_patch(salida)
    ax.text(9.25, 2.5, "$\\hat{y}$", ha="center", va="center", fontsize=12, zorder=4)

    ax.text(0.9, 0.28, "entradas", fontsize=10, color=GRIS, ha="center")
    ax.text(2.6, 0.28, "pesos", fontsize=10, color=GRIS, ha="center")
    ax.text(4.6, 3.55, "suma ponderada\n$z = \\sum_i x_i w_i + b$", fontsize=10.5, color=NEGRO, ha="center")
    ax.text(9.25, 1.85, "salida", fontsize=10, color=GRIS, ha="center")
    fig.savefig("figuras/fig_neurona_anatomia.png", bbox_inches="tight", facecolor="white")
    plt.close(fig)

# ---------------------------------------------------------------- ciclo 5 pasos
def ciclo():
    fig, ax = plt.subplots(figsize=(8.6, 6.6), dpi=300)
    ax.set_xlim(-2.05, 2.05); ax.set_ylim(-1.85, 1.95); ax.axis("off")

    pasos = ["1. Datos de entrada", "2. Red neuronal", "3. Predicción $\\hat{y}$",
             "4. Calcular el error\n$E = \\frac{1}{2}(y - \\hat{y})^2$", "5. Ajustar pesos\n(descenso de gradiente)"]
    n = len(pasos)
    radios = 1.30
    dims = [(0.52, 0.24), (0.52, 0.24), (0.52, 0.24), (0.62, 0.29), (0.60, 0.29)]
    centros = []
    for i in range(n):
        ang = np.pi / 2 - i * 2 * np.pi / n
        centros.append((radios * np.cos(ang), radios * np.sin(ang)))

    def borde(cx, cy, w, h, dx, dy):
        # distancia desde el centro de la caja (semiejes w,h) hasta su borde en la dirección (dx,dy)
        tx = w / abs(dx) if abs(dx) > 1e-9 else np.inf
        ty = h / abs(dy) if abs(dy) > 1e-9 else np.inf
        return min(tx, ty) + 0.10

    for i, ((cx, cy), texto) in enumerate(zip(centros, pasos)):
        w, h = dims[i]
        caja = FancyBboxPatch((cx - w, cy - h), 2 * w, 2 * h, boxstyle="round,pad=0.05",
                              facecolor=("white" if i != 1 else MARINO),
                              edgecolor=MARINO, linewidth=1.6, zorder=3)
        ax.add_patch(caja)
        ax.text(cx, cy, texto, ha="center", va="center", fontsize=10,
                color=(NEGRO if i != 1 else "white"), zorder=4)

    for i in range(n):
        x1, y1 = centros[i]
        x2, y2 = centros[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        dist = np.hypot(dx, dy)
        ux, uy = dx / dist, dy / dist
        w1, h1 = dims[i]
        w2, h2 = dims[(i + 1) % n]
        r1 = borde(x1, y1, w1, h1, ux, uy)
        r2 = borde(x2, y2, w2, h2, ux, uy)
        p1 = (x1 + r1 * ux, y1 + r1 * uy)
        p2 = (x2 - r2 * ux, y2 - r2 * uy)
        ax.add_patch(FancyArrowPatch(p1, p2, arrowstyle="-|>", mutation_scale=15,
                                     linewidth=1.5, color=NEGRO,
                                     connectionstyle="arc3,rad=-0.22", zorder=2))
    ax.text(0, 0, "repetir hasta\nconverger", ha="center", va="center", fontsize=10,
            color=GRIS, style="italic")
    fig.savefig("figuras/fig_ciclo_aprendizaje.png", bbox_inches="tight", facecolor="white")
    plt.close(fig)

# ---------------------------------------------------------------- flujo vocal
def flujo_vocal():
    fig = plt.figure(figsize=(10.4, 4.4), dpi=300)
    gs = fig.add_gridspec(1, 4, width_ratios=[1.0, 0.9, 1.0, 1.25], wspace=0.42)

    patron = [".###.", "#...#", "#####", "#...#", "#...#"]

    ax0 = fig.add_subplot(gs[0, 0])
    grid = np.array([[1 if c == "#" else 0 for c in fila] for fila in patron])
    ax0.imshow(grid, cmap=matplotlib.colors.ListedColormap(["white", MARINO]), aspect="equal")
    ax0.set_xticks([]); ax0.set_yticks([])
    for e in ["top", "right", "left", "bottom"]:
        ax0.spines[e].set_color(GRIS)
    ax0.set_title("patrón 5×5 de la vocal A", fontsize=10, color=NEGRO, pad=8)

    ax1 = fig.add_subplot(gs[0, 1])
    ax1.axis("off")
    ax1.set_xlim(0, 1); ax1.set_ylim(0, 1)
    ax1.text(0.5, 0.88, "vector de entrada\n$\\mathbf{x} \\in \\{0,1\\}^{25}$", ha="center", fontsize=10, color=NEGRO)
    vals = "".join(str(v) for v in grid.flatten())
    for i in range(5):
        ax1.text(0.5, 0.62 - i * 0.11, vals[i * 5:(i + 1) * 5] + "  …" if i == 0 else vals[i * 5:(i + 1) * 5],
                 ha="center", fontsize=8.5, family="monospace", color=GRIS)
    ax1.text(0.5, 0.05, "1 = píxel oscuro, 0 = fondo", ha="center", fontsize=8.5, color=GRIS, style="italic")

    ax2 = fig.add_subplot(gs[0, 2])
    ax2.axis("off")
    ax2.set_xlim(0, 1); ax2.set_ylim(0, 1)
    ax2.text(0.5, 0.92, "capa de 5 neuronas\n$z_k = \\mathbf{x}\\cdot\\mathbf{w}_k + b_k$", ha="center", fontsize=10, color=NEGRO)
    for i, v in enumerate("AEIOU"):
        y = 0.72 - i * 0.14
        c = Circle((0.30, y), 0.045, facecolor=(MARINO if v == "A" else GRIS_CLARO),
                   edgecolor=NEGRO, linewidth=1.0)
        ax2.add_patch(c)
        ax2.text(0.30, y, v, ha="center", va="center", fontsize=8.5,
                 color=("white" if v == "A" else NEGRO))
        ax2.add_patch(FancyArrowPatch((0.38, y), (0.62, y), arrowstyle="-|>",
                                      mutation_scale=8, linewidth=0.9, color=GRIS))
        ax2.text(0.78, y, f"$z_{i+1}$", ha="center", va="center", fontsize=9, color=NEGRO)
    ax2.text(0.5, 0.02, "softmax estable:\n$p_k = e^{z_k - m}/\\sum_j e^{z_j - m}$", ha="center",
             fontsize=9, color=GRIS)

    ax3 = fig.add_subplot(gs[0, 3])
    probs = np.array([99.32, 0.17, 0.17, 0.17, 0.17])
    bars = ax3.bar(range(5), probs, color=[MARINO] + [GRIS] * 4, width=0.62)
    ax3.set_xticks(range(5)); ax3.set_xticklabels(list("AEIOU"), fontsize=10)
    ax3.set_ylim(0, 112)
    ax3.set_ylabel("probabilidad (%)", fontsize=9, color=NEGRO)
    ax3.tick_params(axis="y", labelsize=8, colors=GRIS)
    ax3.set_title("salida softmax tras 500 épocas", fontsize=10, color=NEGRO, pad=8)
    ax3.text(0, probs[0] + 4, "99.32 %", ha="center", fontsize=9.5, color=MARINO, fontweight="bold")
    for e in ["top", "right"]:
        ax3.spines[e].set_visible(False)
    fig.savefig("figuras/fig_flujo_vocal.png", bbox_inches="tight", facecolor="white")
    plt.close(fig)

# ---------------------------------------------------------------- INF120 -> Rust
def inf120_rust():
    fig, ax = plt.subplots(figsize=(11.6, 5.4), dpi=300)
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")

    ax.text(0.5, 0.99, "De Programación 1 al código del proyecto", ha="center", va="top",
            fontsize=15.0, fontweight="bold", color=MARINO)
    ax.text(0.5, 0.925, "tres construcciones de la asignatura implementadas en módulos de Rust",
            ha="center", va="top", fontsize=11.0, color=GRIS)

    casos = [
        ("Producto punto",
         "función con parámetros,\nreferencias y ciclo acumulador",
         "fn dot(&self, otro: &Vector<T>) -> f32",
         "src/math/vector.rs",
         "valida longitudes y acumula\nlos productos"),
        ("Selección de experimento",
         "estructura condicional\nmúltiple (match)",
         'match arg.as_str() { "lineal" => … }',
         "src/main.rs",
         "el compilador exige cubrir\ntodos los casos"),
        ("Índice del máximo",
         "recorrido de arreglo\ny comparación",
         "iter().enumerate().max_by(…)",
         "src/experiments/vowels.rs",
         "convierte cinco probabilidades\nen una clase"),
    ]

    x0, ancho, alto, dy = 0.02, 0.305, 0.65, 0.327
    for i, (titulo, inf120, rust, ruta, nota) in enumerate(casos):
        x = x0 + i * dy
        ax.add_patch(FancyBboxPatch((x, 0.11), ancho, alto, boxstyle="round,pad=0.004,rounding_size=0.012",
                                    facecolor="white", edgecolor=MARINO, linewidth=1.3, zorder=2))
        cab = FancyBboxPatch((x + 0.004, 0.11 + alto - 0.068), ancho - 0.008, 0.064,
                             boxstyle="round,pad=0.0,rounding_size=0.010",
                             facecolor=MARINO, edgecolor=MARINO, linewidth=1.1, zorder=3)
        ax.add_patch(cab)
        ax.text(x + ancho / 2, 0.11 + alto - 0.036, titulo, ha="center", va="center",
                fontsize=11.2, fontweight="bold", color="white", zorder=4)

        ax.text(x + ancho / 2, 0.11 + alto - 0.105, "PROGRAMACIÓN 1", ha="center", va="center",
                fontsize=8.4, color=ACENTO, fontweight="bold")
        ax.text(x + ancho / 2, 0.11 + alto - 0.180, inf120, ha="center", va="center",
                fontsize=9.8, color=NEGRO, linespacing=1.4)

        ax.add_patch(FancyArrowPatch((x + ancho / 2, 0.11 + alto - 0.235),
                                     (x + ancho / 2, 0.11 + alto - 0.280),
                                     arrowstyle="-|>", mutation_scale=13, linewidth=1.4, color=ACENTO))
        ax.text(x + ancho / 2, 0.11 + alto - 0.312, "EN RUST", ha="center", va="center",
                fontsize=8.4, color=ACENTO, fontweight="bold")
        ax.text(x + ancho / 2, 0.11 + alto - 0.368, rust, ha="center", va="center",
                fontsize=8.0, color=MARINO, fontweight="bold", family="monospace")

        ax.add_patch(FancyArrowPatch((x + ancho / 2, 0.11 + alto - 0.415),
                                     (x + ancho / 2, 0.11 + alto - 0.455),
                                     arrowstyle="-|>", mutation_scale=13, linewidth=1.4, color=ACENTO))
        ax.add_patch(FancyBboxPatch((x + 0.015, 0.11 + 0.095), ancho - 0.030, 0.048,
                                    boxstyle="round,pad=0.0,rounding_size=0.008",
                                    facecolor=GRIS_CLARO, edgecolor="#E5E7EB", linewidth=0.9, zorder=3))
        ax.text(x + ancho / 2, 0.11 + 0.119, ruta, ha="center", va="center",
                fontsize=8.4, color=NEGRO, family="monospace", zorder=4)
        ax.text(x + ancho / 2, 0.11 + 0.045, nota, ha="center", va="center",
                fontsize=8.2, color=GRIS, style="italic", linespacing=1.35)

    ax.text(0.5, 0.045, "Cada fragmento del repositorio oficial implementa una construcción de la asignatura; "
                        "el texto de este capítulo las recorre una por una.",
            ha="center", va="center", fontsize=9.6, color=GRIS, style="italic")
    fig.savefig("figuras/fig_inf120_rust.png", bbox_inches="tight", facecolor="white")
    plt.close(fig)

neurona()
ciclo()
flujo_vocal()
inf120_rust()
print("figuras pedagogicas OK")
