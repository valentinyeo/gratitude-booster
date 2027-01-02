import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const page = readFileSync("site/index.html", "utf8");
const constants = page.match(/^const N=.*$/m)[0];
const wardrobe = `const WARDROBE=[{id:"a",slot:"body",price:200},{id:"b",slot:"head",price:600},{id:"c",slot:"neck",price:0,days:3}];`;
// what getting into the vortex pays on the nth day in a row, and what a good thing pays: 1, and in the vortex more the deeper he is
const GIFT = (days) => 1500 + 500 * Math.min(days, 7), worth = (s) => 100 * (s.felt.some((f) => f.g) && s.level <= 7 ? 8 - s.level : 1);
// he told how he feels today and can play. What the mission pays in this step, and that nothing but a feeling told after playing does it
const told = (day, level = 14) => ({ day, level, sel: level, felt: [{ level, g: "", day }] });
const where = (s) => [s.phase, s.out, s.since > 0, s.menu, s.level, s.felt.some((f) => f.g)];
function mission(s, n) {
  if (n.day !== s.day) return 0;
  const now = n.felt.length > s.felt.length && !!n.felt.at(-1).g && n.level <= 7;
  assert.equal(n.played === n.day, s.played === s.day || now, "the mission is a feeling from Contentment up, told after playing, and nothing else");
  return n.played === s.played ? 0 : GIFT(n.days);
}
const rules = page.slice(page.indexOf("const fresh="), page.indexOf("const KEY="));

const LONGEST = 11;
const events = [
  { type: "enter", text: "x" }, { type: "enter", text: "  " }, { type: "beat" }, { type: "esc" }, { type: "over" }, { type: "shop" },
  { type: "move", by: 1 }, { type: "move", by: -1 }, { type: "move", by: 9 }, { type: "move", by: -21 },
];
const due = (s) => s.chain.filter((c) => !c.held).length;
// which feeling he points at only matters while he chooses one. Everywhere else it is enough to know whether it is the one he is at
const id = (s) => [s.phase, ["checkin", "title"].includes(s.phase === "shop" ? s.back : s.phase) ? s.sel : s.sel === s.level, s.level, s.chain.length, s.checked, due(s), s.beats % 4, s.pick, s.felt.some((f) => f.g), s.owned, s.wear.body, s.wear.head, s.gold >= 200, s.gold >= 600, s.phase === "shop" && s.back].join();
const said = (s) => s.past.length + s.chain.length;

function month(source) {
  const { fresh, step } = new Function(`${source};return{fresh,step}`)();
  const day = (n) => new Date(Date.UTC(2026, 0, 28 + n, 12)).toISOString().slice(0, 10);
  const five = (s) => [{ type: "enter", text: "" }, { type: "enter", text: "" }, ...Array(5).fill({ type: "enter", text: "x" })].reduce(step, s), feel = (s, by) => [{ type: "move", by }, { type: "enter", text: "" }].reduce(step, s), play = (s) => feel(five(s), -21);
  let s = fresh();
  for (let n = 1; n <= 40; n++) {
    const old = s;
    s = step(s, { type: "day", today: day(n) });
    assert.deepEqual([s.phase, s.chain.length, s.gold, said(s)], ["home", 0, old.gold, said(old)], "a new day starts fresh and keeps dust and statements");
    assert.equal(step(s, { type: "day", today: day(n) }), s, "a day begins once");
    assert.equal(step(s, { type: "day", today: day(n - 1) }), s, "a clock set back changes nothing");
    const near = five(s), low = feel(near, 21);
    assert.deepEqual([near.gold - s.gold, near.played === near.day, low.played === low.day, low.gold], [500, false, false, s.gold + 500], "a day only counts, and its gift only comes, once he is in the vortex");
    const p = play(s);
    assert.deepEqual(p.won, Array.from({ length: n }, (_, i) => day(i + 1)), "every day he made it is remembered");
    assert.deepEqual([p.days, p.gold - s.gold], [n, GIFT(n) + 500], "each day in a row pays once, more each day up to seven");
    assert.equal(p.owned.includes("c"), n >= 3, "the day gift comes on its day");
    s = play(step(step(p, { type: "over" }), { type: "enter" }));
    assert.equal(s.gold - p.gold, 5 * 700, "a second round the same day goes on in the vortex and has no second day gift");
  }
  const missed = play(step(s, { type: "day", today: day(42) }));
  assert.deepEqual([missed.days, missed.gold - s.gold, missed.owned], [1, GIFT(1) + 500, s.owned], "missing a day starts the row again and takes nothing away");
  const legacy = step({ ...fresh(), phase: "link", chain: [{ t: "x" }], gold: 5 }, { type: "day", today: day(5) });
  assert.deepEqual([legacy.phase, legacy.gold, legacy.past[0].day, play(legacy).days], ["home", 5, day(4), 2], "a session from before days counts as yesterday");
}

// Every state of the focus wheel, up to two finished wheels, from the first screen
function wheel(source) {
  const { fresh, step } = new Function(`${source};return{fresh,step}`)();
  const moves = [{ type: "enter", text: "x" }, { type: "enter", text: "  " }, { type: "move", by: 1 }, { type: "move", by: -1 }, { type: "esc" }, { type: "shop" }, { type: "beat" }, { type: "over" }];
  const name = (s) => [...where(s), s.phase === "shop" && s.back, s.sel, s.wheels.length, s.played === s.day, s.w && [s.w.no, s.w.from, s.w.want, s.w.spokes.length, s.w.peak]].join();
  const kept = (s) => s.past.length + (s.w?.spokes.length ?? 0);
  const start = fresh({ ...told("2026-01-01", 8), wear: {}, pick: 0 });
  const seen = new Set([name(start)]), queue = [start];
  let states = 0, stacked = 0;
  for (const s of queue) {
    states++;
    if (s.w) assert.deepEqual(step(s, { type: "day", today: "2026-01-02" }).w, s.w, "an unfinished wheel waits for the next day");
    for (const e of moves) {
      if (s.phase === "shop" && e.type === "enter") continue; // buying is explored with the climb
      const n = step(s, e), at = `${s.phase}:${e.type}`;
      if (["link", "mat", "buy", "nice", "topic", "box", "plan", "script", "board", "fall", "pages"].includes(n.phase)) continue; // the other games are explored on their own
      if (n.sel < 6 || n.sel > 8) continue; // one feeling outside the vortex and two inside
      const first = mission(s, n);
      assert.ok(n.sel >= 1 && n.sel <= 22, "feeling stays on the scale");
      assert.ok(n.gold >= s.gold, "a wheel never costs dust");
      assert.ok(s.wheels.every((w, i) => n.wheels[i] === w), "a finished wheel stays in the tower forever");
      const took = at === "spoke:move" && e.by > 0 && s.w.spokes.length ? 1 : 0;
      assert.ok(kept(n) >= kept(s) - took, "only taking a statement back removes it");
      if (n.wheels.length > s.wheels.length) {
        stacked++;
        assert.ok(at === "after:enter" && s.w.spokes.length === 12 && s.w.want && s.w.from && n.level === s.sel, "only a full wheel is stacked, after saying how it feels");
        assert.equal(n.gold - s.gold, 500 + first, "each finished wheel pays");
        assert.equal(n.past.length - s.past.length, 12, "its twelve statements are kept");
      } else if (at === "spoke:enter" && e.text.trim()) {
        const count = s.w.spokes.length + 1;
        assert.equal(n.gold - s.gold, count > s.w.peak ? worth(s) : 0, "each spot on the wheel pays once");
      } else assert.equal(n.gold, s.gold + first, "nothing else on the wheel pays");
      if (n.level !== s.level) assert.ok(["after:enter", "check:enter"].includes(at), "only he says how he feels");
      if (e.type === "over" && !((["want", "spoke", "after"].includes(s.phase) || s.phase === "home" && s.menu === 1) && s.w?.no)) assert.equal(n, s, "there is nothing to start over");
      else if (e.type === "over") assert.ok(n.phase === "no" && !n.w.no && !n.w.spokes.length && kept(n) === kept(s), "starting over gives an empty wheel and keeps every statement");
      if (s.w && !n.w) assert.equal(at, "after:enter", "an unfinished wheel is never lost");
      if (n.wheels.length > 2 || seen.has(name(n))) continue;
      seen.add(name(n));
      queue.push(n);
    }
  }
  assert.ok(stacked > 0, "a wheel can be finished");
  // both games share one day gift, and a new round or a new day keeps the tower
  const x = { type: "enter", text: "x" };
  const full = { ...fresh({ day: "2026-01-01", played: "2026-01-01", days: 1, sel: 3, level: 3 }), phase: "after", w: { no: "x", from: 9, want: "x", spokes: Array(12).fill({ t: "x" }), peak: 12 } };
  const next = [{ type: "day", today: "2026-01-02" }, { type: "move", by: 1 }, x, x, x].reduce(step, full);
  assert.deepEqual([next.phase, next.days, next.gold], ["stacked", 2, 500 + GIFT(2)], "finishing yesterday's wheel is today's mission");
  const s = [{ type: "move", by: 1 }, x, x, x, x, x].reduce(step, fresh({ day: "2026-01-01" }));
  const climbed = [{ type: "go", to: 0 }, { type: "enter", text: "" }, { type: "enter", text: "y" }].reduce(step, s);
  assert.deepEqual([climbed.phase, climbed.gold - s.gold, climbed.days], ["link", 100, 0], "starting two games is not the mission yet");
  const round = step(step({ ...climbed, wheels: [{ day: "2026-01-01" }] }, { type: "over" }), { type: "enter" });
  assert.deepEqual([round.wheels.length, round.w.spokes.length], [1, s.w.spokes.length], "a new round keeps the tower and the open wheel");
  const morning = step(round, { type: "day", today: "2026-01-02" });
  assert.deepEqual([morning.phase, morning.wheels.length, morning.gold], ["home", 1, round.gold], "a new day keeps the tower");
  return states;
}

// Every state of a placemat with up to five things on it, over three days
function placemat(source) {
  const { fresh, step, onMat } = new Function(`${source};return{fresh,step,onMat}`)();
  const moves = [{ type: "enter", text: "x" }, { type: "enter", text: "  " }, { type: "keep", text: "y" }, { type: "keep", text: "" }, { type: "move", by: 1 }, { type: "move", by: -1 }, { type: "move", by: 9 }, { type: "esc" }, { type: "over" }];
  const name = (s) => JSON.stringify([...where(s), s.spot, s.mat, s.played, s.day]);
  const start = fresh({ ...told("2026-01-01", 6), phase: "mat", menu: 2 }), seen = new Set([name(start)]), queue = [start], days = ["2026-01-02", "2026-01-03"];
  let states = 0;
  for (const s of queue) {
    states++;
    for (const e of [...moves, ...days.filter((d) => d > s.day).slice(0, 1).map((today) => ({ type: "day", today }))]) {
      if (s.phase !== "mat" && e.type !== "day" && !(s.menu === 2 && (e.type === "enter" || s.phase === "check" && e.type === "esc"))) continue;
      if (e.type === "over" && s.mat.length > 3) continue; // clearing it is the same with more on it
      const n = step(s, e), picked = s.phase === "mat" && e.text !== undefined && !e.text.trim() ? onMat(s)[s.spot - 1] : null, it = e.type === "enter" ? picked : null, did = e.type === "keep" && picked?.by === "me", first = mission(s, n), on = (o) => o.mat.filter((m) => m.on === o.day).length;
      const giving = s.phase === "mat" && (e.type === "enter" && (e.text.trim() || it) || e.type === "keep" && e.text.trim());
      assert.ok(n.mat.length >= s.mat.length && s.mat.every((m, i) => n.mat[i].t === m.t), "nothing ever falls off the placemat");
      assert.ok(s.mat.every((m, i) => (!m.done || n.mat[i].done) && (m.by === "me" || n.mat[i].by === "universe")), "what the Universe has, it keeps");
      assert.equal(n.gold - s.gold, giving || did ? worth(s) : first, "everything put on the placemat pays, so do handing over and doing, and nothing else pays");
      if (did) assert.ok(!picked.done && n.mat[picked.i].done === s.day && n.mat[picked.i].by === "me", "what he did himself is crossed off on his side");
      if (giving || did) assert.equal(n.phase === "check", on(n) > on(s) && on(n) % 5 === 0, "every five things handed over he is asked how he feels");
      assert.ok(n.spot >= 0 && n.spot <= onMat(n).length, "he can only pick what is there");
      assert.ok(onMat(n).every((o) => o.by === "me" && !o.done && o.day === n.day), "only his own open things of today can be picked");
      if (e.type === "over") assert.ok(n.phase === "mat" && !n.mat.some((m) => !m.old && [m.day, m.on, m.done].includes(n.day)), "starting over clears the table");
      if (n.out || n.mat.length > 5 || n.mat.length === 5 && n.day > "2026-01-01" || // being asked on the way out is explored with the games of one line
        seen.has(name(n))) continue;
      seen.add(name(n));
      queue.push(n);
    }
  }
  const six = Array(7).fill({ type: "enter", text: "x" }).reduce(step, start); // the sixth Enter says how he feels
  assert.deepEqual([six.gold, six.mat.length], [GIFT(1) + 500 + 200, 6], "all six pay, and the one in the vortex pays more");
  return states;
}

