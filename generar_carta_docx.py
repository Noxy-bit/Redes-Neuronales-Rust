#!/usr/bin/env python3
"""Genera Carta-Compromiso-Proy-128.docx (versión editable de la carta LaTeX).
Uso: python3 generar_carta_docx.py"""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

MARINO_TAB = '0F2547'
FILA_PAR = 'F4F7FB'
BORDE_TAB = 'CBD5E1'

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21.59), Cm(27.94)
sec.left_margin = sec.right_margin = Cm(2.54)
sec.top_margin = sec.bottom_margin = Cm(2.2)

st = doc.styles['Normal']
st.font.name = 'Times New Roman'
st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn('w:eastAsia'), 'Times New Roman')
st.paragraph_format.space_after = Pt(7)


def p(text='', bold=False, italic=False, align=None, indent=False):
    par = doc.add_paragraph()
    if align is not None:
        par.alignment = align
    if indent:
        par.paragraph_format.first_line_indent = Cm(1.25)
    r = par.add_run(text)
    r.bold = bold
    r.italic = italic
    return par


def sombrear(celda, relleno):
    """Fondo de celda (w:shd) para encabezado azul marino y filas alternadas."""
    tcpr = celda._tc.get_or_add_tcPr()
    for viejo in tcpr.findall(qn('w:shd')):
        tcpr.remove(viejo)
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), relleno)
    tcpr.append(shd)


def bordes_tabla(tabla):
    """Bordes completos finos #CBD5E1 en todas las aristas de la tabla."""
    tblpr = tabla._tbl.tblPr
    for viejo in tblpr.findall(qn('w:tblBorders')):
        tblpr.remove(viejo)
    bordes = OxmlElement('w:tblBorders')
    for lado in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        b = OxmlElement(f'w:{lado}')
        b.set(qn('w:val'), 'single')
        b.set(qn('w:sz'), '6')
        b.set(qn('w:space'), '0')
        b.set(qn('w:color'), BORDE_TAB)
        bordes.append(b)
    tblpr.append(bordes)


p('Santa Cruz, 30 de noviembre de 2026', align=WD_ALIGN_PARAGRAPH.RIGHT)
for i, line in enumerate(['Señor', 'Lic. Edwin Vargas Yapura', 'Coordinador del Instituto de Investigación', 'FICCT – UAGRM', 'Presente.-']):
    par = p(line, bold=(i == 1))
    par.paragraph_format.space_after = Pt(0)
p('Ref.: Compromiso de Acompañamiento Docente y Corresponsabilidad Estudiantil en el Desarrollo del Proyecto de Investigación – Feria Facultativa FICCT 2-2026 (Proyecto N.º 128)', bold=True, align=WD_ALIGN_PARAGRAPH.RIGHT)
p('De nuestra mayor consideración:')
p('El equipo conformado para participar en la Feria Facultativa de Proyectos de Investigación y Emprendimiento, Gestión 2-2026, expresa su compromiso de terminar el proyecto con calidad, y participar activamente en la presentación y defensa del proyecto durante la Feria.', indent=True).alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
p('Asimismo, el Docente Tutor de Asignatura, manifiesta su conformidad sobre el Avance y Contenido del Documento del Proyecto. Este documento oficializa el compromiso conjunto entre Equipo, Tutor e Instituto de Investigación, desde la etapa del primer avance, hasta la culminación del documento final.', indent=True).alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
p('Nota importante:', bold=True)
p('Todos los integrantes del proyecto deberán contar con una cuenta de investigador en la plataforma ORCID, con el objetivo de fortalecer su identidad académica y facilitar la futura producción científica.', indent=True).alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
p('Registro ORCID: https://orcid.org/register', italic=True, indent=True)
p('Sin otro particular, saludamos atentamente.')

for label, valor in [('Materia:', 'Programación 1'), ('Sigla:', 'INF120'), ('Grupo:', 'SH')]:
    par = doc.add_paragraph()
    par.paragraph_format.space_after = Pt(2)
    r1 = par.add_run(label)
    r1.bold = True
    par.add_run('\t' + valor)
    par.paragraph_format.tab_stops.add_tab_stop(Cm(3.2))

p('Integrantes Equipo de Trabajo:', bold=True)

tab = doc.add_table(rows=4, cols=5)
tab.style = 'Table Grid'
tab.alignment = WD_TABLE_ALIGNMENT.CENTER
bordes_tabla(tab)
headers = ['Alumno', 'Registro', 'Carrera', 'Enlace ORCID', 'Firma']
for j, h in enumerate(headers):
    cell = tab.rows[0].cells[j]
    cell.text = h
    cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
    cell.paragraphs[0].runs[0].bold = True
    sombrear(cell, MARINO_TAB)
    cell.paragraphs[0].runs[0].font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
filas = [
    ['Ronal Miranda Vasquez', '226159787', 'Ingeniería Informática', '0009-0003-9735-4920', '', 'Líder · Investigador · Expositor'],
    ['Oscar Alejandro Nava Orihuela', '226037215', 'Ingeniería Informática', '0009-0001-0485-3030', '', 'Investigador · Expositor'],
    ['Alejandro Copa Machaca', '226035921', 'Ingeniería en Sistemas', '0009-0002-2765-3629', '', 'Investigador · Expositor'],
]
for i, vals in enumerate(filas):
    for j, v in enumerate(vals[:-1]):
        cell = tab.rows[i + 1].cells[j]
        cell.text = v
        cell.paragraphs[0].paragraph_format.space_before = Pt(10)
        cell.paragraphs[0].paragraph_format.space_after = Pt(10)
        if i % 2 == 1:
            sombrear(cell, FILA_PAR)
    rol = tab.rows[i + 1].cells[0].add_paragraph()
    rr = rol.add_run(vals[-1])
    rr.italic = True
    rr.font.size = Pt(8)
    if i % 2 == 1:
        sombrear(tab.rows[i + 1].cells[0], FILA_PAR)
widths = [Cm(4.1), Cm(2.0), Cm(2.6), Cm(3.2), Cm(2.8)]
for row in tab.rows:
    for j, w in enumerate(widths):
        row.cells[j].width = w

doc.add_paragraph()
doc.add_paragraph()
firma = p('_______________________________________________', align=WD_ALIGN_PARAGRAPH.CENTER)
firma.paragraph_format.space_after = Pt(0)
p('Firma Docente Tutor', bold=True, align=WD_ALIGN_PARAGRAPH.CENTER).paragraph_format.space_after = Pt(4)
p('Nombre Docente: MSc. Ing. V. Hugo Acosta Ortega', align=WD_ALIGN_PARAGRAPH.CENTER).paragraph_format.space_after = Pt(0)
p('Código Docente: 9748', align=WD_ALIGN_PARAGRAPH.CENTER).paragraph_format.space_after = Pt(0)

doc.save('Carta-Compromiso-Proy-128.docx')
print('DOCX OK')
