---
name: formal-verify
description: Exhaustively check the climb rules (check-ins, chain, vortex gate) over every reachable state. Use after any change to the rules in the page.
---

# Check the rules

`prototype/rules.mjs` takes the real `step` function out of `prototype/climb.html` and explores every state reachable from five starting feelings, with chains of up to 11 links and a two-outfit wardrobe.

It proves, within that bound:

- the feeling always stays on the 22-step scale, one step at a time by key or many at once by dragging
- the chain never shrinks during a climb, and no statement is lost when a new climb starts
- only a confirmed check-in moves you on the scale
- only a confirmed check-in opens the vortex, with at least 5 statements and Optimism or higher
- every fifth statement asks how you feel, and a check-in can never open at any other time
- gold dust is never lost, every statement pays by chain length and vortex depth (Contentment and up), a stair turns gold once, a 17 second beat turns every waiting stair gold however fast they came, and a check-in never pays
- over 40 days in a row each day pays once, a new day keeps dust and statements, and a missed day takes nothing away
- an outfit costs its price, is kept forever, and dust never goes below zero
- the vortex can be reached
- on the focus wheel only a full wheel is stacked, each spot and each wheel pays once, finished wheels stay forever, an unfinished wheel survives a new round and a new day, and both games share one day gift (every state up to two finished wheels)

It then breaks the rules twenty-one ways on purpose and confirms each break is caught.

It does not cover drawing, timing or saved progress. The verify skill covers those.

1. Change the rules in `prototype/climb.html`.
2. Update the assertions if the intended rules changed.
3. Push. The `rules` job in `.github/workflows/play.yml` runs the check.
4. A failure names the broken rule. Decide whether the rule or the page is wrong before editing either.

Last confirmed: commit `1c79f0c`, green `rules` job in run 52492080277. To see whether the rules moved since, diff the part of `prototype/climb.html` from `const fresh=` to `const KEY=` against that commit. If it is unchanged, the result still holds.