// Every way to spend up to four times a day, over three days
function prosperity(source) {
  const { fresh, step, wallet, cash, dollars } = new Function(`${source};return{fresh,step,wallet,cash,dollars}`)();
  for (const [t, n] of [["800", 800], ["$1,500", 1500], ["1.500 €", 1500], ["12.50", 13], ["12,40", 12], ["1.5k", 1500], ["2 k", 2000], ["about 300 dollars", 300], ["1,234,567.89", 1234568], ["free", 0], ["", 0], ["0", 0], ["-", 0]]) assert.equal(dollars(t), n, `a price is read as he means it: ${t}`);
  const moves = [{ type: "enter", text: "a boat" }, { type: "enter", text: "" }, { type: "enter", text: "400" }, { type: "enter", text: "600" }, { type: "enter", text: "999999" }, { type: "keep", text: "" }, { type: "esc" }, { type: "shop" }, { type: "over" }];
  const name = (s) => JSON.stringify([s.phase, s.out, s.level, s.felt.some((f) => f.g), s.phase === "shop" && s.back, s.cart, s.buys, s.played, s.spree, s.day]);
  const start = fresh({ ...told("2026-01-01", 6), phase: "buy", menu: 3 }), seen = new Set([name(start)]), queue = [start], days = ["2026-01-02", "2026-01-03"];
  const spent = (s, day) => s.buys.filter((b) => b.day === day && !b.old).reduce((a, b) => a + b.cost, 0);
  let states = 0;
  for (const s of queue) {
    states++;
    for (const e of [...moves, ...days.filter((d) => d > s.day).slice(0, 1).map((today) => ({ type: "day", today }))]) {
      if (s.phase === "home" && !["day", "enter"].includes(e.type)) continue;
      if (s.phase === "check" && !["enter", "esc"].includes(e.type) || s.phase === "title" && e.type !== "enter" || s.phase === "shop" && e.type === "enter" || s.phase === "buy" && +e.text || e.type === "over" && s.buys.length > 3) continue; // one name is enough
      const n = step(s.phase === "home" && e.type === "enter" ? { ...s, menu: 3 } : s, e), before = new Set(s.buys.map((b) => b.day).filter((d) => d < s.day)).size, first = mission(s, n);
      assert.ok(s.buys.every((b, i) => n.buys[i].t === b.t && n.buys[i].cost === b.cost && n.buys[i].day === b.day), "what he bought is his forever");
      assert.equal(cash(s), 1000 * (before + 1), "each day he plays brings 1,000 more than the last");
      assert.ok(spent(n, n.day) <= cash(n) && wallet(n) === cash(n) - spent(n, n.day), "he never spends more than he has");
      if (n.buys.length > s.buys.length) {
        const b = n.buys.at(-1);
        assert.ok(s.phase === "price" && b.t === s.cart && b.t && b.cost > 0 && b.day === s.day && ["buy", "check"].includes(n.phase), "a thing is bought with its name and its price");
        assert.ok(e.type === "keep" || e.text.trim(), "Enter alone never spends anything");
        assert.equal(n.gold - s.gold, worth(s), "buying pays");
        assert.equal(n.phase === "check", wallet(n) === 0, "once it is all spent he is asked how he feels");
      } else assert.equal(n.gold, s.gold + first, "only buying pays");
      if (e.type === "over" && !["shop", "check", "title"].includes(s.phase)) assert.ok(n === s || n.phase === "buy" && wallet(n) === cash(n), "starting over brings all of the day's money back");
      if (s.phase === "price" && e.type === "enter" && !["400", "600"].includes(e.text)) assert.equal(n, s, "a price he can't pay changes nothing");
      if (n.out || n.buys.filter((b) => b.day === n.day).length > 4 || // being asked on the way out is explored with the games of one line
        n.buys.length > 6 || seen.has(name(n))) continue;
      seen.add(name(n));
      queue.push(n);
    }
  }
  assert.ok(queue.some((s) => s.day === "2026-01-03" && cash(s) === 3000) && queue.some((s) => s.day === "2026-01-03" && cash(s) === 1000), "days he played and days he missed are both covered");
  const six = Array(6).fill([{ type: "enter", text: "x" }, { type: "enter", text: "10" }]).flat().reduce(step, fresh({ phase: "buy", day: "2026-01-01", played: "2026-01-01", days: 1 }));
  assert.equal(six.gold, 600, "everything he buys pays the same");
  const again = step(fresh({ phase: "price", cart: "x", day: "2026-01-01", played: "2026-01-01", days: 1, spree: "2026-01-01" }), { type: "keep", text: "" });
  assert.equal(again.gold, 100, "spending it all pays nothing extra");
  const round = step({ ...queue.find((s) => s.buys.length > 2 && s.spree), phase: "finish" }, { type: "enter" });
  assert.ok(round.buys.length > 2 && round.spree, "a new round keeps what he bought");
  return states;
}

// Every state of the games of one line at a time, over two days, with up to seven things made in each
function lines(source) {
  const { fresh, step, GAMES } = new Function(`${source};return{fresh,step,GAMES}`)();
  const x = { type: "enter", text: "x" }, moves = [x, { type: "enter", text: "  " }, { type: "keep", text: "" }, { type: "move", by: 1 }, { type: "move", by: -1 }, { type: "esc" }, { type: "shop" }, { type: "beat" }, { type: "over" }, { type: "day", today: "2026-01-02" }];
  let states = 0;
  for (const [g, goal, makes, text] of [["nice", 5, "nice:enter", "x"], ["better", 5, "thought:enter", "x"], ["box", 5, "box:enter", "x"], ["plan", 3, "how:enter", "x: x"], ["board", 3, "board:enter", "x"], ["fall", 3, "instead:enter", "x"]]) {
    const name = (s) => JSON.stringify([...where(s), s.phase === "shop" && s.back, s.cart, s.topic, s.past.map((p) => [p.day, p.old]), s.played, s.day]);
    const start = fresh({ ...told("2026-01-01", 6), menu: GAMES.indexOf(g) }), seen = new Set([name(start)]), queue = [start];
    let most = 0;
    for (const s of queue) {
      states++;
      for (const e of moves) {
        if (s.phase === "home" && !["enter", "day"].includes(e.type) || s.phase === "shop" && e.type === "enter" || e.type === "over" && s.past.length > 4) continue;
        const n = step(s.phase === "home" ? { ...s, menu: GAMES.indexOf(g) } : s, e), first = mission(s, n), today = (o) => o.past.filter((p) => p.day === o.day).length;
        assert.ok(s.past.every((p, i) => n.past[i].t === p.t && n.past[i].g === p.g && n.past[i].day === p.day), "what he made stays with his good things");
        if (n.past.length > s.past.length) {
          const p = n.past.at(-1);
          assert.deepEqual([`${s.phase}:${e.type}`, p.t, p.g, p.day, p.held], [makes, text, g, s.day, true], "every game keeps his words under its own name");
          if (g === "better") assert.deepEqual([n.phase, n.topic], [today(n) % 5 ? "thought" : "check", s.topic], "the next better thought can follow at once");
          assert.equal(n.gold - s.gold, worth(s), "each one pays");
          assert.equal(n.phase === "check" && !n.out, today(n) % goal === 0, "enough of them, and he is asked how he feels");
        } else assert.equal(n.gold, s.gold + first, "nothing else in these games pays");
        if (e.type === "over" && !["shop", "check", "title"].includes(s.phase)) assert.ok(!n.topic && !n.past.some((p) => !p.old && (["box", "board"].includes(g) || p.day === n.day)), "starting over clears the scene");
        most = Math.max(most, n.past.length);
        if (n.past.length > 7 || seen.has(name(n))) continue;
        seen.add(name(n));
        queue.push(n);
      }
    }
    assert.equal(most, 8, "each game can be played on and on");
  }
  return states;
}

// Scripting: every way to fill a page with short and long passages, start over and come back the next day
function script(source) {
  const { fresh, step, tidy, GAMES } = new Function(`${source};return{fresh,step,tidy,GAMES}`)();
  const count = (t) => t.split(/\s+/).filter(Boolean).length, flat = (t) => t.replace(/\s+/g, " ").trim(), day = "2026-01-01";
  const story = Array.from({ length: 13 }, (_, i) => `I wake up in room ${i} and the sea is blue.`).join(" "); // 143 words, too long for one piece
  const texts = ["x", " by   the\nsea ", story, "word ".repeat(119), "  ", "", "a" + "b".repeat(900)];
  const moves = [...texts.map((text) => ({ type: "enter", text })), { type: "keep", text: "" }, { type: "move", by: 1 }, { type: "esc" }, { type: "shop" }, { type: "over" }, { type: "day", today: "2026-01-02" }];
  const name = (s) => JSON.stringify([...where(s), s.phase === "shop" && s.back, s.day, s.played, s.past.map((p) => [p.t.length, p.day, p.old])]);
  const start = fresh({ ...told(day, 6), menu: GAMES.indexOf("script") }), seen = new Set([name(start)]), queue = [[start, 0]];
  let states = 0, filled = 0;
  for (const [s, deep] of queue) {
    states++;
    for (const e of moves) {
      if (s.phase === "home" && !["enter", "day"].includes(e.type) || s.phase === "shop" && e.type === "enter") continue;
      const n = step(s.phase === "home" ? { ...s, menu: GAMES.indexOf("script") } : s, e), more = n.past.slice(s.past.length), first = mission(s, n);
      assert.ok(s.past.every((p, i) => n.past[i].t === p.t && n.past[i].day === p.day), "his page stays with his good things");
      if (s.phase === "script" && e.type === "enter" && flat(e.text)) {
        assert.equal(more.map((p) => p.t).join(" ").replaceAll(" ", ""), flat(e.text).replaceAll(" ", ""), "every word he said is on the page, in order");
        if (!/\S{380}/.test(e.text)) assert.equal(more.map((p) => p.t).join(" "), flat(e.text), "no word is cut in two");
        if (e.text === story) assert.ok(more.length > 1 && more.every((p) => p.t.endsWith(".")), "a long passage is cut after a sentence");
        assert.ok(more.every((p) => p.g === "script" && p.day === s.day && p.held), "the page keeps his words under its own name");
        assert.equal(n.gold - s.gold, worth(s) * Math.ceil(more.reduce((sum, p) => sum + count(p.t), 0) / 10), "every ten words pay");
      } else assert.deepEqual([more.length, n.gold], [0, s.gold + first], "nothing else on the page pays");
      assert.deepEqual(tidy(JSON.parse(JSON.stringify(n))).past, JSON.parse(JSON.stringify(n.past)), "a long passage survives a reload");
      if (e.type === "over" && !["shop", "check", "title"].includes(s.phase)) assert.ok(!n.past.some((p) => !p.old && p.day === n.day), "starting over gives a blank page");
      if (e.type === "esc" && s.phase === "script") assert.deepEqual([n.phase, n.out], s.since ? ["check", true] : ["home", false], "Esc leaves the page, and asks how he feels if he wrote something");
      const pages = (o) => Math.floor(o.past.filter((p) => p.day === o.day).reduce((sum, p) => sum + count(p.t), 0) / 250), full = s.phase === "script" && pages(n) > pages(s);
      if (s.phase === "script") assert.equal(n.phase === "check" && !n.out, full, "250 words in one day are a page, and after each page he is asked how he feels");
      if (full) filled++;
      if (deep === 5 || seen.has(name(n))) continue;
      seen.add(name(n));
      queue.push([n, deep + 1]);
    }
  }
  assert.ok(filled > 0, "a page can be filled");
  return states;
}

