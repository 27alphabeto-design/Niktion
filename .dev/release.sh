#!/bin/sh
# Uso: sh .dev/release.sh "messaggio" — aumenta la cache, fa commit, push e costruisce l'anteprima
set -e
cd "$(dirname "$0")/.."
python3 - <<'PY'
import re
s=open('sw.js').read(); n=int(re.search(r"niktion-v(\d+)",s).group(1))+1
open('sw.js','w').write(re.sub(r"niktion-v\d+",f"niktion-v{n}",s)); print('cache v',n)
PY
git add -A && git -c user.name=Niktion -c user.email=niktion@users.noreply.github.com commit -qm "$1" && git push -q origin main
python3 .dev/build.py >/dev/null && git log --oneline -1
