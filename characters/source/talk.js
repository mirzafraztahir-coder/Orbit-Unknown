const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [,, who, vjson, lineWho, lineText, outDir, test] = process.argv;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  await p.goto(`http://127.0.0.1:8766/talk.html?who=${who}`); await p.waitForFunction('window.ready === true', null, { timeout: 120000 });
  const vis = JSON.parse(fs.readFileSync(vjson)); await p.evaluate(([v, w, t]) => window.setup(v, { who: w, text: t }), [vis, lineWho, lineText]);
  fs.mkdirSync(outDir, { recursive: true });
  const N = test ? test.split(',').map(Number) : [...Array(vis.frames.length + 12).keys()];
  for (const i of N) { await p.evaluate(t => window.renderFrame(t), i / 24); await p.screenshot({ path: `${outDir}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  await b.close(); console.log('done', N.length);
})();