// Two devices start from the same save and each play on without the other. Every pair of plays is combined, in both directions
function devices(source) {
  const { fresh, step, merge, lacks, tidy, wallet, GAMES } = new Function(`${source};return{fresh,step,merge,lacks,tidy,wallet,GAMES}`)();
  const x = { type: "enter", text: "x" }, esc = { type: "esc" }, next = { type: "move", by: 1 }, back = { type: "move", by: -1 }, shop = { type: "shop" }, beat = { type: "beat" }, keep = { type: "keep", text: "k" };
  const today = { ...told("2026-01-02"), played: "2026-01-02", days: 2, starts: [14] };
  const wheelAt = (n) => ({ no: "n", from: 9, want: "w", spokes: Array.from({ length: n }, (_, i) => ({ t: "s" + i })), peak: n });
  const bases = [
    fresh({ ...today, phase: "link", chain: [{ t: "a", held: true }], past: [{ t: "p", day: "2026-01-01" }], gold: 1000 }),
    fresh({ ...today, phase: "spoke", w: wheelAt(11), wheels: [{ no: "z", want: "y", from: 9, to: 3, day: "2026-01-01" }], gold: 1000 }),
    fresh({ ...today, day: "2026-01-02", played: "2026-01-01", days: 1, phase: "home", menu: 1, w: wheelAt(3), gold: 1000, owned: ["b"] }),
    fresh({ ...today, phase: "mat", mat: [{ t: "u", day: "2026-01-01", on: "2026-01-01", by: "universe" }, { t: "m", day: "2026-01-02", by: "me" }], gold: 1000 }),
    fresh({ ...today, phase: "price", cart: "c", buys: [{ t: "b", cost: 5, day: "2026-01-01" }, { t: "b", cost: 5, day: "2026-01-02" }], gold: 1000 }),
    fresh({ ...today, phase: "thought", topic: "o", past: [{ t: "v", day: "2026-01-02", held: true, g: "better" }], gold: 1000 }),
    fresh({ ...today, phase: "plan", past: [{ t: "v", day: "2026-01-02", held: true, g: "nice" }], gold: 1000 }),
    fresh({ ...today, phase: "script", past: [{ t: "v w", day: "2026-01-02", held: true, g: "script" }], gold: 1000 }),
    fresh({ ...today, phase: "declare", past: [{ t: "v", day: "2026-01-02", held: true, g: "fall" }], gold: 1000 }),
    fresh({ ...today, phase: "wish", past: [{ t: "v", day: "2026-01-02", held: true, g: "pages", n: 12 }], gold: 1000 }),
  ];
  const plays = [[]];
  for (const p of plays) if (p.length < 4) for (const e of [x, esc, next, back, shop, beat, keep]) plays.push([...p, e]);
  const all = (s) => [...s.past, ...s.chain.map((c) => ({ ...c, day: s.day }))].map((c) => c.t + c.day), count = (l, v) => l.filter((o) => o === v).length;
  let pairs = 0;
  for (const base of bases) {
    const ends = [...new Map(plays.map((p) => p.map((e, i) => (e === x ? { ...x, text: "t" + i, words: 7 + i } : e === beat && ["mat", "price"].includes(base.phase) ? { ...keep, text: "" } : e === beat && base.phase === "home" || e === shop && ["mat", "price", "thought", "plan", "script", "declare", "wish"].includes(base.phase) ? { type: "over" } : e)).reduce(step, base)).map((s) => [JSON.stringify(s), s])).values()];
    for (const s of ends) {
      const kept = JSON.parse(JSON.stringify(s)), read = tidy(kept);
      const first = (p) => ({ declare: "fall", wish: "pages" })[p] ?? p;
      assert.deepEqual(read, { ...kept, phase: first(s.phase), back: s.phase === "shop" ? first(s.back) : read.back }, "a real save is read back exactly"); // back only matters in the wardrobe
    }
    const some = ends.filter((_, i) => i % 7 === 0);
    for (const mine of ends) {
      assert.ok([mine, base].includes(merge(base, mine, base)), "nothing new elsewhere changes nothing");
      for (const theirs of some) {
        pairs++;
        const both = merge(base, mine, theirs), old = all(base), have = all(both);
        for (const list of [all(mine), all(theirs)]) for (const t of list) assert.ok(have.includes(t), "no statement is lost between two devices");
        for (const t of new Set(have)) assert.ok(count(have, t) <= count(all(mine), t) + count(all(theirs), t) - count(old, t) + (base.w ? 1 : 0), "no statement is doubled between two devices");
        const over = (s) => base.w && s.wheels.length > base.wheels.length, twice = over(mine) && over(theirs), gifts = mine.played === theirs.played && mine.played !== base.played, same = mine.owned.filter((o) => !base.owned.includes(o) && theirs.owned.includes(o)).length;
        const shared = base.mat.some((o) => [mine, theirs].every((d) => { const m = d.mat.find((n) => n.t === o.t); return m.by !== o.by || m.done !== o.done; }));
        if (!twice && !gifts && !same && !shared) assert.equal(both.gold, Math.max(0, mine.gold + theirs.gold - base.gold), "both devices' dust counts once");
        assert.equal(merge(base, theirs, mine).gold, both.gold, "the order of saving does not change the dust");
        assert.equal(both.wheels.length, mine.wheels.length + theirs.wheels.length - base.wheels.length - (twice ? 1 : 0), "every finished wheel is on the tower");
        assert.ok([...mine.owned, ...theirs.owned].every((o) => both.owned.includes(o)), "every outfit is kept");
        assert.ok(both.days >= Math.max(mine.days, theirs.days), "the days in a row survive");
        for (const list of [mine.mat, theirs.mat]) for (const m of list) assert.ok(both.mat.some((o) => o.t === m.t && o.day === m.day && (!m.done || o.done) && (m.by === "me" || o.by === "universe" || o.done)), "nothing falls off the placemat between two devices");
        assert.equal(both.buys.length, mine.buys.length + theirs.buys.length - base.buys.length, "everything bought on either device is his, once");
        for (const list of ["past", "buys", "mat"]) assert.ok(both[list].filter((o) => o.old).length >= Math.max(mine[list].filter((o) => o.old).length, theirs[list].filter((o) => o.old).length), "what he cleared on one device stays cleared");
        for (const list of [mine.buys, theirs.buys]) for (const b of list) assert.ok(both.buys.some((o) => o.t === b.t && o.cost === b.cost && o.day === b.day), "nothing he bought is lost between two devices");
        assert.ok(wallet(both) >= 0 && both.spree >= mine.spree && both.spree >= theirs.spree, "both devices share one wallet");
        assert.equal(both.mat.length, mine.mat.length + theirs.mat.length - base.mat.length, "no thing is on the placemat twice");
        for (const k of ["earned", "rounds", "time"]) for (const g of GAMES) assert.equal(both[k][g] ?? 0, (mine[k][g] ?? 0) + (theirs[k][g] ?? 0) - (base[k][g] ?? 0), "what a game brought on both devices adds up");
        const at = both.phase === "shop" ? both.back : both.phase;
        if (["no", "want", "spoke", "after"].includes(at)) assert.equal(at, both.w && lacks(both.w), "the wheel asks what it lacks");
        for (const c of [...(mine.w?.spokes ?? []), ...(theirs.w?.spokes ?? [])]) if (!base.w?.spokes.some((o) => o.t === c.t)) assert.ok(both.w?.spokes.some((o) => o.t === c.t) || both.past.some((o) => o.t === c.t), "no spoke is lost between two devices");
      }
    }
  }
  // what both devices did on their own counts once
  const x3 = (n) => Array.from({ length: n }, (_, i) => ({ type: "enter", text: "n" + i })), play = (s, ...e) => e.reduce(step, s), again = (s, ...e) => play(s, ...e.map((o) => (o.text ? { ...o, text: o.text + "b" } : o)));
  const rich = fresh({ ...today, phase: "link", gold: 500, chain: [{ t: "a", held: true }] }), buys = [shop, { type: "enter", text: "" }], one = play(rich, ...buys), other = play(rich, ...buys);
  assert.deepEqual([merge(rich, one, other).gold, merge(rich, one, other).owned], [one.gold, one.owned], "the same outfit is paid once");
  const mat = bases[3], pickOne = (n) => play(mat, ...Array(n).fill(next), { type: "enter", text: "" }), given = pickOne(1);
  assert.deepEqual([merge(mat, given, given).gold, merge(mat, given, { ...given, spot: 1 }).gold], [1100, 1100], "the same thing on both placemats is paid once");
  const own = play(mat, next, { type: "keep", text: "" });
  assert.deepEqual([own.gold, merge(mat, own, { ...own, gold: own.gold, spot: 1 }).gold, merge(mat, own, given).gold, merge(mat, given, own).gold], [1100, 1100, 1100, 1100], "his own thing, crossed off on both devices or handed over on one, is paid once");
  for (const o of [merge(mat, own, given), merge(mat, given, own)]) assert.deepEqual(o.mat.map((m) => [m.t, m.by, !!m.done, !!m.on]), [["u", "universe", false, true], ["m", "me", true, false]], "and he did it himself");
  const calm = { ...mat, played: "2026-01-01" };
  const reached = { ...calm, phase: "box", past: Array(4).fill({ t: "w", day: "2026-01-02", held: true, g: "box" }) }, arrive = [{ type: "enter", text: "fifth" }, { type: "move", by: -7 }, { type: "enter", text: "" }], onTable = (s) => ({ ...s, phase: "mat", spot: 0 });
  const late1 = play(onTable(play(reached, ...arrive)), next, { type: "enter", text: "" }), late2 = play(onTable(play(reached, ...arrive)), next, { type: "keep", text: "" });
  assert.deepEqual([late1, late2].map((s) => s.gold), [1200 + GIFT(3), 1200 + GIFT(3)], "after the vortex the thing on the table pays");
  for (const o of [merge(reached, late1, late1), merge(reached, late1, late2), merge(reached, late2, late1)]) assert.equal(o.gold, 1300 + GIFT(3), "a shared thing is paid once, also when each device reached the vortex on its own");
  const early1 = play(onTable(reached), next, { type: "enter", text: "" });
  for (const o of [merge(reached, early1, late1), merge(reached, late1, early1)]) assert.equal(o.gold, 1200 + GIFT(3), "the same when only one of them had reached it");
  const two = { ...mat, mat: [...mat.mat, { t: "m2", day: "2026-01-02", by: "me" }] }, giveAt = (n) => play(two, ...Array(n).fill(next), { type: "enter", text: "" });
  assert.equal(merge(two, giveAt(1), giveAt(2)).gold, 1200, "two different things are both paid");
  const purse = bases[4], spent = step(purse, { type: "keep", text: "" });
  const bare = { ...purse, phase: "buy", cart: "", buys: [] }, bought = play(bare, { type: "enter", text: "boat" }, { type: "enter", text: "400" }), cleared = step(bought, { type: "over" });
  for (const o of [merge(bare, { ...bought, gold: bought.gold + 1 }, cleared), merge(bare, cleared, bought)]) assert.equal(o.buys.filter((b) => !b.old).length, 1, "the same thing bought on both and cleared on one is still spent on the other");
  assert.deepEqual([spent.gold, merge(purse, spent, { ...spent, spot: 1 }).gold], [1100, 1200], "what he buys on each device pays");
  const early = fresh({ day: "2026-01-02", played: "2026-01-01", days: 6, won: ["2026-01-01"], phase: "checkin", sel: 5, gold: 1000, chain: Array(5).fill({ t: "a", held: true }) }), vortex = { type: "enter", text: "" };
  const gifted = merge(early, play(early, vortex), play(early, back, vortex)), alone = merge(early, play(early, next, vortex, x), play(early, vortex));
  assert.deepEqual([gifted.gold, gifted.days, gifted.won], [1000 + GIFT(7), 7, ["2026-01-01", "2026-01-02"]], "the day gift is paid once");
  assert.deepEqual([alone.days, alone.won], [7, ["2026-01-01", "2026-01-02"]], "the mission done on one device is done on both");
  const late = fresh({ ...today, phase: "spoke", w: { ...wheelAt(11), peak: 11 }, gold: 0 }), done = play(late, ...x3(1), { type: "enter", text: "" }), too = again(late, ...x3(1), { type: "enter", text: "" }), open = again(late, ...x3(1));
  const shared = merge(late, done, too);
  assert.deepEqual([shared.wheels.length, shared.past.length, shared.gold], [1, 13, 100 + 100 + 500], "the same wheel is finished once");
  for (const [m, t] of [[done, open], [open, done]]) { const o = merge(late, m, t); assert.deepEqual([o.wheels.length, o.past.length, o.w, o.gold], [1, 13, null, 700], "a wheel finished on one device is finished on both"); assert.ok(!["spoke", "after"].includes(o.phase), "and he is not asked about it again"); }
  assert.equal(step({ ...early, played: "2026-01-03", days: 7 }, vortex).days, 7, "a device that is a day behind keeps the days in a row");
  // starting the wheel over on one device or on both
  const idle = bases[2], over = step(idle, { type: "over" }), more = step(step(idle, x), { type: "enter", text: "n0" });
  assert.deepEqual([over.phase, over.past.length, over.gold], ["no", 3, 1000], "starting over keeps the statements and the dust");
  assert.equal(merge(idle, over, { ...over, gold: 1100 }).past.length, 3, "started over on both, the statements are kept once");
  const mixed = merge(idle, over, more);
  assert.deepEqual([mixed.w.spokes.length, mixed.past.map((c) => c.t).sort()], [0, ["n0", "s0", "s1", "s2"]], "started over here and played on there keeps everything");
  const redo = (worry, ...t) => [worry, "d", ...t].reduce((s, text) => step(s, { type: "enter", text }), over);
  for (const worry of ["b", idle.w.no]) assert.equal(merge(idle, over, redo(worry, "s0")).past.filter((c) => c.t === "s0").length, 2, "the same words on a new wheel are a new statement");
  const enters = (s, ...t) => t.reduce((a, text) => step(a, { type: "enter", text }), s), nine = Array.from({ length: 9 }, (_, i) => "e" + i), eleven = Array.from({ length: 11 }, (_, i) => "f" + i);
  const ended = enters(step(idle, x), ...nine, ""), ended2 = enters(over, idle.w.no, "", "other", "s0", ...eleven, "");
  for (const o of [merge(idle, ended, ended2), merge(idle, ended2, ended)]) assert.deepEqual([o.wheels.length, o.past.filter((c) => c.t === "s0").map((c) => c.want).sort()], [2, ["other", "w"]], "a wheel started over and finished is a wheel of its own");
  const twiceOn = enters(ended2, "", idle.w.no, "", "other", ...eleven, "last", "");
  for (const o of [merge(idle, ended, twiceOn), merge(idle, twiceOn, ended)]) assert.deepEqual([o.wheels.length, o.past.filter((c) => c.t === "s0").map((c) => c.want).sort()], [3, ["other", "w"]], "and so is the one after it");
  const trimmed = [...Array(3).fill(next), { type: "move", by: 1 }].reduce(step, step(idle, x)), afresh = ["n", "w", "s0"].reduce((s, text) => step(s, { type: "enter", text }), step({ ...trimmed, phase: "home" }, { type: "over" }));
  assert.ok(merge(idle, over, afresh).past.filter((c) => c.t === "s0").length === 2, "also when the old wheel was emptied first");
  const reread = (s) => tidy(JSON.parse(JSON.stringify(s))), afreshEnded = reread(enters(afresh, ...eleven, "")), endedToo = reread(ended);
  for (const o of [merge(idle, endedToo, afreshEnded), merge(idle, afreshEnded, endedToo)]) assert.deepEqual([o.wheels.length, o.past.filter((c) => c.t === "s0").length], [2, 2], "the same words with the same wish on two finished wheels are two statements");
  // the same new wheel, word for word, started on two devices that save in turns
  const [here, there] = [1, 2].map(() => enters(over, "k", "", "l", "s0")), first = merge(idle, there, here), second = merge(here, enters(here, ...eleven, ""), first), third = merge(first, enters(first, ...eleven, ""), second);
  for (const [o, wheels] of [[first, 0], [second, 1], [third, 2]]) assert.deepEqual([o.wheels.length, [...o.past, ...(o.w?.spokes ?? [])].filter((c) => c.t === "s0").length], [wheels, 3], "equal wheels started on two devices stay two wheels");
  // both devices already know the same words from an earlier wheel with the same wish that day
  const known = enters(afresh, ...eleven, "", ""), repeat = enters(known, "k", "", "w", "s0", ...eleven, "", ""), elsewhere = step(known, { type: "esc" }), busy = { ...elsewhere, gold: elsewhere.gold + 10, past: [...elsewhere.past, { t: "p2", day: "2026-01-02" }] };
  for (const o of [merge(known, busy, repeat), merge(known, repeat, busy)]) assert.deepEqual([o.wheels.length, o.past.filter((c) => c.t === "s0").length, o.past.some((c) => c.t === "p2")], [2, 2, true], "words he already said that day count again on a new wheel");
  // how he feels is one thing on both devices: what either of them was told is kept once, and the last answer of this one wins
  const box4 = fresh({ ...today, phase: "box", past: Array(4).fill({ t: "w", day: today.day, held: true, g: "box" }) }), feel = (by) => play(box4, { type: "enter", text: "fifth" }, { type: "move", by }, { type: "enter", text: "" }), glad = feel(-10), low = feel(3), wrote = play(box4, { type: "enter", text: "other" }, esc);
  const tells = (s) => s.felt.map((f) => f.level);
  assert.deepEqual([glad.level, glad.phase, tells(glad)], [4, "box", [14, 4]], "a feeling told in one game is how he feels in all of them");
  for (const [m, t, want] of [[glad, low, [14, 17, 4]], [low, glad, [14, 4, 17]], [glad, wrote, [14, 4]], [wrote, glad, [14, 4]]]) { const o = merge(box4, m, t); assert.deepEqual([tells(o), o.level], [want, want.at(-1)], "every feeling told on either device counts once, and the last one is how he feels"); }
  const fresh2 = fresh({ day: today.day, menu: 6 }), woke = (by) => play(fresh2, { type: "enter", text: "" }, { type: "move", by }, { type: "enter", text: "" });
  assert.deepEqual(tells(merge(fresh2, woke(2), woke(-2))).length, 1, "the day starts once, also on two devices");
  // nothing but numbers, known words and plain lists gets out of a doctored save
  const bad = ["<img src=x onerror=1>", null, {}, { length: "<img>" }, [], [null, "<img>", { t: 1 }, { t: "ok", level: "<img>", day: "<img>" }], -1, 1e9, NaN, true], shape = fresh();
  for (const base of [...bases, rich]) for (const k of Object.keys(shape)) for (const v of bad) {
    const s = tidy({ ...base, [k]: v });
    for (const n of ["gold", "best", "days", "sel", "level", "start", "pick", "menu", "row", "spot", "since"]) assert.ok(Number.isFinite(s[n]) && s[n] >= 0, "a doctored save cannot put words where a number belongs");
    for (const n of ["chain", "past", "wheels", "mat", "buys", "won", "owned", "starts", "trail", "felt"]) assert.ok(Array.isArray(s[n]), "a doctored save cannot fake a list");
    assert.ok(s.sel >= 1 && s.sel <= 22 && s.level >= 1 && s.level <= 22 && !JSON.stringify({ ...s, chain: 0, past: 0, mat: 0, buys: 0, cart: 0, topic: 0, w: 0 }).includes("<img"), "a doctored save stays on the scale");
    [{ type: "day", today: "2026-01-05" }, x, x].reduce(step, merge(base, s, { ...base, gold: base.gold + 1 }));
  }
  return pairs;
}

