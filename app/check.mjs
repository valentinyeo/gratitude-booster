// Plays the built app page (www) in a phone-sized browser, with stand-ins for what only a real phone has. Runs on GitHub Actions.
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import assert from "node:assert/strict";

mkdirSync("shots", { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".txt": "text/plain" };
const pixel = readFileSync("store/icon-512.png"), photos = new Set();
// Like the phone's own little server: what isn't there is answered with the page, and never with "not found"
createServer((q, r) => {
  const path = new URL(q.url, "http://x").pathname, pic = path.match(/photos\/([\w-]+)\.jpg$/)?.[1];
  if (pic) return photos.has(pic) ? r.writeHead(200, { "content-type": "image/png" }).end(pixel) : r.writeHead(404).end();
  const file = path !== "/" && existsSync(`www${path}`) ? `www${path}` : "www/index.html";
  r.writeHead(200, { "content-type": TYPES[extname(file)] }).end(readFileSync(file));
}).listen(8124);
const url = "http://localhost:8124/", KEY = "climb-prototype-2";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

// The phone's parts that a browser doesn't have. Everything they are asked is written down in window.asked
const phone = () => {
  const asked = window.asked = [], on = window.on = {};
  // The page talks to these exactly as it does on a phone: by name, through the bridge
  const phone = {
    OwnSpeech: {
      able: () => ({ hears: true }),
      start: (o) => { asked.push(["start", o.long]); if (window.refuse) throw Object.assign(new Error("no"), { code: window.refuse }); },
      stop: () => { asked.push(["stop"]); if (window.lastWords) { on.heard({ text: window.lastWords }); window.lastWords = ""; } setTimeout(() => on.over({}), 50); },
    },
    App: { minimizeApp: () => { asked.push(["minimize"]); } },
    Haptics: { impact: () => { asked.push(["buzz"]); } },
    LocalNotifications: {
      requestPermissions: () => ({ display: window.silent ? "denied" : "granted" }), checkPermissions: () => ({ display: localStorage.getItem("test-new-phone") ? "prompt" : "granted" }),
      cancel: () => { asked.push(["cancel"]); }, schedule: (o) => { asked.push(["remind", o.notifications[0].schedule.on.hour]); },
    },
  };
  window.Capacitor = {
    PluginHeaders: Object.entries(phone).map(([name, all]) => ({ name, methods: [...Object.keys(all).map((n) => ({ name: n, rtype: "promise" })), { name: "addListener", rtype: "callback" }, { name: "removeListener", rtype: "callback" }] })),
    nativePromise: async (name, method, o) => phone[name][method](o),
    nativeCallback: async (name, method, o, f) => { if (method === "addListener") on[o.eventName] = f; return "1"; },
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination) { const a = this.context.createAnalyser(); a.fftSize = 32768; (window.ears ??= []).push(a); connect.call(this, a); }
    return connect.call(this, to, ...rest);
  };
};
async function open() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), page = await context.newPage(), bad = [];
  await page.addInitScript(phone);
  page.on("pageerror", (e) => bad.push(String(e)));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver Message|404/.test(m.text())) bad.push(m.text()); });
  page.on("request", (q) => { const u = new URL(q.url()); if (!["blob:", "data:"].includes(u.protocol) && (u.origin !== "http://localhost:8124" || u.pathname.startsWith("/api"))) bad.push(`asked for ${q.url()}`); });
  const wait = (ms) => page.waitForTimeout(ms), ready = async () => { await page.waitForFunction(() => document.body.dataset.ready === "true"); await wait(300); };
  await page.goto(url);
  await ready();
  const phase = () => page.evaluate(() => document.body.dataset.phase), tap = async (q) => { await page.locator(q).first().tap(); await wait(350); };
  const back = async () => { await page.evaluate(() => on.backButton({})); await wait(350); };
  return {
    page, wait, ready, phase, tap, back,
    text: (q) => page.locator(q).first().textContent(),
    type: async (t) => { await page.locator("#thought").fill(t); await tap("#leap"); },
    shot: (name) => page.screenshot({ path: `shots/app-${name}.png` }),
    asked: (what) => page.evaluate((w) => window.asked.filter(([k]) => k === w), what),
    state: () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY),
    reload: async () => { await page.reload(); await ready(); },
    /* from the choice of games into one, answering the first question of the day when it comes */
    enter: async (n) => { await tap(`#games [data-n='${n}']`); if (await phase() === "title") { await tap("#s7"); await tap("#keys [data-do=enter]"); } },
    /* out again, telling how he feels when he is asked */
    home: async () => { for (let i = 0; i < 6 && await phase() !== "home"; i++) if (["check", "checkin", "after"].includes(await phase())) { await tap("#s7"); await tap("#keys [data-do=enter]"); } else await back(); assert.equal(await phase(), "home"); },
    end: async () => { assert.deepEqual(bad, [], "nothing broke and nothing was asked from the internet"); await context.close(); },
  };
}

