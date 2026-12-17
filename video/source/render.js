const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [,, mode, a, b] = process.argv;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => console.log('console:', m.text()));
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.goto('http://127.0.0.1:8765/index.html');
  await page.waitForFunction('window.ready === true', null, { timeout: 600000 });
  if (mode === 'test') {
    for (const t of a.split(',').map(Number)) {
      const s = Date.now(); await page.evaluate(t => window.renderFrame(t), t);
      await page.screenshot({ path: `test/t${t}.jpg`, type: 'jpeg', quality: 85 });
      console.log('frame', t, Date.now() - s, 'ms');
    }
  } else {
    const fps = 24, start = +a, end = +b;
    fs.mkdirSync('frames', { recursive: true });
    for (let i = start; i < end; i++) {
      await page.evaluate(t => window.renderFrame(t), i / fps);
      await page.screenshot({ path: `frames/f${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
      if (i % 100 === 0) console.log('frame', i);
    }
  }
  await browser.close();
})();
