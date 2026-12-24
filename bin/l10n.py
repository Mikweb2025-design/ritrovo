#!/usr/bin/env python3
"""Collects every text of the app and writes l10n/<lang>.js|json from l10n-src/<lang>.json. Reports what is missing."""
import glob, json, os, re, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
S = r"""'((?:[^'\\]|\\.)*)'"""
one, many = {}, {}
clean = lambda s: re.sub(r"\\(.)", r"\1", s)
for f in glob.glob('src/*.ts*') + glob.glob('src/media/*.ts') + ['js/admin.js'] + glob.glob('lib/**/*.php', recursive=True) + glob.glob('templates/*.php'):
    x = open(f, encoding='utf-8').read()
    for m in re.finditer(r"(?<![\w$])(?:t|->t)\(\s*(?:'roundtable',\s*)?" + S, x): one[clean(m[1])] = f
    for m in re.finditer(r"(?<![\w$])(?:n|->n)\(\s*(?:'roundtable',\s*)?" + S + r",\s*" + S, x): many['_%s_::_%s_' % (clean(m[1]), clean(m[2]))] = f
    for m in re.finditer(r"\? '((?:[^'\\]|\\.)*)' : '((?:[^'\\]|\\.)*)'\)", x) if '->t(' in x else []: pass
if '--list' in sys.argv:
    one.pop('roundtable', None); print(json.dumps(sorted(one), ensure_ascii=False, indent=0)); print(json.dumps(sorted(many), ensure_ascii=False, indent=0)); sys.exit()
one.pop('roundtable', None)
bad = 0
for lang in ('de', 'de_DE', 'it'):
    tr = json.load(open('l10n-src/%s.json' % lang[:2], encoding='utf-8'))
    out = {}
    for k in list(one) + list(many):
        if k not in tr: print(lang, 'missing:', k); bad += 1; continue
        a = set(re.findall(r'%n|%\d?\$?s|\{\w+\}', k)); b = set(re.findall(r'%n|%\d?\$?s|\{\w+\}', json.dumps(tr[k], ensure_ascii=False)))
        if a != b: print(lang, 'placeholders differ:', k); bad += 1
        out[k] = tr[k]
    if lang == 'de':
        for k in tr:
            if k not in one and k not in many: print('unused:', k)
    plural = 'nplurals=2; plural=(n != 1);'
    json.dump({'translations': out, 'pluralForm': plural}, open(f'l10n/{lang}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open(f'l10n/{lang}.js', 'w', encoding='utf-8').write('OC.L10N.register(\n    "roundtable",\n    ' + json.dumps(out, ensure_ascii=False, indent=4) + ',\n"' + plural + '");\n')
print(len(one), 'texts,', len(many), 'plurals'); sys.exit(bool(bad))
