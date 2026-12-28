import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const page = readFileSync("prototype/climb.html", "utf8");
const constants = page.match(/^const N=.*$/m)[0];
const looks = page.match(/^const LOOKS=.*$/m)[0];
const rules = page.slice(page.indexOf("const fresh="), page.indexOf("const KEY="));
const { fresh, inside, step } = new Function(`${constants}${looks}${rules};return{fresh,inside,step}`)();

const LONGEST = 13;
const events = [
  { type: "enter", text: "x" }, { type: "enter", text: "  " }, { type: "held" }, { type: "esc" },
  { type: "move", by: 1, empty: true }, { type: "move", by: -1, empty: true }, { type: "move", by: 1, empty: false },
];
const id = (s) => [s.phase, s.sel, s.level, s.chain.length, s.checked].join();
const starts = [1, 5, 6, 14, 22];
let states = 0, opened = 0;
for (const start of starts) {
  const first = step(fresh({ sel: start }), { type: "enter", text: "" });
  const seen = new Set([id(first)]), queue = [first];
  for (const s of queue) {
    states++;
    opened += inside(s);
    assert.ok(s.level >= 1 && s.level <= 22 && s.sel >= 1 && s.sel <= 22, "feeling stays on the scale");
    assert.ok(!inside(s) || (s.checked >= 9 && s.level <= 5), "vortex needs 9 links and a high check-in");
    for (const e of events) {
      const n = step(s, e);
      if (n.phase === "title") { assert.equal(s.phase, "finish", "only finishing ends a climb"); continue; }
      assert.ok(n.chain.length >= s.chain.length, "the chain never shrinks during a climb");
      if (n.level !== s.level) assert.ok(s.phase === "checkin" && e.type === "enter", "only a check-in moves you");
      if (!inside(s) && inside(n)) assert.ok(s.phase === "checkin" && e.type === "enter", "only a check-in opens the vortex");
      if (n.chain.length > LONGEST || seen.has(id(n))) continue;
      seen.add(id(n));
      queue.push(n);
    }
  }
}
assert.ok(opened > 0, "the vortex can be reached");
console.log(`ok rules: ${states} states, chains up to ${LONGEST}`);
