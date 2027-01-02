import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { account } from "./account.mjs";

mkdirSync("shots", { recursive: true });
// A page opened as a file:// loses localStorage on about 4 reloads in 10 here, a served one on none. Always serve it.
const spoken = ["hear", "script", "scriptphone", "letgo", "letgophone"].includes(process.argv[2]), online = spoken || ["save", "board", "boardphone"].includes(process.argv[2]) ? await account() : null;
const server = createServer(async (q, r) => {
  if (online && q.url.startsWith("/api/")) return online.answer(q, r);
  const file = { "/app.webmanifest": "application/manifest+json", "/icon-192.png": "image/png", "/icon-512.png": "image/png" }[q.url];
  if (file) return r.writeHead(200, { "content-type": file }).end(readFileSync(`site${q.url}`));
  r.setHeader("content-type", "text/html");
  r.statusCode = q.url === "/" ? 200 : 204;
  r.end(q.url === "/" ? readFileSync("site/index.html") : "");
}).listen(8123);
const url = "http://localhost:8123/";
const key = "climb-prototype-2";
// Only the full Chrome has a microphone to stand in for, the small headless one has none
const browser = await chromium.launch({ ...(spoken && { channel: "chromium" }), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream"] });
const thoughts = ["warm socks", "the sun on the kitchen table", "a friend who calls back", "that long walk", "how the air smelled", "having time today", "music in the morning", "learning new things", "a good night's sleep", "everything ahead", "this very moment"];
const stub = `window.YT = { Player: class {
  constructor(id, o) { this.log = []; window.deck = this; this.o = o; this.i = 0; setTimeout(() => o.events.onReady({ target: this }), 50); }
  note(t) { this.log.push(t); }
  now(s) { this.state = s; setTimeout(() => this.o.events.onStateChange({ data: s, target: this })); }
  getPlayerState() { return this.state; }
  setVolume(v) { this.note("volume " + v); } setLoop() {} getPlaylist() { return this.list; } getPlaylistIndex() { return this.i; }
  loadPlaylist(p, n) {
    this.note(Array.isArray(p) ? "video " + p : "load " + p.list + " from " + (p.index ?? 0)); this.i = p.index ?? n ?? 0;
    const bad = /private/.test(Array.isArray(p) ? p[0] : p.list), silent = /silent/.test(p.list);
    this.list = bad || silent ? null : Array.isArray(p) ? p : [1, 2, 3];
    if (bad) setTimeout(() => this.o.events.onError({ data: 150 }), window.slow ?? 20); else if (!silent) this.now(1);
  }
  playVideo() { this.note("play"); this.now(1); } pauseVideo() { this.note("pause"); this.now(2); }
  nextVideo() { this.i++; this.note("next"); this.now(1); }
} }; window.onYouTubeIframeAPIReady();`;
// Stands in for the AI inside Chrome, which the test machines don't have. It proves the wiring, not the quality of the words.
const brain = `window.asked = []; window.LanguageModel = {
  availability: async () => localStorage.getItem("brain") ?? "downloadable",
  create: async (o) => {
    const m = new EventTarget(); o.monitor(m);
    if (!localStorage.getItem("brain")) for (const loaded of [0, .4, 1]) { m.dispatchEvent(Object.assign(new Event("downloadprogress"), { loaded })); await new Promise((r) => setTimeout(r, 700)); }
    localStorage.setItem("brain", "available");
    return { destroy() {}, clone: async () => ({ destroy() {}, prompt: async (said, { signal }) => {
      window.asked.push(said);
      await new Promise((r) => setTimeout(r, said.includes("slow") ? 1500 : 100));
      signal.throwIfAborted();
      if (said.includes("broken")) return "not json";
      return JSON.stringify({ positive: !said.includes("hate"), brighter: "I love more of: " + said });
    } }) };
  },
};`;
const problems = [], requests = [];

// A voice the test can start and stop, so the pauses between sentences come when it wants them
const voice = () => {
  localStorage.setItem("climb-moved", "1");
  window.lines = [];
  navigator.mediaDevices.getUserMedia = async () => {
    const c = window.throat ??= new AudioContext(), o = c.createOscillator(), to = c.createMediaStreamDestination();
    window.volume = c.createGain(); window.volume.gain.value = 0.3;
    o.connect(window.volume); window.volume.connect(to); o.start();
    window.lines.push(...to.stream.getTracks());
    return to.stream;
  };
};
async function open({ youtube = false, mic = false, net = false, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  if (mic) await page.addInitScript(voice);
  await page.addInitScript((k) => {
    const day = new Date().toLocaleDateString("sv");
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ phase: "title", wheels: [], chain: [], gold: 0, day, played: day, days: 1, felt: [{ level: 14, g: "", day }] }));
  }, key);
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination) {
        window.heard = this.context.createAnalyser();
        window.heard.fftSize = 32768;
        window.heard.smoothingTimeConstant = 0;
        connect.call(this, window.heard);
      }
      return connect.call(this, to, ...rest);
    };
  });
  if (!youtube) await page.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver Message|requested language options are not supported/.test(m.text()) && !(net && /Failed to load resource/.test(m.text())) && !(mic && /Failed to load resource|feature flag gating model|On-device AI is disabled/.test(m.text())) && problems.push(m.text()));
  page.on("request", (r) => requests.push(r.url()));
  const ready = () => page.waitForFunction(() => document.body.dataset.ready === "true");
  await page.goto(url);
  await ready();
  const d = () => page.evaluate(() => ({ ...document.body.dataset }));
  const press = async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); await page.waitForTimeout(260); };
  // From wherever he stands at the choice of games to one card. The cards are sorted by dust, so the way there changes
  const choose = async (n) => {
    const [from, to] = await page.locator("#games button").evaluateAll((all, n) => [all.findIndex((b) => b.getAttribute("aria-pressed") === "true"), all.findIndex((b) => b.dataset.n === String(n))], n);
    assert.ok(from >= 0 && to >= 0, `card ${n} is on the screen`);
    await press(to < from ? "ArrowLeft" : "ArrowRight", Math.abs(to - from));
    assert.equal(await page.locator("#games [aria-pressed=true]").getAttribute("data-n"), String(n), "the arrows walk along the cards as they are shown");
  };
  return {
    page, d, press, ready, choose,
    loud: () => page.evaluate(() => {
      const wave = new Float32Array(32768);
      window.heard?.getFloatTimeDomainData(wave);
      return wave.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    }),
    pitch: () => page.evaluate(() => {
      const bins = new Float32Array(16384);
      window.heard.getFloatFrequencyData(bins);
      return bins.indexOf(Math.max(...bins)) * window.heard.context.sampleRate / 32768;
    }),
    purse: async () => {
      await page.waitForFunction(() => document.getElementById("gold").textContent === document.body.dataset.gold && !document.querySelector("#motes i"), null, { timeout: 60000 });
      return +(await d()).gold;
    },
    shot: (name) => page.screenshot({ path: `shots/${name}.png` }),
    say: async (t) => { await page.keyboard.type(t); await press("Enter"); },
    // The first question of the day. The first arrow only shows where he is, and Enter alone answers nothing
    start: async () => { assert.equal((await d()).phase, "title"); await press("ArrowDown"); await press("Enter"); assert.notEqual((await d()).phase, "title"); },
    // A full goal asks how he feels. He goes on without an answer
    skip: async () => { assert.equal((await d()).phase, "check", "a full goal asks how he feels"); await press("Escape"); assert.notEqual((await d()).phase, "home", "and then the game goes on"); },
    // Out of a game he added something to: the question comes first, and a second Escape skips it
    out: async () => { await press("Escape"); assert.equal((await d()).phase, "check", "leaving asks how he feels"); await press("Escape"); assert.equal((await d()).phase, "home"); },
    // By touch. Nothing is asked where he added nothing
    back: async () => { await page.locator("#back").tap(); await page.waitForTimeout(450); if ((await d()).phase === "check") { await page.locator("#keys [data-do=esc]").tap(); await page.waitForTimeout(450); } assert.equal((await d()).phase, "home"); },
    landed: () => page.waitForFunction(() => document.body.dataset.step === document.body.dataset.links && document.body.dataset.busy === "false", null, { timeout: 60000 }),
    seed: async (state) => {
      await page.evaluate(([k, s]) => {
        const day = new Date().toLocaleDateString("sv");
        localStorage.setItem(k, JSON.stringify({ day, played: day, days: 1, wheels: [], ...(!s.chain?.length && { felt: [{ level: s.level ?? 14, g: "", day: s.day ?? day }] }), ...s }));
      }, [key, state]);
      await page.reload();
      await ready();
      await page.waitForTimeout(2500);
    },
  };
}

const places = async (level, names) => {
  const g = await open();
  await g.seed({ phase: "link", sel: level, level, start: 14, starts: [14], best: 6, checked: 5, gold: 60, trail: [{ level: 14, at: 0 }, { level, at: 5 }], chain: thoughts.slice(0, 6).map((t) => ({ t, level, held: true, deep: 8 - level, paid: 10 })) });
  for (const [i, name] of names.entries()) {
    await g.page.waitForFunction((n) => document.body.dataset.place === n, name, { timeout: 60000 });
    if (!i) await g.page.waitForTimeout(3000);
    await g.shot(name.replaceAll(" ", "-"));
  }
  await g.page.waitForFunction(() => document.body.dataset.place === "", null, { timeout: 40000 });
  await g.page.waitForTimeout(1500);
  await g.shot(`changing-${level}`);
};

