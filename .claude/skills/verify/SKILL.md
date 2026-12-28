---
name: verify
description: Play the gratitude game by keyboard in a real browser on GitHub Actions and inspect the screenshots. Use after any change to the page.
---

# Verify the game

Never run the browser on the shared server. GitHub Actions runs it.

1. Commit and push to `main`. `.github/workflows/play.yml` starts one job per look.
2. `prototype/play.mjs` plays each look using only the keyboard:
   - starts at Discouragement and adds three thoughts
   - checks in higher, then lower, and confirms the chain is unchanged
   - confirms nine links alone do not open the vortex, and that a high check-in does
   - confirms no request leaves the page while typing thoughts
   - for the stairs look, waits 17 seconds for a gold link and reloads to confirm progress survives
3. Read the run result once with `gh api "repos/valentinyeo/gratitude-booster/actions/runs?per_page=1"`.
4. Download the pictures with `gh run download <run-id> -R valentinyeo/gratitude-booster -D <empty dir>`.
5. Open every picture. Check that the creature, chain, scale and vortex are visible, and that no text is clipped or overlapping.
6. A green run without looking at the pictures does not count as verified.
