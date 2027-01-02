---
name: formal-verify
description: Exhaustively check the climb rules (check-ins, chain, vortex gate) over every reachable state. Use after any change to the rules in the page.
---

# Check the rules

`prototype/rules.mjs` takes the real `step` function out of `site/index.html` and explores every state reachable from six starting feelings, with chains of up to 11 links and a two-outfit wardrobe.

It proves, within that bound:

- the feeling always stays on the 22-step scale, one step at a time by key or many at once by dragging
- leaving a climb never skips a check-in, and he comes back to the feeling he left with
- the chain never shrinks during a climb, and no statement is lost when a new climb starts
- one feeling runs through all twelve games. Only his own answer moves it: to the first question of the day, which comes before the first game whichever it is, to a check-in, or on a full wheel
- he is asked when a goal is full (five wishes, five things handed over, all money spent, a page) and when he leaves a game he added something to, once for what he added. A full wheel asks itself and never twice, one left at the question it used to ask knows where it started, and starting a wheel over on a new day asks first too. Skipping changes nothing, leaving without adding anything or switching straight to another game asks nothing
- only an answer given after playing opens the vortex, from Contentment up. The first answer of the day alone never does
- every fifth statement asks how you feel, and a check-in can never open at any other time
- gold dust is never lost and is kept in hundredths, of which the screen shows whole ones. Everything he adds pays in every game, also before the mission of the day is done. Every good thing, in every game, pays 1 outside the vortex and by vortex depth inside it (Contentment 1, Joy 7). A stair turns gold once, a 17 second beat turns every waiting stair gold however fast they came, and neither a beat nor a check-in pays
- the mission of the day is done by a feeling from Contentment up, told after playing any game, and by nothing else, also not by a full goal. Over 40 days in a row each day pays its gift once (20 dust, up to 50 from the seventh day in a row), a new day keeps dust and statements, and a missed day takes nothing away
- an outfit costs its price, is kept forever, and dust never goes below zero
- the vortex can be reached
- on the focus wheel only a full wheel is stacked, each spot pays once and each finished wheel pays 5, finished wheels stay in the save forever (the game shows only the ones of today, its card counts all), an unfinished wheel survives a new round and a new day, and both games share one day gift (every state up to two finished wheels)
- on the placemat writing a thing down pays whoever takes it, and handing over or doing his own thing later pays once more, only once, only his own open things of today can be picked, and no thing is ever deleted from the save (every placemat up to five things over three days)
- in the prosperity game he never spends more than he has, Enter alone never spends, each day he plays brings 1,000 more, every purchase pays the same, and what he bought is never lost (up to four purchases a day over three days)
- in the games of one line at a time (Wouldn't it be nice, Which feels better, Creation box, Segment intending, Let it fall through, and the wishes of the vision board) every line is kept with his good things under its game and pays, and after a better thought the next one can follow at once (every state with up to seven lines per game over two days)
- in Scripting every word he adds is kept in order, every ten words pay (rounded up for each passage), a long passage is cut after a sentence into pieces that survive a reload, starting over gives a blank page, and only 250 words in one day ask for a check-in (every way of up to six steps over two days with short, long and empty passages)
- from the middle of any game every other game is one step away and Esc leads out of every screen, every game waits as he left it (a climb also at a check-in that was due), and starting over empties only the game he is in and takes no dust, statement, purchase or mission (every way of up to four steps from a save with all twelve games open)
- when two devices play on from the same save, combining them keeps every statement (also one taken back on the other device), wheel, spoke and outfit, and counts dust, the day gift, a shared outfit, a shared wheel and a shared placemat thing once, also when each device reached the vortex on its own. Every feeling told today on either device counts once, and the last one is how he feels (every pair of up to four moves against a seventh of the others, from ten saves), what was bought on either device is kept once, and what was cleared away on one stays cleared
- every bit of dust and every round is counted for the game he played, a round starts when something is put into an empty game and never by a new day alone, days in a row are counted right across months and gaps, a wheel over two days counts for both, two devices add up, a tab with an older version never takes these numbers away, and an older save starts with at least a round for every day it remembers and with the dust everything in it pays today, credited once, when that save is first read (reading it from the browser is a line outside the rules, the `streaks` scene covers that), without touching the purse, and without taking anything from what two devices each added since (a wheel still open from before then has no day of its own yet). Known limits: when two devices play on with one open wheel and one of them starts it over, a statement can lie in his list twice, or equal words on it can end up there once (the dust shown for the wheel can then be a little low. Random play finds the same as in `15ea921`). Telling equal words apart would need a number on every statement. And a day gift reached on two devices separately is paid once but shows in the numbers of each device's game
- on the vision board every wish pays and has a picture number of its own, three in a day ask for a check-in, only the one he picked comes down, the board stays overnight, and what he took down on one device is the one that comes down on the other
- the choice of games shows the game with the most dust first and equal ones in their old order, Streaks, Wardrobe and Settings stay last, and the arrows walk along the cards as they are shown (so a check reaches a game with `go`, never with a fixed number of arrows)
- what he lets go of is never in the state that gets saved: not the name of a pendulum and not a morning page. Only his last line is kept and pays, a page one for every ten words with the number of words beside it, 250 words in a day ask for a check-in, and a save left in the middle starts again at the first question (every state with up to four lines over two days)
- the time he played adds up game by game, pays nothing, survives a new day, a new round and a reload, and adds up between two devices, also when nothing else happened on one of them. When the clock runs is a line of the page, which the `letgo` scene covers, like the page leaving alone what another tab saved and handing nothing to the next person who signs in
- a doctored save can only bring in numbers, known words and plain lists

It then breaks the rules in many ways on purpose (the `breaks` list) and confirms each break is caught.

It does not cover drawing, timing or saved progress. The verify skill covers those.

The phone app (`app/`) is built from the same page, so it plays by the same rules. What `window.App` does there (the copy of the save, listening, photos, music, the reminder, vibrations) is outside the rules and is checked by `app/check.mjs`.

1. Change the rules in `site/index.html`.
2. Update the assertions if the intended rules changed.
3. Push. The nineteen `rules` jobs in `.github/workflows/play.yml` run the check, 0/18 with the real rules and the others each with an eighteenth of the deliberate breaks. All nineteen must be green. A new break is often caught by a check that runs earlier than the one it was written for (`seenIn` in `explore` shows the order). That is fine: name that message in the break too.
4. A failure names the broken rule. Decide whether the rule or the page is wrong before editing either.

Last confirmed: commit `e2de224`, the published version, nineteen green `rules` jobs in run 53302722945 (later runs are listed under Actions). The first version with the phone app, `1fa41e2`, left the rules as they were and had nineteen green `rules` jobs too, in run 53310704866. The review fixes after `5025f85` (the copy of the save, the reminder, the microphone) touch only `app/`, not the page. The rules were green again at `5bfbe16`, nineteen jobs in run 53327414134. Changes to `app/check.mjs` alone only change how the phone app is tested. To see whether the rules moved since, diff the part of `site/index.html` from `const fresh=` to `const KEY=` against that commit. If it is unchanged, the result still holds.
