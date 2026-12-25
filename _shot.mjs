import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/home/lawlight/Clipseed/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell', headless: true });
const p = await b.newPage(); await p.setViewport({ width: 1400, height: 1000 });
p.on('pageerror', e => console.log('PAGEERROR', e.message));
await p.goto('http://localhost:3291/', { waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 2500));
const state = () => p.evaluate(() => ({ mode: document.querySelector('#voiceMode').value, tpl: document.querySelector('#lumeanTemplate').selectedOptions[0]?.text, name: document.querySelector('#voiceName').textContent, info: document.querySelector('#voiceInfo').textContent, field: !document.querySelector('#lumeanField').hidden }));
console.log('start', JSON.stringify(await state()));
for (const id of ['gainscan3','gainscan7','chronicle']) {
  await p.evaluate(() => document.querySelector('#browseStyles').click()); await new Promise(r => setTimeout(r, 500));
  const tiles = await p.$$('#styleLibrary [data-style]');
  let clicked=false; for (const t of tiles) if (await t.evaluate((e, id) => e.dataset.style === id, id)) { await t.click(); clicked=true; break; }
  await new Promise(r => setTimeout(r, 700));
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  console.log(id, clicked, JSON.stringify(await state()));
}
await p.evaluate(() => document.querySelector('#audioDialog').showModal()); await new Promise(r => setTimeout(r, 300));
await (await p.$('#audioDialog')).screenshot({ path: '/tmp/claude-1000/s/137391520335/scratchpad/audio.png' });
await b.close();
