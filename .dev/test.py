"""Test di fumo: costruisce l'anteprima, la apre in Chromium headless, segnala errori in console.
Uso: python3 .dev/test.py [script.js da eseguire nella pagina]  — screenshot in /tmp/nk_*.png"""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
subprocess.run([sys.executable, str(R/'.dev'/'build.py')], check=True, stdout=subprocess.DEVNULL)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for name, vp in (('mac', {'width': 1300, 'height': 860}), ('iphone', {'width': 390, 'height': 844})):
            pg = await b.new_page(viewport=vp)
            async def lib(route):
                f = R/'vendor'/route.request.url.split('/')[-1]
                await (route.fulfill(path=str(f), content_type='application/javascript') if f.exists() else route.abort())
            await pg.route('https://cdn.jsdelivr.net/**', lib)
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: m.type == 'error' and 'net::' not in m.text and errs.append(m.text))
            await pg.goto((R/'.dev'/'dist'/'index.html').as_uri()); await pg.wait_for_timeout(2600)
            if len(sys.argv) > 1: print(name, await pg.evaluate(pathlib.Path(sys.argv[1]).read_text()))
            await pg.screenshot(path=f'/tmp/nk_{name}.png')
        await b.close()
        print('ERRORI:', errs or 'nessuno'); sys.exit(1 if errs else 0)
asyncio.run(main())
