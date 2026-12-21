"""Prova con tastiera e mouse reali (Playwright): python3 .dev/kb.py"""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
subprocess.run([sys.executable, str(R/'.dev'/'build.py')], check=True, stdout=subprocess.DEVNULL)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for name, vp, touch in (('mac', {'width': 1300, 'height': 860}, False), ('iphone', {'width': 390, 'height': 844}, True)):
            ctx = await b.new_context(viewport=vp, has_touch=touch, is_mobile=touch); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e))); 
            await pg.goto((R/'.dev'/'dist'/'index.html').as_uri()); await pg.wait_for_timeout(2600)
            ac = lambda: pg.evaluate("(() => { const a = document.querySelector('#ac'); return a && !a.hidden && a.getClientRects().length ? a.querySelectorAll('button').length : 0 })()")
            await pg.evaluate("document.querySelector('.ni[data-t=all]').click()"); await pg.wait_for_timeout(300)
            await pg.click('#items .it'); await pg.wait_for_timeout(500)
            await pg.click('#ed', position={'x': 30, 'y': 10}); await pg.keyboard.press('End'); await pg.keyboard.press('Enter')
            out = {}
            for ch in '/#@':
                await pg.keyboard.type(ch); r = []
                for t in (150, 600, 1500): await pg.wait_for_timeout(t - (r and [150, 600][len(r) - 1] or 0)); r.append(await ac())
                out[ch] = r; await pg.keyboard.press('Escape'); await pg.keyboard.press('Backspace')
            # tema
            th = await pg.evaluate("(async () => { const w = t => new Promise(r => setTimeout(r, t)); const o = []; for (const t of ['dark','light']) { const b = document.querySelector(`[data-theme-set=${t}], [data-th=${t}]`); o.push(!!b); } return o; })()")
            print(name, out, th)
            await pg.screenshot(path=f'/tmp/kb_{name}.png'); await ctx.close()
        await b.close(); print('ERRORI:', errs or 'nessuno')
asyncio.run(main())