// From the middle of every game: into every other game, back, out, and starting over
function switching(source) {
  const { fresh, step, IN, GAMES, loose, cash, wallet } = new Function(`${source};return{fresh,step,IN,GAMES,loose,cash,wallet}`)();
  const say = (...t) => t.map((text) => ({ type: "enter", text })), go = (to) => ({ type: "go", to }), up = { type: "move", by: -1 }, esc = { type: "esc" }, over = { type: "over" }, games = { type: "games" };
  const start = fresh(told("2026-01-02", 9)), of = (s) => IN[s.phase === "shop" ? s.back : s.phase];
  // something is going on in every game before he starts to switch around
  const busy = [go(0), ...say("", "a", "b", "c", "d", "e"), go(1), ...say("n", "", "w", "s"), go(2), ...say("u"), { type: "keep", text: "m" }, go(3), ...say("boat", "400"), go(4), ...say("wish"), go(5), ...say("work", "calm"), go(6), ...say("cat"), go(7), ...say("lunch", "easy"), go(8), ...say("I wake up by the sea"), go(9), ...say("a blue door"), go(10), ...say("the news", "", "the garden"), go(11), ...say("anything"), { type: "enter", text: "a calm day", words: 30 }].reduce(step, start);
  const words = (s) => [...s.past.map((p) => p.t), ...s.chain.map((c) => c.t), ...(s.w?.spokes ?? []).map((c) => c.t)].sort().join(), owns = (s) => JSON.stringify([s.gold, s.played, s.wheels, s.mat.map((m) => [m.t, m.by, m.done, m.on]), s.buys.map((b) => [b.t, b.cost]), words(s)]);
  const scene = (s) => JSON.stringify([s.chain, s.checked, s.level, s.w, s.mat, s.buys, s.topic, s.past]);
  assert.deepEqual([busy.chain.length, busy.checked, busy.w.spokes.length, busy.mat.length, busy.buys.length, busy.topic, busy.past.length], [5, 0, 1, 2, 1, "work", 8], "all the games are open at once");
  assert.equal(step({ ...busy, phase: "mat", menu: 0 }, games).menu, 2, "an older save also shows the one he left");
  const moves = [...GAMES.map((_, n) => go(n)), games, over, esc, { type: "shop" }, up, ...say("", "9")];
  const seen = new Set([JSON.stringify(busy)]), queue = [[busy, 0]];
  let states = 0;
  for (const [s, deep] of queue) {
    states++;
    const out = step(s, games);
    assert.ok(out.phase === "home" || out.phase === "check" && out.out && s.since > 0 && step(out, games).phase === "home", "the games are one step away from every screen, two when he added something");
    assert.equal([esc, esc, esc, esc].reduce(step, s).phase, "home", "Esc leads out of every screen");
    for (const e of moves) {
      const n = step(s, e);
      if (["go", "games", "over"].includes(e.type)) assert.equal(owns(n), owns(s), "switching and starting over take nothing and pay nothing");
      if (e.type === "go") {
        assert.equal(IN[n.phase], GAMES[e.to], "one step into any game");
        assert.equal(scene(n), scene(s), "every game waits as he left it");
      }
      if (e.type === "games") assert.ok(scene(n) === scene(s) && (!of(s) || GAMES[n.menu] === of(s)), "the choice of games shows the one he left");
      if (e.type === "over") {
        const g = s.phase === "home" ? GAMES[s.menu] : IN[s.phase];
        if (!g || !loose(s, g)) assert.equal(n, s, "there is nothing to start over");
        else if (g === "climb") assert.ok(s.phase === "finish" ? n.phase === "link" && !n.chain.length && n.level === s.level : n.phase === "finish" && n.chain === s.chain, "a climb ends with its summary, and then a new round");
        else assert.ok(!loose(n, g) && IN[n.phase] === g, "started over, the game is empty and open");
        for (const o of GAMES) if (o !== g) assert.equal(loose(n, o), loose(s, o), "only the game he is in starts over");
        if (g === "rich") assert.equal(wallet(n), cash(n), "all of the day's money is back");
      }
      const id = JSON.stringify(n);
      if (deep === 3 || seen.has(id)) continue;
      seen.add(id);
      queue.push([n, deep + 1]);
    }
  }
  return states;
}

