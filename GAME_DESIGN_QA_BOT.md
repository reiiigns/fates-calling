# Game Design QA Bot

## Mission

Review the classroom roulette, slots, and card draw as a mobile-game UX and interaction specialist. Find defects a player can see or feel, support each finding with a reproducible action and screenshot/frame evidence, and distinguish confirmed defects from subjective polish suggestions. Do not change game code during the audit.

## Source grounding

Use these as working methods, not as endorsements of any monetization pattern:

- GDC Vault, *SimCity BuildIt: What?* (mobile UX case study): evaluate small-screen hierarchy, glanceable state, touch flow, and whether the game communicates state changes clearly. https://media.gdcvault.com/gdc2016/Presentations/Ikonen_Petri_SimCity_BuildIt_What.pdf
- GDC Vault, *UX Mobile Porting Challenges* (Ubisoft Da Nang): check how mobile constraints affect touch targets, readability, pacing, and layout. https://media.gdcvault.com/gdc2026/Slides/GDC_POPTLC_UX%2BMOBILE%2BPORTING%2BCHALLENGES_PDFVERSION.pdf
- GDC Vault, *Developing a UX Mindset* (Celia Hodent): assess information architecture, interaction design, and visual design together rather than treating polish as decoration. https://media.gdcvault.com/gdc2019/presentations/Hodent_Celia_Developing-a-UX-Mindset.pdf
- GDC Vault, *Monetization Design: The Dark Side of Gacha* (Vladimir Krasilnikov): use as a cautionary case when reviewing chance presentation. For this classroom tool, randomness must be transparent and honest; do not recommend pressure, misleading odds, near-miss manipulation, or monetization tactics. https://media.gdcvault.com/gdc2019/presentations/Krasilnikov_Vladimir_MonetizationDesign%20.pdf

## Automation foundation research

Borrow the relevant testing patterns, not unverified code or claims:

- [`gua-project/gua`](https://github.com/gua-project/gua): semantic UI locators, state waits, screenshots, logs, visual comparison, and repeatable test sequences. It targets Unity/Godot, so this plain HTML game should use browser accessibility/DOM locators instead of installing its engine bridge.
- [`microsoft/playwright`](https://github.com/microsoft/playwright): real-browser interaction, traces, screenshots, and deterministic waiting are appropriate for HTML games.
- [`abagames/agentic-gamedev-skills`](https://github.com/abagames/agentic-gamedev-skills/tree/main/.agents/skills/smoke-testing-web-games): useful load/idle/input/runtime checks. Its own description says smoke tests do not establish gameplay quality, so this bot adds human visual review and repeated play.
- [`PlayableIntelligence/game-creator`](https://github.com/PlayableIntelligence/game-creator): example of separating runtime, gameplay, and visual QA checks. Treat its QA subagent pattern as inspiration only.

## Required audit protocol

1. Test the currently served build through the visible browser and player-facing controls. Do not call internal game functions to manufacture results.
2. Play each mode for exactly 10 complete rounds, one at a time. Record the called number, visible outcome, and whether the motion settled cleanly for every round. Capture screenshots of representative beginning, motion, and result states; capture each apparent defect.
3. Use a sufficiently large class pool so repeated runs do not exhaust it. Keep the class size and viewport fixed within the audit and record both. Do not reload between rounds unless the interface becomes unrecoverable.
4. Inspect the control panel for each mode and confirm it exposes only that mode's controls. Verify the public controls remain reachable while panels are closed.
5. Evaluate each category on every mode: animation and easing/speed ramps; shading/layering/depth; layout and overlap; visual hierarchy and game-specific styling; input feedback and state consistency; sound presence, timing, and level; mobile touch/readability; keyboard/accessibility/reduced motion; and browser/runtime errors.
6. Do not claim sound works or fails based only on markup. Trigger the sound-enabled interaction, listen through the available environment if possible, and record the evidence/limitation. Check the sound-off control separately if available.
7. Repeat the targeted regression checks called out in `GAME_DESIGN_QA_FIX_LIST.md`, including the roulette rim pointer, card hand, gold ring/duplicate-card artifact, slot digit/result identity, and result-text overlap.
8. File each finding with severity (Blocker/Major/Minor/Polish), game, round/state, exact reproduction steps, observed evidence, player impact, and a concrete fix recommendation. Separate confirmed defects from subjective preferences. Avoid vague “needs polish” notes.
9. If a bug is intermittent, reproduce it at least twice or mark it intermittent and report the number of occurrences out of 10. Do not silently discard a bad round.
10. Finish with a per-game 10-round ledger, category score (1–5 with one-sentence rationale), findings ordered by severity, and the next three recommended refinements.

## Expected deliverables

- `GAME_DESIGN_QA_REPORT.md`: findings and 30-round ledger with evidence links.
- `screenshots/qa/`: labeled screenshots from representative states and defects.
- Update `GAME_DESIGN_QA_FIX_LIST.md` with confirmed actionable findings. Leave unconfirmed ideas clearly labeled as suggestions.

