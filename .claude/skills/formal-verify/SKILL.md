---
name: formal-verify
description: Exhaustively check the climb rules (check-ins, chain, vortex gate) over every reachable state. Use after any change to the rules in the page.
---

# Check the rules

`prototype/rules.mjs` takes the real `step` function out of `site/index.html` and explores every state reachable from five starting feelings, with chains of up to 11 links and a two-outfit wardrobe.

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
- on the placemat handing over pays, a done thing pays once more and only once, keeping pays nothing, and nothing falls off it (every placemat up to five things over three days)
- when two devices play on from the same save, combining them keeps every statement (also one taken back on the other device), wheel, spoke and outfit, and counts dust, the day gift, a shared outfit, a shared wheel and a shared placemat thing once (every pair of up to four moves against a seventh of the others, from three saves)
- a doctored save can only bring in numbers, known words and plain lists

It then breaks the rules thirty-seven ways on purpose and confirms each break is caught.

It does not cover drawing, timing or saved progress. The verify skill covers those.

1. Change the rules in `site/index.html`.
2. Update the assertions if the intended rules changed.
3. Push. The `rules` job in `.github/workflows/play.yml` runs the check.
4. A failure names the broken rule. Decide whether the rule or the page is wrong before editing either.

Last confirmed: commit `701bfc6`, green `rules` job in run 52540690826 (later runs are listed under Actions). To see whether the rules moved since, diff the part of `site/index.html` from `const fresh=` to `const KEY=` against that commit. If it is unchanged, the result still holds. Changed since then: crossing off his own placemat things (`mat:keep` with an empty box), the two-device fixes for it, starting a focus wheel over (`home:new`) and how two devices combine it (`merge`). Both have checks here, to be confirmed by the next green `rules` job.
