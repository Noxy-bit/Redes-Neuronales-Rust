# Proyecto 128 — Pulido visual y editorial (5 entregables)

Objetivo: pulir visual y editorialmente el logo FICCT, el Documento Final, las diapositivas, el tríptico y el banner; copiar los resultados a `~/DEFENSA_PROY_128/` sin commit ni push.
Rama: `main` (sin commits; árbol ya sucio). Runner: `bash tesis/compilar_final.sh`, `python3 feria/diapositivas/generar_diapositivas.py`, `./feria/kit_devin/compilar_kit.sh`, `./feria/banner/compilar_banner.sh 128`.
Orden: estrictamente 1 → 2 → 3 → 4 → 5 → 6; el usuario hace la revisión visual final. No tocar `Proy-128-LOGO.PDF` ni las credenciales.

## Specs

S1. `assets/logos/logo_ficct_escudo_transparente.png`: «Escribe y ejecuta un script corto en Python (PIL/Pillow) que abra `assets/logos/logo_ficct_escudo_transparente.png` en RGBA y haga un **flood-fill BFS ÚNICAMENTE desde las 4 esquinas exteriores** sobre píxeles oscuros (`max(r,g,b) < 45`) para volverlos `alpha = 0`, deteniéndose en el borde blanco del óvalo (NO borres el negro interior de las letras ni el centro del escudo). Suaviza 1 px el borde exterior y recorta el exceso de margen transparente (`getbbox()`). Verifica por código que las 4 esquinas tengan `alpha == 0` y que el centro del escudo siga opaco (`alpha == 255`).»

S2. Documento Final — identidad visual Rust: «cambia el color acento de azul marino a **naranja Rust quemado / terracota académico**: `#C2410C` para encabezados de tablas (con texto blanco en negrita) y acentos sutiles, `#9A3412` para enlaces clicables/detalles, `#FFF7ED` (crema muy suave) para filas alternadas, `#E5E7EB` para bordes finos de grilla, y `#111827` (casi negro) para capítulos y texto normal.» Aplica en `tesis/documento_final.tex` y `tesis/scripts/generar_docx.py`.

S3. Carátula: «Escudo FICCT recién limpiado (sin fondo negro), perfectamente centrado y más protagonista (`height=5.2cm`). Pie institucional estructurado en dos líneas centradas como carta/tesis formal: `Santa Cruz de la Sierra -- Bolivia` / `2026`. Distribuye el espacio vertical con armonía para que la carátula se vea equilibrada y sin bloques amontonados arriba.»

S4. Tablas: «En Tabla 1 (`00_preliminares.tex`) y Tabla C.1 (`09_anexos.tex`), mantén el enlace clicable completo `\href{https://orcid.org/0009-...}{\texttt{orcid.org/0009-...}}` para ahorrar ancho y evitar que los nombres o carreras se rompan feo; sube el tamaño de texto de las tablas principales a `\normalsize` o `\small` cómodo (`10pt` en DOCX) con buen padding vertical (`\arraystretch{1.25}`).»

S5. Figuras: en `tesis/scripts/figuras_terminales.py` (Figs. 5.1, 5.3, 5.6 y 2.2) y la figura del puente INF120 (Fig. 2.1): «cambia los encabezados/marcos de azul marino a nuestro **naranja Rust quemado (`#C2410C`) + carbón (`#1F2937`)**, **aumenta el tamaño de fuente** dentro de las cajas (`fontsize=9.2–10`) y dentro de la tarjeta terminal (`fontsize=7.8–8.2`) reduciendo el espacio vacío sobrante dentro de los recuadros para que el jurado lea todo sin forzar la vista. Regenera esas figuras a 300 DPI.» Para `diag01`–`diag05`: «asegúrate de que se muestren a `width=\textwidth` y, en el caso de `diag02` y `diag03`, evalúa si quedan más claros ocupando todo el ancho útil sin reducirse innecesariamente.»

S6. Vacíos y cortes: «Revisa los saltos donde quedan páginas medio vacías (especialmente la pág. 27 en Sec. 4.3 `Requisitos del sistema` antes de Fig. 4.2, y preliminares cortos): ajusta colocación de floats (`[!htbp]`) para que el texto fluya alrededor sin dejar media hoja en blanco, y centra verticalmente solo páginas dedicadas breves (como Anexo D Carta de Compromiso) para que respiren con orden. Evita que `Código 5.3` se parta entre las págs. 34 y 35 (usa `\needspace{14\baselineskip}` o mantén el bloque junto).» Compilar con `bash tesis/compilar_final.sh`: «verificando 0 errores, 0 overfull graves y PDF < 10 MB».

