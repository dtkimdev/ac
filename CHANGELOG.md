# Agent City changelog

What is live, newest first. Rules (when to raise the number, this exact entry shape): `AGENTS.md`, "Versions".
The live number is `VERSION` in `public/office2d/config.js`; `/published.json` shows it as `"version"`.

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
