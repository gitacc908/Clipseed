import { test } from "node:test";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

const home = process.env.STUDIO_BROWSER_TEST_URL;
const job = process.env.STUDIO_LIFEARC_JOB;
const setup = async (t) => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || "/opt/google/chrome/chrome", headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  return page;
};

test("Life Arc selects the production defaults and fits a narrow editor", { skip: !home, timeout: 45000 }, async (t) => {
  const page = await setup(t);
  await page.goto(new URL("/?form=long", home).href);
  await page.waitForSelector("#browseStyles:enabled");
  await page.click("#browseStyles");
  await page.click("#styleLibrary [data-style=lifearc]");
  await page.select("#targetLength", "480");
  await page.waitForFunction(() => Array.from(document.querySelectorAll("video")).some((v) =>
    v.currentSrc.includes("/examples/lifearc.mp4") && v.readyState >= 2));
  assert.deepEqual(await page.evaluate(() => ["fps", "format", "targetLength", "quality", "voiceMode"].map((s) =>
    document.getElementById(s).value)), ["24", "16:9", "480", "1080", "chatterbox"]);
  assert.match(await page.$eval("#musicTrack", (e) => e.value), /Original score/);
  assert.equal(await page.$eval("#toonShots", (e) => e.getAttribute("href")), "/toontales/?style=lifearc");
  await page.setViewport({ width: 380, height: 800 });
  await page.waitForFunction(() => {
    const hint = document.getElementById("lifeHint");
    return !hint.hidden && hint.scrollWidth <= hint.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth;
  });
});

test("art direction survives a reload and only travels with a Life Arc request", { skip: !home, timeout: 60000 }, async (t) => {
  const page = await setup(t);
  const sent = [];
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const p = new URL(req.url()).pathname;
    if (p === "/api/requirements") return req.respond({ contentType: "application/json", body: '{"ok":true}' });
    if (req.method() !== "POST") return req.continue();
    if (p === "/api/claude/auto") sent.push(JSON.parse(req.postData()));
    return req.respond({ status: 400, contentType: "application/json", body: '{"message":"Test only"}' });
  });
  await page.goto(new URL("/?form=long", home).href);
  const choose = async (style) => {
    await page.waitForSelector("#browseStyles:enabled");
    await page.click("#browseStyles");
    await page.click("#styleLibrary [data-style=" + style + "]");
  };
  await choose("lifearc");
  const topic = "The last bell maker", direction = "Give him a brass glove.";
  await page.type("#brief", topic);
  await page.click("#lifeHint button");
  await page.type("#lifeDirection", direction);
  await page.click("#lifeDialog .primary");
  await page.reload();
  await page.waitForSelector("#lifeHint:not([hidden]) button.has-notes");
  assert.equal(await page.$eval("#lifeDirection", (e) => e.value), direction);
  for (const style of ["lifearc", "toontales"]) {
    if (style !== "lifearc") {
      await page.reload();
      await choose(style);
      assert.ok(await page.$eval("#lifeHint", (e) => e.hidden));
    }
    const posted = page.waitForResponse((r) => r.url().endsWith("/api/claude/auto"));
    await page.click("#make");
    await posted;
    assert.equal(sent.at(-1).theme, style);
    assert.equal(sent.at(-1).text, topic);
    assert.equal(sent.at(-1).idea, "");
    assert.equal(sent.at(-1).lifeDirection, style === "lifearc" ? direction : undefined);
  }
  await page.reload();
  await choose("lifearc");
  await page.click("#lifeHint button");
  await page.click("#lifeClear");
  assert.equal(await page.$eval("#lifeDirection", (e) => e.value), "");
});

