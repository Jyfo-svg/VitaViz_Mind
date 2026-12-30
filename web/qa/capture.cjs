// Optional QA only. Use a local installation of playwright-core with Microsoft Edge.
const {chromium} = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({channel:"msedge", headless:true});
  try {
    const page = await browser.newPage({viewport:{width:393,height:852}, deviceScaleFactor:1, isMobile:true,
      hasTouch:true, serviceWorkers:"block", locale:"zh-CN", timezoneId:"Asia/Shanghai",colorScheme:"light"});
    const dir = path.resolve("../docs/screens");
    fs.mkdirSync(dir, {recursive:true});
    const blocked = [], errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => {if(m.type()==="error") errors.push(m.text())});
    page.setDefaultTimeout(9000);
    await page.route("**/*", route => {
      const u = new URL(route.request().url());
      if (u.origin !== "https://showcase.invalid" || !/^\/(index\.html|assets\/[\w-]+\.(css|js))$/.test(u.pathname)) {
        blocked.push(u.origin);
        return route.abort();
      }
      return route.fulfill({path:path.resolve("dist",u.pathname.slice(1))});
    });
    await page.clock.setFixedTime(new Date("2026-12-28T18:00:00+08:00"));
    await page.goto("https://showcase.invalid/index.html");
    const nav = page.locator("nav");
    await nav.waitFor();
    async function shot(name){
      await page.waitForTimeout(1400);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:path.join(dir,name+".png"),animations:"disabled"});
      console.log(name, (await page.locator("body").innerText()).slice(0,48));
    }
    await shot("overview");
    await nav.getByText("趋势",{exact:true}).click();
    await shot("trends");
    await nav.getByText("运动",{exact:true}).click();
    await page.getByRole("tab",{name:"骑行",exact:true}).waitFor();
    await shot("cycling");
    await nav.getByText("AI",{exact:true}).click();
    await page.locator(".vv-ai-composer textarea:enabled").fill("最近一周睡眠怎么样？");
    await page.locator(".vv-ai-send").click();
    await page.locator(".vv-ai-stop").waitFor({state:"hidden",timeout:45000});
    await shot("assistant");
    assert.deepEqual(blocked,[]);
    assert.deepEqual(errors,[]);
    console.log("No external requests or page errors");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
