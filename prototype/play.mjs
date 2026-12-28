import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

mkdirSync("shots", { recursive: true });
const url = pathToFileURL("prototype/climb.html").href;
const key = "climb-prototype-2";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const thoughts = ["warm socks", "the sun on the kitchen table", "a friend who calls back", "that long walk", "how the air smelled", "having time today", "music in the morning", "learning new things", "a good night's sleep", "everything ahead", "this very moment"];
const problems = [], requests = [];

async function open(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver Message/.test(m.text()) && problems.push(m.text()));
  page.on("request", (r) => requests.push(r.url()));
  const ready = () => page.waitForFunction(() => document.body.dataset.ready === "true");
  await page.goto(url);
  await ready();
  const d = () => page.evaluate(() => ({ ...document.body.dataset }));
  const press = async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); await page.waitForTimeout(260); };
  return {
    page, d, press,
    shot: (name) => page.screenshot({ path: `shots/${name}.png` }),
    say: async (t) => { await page.keyboard.type(t); await press("Enter"); },
    landed: () => page.waitForFunction(() => document.body.dataset.step === document.body.dataset.links && document.body.dataset.busy === "false", null, { timeout: 60000 }),
    seed: async (state) => {
      await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
      await page.reload();
      await ready();
      await page.waitForTimeout(2500);
    },
  };
}

const scenes = {
  async climb() {
    const g = await open();
    await g.press("ArrowDown", 2);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).level], ["link", "16"]);
    await g.press("Enter");
    assert.equal((await g.d()).links, "0", "empty statement adds nothing");
    const before = requests.length;
    for (const [i, t] of thoughts.slice(0, 5).entries()) {
      await g.say(t);
      if (i === 1) for (const n of [1, 2, 3, 4]) { await g.shot(`leap-${n}`); await g.page.waitForTimeout(150); }
      await g.landed();
      assert.equal((await g.d()).step, String(i + 1), "every statement moves him one stair");
      if (i === 3) await g.shot("stairs");
    }
    assert.equal((await g.d()).phase, "checkin", "check-in after five");
    await g.press("ArrowUp", 6);
    await g.page.waitForTimeout(2500);
    await g.shot("checkin");
    await g.press("Enter");
    for (const t of thoughts.slice(5, 10)) await g.say(t);
    await g.landed();
    assert.deepEqual([(await g.d()).inside, (await g.d()).step], ["false", "10"], "statements alone do not open the vortex");
    await g.press("ArrowUp", 6);
    await g.press("Enter");
    assert.equal((await g.d()).inside, "true", "ten statements and a high check-in open it");
    await g.page.waitForTimeout(8000);
    await g.say(thoughts[10]);
    await g.landed();
    await g.shot("vortex");
    assert.equal(requests.length, before, "statements are never sent anywhere");
    await g.press("Escape");
    await g.shot("finish");
  },
  async faces() {
    const g = await open();
    await g.press("ArrowDown", 8);
    for (let level = 22; level >= 1; level--) {
      if ([22, 19, 17, 14, 11, 8, 5, 1].includes(level)) { await g.page.waitForTimeout(1500); await g.shot(`face-${String(level).padStart(2, "0")}`); }
      await g.press("ArrowUp");
    }
  },
  async long() {
    const g = await open();
    const trail = [[16, 0], [12, 5], [13, 10], [9, 15], [7, 20], [8, 25], [6, 30]].map(([level, at]) => ({ level, at }));
    const chain = Array.from({ length: 32 }, (_, i) => ({ t: thoughts[i % 11], level: 16 - Math.floor(i / 3), held: i === 31 }));
    const past = Array.from({ length: 6 }, (_, i) => ({ t: `an earlier good thing, number ${i + 1}`, level: 12, held: false }));
    await g.seed({ past, phase: "link", sel: 6, level: 6, start: 16, starts: [16, 14], best: 32, checked: 30, trail, chain });
    await g.shot("long");
    assert.equal(await g.page.locator("#said li:not(.head)").count(), 38, "every statement is listed, earlier climbs too");
    await g.press("PageDown", 6);
    await g.page.waitForTimeout(1200);
    const oldest = g.page.getByText("an earlier good thing, number 1", { exact: true });
    const [row, box] = [await oldest.boundingBox(), await g.page.locator("#said").boundingBox()];
    assert.ok(row.y >= box.y && row.y + row.height <= box.y + box.height + 1, "the oldest one can be reached by keyboard");
    await g.shot("long-scrolled");
    for (const t of thoughts.slice(0, 3)) await g.say(t);
    await g.landed();
    await g.press("ArrowDown", 5);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).level, (await g.d()).step], ["11", "35"], "a lower check-in keeps every stair");
    await g.press("Escape");
    await g.shot("long-finish");
    await g.press("Enter");
    assert.equal((await g.d()).phase, "title");
    await g.page.reload();
    assert.equal(await g.page.locator("#said li:not(.head)").count(), 41, "a new climb and a reload lose nothing");
  },
  async moving() {
    const g = await open({ reducedMotion: "reduce" });
    await g.press("Enter");
    await g.page.waitForTimeout(2500);
    const frames = [];
    for (let i = 0; i < 2; i++) { frames.push((await g.page.screenshot()).toString("base64")); await g.page.waitForTimeout(1200); }
    const changed = await g.page.evaluate(async (pngs) => {
      const [a, b] = await Promise.all(pngs.map(async (p) => {
        const image = new Image();
        image.src = `data:image/png;base64,${p}`;
        await image.decode();
        const c = new OffscreenCanvas(900, 500).getContext("2d");
        c.drawImage(image, 0, 0);
        return c.getImageData(0, 0, 900, 500).data;
      }));
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
      return n / (a.length / 4);
    }, frames);
    console.log(`idle picture changing: ${(changed * 100).toFixed(1)}% in about a second`);
    assert.ok(changed > 0.02, "the world moves on its own, even when the computer asks for less motion");
    await g.say(thoughts[0]);
    await g.page.waitForTimeout(18000);
    await g.page.reload();
    const saved = await g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    assert.deepEqual([saved.chain.length, saved.chain[0].held], [1, true], "progress and the gold stair survive a reload");
  },
};

const scene = process.argv[2];
await scenes[scene]();
assert.deepEqual(problems, []);
console.log(`ok ${scene}`);
await browser.close();
