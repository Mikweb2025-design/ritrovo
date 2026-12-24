#!/usr/bin/env bash
# Builds dist/roundtable-<version>.tar.gz (top folder "roundtable"). Prints the path.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-$PWD/dist}"; VERSION="$(sed -n 's:.*<version>\(.*\)</version>.*:\1:p' appinfo/info.xml | head -n1)"
npx tsc --noEmit; npm run -s build >/dev/null; python3 bin/l10n.py >&2
for f in js/*.js js/*.mjs js/parts/*.mjs; do node --check "$f"; done
xmllint --noout --schema bin/info.xsd appinfo/info.xml
python3 - <<'PY'
import re,sys
s=open('appinfo/info.xml',encoding='utf-8').read()
bad=[len(m.group(1)) for m in re.finditer(r'<summary[^>]*>(.*?)</summary>',s,re.S) if len(m.group(1))>128]
if bad or 'PLACEHOLDER' in s: sys.exit('info.xml: summary over 128 characters or placeholder left')
PY
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/roundtable" "$OUT"
cp -R appinfo lib js css img templates l10n LICENSE README.md CHANGELOG.md THIRD_PARTY.md "$STAGE/roundtable/"
find "$STAGE" -name '.DS_Store' -delete
chmod -R u=rwX,go=rX "$STAGE/roundtable"
if grep -rqE 'roundtable-testpass|rtvspeech|/Users/' "$STAGE/roundtable"; then echo "forbidden reference in the package" >&2; exit 1; fi
TGZ="$OUT/roundtable-$VERSION.tar.gz"
COPYFILE_DISABLE=1 tar --no-xattrs --no-mac-metadata -czf "$TGZ" -C "$STAGE" roundtable
echo "$TGZ"
