# Game Design QA Fix List

## Addressed

- [x] **Roulette pointer placement** - Keep the fixed 3 o'clock pointer, but overlap its tip with the wheel's outer rim so it reads as mounted on the rim rather than floating outside it. Focused check: the pointer sits over the rim and the #22 pocket settles under it.
- [x] **Card reveal overlay artifact** - Removed the separate WebGL overlay that created the gold ring and translucent card geometry. The remaining hand looked poor in the projector view, so it is hidden while the slow shuffle, lift, and face-up card animation remains. Focused completion check showed Student #23 correctly and kept the card inside the table.
- [x] **Stale result art after mode switch/reset** - Switching games clears prior winner artwork and resets the shared result callout to Ready; resetting the class pool also clears all game outcomes. Reproduced by drawing Student #5, returning to roulette, and confirming no old wheel highlight remains; slot reset returns the reels to `000`.
- [x] **Slot cabinet ghost slab** - Removed the separate WebGL overlay that caused the translucent rectangle behind the slot controls. Focused screenshot shows the cabinet silhouette without that slab.
- [x] **Projector scale and overlap** - Expanded each playfield, hid repeated captions over the playfields, bounded the slot reel grid so its symbol strips cannot stretch to tens of thousands of pixels, and sized the roulette wheel to fit above the result area.
- [x] **Game-specific copy** - Fixed heading and subtitle selectors to target the active game rather than the hidden picker. Roulette, slots, and cards now show matching headings, instructions, ready states, calls, and next-student messages.
- [x] **Leading zero slot symbols** - Leading zeroes land on randomly chosen casino symbols while the remaining reels display actual student digits; a focused run showed clover + 1 + 7 and called Student #17.
- [x] **Card hand and pacing** - Removed the hand from the animation and extended the draw to 7.2 seconds. The selected card stays within the table while shuffling and flipping.
- [x] **Game selector thumbnails** - Replaced the old previews with four game-specific illustrations and adjusted the picker grid so all four choices fit the 1204x856 preview.

## Regression checks

- [x] Each game opens its own developer panel with only that game's controls.
- [x] The slot machine uses its in-cabinet Spin button and has no external lever.
- [x] Slot digits match the called student and the result waits for the reels to stop; focused post-fix check: `009` and Student #9.
- [x] Resetting the class pool clears any displayed mode outcome and returns the slots to `000`.
- [x] The card hand is hidden during the normal-motion draw; the drawn card remains clear through the 7.2-second sequence.
- [x] Roulette's 3 o'clock pointer and winner callout identify the same student; focused checks: #22 and #11. The pointer body overlaps the outer rim.
- [x] The roulette and card scenes do not overlap the result text at the audited desktop size.
- [x] The slot symbol strip stays inside its window; active mode headings and hints are game-specific.

## Audit follow-up

- [x] Run the design QA bot for 10 rounds per game and record visual, interaction, motion, sound, layout, accessibility, and consistency findings. See `GAME_DESIGN_QA_REPORT.md`; mobile, reduced-motion runtime, keyboard action, and audible output need follow-up because they were unavailable in this browser QA session.

## QA round 2026-12-01 (Muse, headless Chromium, local build of v10)

Fixed:

- [x] **Slots crashed for most students (critical, pre-existing).** `spinSlots` called `.every`/`.some` on a string slice — a TypeError for any student whose padded number has a leading zero (i.e. nearly every student under 100). The reel animation threw, and only the die timer produced a result. Fixed by spreading the slices into arrays. Verified: 🔔14 → Student #14, reels animate and stop in sequence, no page errors.
- [x] **Reduced motion now honoured by the JS animations.** Roll duration collapses to 150 ms under `prefers-reduced-motion`, and celebration bursts are skipped. Verified with reduced-motion emulation: roulette completes in ~0.5 s instead of 9 s.
- [x] **Tap-to-settle.** Clicking/tapping the active scene (or pressing Space) during roulette, slots, or cards fast-forwards to the result. Verified: roulette settles in ~1.3 s with the winner pocket still matching the callout. Interactive controls are excluded — an early version of this fix made the slots' own SPIN button settle its own spin instantly; that regression was caught in testing and fixed.
- [x] **Per-mode sound.** Roulette gets decelerating ball ticks, slots get reel clicks plus a clunk as each reel stops, cards get soft shuffle swishes; the D20 keeps its dice clatter. (Code-verified; audible check still needs a device with sound on.)
- [x] **D20 result spoiler removed.** The landing face no longer renders the student number during the tumble — only once the die has landed. Dead `.die-number` flicker CSS removed.
- [x] **Space-key focus bug.** Space after clicking Roll did nothing (the handler ignored Space whenever a button had focus, and Roll kept focus). Roll now blurs after activation, and the handler treats Space on Roll as a roll and Space during an animation as settle.
- [x] **Dead Three.js precache removed.** `three-reveal.js` is a no-op stub and nothing imports the vendored Three.js build, but the service worker precached ~2.1 MB of it for every offline install. Removed from `ASSETS`; CACHE bumped to `fates-calling-v10` and all `?v=` references moved to v10. The vendor files remain in the repo, unloaded.
- [x] **Dead card hand removed.** The illustrated hand never animated (its trigger class was never added, and projector CSS hid it). Markup and all `.card-hand` CSS removed; the shuffle/flight/reveal animation is unchanged.
- [x] **Slots DOM diet.** Reel strips cut from 120 to 40 cells per symbol stride (1,440 → 480 spans), same motion and outcomes.

- [x] **Two more from the independent live-build baseline playtest (24 rounds).** It confirmed slots broken on the live build (0/6 rounds, reels frozen at 0-0-0) and die/roulette/cards 18/18. From its minor findings: the D20 could show the winning number on two faces at once (the landing face plus the ordinary face with that number) — the ordinary face now shows ✦ once the die lands; and roulette's previous winner pocket stayed highlighted during the next spin — the highlight now clears at spin start (verified mid-spin: no winner glow; after settle exactly one winner).

Verified this round (headless Chromium, class size 25): home picker, all four games end-to-end, animation-vs-callout match for die / roulette (full spin and settled) / slots / cards, mode switching, Space behaviour, reduced-motion roulette, mobile 390×844 roulette (no horizontal overflow), zero console/page errors. Screenshots inspected for all four games.

Still open: audible sound check on a real device, iPad Safari / Add-to-Home-Screen offline check, roulette label readability at class sizes >40 (design question), full CSS consolidation of the remaining stacked patch generations in `game-modes.css`.

## Projector refinement spot check (2026-10-27)

- Picker screenshot at 1204x856 shows all four revised thumbnails and each option's full copy within the viewport.
- Roulette: its separate developer panel opened with wheel turns and duration controls. The winner pocket and callout both showed #11 under the fixed 3 o'clock marker. The updated default spin is 9 seconds for a longer coast-down.
- Lucky Slots: the displayed reels `🍀17` matched the Student #17 callout, with a casino symbol replacing the leading zero; the reels stayed clipped to their window.
- Fate's Deck: the 7.2-second shuffle, draw, and reveal kept the hand hidden and the card inside the table; both the face-up card and callout showed #23.
- These were focused spot checks, not a new 30-round audit. Keyboard, mobile, reduced-motion runtime, and audible output still need device/browser coverage.
