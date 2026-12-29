# Gratitude Booster

A keyboard-only browser game. You chain grateful thoughts, check in with how you feel, and climb the 22-step emotional guidance scale into the vortex.

`site/index.html` is the whole game, still a prototype. The real one will be built on Rat Stack. `site/_worker.js` keeps each player's save in Cloudflare D1, behind a Cloudflare Access sign-in. `prototype/play.mjs` plays the game by keyboard on GitHub Actions and saves screenshots. `prototype/climb.html` is the old address, which hands its progress over to the new one.

Thoughts are saved in the browser and in the player's own account, one row per day, so every day is a backup. They go nowhere else.

The game is live at https://gratitude-booster.pages.dev, behind the sign-in. After a green run, publish it with `wrangler pages deploy site --project-name gratitude-booster --branch main --no-bundle`. The database tables are in `schema.sql`.
