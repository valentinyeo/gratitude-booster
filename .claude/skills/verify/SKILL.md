---
name: verify
description: Play the gratitude game by keyboard and by touch in a real browser on GitHub Actions and inspect the screenshots. Use after any change to the page.
---

# Verify the game

Never run the browser on the shared server. GitHub Actions runs it.

1. Commit and push to `main`. `.github/workflows/play.yml` runs every scene from `prototype/play.mjs` at the same time.
2. The scenes use only the keyboard, except the phone ones, `hear` and parts of `script`. They open the page over http, because a file:// page loses its saved state on some reloads:
   - `climb`: every statement moves him one stair, check-in comes after five, a high check-in opens the vortex, and nothing typed leaves the page
   - `feeling`: one feeling through several games in a day. The first game asks, Enter alone never answers, a full goal and leaving ask again, skipping changes nothing, Contentment finishes the day, the vortex pays more in the box too, and the choice of games shows the way on the scale
   - `edge`: the vortex starts at Contentment, shows itself on the stairs, and pays more the deeper he is, while a statement outside pays 1
   - `momentum`: quick statements all turn gold together after 17 seconds, 68 seconds are celebrated, and neither pays dust
   - `places7`, `places4`, `places1`: the painted places at Contentment, Positive expectation and Joy, changing by themselves
   - `wardrobe`: every outfit, buying, being short of dust, and outfits surviving a reload
   - `daily`: a new day wraps up the last session, statements alone don't finish the day, the vortex does and pays the day gift once, the start screen shows the last seven days as swirls, and a missed day restarts the row
   - `powers`: the streak powers at 15, 25, 40 and 50 statements
   - `faces`: pictures of his face from Fear to Joy
   - `long`: a 32-stair climb, all rewards, the jump history, the full statement list, and a lower check-in that keeps every stair
   - `sound`: listens to the real audio output for each statement and each step up or down the scale, and checks that Shift Tab turns it off
   - `music`: with a stand-in player, the playlist starts on the first key, Tab and Shift Tab switch music and effects separately, the choice survives a reload, leaving the tab pauses the music, and Settings can change that
   - `tunes`: with the stand-in player, his own YouTube playlist or video from Settings and from the phone's menu. Every kind of link, a wrong one, a private one, one that never answers, a link that stopped working since, and back to the game's music. What the real player says to his own video is only written down by `youtube`
   - `bright`: with a stand-in for the AI inside Chrome, nothing downloads before he turns it on, each statement gets a brighter version in the empty box, ↑ takes it, his own words are never replaced, and nothing leaves the page. It does not prove how good the real AI's words are
   - `mat`, `matphone`: the placemat by keyboard and by touch. Everything he writes down pays 1, what is handed over is done with, his own thing can be crossed off or handed over later for the same 1 dust, every day has a new, empty placemat, and long lists stay readable. On the phone the notes stand beside him, every note is shown or counted in "+N more", and the card and the list open and close by touch
   - `rich`, `richphone`: the prosperity game by keyboard and by touch. Enter alone never spends, a price that is too high stays in the box, every purchase pays the same, a new day brings 1,000 more, and everything he bought stands in his world and in the list
   - `lines`, `linesphone`: Wouldn't it be nice, Which feels better, Creation box and Segment intending, by keyboard and by touch. Every line pays 1 outside the vortex, five of them ask how he feels and Enter alone never answers that, a better thought counts at once without a question, going back keeps his words, and three parts of a day ask how he feels, which then finishes the mission
   - `script`, `scriptphone`: a page of his dream life, typed and spoken, on the computer and by touch. The recording is cut at a pause and written down while he speaks on, a late first answer keeps its place, a failed part is kept and tried again, leaving keeps his words, unadded text survives a reload, and every ten words pay 1. The voice is a tone and Cohere a stand-in, so it does not prove how well a real voice is understood
   - `hear`: dictation by touch, with the test browser's own beeping microphone, the real server code and a stand-in for Cohere. The music waits, the words land in the box unsent, every refusal is explained, and leaving stops the microphone. It does not prove how well Cohere understands real speech
   - `save`: the real save service on SQLite with a stand-in sign-in. It refuses forged sign-ins, takes over the old page's progress once, combines two devices, survives a lost answer and a lapsed sign-in, and keeps two people apart, each on their own computer and in one browser
   - `youtube`: loads the real YouTube player. It does not prove playback, because YouTube may refuse GitHub's servers. Read the `player says` line and the picture
   - `moving`: the world moves by itself, a stair turns gold after 17 seconds, and progress survives a reload
   - `phone`: a whole round by touch at 412 px, with the keyboard open, on smaller phones and on its side. Nothing may leave the screen, nothing that floats may cover anything else, and every button answers a thumb over 44 px. While he plays, leaving is only the small arrow at the top. Every view of the full screen Menu (games, statements, feelings with the jumps, more) is checked on five screen sizes with a five digit purse, and the install button is pressed
   - `install`: the full Chrome must offer to install the game as an app, and must not without the app description. A real install is not covered: that needs a real phone
   - `streaks`: the choice of games in the whole window on four computer and five phone sizes, the numbers of every game from an older save and after playing, the arrows by row, the game with the most dust first, and the Streaks page with its squares, there and back by key, mouse and touch
   - `board`, `boardphone`: the vision board by keyboard and by touch, with the real server code, a stand-in painter and a stand-in shelf. The wish hangs there and pays at once, the picture follows, a picture that fails or is over the day's limit is told and can be painted later, nobody sees or paints for someone else, never more than 20 a day each and 90 together, and a tab from an older version neither reads nor writes the save and joins again after a reload. It does not prove how good the real pictures are
   - `wheel`: the focus wheel from the choice of games to a finished wheel on the tower of the day, which starts empty every day while the card counts all wheels, with a statement taken back, a reload and the other game in between. Enter alone never answers how a full wheel feels, and a wheel can be started over without losing a statement, from the choice of games or right on the wheel with a second press
   - `wheelphone`: the focus wheel by touch, with the same screen and button checks as `phone`
   - `letgo`, `letgophone`: Let it fall through and Morning Pages by keyboard and by touch. Only holding the key or the button until every word is lit declares, a short press or the key still down from naming it doesn't. The name and the page are in no browser store and in no online save, late dictated words go to the game they were spoken in, and the clock of a game stands still on the choice of games, on another tab and after a minute and a half without a key
   - `switch`, `switchphone`: leaving every game in the middle, coming back to it as it was (also to an open check-in and into the vortex), and starting every game over without losing dust, statements or the mission. On the computer with the two buttons at the top and the keyboard, on the phone from the first view of the Menu, checked on six screen sizes