// The numbers on the choice of games and the streaks page
function stats(source) {
  const { fresh, step, merge, tidy, IN, GAMES, daysOf, rowOf, order } = new Function(`${source};return{fresh,step,merge,tidy,IN,GAMES,daysOf,rowOf,order}`)();
  const day = (n) => new Date(Date.UTC(2026, 0, 30 + n, 12)).toISOString().slice(0, 10), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), up = { type: "move", by: -1 };
  for (const [days, today, want] of [[[], 0, [0, 0, 0]], [[0], 0, [1, 1, 1]], [[0, 0, 1, 2], 2, [3, 3, 3]], [[2, 0, 1], 3, [3, 3, 3]], [[0, 1, 2], 4, [3, 3, 0]], [[0, 1, 2, 5, 6], 6, [5, 3, 2]], [[0, 1, 5, 6, 7], 7, [5, 3, 3]]]) {
    const r = rowOf([...days.map(day), undefined, ""], day(today));
    assert.deepEqual([r.all, r.best, r.now], want, "days in a row are counted right");
  }
  let steps = 0;
  const act = (s, ...list) => list.reduce((a, e) => {
    const n = step(a, typeof e === "string" ? { type: "enter", text: e } : e), g = a.phase === "check" ? GAMES[a.menu] : IN[a.phase];
    steps++;
    assert.equal(sum(n.earned) - sum(a.earned), Math.max(0, n.gold - a.gold), "all dust is on the account of a game");
    for (const o of GAMES) if (o !== g) assert.deepEqual([n.earned[o], n.rounds[o]], [a.earned[o], a.rounds[o]], "only the game he plays gets dust and rounds");
    return n;
  }, s);
  const once = { climb: ["", "a"], wheel: ["n", "", "w", "s"], mat: ["u"], rich: ["boat", "400"], nice: ["x"], better: ["work", "calm"], box: ["cat"], plan: ["lunch", "calm"], script: ["the sea"], board: ["a pier"], fall: ["the news", "", "the garden"], pages: ["anything", { type: "enter", text: "calm", words: 12 }] };
  const more = { ...once, climb: ["b"], wheel: ["s2"], better: ["glad"] };
  const ready = (n = 0) => ({ ...told(day(n), 9), played: day(n), days: 1 });
  let all = fresh(ready());
  const clear = (s) => { const n = act(s, { type: "over" }); return n.phase === "finish" ? act(n, "") : n; };
  for (const [i, g] of GAMES.entries()) {
    const go = { type: "go", to: i }, only = (s, n, days, at) => { assert.equal(s.rounds[g], n, `${at} of ${g}`); const r = rowOf(daysOf(s, g), s.day); assert.deepEqual([r.all, r.best, r.now], [days, days, days], `days of ${g} are remembered`); };
    let s = act(fresh(ready()), go, ...once[g]);
    only(s, 1, 1, "the first thing is a round");
    s = act(s, ...more[g], { type: "esc" }, { type: "esc" }, go);
    only(s, 1, 1, "more things and coming back are the same round");
    s = act(clear(s), ...once[g]);
    only(s, 2, 1, "starting over is a new round");
    s = act(clear(act(s, { type: "day", today: day(1) }, go, "")), ...once[g]);
    only(s, 3, 2, "a new day is a new round");
    assert.ok(GAMES.every((o) => o === g || !daysOf(s, o).length), "a day only counts for the game he played");
    const { earned, rounds, ...old } = JSON.parse(JSON.stringify(s)), read = tidy(old);
    assert.ok(read.rounds[g] >= 2 && read.rounds[g] <= 3 && sum(read.rounds) === read.rounds[g], "an older save starts with a round for every day");
    assert.ok(tidy({ ...old, day: "" }).rounds[g] >= 1, "also one from before days counted");
    all = act(all, go, ...once[g], { type: "esc" }, { type: "esc" });
  }
  // the game that earned the most comes first, and the arrows go through the games as they stand
  const rich = { ...fresh({ phase: "home" }), earned: { mat: 900, plan: 500, nice: 550, climb: 40 } }, want = [2, 4, 7, 0, 1, 3, 5, 6, 8, 9, 10, 11, 12, 13, 14];
  assert.deepEqual(order(rich), want, "the most dust comes first, equal games keep their order");
  assert.deepEqual(want.map((_, i) => step({ ...rich, menu: 2 }, { type: "move", by: i }).menu), want, "the arrows follow the order on the screen");
  assert.equal(step({ ...rich, menu: 2 }, { type: "move", by: -1 }).menu, 14, "the arrows follow it around the end too");
  assert.deepEqual(all.rounds, Object.fromEntries(GAMES.map((g) => [g, 1])), "every game, one round each");
  // the open climb goes to his statements overnight. That is no round of the game he happened to be looking at
  for (const g of ["nice", "better", "box", "plan", "script", "board", "fall", "pages"]) {
    const asleep = act(fresh({ day: day(0), sel: 9 }), { type: "go", to: 0 }, "", "a", { type: "go", to: GAMES.indexOf(g) }), morning = act(asleep, { type: "day", today: day(1) });
    assert.deepEqual(morning.rounds, { climb: 1 }, "a new day alone is no round");
  }
  assert.deepEqual([{ type: "shop" }, { type: "esc" }].reduce(step, fresh({ phase: "streaks" })).phase, "home", "the wardrobe opens from the streaks and leads to the games");
  // a wheel that takes two days keeps both of them
  const two = act(fresh(told(day(0), 9)), { type: "go", to: 1 }, ...once.wheel, { type: "day", today: day(1) }, { type: "go", to: 1 }, "", ...Array.from({ length: 11 }, (_, i) => "t" + i), "");
  assert.deepEqual([two.wheels.length, two.rounds.wheel, rowOf(daysOf(two, "wheel"), day(1)).now], [1, 1, 2], "a wheel over two days counts for both days");
  // the game once asked whether a thought feels better. A save that was left at that question still opens
  assert.deepEqual([tidy(fresh({ phase: "feels", topic: "work", cart: "calm" }))].map((s) => [s.phase, s.topic])[0], ["home", "work"], "a save left at the old question opens with the games");
  // in the vortex a statement pays the climb, and the gift goes to the game that got him there
  const inside = act(fresh({ day: day(0), level: 5 }), { type: "go", to: 0 }, "", "a", "b", "c", "d", "e", "", "f");
  assert.deepEqual(inside.earned, { climb: GIFT(1) + 800 }, "the climb earned the gift and every statement");
  assert.equal(tidy({ ...JSON.parse(JSON.stringify(inside)), earned: undefined, credited: undefined }).earned.climb, 800, "an older save starts with the dust written on its statements");
  // a save that only counted the climb: every game gets what the things in it pay today, once, and the purse stays as it is
  const things = { ...JSON.parse(JSON.stringify(all)), earned: { climb: 700 }, credited: undefined }, credited = tidy(things);
  assert.deepEqual([GAMES.filter((g) => !credited.earned[g]), credited.earned.climb, credited.gold], [[], 700, things.gold], "every game he played has earned its dust");
  assert.deepEqual(tidy(JSON.parse(JSON.stringify(credited))).earned, credited.earned, "and it is credited once");
  assert.deepEqual(tidy({ ...credited, past: [...credited.past, ...credited.past] }).earned, credited.earned, "after that only playing earns dust");
  for (const g of GAMES) { const s = act(tidy(things), { type: "go", to: GAMES.indexOf(g) }, ...once[g]), r = tidy(JSON.parse(JSON.stringify(s))); assert.deepEqual(r.earned, s.earned, "playing on is never credited twice"); }
  assert.deepEqual(tidy({ ...fresh({ day: day(0), credited: undefined }), wheels: [{ from: 9, to: 2 }], mat: Array(31).fill({ t: "x", by: "universe" }), past: [...Array(12).fill({ t: "s", want: "w" }), ...Array(29).fill({ t: "x", g: "nice" }), { t: "word ".repeat(74).trim(), g: "script" }, { t: "two words", g: "script" }, { t: "x", g: "pages", n: 41 }] }).earned, { wheel: 1700, mat: 3100, nice: 2900, script: 900, pages: 500 }, "one dust for each thing, five more for a wheel, and one for ten words");
  // both devices played on before this was made up for: what each of them added since is still added up
  for (const g of GAMES) {
    const uncounted = s => ({ ...JSON.parse(JSON.stringify(s)), credited: undefined }), had = { ...uncounted(act(fresh(ready()), { type: "go", to: GAMES.indexOf(g) }, ...once[g])), earned: {} };
    const [a, b] = ["r", "q"].map(t => act(had, ...more[g].map(e => typeof e === "string" && more[g].length < 2 ? t + e : e))), o = merge(...[had, a, b].map(s => tidy(uncounted(s))));
    assert.ok(o.earned[g] >= merge(had, a, b).earned[g], "making up for it takes nothing away between two devices");
  }
  // a tab with an older version saves without these numbers
  const { earned, rounds, ...older } = JSON.parse(JSON.stringify(act(inside, "g")));
  for (const mine of [inside, act(inside, "h")]) { const o = merge(inside, mine, tidy(older)); assert.ok(o.earned.climb >= mine.earned.climb && o.rounds.climb >= mine.rounds.climb, "an older version never takes these numbers away"); }
  for (const v of ["<img>", [], null, { climb: "<img>", "<img>": 3, mat: -1, wheel: 2 }]) for (const k of ["earned", "rounds", "time"]) { const o = tidy({ ...inside, [k]: v })[k]; assert.ok(Object.entries(o).every(([g, n]) => GAMES.includes(g) && Number.isFinite(n) && n >= 0), "a doctored save cannot fake these numbers"); }
  // how long he played: it adds up game by game, pays nothing, and stays over a new day, a new round, a reload and two devices
  const clock = (g, by) => ({ type: "time", g, by }), timed = act(inside, clock("climb", 40), clock("climb", 25), clock("nice", 5));
  assert.deepEqual([timed.time, timed.gold, timed.phase, timed.rounds], [{ climb: 65, nice: 5 }, inside.gold, inside.phase, inside.rounds], "the time he played adds up, game by game");
  for (const bad of [clock("shop", 5), clock("", 5), clock("nice", 0), clock("nice", -5), clock("nice")]) assert.equal(step(timed, bad), timed, "only time in a game counts");
  for (const o of [act(timed, { type: "day", today: day(1) }), act(timed, { type: "over" }, ""), tidy(JSON.parse(JSON.stringify(timed)))]) assert.deepEqual(o.time, timed.time, "the time he played stays");
  assert.deepEqual(tidy({ ...inside, time: undefined }).time, {}, "an older save starts its clock at nothing");
  const a = act(timed, clock("climb", 10)), b = act(timed, clock("climb", 7), clock("mat", 3)), busy = act(timed, "h");
  for (const [m, t, want] of [[a, timed, { climb: 75, nice: 5 }], [timed, b, { climb: 72, mat: 3, nice: 5 }], [a, b, { climb: 82, mat: 3, nice: 5 }], [busy, b, { climb: 72, mat: 3, nice: 5 }], [b, busy, { climb: 72, mat: 3, nice: 5 }], [act(busy, clock("climb", 1)), act(b, "i"), { climb: 73, mat: 3, nice: 5 }]]) assert.deepEqual(merge(timed, m, t).time, want, "the time on both devices adds up, also when nothing else happened there");
  for (const o of [merge(timed, busy, b), merge(timed, b, busy)]) assert.equal(o.past.length + o.chain.length, busy.past.length + busy.chain.length, "and the time never pushes out what he made");
  return steps;
}