const fits = async (g, name) => {
  await g.page.waitForTimeout(250); // the bar and what stands on it settle first
  await g.shot(name);
  const bad = await g.page.evaluate(() => {
    const full = ["home", "streaks"].includes(document.body.dataset.phase); // the choice of games and the streaks take the whole window and scroll where it is small
    const out = [], w = innerWidth, h = innerHeight, box = (el) => el.getBoundingClientRect(), touch = matchMedia("(pointer:coarse)").matches;
    const seen = (el) => { const b = box(el), c = getComputedStyle(el); return b.width > 1 && c.visibility !== "hidden" && c.display !== "none"; };
    if (document.documentElement.scrollWidth > w) out.push("page is wider than the screen");
    for (const el of document.querySelectorAll("button:not([hidden]),#ask,#help,#pips,#thought,#long,#free,#page,#gate,#purse,#goal,.run")) {
      const b = box(el), label = el.id || el.textContent || el.dataset.do;
      if (!seen(el) || el.closest("[inert]") || document.querySelector("dialog[open]") && !el.closest("dialog")) continue;
      const listed = !touch && el.closest("#mat") || el.closest("#board"), rolls = full && el.closest("#dock") && box(el).top > 0; // on a computer the placemat scrolls, a mouse can hit a smaller line, and the pictures of the vision board roll everywhere
      if (!listed && !el.closest("#sheet") && (b.left < -1 || b.top < -1 || b.right > w + 1 || b.bottom > h + 1 && !rolls)) out.push(`${label} is off the screen`);
      if (el.scrollWidth > el.clientWidth + 1 && !["thought", "long", "free"].includes(el.id)) out.push(`${label} is clipped`);
      // a small looking button still has to answer a thumb that lands a little above or below it
      const hit = (dy) => { const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2 + dy); return top?.closest("button") === el || !!top?.closest("#card") && !el.closest("#card"); }; // an open card may lie over the notes
      if (el.tagName === "BUTTON" && b.height < 44 && !listed && !(b.height >= 30 && hit(-20) && hit(20))) out.push(`${label} is too small to tap`);
    }
    if (touch && !document.body.classList.contains("open") && !document.querySelector("dialog[open]")) {
      const parts = [...document.querySelectorAll("#back,#purse,#goal,#bar button,#board,#gate,#map,#dock>:not(#beat),#mat h2,#mat .note,#mat .more,#card")].filter(seen);
      const covers = (a, b) => { const p = box(a), q = box(b); return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2; };
      parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { if (covers(a, b) && ![a, b].some((x) => x.id === "card")) out.push(`${a.id || a.textContent} lies on ${b.id || b.textContent}`); }));
      const wall = document.getElementById("board"), room = box(document.getElementById("dock")).top - box(seen(wall) ? wall : document.getElementById("log")).bottom;
      if (room < 90 && !full) out.push(`only ${room} left for the world`);
    } else if (box(document.getElementById("stage")).height < 90) out.push("no room left for the world");
    const hung = [...document.querySelectorAll("#board button")].map(box);
    if (hung.some((a, i) => hung.slice(i + 1).some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2))) out.push("pictures on the board lie on each other");
    const row = [...document.querySelectorAll("#pips .swirl")].filter(seen).map((e) => box(e));
    if (row.some((b) => Math.abs(b.top + b.height / 2 - row[0].top - row[0].height / 2) > 4)) out.push("the seven days don't fit on one line");
    return out;
  });
  assert.deepEqual(bad, [], name);
};
const scenes = {
  places7: () => places(7, ["morning meadow", "mountain lake", "sunny beach"]),
  places4: () => places(4, ["sunny beach", "after the rain", "blossom hills"]),
  places1: () => places(1, ["sunset sea", "balloon morning", "sunburst"]),
  // One feeling for the whole day, through several games: asked once before, after a full goal, and on the way out
  async feeling() {
    const g = await open(), ago = (n) => g.page.evaluate((n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv"), n), ask = () => g.page.locator("#ask").textContent(), trek = () => g.page.locator("#trek").textContent(), gold = async () => +(await g.d()).gold, toast = () => g.page.locator("#toast").textContent();
    await g.seed({ phase: "link", sel: 14, level: 14, start: 14, starts: [14], checked: 0, gold: 50000, chain: thoughts.slice(0, 2).map((t) => ({ t, level: 14, held: true })), day: await ago(1), played: await ago(1), days: 1 });
    assert.deepEqual([(await g.d()).phase, await trek()], ["home", ""], "a new day knows nothing of his feeling yet");
    await g.choose(4);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, /Where are you right now/.test(await ask())], ["title", true], "the first game of the day asks how he feels, whichever it is");
    await g.page.waitForTimeout(1200);
    await fits(g, "feeling-start");
    await g.press("Enter", 2);
    assert.deepEqual([(await g.d()).phase, await g.page.locator("#scale [aria-selected=true]").count()], ["title", 0], "Enter alone answers nothing");
    await g.start();
    assert.equal((await g.d()).phase, "nice", "and then it is the game he picked");
    for (const t of thoughts.slice(0, 5)) await g.say(t);
    assert.match(await ask(), /^Check in\. How do you feel now\?/);
    await g.press("ArrowUp", 5);
    await g.page.waitForTimeout(1500);
    await fits(g, "feeling-check");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).level, (await g.d()).days, await gold()], ["nice", "10", "1", 505], "better, and not in the vortex yet");
    assert.match(await toast(), /Up 4/);
    await g.press("Escape");
    assert.equal(await trek(), "Today: Worry to Frustration, up 4. Wouldn't it be nice +4");
    await fits(g, "feeling-home-one");
    await g.choose(2);
    await g.press("Enter");
    assert.equal((await g.d()).phase, "mat", "the next game starts from there and asks nothing");
    await g.say("find a parking spot");
    await g.press("Escape");
    assert.match(await ask(), /^Before you go: how do you feel now\?/);
    await fits(g, "feeling-out");
    await g.press("ArrowUp", 4);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).level, (await g.d()).days, await gold()], ["home", "7", "2", 531], "Contentment is the vortex, and the day is done");
    await g.page.waitForTimeout(2600);
    assert.match(await toast(), /Mission done! Day 2/);
    await fits(g, "feeling-home-two");
    assert.match(await trek(), /^Today: Worry to Contentment, up 7\. Wouldn't it be nice \+4, Placemat \+3$/);
    await g.choose(6);
    await g.press("Enter");
    await g.say("a blue house");
    await g.press("Escape");
    await g.press("ArrowUp", 4);
    await g.press("Enter");
    await g.choose(6);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).level, (await g.d()).inside], ["4", "true"]);
    const had = await gold();
    await g.say("a red bike");
    assert.equal(await gold(), had + 4, "in the vortex every good thing pays more, in every game");
    await g.page.waitForTimeout(3500);
    await fits(g, "feeling-vortex-box");
    await g.press("Escape");
    await g.page.reload();
    await g.ready();
    assert.match(await ask(), /^Before you go/, "a reload keeps the question");
    await g.press("Escape");
    assert.deepEqual([(await g.d()).phase, (await g.d()).level], ["home", "4"], "skipping changes nothing");
    for (const [width, height] of [[1920, 1032], [1280, 720], [1024, 700]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(500); await fits(g, `feeling-games-${width}`); assert.ok(await g.page.evaluate(() => document.getElementById("trek").getBoundingClientRect().bottom <= document.getElementById("games").getBoundingClientRect().top + 1), "no card covers his way on the scale"); if (height >= 720) assert.ok(await g.page.evaluate(() => document.getElementById("dock").scrollHeight - document.getElementById("dock").clientHeight) <= 1, "his way on the scale takes no room from the games"); }
    const state = await g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key), p = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });
    await p.seed(state);
    for (const [width, height] of [[320, 568], [360, 640], [839, 412], [412, 839]]) { await p.page.setViewportSize({ width, height }); await p.page.waitForTimeout(500); await fits(p, `feelingphone-games-${width}`); }
  },
  async climb() {
    const g = await open();
    await g.press("ArrowDown", 3);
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
      if (i === 0) for (const n of [1, 2, 3]) { await g.shot(`dust-${n}`); await g.page.waitForTimeout(200); }
      if (i === 3) {
        await g.shot("stairs");
        await g.press("ArrowUp", 3);
        assert.deepEqual([(await g.d()).phase, (await g.d()).level], ["link", "16"], "the scale is locked between check-ins");
      }
    }
    assert.equal((await g.d()).phase, "checkin", "check-in after five");
    assert.equal(await g.purse(), 5, "every statement pays one, also before the vortex");
    await g.press("ArrowUp", 6);
    await g.page.waitForTimeout(2500);
    await g.shot("checkin");
    await g.press("Enter");
    for (const t of thoughts.slice(5, 10)) await g.say(t);
    await g.landed();
    assert.deepEqual([(await g.d()).inside, (await g.d()).step], ["false", "10"], "statements alone do not open the vortex");
    assert.equal(await g.purse(), 10, "ten statements pay ten");
    await g.press("ArrowUp", 6);
    await g.press("Enter");
    assert.equal(await g.purse(), 10, "a better feeling pays nothing");
    assert.equal((await g.d()).inside, "true", "a high check-in opens it");
    await g.page.waitForTimeout(8000);
    await g.say(thoughts[10]);
    await g.landed();
    await g.shot("vortex");
    assert.equal(await g.purse(), 14, "a statement at Positive expectation pays four");
    assert.equal(requests.length, before, "statements are never sent anywhere");
    await g.press("Control+Enter");
    await g.shot("finish");
  },
  async edge() {
    const g = await open();
    const chain = thoughts.slice(0, 9).map((t) => ({ t, level: 9, held: false }));
    await g.seed({ phase: "link", sel: 8, level: 8, start: 12, starts: [12], best: 9, checked: 5, gold: 11000, trail: [{ level: 12, at: 0 }, { level: 8, at: 5 }], chain });
    await g.shot("outside");
    await g.say(thoughts[9]);
    await g.landed();
    assert.equal(await g.purse(), 111, "Boredom pays one");
    await g.press("ArrowUp");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).depth, (await g.d()).inside], ["1", "false"], "the vortex starts at Contentment");
    for (const t of thoughts.slice(0, 4)) { await g.say(t); await g.landed(); }
    assert.equal(await g.purse(), 115, "one for each at Contentment");
    await g.page.waitForTimeout(3000);
    await g.shot("edge-contentment");
    await g.say(thoughts[4]);
    await g.landed();
    await g.press("ArrowUp");
    await g.press("Enter");
    await g.page.waitForTimeout(3000);
    await g.shot("edge-hopefulness");
  },
  async momentum() {
    const g = await open();
    const saved = () => g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    await g.start();
    for (const t of thoughts.slice(0, 4)) await g.say(t);
    await g.page.waitForTimeout(6000);
    await g.shot("momentum-building");
    await g.page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).beats === 1, key, { timeout: 25000 });
    await g.page.waitForTimeout(700);
    await g.shot("momentum-beat");
    const s = await saved();
    assert.deepEqual([s.chain.map((c) => c.held), s.gold], [[true, true, true, true], 400], "four quick statements all turn gold in one beat");
    await g.seed({ ...s, beats: 3, chain: s.chain.map((c, i) => ({ ...c, held: i < 2 })) });
    await g.page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).beats === 4, key, { timeout: 25000 });
    await g.page.waitForTimeout(500);
    await g.shot("momentum-68");
    assert.equal((await saved()).gold, 400, "68 seconds are a feast for the eyes, dust only comes from what he writes");
  },
  async wardrobe() {
    const g = await open();
    const items = ["strawberry", "flowers", "scarf", "straw", "melon", "shades", "bee", "balloon", "cape", "wizard", "candy", "gold", "rainbow", "bow", "party", "angel", "star"];
    await g.seed({ phase: "link", sel: 6, level: 6, start: 12, starts: [12], best: 4, checked: 0, gold: 40000, trail: [{ level: 6, at: 0 }], chain: thoughts.slice(0, 4).map((t) => ({ t, level: 6, held: true })) });
    await g.page.keyboard.type("ab");
    await g.press("ArrowLeft");
    assert.equal((await g.d()).phase, "link", "the arrow moves the cursor while typing");
    await g.press("End");
    await g.press("Backspace", 2);
    await g.press("ArrowLeft");
    assert.equal((await g.d()).phase, "shop");
    await g.page.waitForTimeout(2000);
    for (const id of items) { await g.page.waitForTimeout(350); await g.shot(`look-${id}`); await g.press("ArrowRight"); }
    await g.press("Enter");
    assert.deepEqual([(await g.d()).gold, (await g.d()).owned], ["250", "1"], "the strawberry costs 150");
    await g.press("ArrowLeft");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).gold, (await g.d()).owned], ["250", "1"], "a day gift cannot be bought");
    await g.press("ArrowRight", 2);
    await g.press("Enter");
    await g.press("Escape");
    assert.equal((await g.d()).phase, "link", "back where he was");
    await g.page.waitForTimeout(2500);
    await g.shot("dressed");
    await g.page.reload();
    await g.ready();
    const s = await g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    assert.deepEqual([s.owned, s.wear], [["strawberry", "flowers"], { body: "strawberry", head: "flowers" }], "outfits survive a reload");
  },
  async daily() {
    const g = await open();
    const ago = (n) => g.page.evaluate((n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv"), n);
    const old = { phase: "link", sel: 6, level: 6, start: 14, starts: [14], best: 4, checked: 0, gold: 50000, trail: [{ level: 14, at: 0 }], chain: thoughts.slice(0, 4).map((t) => ({ t, level: 6, held: true })) };
    const mission = async () => +(await g.d()).mission, five = async () => { await g.press("Enter"); await g.start(); for (const t of thoughts.slice(5, 10)) await g.say(t); }, vortex = async () => { await five(); await g.press("ArrowUp"); await g.press("Enter"); };
    await g.seed({ ...old, day: undefined, played: undefined, days: undefined });
    assert.deepEqual([(await g.d()).phase, (await g.d()).links, (await g.d()).gold], ["home", "0", "500"], "yesterday is wrapped up and the dust stays");
    assert.equal(await g.page.locator("#said li.head").textContent(), "Yesterday");
    assert.equal(await g.page.locator("#said li:not(.head)").count(), 4);
    assert.match(await g.page.locator("#pips").textContent(), /Day 2.*Today's mission: get into the vortex in any game. Pays 25 dust/);
    await fits(g, "daily-morning");
    await five();
    assert.deepEqual([(await g.d()).phase, (await g.d()).days, (await g.d()).gold, await mission()], ["checkin", "1", "505", 50], "statements alone don't finish the day");
    await g.press("ArrowDown", 2);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).level, (await g.d()).days, await mission()], ["8", "1", 93], "neither does a feeling just below the vortex");
    await fits(g, "daily-near");
    await g.seed({ ...old, day: await ago(1), played: await ago(1), days: 1 });
    await vortex();
    assert.deepEqual([(await g.d()).days, (await g.d()).gold, await mission()], ["2", "530", 100], "in the vortex the mission is done, and day two pays 25");
    await g.page.waitForTimeout(2600);
    assert.match(await g.page.locator("#toast").textContent(), /Mission done! Day 2. 25 dust/);
    await fits(g, "daily-gift");
    await g.page.reload();
    await g.ready();
    assert.deepEqual([(await g.d()).phase, (await g.d()).links], ["link", "5"], "a reload the same day keeps the session");
    await g.press("Control+Enter");
    await g.shot("daily-finish");
    await g.press("Escape");
    await g.press("Control+Enter");
    await g.press("Enter");
    const had = +(await g.d()).gold;
    await g.press("Escape");
    await g.page.waitForTimeout(1200);
    await fits(g, "daily-done");
    assert.match(await g.page.locator("#pips").textContent(), /Day 2Mission done. Tomorrow pays 30/);
    assert.deepEqual([await g.page.locator("#pips .full").count(), +(await g.d()).gold], [2, had], "both days show as gold swirls, and the gift comes once");
    await g.seed({ ...old, day: await ago(1), played: await ago(1), days: 6 });
    assert.equal(await g.page.locator("#pips .full").count(), 6, "an old save knows its days in a row");
    await vortex();
    assert.deepEqual([(await g.d()).days, (await g.d()).gold, (await g.d()).owned], ["7", "555", "1"], "day seven pays 50 and a party hat");
    await g.page.waitForTimeout(2600);
    await g.shot("daily-seven");
    await g.seed({ ...old, day: await ago(3), played: await ago(3), days: 6 });
    assert.equal(await g.page.locator("#pips .full").count(), 4, "missed days stay empty");
    await fits(g, "daily-missed");
    await vortex();
    assert.equal((await g.d()).days, "1", "after a missed day the row starts again");
  },
  async powers() {
    const g = await open();
    const chain = (n) => Array.from({ length: n }, (_, i) => ({ t: thoughts[i % 11], level: 9, held: true }));
    for (const n of [16, 25, 41, 50]) {
      await g.seed({ phase: "link", sel: 9, level: 9, start: 12, starts: [12], best: n, checked: n - n % 5, gold: 0, trail: [{ level: 12, at: 0 }, { level: 9, at: 5 }], chain: chain(n) });
      await g.shot(`power-${n}`);
      if (n === 16) { await g.say("one more"); for (const k of [1, 2, 3]) { await g.page.waitForTimeout(250); await g.shot(`trail-${k}`); } }
    }
  },
  async faces() {
    const g = await open();
    await g.press("ArrowDown", 9);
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
    await g.press("PageDown", 12);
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
    await g.press("Control+Enter");
    await g.shot("long-finish");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).links, (await g.d()).level], ["link", "0", "11"], "a new round goes on from the last feeling");
    const kept = (await g.d()).gold;
    assert.equal(kept, "9", "two for each new one, a little for the old ones, and a new climb keeps the dust");
    await g.page.reload();
    await g.ready();
    assert.equal(await g.page.locator("#said li:not(.head)").count(), 41, "a new climb and a reload lose nothing");
    assert.equal(await g.page.locator("#gold").textContent(), kept, "the purse survives a reload");
  },
  async sound() {
    const g = await open();
    await g.start();
    await g.page.waitForTimeout(3000);
    assert.ok(await g.loud() < 0.001, "silent before the first statement");
    for (const [i, t] of thoughts.slice(0, 5).entries()) {
      await g.say(t);
      const loud = await g.loud();
      console.log(`statement ${i + 1} plays at ${loud.toFixed(3)}`);
      assert.ok(loud > 0.03 && loud < 1, "every statement is heard, without distortion");
      await g.landed();
      await g.purse();
      await g.page.waitForTimeout(3500);
    }
    const heard = [];
    for (const k of ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown"]) {
      await g.press(k);
      const [loud, pitch] = [await g.loud(), await g.pitch()];
      console.log(`${k} plays at ${loud.toFixed(3)}, ${pitch.toFixed(0)} Hz`);
      assert.ok(loud > 0.03, "every step on the scale is heard");
      heard.push(pitch);
      await g.page.waitForTimeout(3500);
    }
    assert.ok(heard[1] > heard[0] && heard[2] < heard[1] && heard[3] < heard[2], "up sounds higher, down sounds lower");
    await g.press("Enter");
    await g.page.waitForTimeout(4000);
    await g.press("Shift+Tab");
    await g.page.waitForTimeout(1500);
    await g.say(thoughts[5]);
    assert.ok(await g.loud() < 0.001, "Shift Tab turns the effects off");
    await g.landed();
    await g.page.reload();
    await g.ready();
    assert.match(await g.page.locator("#mute").textContent(), /music is on.*effects are off/, "effects stay off, and music is separate");
  },
  async music() {
    const g = await open();
    const log = () => g.page.evaluate(() => window.deck?.log ?? null);
    const label = () => g.page.locator("#mute").textContent();
    await g.page.waitForTimeout(800);
    assert.equal(await log(), null, "nothing loads before the first key");
    await g.press("ArrowDown");
    await g.press("Enter");
    assert.deepEqual(await log(), ["volume 35", "load PLY6_a7ky7pKU from 0"], "the first key starts the playlist");
    await g.press("Tab");
    assert.match(await label(), /music is off.*effects are on/);
    assert.equal((await log()).at(-1), "pause");
    await g.say(thoughts[0]);
    assert.ok(await g.loud() > 0.03, "effects still play while the music is off");
    await g.press("ArrowRight");
    assert.equal((await log()).at(-1), "pause", "no skipping while it is off");
    await g.press("Tab");
    assert.equal((await log()).at(-1), "play");
    await g.press("ArrowRight");
    assert.equal((await log()).at(-1), "next");
    const leave = (hidden) => g.page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden).then(() => g.page.waitForTimeout(150));
    const count = async (t) => (await log()).filter((x) => x === t).length;
    const [plays, pauses] = [await count("play"), await count("pause")];
    await leave(true);
    assert.equal(await count("pause"), pauses + 1, "leaving the tab pauses the music");
    await leave(false);
    assert.equal(await count("play"), plays + 1, "coming back starts it again");
    await g.page.evaluate(() => window.deck.pauseVideo());
    await leave(true);
    await leave(false);
    assert.equal(await count("play"), plays + 1, "music he paused himself stays paused");
    await g.page.evaluate(() => window.deck.playVideo());
    for (const k of ["Escape", "ArrowLeft", "Enter"]) await g.press(k);
    assert.equal((await g.d()).phase, "settings");
    assert.match(await g.page.locator("#games").textContent(), /Music.*On.*Your own music.*Paste a YouTube link.*When you leave this tab.*Music pauses.*Sound effects.*On/);
    await g.press("ArrowRight", 2);
    await g.press("Enter");
    await g.shot("settings");
    assert.match(await g.page.locator("#games").textContent(), /Music keeps playing/);
    const still = await count("pause");
    await leave(true);
    await leave(false);
    assert.equal(await count("pause"), still, "it keeps playing when he chose that");
    await g.press("Enter");
    assert.match(await g.page.locator("#games").textContent(), /Music pauses/);
    for (const k of ["Escape", "ArrowRight", "Enter", "Enter"]) await g.press(k);
    assert.equal((await g.d()).phase, "link", "from settings back into the game");
    const skipped = await count("next");
    await g.page.keyboard.type("half a thought");
    await g.press("ArrowRight");
    assert.equal(await count("next"), skipped, "the arrow moves the cursor while typing");
    await g.page.reload();
    await g.ready();
    await g.press("Enter");
    assert.deepEqual(await log(), ["volume 35", "load PLY6_a7ky7pKU from 1"], "it picks up at the same song");
    await g.press("Tab");
    await g.page.reload();
    await g.ready();
    await g.press("Enter");
    assert.equal(await log(), null, "music that is off loads nothing at all");
    assert.match(await label(), /music is off/);
  },
  async bright() {
    const g = await open();
    const box = g.page.locator("#thought"), ghost = () => box.getAttribute("placeholder"), row = () => g.page.locator("#games button").nth(4).textContent();
    const ask = () => g.page.locator("#ask").textContent();
    const home = async () => { for (const k of ["Control+Enter", "Enter", "Escape"]) await g.press(k); assert.equal((await g.d()).phase, "home"); };
    await g.start();
    assert.deepEqual([await ask(), await ghost()], ["Enter your positive statement", ""], "one plain line and an empty box");
    await g.say("warm socks");
    await g.shot("bright-without");
    assert.equal(await ghost(), "", "without the AI nothing is offered and the game plays the same");
    await g.page.addInitScript(brain);
    await g.page.reload();
    await g.ready();
    await g.say("a good cup of tea");
    assert.deepEqual(await g.page.evaluate(() => window.asked), [], "no download and no reading before he says yes");
    await home();
    for (const k of ["ArrowLeft", "Enter", "ArrowLeft"]) await g.press(k);
    assert.match(await row(), /Brighter words.*Off/);
    await g.press("Enter");
    await g.page.waitForTimeout(700);
    assert.match(await row(), /Getting ready, 40%/);
    await g.shot("bright-loading");
    await g.page.waitForFunction(() => /On, stays/.test(document.getElementById("games").textContent));
    await g.shot("bright-settings");
    for (const k of ["Escape", "ArrowRight", "Enter", "Enter"]) await g.press(k);
    assert.equal((await g.d()).phase, "link");
    const before = requests.length;
    await g.say("the sun on the table");
    await g.page.waitForTimeout(300);
    assert.equal(await ghost(), "Even brighter: I love more of: the sun on the table");
    await g.page.waitForTimeout(1200);
    await g.shot("bright-offer");
    const links = +(await g.d()).links;
    await g.page.keyboard.type("my own");
    await g.press("ArrowUp");
    assert.equal(await box.inputValue(), "my own", "his own words are never replaced");
    await box.fill("");
    await g.press("ArrowUp");
    assert.equal(await box.inputValue(), "I love more of: the sun on the table");
    assert.equal(+(await g.d()).links, links, "taking the words sends nothing until he presses Enter");
    await g.press("Enter");
    assert.equal(+(await g.d()).links, links + 1, "the brighter words are one more statement");
    await g.page.waitForTimeout(300);
    assert.equal(await ghost(), "", "his own words come next");
    await g.say("i hate mondays");
    await g.page.waitForTimeout(300);
    assert.match(await ghost(), /^A kinder way to say it: /, "a gloomy statement still counts and gets a kinder one");
    await g.say("slow tea");
    await home();
    await g.page.waitForTimeout(1700);
    for (const k of ["ArrowRight", "Enter"]) await g.press(k);
    assert.equal((await g.d()).phase, "no");
    assert.equal(await ask(), "What is bothering you? Say what you don't want");
    await g.say("too much noise");
    await g.say("a calm home");
    assert.deepEqual([(await g.d()).phase, await ask(), await ghost()], ["spoke", "Enter your positive statement", ""]);
    await g.say("slow evenings");
    await g.say("quiet mornings");
    await g.page.waitForTimeout(1700);
    assert.equal(await ghost(), "Even brighter: I love more of: quiet mornings", "only the newest statement gets an answer");
    await g.shot("bright-wheel");
    await g.press("ArrowDown");
    assert.equal(await ghost(), "", "the offer goes when its statement does");
    await g.say("a broken answer");
    await g.page.waitForTimeout(300);
    assert.equal(await ghost(), "", "a broken answer is left out");
    assert.equal(requests.length, before, "statements are never sent anywhere");
    await g.page.reload();
    await g.ready();
    await g.say("fresh air");
    await g.page.waitForTimeout(300);
    assert.match(await ghost(), /fresh air/, "it stays on after a reload");
    await g.out();
    await g.choose(14);
    for (const k of ["Enter", "ArrowLeft", "Enter"]) await g.press(k);
    assert.match(await row(), /Off/);
    await g.page.reload();
    await g.ready();
    assert.match(await row(), /Off/, "off stays off");
  },
  async mat() {
    const g = await open();
    const list = (id) => g.page.locator(`#mat section[aria-labelledby=${id}] li:not(.none)`).allTextContents(), gold = async () => +(await g.d()).gold, ask = () => g.page.locator("#ask").textContent();
    await g.press("Escape");
    await g.choose(2);
    await g.page.waitForTimeout(1500);
    await fits(g, "mat-games");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await ask()], ["mat", "What can the Universe take care of?"]);
    await fits(g, "mat-empty");
    await g.say("find a great dentist");
    assert.deepEqual([await list("theirs"), await gold()], [["find a great dentist"], 1], "handing over pays");
    for (const n of [1, 2, 3, 4]) { await g.shot(`mat-throw-${n}`); await g.page.waitForTimeout(220); }
    await g.page.keyboard.type("answer the one email");
    await g.press("Control+Enter");
    assert.deepEqual([await list("mine"), await gold()], [["answer the one email"], 2], "what he keeps for himself pays the same");
    for (const t of ["the parking spot", "a new client <b>soon</b>", "sort out the taxes", "the right words for the talk"]) await g.say(t);
    assert.deepEqual([(await g.d()).phase, await gold()], ["check", 6], "five things handed over, and he is asked how he feels");
    await g.page.waitForTimeout(2500);
    await fits(g, "mat-check");
    await g.skip();
    assert.equal((await list("theirs"))[2], "a new client <b>soon</b>", "typed text is only ever text");
    await g.page.waitForTimeout(2500);
    await fits(g, "mat-five");
    await g.page.keyboard.type("half");
    await g.press("ArrowDown");
    assert.equal(await g.page.locator("#mat [aria-pressed=true]").count(), 0, "arrows leave his typing alone");
    await g.page.locator("#thought").fill("");
    for (let i = 0; i < 9 && (await ask()) !== "answer the one email"; i++) await g.press("ArrowDown");
    await fits(g, "mat-pick");
    assert.match(await g.page.locator("#help").textContent(), /hand it over.*Ctrl Enter.*I did it/);
    await g.press("Enter");
    assert.deepEqual([(await list("mine")).length, (await list("theirs")).length, await gold()], [0, 6, 7], "his own thing can be handed over after all");
    await g.press("ArrowDown");
    await g.press("Enter");
    assert.deepEqual([await g.page.locator("#mat button").count(), await gold(), await ask()], [0, 7, "What can the Universe take care of?"], "what is handed over is done with, there is nothing to pick");
    assert.match(await g.page.locator("#help").textContent(), /leave it on the table/);
    await g.out();
    assert.match(await g.page.locator("#toast").textContent(), /Left on the table/, "leaving says goodbye to the placemat");
    assert.match(await g.page.locator("#games").textContent(), /6 things handed over today/);
    await g.page.reload();
    await g.ready();
    await g.press("Enter");
    assert.equal((await list("theirs")).length, 6, "the placemat survives a reload");
    for (let i = 0; i < 12; i++) await g.say(`thing number ${i + 1} that goes to the Universe and is a little longer`).then(async () => { if ((await g.d()).phase === "check") await g.skip(); });
    const had = await gold();
    await g.page.keyboard.type("water the plants");
    await g.press("Control+Enter");
    await g.press("ArrowDown");
    assert.equal(await ask(), "water the plants");
    await g.press("Control+Enter");
    assert.deepEqual([await g.page.locator("#mat section[aria-labelledby=mine] .did").allTextContents(), await gold()], [["water the plants"], had + 2], "his own thing is written down and crossed off on his side");
    await g.press("Control+Enter");
    assert.equal(await gold(), had + 2, "only once");
    await g.shot("mat-did");
    await g.press("ArrowDown", 9);
    await g.page.waitForTimeout(1500);
    await fits(g, "mat-full");
    const [s, yesterday] = await g.page.evaluate((k) => [JSON.parse(localStorage.getItem(k)), new Date(Date.now() - 864e5).toLocaleDateString("sv")], key), old = s.mat.map((m) => ({ ...m, day: yesterday, ...(m.on && { on: yesterday }), ...(m.done && { done: yesterday }) }));
    await g.seed({ ...s, day: yesterday, played: yesterday, mat: [...old, { t: "left over from yesterday", day: yesterday, by: "me" }] });
    assert.equal((await g.d()).phase, "home", "a new day starts with the choice of games");
    await g.choose(2);
    assert.match(await g.page.locator("#games").textContent(), /A new one every day/);
    await g.press("Enter");
    assert.match(await ask(), /Where are you right now/, "a new day asks first how he feels");
    await g.start();
    assert.deepEqual([(await g.d()).phase, await list("mine"), await list("theirs"), (await g.d()).handed], ["mat", [], [], "0"], "every day has a new, empty placemat");
    await g.shot("mat-new-day");
    await g.say("a good day");
    assert.deepEqual([await list("theirs"), await g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)).mat.length, key)], [["a good day"], old.length + 2], "and the old ones stay in his save");
  },
  async matphone() {
    const g = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });
    const tap = async (q) => { await g.page.locator(q).first().tap(); await g.page.waitForTimeout(300); };
    const gold = async () => (await g.d()).gold, mine = "#mat section:nth-child(1)", theirs = "#mat section:nth-child(2)";
    await tap("#back");
    await fits(g, "matphone-games");
    await tap("#games [data-n='2']");
    if ((await g.d()).phase === "home") await tap("#games [data-n='2']");
    assert.equal((await g.d()).phase, "mat");
    await fits(g, "matphone-empty");
    assert.equal(await g.page.locator("#me").isVisible(), false, "I'll do it only comes with words");
    await tap("#leap");
    assert.equal(await g.page.evaluate(() => document.activeElement.id), "thought", "an empty box only asks for words");
    const type = async (t, how) => { await g.page.locator("#thought").fill(t); await tap(how); if ((await g.d()).phase === "check") { await fits(g, "matphone-check"); await tap("#keys [data-do=esc]"); } };
    await g.page.locator("#thought").fill("find a great dentist");
    await fits(g, "matphone-words");
    await tap("#leap");
    await g.shot("matphone-flying");
    await type("answer the one email", "#me");
    await type("the parking spot", "#leap");
    assert.equal(await gold(), "3");
    await g.page.waitForTimeout(1800);
    await fits(g, "matphone-three");
    assert.deepEqual([await g.page.locator(`${mine} .note`).allTextContents(), await g.page.locator(`${theirs} .note`).allTextContents()], [["answer the one email"], ["the parking spot", "find a great dentist"]], "mine on the left, the Universe's on the right");
    await tap(`${theirs} .note`);
    assert.deepEqual([await g.page.locator("#card").isVisible(), await g.page.evaluate(() => document.getElementById("sheet").open), await g.page.locator("#sheet ul:first-of-type button").count()], [false, true, 0], "what is handed over can be read, and there is nothing to do with it");
    await tap("#sheet .shut");
    await tap(`${mine} .note`);
    await tap("#card .shut");
    assert.deepEqual([await g.page.locator("#card").isVisible(), (await g.d()).phase], [false, "mat"], "the card closes and he stays");
    await tap(`${mine} .note`);
    await tap("#leap");
    assert.equal(await gold(), "3", "Hand over with an empty box leaves the open card alone");
    await fits(g, "matphone-pick-mine");
    await g.page.locator("#thought").fill("half a thought");
    await tap("#card [data-do=act]");
    assert.deepEqual([await gold(), await g.page.locator("#thought").inputValue(), await g.page.locator(`${mine} .note`).count()], ["4", "half a thought", 0], "handing my own thing over later leaves what he is typing alone");
    await type("water the plants", "#me");
    await tap(`${mine} .note`);
    await tap("#card [data-do=did]");
    assert.deepEqual([await gold(), await g.page.locator(`${mine} .note.done`).allTextContents()], ["6", ["water the plants"]], "his own thing is crossed off by touch");
    await fits(g, "matphone-did");
    await g.purse();
    const many = ["a quiet flat with a big window for all of the plants and a long table", "good news from the bank", "a lift to the airport", "the right words for the talk", "a calm Monday", "new running shoes", "a surprise", "the missing key", "a good tomato season", "sleep"];
    for (const [i, t] of many.entries()) await type(t, i % 4 ? "#leap" : "#me");
    await g.page.waitForTimeout(1500);
    for (const [width, height] of [[412, 839], [360, 780], [360, 560], [360, 416], [320, 568], [839, 412]]) {
      await g.page.setViewportSize({ width, height });
      await g.page.waitForTimeout(700);
      await fits(g, `matphone-${width}x${height}`);
      const total = await g.page.evaluate(() => [...document.querySelectorAll("#mat section")].map((e) => e.querySelectorAll(".note").length + (parseInt(e.querySelector(".more:not([hidden])")?.textContent.slice(1)) || 0)));
      assert.deepEqual(total, [4, 10], "every note is shown or counted");
    }
    await g.page.setViewportSize({ width: 360, height: 416 });
    await g.page.waitForTimeout(500);
    await tap(`${theirs} .more`);
    await fits(g, "matphone-list");
    assert.equal(await g.page.locator("#sheet li").count(), 14);
    await g.page.keyboard.press("Escape");
    await g.page.waitForTimeout(300);
    assert.deepEqual([await g.page.evaluate(() => document.getElementById("sheet").open), (await g.d()).phase], [false, "mat"], "Escape only closes the list");
    await tap(`${theirs} h2 button`);
    await tap("#sheet li button");
    assert.deepEqual([await g.page.evaluate(() => document.getElementById("sheet").open), await g.page.locator("#card").isVisible()], [false, true], "a thing in the list opens as a card");
    await fits(g, "matphone-card-keyboard");
    await tap("#back");
    assert.equal((await g.d()).phase, "mat", "the arrow closes the card first");
    await g.back();
  },
  async rich() {
    const g = await open(), gold = async () => +(await g.d()).gold, left = async () => +(await g.d()).wallet, ask = () => g.page.locator("#ask").textContent(), said = () => g.page.locator("#said li:not(.head)").allTextContents(), box = () => g.page.locator("#thought").inputValue();
    await g.press("Escape");
    await g.choose(3);
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /Prosperity game.*\$1,000 to spend today/);
    await g.page.waitForTimeout(1500);
    await fits(g, "rich-games");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await ask()], ["buy", "What would you love to buy? You have $1,000"]);
    await g.page.waitForTimeout(1200);
    await fits(g, "rich-empty");
    await g.press("Enter");
    assert.equal((await g.d()).phase, "buy", "an empty line buys nothing");
    await g.say("a red bkie");
    assert.equal(await ask(), "What does it cost? a red bkie");
    await fits(g, "rich-price");
    await g.press("Escape");
    assert.deepEqual([(await g.d()).phase, await box()], ["buy", "a red bkie"], "going back keeps his words, so he can change them");
    await g.page.locator("#thought").fill("a red bike");
    await g.press("Enter");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await left(), await gold()], ["price", 1000, 0], "Enter alone never spends anything");
    await g.page.keyboard.type("5000");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await box(), await g.page.locator("#toast").textContent()], ["price", "5000", "You have $1,000 left today"], "a price that is too high stays, so he can change it");
    await g.page.locator("#thought").fill("$300");
    await g.press("Enter");
    for (const n of [1, 2, 3]) { await g.shot(`rich-drop-${n}`); await g.page.waitForTimeout(250); }
    assert.deepEqual([(await g.d()).phase, await left(), await gold(), await said()], ["buy", 700, 1, ["a red bike, $300"]]);
    assert.equal(await g.page.locator("#toast.on").count(), 0, "the warning goes once he bought it");
    await g.page.waitForTimeout(1500);
    await fits(g, "rich-one");
    await g.say("a house by the <b>sea</b>");
    await g.say("450");
    assert.equal((await said())[0], "a house by the <b>sea</b>, $450", "typed text is only ever text");
    await g.say("something nice for my sister");
    assert.match(await g.page.locator("#help").textContent(), /Ctrl Enter.*spend all \$250 on it/);
    await g.press("Control+Enter");
    assert.deepEqual([await left(), await gold(), (await g.d()).typing, (await g.d()).phase], [0, 3, "false", "check"], "every purchase pays the same, and the last one asks how he feels");
    await g.page.waitForTimeout(3000);
    await fits(g, "rich-check");
    await g.skip();
    assert.equal(await ask(), "All spent! Tomorrow you get $2,000");
    await fits(g, "rich-spent");
    await g.press("Enter");
    assert.equal((await g.d()).phase, "home");
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /All spent. \$2,000 tomorrow/);
    await g.choose(2);
    assert.deepEqual([(await g.d()).game, await said()], ["mat", []], "the other games show his statements again");
    await g.choose(14);
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /Settings/);
    const [s, yesterday] = await g.page.evaluate((k) => [JSON.parse(localStorage.getItem(k)), new Date(Date.now() - 864e5).toLocaleDateString("sv")], key);
    await g.seed({ ...s, day: yesterday, played: yesterday, spree: yesterday, buys: s.buys.map((b) => ({ ...b, day: yesterday })) });
    await g.choose(3);
    await g.press("Enter");
    await g.start();
    assert.deepEqual([(await g.d()).phase, await left(), (await g.d()).bought], ["buy", 2000, "3"], "a new day brings 1,000 more and he keeps everything");
    for (const t of ["a little boat", "a blue car", "a trip to Japan", "a garden full of roses", "a puppy", "a big TV", "dinner with friends", "a singing course", "new running shoes"]) { await g.say(t); await g.say("200"); }
    await g.page.waitForTimeout(2500);
    await fits(g, "rich-many");
    await g.seed({ phase: "buy", gold: 50, chain: [], buys: Array.from({ length: 30 }, (_, i) => ({ t: ["a house", "a car", "a boat", "a tree", "a cat", "a bike", "a phone", "a cake", "a book", "a jacket", "a flight", "luck"][i % 12], cost: 10, day: "2026-01-0" + (1 + i % 5) })) });
    assert.equal(await left(), 6000);
    await g.shot("rich-full");
    await g.press("ArrowLeft");
    await g.page.waitForTimeout(2000);
    await g.shot("rich-wardrobe");
    await g.press("Escape");
    assert.equal((await g.d()).phase, "buy");
  },
  async richphone() {
    const g = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });
    const tap = async (q) => { await g.page.locator(q).first().tap(); await g.page.waitForTimeout(300); }, type = async (t, how = "#leap") => { await g.page.locator("#thought").fill(t); await tap(how); };
    await tap("#back");
    for (const [width, height] of [[360, 780], [360, 640], [360, 560], [320, 568], [839, 412], [412, 839]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(500); await fits(g, `richphone-games-${width}x${height}`); }
    await tap("#games [data-n='3']");
    assert.equal((await g.d()).phase, "buy");
    await fits(g, "richphone-empty");
    await type("a house with a very long name, a green door, a garden and a big round window to the sea");
    for (const [width, height] of [[320, 568], [360, 416], [839, 412], [412, 839]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(500); await fits(g, `richphone-price-${width}x${height}`); }
    assert.equal(await g.page.locator("#me").textContent(), "All $1,000");
    await tap("#leap");
    assert.deepEqual([(await g.d()).phase, (await g.d()).wallet], ["price", "1000"], "Buy it with an empty box buys nothing");
    await type("600");
    await g.page.waitForTimeout(1800);
    await fits(g, "richphone-one");
    await type("a car");
    await tap("#back");
    assert.deepEqual([(await g.d()).phase, await g.page.locator("#thought").inputValue()], ["buy", "a car"], "the arrow goes back to his words");
    await tap("#leap");
    await tap("#me");
    assert.deepEqual([(await g.d()).wallet, (await g.d()).gold, (await g.d()).phase], ["0", "2", "check"], "one tap spends all that is left");
    await g.page.waitForTimeout(3000);
    for (const [width, height] of [[320, 568], [839, 412], [412, 839]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(700); await fits(g, `richphone-check-${width}x${height}`); }
    await tap("#keys [data-do=esc]");
    assert.equal((await g.d()).phase, "buy");
    for (const [width, height] of [[320, 568], [839, 412], [412, 839]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(700); await fits(g, `richphone-spent-${width}x${height}`); }
    await tap("#bar [data-do=panel]");
    await tap("#tabs [data-side=said]");
    await g.shot("richphone-menu");
    assert.match(await g.page.locator("#said").textContent(), /a car, \$400/, "the menu lists everything he bought");
    await g.page.keyboard.press("Escape");
    await g.page.waitForTimeout(400);
    await tap("#keys .main");
    assert.equal((await g.d()).phase, "home");
  },
  // The four games of one line at a time, by keyboard
  async lines() {
    const g = await open(), gold = async () => +(await g.d()).gold, ask = () => g.page.locator("#ask").textContent(), said = () => g.page.locator("#said li:not(.head)").allTextContents(), box = () => g.page.locator("#thought").inputValue(), card = () => g.page.locator("#games [aria-pressed=true]").textContent();
    await g.press("Escape");
    await g.choose(4);
    assert.match(await card(), /Wouldn't it be nice.*Easy wishes/);
    await g.page.waitForTimeout(1200);
    await fits(g, "lines-games");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await ask()], ["nice", "Wouldn't it be nice if..."]);
    await fits(g, "lines-nice-empty");
    await g.press("Enter");
    assert.equal(await gold(), 0, "an empty line is no wish");
    await g.say("we had a <b>slow</b> breakfast");
    for (const n of [1, 2, 3]) { await g.shot(`lines-nice-rise-${n}`); await g.page.waitForTimeout(250); }
    assert.deepEqual([await gold(), (await said())[0]], [1, "we had a <b>slow</b> breakfast"], "typed text is only ever text");
    for (const t of ["the train was on time", "the sun came out", "an old friend called", "dinner cooked itself"]) await g.say(t);
    assert.equal((await g.d()).phase, "check", "five wishes, and he is asked how he feels");
    await g.press("Enter", 2);
    assert.deepEqual([(await g.d()).phase, await g.page.locator("#scale [aria-selected=true]").count()], ["check", 0], "Enter alone never picks a feeling");
    await g.page.waitForTimeout(2000);
    await fits(g, "lines-check");
    await g.skip();
    await g.say("I slept until nine");
    assert.deepEqual([await gold(), (await g.d()).jots], [6, "6"], "every wish pays one");
    await g.page.waitForTimeout(2500);
    await fits(g, "lines-nice-six");
    await g.out();
    assert.match(await card(), /6 wishes in the air today/);
    await g.choose(5);
    await g.press("Enter");
    assert.equal((await g.d()).phase, "topic");
    await fits(g, "lines-better-topic");
    await g.say("my work");
    assert.deepEqual([(await g.d()).phase, (await g.d()).typing], ["thought", "true"]);
    await fits(g, "lines-better-thought");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await gold()], ["thought", 6], "an empty box adds nothing");
    for (const [i, t] of ["I like my team", "I am good at this", "it brings me new ideas", "I get to choose"].entries()) {
      await g.say(t);
      assert.deepEqual([(await g.d()).phase, await gold(), await box(), (await said()).includes(t)], ["thought", 7 + i, "", true], "every better thought counts at once and the next one can follow");
    }
    assert.equal((await g.d()).jots, "4");
    await g.page.waitForTimeout(2500);
    await fits(g, "lines-better-four");
    await g.press("Control+Enter");
    assert.equal((await g.d()).phase, "topic", "a new subject any time");
    await g.out();
    await g.choose(6);
    await g.press("Enter");
    await g.page.waitForTimeout(1200);
    await fits(g, "lines-box-empty");
    await g.say("a blue house by the sea");
    for (const n of [1, 2, 3, 4, 5]) { await g.shot(`lines-box-drop-${n}`); await g.page.waitForTimeout(250); }
    for (const t of ["a red bike", "a puppy", "a trip to Japan"]) await g.say(t);
    assert.equal(await gold(), 14);
    await g.page.waitForTimeout(3000);
    await fits(g, "lines-box-four");
    await g.out();
    await g.choose(7);
    await g.press("Enter");
    assert.equal((await g.d()).phase, "plan");
    await fits(g, "lines-plan-empty");
    await g.say("the call with Anna");
    assert.deepEqual([(await g.d()).phase, await ask()], ["how", "How do you want it to go? the call with Anna"]);
    await fits(g, "lines-plan-how");
    await g.press("Escape");
    assert.equal(await box(), "the call with Anna");
    await g.press("Enter");
    await g.say("light and quick");
    assert.deepEqual([(await g.d()).phase, await gold(), (await said())[0]], ["plan", 15, "the call with Anna: light and quick"]);
    for (const t of ["lunch", "the way home"]) { await g.say(t); await g.say("easy"); }
    await g.skip();
    await g.page.waitForTimeout(2500);
    await fits(g, "lines-plan-three");
    await g.press("ArrowLeft");
    await g.page.waitForTimeout(1800);
    await g.shot("lines-plan-wardrobe");
    await g.press("Escape");
    await g.page.reload();
    await g.ready();
    assert.deepEqual([(await g.d()).phase, (await g.d()).jots], ["plan", "3"], "everything survives a reload");
    const [s, yesterday] = await g.page.evaluate((k) => [JSON.parse(localStorage.getItem(k)), new Date(Date.now() - 864e5).toLocaleDateString("sv")], key);
    const past = s.past.map((p) => ({ ...p, day: yesterday }));
    await g.seed({ ...s, day: yesterday, played: yesterday, past });
    await g.choose(7);
    await g.press("Enter");
    await g.start();
    const had = await gold();
    for (const t of ["breakfast", "the gym"]) { await g.say(t); await g.say("calm"); }
    assert.deepEqual([+(await g.d()).mission, await gold()], [33, had + 2], "two of three parts of the day, and each pays before the vortex too");
    assert.match(await g.page.locator("#pips").textContent(), /2 today\. 1 more to your check-in, each pays 1 dust/);
    await g.say("a talk");
    await g.say("open and kind");
    assert.deepEqual([(await g.d()).phase, (await g.d()).days, await gold()], ["check", "1", had + 3], "the third part alone doesn't finish the day");
    await g.press("ArrowUp", 8);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).level, (await g.d()).mission, (await g.d()).days, await gold()], ["plan", "7", "100", "2", had + 28], "feeling content does, and the gift of the day comes on top");
    await g.page.waitForTimeout(3000);
    await g.shot("lines-mission");
    await g.press("Escape");
    await g.choose(6);
    assert.match(await card(), /4 things in your box/, "the box keeps everything");
    const many = (n, of, k) => Array.from({ length: n }, (_, i) => ({ t: of[i % of.length], level: 6, held: true, day: s.day, g: k }));
    await g.seed({ phase: "nice", chain: [], gold: 50, past: [...many(24, ["rain on the roof", "a free afternoon"], "nice"), ...many(12, ["a house", "a boat", "a cat", "a cake", "a piano"], "box"), ...many(10, ["lunch: easy"], "plan"), ...many(14, ["I like this"], "better")] });
    await g.shot("lines-nice-many");
    for (const [i, name] of ["better", "box", "plan"].entries()) { await g.press("Escape"); await g.choose(5 + i); await g.press("Enter"); await g.page.waitForTimeout(2500); await g.shot(`lines-${name}-many`); }
  },
  async linesphone() {
    const g = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });
    const tap = async (q) => { await g.page.locator(q).first().tap(); await g.page.waitForTimeout(300); }, type = async (t, how = "#leap") => { await g.page.locator("#thought").fill(t); await tap(how); };
    const sizes = async (name, all = [[360, 780], [360, 416], [320, 568], [839, 412], [412, 839]]) => { for (const [width, height] of all) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(600); await fits(g, `linesphone-${name}-${width}x${height}`); } };
    const back = async () => { await tap("#back"); assert.equal((await g.d()).phase, "check", "leaving asks by touch too"); await tap("#keys [data-do=esc]"); assert.equal((await g.d()).phase, "home"); };
    const long = "a big bright kitchen with a long wooden table and room for all of my friends and family";
    await tap("#back");
    await tap("#games [data-n='4']");
    assert.equal((await g.d()).phase, "nice");
    for (const t of ["the sun came out", long]) await type(t);
    await g.page.waitForTimeout(1800);
    await sizes("nice");
    await tap("#back");
    await sizes("check");
    await tap("#keys [data-do=esc]");
    await tap("#games [data-n='5']");
    await sizes("topic", [[320, 568], [412, 839]]);
    await type(long);
    await sizes("thought");
    await type(long);
    assert.deepEqual([(await g.d()).phase, (await g.d()).jots], ["thought", "1"], "a better thought counts at once");
    await g.page.waitForTimeout(1800);
    await sizes("better", [[412, 839]]);
    await tap("#keys [data-do=keep]");
    assert.equal((await g.d()).phase, "topic", "New subject by touch");
    await back();
    await tap("#games [data-n='6']");
    for (const t of ["a puppy", long, "a red car"]) await type(t);
    await g.page.waitForTimeout(2800);
    await sizes("box");
    await back();
    await tap("#games [data-n='7']");
    await type(long);
    await sizes("how");
    await type(long);
    await g.page.waitForTimeout(1800);
    await sizes("plan");
    await tap("#bar [data-do=panel]");
    await tap("#tabs [data-side=said]");
    await g.shot("linesphone-menu");
    assert.match(await g.page.locator("#said").textContent(), /Parts of the day.*In the box.*a puppy/, "the menu lists what he made, game by game");
  },
  // Scripting on a computer: typed, spoken in parts, with answers that come late, in the wrong order or not at all
  async script() {
    const g = await open({ mic: true, permissions: ["microphone"] }), gold = async () => +(await g.d()).gold, jots = async () => +(await g.d()).jots, ask = () => g.page.locator("#ask").textContent(), box = () => g.page.locator("#long").inputValue(), page = () => g.page.locator("#page p").allTextContents(), label = () => g.page.locator("#mic span").textContent(), toast = () => g.page.locator("#toast").textContent();
    const until = (text) => g.page.waitForFunction((t) => document.getElementById("long").value === t, text, { timeout: 30000 }), quiet = () => g.page.evaluate(() => window.lines.every((t) => t.readyState === "ended")), loud = (v) => g.page.evaluate((x) => { window.volume.gain.value = x; }, v), wait = (ms) => g.page.waitForTimeout(ms);
    const deck = () => g.page.evaluate(() => window.deck.log.at(-1)), says = (text) => g.page.waitForFunction((t) => document.querySelector("#mic span").textContent === t, text, { timeout: 30000 });
    await g.press("Escape");
    await g.choose(8);
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /Scripting.*Speak a page of your dream life/);
    await wait(1200);
    await fits(g, "script-games");
    await g.press("Enter");
    assert.equal((await g.d()).phase, "script");
    assert.match(await ask(), /Where do you wake up/);
    await wait(1200);
    await fits(g, "script-empty");
    const first = "I wake up in my <b>blue house</b> by the sea, and my dog is already at the door.";
    await g.say(first);
    assert.deepEqual([await page(), await jots(), await gold(), await box()], [[first], 18, 2, ""], "every ten words pay one, and typed text is only ever text");
    for (const n of [1, 2, 3]) { await g.shot(`script-first-${n}`); await wait(300); }
    await wait(2500);
    await fits(g, "script-one");
    await g.page.keyboard.type("ac");
    await g.press("ArrowLeft");
    await g.page.keyboard.type("b");
    assert.deepEqual([await box(), (await g.d()).phase], ["abc", "script"], "the arrows move in his text");
    await g.out();
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /18 words on today's page/);
    await g.page.reload();
    await g.ready();
    await g.press("Enter");
    assert.equal(await box(), "abc", "what he hasn't added yet waits for him, also after a reload");
    await g.page.locator("#long").fill("");
    // two parts, and the answer to the first one comes last
    online.queue.push({ text: " I fly to Japan with Anna. ", wait: 15500 }, { text: "The whole team cheers." }, { text: "" });
    await g.press("Enter");
    await wait(1200);
    assert.match(await label(), /^Stop 0:0\d$/);
    assert.equal(await deck(), "pause", "the music waits while he speaks");
    await fits(g, "script-listening");
    for (const n of [1, 2]) { await wait(n === 1 ? 11300 : 12300); await loud(0); await wait(900); await loud(0.3); }
    assert.deepEqual([online.queue.length, await box()], [1, ""], "two parts are on their way while he speaks on, and none jumps the line");
    await wait(700);
    await g.press("Enter");
    await until("I fly to Japan with Anna. The whole team cheers.");
    await says("Speak on");
    assert.deepEqual([await quiet(), await deck(), await jots()], [true, "play", 18], "nothing is on the page until he adds it");
    const got = online.sound;
    assert.deepEqual([got.subarray(0, 4).toString(), got.readUInt32LE(24), got.length < 1_200_000], ["RIFF", 16000, true]);
    await fits(g, "script-spoken");
    await g.press("Enter");
    assert.deepEqual([await jots(), (await page()).length], [28, 2]);
    // no answer, twice. The recording is kept and sent again
    const speak = async (...answers) => { online.queue.push(...answers); await g.press("Enter"); await wait(900); await g.press("Enter"); }, no = { status: 500 };
    await speak(no, no);
    await says("Try again");
    assert.match(await toast(), /still waiting/);
    await fits(g, "script-again");
    online.queue.push({ text: "At last." });
    await g.press("Enter");
    await until("At last.");
    await g.press("Enter");
    await speak(no, no);
    await says("Try again");
    online.queue.push(no, no);
    await g.press("Enter");
    await says("Speak");
    assert.match(await toast(), /got lost/, "after a second round it says so");
    await wait(4000);
    await speak({ text: "" });
    await says("Speak");
    await wait(300);
    assert.match(await toast(), /didn't hear anything/);
    online.out = true;
    await speak();
    await says("Try again");
    assert.match(await toast(), /signed out/i);
    online.out = false;
    online.queue.push({ text: "Still here." });
    await g.press("Enter");
    await until("Still here.");
    await g.press("Enter");
    // leaving while he speaks keeps the words
    online.queue.push({ text: "Said on the way out.", wait: 1500 });
    await g.press("Enter");
    await wait(900);
    await g.out();
    assert.equal(await quiet(), true, "leaving stops the microphone");
    await wait(3000);
    await g.press("Enter");
    assert.equal(await box(), "Said on the way out.", "and his words are there when he is back");
    await g.press("Enter");
    // a whole page
    const story = "I have a big garden with old trees and a long table for all of my friends. We laugh until late. A red car and a boat wait outside, and next week we take a plane to a book fair in Lisbon. ";
    await g.page.locator("#long").fill(story.repeat(6));
    assert.match(await ask(), /whole page/);
    await wait(400);
    await fits(g, "script-draft-full");
    await g.press("Enter");
    assert.match(await toast(), /A whole page/);
    assert.equal((await g.d()).phase, "check", "a whole page, and he is asked how he feels");
    await fits(g, "script-check");
    await g.skip();
    assert.match(await ask(), /page is full/);
    assert.ok((await page()).slice(-3).every((t) => t.endsWith(".") && t.length < 400), "a long passage lands in readable pieces");
    await g.shot("script-full-1");
    await wait(4500);
    await fits(g, "script-full");
    await g.press("ArrowLeft");
    assert.equal((await g.d()).phase, "shop");
    await wait(1500);
    await fits(g, "script-wardrobe");
    await g.press("Escape");
    const had = await page(), dust = await gold();
    await g.page.reload();
    await g.ready();
    assert.deepEqual([await page(), await gold()], [had, dust], "the page survives a reload");
    assert.equal(await g.page.locator("#said li:not(.head)").first().textContent(), first, "the list reads from the first line down");
    await g.press("Control+Enter", 2);
    assert.deepEqual([await jots(), await gold()], [0, dust], "a blank page, and the dust stays");
    await wait(1200);
    await fits(g, "script-blank");
    // starting over while he speaks
    await g.say("A butterfly.");
    online.queue.push({ text: "A new beginning." });
    await g.press("Enter");
    await wait(900);
    await g.page.locator("#over").click();
    await g.page.locator("#over").click();
    await g.page.waitForFunction(() => window.lines.every((t) => t.readyState === "ended"), null, { timeout: 5000 }); // starting over stops the microphone, as soon as the last part is closed
    assert.equal(await jots(), 0);
    await until("A new beginning.");
  },
  // The same by touch
  async scriptphone() {
    const g = await open({ mic: true, permissions: ["microphone"], viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true }), wait = (ms) => g.page.waitForTimeout(ms), box = () => g.page.locator("#long").inputValue(), jots = async () => +(await g.d()).jots;
    const tap = async (q) => { await g.page.locator(q).first().tap(); await wait(400); }, says = (text) => g.page.waitForFunction((t) => document.querySelector("#mic span").textContent === t, text, { timeout: 30000 });
    const sizes = async (name, all = [[360, 780], [360, 416], [320, 568], [839, 412], [412, 839]]) => { for (const [width, height] of all) { await g.page.setViewportSize({ width, height }); await wait(600); await fits(g, `scriptphone-${name}-${width}x${height}`); } };
    await tap("#back");
    await sizes("games", [[320, 568], [839, 412], [740, 360], [412, 839]]);
    await tap("#games [data-n='8']");
    assert.equal((await g.d()).phase, "script");
    assert.notEqual(await g.page.evaluate(() => document.activeElement.id), "long", "the keyboard stays away until he wants it");
    await wait(1200);
    await sizes("empty");
    online.queue.push({ text: "I wake up in a white house by the sea. My dog is already at the door, and there is fresh coffee on the table.", wait: 800 });
    await tap("#mic");
    await wait(1200);
    await sizes("listening", [[360, 416], [412, 839]]);
    await tap("#mic");
    await says("Speak on");
    assert.deepEqual([(await box()).length > 80, await jots()], [true, 0]);
    await sizes("spoken");
    online.queue.push({ text: "Then I paint." });
    await tap("#mic");
    await wait(900);
    await tap("#mic");
    await says("Speak on");
    assert.match(await box(), /table\. Then I paint\.$/, "he can speak on before he adds it");
    await tap("#leap");
    assert.deepEqual([await box(), await jots()], ["", 28]);
    await wait(3000);
    await sizes("page");
    await tap("#keys [data-do=read]");
    assert.match(await g.page.locator("#sheet").textContent(), /My dream life.*white house.*Then I paint/);
    await sizes("read", [[320, 568], [412, 839]]);
    await tap("#sheet .shut");
    await tap("#mic");
    await wait(700);
    await tap("#bar [data-do=panel]");
    assert.equal(await g.page.evaluate(() => window.lines.every((t) => t.readyState === "ended")), true, "the menu stops the microphone");
    await fits(g, "scriptphone-menu");
    await tap("#tabs [data-side=said]");
    assert.match(await g.page.locator("#said").textContent(), /My dream life.*white house/);
    await g.shot("scriptphone-list");
  },
  // Let it fall through and Morning Pages: what he lets go of stays nowhere, and the clock of every game
  async letgo() {
    const g = await open({ mic: true, permissions: ["microphone"] }), sent = [], wait = (ms) => g.page.waitForTimeout(ms), ask = () => g.page.locator("#ask").textContent(), box = (id = "free") => g.page.locator("#" + id).inputValue(), phase = async () => (await g.d()).phase, gold = async () => +(await g.d()).gold, jots = async () => +(await g.d()).jots, lit = () => g.page.locator("#ask .lit").count(), toast = () => g.page.locator("#toast").textContent(), card = () => g.page.locator("#games [aria-pressed=true]").textContent();
    const saved = () => g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key), stores = () => g.page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])), down = () => g.page.keyboard.down("Enter"), up = () => g.page.keyboard.up("Enter"), until = (p) => g.page.waitForFunction((p) => document.body.dataset.phase === p, p, { timeout: 60000 });
    const swear = async () => { await down(); await until("instead"); await up(); await wait(260); };
    g.page.on("request", (q) => { if (q.url().endsWith("/api/save") && q.method() === "PUT") sent.push(q.postData()); });
    await g.press("Escape");
    await g.choose(10);
    assert.match(await card(), /Let it fall through.*stop feeding it.*Not played yet/);
    await fits(g, "letgo-games");
    await g.press("Enter", 2);
    assert.equal(await phase(), "fall", "an empty box names nothing");
    await wait(1000);
    await fits(g, "letgo-fall-empty");
    await g.page.keyboard.type("SECRETNAME and the news");
    for (let i = 0; i < 12; i++) { await down(); await wait(300); }
    assert.deepEqual([await phase(), await lit()], ["declare", 0], "the key that named it is still down and declares nothing");
    await up();
    assert.match(await ask(), /^I accept you, but I'm not giving you my energy$/);
    await fits(g, "letgo-declare");
    await g.press("Enter");
    assert.deepEqual([await phase(), /Keep holding/.test(await toast())], ["declare", true], "a short press only says what to do");
    await down();
    await g.page.waitForFunction(() => document.querySelectorAll("#ask .lit").length >= 4, null, { timeout: 60000 });
    await g.shot("letgo-declare-half");
    await up();
    await g.page.waitForFunction(() => !document.querySelectorAll("#ask .lit").length, null, { timeout: 60000 });
    assert.equal(await phase(), "declare", "letting go early takes it back");
    await g.press("Escape");
    assert.deepEqual([await phase(), await box("thought")], ["fall", "SECRETNAME and the news"], "one step back he can still change the name");
    await g.press("Enter");
    await down();
    await until("instead");
    for (const n of [1, 2, 3, 4]) { await g.shot(`letgo-falls-${n}`); await wait(200); }
    await up();
    assert.deepEqual([await ask(), await gold(), await jots()], ['"SECRETNAME and the news" fell through. Where does your energy go instead?', 0, 0]);
    await fits(g, "letgo-instead");
    assert.ok(!(await stores()).includes("SECRETNAME"), "its name is not even saved for a moment");
    await g.page.reload();
    await g.ready();
    assert.deepEqual([await phase(), await ask()], ["instead", "It fell through. Where does your energy go instead?"], "after a reload its name is gone");
    await g.say("my <b>garden</b>");
    assert.deepEqual([await phase(), await gold(), await jots(), await g.page.locator("#said li:not(.head)").first().textContent()], ["fall", 1, 1, "my <b>garden</b>"], "only his line stays, and it pays");
    await g.say("a bill");
    await g.page.reload();
    await g.ready();
    assert.equal(await phase(), "fall", "a pendulum without a name has to be named again");
    for (const t of ["a walk", "my friends"]) { await g.say("SECRETNAME again"); await swear(); await g.say(t); }
    assert.equal(await phase(), "check", "three of them, and he is asked how he feels");
    await g.skip();
    await wait(2500);
    await fits(g, "letgo-fall-three");
    await g.press("Escape");
    assert.match(await card(), /3 pendulums fell through today.*1 play.*min.*3 dust earned/);
    // morning pages
    await g.choose(11);
    await g.page.evaluate(() => { Date.prototype.getHours = () => 8; });
    await g.press("ArrowLeft");
    await g.press("ArrowRight");
    assert.match(await card(), /Morning Pages.*Good morning, start here/);
    await g.press("Enter");
    assert.equal(await phase(), "pages");
    await wait(1000);
    await fits(g, "letgo-pages-empty");
    const private_ = (n) => Array.from({ length: n }, (_, i) => (i % 9 ? "and so on" : "PRIVATEWORD it is").split(" ")[i % 3]).join(" ").replace(/^\S+/, "PRIVATEWORD");
    await g.page.locator("#free").fill(private_(40));
    await g.page.reload();
    await g.ready();
    assert.equal(await box(), private_(40), "a reload doesn't cost him his page");
    await g.press("Escape");
    assert.equal(await phase(), "home", "nothing was added, so nothing is asked");
    await g.choose(8);
    await g.press("Enter");
    assert.deepEqual([await phase(), await box("long")], ["script", ""], "the page of his dream life stays clean");
    await g.press("Escape");
    await g.choose(11);
    await g.press("Enter");
    await g.page.locator("#free").fill("");
    online.queue.push({ text: "PRIVATEWORD said on the way out.", wait: 4000 });
    await g.press("Enter");
    await wait(900);
    await fits(g, "letgo-pages-listening");
    await g.press("Escape");
    await g.choose(8);
    await g.press("Enter");
    await g.page.waitForFunction(() => document.getElementById("free").value, null, { timeout: 30000 });
    assert.deepEqual([await box("long"), await box()], ["", "PRIVATEWORD said on the way out."], "late words go where he spoke them");
    await g.press("Escape");
    await g.choose(11);
    await g.press("Enter");
    await g.page.locator("#free").fill(private_(131));
    await wait(400);
    assert.match(await g.page.locator("#pips").textContent(), /131 of 250 words/);
    await fits(g, "letgo-pages-text");
    await g.press("Enter");
    assert.deepEqual([await phase(), await gold()], ["wish", 3]);
    assert.match(await g.page.locator("#pips").textContent(), /131 words are ready to go/);
    await fits(g, "letgo-wish");
    await g.press("Enter");
    await g.press("Escape");
    assert.deepEqual([await phase(), await box()], ["pages", private_(131)], "one step back, and the page is still there");
    await g.press("Enter");
    await g.say("an easy day");
    assert.deepEqual([await phase(), await box(), await gold(), await jots(), /131 words are gone/.test(await toast())], ["pages", "", 17, 131, true], "the page is gone, and every ten words paid one");
    for (const n of [1, 2, 3]) { await g.shot(`letgo-flies-${n}`); await wait(350); }
    await g.page.locator("#free").fill(private_(119));
    await g.press("Enter");
    await g.say("good food");
    assert.equal(await phase(), "check", "a whole page, and he is asked how he feels");
    await fits(g, "letgo-check");
    await g.skip();
    await wait(2500);
    assert.match(await ask(), /Your head is clear/);
    await fits(g, "letgo-pages-full");
    await g.page.reload();
    await g.ready();
    assert.deepEqual([await jots(), await gold(), (await saved()).past.filter((p) => p.g === "pages").map((p) => [p.t, p.n])], [250, 29, [["an easy day", 131], ["good food", 119]]], "a number and a line are all that stays");
    for (let i = 0; i < 60 && !sent.some((b) => b.includes("good food")); i++) await wait(500);
    assert.ok(sent.some((b) => b.includes("good food")), "the online save has his line");
    assert.ok(![await stores(), JSON.stringify(online.doc()), ...sent].some((t) => /SECRETNAME|PRIVATEWORD/.test(t)), "what he let go of is saved nowhere");
    // the clock: it runs while he plays, and not on the choice of games, on another tab or while he is away
    const clock = async () => (await saved()).time.pages ?? 0, hide = (on) => g.page.evaluate((on) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => on }); document.dispatchEvent(new Event("visibilitychange")); }, on);
    await g.press("Control");
    await hide(true);
    const t0 = await clock();
    assert.ok(t0 > 5 && (await saved()).time.fall > 5, "both games know how long he played them");
    await wait(5000);
    await hide(false);
    await wait(300);
    await hide(true);
    assert.ok(await clock() - t0 <= 2, "another tab is no play");
    await hide(false);
    await g.press("Control");
    await wait(6000);
    await hide(true);
    const t1 = await clock();
    assert.ok(t1 - t0 >= 4 && t1 - t0 <= 12, `six seconds of play are on the clock, not ${t1 - t0}`);
    await hide(false);
    await g.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 95000; });
    await wait(5000);
    await hide(true);
    assert.ok(await clock() - t1 <= 2, "after a minute and a half without a key he is not playing");
    await hide(false);
    await g.press("Escape");
    const t2 = await clock();
    await g.press("ArrowLeft");
    await wait(4000);
    await g.press("ArrowRight");
    await hide(true);
    assert.equal(await clock(), t2, "the choice of games is no play");
    // another tab saved in the meantime: leaving this one doesn't write over it
    await hide(false);
    await g.choose(11);
    await g.press("Enter");
    await wait(3000);
    await g.page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...s, gold: 12300 })); }, key);
    await hide(true);
    assert.equal((await saved()).gold, 12300, "what another tab saved stays");
    await hide(false);
    // someone else signs in while his last words are still being written down
    online.queue.push({ text: "PRIVATEWORD far too late.", wait: 5000 });
    await g.press("Enter");
    await wait(900);
    await g.press("Enter");
    online.guest = true;
    await hide(true);
    await hide(false);
    await until("home");
    await wait(6500);
    assert.deepEqual([await box(), await box("long"), (await saved()).time, (await saved()).past.length], ["", "", {}, 0], "nothing he said, wrote or played lands with the next person");
  },
  // The same two by touch
  async letgophone() {
    const g = await open({ mic: true, permissions: ["microphone"], viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true }), wait = (ms) => g.page.waitForTimeout(ms), phase = async () => (await g.d()).phase;
    const tap = async (q) => { await g.page.locator(q).first().tap(); await wait(400); }, type = async (t) => { await g.page.locator("#thought").fill(t); await tap("#leap"); };
    const sizes = async (name, all = [[360, 780], [360, 416], [320, 568], [839, 412], [412, 839]]) => { for (const [width, height] of all) { await g.page.setViewportSize({ width, height }); await wait(600); await fits(g, `letgophone-${name}-${width}x${height}`); } };
    const finger = await g.page.context().newCDPSession(g.page), press = async () => { const b = await g.page.locator("[data-do=vow]").boundingBox(); await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] }); }, lift = () => finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await tap("#back");
    await sizes("games", [[320, 568], [839, 412], [412, 839]]);
    await tap("#games [data-n='10']");
    assert.equal(await phase(), "fall");
    await sizes("fall");
    const long = "the quarrel about the kitchen with the neighbours who never ever answer any of my letters";
    await type(long);
    assert.equal(await phase(), "declare");
    await sizes("declare");
    await tap("[data-do=vow]");
    assert.deepEqual([await phase(), /Keep holding/.test(await g.page.locator("#toast").textContent())], ["declare", true], "a tap only says what to do");
    await press();
    await wait(1200);
    await g.shot("letgophone-half");
    await g.page.waitForFunction(() => document.body.dataset.phase === "instead", null, { timeout: 60000 });
    await g.shot("letgophone-falls");
    await lift();
    await wait(600);
    assert.equal(await phase(), "instead", "lifting the thumb presses nothing else");
    await sizes("instead");
    await type(long);
    assert.deepEqual([await phase(), (await g.d()).jots], ["fall", "1"]);
    await wait(1800);
    await sizes("one", [[320, 568], [412, 839]]);
    await g.back();
    await tap("#games [data-n='11']");
    assert.equal(await phase(), "pages");
    await sizes("pages");
    online.queue.push({ text: "I slept badly and I don't want to go to work today." });
    await tap("#mic");
    await wait(1000);
    await tap("#mic");
    await g.page.waitForFunction(() => document.getElementById("free").value, null, { timeout: 30000 });
    await wait(400);
    await sizes("spoken");
    await tap("#leap");
    assert.equal(await phase(), "wish");
    await sizes("wish");
    await type("a calm evening");
    assert.deepEqual([await phase(), (await g.d()).jots, await g.page.locator("#free").inputValue()], ["pages", "12", ""]);
    await wait(1800);
    await sizes("gone", [[412, 839]]);
    await tap("#bar [data-do=panel]");
    assert.match(await g.page.locator("#pick").textContent(), /1 pendulum fell through today/);
    await tap("#tabs [data-side=said]");
    assert.match(await g.page.locator("#said").textContent(), /What you'd like today.*a calm evening.*Where your energy goes/);
    await g.shot("letgophone-list");
  },
  // The choice of games in the whole window, the numbers of every game, and the page with all the streaks
  async streaks() {
    const g = await open(), text = (q) => g.page.locator(q).textContent(), at = async () => +(await g.page.locator("#games [aria-pressed=true]").getAttribute("data-n"));
    const ago = await g.page.evaluate(() => Array.from({ length: 40 }, (_, n) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return d.toLocaleDateString("sv"); }));
    await g.press("Escape");
    assert.match(await text("#games [data-n='1']"), /Not played yet/);
    await fits(g, "streaks-new");
    const line = (n, g, t) => ({ t, level: 5, held: true, day: ago[n], g });
    // the climb three days in a row up to yesterday and six in a row before that, wishes today and yesterday, one old wheel
    const climbs = [1, 2, 3, 10, 11, 12, 13, 14, 15].flatMap((n) => thoughts.slice(0, 5).map((t) => ({ t, level: 5, held: true, deep: 3, paid: 300, day: ago[n] })));
    const old = { phase: "home", menu: 0, chain: [], sel: 5, level: 5, start: 14, starts: [14], best: 23, gold: 53300, played: ago[1], days: 3, won: [ago[14], ago[13], ago[3], ago[2], ago[1]], owned: ["scarf"], time: { climb: 4530, wheel: 42, box: 300 },
      past: [...climbs, line(1, "nice", "a quiet morning"), line(0, "nice", "a long walk"), ...Array.from({ length: 12 }, (_, i) => ({ t: "w" + i, level: 4, held: true, day: ago[20], want: "a calm day", id: 7 }))],
      wheels: [{ id: 7, no: "too much", want: "a calm day", from: 14, to: 4, day: ago[20] }], mat: [{ t: "parking", day: ago[5], on: ago[5], by: "universe" }], buys: [{ t: "a boat", cost: 900, day: ago[4] }] };
    await g.seed(old);
    const climb = await text("#games [data-n='0']");
    for (const want of [/Longest chain 23.*45 statements in all/, /9 plays/, /135 dust earned/, /3 days in a row, best 6/, /9 plays1 h 15 min/]) assert.match(climb, want, "a save from before shows what it knows");
    assert.match(await text("#games [data-n='1']"), /No wheel yet today, 1 in all.*Best lift: up 10.*1 play.*17 dust earned.*0 days in a row, best 1/);
    assert.match(await text("#games [data-n='3']"), /\$900 spent on 1 thing/);
    assert.match(await text("#pips"), /533 gold dust/);
    for (const [width, height] of [[1920, 1032], [1440, 900], [1280, 720], [1024, 700]]) {
      await g.page.setViewportSize({ width, height });
      await g.page.waitForTimeout(500);
      await fits(g, `streaks-games-${width}`);
      const [dock, last, scrolls] = await g.page.evaluate(() => { const d = document.getElementById("dock"), b = d.getBoundingClientRect(); return [[b.left, b.top, b.right, b.bottom], document.querySelector("#games").lastElementChild.getBoundingClientRect().bottom, d.scrollHeight - d.clientHeight]; });
      assert.deepEqual(dock, [0, 0, width, height], "the choice of games takes the whole window");
      if (height >= 720) assert.ok(scrolls <= 1 && last <= height, `everything is on one screen at ${width}, ${scrolls} too much`);
    }
    await g.page.setViewportSize({ width: 1280, height: 720 });
    await g.seed({ ...old, time: Object.fromEntries(["climb", "wheel", "mat", "rich", "nice", "better", "box", "plan", "script", "board", "fall", "pages"].map((k) => [k, 45000])), past: [...old.past, ...["better", "box", "plan", "script", "board", "fall", "pages"].map((k) => ({ ...line(0, k, "a day by the sea"), ...(k === "pages" && { n: 40 }) }))] });
    await fits(g, "streaks-games-all");
    assert.ok(await g.page.evaluate(() => { const d = document.getElementById("dock"); return d.scrollHeight - d.clientHeight; }) <= 1, "all games with all their numbers fit a small laptop");
    await g.seed(old);
    await g.press("ArrowDown");
    assert.equal(await at(), 5, "down goes to the card below");
    for (const want of [10, 0]) { await g.press("ArrowDown"); assert.equal(await at(), want, "and around the end in the same column"); }
    await g.press("ArrowRight", 4);
    await g.press("ArrowUp");
    assert.equal(await at(), 14, "and up around to the last row");
    await g.press("ArrowLeft", 4);
    await g.press("ArrowUp", 2);
    assert.equal(await at(), 0);
    await g.press("ArrowLeft", 3);
    assert.match(await text("#games [aria-pressed=true]"), /Streaks.*13 days played, 1 h 21 min in all/);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await text("#ask")], ["streaks", "Your streaks"]);
    for (const [width, height] of [[1920, 1032], [1024, 700], [1280, 720]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(500); await fits(g, `streaks-page-${width}`); }
    assert.match(await text("#streaks .tiles"), /3days in a row into the vortex3longest row13days played5missions done1 h 21 minplayed in all games/);
    const rows = await g.page.locator("#streaks li").allTextContents();
    assert.equal(rows.length, 13);
    assert.match(rows[0], /Into the vortex.*3 in a row.*3 longest.*5 days/);
    assert.match(rows[1], /Gratitude streak.*3 in a row.*6 longest.*9 days/, "the longest running row is on top");
    assert.match(rows[2], /Wouldn't it be nice.*2 in a row.*2 longest.*2 days/);
    assert.deepEqual(await g.page.locator("#streaks li").nth(2).locator("i").evaluateAll((all) => [all.length, ...all.slice(-3).map((i) => i.className)]), [28, "", "on", "on"], "a square for every day, today last");
    await g.page.reload();
    await g.ready();
    assert.equal((await g.d()).phase, "streaks", "the page survives a reload");
    await g.press("Escape");
    assert.equal((await g.d()).phase, "home");
    await g.page.locator("#games [data-n='12']").click();
    await g.page.locator("#streaks button").click();
    await g.page.waitForTimeout(260);
    assert.deepEqual([(await g.d()).phase, await at()], ["home", 12], "with the mouse there and back too");
    // playing counts, starting over begins a new round
    await g.press("ArrowRight", 4);
    assert.equal(await at(), 1);
    await g.choose(2);
    await g.press("Enter");
    for (const t of ["the taxes", "a parking spot", "the weather", "a good table", "the flight"]) await g.say(t);
    assert.equal((await g.d()).phase, "check");
    await g.press("ArrowUp");
    await g.press("Enter");
    await g.press("Escape");
    assert.match(await text("#games [data-n='2']"), /2 plays.*41 dust earned.*1 day in a row/, "the one from before, five things and the gift of the day belong to the game that got him there");
    const order = () => g.page.locator("#games button").evaluateAll((all) => all.map((b) => +b.dataset.n));
    assert.deepEqual(await order(), [0, 2, 1, 4, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], "the most dust first, and what is no game stays last");
    await g.choose(1);
    await g.press("ArrowLeft");
    assert.equal(await at(), 2, "the arrows follow the order on the screen");
    await g.page.waitForTimeout(400);
    await g.shot("streaks-after");
    const p = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true }), tap = async (q) => { await p.page.locator(q).first().tap(); await p.page.waitForTimeout(500); };
    await p.seed(old);
    for (const [width, height] of [[320, 568], [360, 640], [839, 412], [740, 360], [412, 839]]) { await p.page.setViewportSize({ width, height }); await p.page.waitForTimeout(500); await fits(p, `streaksphone-games-${width}`); }
    await p.page.locator("#games [data-n='12']").scrollIntoViewIfNeeded();
    await p.page.waitForTimeout(300);
    await p.shot("streaksphone-games-end");
    await tap("#games [data-n='12']");
    assert.equal((await p.d()).phase, "streaks");
    assert.equal(await p.page.locator("#dock").evaluate((d) => d.scrollTop), 0, "the page starts at its top");
    for (const [width, height] of [[320, 568], [360, 640], [839, 412], [740, 360], [412, 839]]) { await p.page.setViewportSize({ width, height }); await p.page.waitForTimeout(500); await fits(p, `streaksphone-page-${width}`); }
    await p.page.locator("#streaks li").last().scrollIntoViewIfNeeded();
    await p.page.waitForTimeout(300);
    await p.shot("streaksphone-page-end");
    await tap("#bar [data-do=shop]");
    assert.equal((await p.d()).phase, "shop", "the wardrobe opens from the streaks");
    await tap("#keys [data-do=esc]");
    assert.equal((await p.d()).phase, "home");
    await tap("#games [data-n='12']");
    await tap("#back");
    assert.equal((await p.d()).phase, "home");
  },
  // The vision board with the real server code, a stand-in painter and a stand-in shelf for the pictures
  async board() {
    await online.draws();
    const g = await open({ net: true }), gold = async () => +(await g.d()).gold, ask = () => g.page.locator("#ask").textContent(), tiles = () => g.page.locator("#board button span").allTextContents(), toast = (want) => g.page.waitForFunction((t) => document.getElementById("toast").textContent.includes(t), want, { timeout: 20000 });
    const painted = (n) => g.page.waitForFunction((n) => { const all = [...document.querySelectorAll("#board img")], wait = all.find((i) => !i.complete || !i.naturalWidth); if (wait) wait.scrollIntoView({ block: "nearest", inline: "nearest" }); else document.getElementById("board").scrollTo(0, 0); return all.length === n && !wait; }, n, { timeout: 20000, polling: 200 }); // pictures further down only load when he scrolls there
    const words = () => { const s = online.doc()?.state; return s ? [...s.past, ...s.chain].map((c) => c.t).sort() : []; }, until = async (what, test) => { for (let i = 0; i < 80; i++) { if (await test()) return; await g.page.waitForTimeout(250); } assert.fail(`never happened: ${what}`); };
    await g.press("Escape");
    await g.choose(9);
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /Vision board.*see it painted.*Not played yet/);
    await fits(g, "board-games");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, await ask()], ["board", "What would you love to see in your life?"]);
    await g.page.waitForTimeout(1200);
    await fits(g, "board-empty");
    await g.press("Enter");
    assert.equal(online.painted.length, 0, "an empty box paints nothing");
    online.paints.push({ wait: 1800 });
    await g.say("a white <b>house</b> by the sea");
    assert.deepEqual([await gold(), await tiles(), await g.page.locator("#board .busy").count()], [1, ["a white <b>house</b> by the sea"], 1], "the wish hangs there and pays at once, and typed text is only ever text");
    await g.shot("board-painting");
    await painted(1);
    assert.match(online.painted[0][1], /no text: a white <b>house<\/b> by the sea$/);
    await g.page.waitForTimeout(1500);
    await fits(g, "board-one");
    // he types on while two are being painted
    online.paints.push({ wait: 2500 }, { wait: 300 });
    await g.say("a red car");
    await g.say("a long table with all my friends");
    await fits(g, "board-check");
    await g.skip();
    await g.page.keyboard.type("half a wi");
    await painted(3);
    assert.equal(await g.page.locator("#thought").inputValue(), "half a wi", "a picture that arrives leaves his typing alone");
    await g.press("ArrowDown");
    assert.equal(await g.page.locator("#board [aria-pressed=true]").count(), 0, "so do the arrows");
    await g.page.locator("#thought").fill("");
    assert.deepEqual([await gold(), (await g.d()).jots], [3, "3"]);
    await g.page.waitForTimeout(1500);
    await fits(g, "board-three");
    await g.press("ArrowDown", 2);
    assert.deepEqual([await ask(), await g.page.locator("#board .big span").textContent()], ["a red car", "a red car"], "the one he looks at is big");
    await fits(g, "board-look");
    await g.press("Escape");
    assert.deepEqual([(await g.d()).phase, await g.page.locator("#board [aria-pressed=true]").count()], ["board", 0]);
    await g.press("ArrowDown", 3);
    await g.press("Control+Enter");
    assert.deepEqual([await tiles(), await gold()], [["a long table with all my friends", "a red car"], 3], "taken down, and the dust stays");
    await toast("Taken down");
    // pictures that don't come
    online.paints.push({ fail: "boom" });
    await g.say("a boat");
    await toast("Pick it and try again");
    assert.deepEqual([await gold(), await g.page.locator("#board .no").count()], [4, 1], "the wish hangs there anyway");
    await g.page.waitForTimeout(600);
    await fits(g, "board-missing");
    await g.press("ArrowDown");
    assert.match(await g.page.locator("#help").textContent(), /paint it.*take it down/);
    await g.press("Enter");
    await painted(3);
    await g.press("Escape");
    online.paints.push({ fail: "3030: Input prompt contains NSFW content." });
    await g.say("something odd");
    await toast("Try others");
    online.used(20);
    await g.say("a quiet lake");
    await toast("your 20 pictures for today");
    await g.skip();
    online.used(1);
    online.used(89, "third@example.com");
    await g.say("a warm bath");
    await toast("free pictures are used up");
    online.used(1, "third@example.com");
    online.out = true;
    await g.say("a new bike");
    await toast("signed out");
    online.out = false;
    await g.page.reload();
    await g.ready();
    await painted(3);
    assert.deepEqual([(await g.d()).phase, (await tiles()).length, await g.page.locator("#board .no").count()], ["board", 7, 4], "the board survives a reload, with and without a picture");
    await until("everything is saved", () => words().includes("a new bike"));
    // a tab from before this version: it can't read or write the save, keeps its game, and joins again after a reload
    const old = (route) => route.continue({ headers: { ...route.request().headers(), "x-game": "1" } });
    await g.page.route("**/api/save", old);
    await g.page.reload();
    await g.ready();
    await g.out();
    await g.choose(4);
    await g.press("Enter");
    await g.say("from an old tab");
    await g.page.waitForTimeout(2500);
    assert.ok(!words().includes("from an old tab"), "an old tab does not write into the save");
    const had = words();
    await g.page.unroute("**/api/save", old);
    await g.page.reload();
    await g.ready();
    await until("it joins again", () => words().includes("from an old tab"));
    assert.deepEqual(words(), [...had, "from an old tab"].sort(), "nothing is lost and nothing is there twice");
    assert.equal(online.doc().state.past.filter((p) => p.pic).length, 8, "every wish still knows its picture");
    // starting over
    await g.out();
    await g.choose(9);
    assert.match(await g.page.locator("#games [aria-pressed=true]").textContent(), /7 pictures on your board.*8 pictures in all/);
    await g.press("Enter");
    const dust = await gold();
    await g.press("Control+Enter", 2);
    assert.deepEqual([await tiles(), await gold(), (await g.d()).phase], [[], dust, "board"], "an empty board, and the dust stays");
    await g.shot("board-over");
  },
  // The same by touch
  async boardphone() {
    const g = await open({ net: true, viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true }), tap = async (q) => { await g.page.locator(q).first().tap(); await g.page.waitForTimeout(400); }, type = async (t) => { await g.page.locator("#thought").fill(t); await tap("#leap"); };
    const painted = (n) => g.page.waitForFunction((n) => { const all = [...document.querySelectorAll("#board img")], wait = all.find((i) => !i.complete || !i.naturalWidth); if (wait) wait.scrollIntoView({ block: "nearest", inline: "nearest" }); else document.getElementById("board").scrollTo(0, 0); return all.length === n && !wait; }, n, { timeout: 20000, polling: 200 }); // pictures further down only load when he scrolls there
    const sizes = async (name, all = [[360, 780], [360, 416], [320, 568], [740, 360], [839, 412], [412, 839]]) => { for (const [width, height] of all) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(600); await fits(g, `boardphone-${name}-${width}x${height}`); } };
    await tap("#back");
    await tap("#games [data-n='9']");
    assert.equal((await g.d()).phase, "board");
    await sizes("empty", [[360, 416], [412, 839]]);
    await tap("#leap");
    assert.equal(await g.page.evaluate(() => document.activeElement.id), "thought", "an empty box only asks for words");
    online.paints.push({ wait: 1500 });
    await type("a white house by the sea");
    await fits(g, "boardphone-painting");
    await painted(1);
    for (const t of ["a red car", "a long table with all of my friends and family in the garden"]) await type(t);
    await fits(g, "boardphone-check");
    await tap("#keys [data-do=esc]");
    await type("a calm lake");
    await painted(4);
    await g.page.waitForTimeout(1500);
    await sizes("four");
    await tap("#board button:nth-child(2)");
    assert.equal(await g.page.locator("#card").isVisible(), true, "a tap opens it big");
    await sizes("card");
    await tap("#card .shut");
    assert.deepEqual([await g.page.locator("#card").isVisible(), (await g.d()).phase], [false, "board"]);
    await tap("#board button:nth-child(2)");
    await tap("#card [data-do=did]");
    assert.deepEqual([await g.page.locator("#board button").count(), (await g.d()).gold], [3, "4"], "taken down by touch");
    online.paints.push({ fail: "boom" });
    await type("a boat");
    await g.page.waitForTimeout(500);
    await tap("#board .no");
    await fits(g, "boardphone-missing");
    await tap("#card [data-do=develop]");
    await painted(4);
    await tap("#back");
    assert.equal((await g.d()).phase, "board", "the arrow closes the card first");
    await tap("#bar [data-do=panel]");
    await tap("#tabs [data-side=said]");
    assert.match(await g.page.locator("#said").textContent(), /On your vision board.*a boat/);
    await g.shot("boardphone-menu");
  },
  // Leaving, coming back and starting over in the middle of every game, on a computer
  async switch() {
    const g = await open({ net: true }), names = ["climb", "wheel", "mat", "rich", "nice", "better", "box", "plan", "script", "board", "fall", "pages"];
    const games = "#top [data-do=games]", over = g.page.locator("#over"), gold = async () => +(await g.d()).gold, card = () => g.page.locator("#games [aria-pressed=true]").textContent(), saved = () => g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const go = async (name) => {
      if ((await g.d()).phase !== "home") { await g.page.locator(games).click(); await g.page.waitForTimeout(260); if ((await g.d()).phase === "check") await g.press("Escape"); }
      await g.choose(names.indexOf(name));
      await g.press("Enter");
    };
    const seen = () => g.page.evaluate(() => [...document.querySelectorAll("#words span:not([hidden])")].map((e) => e.textContent));
    assert.deepEqual([await g.page.locator(games).isVisible(), await over.isVisible()], [true, false], "the way to the games is always there, and nothing to start over yet");
    await g.start();
    for (const t of thoughts.slice(0, 5)) await g.say(t);
    assert.equal((await g.d()).phase, "checkin");
    await fits(g, "switch-checkin");
    await g.page.locator(games).click();
    assert.equal((await g.d()).phase, "home", "out of a check-in too");
    assert.match(await card(), /Gratitude streak.*Carry on: 5 statements/);
    await g.page.waitForTimeout(1500);
    await fits(g, "switch-home");
    await go("mat");
    assert.equal((await g.d()).phase, "mat");
    await g.say("find a parking spot");
    await g.page.waitForTimeout(2500);
    await fits(g, "switch-mat");
    assert.deepEqual([(await seen()).filter((t) => thoughts.includes(t)), await g.page.locator("#mo").textContent()], [[], ""], "the climb stays out of the other game");
    assert.deepEqual(await g.page.locator("#said li").allTextContents(), ["On your climb", ...thoughts.slice(0, 5).reverse()]);
    await go("climb");
    assert.deepEqual([(await g.d()).phase, (await g.d()).links, (await g.d()).step], ["checkin", "5", "5"], "back at the same check-in");
    await g.press("ArrowUp", 12);
    await g.press("Enter");
    assert.equal((await g.d()).inside, "true");
    await g.page.waitForTimeout(6000);
    await g.shot("switch-vortex");
    // straight out of a leap
    await g.say(thoughts[5]);
    await go("box");
    await g.page.waitForTimeout(2500);
    await fits(g, "switch-box");
    assert.notEqual((await g.d()).place, "", "the vortex goes with him into every game");
    assert.match(await g.page.locator("#pips").textContent(), /In the vortex\. Each one pays 6 dust/);
    await go("climb");
    assert.deepEqual([(await g.d()).phase, (await g.d()).links, (await g.d()).step, (await g.d()).inside], ["link", "6", "6", "true"], "and back in the vortex");
    for (const n of [1, 2, 3]) { await g.shot(`switch-vortex-again-${n}`); await g.page.waitForTimeout(1200); }
    await over.click();
    assert.equal((await g.d()).phase, "finish", "a climb ends with its summary, in one click");
    await g.page.waitForTimeout(1500);
    await fits(g, "switch-finish");
    await g.press("Escape");
    assert.equal((await g.d()).phase, "link", "he can go on after all");
    await g.press("Control+Enter");
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).links], ["link", "0"], "a new round");
    // every other game: something in it, two clicks, and it is empty
    const fill = {
      wheel: async () => { await g.say("too much to do"); await g.say("a calm day"); await g.say("I have time"); },
      mat: async () => { await g.page.keyboard.type("water the plants"); await g.press("Control+Enter"); await g.say("a new client"); },
      rich: async () => { await g.say("a boat"); await g.say("400"); },
      nice: async () => { await g.say("the sun came out"); await g.say("a free afternoon"); },
      better: async () => { await g.say("my work"); await g.say("I like my team"); },
      box: async () => { await g.say("a piano"); await g.say("a red bike"); },
      plan: async () => { await g.say("lunch"); await g.say("easy"); },
      script: async () => { await g.say("I wake up by the sea."); await g.say("My dog runs ahead."); },
      board: async () => { await g.say("a blue door"); await g.say("a lake"); },
      fall: async () => { await g.say("a quarrel"); await g.page.keyboard.down("Enter"); await g.page.waitForFunction(() => document.body.dataset.phase === "instead", null, { timeout: 60000 }); await g.page.keyboard.up("Enter"); await g.say("my songs"); },
      pages: async () => { await g.say("I slept badly."); await g.say("a calm day"); },
    };
    const left = { wheel: async () => (await g.d()).spokes, mat: () => g.page.locator("#mat li:not(.none)").count(), rich: async () => 1000 - (await g.d()).wallet };
    for (const [name, act] of Object.entries(fill)) {
      const things = async () => +(await (left[name] ?? (async () => (await g.d()).jots))());
      await go(name);
      await act();
      assert.ok(await things() > 0, `${name} has something in it`);
      await g.page.waitForTimeout(1500);
      await fits(g, `switch-${name}-before`);
      const had = await gold();
      await over.click();
      await g.shot(`switch-${name}-ask`);
      assert.ok(await things() > 0 && await over.isVisible(), "one click only asks");
      await over.click();
      await g.page.waitForTimeout(1500);
      await fits(g, `switch-${name}-over`);
      assert.deepEqual([await things(), (await g.d()).game, await gold(), await over.isVisible()], [0, name, had, false], `${name} starts over and keeps the dust`);
    }
    const s = await saved();
    for (const t of ["I have time", "the sun came out", "I like my team", "a piano", "lunch: easy", "My dog runs ahead.", ...thoughts.slice(0, 6)]) assert.ok(s.past.some((c) => c.t === t), `${t} is kept`);
    assert.deepEqual([s.buys.length, s.mat.length], [1, 3], "so is what he bought and handed over");
    // by keyboard: from the choice of games, and from inside
    await go("nice");
    await g.say("a slow evening");
    assert.match(await g.page.locator("#pips").textContent(), /3 today\. In the vortex\. Each one pays 6 dust/, "what he cleared away still counts");
    await g.press("Control+Enter", 2);
    assert.equal((await g.d()).jots, "0", "Ctrl Enter twice does the same");
    await g.say("a quiet train");
    await g.out();
    assert.match(await g.page.locator("#help").textContent(), /start over/);
    await g.press("n");
    assert.deepEqual([(await g.d()).phase, (await g.d()).jots], ["nice", "0"], "and N on the choice of games");
    await g.page.reload();
    await g.ready();
    assert.deepEqual([(await g.d()).phase, (await g.d()).jots], ["nice", "0"], "a cleared game stays clear after a reload");
  },
  // The same on a phone, from the menu
  async switchphone() {
    const g = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });
    const tap = async (q) => { await g.page.locator(q).first().tap(); await g.page.waitForTimeout(400); }, type = async (t) => { await g.page.locator("#thought").fill(t); await tap("#leap"); };
    const menu = "#bar [data-do=panel]", over = "#also [data-do=over]", shut = async () => !(await g.page.evaluate(() => document.body.classList.contains("open")));
    const go = async (n) => { await tap(menu); await tap(`#pick [data-n='${n}']`); assert.ok(await shut(), "the menu closes by itself"); };
    await tap("#s14");
    await tap("#keys [data-do=enter]");
    for (const t of thoughts.slice(0, 3)) await type(t);
    await tap(menu);
    assert.equal(await g.page.locator("#pick button").count(), 12, "the menu opens with all the games");
    assert.match(await g.page.locator("#pick [aria-pressed=true]").textContent(), /Gratitude streak.*Carry on: 3 statements/);
    for (const [width, height] of [[320, 568], [360, 640], [360, 780], [839, 412], [740, 360], [412, 839]]) { await g.page.setViewportSize({ width, height }); await g.page.waitForTimeout(400); await fits(g, `switchphone-menu-${width}x${height}`); }
    await tap("#pick [data-n='2']");
    assert.deepEqual([await shut(), (await g.d()).phase], [true, "mat"], "one tap opens another game");
    await type("a lift to the airport");
    await g.page.waitForTimeout(1500);
    await fits(g, "switchphone-mat");
    await go(1);
    await type("too much noise");
    assert.equal((await g.d()).phase, "want");
    await go(6);
    await type("a puppy");
    await go(0);
    assert.deepEqual([(await g.d()).phase, (await g.d()).links, (await g.d()).step], ["link", "3", "3"], "the climb goes on");
    await g.page.waitForTimeout(1500);
    await fits(g, "switchphone-climb");
    for (const t of thoughts.slice(3, 5)) await type(t);
    assert.equal((await g.d()).phase, "checkin");
    await fits(g, "switchphone-checkin");
    await go(1);
    assert.equal((await g.d()).phase, "want", "the wheel waits at its question, and he can leave a check-in");
    await tap(menu);
    await tap(over);
    assert.deepEqual([await shut(), await g.page.locator(over).innerText(), (await g.d()).phase], [false, "Tap again to start over", "want"], "one tap only asks");
    await fits(g, "switchphone-ask");
    await tap(over);
    assert.deepEqual([await shut(), (await g.d()).phase], [true, "no"], "the second one gives a fresh wheel");
    await g.shot("switchphone-over");
    await go(6);
    await tap("#bar [data-do=over]");
    await fits(g, "switchphone-box-ask");
    await tap("#bar [data-do=over]");
    assert.deepEqual([(await g.d()).phase, (await g.d()).jots], ["box", "0"], "the small arrow at the top does the same");
    await go(0);
    assert.equal((await g.d()).phase, "checkin");
    await tap(menu);
    await tap(over);
    assert.deepEqual([await shut(), (await g.d()).phase], [true, "finish"], "a climb ends with its summary");
    await fits(g, "switchphone-finish");
    await tap("#keys [data-do=esc]");
    assert.equal((await g.d()).phase, "checkin", "Keep going leads back to the check-in");
    await tap("#back");
    assert.equal((await g.d()).phase, "home");
    await tap(menu);
    await tap("#also [data-do=shop]");
    assert.deepEqual([await shut(), (await g.d()).phase], [true, "shop"], "the wardrobe is in the menu too");
  },
  // Dictation with the test browser's own beeping microphone, the real server code and a stand-in for Cohere
  async hear() {
    await online.hears();
    const context = await browser.newContext({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true, permissions: ["microphone"] }), page = await context.newPage();
    page.on("console", (m) => m.type() === "info" && console.log("the page says", m.text()));
    page.on("pageerror", (e) => problems.push(String(e)));
    await page.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
    await page.addInitScript((k) => { const day = new Date().toLocaleDateString("sv"); if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ phase: "mat", wheels: [], chain: [], gold: 0, day, played: day, days: 1, felt: [{ level: 14, g: "", day }] })); localStorage.setItem("climb-moved", "1");
      const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.lines = []; navigator.mediaDevices.getUserMedia = async (o) => { if (window.refuse) throw new DOMException("no", "NotAllowedError"); const s = await get(o); window.lines.push(...s.getTracks()); return s; }; }, key);
    await page.goto(url);
    await page.waitForFunction(() => document.body?.dataset.ready === "true");
    const g = { page, shot: (name) => page.screenshot({ path: `shots/${name}.png` }) };
    const tap = async (q) => { await page.locator(q).tap(); await page.waitForTimeout(300); };
    const box = () => page.locator("#thought").inputValue(), hint = () => page.locator("#thought").getAttribute("placeholder"), log = () => page.evaluate(() => window.deck.log.at(-1)), toast = () => page.locator("#toast").textContent();
    const quiet = () => page.evaluate(() => window.lines.every((t) => t.readyState === "ended"));
    const back = () => page.waitForFunction(() => document.getElementById("mic").getAttribute("aria-label") === "Dictate", null, { timeout: 15000 });
    await tap("#mat section:first-child h2 button"); // the first tap starts the music
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
    await fits(g, "hear-ready");
    await tap("#mic");
    await page.waitForTimeout(900);
    assert.deepEqual([await hint(), await log()], ["Listening...", "pause"], "the music waits while he speaks");
    await fits(g, "hear-listening");
    online.words = "  Find a great dentist close to home. ";
    await tap("#mic");
    await back();
    assert.deepEqual([await box(), await log(), await quiet()], ["Find a great dentist close to home", "play", true], "his words are in the box, the music goes on, the microphone is off");
    assert.equal(await page.evaluate(() => document.body.dataset.handed), "0", "nothing is sent until he taps");
    const got = online.sound;
    assert.deepEqual([got.subarray(0, 4).toString(), got.readUInt32LE(24), got.readUInt16LE(22), got.readUInt32LE(40) === got.length - 44 && got.length > 20000], ["RIFF", 16000, 1, true], "a 16 kHz recording with one channel");
    await page.waitForTimeout(400);
    await fits(g, "hear-written");
    await tap("#leap");
    assert.equal(await page.evaluate(() => document.body.dataset.handed), "1");
    const speak = async () => { await tap("#mic"); await page.waitForTimeout(700); await tap("#mic"); await back(); };
    online.words = "word ".repeat(40);
    await speak();
    assert.ok((await box()).length <= 90 && (await box()).endsWith("word"), "a long one is cut between words");
    await page.locator("#thought").fill("");
    for (const [status, says] of [[401, /isn't working/], [429, /Too many/], [500, /isn't working/]]) {
      online.cohere = status;
      await speak();
      assert.match(await toast(), says, `Cohere says ${status}`);
      assert.deepEqual([await box(), await quiet()], ["", true]);
    }
    online.cohere = 200;
    online.words = "";
    await speak();
    assert.match(await toast(), /didn't hear anything/);
    online.out = true;
    await speak();
    assert.match(await toast(), /signed out/);
    online.out = false;
    online.words = "too late";
    await tap("#mic");
    await page.waitForTimeout(500);
    await tap("#back");
    await page.waitForTimeout(1000);
    await tap("#keys [data-do=esc]");
    assert.deepEqual([await page.evaluate(() => document.body.dataset.phase), await box(), await quiet(), await log()], ["home", "", true, "play"], "leaving stops the microphone and throws the words away");
    await tap("#games [data-n='2']");
    await tap("#mic");
    await page.waitForTimeout(500);
    await tap("#bar [data-do=panel]");
    assert.equal(await quiet(), true, "so does the menu");
    await tap("#tabs [data-do=panel]");
    await tap("#mic");
    await page.waitForTimeout(500);
    await tap("#mat section:first-child h2 button");
    assert.equal(await quiet(), true, "and the full list");
    await tap("#sheet .shut");
    await page.evaluate(() => { window.refuse = true; });
    await tap("#mic");
    assert.match(await toast(), /Allow the microphone/);
    await fits(g, "hear-refused");
    await context.close();
  },
  async save() {
    const old = "https://yeoux.net/wireframes/865ae042-climb.html", moved = readFileSync("prototype/climb.html", "utf8").replaceAll("https://gratitude-booster.pages.dev/", url);
    const day = new Date().toLocaleDateString("sv");
    await online.refuses();
    await online.moved();
    // From whatever screen he is on into the climb, one statement, and out again
    const write = async (page, t) => {
      const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(260); };
      for (let i = 0; i < 4; i++) { const p = await page.evaluate(() => document.body.dataset.phase); if (p === "link") break; if (p === "title") await press("ArrowDown"); await press(p === "finish" ? "Escape" : "Enter"); }
      await page.keyboard.type(t);
      await press("Enter");
      await press("Escape");
    };
    // The same from the choice of games into Wouldn't it be nice, where every wish pays
    const wish = async (page, t) => {
      const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(260); }, turn = async (k, game) => { for (let i = 0; i < 14 && (await page.evaluate(() => document.body.dataset.game)) !== game; i++) await press(k); };
      const phase = () => page.evaluate(() => document.body.dataset.phase);
      await turn("ArrowRight", "nice");
      for (let i = 0; i < 3 && (await phase()) !== "nice"; i++) { if ((await phase()) === "title") await press("ArrowDown"); await press("Enter"); } // a new day asks first how he feels
      await page.keyboard.type(t);
      await press("Enter");
      for (let i = 0; i < 4 && (await phase()) !== "home"; i++) await press("Escape");
      await turn("ArrowLeft", "climb");
    };
    // A device: its own browser, with or without progress on the old page
    const device = async (before) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
      page.on("pageerror", (e) => problems.push(String(e)));
      await page.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
      await page.route(old + "*", (r) => r.fulfill({ contentType: "text/html", body: moved }));
      if (before) await page.addInitScript(([k, s]) => { if (location.host === "yeoux.net" && !localStorage.getItem(k)) { localStorage.setItem(k, s); localStorage.setItem("climb-quiet", "1"); } }, [key, JSON.stringify(before)]);
      const ready = () => page.waitForFunction(() => document.body?.dataset.ready === "true" && !location.hash, null, { timeout: 60000 });
      await page.goto(url);
      await ready();
      const press = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(260); } };
      const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
      return { page, ready, press, state, say: (t) => write(page, t), wish: (t) => wish(page, t), back: () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))), reload: async () => { await page.reload(); await ready(); } };
    };
    const until = async (what, test) => { for (let i = 0; i < 60; i++) { if (await test()) return; await new Promise((r) => setTimeout(r, 250)); } assert.fail(`never happened: ${what}`); };
    const words = (s) => [...s.past, ...s.chain].map((c) => c.t).sort();
    const start = { phase: "finish", wheels: [], chain: [{ t: "old one", level: 14, held: true, deep: 0, paid: 10 }], past: [{ t: "older", level: 14, day: "2026-01-01" }], gold: 25000, day, played: day, days: 3, owned: ["scarf"], wear: {}, sel: 14, level: 14, start: 14, starts: [14], trail: [{ level: 14, at: 0 }] };

    const pc = await device(start);
    assert.deepEqual([(await pc.state()).gold, words(await pc.state())], [25000, ["old one", "older"]], "the dust and statements from the old page came along");
    const shown = (page) => page.evaluate(() => [document.body.dataset.gold, document.getElementById("gold").textContent]);
    assert.deepEqual(await shown(pc.page), ["250", "250"], "25,000 of the old dust are 250 now");
    assert.equal(await pc.page.evaluate(() => localStorage.getItem("climb-quiet")), "1", "so did his sound choice");
    await until("the first save", () => online.doc()?.state.gold === 25000);
    await pc.reload();
    assert.equal((await pc.state()).gold, 25000, "a reload counts nothing twice");
    assert.deepEqual(await shown(pc.page), ["250", "250"], "and divides nothing twice");
    await pc.page.goto(url + "#save=" + encodeURIComponent(JSON.stringify({ id: "x", word: "guess", state: { ...start, gold: 1e6 } })));
    await pc.reload();
    assert.equal((await pc.state()).gold, 25000, "a link from someone else changes nothing");

    const mobile = await device(null);
    assert.deepEqual([(await mobile.state()).gold, (await mobile.state()).owned], [25000, ["scarf"]], "another device has the same dust and outfits");
    assert.deepEqual(await shown(mobile.page), ["250", "250"], "and shows the same");
    await mobile.press("Enter", "Enter");
    await mobile.say("from the phone");
    await until("the phone's save", () => words(online.doc().state).includes("from the phone"));
    await pc.press("Enter", "Enter");
    await pc.say("from the computer");
    await until("both together", () => ["from the phone", "from the computer"].every((t) => words(online.doc().state).includes(t)));
    const all = online.doc().state;
    assert.equal(all.gold, 25200, "each pays one, whichever device it came from");
    await mobile.back();
    await until("the phone catches up", async () => words(await mobile.state()).includes("from the computer"));
    assert.deepEqual(words(await mobile.state()), words(all), "both devices show every statement");

    online.lose = true;
    await pc.wish("the answer got lost");
    await until("it arrived", () => words(online.doc().state).includes("the answer got lost"));
    online.lose = false;
    await pc.page.waitForTimeout(500);
    await pc.wish("next one");
    await until("the next save", () => words(online.doc().state).includes("next one"));
    assert.equal(online.doc().state.gold, all.gold + 200, "a lost answer is not counted twice");

    // the same browser, open twice
    const tab = await pc.page.context().newPage();
    tab.on("pageerror", (e) => problems.push(String(e)));
    await tab.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
    await tab.goto(url);
    await tab.waitForFunction(() => document.body?.dataset.ready === "true");
    const before = online.doc().state.gold;
    await pc.wish("first tab");
    await until("the first tab's save", () => words(online.doc().state).includes("first tab"));
    await wish(tab, "second");
    await until("the second tab's save", () => words(online.doc().state).includes("second"));
    assert.ok(words(online.doc().state).includes("first tab"), "a second tab wipes nothing");
    assert.equal(online.doc().state.gold, before + 200, "both tabs are paid once");
    await tab.close();
    await pc.reload();

    online.out = true;
    await pc.wish("while signed out");
    await pc.page.waitForFunction(() => /signed out/.test(document.getElementById("toast").textContent), null, { timeout: 20000 });
    await pc.page.screenshot({ path: "shots/save-signed-out.png" });
    online.out = false;
    await pc.reload();
    await until("it is saved after signing in", () => words(online.doc().state).includes("while signed out"));
    const phase = () => pc.page.evaluate(() => document.body.dataset.phase);
    for (let i = 0; i < 8 && (await phase()) !== "home"; i++) await pc.press({ link: "Escape", title: "Escape", checkin: "Escape", nice: "Escape", check: "Escape" }[await phase()] ?? "Enter");
    for (let i = 0; i < 14 && !/Settings/.test(await pc.page.locator("#games [aria-pressed=true]").textContent()); i++) await pc.press("ArrowLeft");
    await pc.press("Enter");
    assert.match(await pc.page.locator("#help").textContent(), /Saved online for player@example.com/);
    await pc.page.screenshot({ path: "shots/save-settings.png" });

    // someone he let in, on a computer of their own: an empty game, and never sent to the old page, which they can't open
    const his = words(online.doc().state), guest = "guest@example.com", asked = (d) => d.page.evaluate(() => localStorage.getItem("climb-asks"));
    online.guest = true;
    const other = await device(null);
    assert.deepEqual([words(await other.state()), (await other.state()).gold, await asked(other), new URL(other.page.url()).host], [[], 0, null, "localhost:8123"], "a new player starts with an empty game");
    await other.wish("hello from the guest");
    await until("the guest's save", () => online.doc(guest) && words(online.doc(guest).state).includes("hello from the guest"));
    // and on his computer, in his browser
    await pc.reload();
    assert.deepEqual(words(await pc.state()), ["hello from the guest"], "the guest sees only their own game");
    await pc.wish("the guest again");
    await until("the guest's second save", () => words(online.doc(guest).state).includes("the guest again"));
    // he signs in again while the guest's game is still open in the tab
    online.guest = false;
    await pc.wish("a moment too late");
    await until("his own game is back", async () => words(await pc.state()).join() === his.join());
    await pc.page.waitForTimeout(1500);
    assert.deepEqual(words(online.doc().state), his, "nothing of the guest is in his account");
    online.guest = true;
    await pc.reload();
    await until("the guest's last words", () => words(online.doc(guest).state).includes("a moment too late"));
    assert.deepEqual(words(online.doc(guest).state), ["a moment too late", "hello from the guest", "the guest again"]);
    assert.deepEqual(words(online.doc().state), his, "and his is as it was");
    online.guest = false;
  },
  // His own playlist or video, by keyboard and by touch, with the stand-in player
  async tunes() {
    const g = await open(), log = () => g.page.evaluate(() => window.deck?.log ?? null), said = () => g.page.locator("#tuned").textContent(), up = () => g.page.locator("#tunes").isVisible(), kept = () => g.page.evaluate(() => localStorage.getItem("climb-list")), row = () => g.page.locator("#games [aria-pressed=true]").textContent();
    const link = async (t) => { await g.page.locator("#link").fill(t); await g.press("Enter"); await g.page.waitForTimeout(150); };
    for (const k of ["Escape", "ArrowLeft", "Enter", "ArrowRight"]) await g.press(k);
    assert.match(await row(), /Your own music.*Paste a YouTube link/);
    await fits(g, "tunes-settings");
    await g.press("Enter");
    assert.ok(await up());
    assert.equal(await g.page.evaluate(() => document.activeElement.id), "link", "he can paste right away");
    assert.equal(await g.page.locator("#stock").isVisible(), false, "nothing to go back to yet");
    await fits(g, "tunes-empty");
    await g.press("Enter");
    assert.deepEqual([await said(), await up()], ["", true], "an empty box does nothing");
    for (const t of ["hello", "https://example.com/watch?v=jNQXAC9IVRw", "https://www.youtube.com/", "https://www.youtube.com/playlist?list=WL"]) { await link(t); assert.match(await said(), /isn't a YouTube playlist or video/, t); }
    await fits(g, "tunes-wrong");
    await link("https://www.youtube.com/playlist?list=PLprivate00000");
    assert.match(await said(), /won't play that one here/);
    assert.deepEqual([(await log()).at(-1), await kept(), await up()], ["load PLY6_a7ky7pKU from 0", null, true], "a private list is told at once, and the game's music goes on");
    await fits(g, "tunes-private");
    await link("Listen to this: https://music.youtube.com/playlist?list=PLmine_0123456789&si=T07g");
    assert.deepEqual([(await log()).at(-1), await kept(), await up()], ["load PLmine_0123456789 from 0", "l:PLmine_0123456789", false], "his playlist plays, also from a shared text");
    assert.match(await g.page.locator("#toast").textContent(), /Your playlist plays now/);
    assert.match(await row(), /Your playlist/);
    await g.press("Escape");
    await g.press("ArrowRight", 1);
    await g.press("Enter");
    await g.press("ArrowRight");
    assert.equal((await log()).at(-1), "next", "the arrow skips in his playlist too");
    await g.page.reload();
    await g.ready();
    await g.press("Escape");
    assert.equal(await log(), null);
    await g.press("ArrowLeft");
    assert.deepEqual(await log(), ["volume 35", "load PLmine_0123456789 from 1"], "after a reload his playlist goes on at the same song");
    // every kind of link
    const go = async () => { for (let i = 0; i < 3 && (await g.d()).phase !== "home"; i++) await g.press("Escape"); for (let i = 0; i < 14 && !/Settings/.test(await row()); i++) await g.press("ArrowLeft"); await g.press("Enter"); for (let i = 0; i < 6 && !/Your own music/.test(await row()); i++) await g.press("ArrowRight"); };
    await go();
    for (const [t, want] of [
      ["https://www.youtube.com/watch?v=jNQXAC9IVRw", "video jNQXAC9IVRw"], ["youtu.be/jNQXAC9IVRw?si=x", "video jNQXAC9IVRw"], ["https://www.youtube.com/shorts/jNQXAC9IVRw", "video jNQXAC9IVRw"], ["https://m.youtube.com/live/jNQXAC9IVRw?t=3", "video jNQXAC9IVRw"],
      ["https://www.youtube.com/watch?v=jNQXAC9IVRw&list=RDjNQXAC9IVRw&start_radio=1", "video jNQXAC9IVRw"], ["https://www.youtube.com/watch?v=jNQXAC9IVRw&list=WL&index=2", "video jNQXAC9IVRw"],
      ["https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PLother_123456789", "load PLother_123456789 from 0"], ["https://music.youtube.com/playlist?list=OLAK5uy_abcdefghijk", "load OLAK5uy_abcdefghijk from 0"], ["https://youtu.be/jNQXAC9IVRw", "video jNQXAC9IVRw"],
    ]) { await g.press("Enter"); await link(t); assert.deepEqual([(await log()).at(-1), await up()], [want, false], t); }
    assert.match(await row(), /Your video/);
    // closing the window while a link is still being tried, with the music off before
    await g.press("Tab");
    assert.equal((await log()).at(-1), "pause");
    await g.page.evaluate(() => { window.slow = 1500; });
    await g.press("Enter");
    await link("https://youtu.be/privateabcd");
    assert.match(await said(), /One moment/);
    await g.press("Escape");
    assert.deepEqual([await up(), (await g.d()).phase], [false, "settings"], "Esc only closes the window");
    await g.page.waitForTimeout(1800);
    assert.match(await g.page.locator("#toast").textContent(), /won't play that one here/);
    assert.deepEqual([(await log()).at(-1), await kept()], ["video jNQXAC9IVRw", "v:jNQXAC9IVRw"], "what played before goes on");
    // back to the game's music while a link is still being tried: the first try is forgotten, also when its 20 seconds are over
    await g.press("Enter");
    await link("https://www.youtube.com/playlist?list=PLsilent000000");
    await g.page.locator("#stock").click();
    await g.page.waitForTimeout(300);
    assert.deepEqual([(await log()).at(-1), await kept(), await up()], ["load PLY6_a7ky7pKU from 0", "", false]);
    await g.press("Enter");
    await link("https://youtu.be/jNQXAC9IVRw");
    await g.page.waitForTimeout(20500);
    assert.deepEqual([(await log()).at(-1), await kept()], ["video jNQXAC9IVRw", "v:jNQXAC9IVRw"]);
    // nothing answers at all
    await g.press("Enter");
    await link("https://www.youtube.com/playlist?list=PLsilent000000");
    await g.page.waitForFunction(() => /won't play/.test(document.getElementById("tuned").textContent), null, { timeout: 25000 });
    assert.equal(await kept(), "v:jNQXAC9IVRw");
    await g.page.locator("#stock").click();
    await g.page.waitForTimeout(400);
    assert.deepEqual([(await log()).at(-1), await kept(), await up()], ["load PLY6_a7ky7pKU from 0", "", false], "one click brings the game's music back");
    assert.match(await row(), /Paste a YouTube link/);
    // his own stopped working since last time
    await g.page.evaluate(() => localStorage.setItem("climb-list", "v:privateabcd"));
    await g.page.reload();
    await g.ready();
    await g.press("ArrowRight");
    await g.page.waitForTimeout(500);
    assert.deepEqual([await log(), await kept()], [["volume 35", "video privateabcd", "load PLY6_a7ky7pKU from 0"], "v:privateabcd"], "then the game's music plays and his link is kept");
    // by touch, on every screen size
    const t = await open({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true }), tap = async (s) => { await t.page.locator(s).tap(); await t.page.waitForTimeout(350); };
    await tap("#bar [data-do=panel]");
    await tap("#tabs [data-side=more]");
    await fits(t, "tunes-phone-menu");
    for (const [width, height] of [[320, 568], [360, 416], [839, 412], [412, 839]]) {
      await t.page.setViewportSize({ width, height });
      await tap("#switches [data-do=tunes]");
      await tap("#tune");
      await t.page.locator("#link").fill("not a link");
      await tap("#tune");
      await fits(t, `tunes-phone-${width}x${height}`);
      await tap("#tunes .out");
      assert.equal(await t.page.locator("#tunes").isVisible(), false);
    }
    await tap("#switches [data-do=tunes]");
    await t.page.locator("#link").fill("https://youtube.com/playlist?list=PLphone_123456789&si=a");
    await tap("#tune");
    assert.equal(await t.page.evaluate(() => window.deck.log.at(-1)), "load PLphone_123456789 from 0");
    await tap("#switches [data-do=tunes]");
    await fits(t, "tunes-phone-back");
  },
  async youtube() {
    const g = await open({ youtube: true });
    await g.press("ArrowDown");
    await g.press("Enter");
    await g.page.waitForSelector("#deck iframe", { timeout: 20000 });
    await g.page.waitForTimeout(12000);
    await g.page.keyboard.type("typing still works");
    assert.equal(await g.page.locator("#thought").inputValue(), "typing still works", "the player does not take the keyboard");
    await g.shot("youtube");
    const text = await g.page.frameLocator("#deck iframe").locator("body").innerText().catch((e) => String(e));
    console.log("player says:", text.replace(/\s+/g, " ").slice(0, 300));
    // his own video in the real player. What YouTube answers a test machine proves nothing, so it is only written down
    await g.page.locator("#thought").fill("");
    for (const k of ["Escape", "ArrowLeft", "Enter", "ArrowRight", "Enter"]) await g.press(k);
    await g.page.keyboard.type("https://youtu.be/jNQXAC9IVRw?si=abc");
    await g.press("Enter");
    await g.page.waitForTimeout(22000);
    console.log("his own video:", await g.page.evaluate(() => JSON.stringify([document.getElementById("tunes").open, document.getElementById("tuned").textContent, document.getElementById("toast").textContent, localStorage.getItem("climb-list")])));
    await g.shot("youtube-own");
    problems.length = 0;
  },
  async wheel() {
    const g = await open();
    const said = ["some days are calm", "I have managed worse", "money comes and goes", "last spring it worked out", "I know who to ask", "my brother helps", "I plan better now", "it is moving", "it could be fun", "a free weekend", "it feels lighter", "I can do this"];
    const saved = () => g.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    await g.press("Escape");
    assert.equal((await g.d()).phase, "home", "Esc on the first screen shows both games");
    await g.shot("wheel-games");
    await g.press("ArrowRight");
    await g.page.waitForTimeout(1500);
    await g.shot("wheel-games-2");
    await g.press("Enter");
    await g.shot("wheel-no");
    await g.say("I don't want to worry about money");
    assert.equal((await g.d()).phase, "want", "how he feels is known already");
    await g.say("I want to feel safe and free");
    assert.deepEqual([(await g.d()).phase, (await g.d()).gold], ["spoke", "0"], "setting up the wheel is guidance, not a statement");
    await g.page.waitForTimeout(1200);
    await g.shot("wheel-empty");
    await g.say(said[0]);
    assert.deepEqual([(await g.d()).spokes, (await g.d()).gold], ["1", "1"]);
    for (const n of [1, 2, 3]) { await g.shot(`wheel-hop-${n}`); await g.page.waitForTimeout(200); }
    await g.press("ArrowDown");
    for (const n of [1, 2, 3, 4]) { await g.shot(`wheel-fall-${n}`); await g.page.waitForTimeout(250); }
    assert.equal((await g.d()).spokes, "0", "a statement that does not stick comes off");
    await g.say(said[0]);
    assert.equal((await g.d()).gold, "1", "the same spot pays once");
    for (const t of said.slice(1, 5)) await g.say(t);
    await g.page.reload();
    await g.ready();
    assert.deepEqual([(await g.d()).phase, (await g.d()).spokes], ["spoke", "5"], "a reload keeps the wheel");
    await g.page.waitForTimeout(2500);
    await g.shot("wheel-five");
    await g.page.keyboard.type("half a thought");
    await g.out();
    assert.match(await g.page.locator("#games").textContent(), /Carry on: 5 of 12/);
    await g.choose(0);
    await g.press("Enter");
    await g.press("Enter");
    assert.equal(await g.page.locator("#thought").inputValue(), "", "half a thought does not follow him into the other game");
    await g.say(thoughts[0]);
    assert.deepEqual([(await g.d()).phase, (await g.d()).links], ["link", "1"], "the other game in between");
    await g.press("Escape");
    await g.choose(1);
    await g.press("Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).spokes], ["spoke", "5"], "back on the same wheel");
    for (const t of said.slice(5, 11)) await g.say(t);
    await g.page.waitForTimeout(2500);
    await g.shot("wheel-eleven");
    await g.say(said[11]);
    assert.equal((await g.d()).phase, "after", "a full wheel asks how it feels now");
    await g.shot("wheel-after-first");
    await g.press("Enter", 2);
    assert.deepEqual([(await g.d()).phase, await g.page.locator("#scale [aria-selected=true]").count()], ["after", 0], "Enter alone never picks a feeling");
    await g.press("ArrowUp");
    assert.equal(await g.page.locator("#scale [aria-selected=true]").getAttribute("id"), "s14", "the first arrow shows where he is");
    await g.press("ArrowUp", 6);
    await g.page.waitForTimeout(1500);
    await g.shot("wheel-after");
    const before = Number((await g.d()).gold);
    await g.press("Enter");
    for (const n of [1, 2, 3, 4]) { await g.shot(`wheel-lands-${n}`); await g.page.waitForTimeout(400); }
    await g.page.waitForTimeout(4000);
    await g.shot("wheel-stacked");
    assert.deepEqual([(await g.d()).wheels, Number((await g.d()).gold) - before], ["1", 5]);
    assert.equal(await g.page.locator("#said li:not(.head)").count(), 13, "all statements are kept, from both games");
    await g.page.waitForFunction(() => document.getElementById("gold").textContent === document.body.dataset.gold, null, { timeout: 30000 });
    await g.press("Enter");
    assert.equal((await g.d()).phase, "no", "straight on to the next wheel");
    await g.press("Escape");
    assert.equal(await g.page.locator("#help").textContent().then((t) => t.includes("start over")), false, "nothing to start over yet");
    await g.press("Enter");
    await g.say("my back hurts");
    await g.say("to feel at ease");
    await g.say("my shoulders are warm");
    await g.out();
    assert.match(await g.page.locator("#help").textContent(), /carry on.*start over/, "he can choose");
    await g.shot("wheel-again");
    const dust = (await g.d()).gold;
    await g.press("n");
    assert.deepEqual([(await g.d()).phase, (await g.d()).spokes, (await g.d()).gold, (await g.d()).wheels, await g.page.locator("#thought").inputValue()], ["no", "0", dust, "1", ""], "a fresh wheel, nothing lost");
    assert.ok((await saved()).past.some((c) => c.t === "my shoulders are warm" && c.want === "to feel at ease"), "the statement stays in his list");
    // starting over from inside the wheel, by keyboard and by mouse
    const over = g.page.locator("#over");
    assert.equal(await over.isVisible(), false, "nothing to start over on an empty wheel");
    await g.say("my inbox is full");
    assert.ok(await over.isVisible(), "the button is there from the first answer on");
    await g.shot("wheel-over-want");
    await g.say("to feel on top of it");
    await g.say("one mail at a time");
    await g.page.waitForTimeout(1500);
    await g.page.keyboard.type("half");
    await g.press("Control+Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).spokes], ["spoke", "2"], "with words in the box they are sent, as ever");
    await g.press("Control+Enter");
    assert.deepEqual([(await g.d()).phase, (await g.d()).spokes], ["spoke", "2"], "one press only asks");
    await g.shot("wheel-over-ask");
    const kept = (await g.d()).gold;
    await g.press("Control+Enter");
    await g.shot("wheel-over-done");
    assert.deepEqual([(await g.d()).phase, (await g.d()).spokes, (await g.d()).gold], ["no", "0", kept], "the second press gives a fresh wheel");
    assert.ok((await saved()).past.some((c) => c.t === "one mail at a time"), "and keeps the statements");
    await g.say("too many meetings");
    await over.click();
    assert.equal((await g.d()).phase, "want", "one click only asks");
    await g.page.waitForTimeout(4300);
    await over.click();
    assert.equal((await g.d()).phase, "want", "a late second click asks again");
    await over.click();
    assert.equal((await g.d()).phase, "no", "two clicks start over");
    await g.say("too many calls");
    await over.click();
    await g.press("ArrowDown");
    await over.click();
    assert.equal((await g.d()).phase, "want", "doing something else in between takes the question back");
    await g.press("Tab", 2);
    await over.click();
    assert.equal((await g.d()).phase, "want", "even switching the music");
    const s = await saved();
    await g.seed({ ...s, phase: "stacked", w: null, wheels: Array.from({ length: 9 }, (_, i) => ({ no: "a", want: "to enjoy my work", from: 14, to: 1 + i * 2, day: i < 6 ? "2026-01-01" : s.day })) });
    await g.shot("wheel-tower");
    assert.match(await g.page.locator("#ask").textContent(), /\. 3 wheels today$/, "the game only counts today's wheels");
    await g.press("Escape");
    assert.match(await g.page.locator("#games [data-n='1']").textContent(), /3 wheels today, 9 in all/, "his card counts them all");
    const yesterday = await g.page.evaluate(() => new Date(Date.now() - 864e5).toLocaleDateString("sv"));
    await g.seed({ ...(await saved()), day: yesterday, wheels: Array.from({ length: 9 }, () => ({ no: "a", want: "b", from: 14, to: 5, day: yesterday })) });
    assert.match(await g.page.locator("#games [data-n='1']").textContent(), /No wheel yet today, 9 in all/, "a new day starts a new tower and forgets none");
    await g.choose(1);
    await g.press("Enter");
    await g.start();
    await g.page.waitForTimeout(1500);
    await g.shot("wheel-new-day");
  },
  async wheelphone() {
    const g = await open({ viewport: { width: 412, height: 839 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const tap = async (what) => { await g.page.locator(what).tap(); await g.page.waitForTimeout(450); };
    const typing = () => g.page.evaluate(() => document.activeElement.id === "thought");
    const say = async (t) => { await g.page.keyboard.type(t); await tap("#leap"); };
    await tap("#back");
    await fits(g, "wheelphone-games");
    const wardrobe = async (from) => { await tap("#bar [data-do=shop]"); assert.equal((await g.d()).phase, "shop", `the wardrobe opens from ${from}`); await tap("#keys [data-do=esc]"); assert.equal((await g.d()).phase, from); };
    await wardrobe("home");
    await tap("#games [data-n='1']");
    assert.ok((await g.d()).phase === "no" && await typing(), "one tap starts the wheel and opens the keyboard");
    await fits(g, "wheelphone-no");
    await say("I don't want to be late");
    await fits(g, "wheelphone-want");
    await wardrobe("want");
    await g.page.locator("#thought").tap();
    await g.page.setViewportSize({ width: 412, height: 480 });
    await say("I want an easy morning");
    for (let i = 1; i <= 4; i++) { await say(`true thing number ${i}`); assert.ok(await typing(), "the keyboard stays open"); }
    await g.page.waitForTimeout(1200);
    await fits(g, "wheelphone-keyboard");
    assert.ok(await g.page.locator("#keys [data-do=down]").isVisible(), "taking one back works with the keyboard open");
    await g.page.setViewportSize({ width: 412, height: 839 });
    await g.page.waitForTimeout(700);
    await fits(g, "wheelphone-spoke");
    await tap("#keys [data-do=down]");
    assert.equal((await g.d()).spokes, "3", "one can be taken back by touch");
    await g.back();
    await fits(g, "wheelphone-again");
    assert.match(await g.page.locator("#games").textContent(), /Carry on: 3 of 12/, "the wheel waits");
    await tap("#games [data-n='1']");
    for (let i = 4; i <= 12; i++) await say(`true thing number ${i}`);
    await fits(g, "wheelphone-after");
    assert.equal(await g.page.locator("#keys [data-do=enter]").count(), 0, "nothing to confirm before he picks");
    await wardrobe("after");
    await g.page.locator("#s10").tap();
    await tap("#keys [data-do=enter]");
    await g.page.waitForTimeout(4000);
    await fits(g, "wheelphone-stacked");
    assert.equal((await g.d()).wheels, "1");
    for (const [width, height] of [[320, 568], [839, 412]]) { await g.page.setViewportSize({ width, height }); await tap("#back"); await g.page.waitForTimeout(500); await fits(g, `wheelphone-games-${width}`); await tap("#games [data-n='1']"); await fits(g, `wheelphone-no-${width}`); await g.page.keyboard.press("Escape"); await tap("#games [data-n='0']"); }
    // starting over by touch, on the smallest phone with a full purse
    const w = { no: "I am always late", from: 14, want: "an easy morning", spokes: [{ t: "I know the way", paid: 10 }], peak: 1 };
    for (const [width, height] of [[320, 568], [360, 416], [412, 839]]) {
      await g.page.setViewportSize({ width, height });
      await g.seed({ phase: "spoke", sel: 14, gold: 1234500, past: [], chain: [], w });
      await fits(g, `wheelphone-over-${width}`);
      await tap("#bar [data-do=over]");
      assert.equal((await g.d()).spokes, "1", "one tap only asks");
      await fits(g, `wheelphone-over-ask-${width}`);
      await tap("#bar [data-do=over]");
      assert.deepEqual([(await g.d()).phase, (await g.d()).gold, await g.page.locator("#bar [data-do=over]").isVisible()], ["no", "12345", false], "two taps give a fresh wheel");
    }
  },
  async phone() {
    const g = await open({ viewport: { width: 412, height: 839 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const tap = async (what) => { await g.page.locator(what).tap(); await g.page.waitForTimeout(450); };
    const typing = () => g.page.evaluate(() => document.activeElement.id === "thought");
    const row = async (level) => { await g.page.locator(`#s${level}`).tap(); await g.page.waitForTimeout(400); };
    await g.page.waitForTimeout(1500);
    await fits(g, "phone-start");
    const asked = () => g.page.locator("#ask").textContent(), feeling = await asked();
    await tap("#bar [data-do=panel]");
    await tap("#tabs [data-side=feel]");
    await row(3);
    assert.equal(await asked(), feeling, "looking at the feelings changes nothing");
    for (let i = 0; i < 12; i++) {
      await g.page.keyboard.press("Tab");
      assert.ok(await g.page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest("#panel,#map")), "Tab stays inside the menu");
    }
    await g.page.keyboard.press("Escape");
    await g.page.waitForTimeout(400);
    assert.deepEqual([await g.page.evaluate(() => document.body.classList.contains("open")), (await g.d()).phase], [false, "title"], "Escape closes the menu and leaves the game alone");
    await row(12);
    await tap("#keys [data-do=down]");
    await tap("#keys [data-do=up]");
    await tap("#keys [data-do=enter]");
    assert.deepEqual([(await g.d()).phase, (await g.d()).level], ["link", "12"], "tap a feeling, then Start climbing");
    assert.ok(await typing(), "starting opens the keyboard");
    assert.ok(await g.page.evaluate(() => window.deck?.log.includes("volume 35")), "the first tap starts the music");
    await fits(g, "phone-climb");
    await g.page.setViewportSize({ width: 412, height: 480 });
    for (const [i, t] of thoughts.slice(0, 5).entries()) {
      await g.page.keyboard.type(t);
      if (i % 2) await g.page.keyboard.press("Enter"); else await g.page.locator("#leap").tap();
      await g.page.waitForTimeout(300);
      assert.equal((await g.d()).links, String(i + 1), "Leap and the keyboard's own Enter both work");
      if (i < 4) assert.ok(await typing(), "the keyboard stays open between statements");
      if (i === 1) { await g.page.waitForTimeout(700); await fits(g, "phone-keyboard"); }
    }
    await g.page.setViewportSize({ width: 412, height: 839 });
    await g.landed();
    await row(3);
    await fits(g, "phone-checkin");
    await tap("#keys [data-do=enter]");
    assert.deepEqual([(await g.d()).level, (await g.d()).inside], ["3", "true"]);
    await g.page.waitForTimeout(5000);
    await fits(g, "phone-vortex");
    const whole = async (what) => { const b = await g.page.locator(what).boundingBox(), v = g.page.viewportSize(); assert.ok(b.width > v.width * .9 && b.height > v.height * .75, `${what} gets the whole screen, not ${JSON.stringify(b)}`); };
    await tap("#bar [data-do=panel]");
    await fits(g, "phone-games");
    await tap("#tabs [data-side=said]");
    await fits(g, "phone-list");
    await whole("#said");
    assert.equal(await g.page.locator("#said li:not(.head)").count(), 5);
    await tap("#tabs [data-side=feel]");
    await fits(g, "phone-feelings");
    await whole("#map");
    assert.match(await g.page.locator("#trip").textContent(), /\+9/, "the jump from Disappointment to Enthusiasm shows");
    await tap("#tabs [data-side=more]");
    await fits(g, "phone-more");
    await tap("#switches [data-do=music]");
    assert.equal(await g.page.evaluate(() => window.deck.log.at(-1)), "pause", "music can be switched off by touch");
    await tap("#switches [data-do=roam]");
    assert.match(await g.page.locator("#switches").textContent(), /Plays on when you leave/, "leaving the tab can be set by touch");
    await tap("#switches [data-do=effects]");
    assert.match(await g.page.locator("#switches").textContent(), /Music is off.*Effects are off/);
    const install = g.page.locator("#switches [data-do=install]");
    const offered = () => g.page.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); e.prompt = () => { window.asked = (window.asked ?? 0) + 1; }; dispatchEvent(e); });
    await g.page.evaluate(() => dispatchEvent(new Event("appinstalled")));
    assert.equal(await install.count(), 0, "no install button without an offer from Chrome");
    await offered();
    await fits(g, "phone-install");
    await tap("#switches [data-do=install]");
    assert.deepEqual([await g.page.evaluate(() => window.asked), await install.count()], [1, 0], "the button asks Chrome once");
    await offered();
    await g.page.evaluate(() => dispatchEvent(new Event("appinstalled")));
    assert.equal(await install.count(), 0, "the button goes once the app is installed");
    await tap("#tabs [data-do=panel]");
    assert.equal(await g.page.evaluate(() => document.body.classList.contains("open")), false);
    await tap("#bar [data-do=shop]");
    await tap("#keys [data-do=right]");
    await fits(g, "phone-wardrobe");
    await tap("#keys [data-do=esc]");
    assert.equal((await g.d()).phase, "link", "Back returns to the climb");
    assert.equal(await g.page.locator("#keys button").count(), 0, "nothing but his statement at the bottom while he climbs");
    await tap("#bar [data-do=over]");
    await fits(g, "phone-finish");
    await tap("#keys [data-do=enter]");
    assert.equal((await g.d()).phase, "link", "a new round");
    for (const [width, height] of [[360, 640], [320, 568], [839, 412]]) {
      await g.page.setViewportSize({ width, height });
      await g.page.waitForTimeout(700);
      await fits(g, `phone-${width}x${height}`);
    }
    await fits(g, "phone-wide-climb");
    await g.page.setViewportSize({ width: 360, height: 416 });
    await g.page.waitForTimeout(700);
    await fits(g, "phone-360x416");
    // a rich player on small and sideways screens, through every view of the menu
    for (const [width, height] of [[320, 568], [360, 640], [412, 839], [839, 412], [740, 360]]) {
      await g.page.setViewportSize({ width, height });
      await g.page.evaluate(() => { document.getElementById("gold").textContent = "12345"; });
      await g.page.waitForTimeout(500);
      await fits(g, `phone-rich-${width}`);
      await tap("#bar [data-do=panel]");
      for (const side of ["play", "said", "feel", "more"]) { await tap(`#tabs [data-side=${side}]`); await fits(g, `phone-${side}-${width}`); }
      await tap("#tabs [data-do=panel]");
    }
  },
  // The small headless browser calls every page installable, and a private window none, so this one uses the full Chrome with a profile of its own
  async install() {
    const own = await chromium.launchPersistentContext("", { channel: "chromium" });
    const ask = async (broken) => {
      const page = await own.newPage();
      if (broken) await page.route("**/", async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()).replace(/<link rel="manifest".*>/, "") }); });
      await page.goto(url);
      const chrome = await own.newCDPSession(page), app = await chrome.send("Page.getAppManifest");
      const { installabilityErrors } = await chrome.send("Page.getInstallabilityErrors");
      const offered = await page.waitForFunction(() => window.installer, null, { timeout: 15000 }).then(() => true, () => false);
      return { offered, errors: installabilityErrors.map((e) => e.errorId), name: app.data && JSON.parse(app.data).name, faults: app.errors };
    };
    const [game, without] = await Promise.all([ask(false), ask(true)]);
    console.log({ game, without });
    assert.deepEqual(game, { offered: true, errors: [], name: "Gratitude games", faults: [] }, "Chrome offers to install the game");
    assert.ok(!without.offered && without.errors.length, "without its app description Chrome says no");
    await own.close();
  },
  // Pictures of the clickable drawing of a floating phone layout, which is not part of the game
  async wireframe() {
    const page = await browser.newPage({ viewport: { width: 360, height: 416 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    page.on("pageerror", (e) => problems.push(String(e)));
    await page.addInitScript(() => { window.webkitSpeechRecognition = window.SpeechRecognition = class { start() { window.ear1 = this; } stop() { this.onend(); } abort() {} }; });
    const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: `shots/wire-${name}.png` }); };
    await page.goto(new URL("floating.html", import.meta.url).href);
    await page.waitForTimeout(1500);
    await shot("mat-keys");
    await page.locator("#mic").tap();
    await shot("mat-listening");
    const heard = (t) => page.evaluate((x) => window.ear1.onresult({ results: [[{ transcript: x }]] }), t);
    await heard("a holiday");
    await heard("a holiday by the sea");
    assert.equal(await page.locator("#text").inputValue(), "A holiday by the sea", "his words appear while he talks, once");
    await page.evaluate(() => window.ear1.stop());
    await shot("mat-heard");
    assert.deepEqual([await page.locator("#mic").isVisible(), await page.locator("#me").isVisible()], [false, true], "then he decides who gets it");
    await page.locator("#text").fill("Find me the perfect flat in the sun");
    await page.locator("#go").tap();
    await page.waitForTimeout(430);
    await page.screenshot({ path: "shots/wire-mat-fly.png" });
    await page.waitForTimeout(900);
    assert.match(await page.locator("#theirs").textContent(), /perfect flat/);
    await page.locator("#text").fill("Buy milk");
    await shot("mat-typed");
    await page.locator("#me").tap();
    await page.waitForTimeout(1300);
    assert.match(await page.locator("#mine").textContent(), /Buy milk/);
    await page.evaluate(() => document.getElementById("full").click());
    await shot("mat-many-keys");
    await page.locator("#theirs .note").first().tap();
    await shot("mat-card");
    await page.locator("#card .gold").tap();
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(3000);
    await shot("mat-many");
    await page.locator("#theirs h2 button").tap();
    await shot("mat-list");
    await page.locator("#sheet .x").tap();
    await page.locator("#back").tap();
    await shot("games");
    await page.locator("#sheet .pickgame").first().tap();
    await shot("streak");
    await page.setViewportSize({ width: 360, height: 416 });
    for (let i = 0; i < 5; i++) { await page.locator("#text").fill("the sun on the kitchen table"); await page.locator("#go").tap(); if (i === 2) await shot("streak-keys"); }
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(2500);
    await shot("streak-check");
    await page.evaluate(() => show("wheel"));
    await shot("wheel");
    await page.setViewportSize({ width: 360, height: 416 });
    await shot("wheel-keys");
    const desk = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    await desk.goto(new URL("floating.html", import.meta.url).href);
    await desk.waitForTimeout(1500);
    await desk.screenshot({ path: "shots/wire-desk.png" });
  },
  async moving() {
    const g = await open({ reducedMotion: "reduce" });
    await g.start();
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
// A failing scene says what every open page showed, so a rare miss explains itself
await scenes[scene]().catch(async (error) => {
  let n = 0;
  for (const page of browser.contexts().flatMap((c) => c.pages())) {
    const seen = await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)) ?? {}; return { ready: document.body.dataset.ready, phase: s.phase, gold: s.gold, chain: s.chain?.map((c) => c.t), said: document.getElementById("toast")?.textContent, box: document.getElementById("thought")?.value, help: document.getElementById("help")?.textContent }; }, key).catch(String);
    console.log("at the failure", JSON.stringify(seen), problems);
    await page.screenshot({ path: `shots/failed-${++n}.png` }).catch(() => {});
  }
  throw error;
});
assert.deepEqual(problems, []);
console.log(`ok ${scene}`);
await browser.close();
server.close();
