import asyncio, pathlib
from playwright.async_api import async_playwright
R = pathlib.Path('/home/claude/niktion-repo')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width':390,'height':844}, has_touch=True, is_mobile=True); pg = await ctx.new_page()
        await pg.goto((R/'.dev'/'dist'/'index.html').as_uri()); await pg.wait_for_timeout(2600)
        v0 = await pg.evaluate("document.body.dataset.view")
        await pg.evaluate("""(() => { const mk = (type, x) => { const t = new Touch({ identifier: 1, target: document.body, clientX: x, clientY: 400 }); document.body.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true })); };
          mk('touchstart', 8); mk('touchmove', 40); mk('touchmove', 110); mk('touchend', 110); })()""")
        await pg.wait_for_timeout(400); print('swipe', v0, '→', await pg.evaluate("document.body.dataset.view"))
        await b.close()
asyncio.run(main())