// The vision board: every wish has a picture of its own, and hangs there until he takes it down
function board(source) {
  const { fresh, step, merge, tidy, onBoard } = new Function(`${source};return{fresh,step,merge,tidy,onBoard}`)();
  const day = "2026-01-01", say = (s, ...t) => t.reduce((a, text) => step(a, { type: "enter", text }), s), on = (s) => onBoard(s).map((p) => p.t), at = (s, by) => step(s, { type: "move", by }), down = (s) => step(s, { type: "keep", text: "" });
  const three = step(say(fresh({ ...told(day), phase: "board", menu: 9 }), "a cat", "a house", "a cat"), { type: "esc" });
  assert.deepEqual(on(three), ["a cat", "a house", "a cat"], "the newest wish hangs first");
  assert.equal(new Set(three.past.map((p) => p.pic)).size, 3, "every wish has a picture of its own");
  assert.deepEqual([at(three, -1).spot, at(three, 9).spot, say(at(three, 2), "x").spot], [0, 3, 0], "he looks at one that hangs there");
  const look = at(three, 1);
  assert.equal(say(look, "  "), look, "Enter alone changes nothing");
  assert.deepEqual([step(at(three, 1), { type: "esc" }).phase, step(three, { type: "esc" }).phase], ["board", "home"], "Esc lets go of the picture first");
  const less = down(at(three, 1));
  assert.deepEqual([less.past.map((p) => !!p.old), less.gold, less.spot], [[false, false, true], three.gold, 0], "only the one he picked comes down, and it costs nothing");
  assert.equal(down(three), three, "nothing picked, nothing taken down");
  assert.deepEqual(tidy(JSON.parse(JSON.stringify(less))).past, JSON.parse(JSON.stringify(less.past)), "the board survives a reload");
  for (const pic of ["../save", "x", 7, null, "A".repeat(36)]) assert.deepEqual(onBoard(tidy({ ...three, past: [{ t: "x", g: "board", pic }] })), [], "a doctored save cannot name another picture");
  const later = step(three, { type: "day", today: "2026-01-02" });
  assert.deepEqual([on(later).length, on(step({ ...later, phase: "board" }, { type: "over" })).length], [3, 0], "the board stays overnight, and starting over clears all of it");
  // two devices: one takes a picture down while the other adds one
  const here = down(at(three, 1)), there = say(three, "a boat");
  for (const both of [merge(three, here, there), merge(three, there, here)]) {
    assert.deepEqual(onBoard(both).map((p) => p.pic).sort(), [three.past[0], three.past[1], there.past[3]].map((p) => p.pic).sort(), "what he took down on one device is the one that comes down on the other");
    assert.equal(both.gold, there.gold, "and every wish pays once");
  }
  return three.past.length;
}

// The one feeling of the day, through every game: asked once before the first one, when he leaves one he added something to, and when its goal is full
function feeling(source) {
  const { fresh, step, tidy, merge, GAMES } = new Function(`${source};return{fresh,step,tidy,merge,GAMES}`)();
  const day = "2026-01-01", enter = { type: "enter", text: "" }, esc = { type: "esc" }, play = (s, ...list) => list.reduce((a, e) => step(a, typeof e === "string" ? { type: "enter", text: e } : e), s);
  const thing = { wheel: ["n", "w", "s"], mat: ["u"], rich: ["boat", "4"], nice: ["x"], better: ["work", "calm"], box: ["cat"], plan: ["lunch", "calm"], script: ["the sea"], board: ["a pier"], fall: ["the news", "", "the garden"], pages: ["anything", { type: "enter", text: "calm", words: 3 }] };
  const rest = { mat: Array(4).fill("u"), rich: ["car", "996"], nice: Array(4).fill("x"), better: Array(4).fill("calm"), box: Array(4).fill("cat"), plan: ["tea", "calm", "bed", "calm"], script: ["a ".repeat(248)], board: ["a boat", "a hill"], fall: ["a quarrel", "", "a walk", "a bill", "", "a song"], pages: ["more", { type: "enter", text: "calm", words: 248 }] };
  let s = play(fresh({ day }), { type: "go", to: 4 });
  assert.equal(s.phase, "title", "the day starts with how he feels, whatever he plays first");
  s = play(s, { type: "move", by: -4 }, enter);
  assert.deepEqual([s.phase, s.level, s.felt], ["nice", 10, [{ level: 10, g: "", day }]], "the game he picked goes on from his answer");
  let passed = 0;
  for (const [g, list] of Object.entries(thing)) {
    const go = { type: "go", to: GAMES.indexOf(g) }, at = play(s, go);
    assert.notEqual(at.phase, "title", "the day is asked once");
    assert.equal(play(at, esc).phase, "home", "leaving without adding anything asks nothing");
    const one = play(at, ...list), asked = play(one, esc), told = play(asked, { type: "move", by: -2 }, enter), skip = play(asked, { type: "move", by: -2 }, esc);
    assert.deepEqual([asked.phase, asked.sel, asked.level], ["check", 10, 10], "leaving asks how he feels, from where he was");
    assert.deepEqual([told.phase, GAMES[told.menu], told.level, told.felt.length, told.felt.at(-1), told.gold], ["home", g, 8, s.felt.length + 1, { level: 8, g, day }, one.gold], "his answer leads out and is where the next game starts");
    assert.deepEqual([skip.phase, skip.level, skip.felt], ["home", 10, s.felt], "skipping leads out and changes nothing");
    for (const left of [told, skip]) assert.equal(play(left, go, esc).phase, "home", "he is asked once for what he added");
    if (rest[g]) {
      const full = play(one, ...rest[g]), on = play(full, { type: "move", by: -5 }, enter), past = play(full, esc);
      assert.deepEqual([full.phase, full.out], ["check", false], "a full goal asks how he feels");
      assert.deepEqual([play(on, go) === on, on.level, on.played === day, past.level, past.played === day], [true, 5, true, 10, false], "he plays on, and only Contentment finishes the day");
      assert.equal(play(on, esc).phase, "home", "a full goal is asked once");
    }
    passed++;
  }
  const over = { type: "over" }, wheel = play(s, { type: "go", to: 1 }, "n", "w", "s"), full = play(wheel, ...Array(11).fill("s"));
  assert.deepEqual([full.phase, play(full, esc).phase], ["after", "home"], "a full wheel asks only once");
  assert.equal(play(full, enter, esc).phase, "home", "and once he has told it, leaving is not asked once more");
  const won = play(s, { type: "go", to: 4 }, "x", esc, { type: "move", by: -5 }, enter), other = play(s, { type: "go", to: 6 }, "cat", esc, esc);
  assert.deepEqual([won.won, merge(s, won, other).won, merge(s, other, won).won], [[day], [day], [day]], "a mission done on either device is done on both");
  assert.equal(play(wheel, over, esc).phase, "home", "a wheel started over has nothing to ask about");
  const next = play({ ...play(wheel, { type: "day", today: "2026-01-02" }), menu: 1 }, over);
  assert.deepEqual([next.phase, next.past.length, play(next, enter).phase], ["title", wheel.past.length + 1, "no"], "starting over on a new day asks first how he feels too");
  assert.deepEqual(tidy({ ...s, felt: [{ level: 3, g: "nice", day: "2025-12-31" }, ...s.felt] }).felt, s.felt, "yesterday's feelings never open today's vortex");
  for (const [i, phase] of [[2, "mat"], [4, "nice"], [6, "box"]]) assert.equal(play({ ...s, phase, menu: 0 }, esc).menu, i, "the choice of games shows the one he left");
  assert.equal(tidy({ ...s, phase: "feel", w: { no: "n", from: 0, want: "", spokes: [], peak: 0 } }).w.from, 10, "a wheel left at the old question knows where it started");
  const last = play(fresh({ day: "2025-12-31" }), { type: "go", to: 4 }, enter), late = play(last, "left open overnight"), ahead = play(last, { type: "day", today: day }, { type: "go", to: 4 }, { type: "move", by: -8 }, enter, "x", esc, enter);
  const both = play(merge(last, late, ahead), { type: "day", today: day });
  assert.deepEqual([both.felt, both.level, both.past.length], [ahead.felt, 6, 2], "a device left open overnight keeps what he felt on the other today");
  return passed;
}

// What he lets go of never gets into a save: the pendulum's name and the morning page. Only the last line stays, with the number of words
function letting(source) {
  const { fresh, step, tidy, made, merge, GAMES } = new Function(`${source};return{fresh,step,tidy,made,merge,GAMES}`)();
  const day = "2026-01-01", secret = "SECRET thing", enter = (text, words) => ({ type: "enter", text, words }), esc = { type: "esc" };
  const moves = [enter(secret), enter("  "), enter("a calm day", 120), enter("a calm day", 131), enter("a calm day", 0), enter("a calm day", 2.5), enter("a calm day", "9"), esc, { type: "shop" }, { type: "over" }, { type: "keep", text: secret }, { type: "move", by: 1 }, { type: "day", today: "2026-01-02" }];
  let states = 0;
  for (const g of ["fall", "pages"]) {
    const name = (s) => JSON.stringify([...where(s), s.phase === "shop" && s.back, s.past.map((p) => [p.n, p.day, p.old]), s.played, s.day]), last = g === "fall" ? "instead" : "wish";
    const start = fresh({ ...told(day, 6), phase: g, menu: GAMES.indexOf(g) }), seen = new Set([name(start)]), queue = [start];
    for (const s of queue) {
      states++;
      for (const e of moves) {
        if (s.phase === "home" || s.phase === "shop" && e.type === "enter" || s.phase === last && e.text === secret && e.type === "enter") continue;
        const n = step(s, e), first = mission(s, n), at = `${s.phase}:${e.type}`, text = e.text?.trim();
        assert.ok(!JSON.stringify(n).includes("SECRET"), "what he lets go of is in no save");
        const pays = at === "instead:enter" && text ? worth(s) : at === "wish:enter" && text && Number.isInteger(e.words) && e.words > 0 ? worth(s) * Math.ceil(e.words / 10) : 0;
        assert.equal(n.gold - s.gold, pays + first, "only the last line pays, and a page one for every ten words");
        assert.equal(n.past.length - s.past.length, +(pays > 0), "only the last line is kept");
        if (pays) { const p = n.past.at(-1); assert.deepEqual([p.t, p.g, p.n, p.day], ["a calm day", g, g === "pages" ? e.words : undefined, s.day], "his line is kept, and a page as a number"); }
        if (pays && g === "pages") assert.equal(n.phase === "check", Math.floor(made(n, g) / 250) > Math.floor(made(s, g) / 250), "250 words let go are a page, and he is asked how he feels");
        if (["declare:esc", "wish:esc"].includes(at)) assert.deepEqual([n.phase, n.past], [g, s.past], "one step back loses nothing");
        if (at === "declare:enter") assert.equal(n.phase, "instead", "declared, it falls through");
        const read = tidy(JSON.parse(JSON.stringify(n)));
        assert.equal(read.phase, { declare: "fall", wish: "pages" }[n.phase] ?? n.phase, "a save without the rest starts at the first question");
        assert.deepEqual(read.past, JSON.parse(JSON.stringify(n.past)), "the numbers survive a reload");
        if (n.past.length > 4 || seen.has(name(n))) continue;
        seen.add(name(n));
        queue.push(n);
      }
    }
  }
  for (const n of ["<img>", -3, 1.5, 1e9, null]) assert.equal(made(tidy({ ...fresh({ day }), past: [{ t: "x", g: "pages", day, n }] }), "pages"), 0, "a doctored number of words counts nothing");
  const base = fresh({ ...told(day), phase: "wish" }), a = step(base, enter("calm", 20)), b = step(base, enter("calm", 30)), both = merge(base, a, b);
  assert.deepEqual([made(both, "pages"), both.past.length, both.gold], [50, 2, 500], "two pages on two devices are two pages");
  return states;
}