S7. Diapositivas: «Re-genera usando el escudo FICCT ya 100 % transparente (sin caja negra en Slide 1). En Slide 7: desplaza o amplía el `viewBox` a la derecha para que **`¿Qué tan mal?`** no corte el signo de interrogación final. En Slide 9: corrige **`w = 1.99999996`** → **`w = 1.9999996`** (6 nueves, no 7). Re-exporta `feria/diapositivas/Proy-128-Diapositivas.PDF`.»

S8. Tríptico (`feria/kit_devin/triptico/Proy-128-TRIPTICO.pdf`): «Usa el escudo FICCT transparente y dale más vida visual sin recargar texto: Corrige el recorte inferior de las etiquetas **`ENTRADA / OCULTA / SALIDA`** en el diagrama de la cara interior (dale `padding-bottom` o sube el `viewBox`). Distribuye y centra verticalmente (`justify-content: space-between` / `center` balanceado) las 3 columnas de ambas caras para que no se sientan vacías abajo. Añade micro-ilustraciones SVG limpias coherentes con la paleta (naranja Ferris `#F97316` + cian/púrpura): una mini cuadrícula `5×5` de la vocal **A**, un mini ícono de curva descendente para MSE y chips visuales de los 4 módulos (`math`, `neural`, `learning`, `experiments`). Re-exporta `Proy-128-TRIPTICO.pdf`.»

S9. Banner (`feria/banner/Proy-128-BANNER-60x120.pdf`): «Usa el escudo FICCT transparente en la cabecera. Rediseña la sección **`RESULTADOS REALES DEL MOTOR`** para que impacte desde lejos y tenga **mucho menos texto**: Conserva las cifras grandes y protagonistas (`3 demos en vivo`, `0 crates ML`, `9.5×10⁻¹³`, `100 %`, `7.3 ms`, `500 KiB`). Quita frases largas secundarias y reemplázalas por **4 micro-gráficos SVG limpios** dentro de sus tarjetas: (1) mini recta lineal para `y=2x`, (2) interruptor visual `0 / 1` para Booleano, (3) mini matriz `5×5` de píxeles con la letra **A** y barra `99.3 %` para Vocales, y (4) ícono de rayo + Ferris para `7.3 ms · 500 KiB`. Re-exporta `Proy-128-BANNER-60x120.pdf`.»

S10. Empaquetado: «Copia `Proy-128-Doc-Final.PDF`, `Proy-128-Doc-Final.docx`, `Proy-128-Diapositivas.PDF`, `Proy-128-TRIPTICO.pdf` y `Proy-128-BANNER-60x120.pdf` a `~/DEFENSA_PROY_128/`. Confírmame tamaños finales y párate ahí para mi revisión visual antes de subir a GitHub.» Sin git commit ni git push.

## Tasks

- T1 (S1) Logo FICCT transparente real — route: inline.
- T2 (S2–S6) Documento Final: colores, carátula, tablas, figuras, floats, compilación — route: inline.
- T3 (S7) Diapositivas — route: inline.
- T4 (S8) Tríptico `kit_devin` — route: inline.
- T5 (S9) Banner 60x120 — route: inline.
- T6 (S10) Copia final y verificación — route: inline.

## Log

L1 (solicitud del usuario, 2026-12-03): «Antes de hacer ningún commit ni push, necesito un pulido visual y editorial completo en 4 entregables (NO toques `Proy-128-LOGO.PDF` ni las credenciales). Haz todo en orden y al final solo copia los resultados a `~/DEFENSA_PROY_128/` para que yo haga revisión visual antes de subir a GitHub.» [seguido de los 6 bloques numerados, reproducidos en S1–S10].
L2 (mapa, 2026-12-03): el explorer confirmó que banner y kit usan una copia local `feria/banner/recursos/logo_ficct_escudo.png` generada desde el JPEG, distinta del PNG transparente de `assets/logos/`; hay que refrescar esa copia además del asset. `w = 1.9999996` ya figura en el generador y en el HTML de diapositivas (6 nueves); se verificará el PDF. `compilar_banner.sh` por defecto usa 38, así que hay que invocarlo con `128`.
