# Proyecto 128 — Cierre documental (equipo de 3, PDF/DOCX/PPT)

Objetivo: cerrar los entregables de la Feria FICCT 2-2026 (diapositivas, documento final PDF/DOCX y carta) con los 3 integrantes oficiales y el nuevo diseño tabular.
Rama: `main` (sin commits; el árbol ya tenía cambios del usuario). Entrega: `~/DEFENSA_PROY_128/`.
Runner: `bash tesis/compilar_final.sh` (XeLaTeX + latexmk + pandoc + python-docx + LibreOffice). Figuras: `python3 tesis/scripts/*.py`.

## Specs

S1. Integrantes oficiales (en este orden):
1. Ronal Miranda Vasquez — Reg. `226159787` — `Ing. Informática` — ORCID `0009-0003-9735-4920` (`https://orcid.org/0009-0003-9735-4920`) — Líder · Investigador · Expositor.
2. Oscar Alejandro Nava Orihuela — Reg. `226037215` — `Ing. Informática` — ORCID `0009-0001-0485-3030` (`https://orcid.org/0009-0001-0485-3030`) — Investigador · Expositor.
3. Alejandro Copa Machaca — Reg. `226035921` — `Ing. en Sistemas` — ORCID `0009-0002-2765-3629` (`https://orcid.org/0009-0002-2765-3629`) — Investigador · Expositor.

S2. Diapositivas (`feria/diapositivas/generar_diapositivas.py`): escudo FICCT sin `background:#ffffff`, con `height:68px;`; `logo_rn_oscuro.svg` en portada y cierre; carrera de Alejandro Copa Machaca = `Ing. en Sistemas` en Slide 3; `"brave-browser"` primero en `chrome()`. Regenerar `Proy-128-Diapositivas.PDF`.

S3. Documento final — carátula, hoja `ii` (Tabla 1), Anexo C y Anexo D con los 3 integrantes de S1 (Ronal primero como Líder; Alejandro `Ing. en Sistemas`). En la hoja `ii`: URLs ORCID completas y clicables (`\url{https://orcid.org/...}`) y tabla limpia con `https://github.com/lanorrron/neural-network` y `https://github.com/Noxy-bit/Redes-Neuronales-Rust`.

S4. Redacción: reemplazar todas las rayas de inciso (`---`) de `tesis/capitulos/*.tex` por comas o paréntesis naturales, sin tocar fórmulas ni código.

S5. Diseño de tablas: agregar `\raggedbottom`; bordes completos finos `#CBD5E1`; encabezado azul marino `#0F2547` con texto blanco en negrita; filas alternadas `#F4F7FB` en todas las tablas (LaTeX y DOCX).

S6. Figuras: en `tesis/scripts/figuras_terminales.py` cambiar `lr = 0.01` → `α = 0.02` (Fig. 5.1) y `mini-lotes` → `lote completo` (Fig. 5.6); regenerar esas figuras.

S7. `tesis/capitulos/02_programacion1.tex`: reemplazar los bloques de código 2.1–2.3 por una figura visual que conecte INF120 con los módulos Rust (nueva figura reproducible desde `tesis/scripts/figuras_pedagogicas.py`), y corregir las referencias `\ref{cod:dot}`, `\ref{cod:main}`, `\ref{cod:argmax}` en todo el documento.

S8. `tesis/scripts/generar_docx.py`: cambiar `if texto.startswith("Salida de"):` por `if texto.startswith("Evidencia de verificación"):`; tablas del DOCX con bordes completos y encabezado azul marino.

S9. Carta de compromiso (`Carta-Compromiso-Proy-128.tex` y `generar_carta_docx.py`): 3 integrantes de S1 (Alejandro `Ingeniería en Sistemas`).

S10. Compilar con `bash tesis/compilar_final.sh`; PDF final < 10 MB; copiar `Proy-128-Diapositivas.PDF`, `Proy-128-Doc-Final.PDF` y `Proy-128-Doc-Final.docx` a `~/DEFENSA_PROY_128/`. Si falta XeLaTeX o LibreOffice, avisar qué paquete falta antes de inventar nada.

## Tasks