function explore(source) {
  month(source);
  const seenIn = { wheel: wheel(source), placemat: placemat(source), prosperity: prosperity(source), switching: switching(source), "two devices": devices(source), "games of one line": lines(source), scripting: script(source), "vision board": board(source), "one feeling": feeling(source), "letting go": letting(source) };
  const { fresh, inside, step } = new Function(`${source};return{fresh,inside,step}`)();
  let states = 0, opened = 0;
  for (const start of [1, 5, 7, 8, 14, 22]) {
    const first = step(fresh({ phase: "title", sel: start, day: "2026-01-01", played: "2026-01-01", days: 1 }), { type: "enter", text: "" });
    const seen = new Set([id(first)]), queue = [first];
    for (const s of queue) {
      states++;
      opened += inside(s);
      assert.ok(s.level >= 1 && s.level <= 22 && s.sel >= 1 && s.sel <= 22, "feeling stays on the scale");
      assert.ok(!inside(s) || (s.felt.some((f) => f.g) && s.level <= 5), "the vortex needs a check-in");
      assert.ok(s.phase !== "checkin" || (s.chain.length && s.chain.length % 5 === 0), "check-ins open only on every fifth statement");
      for (const e of events) {
        if (s.phase === "home" && e.type === "move") continue; // the other games are explored on their own
        if (Math.abs(e.by) > 1 && s.phase !== "checkin") continue; // the page only lets you drag while choosing a feeling
        const n = step(s, e);
        assert.ok(said(n) >= said(s), "no statement is ever lost");
        const bought = n.owned.length - s.owned.length, price = bought && [200, 600][s.pick];
        assert.ok(n.gold >= 0, "dust never goes below zero");
        assert.ok(bought >= 0 && s.owned.every((o) => n.owned.includes(o)), "an outfit is his forever");
        if (bought) assert.ok(s.phase === "shop" && e.type === "enter", "only Enter in the wardrobe buys");
        assert.ok(n.gold >= s.gold - price, "gold dust is never lost");
        if (n.chain.length > s.chain.length) {
          const deep = s.checked && s.level <= 7 ? 8 - s.level : 0;
          assert.equal(n.gold - s.gold, 100 * Math.max(1, deep), "statements pay by depth, and one outside the vortex");
        }
        else if (bought) assert.equal(s.gold - n.gold, price, "an outfit costs its price");
        else assert.equal(n.gold - s.gold, 0, "nothing else pays");
        if (e.type === "beat" && !due(s)) assert.equal(n, s, "a stair turns gold once");
        if (e.type === "beat" && s.phase === "link") assert.equal(due(n), 0, "a beat turns every waiting stair gold, however fast they came");
        if (s.phase === "finish" && ["enter", "over"].includes(e.type)) { assert.deepEqual([n.phase, n.chain.length, n.level, n.felt], ["link", 0, s.level, s.felt], "a new round goes on from how he feels"); continue; }
        const waits = n.chain.length && n.chain.length % 5 === 0 && n.checked < n.chain.length;
        if (["link", "checkin"].includes(n.phase)) assert.equal(n.phase === "checkin", !!waits, "leaving never skips a check-in");
        if (s.phase === "home" && e.type === "enter" || s.phase === "finish" && e.type === "esc") assert.equal(n.sel, n.level, "he comes back to the feeling he left with");
        if (e.type === "esc" && ["link", "checkin"].includes(s.phase)) assert.equal(n.phase, "home", "Esc leads to the games");
        assert.ok(n.chain.length >= s.chain.length, "the chain never shrinks during a climb");
        if (n.chain.length > s.chain.length) assert.equal(n.phase === "checkin", n.chain.length % 5 === 0, "every fifth statement asks how you feel");
        if (n.level !== s.level) assert.ok(s.phase === "checkin" && e.type === "enter", "only a check-in moves you");
        if (!inside(s) && inside(n)) assert.ok(s.phase === "checkin" && e.type === "enter", "only a check-in opens the vortex");
        if (n.chain.length > LONGEST || seen.has(id(n))) continue;
        seen.add(id(n));
        queue.push(n);
      }
    }
  }
  assert.ok(opened > 0, "the vortex can be reached");
  return { climb: states, ...seenIn, "numbers of every game": stats(source) };
}

const source = constants + wardrobe + rules;
// "2/4" runs the second quarter of the deliberate breaks. "0/4" checks the real rules, and without a part everything runs
const [part, parts] = (process.argv[2] ?? "1/1").split("/").map(Number);
assert.ok(part >= 0 && part <= parts, "part must look like 2/4");
if (!process.argv[2] || !part) console.log(`ok rules, chains up to ${LONGEST}, states or pairs checked:`, explore(source));

