const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  p.on('console', m => { const t = m.text(); if (!t.includes('GPU stall')) console.log('console:', t); });
  await p.goto('http://127.0.0.1:8766/sheet.html'); await p.waitForFunction('window.ready === true', null, { timeout: 120000 });
  for (const job of process.argv.slice(2)) {
    const [fn, arg] = job.split(':');
    await p.evaluate(([fn, arg]) => window[fn](arg), [fn, arg]);
    await p.screenshot({ path: `out/${fn}${arg ? '-' + arg : ''}.png` }); console.log('ok', job);
  }
  await b.close();
})();
