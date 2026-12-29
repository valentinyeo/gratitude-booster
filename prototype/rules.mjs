import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const page = readFileSync("prototype/climb.html", "utf8");
const constants = page.match(/^const N=.*$/m)[0];
const wardrobe = `const WARDROBE=[{id:"a",slot:"body",price:20},{id:"b",slot:"head",price:60}];`;
const rules = page.slice(page.indexOf("const fresh="), page.indexOf("const KEY="));

const LONGEST = 11;
const events = [
  { type: "enter", text: "x" }, { type: "enter", text: "  " }, { type: "beat" }, { type: "esc" }, { type: "shop" },
  { type: "move", by: 1 }, { type: "move", by: -1 },
];
const due = (s) => s.chain.filter((c) => !c.held).length;
const id = (s) => [s.phase, s.sel, s.level, s.chain.length, s.checked, due(s), s.beats % 4, s.pick, s.owned, s.wear.body, s.wear.head, s.gold >= 20, s.gold >= 60, s.phase === "shop" && s.back].join();
const said = (s) => s.past.length + s.chain.length;

function explore(source) {
  const { fresh, inside, step } = new Function(`${source};return{fresh,inside,step}`)();
  let states = 0, opened = 0;
  for (const start of [1, 5, 7, 8, 14, 22]) {
    const first = step(fresh({ sel: start }), { type: "enter", text: "" });
    const seen = new Set([id(first)]), queue = [first];
    for (const s of queue) {
      states++;
      opened += inside(s);
      assert.ok(s.level >= 1 && s.level <= 22 && s.sel >= 1 && s.sel <= 22, "feeling stays on the scale");
      assert.ok(!inside(s) || (s.checked >= 5 && s.level <= 5), "the vortex needs a check-in");
      assert.ok(s.phase !== "checkin" || (s.chain.length && s.chain.length % 5 === 0), "check-ins open only on every fifth statement");
      for (const e of events) {
        const n = step(s, e);
        assert.ok(said(n) >= said(s), "no statement is ever lost");
        const bought = n.owned.length - s.owned.length, price = bought && [20, 60][s.pick];
        assert.ok(n.gold >= 0, "dust never goes below zero");
        assert.ok(bought >= 0 && s.owned.every((o) => n.owned.includes(o)), "an outfit is his forever");
        if (bought) assert.ok(s.phase === "shop" && e.type === "enter", "only Enter in the wardrobe buys");
        assert.ok(n.gold >= s.gold - price, "gold dust is never lost");
        if (n.chain.length > s.chain.length) {
          const deep = s.checked && s.level <= 7 ? 8 - s.level : 0;
          assert.equal(n.gold - s.gold, (10 + 5 * Math.floor(s.chain.length / 5)) * (1 + deep) + (n.chain.length % 10 ? 0 : 10 * n.chain.length), "statements pay by chain and by depth");
        }
        else if (bought) assert.equal(s.gold - n.gold, price, "an outfit costs its price");
        else assert.equal(n.gold - s.gold, e.type === "beat" && n !== s ? 10 * due(s) + (n.beats % 4 ? 0 : 40) : 0, "a beat pays every statement in it, and nothing else pays");
        if (e.type === "beat" && !due(s)) assert.equal(n, s, "a stair turns gold once");
        if (e.type === "beat" && s.phase === "link") assert.equal(due(n), 0, "a beat turns every waiting stair gold, however fast they came");
        if (n.phase === "title") { assert.equal(s.phase, "finish", "only finishing ends a climb"); continue; }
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
  return states;
}

const source = constants + wardrobe + rules;
console.log(`ok rules: ${explore(source)} states, chains up to ${LONGEST}`);

const breaks = [
  ["past:[...s.past,...s.chain],", "", /no statement is ever lost/],
  ["if(!own&&s.gold<it.price)return s;", "", /never goes below zero/],
  ["owned:s.owned,", "", /his forever/],
  ["gold:s.gold,", "", /gold dust is never lost/],
  ["phase:\"link\",level:s.sel,checked", "phase:\"link\",gold:s.gold+5,level:s.sel,checked", /nothing else pays/],
  ["if(!due)return s;", "", /a stair turns gold once/],
  ["HELD_PAY*due", "HELD_PAY", /a beat pays every statement/],
  ['case "link:esc":', 'case "link:move":return {...s,phase:"checkin"};case "link:esc":', /only on every fifth/],
  ["s.checked&&s.level<=EDGE", "s.level<=EDGE", /the vortex needs a check-in/],
  ["*(1+deep)", "", /by chain and by depth/],
  ["CHECK=5", "CHECK=6", /every fifth/],
  ["sel:clamp(s.sel+e.by,1,N)", "sel:s.sel+e.by", /stays on the scale/],
  ["{...s,chain,gold:s.gold+paid", "{...s,chain,level:Math.max(1,s.level-1),gold:s.gold+paid", /only a check-in moves you/],
];
for (const [from, to, broken] of breaks) {
  assert.equal(source.split(from).length, 2, `cannot break "${from}"`);
  assert.throws(() => explore(source.replace(from, to)), broken);
}
console.log(`ok all ${breaks.length} deliberate breaks are caught`);