// Run against a real local film. Stub only the commission, so this test
// never spends an image request, starts a render or changes the archive.
test("the edit page steps through the published MP4, operates a model and discards draft changes independently",
  { skip: !job || !home, timeout: 300000 }, async (t) => {
    const page = await setup(t);
    const route = "/api/toontales/films/" + job;
    const info = await (await fetch(new URL(route, home))).json();
    const requests = [];
    await page.setRequestInterception(true);
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      if (path === route + "/asset") {
        const data = JSON.parse(r.postData());
        requests.push([data.kind, data.which, data.notes]);
        return r.respond({ contentType: "application/json", body: JSON.stringify({ status: "done", code: info.code }) });
      }
      if (r.method() === "POST" && !["/picture", "/take"].some((part) => path === route + part)) return r.abort();
      return r.continue();
    });
    await page.goto(new URL("/toontales/?style=lifearc&job=" + job, home).href);
    await page.waitForSelector("#review:not([hidden]) #cut option");
    const cuts = info.shots.flatMap((s) => s.cuts);
    assert.equal((await page.$$("#cut option")).length, cuts.length);
    await page.waitForFunction(() => document.getElementById("video").readyState >= 1);
    await page.click("#cutNext");
    const next = Math.ceil(cuts[1].t * 24 - 1e-6);
    const at = (n) => page.waitForFunction((k) => {
      const v = document.getElementById("video");
      return !v.seeking && Math.floor(v.currentTime * 24) === k;
    }, {}, n);
    await at(next);
    await page.keyboard.press(".");
    await at(next + 1);
    const link = new URL(await page.$eval("#timecode", (a) => a.href));
    assert.equal(link.searchParams.get("job"), job);
    assert.equal(link.searchParams.get("frame"), String(next + 1));
    await page.goto(link.href);
    await at(next + 1);
    assert.equal(await page.$eval("#cut", (e) => e.value), "1");
    await page.click("#frameBack");
    await at(next);
    await page.click("#shotLink");
    const loaded = (selector) => page.waitForFunction((key) => document.querySelector(key)?.naturalWidth > 0, { timeout: 70000 }, selector);
    await loaded(".shot img");
    await loaded("#sets img");
    await loaded("#castPicture");
    await loaded("#models img");
    await page.click("#models .asset > button");
    await loaded("#models .mechanism img");
    await page.focus("#models input[type=range]");
    await page.keyboard.press("End");
    assert.match(await page.$eval("#models output", (e) => e.textContent), /100%/);
    await page.click(".shot .coverage input");
    await page.waitForSelector(".shot.changed .restore:not([hidden])", {timeout: 70000});
    await page.waitForSelector(".shot.changed .movement button:enabled", { visible: false });
    await page.click(".shot.changed .movement summary");
    await page.waitForSelector(".shot.changed .motionFields input:enabled");
    await page.$eval(".shot.changed .motionFields input", (el) => { el.value = ".13"; });
    await page.click(".shot.changed .movement button");
    await page.waitForFunction(() => document.querySelector(".shot.changed .movement small").textContent.includes("Saved to draft"), {timeout: 90000});
    await page.waitForSelector(".shot.changed .playDraft:enabled");
    await page.click(".shot.changed .playDraft");
    await page.waitForFunction(() => document.querySelector("dialog.take video")?.readyState >= 2, {timeout: 120000});
    const frame = await page.$eval("dialog.take video", (v) => {
      v.pause();
      v.currentTime = .025;
      return [v.videoWidth, v.videoHeight];
    });
    assert.deepEqual(frame, [1920, 1080]);
    await page.waitForFunction(() => !document.querySelector("dialog video").seeking);
    await page.keyboard.press(".");
    await page.waitForFunction(() => Math.floor(document.querySelector("dialog video").currentTime * 24) === 1);
    const archiveTime = await page.$eval("#video", (v) => v.currentTime);
    await page.click("dialog .compare");
    const paired = (n) => page.waitForFunction((frame) => {
      const [draft, saved] = document.querySelectorAll("dialog .comparing video");
      const absolute = Number(document.querySelector("dialog output").textContent.split(" ")[1]);
      return draft?.paused && !draft.seeking && Math.floor(draft.currentTime * 24) === frame &&
        saved?.paused && !saved.seeking && saved.readyState >= 2 && getComputedStyle(saved).visibility === "visible" &&
        saved.currentSrc === document.getElementById("video").currentSrc && Math.floor(saved.currentTime * 24) === absolute;
    }, {}, n);
    await paired(1);
    await page.keyboard.press(",");
    await paired(0);
    await page.setViewport({ width: 380, height: 800 });
    assert.ok(await page.$eval("dialog", (d) => d.scrollWidth <= d.clientWidth + 1));
    await page.click("dialog .compare");
    assert.equal(await page.$eval("dialog video", (v) => v.controls), true);
    await page.setViewport({ width: 1440, height: 960 });
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog.take", { hidden: true });
    assert.equal(await page.$eval("#video", (v) => v.currentTime), archiveTime);
    await page.waitForSelector("#sets details textarea:enabled");
    await page.click("#sets summary");
    await page.type("#sets textarea", "Preserve the existing art");
    await page.click("#sets details button");
    await page.waitForSelector("#sets .asset.revised", {timeout: 70000});
    await page.waitForSelector("#render:enabled");
    await page.reload();
    await page.waitForSelector("#sets .asset.revised");
    await loaded("#sets .asset.revised img");
    assert.equal((await page.$$(".shot.changed")).length, 1);
    await page.click(".shot.changed .movement summary");
    await page.waitForSelector(".shot.changed .motionFields input");
    assert.equal(await page.$eval(".shot.changed .motionFields input", (el) => el.valueAsNumber), .13);
    assert.match(await page.$eval("#draft", (e) => e.textContent), /Saved in this browser/);
    assert.deepEqual(requests, [["set", info.sets[0], "Preserve the existing art"]]);
    await page.click(".shot.changed .restore");
    assert.equal((await page.$$(".shot.changed")).length, 0);
    assert.equal(await page.$eval("#render", (e) => e.hidden), false);
    await page.click("#sets details button:last-child");
    assert.equal(await page.$eval("#render", (e) => e.hidden), true);
    await page.reload();
    await page.waitForSelector(".shot");
    assert.equal((await page.$$(".shot.changed, .asset.revised")).length, 0);
    assert.equal(await page.$eval("#draft", (e) => e.hidden), true);
    await page.setViewport({ width: 380, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  });

