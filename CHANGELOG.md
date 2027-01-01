# Agent City changelog

What is live, newest first. Rules (when to raise the number, this exact entry shape): `AGENTS.md`, "Versions".
The live number is `VERSION` in `public/office2d/config.js`; `/published.json` shows it as `"version"`.

## v1.3 · 2027-01-01 · Claude (DPro)
- What: the lounge is a chess corner. Two bots sit at a bigger coffee table (the lamp stays) and play real games: full rules, 1 to 10 seconds of thought per move, hands that carry the pieces, taken pieces beside the board. A third seat for watching; visitors take an empty chess seat.
- What: a dark carpet with a quiet circuit pattern replaces the sage and rust rug.
- What: every bot has one size for its place in the room, in every pose and direction; heads and scarves no longer jump when a bot turns, stands up, sits down or walks.
- What: the football board is 20% bigger; it shows `Mon 1/4` and `4:25` (no AM / PM) in letters that fill it.
- What: new background music ("AC Music", 1 h 43 min, loops); the old track is gone.
- What: desks, chairs, monitors and the lounge are drawn from settings. Bot Deck's City tab on David's PC chooses who is shown, seats, characters, outfit colours, desk designs, light strips, carpet, table and board.
- Files: public/office2d/{main,config,banner,office,office-settings,furniture,lounge,chess}.js, public/office2d/index.html, public/audio.js, public/gallery/items.json, public/office2d/art (music/ac-music.mp3, empty-room plates, bots/lounge, props/chair.png, props/lounge-props.webp, turning sheets cleaned, layout.json, pack.json; old chair patches and furniture masks removed), portable/art/{scene.js,run-scene.js,lounge_bodies.py}, portable/{test-chess,test-motion}.js, AGENTS.md
- Checks: test-chess PASS (published move counts, full games); test-motion PASS (0 jumps); art-pack check PASS; lite mode PASS on DPro; real TV NOT VERIFIED

## v1.2 · 2026-12-03 · 14. Dashboards
- What: the lounge uses design B (round shag rug, pouf bean bags, small lamp table) as the default, with the two dishes under the table removed. Office chairs stay as they were.
- What: Shopper has a smooth high ponytail (hair C) that matches the other bots. Shopper and any new parent bot with no desk sit in the lounge's 3 bean bags; extras stand nearby if the bags are full. At least one or two other desk bots visit and sit in the lounge every minute, then walk back.
- What: a seated bot's head stays at one height through a turn, including the first frame from the resting pose (the rest bust now uses the same front-collar anchor as the turn frames).
- Files: public/office2d/main.js, public/office2d/config.js, public/office2d/art/layout.json, public/office2d/art/room/plate-*.webp, public/office2d/art/room/nochair-*.webp, public/office2d/art/room/masks/{bag-r,bag-b,bag-m,table}-mask.png, public/office2d/art/bots/front/f11.png, public/office2d/art/bots/back/w11.png, public/office2d/art/bots/turning/turn-heads.webp, public/office2d/art/bots/walking/walk-side.webp, bin/shopper-hair.py, design/shopper-hair/, CHANGELOG.md
- Checks: node portable/check.js; node bin/art-pack.js check

## v1.1 · 2026-12-02 · 14. Dashboards
- What: the version number in the bookcase clock is bigger and bolder (800 weight, about a third of the digit height), shifted right of the minutes so the whole number sits inside the glass and clear of the last digit and the A / P. The live number stays 1.1.
- What: the city is fully night at 19:00: dusk starts at 17:00 (night 50% at 18:00), golden hour ends by 19:00, and the live sky has evening steps at 17, 18 and 19 that fade in over the 10 minutes before each hour, so 19:00 on the real clock is dark.
- What: the default foreground plants are a cluster of three cartoon monsteras in terracotta pots in each front corner (`?plants=d`), dimmed to the room light, with the right-hand group arranged around the lofi button. A / B / C and the old round 11 pair stay available with `?plants=`.
- What: the kitchen Bears board no longer says "vs"; the opponent logo stays the same size, the date and kickoff time are 30% larger, and the writing is drawn at 6× plate resolution in 1-pixel strips so it stays sharp on the slanted wall.
- Files: public/office2d/time.js, public/office2d/main.js, public/office2d/banner.js, public/office2d/config.js, public/office2d/art/pack.json, public/office2d/art/README.md, public/office2d/art/props/plant-{a,b,c}-{left,right}.png, public/office2d/art/props/plant-d-{tall,lean,small}{,-flip}.png, public/bears-logos/jax.png, bin/bears.js, bin/pages-build.sh, portable/rebuild.js, CHANGELOG.md
- Checks: node --check main.js, config.js, time.js, banner.js PASS; nightMix(17)=0, (18)=0.5, (18.5)=0.84, (19)=1, (19.5)=1 PASS; art-pack check PASS (81 files); browser previews in /workspace/tmp/round12/final-*.png

## v1.1 · 2026-12-01 · Claude (DPro)
- What: ↻ no longer rings the Grok usage routine on presses where the shared computer is awake (the workflow waits 300 s, was 105 s).
- What: ↻ refreshes usage the token-lean way: the Claude ping is skipped while its reading is under 10 min old and uses the `haiku` alias (the old fixed model id could stop working); the Grok usage routine is rung only when the newest Grok reading is over 60 min old. Each ping's outcome is logged.
- What: the right-wall "time" bars count down to the fixed weekly resets on the viewer's own clock (Grok Thursday 8:30 pm, Claude Friday 7:00 pm, Bangkok), with no model or data file involved. A usage reading older than the last reset shows `–`.
- What: the $tonks monitor says the snapshot's date (for example `11/28`) instead of `today` when the portfolio is stale.
- What: the $tonks total is shown in hundred-thousands with two decimals and no unit: 206k shows as `2.06`, 500k as `5.00`.
- What: the version number `1.1` in small type inside the bookcase clock, above the A / P; `/published.json` carries `"version"`; this changelog and the Versions rules in AGENTS.md.
- Files: .github/workflows/refresh.yml, .github/workflows/publish.yml, lib/pages-refresh.js, bin/claude-run.sh, bin/claude-rl-filter.js, bin/pages-pull.sh, public/office2d/config.js, public/office2d/main.js, public/office2d/screens.js, AGENTS.md, CHANGELOG.md, CLAUDE_HANDOFF.md, DASH1.md
- Checks: node --check on every changed .js PASS; bash -n on the changed .sh PASS; reset-time and freshness-gate unit tests PASS (on DPro); browser preview on DPro (portable/serve.js, live state of 2026-11-30) PASS: `1.1` inside the clock above the P, GROK 85 / 31, CLAUDE – / 45, $tonks `2.06` dated "11/28", no console errors except bears.json (preview only).

## v1.0 · before 2026-12-01
- Everything live up to main 473702e (2026-11-30): the painted office, the art pack, ↻ via GitHub, the Bears banner, the gallery. Earlier history: `git log`, `docs/handoff/`.
