import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

mkdirSync("shots", { recursive: true });
const url = pathToFileURL("prototype/climb.html").href;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const thoughts = ["warm socks", "the sun on the kitchen table", "a friend who calls back", "that long walk", "how the air smelled", "having time today", "music in the morning", "learning new things", "everything ahead"];

const looks = ["stairs", "pool", "drawn"];
for (const name of looks.filter((l) => !process.argv[2] || l === process.argv[2])) {
  const i = looks.indexOf(name);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const problems = [], requests = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
  page.on("request", (r) => requests.push(r.url()));
  const d = () => page.evaluate(() => ({ ...document.body.dataset }));
  const shot = (s) => page.screenshot({ path: `shots/${name}-${s}.png`, timeout: 90000 });
  const press = async (k, n = 1) => { for (let j = 0; j < n; j++) await page.keyboard.press(k); await page.waitForTimeout(260); };
  const say = async (t) => { await page.keyboard.type(t); await press("Enter"); };

  await page.goto(url);
  await press("ArrowRight", i);
  await page.waitForFunction((n) => document.body.dataset.ready === n, name, { timeout: 60000 });
  await press("ArrowDown", 2);
  await page.waitForTimeout(4000);
  await shot("1-start");
  await press("Enter");
  assert.deepEqual([(await d()).phase, (await d()).level], ["link", "16"]);
  const loaded = requests.length;

  await press("Enter");
  assert.equal((await d()).links, "0", "empty thought adds nothing");
  for (const t of thoughts.slice(0, 3)) await say(t);
  assert.equal((await d()).phase, "checkin");
  await press("ArrowUp", 6);
  await shot("2-checkin");
  await press("Enter");
  assert.equal((await d()).level, "10");
  await page.waitForTimeout(4000);
  for (const t of thoughts.slice(3, 5)) await say(t);
  await page.waitForTimeout(2500);
  await shot("3-climbing");
  await say(thoughts[5]);
  await press("ArrowDown", 2);
  await press("Enter");
  assert.deepEqual([(await d()).level, (await d()).links], ["12", "6"], "going down keeps the chain");
  if (i === 0) {
    await page.waitForTimeout(18000);
    assert.equal(await page.locator("#chain b").count(), 1, "17 seconds turns the link gold");
    await page.reload();
    await page.waitForFunction(() => document.body.dataset.ready);
    assert.deepEqual([(await d()).level, (await d()).links], ["12", "6"], "progress survives a reload");
  }
  const before = requests.length;
  for (const t of thoughts.slice(6)) await say(t);
  assert.equal((await d()).inside, "false", "links alone do not open the vortex");
  await press("ArrowUp", 8);
  await press("Enter");
  assert.deepEqual([(await d()).level, (await d()).inside], ["4", "true"], "links plus a high check-in open it");
  await page.waitForTimeout(9000);
  await shot("4-vortex");
  assert.equal(requests.length, before, "thoughts are never sent anywhere");
  if (i !== 0) assert.equal(requests.length, loaded);
  await press("Escape");
  await shot("5-finish");
  assert.equal((await d()).phase, "finish");
  await page.evaluate(([look, words]) => localStorage.setItem("climb-prototype-1", JSON.stringify({
    phase: "link", look, sel: 8, level: 8, start: 4, starts: [4, 4], best: 30, checked: 30, trail: [4, 8],
    chain: Array.from({ length: 30 }, (_, n) => ({ t: words[n % words.length], held: n > 25 })),
  })), [i, thoughts]);
  await page.reload();
  await page.waitForFunction((n) => document.body.dataset.ready === n, name, { timeout: 60000 });
  await page.waitForTimeout(3000);
  await shot("6-long-chain");
  assert.deepEqual(problems.filter((p) => !/GPU stall|GL Driver Message/.test(p)), []);
  console.log(`ok ${name}`);
  await context.close();
}

const calm = await browser.newPage({ reducedMotion: "reduce" });
const errs = [];
calm.on("pageerror", (e) => errs.push(String(e)));
await calm.goto(url);
await calm.waitForFunction(() => document.body.dataset.ready);
assert.deepEqual(errs, []);
console.log("ok reduced motion");
await browser.close();
