"""Documents for the tests: python3 tests/papers.py <dir>"""
import sys, os, zipfile, io, struct, zlib
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from pptx import Presentation
from pptx.util import Inches, Pt as PPt
from pptx.dml.color import RGBColor as PRGB
out = sys.argv[1]; os.makedirs(out, exist_ok=True); at = lambda n: os.path.join(out, n)
def png(w, h, f):
    raw = b''.join(b'\0' + bytes(c for x in range(w) for c in f(x, y)) for y in range(h)); ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
pic = png(240, 90, lambda x, y: (40 + x // 2, 90 + y, 170 - x // 3))
d = Document(); d.add_heading('Harbour feast', 0); d.add_paragraph('What we need until June, written down by Anna.').alignment = WD_ALIGN_PARAGRAPH.CENTER
d.add_heading('The place', 1); p = d.add_paragraph('We meet at the '); r = p.add_run('old harbour'); r.bold = True; p.add_run(', and '); r = p.add_run('not'); r.italic = True; r.font.color.rgb = RGBColor(0xB3, 0x26, 0x1E); p.add_run(' at the new one.')
for x in ('Ask the town for the permit', 'Order tables and benches'): d.add_paragraph(x, style='List Bullet')
for x in ('First the stage', 'Then the lights'): d.add_paragraph(x, style='List Number')
d.add_picture(io.BytesIO(pic), width=Cm(8)); t = d.add_table(rows=3, cols=3); t.style = 'Table Grid'
for i, row in enumerate((('What', 'Who', 'Euro'), ('Tents', 'Marco', '450'), ('Music', 'Sofia', '900'))):
    for k, v in enumerate(row): t.cell(i, k).text = v
d.add_page_break(); d.add_heading('Page two: the evening', 1)
for i in range(14): d.add_paragraph(f'{18 + i // 2}:{"30" if i % 2 else "00"} – part {i + 1} of the evening, with everybody who wants to help on the stage or behind it.')
d.save(at('Harbour feast.docx'))
w = Workbook(); s = w.active; s.title = 'Budget'; s.append(['Item', 'Euro', 'Share', 'Until'])
import datetime
for i, (n, e) in enumerate((('Tents', 450), ('Music', 900.5), ('Lights', 1234.25), ('Drinks', 1415.25))): s.append([n, e, f'=B{i+2}/4000', datetime.date(2027, 3, 15 + i)]); s.cell(i + 2, 3).value = e / 4000
for c in s[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='17693F')
for r in s.iter_rows(min_row=2, min_col=2, max_col=2):
    for c in r: c.number_format = '#,##0.00\\ "€"'
for r in s.iter_rows(min_row=2, min_col=3, max_col=3):
    for c in r: c.number_format = '0.0%'
s.merge_cells('A7:D7'); s['A7'] = 'Everything together stays below 4,000 euros'; s.column_dimensions['A'].width = 22; s.column_dimensions['D'].width = 14
g = w.create_sheet('Guests')
for i in range(1, 700): g.append([i, f'Guest {i}', i % 5])
w.save(at('Budget.xlsx'))
q = Presentation(); q.slide_width = Inches(13.333); q.slide_height = Inches(7.5)
a = q.slides.add_slide(q.slide_layouts[0]); a.shapes.title.text = 'Harbour feast'; a.placeholders[1].text = '12 June, at the old harbour'
b = q.slides.add_slide(q.slide_layouts[1]); b.shapes.title.text = 'What we need'; tf = b.placeholders[1].text_frame; tf.text = 'Tents'
for x in ('Music without amplifiers', 'Lights'): tf.add_paragraph().text = x
c = q.slides.add_slide(q.slide_layouts[6]); c.background.fill.solid(); c.background.fill.fore_color.rgb = PRGB(0x14, 0x16, 0x3A); c.shapes.add_picture(io.BytesIO(pic), Inches(1), Inches(1), width=Inches(6)); y = c.shapes.add_textbox(Inches(1), Inches(4.5), Inches(9), Inches(1.5)).text_frame; y.text = 'See you there'; y.paragraphs[0].runs[0].font.size = PPt(54); y.paragraphs[0].runs[0].font.color.rgb = PRGB(0xFF, 0xC6, 0x5C)
q.save(at('Slides.pptx'))
NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink"'
def odf(name, mime, body, auto=''):
    with zipfile.ZipFile(at(name), 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('mimetype', 'application/vnd.oasis.opendocument.' + mime, zipfile.ZIP_STORED); z.writestr('content.xml', f'<?xml version="1.0" encoding="UTF-8"?><office:document-content {NS}><office:automatic-styles>{auto}</office:automatic-styles><office:body>{body}</office:body></office:document-content>'); z.writestr('styles.xml', f'<?xml version="1.0"?><office:document-styles {NS}/>')
odf('Letter.odt', 'text', '<office:text><text:h text:outline-level="1">Dear Marco</text:h><text:p>the tents are <text:span text:style-name="B">here</text:span>.</text:p><text:list><text:list-item><text:p>one</text:p></text:list-item><text:list-item><text:p>two</text:p><text:list><text:list-item><text:p>inside</text:p></text:list-item></text:list></text:list-item></text:list><text:p>See <text:a xlink:href="https://example.org/">the plan</text:a> or <text:a xlink:href="javascript:alert(1)">this</text:a>.</text:p></office:text>', '<style:style style:name="B" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>')
odf('Shifts.ods', 'spreadsheet', '<office:spreadsheet><table:table table:name="June"><table:table-column table:number-columns-repeated="3"/><table:table-row><table:table-cell><text:p>Who</text:p></table:table-cell><table:table-cell><text:p>When</text:p></table:table-cell></table:table-row><table:table-row table:number-rows-repeated="3"/><table:table-row><table:table-cell><text:p>Sofia</text:p></table:table-cell><table:table-cell office:value-type="float"><text:p>18</text:p></table:table-cell><table:table-cell table:number-columns-repeated="16000"/></table:table-row><table:table-row table:number-rows-repeated="1048000"><table:table-cell table:number-columns-repeated="16384"/></table:table-row></table:table></office:spreadsheet>')
open(at('List.csv'), 'w').write('Name;Part;Euro\nAnna;"Stage; light";120,50\nMarco;Tents;450\n')
open(at('Notes.md'), 'w').write('# Harbour feast\n\nWe meet at the **old harbour**, see [the plan](https://example.org/plan).\n\n## To do\n\n- [x] Ask the town\n- [ ] Order *tables*\n  - eight of them\n  - with benches\n\n1. Stage\n2. Lights\n\n| What | Euro |\n|---|--:|\n| Tents | 450 |\n| Music | 900 |\n\n> Nobody carries alone.\n\n```js\nconst guests = 120 // about\n```\n\n<script>alert(1)</script> [no](javascript:alert(1))\n')
open(at('server.log'), 'w').write('\n'.join(f'2026-12-25 12:{i % 60:02d} line {i}' for i in range(1, 6001)))
open(at('Broken.docx'), 'wb').write(b'PK\x03\x04 this is no document')
# Files that mean harm, or are merely unusual
def zipped(name, parts):
    with zipfile.ZipFile(at(name), 'w', zipfile.ZIP_DEFLATED) as z:
        for k, v in parts.items(): z.writestr(k, v)
WN = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
zipped('Bomb.docx', {'word/document.xml': f'<w:document {WN}><w:body><w:p>' + '<w:r/>' * 5000000 + '</w:p></w:body></w:document>'})
lvl = lambda i, n, f: f'<w:lvl w:ilvl="{i}"><w:start w:val="{n}"/><w:numFmt w:val="{f}"/><w:lvlText w:val="%1."/></w:lvl>'
li = lambda n, t: f'<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="{n}"/></w:numPr></w:pPr><w:r><w:t>{t}</w:t></w:r></w:p>'
zipped('Lists.docx', {'word/document.xml': f'<w:document {WN}><w:body>' + li(1, 'aa') + li(1, 'bb') + li(2, 'cc') + li(3, 'dd') + '</w:body></w:document>', 'word/numbering.xml': f'<w:numbering {WN}><w:abstractNum w:abstractNumId="0">{lvl(0, 1, "decimal")}</w:abstractNum><w:abstractNum w:abstractNumId="1">{lvl(0, 100000000000, "upperRoman")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num><w:num w:numId="3"><w:abstractNumId w:val="1"/></w:num></w:numbering>'})
SN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
zipped('Merges.xlsx', {'xl/workbook.xml': f'<workbook {SN}><sheets><sheet name="A" sheetId="1" r:id="r1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="x/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': f'<worksheet {SN}><sheetData>' + '<row r="1"><c r="A1" t="inlineStr"><is><t>seen</t></is></c></row><row r="2" hidden="true"><c r="A2" t="inlineStr"><is><t>secret</t></is></c></row>' + ''.join(f'<row r="{i}"/>' for i in range(3, 500)) + '</sheetData><mergeCells>' + '<mergeCell ref="A1:BH500"/>' * 90000 + '</mergeCells></worksheet>'})
deep = '<table:table table:name="n"><table:table-row><table:table-cell><text:p>x</text:p>'; shut = '</table:table-cell></table:table-row></table:table>'
odf('Deep.odt', 'text', '<office:text>' + deep * 60 + shut * 60 + '<text:p>after it all</text:p></office:text>')