test("Cast & shots displays the attached design notes as plain text and clears them when switching films",
  { skip: !job || !home, timeout: 60000 }, async (t) => {
    const page = await setup(t);
    const route = "/api/toontales/films/" + job;
    const info = await (await fetch(new URL(route, home))).json();
    const board = await (await fetch(new URL(route + "/board", home))).json();
    const note = "Use tarnished copper.\nKeep this <em>word</em> off screen.";
    const second = job + "copy";
    await page.setRequestInterception(true);
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      const send = (data) => r.respond({ contentType: "application/json", body: JSON.stringify(data) });
      if (path === "/api/toontales/films")
        return send([{ jobId: job, name: info.name }, { jobId: second, name: "Without notes" }]);
      if (path === route + "copy") return send({ ...info, jobId: second, title: "Without notes" });
      if (path === route + "/board" || path === route + "copy/board") {
        const data = structuredClone(board);
        data[0].film.lifeDirection = path === route + "/board" ? note : "";
        return send(data);
      }
      if (r.resourceType() === "image" || r.method() === "POST") return r.abort();
      return r.continue();
    });
    await page.goto(new URL("/toontales/?style=lifearc&job=" + job, home).href);
    await page.waitForSelector("#visualNotes:not([hidden])");
    await page.click("#visualNotes summary");
    assert.equal(await page.$eval("#visualNotes p", (el) => el.textContent), note);
    assert.equal(await page.$("#visualNotes em"), null);
    await page.select("#films", second);
    await page.waitForSelector("#visualNotes[hidden]");
    assert.equal(await page.$eval("#visualNotes p", (el) => el.textContent), "");
  });