3. Read the run result once with `gh api "repos/valentinyeo/gratitude-streak/actions/runs?per_page=1"`.
4. Download the pictures with `gh run download <run-id> -R valentinyeo/gratitude-streak -D <empty dir>`.
5. Open every picture. Check that the creature, stairs, jump history, statement list and vortex are visible, and that no text is clipped or overlapping.
6. A run around midnight UTC can fail in a scene that reloads, because the game rightly starts a new day. Look at the time of the failure, then run that job again.
7. A green run without looking at the pictures does not count as verified.

## The phone app

`.github/workflows/app.yml` runs when `app/` or the page changes, four jobs at the same time:

- `page`: builds the app's page out of `site/index.html` and plays it with `app/check.mjs`. Every game opens and the back button leads out of it, nothing is asked from the internet, the save survives an emptied web view and a hard stop, and the reminder, vibrations, music, dictation and own photos are played with stand-ins for the phone
- `android`: builds the release app, checks that it may not use the internet, and plays one round on an emulator with `app/phone.sh`, which taps by position and keeps a picture of every step. It stops when the keyboard doesn't come up, but only the pictures show that the whole round was played
- `iphone`: builds for the simulator and plays the same round there. `iphone-real` builds for a real iPhone, without a signature

Look at the pictures of all of them. None of this proves real speech recognition, a real vibration, a reminder that arrives or how the music sounds: that needs a real phone.