const scenes = {
  async games() {
    const g = await open(), names = ["climb", "wheel", "mat", "rich", "nice", "better", "box", "plan", "script", "board", "fall", "pages"];
    await g.shot("home");
    assert.ok(await g.page.evaluate(() => document.fonts.check('18px "Averia Sans Libre"')), "its own characters");
    for (const [n, name] of names.entries()) {
      await g.enter(n);
      assert.notEqual(await g.phase(), "home", `${name} opens`);
      assert.doesNotMatch(await g.page.evaluate(() => document.body.innerText), /browser|this tab|reload|youtube|sign(ed)? in|paint|online/i, `the words in ${name}`);
      await g.wait(700);
      await g.shot(`game-${name}`);
      await g.home();
    }
    await g.back();
    assert.equal((await g.asked("minimize")).length, 1, "back on the first screen leaves the app");
    await g.end();
  },
  async keeps() {
    const g = await open();
    await g.enter(0);
    await g.type("the first warm sip of tea");
    await g.page.waitForFunction(() => window.asked.some(([k]) => k === "buzz"), null, { timeout: 25000 }).catch(() => assert.fail("the phone shakes when the dust lands"));
    const was = await g.state();
    await g.wait(800);
    // The phone ran out of room and emptied the web view
    await g.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("climb-")) localStorage.removeItem(k); });
    await g.reload();
    const now = await g.state();
    assert.deepEqual([now.chain.length, now.gold, now.chain[0].t], [1, was.gold, "the first warm sip of tea"], "the copy brings it back");
    // A hard stop: the web view comes back with an older save than the copy. Nothing may write while it is swapped, so the page is left first
    const blank = async (change) => { await g.page.goto(`${url}licenses.txt`); await g.page.evaluate(change, KEY); await g.page.goto(url); await g.ready(); };
    await blank((k) => { const s = JSON.parse(localStorage.getItem(k)); s.chain = []; s.gold = 0; localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem("climb-kept", "5"); });
    assert.equal((await g.state()).chain.length, 1, "the newer one wins");
    await blank((k) => { const c = JSON.parse(localStorage.getItem("CapacitorStorage.game")); c.at = 7; c.local[k] = JSON.stringify({ phase: "home", chain: [], gold: 0 }); localStorage.setItem("CapacitorStorage.game", JSON.stringify(c)); });
    assert.equal((await g.state()).chain.length, 1, "an old copy never writes over a newer save");
    // A morning page he hasn't let go yet survives the app being closed, and is nowhere once it flew away
    await g.home();
    await g.enter(11);
    await g.page.locator("#free").fill("what bothers me is the noise");
    await g.wait(900);
    await blank(() => sessionStorage.clear());
    assert.equal(await g.page.locator("#free").inputValue(), "what bothers me is the noise");
    await g.tap("#leap");
    assert.equal(await g.phase(), "wish");
    await g.type("a quiet evening");
    await g.wait(900);
    assert.doesNotMatch(await g.page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])), /what bothers me/, "a page he let go is nowhere");
    await g.end();
  },
  async keyboard() {
    const g = await open(), foot = () => g.page.locator("#thought").boundingBox().then((b) => b.y + b.height), high = g.page.viewportSize().height;
    await g.enter(0);
    await g.page.evaluate(() => dispatchEvent(Object.assign(new Event("keyboardWillShow"), { keyboardHeight: 336 })));
    await g.wait(300);
    assert.ok(await foot() <= high - 336, "the box stands above the iPhone's keyboard");
    await g.shot("keyboard");
    await g.page.evaluate(() => dispatchEvent(new Event("keyboardWillHide")));
    await g.wait(300);
    assert.ok(await foot() > high - 120, "and comes down again with it");
    await g.end();
  },
  async settings() {
    const g = await open(), row = async (n) => (await g.page.locator(`#switches [data-n='${n}']`).textContent()).trim(), menu = async () => { await g.tap("#bar [data-do=panel]"); await g.tap("#tabs [data-side=more]"); };
    await menu();
    await g.shot("settings");
    assert.equal(await row(1), "Daily reminder: off");
    for (const [hour, says] of [[8, "every morning at 8"], [13, "every day at 1"], [20, "every evening at 8"]]) {
      await g.tap("#switches [data-n='1']");
      assert.equal(await row(1), `Daily reminder: ${says}`);
      assert.equal((await g.asked("remind")).at(-1)[1], hour);
    }
    await g.reload();
    await menu();
    assert.deepEqual([await row(1), (await g.asked("remind")).at(-1)?.[1]], ["Daily reminder: every evening at 8", 20], "it is set again at every start");
    await g.page.evaluate(() => localStorage.setItem("test-new-phone", "1"));
    await g.reload();
    await menu();
    assert.equal(await row(1), "Daily reminder: off", "a new phone never allowed it, so it doesn't say it is on");
    assert.deepEqual([(await g.asked("cancel")).length, (await g.asked("remind")).length], [1, 0], "and one that was set before is taken back");
    await g.page.evaluate(() => { window.silent = true; });
    await g.tap("#switches [data-n='1']");
    assert.match(await g.text("#toast"), /Allow notifications/);
    assert.equal(await g.page.evaluate(() => document.body.classList.contains("open")), false, "the menu makes room for the words");
    await menu();
    assert.equal(await row(1), "Daily reminder: off");
    await g.tap("#switches [data-n='2']");
    assert.equal(await row(2), "Vibrations: off");
    await g.tap("#switches [data-n='4']");
    assert.match(await g.text("#sheet"), /never connects to the internet/);
    await g.shot("privacy");
    await g.back();
    assert.deepEqual(await g.page.evaluate(() => [document.getElementById("sheet").open, document.body.classList.contains("open")]), [false, true], "back closes one thing at a time");
    await g.back();
    assert.deepEqual([await g.page.evaluate(() => document.body.classList.contains("open")), await g.phase()], [false, "home"]);
    await g.end();
  },
  async music() {
    const g = await open(), loud = () => g.page.evaluate(() => Math.max(0, ...(window.ears ?? []).map((a) => { const w = new Float32Array(a.fftSize); a.getFloatTimeDomainData(w); return w.reduce((m, v) => Math.max(m, Math.abs(v)), 0); })));
    await g.enter(4);
    await g.wait(6000);
    const plays = await loud();
    console.log(`music at ${plays.toFixed(3)}`);
    assert.ok(plays > .01 && plays < .7, `the music plays at ${plays}`);
    await g.home();
    await g.tap("#bar [data-do=panel]");
    await g.tap("#tabs [data-side=more]");
    await g.tap("#switches [data-do=music]");
    await g.wait(3500);
    assert.ok(await loud() < .004, "and stops");
    await g.end();
  },
  async speaks() {
    const g = await open(), box = g.page.locator("#thought");
    await g.enter(4);
    await g.tap("#mic");
    assert.deepEqual(await g.asked("start"), [["start", false]]);
    assert.equal(await box.getAttribute("placeholder"), "Listening...");
    await g.shot("listening");
    await g.page.evaluate(() => { on.heard({ text: "Wouldn't a garden be lovely." }); on.over({}); });
    await g.wait(200);
    assert.equal(await box.inputValue(), "Wouldn't a garden be lovely");
    await box.fill("");
    // He leaves while it listens, so nothing lands anywhere
    await g.tap("#mic");
    await g.page.evaluate(() => { window.lastWords = "too late"; });
    await g.back();
    assert.equal(await box.inputValue(), "");
    await g.home();
    await g.enter(4);
    await g.page.evaluate(() => { window.refuse = "Denied"; });
    await g.tap("#mic");
    assert.match(await g.text("#toast"), /Allow the microphone/);
    await g.page.evaluate(() => { window.refuse = ""; });
    await g.home();
    // A whole page: part after part, and the last words still land after he pressed stop
    await g.enter(8);
    await g.tap("#mic");
    assert.deepEqual((await g.asked("start")).at(-1), ["start", true]);
    await g.page.evaluate(() => { on.heard({ text: "I wake up by the sea." }); on.heard({ text: " The coffee is ready. " }); window.lastWords = "And all my friends are here."; });
    await g.wait(600);
    await g.shot("speaking");
    await g.tap("#mic");
    assert.equal(await g.page.locator("#long").inputValue(), "I wake up by the sea. The coffee is ready. And all my friends are here.");
    await g.end();
  },
  async photos() {
    const g = await open(), pick = (q) => Promise.all([g.page.waitForEvent("filechooser"), g.page.locator(q).tap()]).then(([c]) => c), newest = async () => (await g.state()).past.at(-1).pic;
    const shown = (n) => g.page.waitForFunction((n) => [...document.querySelectorAll("#board img")].filter((i) => i.naturalWidth).length === n, n);
    const kept = () => g.page.evaluate(() => new Promise((ok) => { const r = indexedDB.open("Disc"); r.onsuccess = () => { const q = r.result.transaction("FileStorage").objectStore("FileStorage").getAllKeys(); q.onsuccess = () => ok(q.result.filter((k) => /jpg$/.test(k)).length); }; }));
    await g.enter(9);
    await g.shot("board-empty");
    await g.page.locator("#thought").fill("a white house by the sea");
    let chooser = await pick("#leap");
    photos.add(await newest());
    await chooser.setFiles("store/icon-512.png");
    await shown(1);
    await g.wait(600);
    await g.shot("board-photo");
    // The next wish without a photo, and its photo later
    await g.page.locator("#thought").fill("a red car");
    await pick("#leap");
    await g.page.evaluate(() => document.querySelector("input[type=file]").dispatchEvent(new Event("cancel")));
    await g.wait(400);
    assert.match(await g.text("#toast"), /Tap it to add a photo/);
    await g.tap("#board .no");
    await g.shot("board-none");
    photos.add(await newest());
    chooser = await pick("#card [data-do=develop]");
    await chooser.setFiles("store/icon-512.png");
    await shown(2);
    assert.equal(await kept(), 2);
    // Taken down, its photo is thrown away at the next start
    await g.tap("#card [data-do=did]");
    await g.wait(700);
    await g.reload();
    await g.wait(500);
    assert.equal(await kept(), 1);
    await g.end();
  },
};
const done = await Promise.allSettled(Object.entries(scenes).map(async ([name, play]) => {
  try { await play(); console.log(`ok ${name}`); } catch (e) { e.message = `${name}: ${e.message}`; throw e; }
}));
await browser.close();
const broken = done.filter((d) => d.status === "rejected");
for (const { reason } of broken) console.error(reason);
process.exit(broken.length ? 1 : 0);
