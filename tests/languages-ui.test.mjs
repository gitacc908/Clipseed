// Opt-in real browser check: STUDIO_BROWSER_TEST_URL=http://127.0.0.1:3210/studio/ node --test tests/languages-ui.test.mjs
// Model/render writes are intercepted; this never creates a real video or changes the account.
import { test } from "node:test";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

test("browser: plot edits, seven language choices, persistence, output links and retry", { skip: !process.env.STUDIO_BROWSER_TEST_URL, timeout: 60000 }, async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.PULT_CHROME || "/usr/bin/google-chrome", headless: true, args: ["--disable-gpu"] });
  try {
    const page = await browser.newPage(), errors = [], requests = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setRequestInterception(true);
    let holdPlot = true, pollCount = 0, retry = false;
    page.on("request", (req) => {
      const url = new URL(req.url()), json = (data) => req.respond({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
      if (url.pathname === "/api/claude/status") return json({ model: "codex", codex: { ok: true, method: "chatgpt" } });
      if (url.pathname === "/api/plot") { requests.push(JSON.parse(req.postData())); return json({ id: "wuiplot" }); }
      if (url.pathname === "/api/claude/write/wuiplot") return json({ id: "wuiplot", status: holdPlot ? "running" : "done", stage: "Plot", plot: "1. Generated plot." });
      if (url.pathname === "/api/languages" && req.method() === "POST") { requests.push(JSON.parse(req.postData())); return json({ id: "wuilanguages" }); }
      if (url.pathname === "/api/languages/wuilanguages/retry") { retry = true; return json({ id: "wuilanguages" }); }
      if (url.pathname === "/api/languages/wuilanguages") {
        pollCount++;
        return json({ id: "wuilanguages", status: retry ? "done" : "error", stage: "Versions", seconds: 4, outputs: [
          { language: "en", label: "English", status: "done", videoUrl: "/renders/test-en.mp4", duration: 6 },
          { language: "ja", label: "Japanese", status: retry ? "done" : "error", ...(retry ? { videoUrl: "/renders/test-ja.mp4", duration: 7 } : { error: "Try again" }) },
        ] });
      }
      req.continue();
    });
    await page.goto(process.env.STUDIO_BROWSER_TEST_URL, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => document.querySelectorAll("#languageList input").length === 7);
    await page.evaluate(() => {
      document.getElementById("text").value = "Every set counts.";
      document.getElementById("code").value = "ORIGINAL SCENE";
      document.getElementById("plot").value = "My original plot.";
      document.querySelector('#styles [data-id="gymmotion"]').click();
      document.getElementById("plotBtn").click();
    });
    await page.waitForFunction(() => !document.getElementById("plotCancel").classList.contains("hidden"));
    await page.$eval("#plot", (el) => { el.value = "Edited while AI was working."; });
    holdPlot = false;
    await page.waitForFunction(() => !document.getElementById("plotDraftBox").classList.contains("hidden"));
    assert.equal(await page.$eval("#plot", (el) => el.value), "Edited while AI was working.");
    await page.evaluate(() => {
      for (const id of ["en", "ja"]) document.querySelector(`#languageList input[value="${id}"]`).checked = true;
      const voice = document.querySelector('#languageList select[data-language="ja"]');
      voice.value = "ja-JP-NanamiNeural";
      voice.dispatchEvent(new Event("change", { bubbles: true }));
      document.getElementById("languageMakeBtn").click();
    });
    await page.waitForFunction(() => document.querySelectorAll("#languageResults a[download]").length === 1);
    assert.deepEqual(requests.at(-1).outputLanguages, ["en", "ja"]);
    assert.equal(requests.at(-1).languageVoices.ja, "ja-JP-NanamiNeural");
    assert.equal(requests.at(-1).plot, "Edited while AI was working.");
    assert.equal(await page.$eval("#code", (el) => el.value), "ORIGINAL SCENE");
    await page.evaluate(() => document.getElementById("languageRetry").click());
    await page.waitForFunction(() => document.querySelectorAll("#languageResults a[download]").length === 2);
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(() => document.querySelectorAll("#languageResults a[download]").length === 2);
    assert.equal(await page.$$eval("#languageList input:checked", (els) => els.length), 2);
    assert.equal(await page.$eval('#languageList select[data-language="ja"]', (el) => el.value), "ja-JP-NanamiNeural");
    assert.ok(pollCount >= 3);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
