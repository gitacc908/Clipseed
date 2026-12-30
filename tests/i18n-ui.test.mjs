import {test} from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.STUDIO_BROWSER_TEST_URL;
const url=base && new URL('/studio',base).href;
test('Studio restores a draft that used a retired style', {skip:!url, timeout:30000}, async () => {
  const browser = await puppeteer.launch({executablePath:process.env.PULT_CHROME || '/opt/google/chrome/chrome', headless:true, args:['--no-sandbox']});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.evaluateOnNewDocument(() => {
      if (sessionStorage.getItem('draft-seeded')) return;
      localStorage.setItem('motion-studio', JSON.stringify({theme:'stock', niche:'fun', format:'16:9', text:'Keep this script.'}));
      localStorage.setItem('studio-recent-styles', JSON.stringify(['paper', 'anime', 'fun', 'gymcomic']));
      sessionStorage.setItem('draft-seeded', '1');
    });
    await page.goto(url, {waitUntil:'networkidle2'});
    const styles = await page.evaluate(async () => (await (await fetch('/api/options')).json()).themes);
    assert.deepEqual(await page.$$eval('#styles .tile', tiles => tiles.map(tile => tile.dataset.id)), styles.map(style => style.id));
    assert.deepEqual(await page.$$eval('#styles [data-form="long"]', tiles => tiles.map(tile => tile.dataset.id).sort()), ['chronicle', 'ifyou', 'inkstage', 'kutzergast', 'lifearc', 'toontales', 'whatif']);
    assert.equal(await page.$eval('#theme', input => input.value), styles.find(s => s.contentForm !== 'long').id);
    assert.equal(await page.$eval('#format', input => input.value), '9:16');
    assert.equal(await page.$eval('#text', input => input.value), 'Keep this script.');
    assert.equal((await page.$$('#styleRecent button')).length, 1);
    await page.click('#matsBox summary');
    const tabs = await page.$$eval('#matTabs [data-tab]', buttons => buttons.map(button => button.dataset.tab));
    assert.ok(tabs.includes('characters'));
    for (const tab of tabs) await page.click(`#matTabs [data-tab="${tab}"]`);
    await page.click('#matsBox summary');
    await page.click('#styles [data-id="gymcomic"]');
    await page.reload({waitUntil:'networkidle2'});
    assert.equal(await page.$eval('#styles .tile[aria-pressed="true"]', tile => tile.dataset.id), 'gymcomic');
    assert.equal(await page.$eval('#stylePreview', video => video.getAttribute('src')), '/examples/gymcomic.mp4');
    assert.equal(await page.$eval('#text', input => input.value), 'Keep this script.');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('Clipseed: browser locale, live override, persistence, source values and responsive header', {skip:!url,timeout:60000},async()=>{
 const browser=await puppeteer.launch({executablePath:process.env.PULT_CHROME || '/opt/google/chrome/chrome',headless:true,args:['--no-sandbox']});
 try {
  for(const [locale,expected] of [['en-US','en'],['ru-RU','ru'],['es-ES','en']]){
   const context=await browser.createBrowserContext(),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.evaluateOnNewDocument(locale=>{Object.defineProperty(navigator,'languages',{get:()=>[locale]});Object.defineProperty(navigator,'language',{get:()=>locale});},locale);
   await page.setViewport({width:1440,height:1000});
   await page.goto(url,{waitUntil:'networkidle2'});
   assert.equal(await page.$eval('html',e=>e.lang),expected);
   assert.equal(await page.$eval('#uiLanguageFlag',e=>e.getAttribute('src')),`/icons/flag-${expected}.svg`);
   assert.equal(await page.$eval('#uiLanguage',e=>getComputedStyle(e).opacity),'0');
   assert.equal(await page.title(),'Full Studio · Clipseed');
   assert.equal(await page.$('#accountConfigure'),null);
   assert.equal(await page.$eval('.studio-brand strong',e=>e.textContent),'Clipseed');
   if(locale==='en-US'){
    assert.match(await page.$eval('.workspace-intro h1',e=>e.textContent),/Mode and style/);
    const before=await page.evaluate(()=>{document.getElementById('text').value='Мой сценарий — не переводить';document.getElementById('code').value='// Код сцены: привет';document.getElementById('title').value='Мой заголовок';return {values:values(),options:[...document.querySelectorAll('option')].map(o=>o.value)};});
    await page.select('#uiLanguage','ru');
    assert.equal(await page.$eval('#uiLanguageFlag',e=>e.getAttribute('src')),'/icons/flag-ru.svg');
    assert.equal(await page.$eval('html',e=>e.lang),'ru');
    assert.match(await page.$eval('.workspace-intro h1',e=>e.textContent),/Режим и стиль/);
    await page.select('#uiLanguage','en');
    const after=await page.evaluate(()=>({values:values(),options:[...document.querySelectorAll('option')].map(o=>o.value)}));assert.deepEqual(after,before);
    await page.evaluate(()=>{document.getElementById('plotStatus').textContent='Подключите ИИ в панели аккаунта.';});
    await page.waitForFunction(()=>document.getElementById('plotStatus').textContent==='Connect an AI account in account settings.');
    await page.click('#accountOpen');assert.equal(await page.$eval('#accountDialog',e=>e.open),true);await page.keyboard.press('Escape');
    await page.click('[data-m="manual"]');await page.waitForFunction(()=>document.querySelector('#stepsNav [data-k="ai"]').textContent.includes('AI instructions'));
    await page.select('#uiLanguage','ru');assert.match(await page.$eval('#stepsNav [data-k="answer"]',e=>e.textContent),/Вставьте ответ ИИ/);
    await page.select('#uiLanguage','en');assert.match(await page.$eval('#stepsNav [data-k="answer"]',e=>e.textContent),/Paste the AI response/);
    await page.click('[data-m="simple"]');
    await page.evaluate(()=>scrollTo(0,0));
    for(const theme of ['light','dark']){await page.evaluate(theme=>{document.querySelector(`[data-t="${theme}"]`).click();},theme);await new Promise(resolve=>setTimeout(resolve,250));await page.screenshot({path:`/tmp/reelpilot-${theme}.png`});}
    for(const width of [390,320]){await page.setViewport({width,height:844});await page.evaluate(()=>scrollTo(0,0));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);await page.click('#accountOpen');assert.equal(await page.$eval('#accountDialog',e=>e.open),true);await page.keyboard.press('Escape');}
    await page.select('#uiLanguage','ru');await page.reload({waitUntil:'networkidle2'});assert.equal(await page.$eval('html',e=>e.lang),'ru');
    await page.select('#uiLanguage','auto');assert.equal(await page.$eval('html',e=>e.lang),'en');
   }
   assert.deepEqual(errors,[]);await context.close();
  }
 } finally {await browser.close();}
});
