const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [,, outDir, list] = process.argv; fs.mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', e => console.log('pageerror:', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()); });
  await p.goto('http://127.0.0.1:8768/index.html'); await p.waitForFunction('window.ready === true', null, { timeout: 180000 });
  const frames = list ? list.split(',').map(s => Math.round(parseFloat(s) * 24)) : [...Array(1440).keys()];
  const [lo, hi] = (process.env.RANGE || '0,1440').split(',').map(Number);
  for (const i of frames) { if (i < lo || i >= hi) continue; await p.evaluate(t => window.renderFrame(t), i / 24); await p.screenshot({ path: `${outDir}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); }
  await b.close(); console.log('done');
})();