- T1 (S1, S2) Diapositivas: slide 3, regenerar PDF — route: inline — HECHO: `Proy-128-Diapositivas.PDF` 13 págs, 1.15 MB.
- T2 (S1, S3) Preliminares + Anexo C/D — route: inline — HECHO: carátula, Tabla 1 (4 columnas), `tab:enlaces`, Anexo C y D con 3 integrantes.
- T3 (S4) Rayas de inciso — route: inline — HECHO: 0 ocurrencias de `---` en `tesis/capitulos/*.tex` y 0 en el PDF final.
- T4 (S5) Estilo de tablas LaTeX + DOCX — route: inline — HECHO: 29 tablas LaTeX y tablas DOCX con grilla `CBD5E1`, encabezado `0F2547`, filas `F4F7FB`.
- T5 (S6) Figuras terminales — route: inline — HECHO: Fig. 5.1 con `α = 0.02` y Fig. 5.6 con `lote completo`.
- T6 (S7) Figura INF120 ↔ Rust y referencias — route: inline — HECHO: `fig:inf120-rust` sin Códigos 2.1–2.3; referencias `cod:*` reapuntadas.
- T7 (S8, S9) DOCX generator + carta — route: inline — HECHO: `Evidencia de verificación`, carta 1 página y DOCX con 3 integrantes.
- T8 (S10) Compilar y copiar — route: inline — HECHO: `compilar_final.sh` EXIT=0; PDF 75 págs / 8.37 MB; DOCX 8.05 MB; terna copiada a `~/DEFENSA_PROY_128/`.

## Log

L1 (solicitud del usuario, 2026-12-02): «Trabaja en este repositorio (`Redes-Neuronales-Rust`) y aplica estos cambios completos para cerrar el Proyecto N.º 128 — Redes Neuronales desde Cero: [datos oficiales de los 3 integrantes; diapositivas; documento final con integrantes y enlaces clicables, redacción natural sin `---`, tablas encuadradas, figuras y código, arreglo de `generar_docx.py`, compilar y copiar a `~/DEFENSA_PROY_128/`]».

L2 (evidencia, 2026-12-02): `xelatex`, `latexmk`, `libreoffice` y `python-docx` no están instalados; `pandoc`, `gs`, `pdfinfo`, `brave-browser` y matplotlib sí. Sin toolchain no se puede recompilar PDF/DOCX ni regenerar la carta en PDF.

L3 (ejecución, 2026-12-03): T4 aplicado. `/tmp/opencode/estilizar_tablas.py` reescribió las 29 tablas de `tesis/capitulos/*.tex` (3+1+1+1+4+12+3+1+0+3) con grilla completa `|…|`, `\hline` por fila, encabezado `\rowcolor{marinotab}` + texto blanco en negrita y `\rowcolors{2}{white}{filapar}`; la tabla de metadatos de portada se excluyó y restauró intacta. `documento_final.tex` añade `\definecolor{marinotab}{0F2547}`, `bordetab{CBD5E1}`, `filapar{F4F7FB}`, `\raggedbottom`, `\arrayrulecolor{bordetab}` y `\arrayrulewidth=0.4pt`. `resultados.py` ahora intercala `\hline` entre filas de las 14 macros `\Tabla*` para que la grilla llegue también a las tablas de datos y se regeneró `generado/resultados.tex`. `py_compile` OK en los 6 scripts modificados (se corrigieron dos líneas `def` colapsadas por edición previa en `generar_docx.py` y `generar_carta_docx.py`). Todo lo LaTeX/DOCX sigue sin compilar: falta toolchain (S10).

L4 (cierre, 2026-12-03): T8 completado. `actualizar_indices_docx.py` provocaba `Violación de segmento` en el teardown del intérprete con el puente UNO activo, después de escribir los archivos; se eliminó `doc.close(True)`, se termina `soffice` con `proc.wait/kill` y se sale con `sys.stdout.flush(); os._exit(0)`. `bash tesis/compilar_final.sh` termina con EXIT=0 y deja `tesis/build/Proy-128-Doc-Final.PDF` (75 págs, 8 367 056 bytes), `tesis/build/Proy-128-Doc-Final.docx` (8 045 611 bytes) y `build/docx/verificacion_docx.pdf` (4.49 MB). Evidencia textual del PDF: 3 integrantes, ORCIDs completos ×3, ambos repositorios, `lote completo`, `Evidencia de verificación`; 0 `Salida de` y 0 `---`. Evidencia DOCX: 522 párrafos, 32 tablas, 554 hipervínculos, 8 `w:instrText` (4 índices TOC/LOF/LOT/LOL), Tabla 1 con 4 columnas y 3 ORCIDs, `Ing. en Sistemas` presente. Copia verificada en `~/DEFENSA_PROY_128/`: `Proy-128-Diapositivas.PDF`, `Proy-128-Doc-Final.PDF`, `Proy-128-Doc-Final.docx`. Cambios sin commit (el usuario no lo pidió); el árbol ya estaba sucio.

L5 (2026-12-03): ajuste final de Tabla 1: columnas Registro 1.7→1.8 cm y Carrera 2.5→2.6 cm; desaparecen los 3 overfull de 0.9 pt y `Ing. en Sistemas` queda en una línea. Recompilado con `compilar_final.sh` EXIT=0: PDF 75 págs / 8 366 972 bytes, 0 errores y 0 overfull; DOCX 8 045 612 bytes. Terna recopiada a `~/DEFENSA_PROY_128/` con md5 idéntico a `tesis/build/`.
