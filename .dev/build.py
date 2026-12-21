"""Unisce i file dell'app in .dev/dist/index.html (un solo file, per l'anteprima in chat).
Uso: python3 .dev/build.py  (dalla radice del repository)"""
import base64, json, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
h = (R/'index.html').read_text()
b64 = lambda p, t: f'data:{t};base64,' + base64.b64encode((R/p).read_bytes()).decode()
h = h.replace('<link rel="stylesheet" href="styles.css">', '<style>\n' + (R/'styles.css').read_text() + '</style>')
h = h.replace('<script src="app.js"></script>', '<script>\n' + (R/'app.js').read_text() + '</script>')
h = h.replace('href="logo.svg"', 'href="' + b64('logo.svg', 'image/svg+xml') + '"')
for s in ('180', '192'): h = h.replace(f'href="icon-{s}.png"', 'href="' + b64(f'icon-{s}.png', 'image/png') + '"')
m = json.loads((R/'manifest.webmanifest').read_text())
for i in m['icons']: i['src'] = b64('icon-192.png', 'image/png')
m['start_url'] = '.'
h = h.replace('href="manifest.webmanifest"', 'href="data:application/manifest+json;base64,' + base64.b64encode(json.dumps(m).encode()).decode() + '"')
out = R/'.dev'/'dist'; out.mkdir(exist_ok=True); (out/'index.html').write_text(h)
print('ok', out/'index.html', len(h))