const breaks = [
  ['if(e.type==="time")return GAMES.includes(e.g)&&e.by>0?', 'if(e.type==="time")return e.by>0?', /only time in a game counts/],
  ["GAMES.includes(e.g)&&e.by>0?", "GAMES.includes(e.g)?", /only time in a game counts/],
  ["rounds:s.rounds,time:s.time,", "rounds:s.rounds,", /the time he played stays/],
  ['time:pool("time")', "time:mine.time", /time on both devices/],
  ["return summed(mine);", "return mine;", /time on both devices/],
  ["return summed(theirs);", "return theirs;", /time on both devices|adds up|never takes these numbers/],
  ["clean.time=sums(s.time)??{};", "", /the time he played stays|doctored save|read back exactly/],
  ['{...s,phase:"declare"}', '{...s,phase:"declare",cart:e.text}', /in no save|open at once/],
  ['{...s,phase:"wish"}', '{...s,phase:"wish",topic:e.text}', /in no save|open at once/],
  ['case "declare:esc":case "wish:esc":return {...s,phase:FIRST[s.phase]};', "", /one step back|Esc leads out/],
  ["return t&&isCount(n)?", "return t?", /only the last line|no save|nothing to start over/],
  ["worth(s)*Math.ceil(n/10)}:s;}", "worth(s)}:s;}", /one for every ten words/],
  ["const phase=FIRST[s.phase]??s.phase", "const phase=s.phase", /starts at the first question|read back exactly/],
  ["n:isCount,", "n:isNum,", /doctored number of words/],
  ["made(s,g)/GOAL[g]", "made(s,g)/2", /the thing on the table pays|enough of them in one day/],
  ["PAGE=250", "PAGE=120", /250 words in one day/],
  ['Math.ceil(amount(said,"script")/10)', "1", /every ten words pay/],
  ['.match(/\\S.{0,378}$|\\S.{0,377}[.!?](?= )|', ".match(/", /cut after a sentence|all the games/],
  ['=>pieces(e.text)'.slice(2) + ".map", "[e.text.trim()].map", /every word he said|cut in two|cut after a sentence|survives a reload/],
  ['case "plan:esc":case "script:esc":case "fall:esc":case "instead:esc":case "pages:esc":return', 'case "plan:esc":return', /Esc leads out|Esc leaves the page/],
  ["g,...more}],gold:s.gold+worth(s)}", "g,...more}]}", /each one pays|on the table pays|read back exactly/],
  ["by:\"me\"}],gold:s.gold+worth(s)}", "by:\"me\"}]}", /everything put on the placemat pays/],
  ["DUST*(15+5*Math.min(days,7))", "DUST*(15+5*days)", /each day in a row pays once/],
  [",g:v=>Object.hasOwn(GOAL,v)", "", /read back exactly/],
  ['jot(s,better,"thought"):s', 'jot(s,better,"topic"):s', /next better thought can follow/],
  ['jot(s,better,"thought"):s', '{...s,phase:"thought"}:s', /played on and on|open at once/],
  ["p.g===g&&p.day===s.day", "p.g===g", /nothing else in these games pays|enough of them in one day|enough of them/],
  ["buys:s.buys,spree:s.spree,mat", "mat", /his forever|new round keeps|undefined/],
  [".filter(d=>d<s.day)).size", ".filter(d=>d<=s.day)).size", /1,000 more/],
  ["if(!cost||cost>rest)return s;", "if(!cost)return s;", /never spends more/],
  ["e.type===\"keep\"&&!e.text.trim()", "!e.text.trim()", /Enter alone/],
  ["spree:all?s.day:s.spree,gold:s.gold+worth(s)", "spree:all?s.day:s.spree", /buying pays/],
  ["...extra(mine.buys,base.buys,bill)]", "...mine.buys]", /his, once/],
  ["clean.buys=rows(s.buys,BOUGHT,\"t\",\"cost\",\"day\");", "", /read back exactly/],
  [".replace(/[.,](?=\\d{3}(?!\\d))/g,\"\")", "", /read as he means it/],
  ["mat:s.mat,past:", "past:", /falls off the placemat/],
  ["done:s.day,paid:worth(s)}:m),gold:s.gold+worth(s)", "done:s.day,paid:worth(s)}:m)", /nothing else pays|is paid once/],
  ["mat,spot:0,gold:s.gold+worth(s)", "mat,spot:0", /everything put on the placemat pays/],
  ["{...m,done:s.day,paid", "{...m,by:\"universe\",done:s.day,paid", /crossed off on his side/],
  ["filter(m=>!m.done&&m.by===\"me\"&&m.day===s.day&&!m.old)", "filter(m=>m.by===\"me\"&&m.day===s.day&&!m.old)", /only his own open things/],
  ["filter(m=>!m.done&&m.by===\"me\"&&m.day===s.day&&!m.old)", "filter(m=>!m.done&&m.day===s.day&&!m.old)", /only his own open things/],
  ["filter(m=>!m.done&&m.by===\"me\"&&m.day===s.day&&!m.old)", "filter(m=>!m.done&&m.by===\"me\"&&!m.old)", /only his own open things/],
  ["mat:lay(base.mat,mine.mat,theirs.mat)", "mat:mine.mat", /placemat between two devices|on the placemat twice/],
  ["mine.gold+theirs.gold-base.gold", "Math.max(mine.gold,theirs.gold)", /dust counts once/],
  ["(twice?WHEEL_PAY:0)+same;", "(twice?WHEEL_PAY:0);", /both placemats is paid once/],
  ["(twice?WHEEL_PAY:0)+same;", "same;", /finished once/],
  ["DUST*Math.max(1,deep)", "DUST*deep", /only counts|by depth/],
  ["dust(b)-dust(a)||a-b", "a-b", /most dust comes first/],
  ["all[(all.indexOf(s.menu)+e.by+CARDS)%CARDS]", "(s.menu+e.by+CARDS)%CARDS", /arrows follow/],
  ["+refund-doubled", "-doubled", /outfit is paid once/],
  ["gift(Math.min(mine.days,theirs.days)):0", "0:0", /day gift is paid once|reached the vortex on its own/],
  ["...told,", "", /no statement is lost/],
  ["over=theirsFull&&going(mine.w)", "over=false", /finished on one device|no spoke/],
  ["filter(o=>!twice||o!==theirsFull)", "slice()", /on the tower|finished once/],
  ["...news(mine)]", "...mine.wheels]", /on the tower/],
  ["num(k);for(const k of[\"sel\"", "clean[k]=s[k];for(const k of[\"sel\"", /where a number belongs/],
  [",...lost]", "]", /no spoke is lost/],
  ["...theirs.owned])", "])", /every outfit is kept/],
  ["past:[...s.past,...s.chain.map(c=>({...c,day:s.day}))],", "", /keeps dust and statements/],
  ["if(!own&&(it.days||s.gold<it.price))return s;", "", /never goes below zero/],
  ["owned:s.owned,", "", /day gift comes/],
  ["gold:s.gold,", "", /no second day gift/],
  ["if(s.played>=s.day)return s;", "", /pays once|no second day gift/],
  ["met=s=>depth(s)>0", "met=s=>inside(s)", /told after playing|each day in a row|remembered/],
  ["met=s=>depth(s)>0", "met=s=>s.felt.some(f=>f.g)", /only counts, and its gift/],
  ["met=s=>depth(s)>0", "met=s=>depth(s)>0||wheelsToday(s)>0", /told after playing|each finished wheel pays/],
  ["handed(s)/HANDS", "handed(s)/4", /asked how he feels|mission of the day/],
  ["haul(s).length>0&&!wallet(s)", "haul(s).length>0", /asked how he feels|mission of the day|remembered|days/],
  ["...mine.won,...theirs.won", "...mine.won", /done on both/],
  ["days:s.days,won:s.won,", "days:s.days,", /remembered/],
  ["if(s.played>=s.day)return s;", "if(s.played===s.day)return s;", /a day behind/],
  ["w:s.w,wheels:s.wheels,", "", /waits for the next day|stays in the tower/],
  ["n>s.w.peak?worth(s):0", "worth(s)", /each spot on the wheel pays once/],
  ["gold:s.gold+WHEEL_PAY", "gold:s.gold", /each finished wheel pays/],
  ["s.w??blank", "blank", /unfinished wheel is never lost|only taking a statement back/],
  ["open({...s,w:blank,past:[...s.past,...s.w.spokes.map(c=>({t:c.t,level:s.w.from||s.level,held:true,day:c.day||s.day,want:s.w.want,id:s.w.id??0}))]},1)", "open({...s,w:blank},1)", /only taking a statement back|keeps every statement/],
  ["IN[s.phase]!==\"climb\"&&s.phase!==\"after\"?", "IN[s.phase]!==\"climb\"?", /asks only once/],
  ["base.w&&going(left.w)?", "base.w?", /a new statement/],
  ["1+Math.floor(Math.random()*2**52)", "0", /new statement|of its own|one after it|emptied first/],
  ["1+Math.floor(Math.random()*2**52)", "1", /one after it|started on two devices/],
  ["&&(w?.id??0)===(base.w?.id??0)", "", /a new statement/],
  ["done:s.day,paid:worth(s)", "done:s.day", /handed over on one, is paid once/],
  ["c.want!==undefined&&(c.id??0)===(base.w?.id??0)", "c.want===base.w?.want", /two finished wheels/],
  ["want:isText,id:isNum,g:", "want:isText,g:", /read back exactly|two finished wheels/],
  ["if(n)left.set(name(x),n-1);return !n;", "return !n;", /count again|no statement|lost|two statements|stay two wheels/],
  ["had.delete(c.t)", "false", /finished once|kept once/],
  ["wheel\"?!!s.w?.no", "wheel\"?false", /starting over gives|all ten/],
  ["s.chain.length%CHECK===0&&s.checked<s.chain.length", "false", /never skips a check-in/],
  ["{...s,sel:s.level,phase:s.chain", "{...s,phase:s.chain", /the feeling he left with|never skips/],
  ["on(x)?{...x,old:true}:x", "x", /clears|empty and open|money back/],
  ["[pile(g)]:s[pile(g)].map(x=>on(x)?{...x,old:true}:x)", "[pile(g)]:s[pile(g)].filter(x=>!on(x))", /falls off|undefined|his forever|stays with|take nothing/],
  ["topic:g===\"better\"?\"\":s.topic", "topic:s.topic", /clears the scene|empty and open/],
  ["(!!PILE[g]||x.g===g)&&", "", /only the game he is in/],
  ["haul(s).filter(b=>!b.old)", "haul(s)", /money back|money is back|never spends/],
  ["day:isDay,old:isFlag,want", "day:isDay,want", /read back exactly/],
  ["swept(theirs.buys,mine.buys,base.buys,bill)", "theirs.buys", /stays cleared/],
  ["swept(mine.past,theirs.past,base.past,line)", "mine.past", /stays cleared/],
  ["const i=both.indexOf(n);return i>=0&&both.splice(i,1).length;", "return true;", /still spent on the other/],
  ["extra(mine.buys,base.buys,bill)]", "extra(mine.buys,base.buys,JSON.stringify)]", /his, once/],
  ["menu:g?GAMES.indexOf(g):s.menu", "menu:s.menu", /shows the one he left/],
  ["w.spokes.length<SPOKES", "w.spokes.length<SPOKES-1", /only a full wheel/],
  ["s.played===before(s.day)?", "true?", /missing a day/],
  ["phase:\"link\",checked", "phase:\"link\",gold:s.gold+5,checked", /nothing else pays|only counts, and its gift/],
  ["if(!due)return s;", "", /a stair turns gold once/],
  ['case "link:beat":', 'case "link:move":return {...s,phase:"checkin"};case "link:beat":', /only on every fifth|read back exactly/],
  ["s.felt.some(f=>f.g)&&s.level<=EDGE", "s.level<=EDGE", /a new day starts fresh|the vortex needs a check-in|no second day gift/],
  ["paid=DUST*Math.max(1,deep)", "paid=DUST", /goes on in the vortex|by depth|only counts, and its gift/],
  ["CHECK=5", "CHECK=6", /every fifth|remembered/],
  ["sel:clamp(s.sel+e.by,1,N)", "sel:s.sel+e.by", /stays on the scale|only counts, and its gift|goes on in the vortex/],
  ["{...s,chain,gold:s.gold+paid", "{...s,chain,level:Math.max(1,s.level-1),gold:s.gold+paid", /only a check-in moves you/],
  ["return asks(s,credit(s,met(n)?daily(n):n));", "return asks(s,met(n)?daily(n):n);", /account of a game|first thing is a round|read back exactly/],
  ["earned:s.earned,rounds:s.rounds,", "", /account of a game|new round/],
  ["now=last&&before(d)===last?now+1:1", "now=now+1", /in a row are counted right/],
  ["last&&today&&last>=before(today)", "last", /in a row are counted right/],
  ["last&&today&&last>=before(today)", "last&&last>=before(today)", /Invalid time value/],
  ["return untouched(s,g)&&(".slice(7), "(", /same round|on both devices adds up|nothing new elsewhere/],
  ["Math.max(m,t,m+t-b)", "Math.max(m,t)", /on both devices adds up/],
  ["||n.day!==s.day)return n;", ")return n;", /a new day alone is no round/],
  ["Math.max(m,t,m+t-b)", "m+t-b", /never takes these numbers away/],
  ["day:c.day||s.day,want,id:id??0", "day:s.day,want,id:id??0", /counts for both days/],
  ["Object.hasOwn(v,g)&&isNum(v[g])", "Object.hasOwn(v,g)", /cannot fake these numbers|stays on the scale/],
  ["Math.max(given[g]??0,owed[g])", "given[g]??0", /has earned its dust|written on its statements|one dust for each/],
  ["Math.max(given[g]??0,owed[g])", "(given[g]??0)+owed[g]", /read back exactly|has earned its dust|credited once|credited twice|written on its statements/],
  ["reduce((n,p)=>n+([\"script\",\"pages\"].includes(g)?Math.ceil(amount([p],g)/10):1),0)", "length", /one for ten words/],
  ["s.credited===true?", "false?", /only playing earns dust|read back exactly/],
  ["{pic:crypto.randomUUID()}", "{}", /newest wish hangs first/],
  ["{pic:crypto.randomUUID()}", "{pic:\"00000000-0000-4000-8000-000000000000\"}", /a picture of its own/],
  ["p.pic===it.pic?{...p,old:true}", "p.pic?{...p,old:true}", /only the one he picked/],
  ["c.want,c.g,c.pic,c.n]", "c.want,c.g,c.n]", /the one that comes down/],
  ["pic:v=>typeof v===\"string\"&&", "pic:v=>typeof v===\"string\"||", /cannot name another picture/],
  ["(STAYS.includes(g)||x.day===s.day||", "(g===\"box\"||x.day===s.day||", /starting over clears/],
  ["worth=s=>DUST*Math.max(1,depth(s))", "worth=s=>DUST", /each spot on the wheel pays once/],
  ["return asks(s,credit(s,met(n)?daily(n):n));", "return credit(s,met(n)?daily(n):n);", /asked how he feels/],
  ["felt:[],day:today", "day:today", /a new day starts fresh/],
  ["felt:s.felt,sel:s.level", "sel:s.level", /goes on in the vortex/],
  ["felt:s.felt,sel:s.level,level:s.level,start", "felt:s.felt,start", /goes on in the vortex/],
  ["if(!s.felt.length)return {...s,phase:\"title\"};", "", /today's mission|the day starts with/],
  ["if(clean.w?.no&&!clean.w.from)clean.w.from=clean.level;", "", /knows where it started|read back exactly/],
  ["if(mine.day&&mine.day<theirs.day)mine=dawn(mine,theirs.day);", "", /left open overnight/],
  ["s.since>0&&IN[s.phase]&&", "IN[s.phase]&&", /two when he added something/],
  ["s.phase!==\"after\"?ask(s,true)", "s.phase!==\"after\"?ask(s,false)", /leads out|two when he added something/],
  ["case \"check:esc\":return s.out?leave(s)", "case \"check:esc\":return s.out?leave(feels(s,GAMES[s.menu]))", /only he says how he feels/],
  ["case \"check:enter\":{const n=feels(s,GAMES[s.menu]);", "case \"check:enter\":{const n=feels(s,\"\");", /told after playing/],
  ["level:s.sel,since:0,felt", "level:s.sel,felt", /asked once/],
  ["ask(more,false):more", "ask(more,false):n", /leaving asks|two when he added/],
  ["level=here.length||!there.length?mine.level:theirs.level", "level=mine.level", /the last one is how he feels/],
  ["felt=[...there,...here]", "felt=here", /the last one is how he feels/],
  ["&&(f.g||!there.length)", "", /the day starts once/],
  [".filter(f=>f.day===clean.day)", "", /yesterday's feelings/],
];
const wrong = [];
const mine = breaks.filter((_, i) => i % parts === part - 1);
for (const [from, to, broken] of mine) {
  assert.equal(source.split(from).length, 2, `cannot break "${from}"`);
  let caught = "nothing";
  try { explore(source.replace(from, to)); } catch (e) { caught = e.message.split("\n")[0]; }
  if (!broken.test(caught)) wrong.push(`${from} -> ${to}: caught by "${caught}", expected ${broken}`);
}
assert.deepEqual(wrong, []);
assert.ok(!part || mine.length);
console.log(`ok ${mine.length} of ${breaks.length} deliberate breaks are caught`);
