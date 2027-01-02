# Gratitude Streak

Twelve small gratitude games in one browser page. A little round creature climbs and flies with every good thing you write down. Every good thing you add earns him gold dust, in every game. All games share one emotional scale: you say how you feel before the first one and when a game is done, and the next game starts from there. From Contentment up you are in the vortex, where every good thing pays more, in every game. Playable with the keyboard alone, and by touch on a phone.

The games are inspired by the processes of Abraham Hicks. "Let it fall through" comes from Vadim Zeland's Transurfing, and Morning Pages from Julia Cameron's "The Artist's Way". This is a fan project and has no connection to any of them or their publishers.

| Game | What you do |
|---|---|
| Gratitude streak | Chain grateful thoughts and climb the emotional scale into the vortex |
| Focus wheel | Turn one worry around with twelve statements, and stack the wheels |
| Placemat | Hand your to-do list over to the Universe, a new one every day |
| Prosperity game | Spend pretend money on things you love, more every day |
| Wouldn't it be nice | Easy wishes that float up as lanterns |
| Which feels better | Step up to a better feeling, one thought at a time |
| Creation box | Fill a box with everything you'd love |
| Segment intending | Say how you want the next part of your day to go |
| Scripting | Speak or type a page of your dream life as if it is already real, and watch it appear |
| Vision board | Say what you'd love, and a picture of it is painted and hung on your board |
| Let it fall through | Name what pulls at you, hold the key while you declare that it gets no energy, and say where that goes instead |
| Morning Pages | Empty your head onto a page that flies away, and keep one line about today |

Switch between them at any time, every game waits where you left it, and each can be started over without losing anything. Get into the vortex in any of them and the day's mission is done, and nothing else finishes it. The choice of games shows today's way on the scale and which game lifted you how far. Days in a row earn outfits. The choice of games is sorted by the dust each game earned, and shows how often and how long you played each one, the dust it earned and its longest row of days, and the Streaks page shows them all together.

## Play it

There is no public website yet. To play on your own computer, download this repository and serve the `site` folder:

```
npx serve site
```

Then open the address it prints. Everything works like this except the pictures of the vision board, which need the server below. The page needs the internet for its 3D library, its font and the music.

## Where your words are kept

Played like this, everything you write stays in your own browser. There is no account. Clearing the browser's data clears the game.

What you let go of is not kept at all: the name of a pendulum is never saved, and a morning page only waits in its browser tab until you let it go. The save gets the number of words and your last line.

`site/_worker.js` is optional. On Cloudflare Pages it adds a save that follows one person across their devices, behind a Cloudflare Access sign-in, dictation through Cohere, which receives the recording, and the vision board's pictures. For those the wish is painted by a model on Cloudflare Workers AI (binding `AI`) and the picture is kept in an R2 bucket (binding `PICTURES`) under the player's name, 20 a day for each player and 90 for everyone together. A picture taken down stays in the bucket. The database tables are in `schema.sql`.

The page loads Three.js from jsDelivr, a font from Google and music through YouTube's player (the game's playlist, or your own from Settings), so those services see a visit.

## How it is built

`site/index.html` is the whole game, without a build step. `prototype/play.mjs` plays every game in a real browser on GitHub Actions and takes pictures. `prototype/rules.mjs` checks the rules over every state it can reach, then breaks them on purpose to prove the check notices.

MIT license.
