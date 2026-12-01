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

## Projector refinement spot check (2026-10-27)

- Picker screenshot at 1204x856 shows all four revised thumbnails and each option's full copy within the viewport.
- Roulette: its separate developer panel opened with wheel turns and duration controls. The winner pocket and callout both showed #11 under the fixed 3 o'clock marker. The updated default spin is 9 seconds for a longer coast-down.
- Lucky Slots: the displayed reels `🍀17` matched the Student #17 callout, with a casino symbol replacing the leading zero; the reels stayed clipped to their window.
- Fate's Deck: the 7.2-second shuffle, draw, and reveal kept the hand hidden and the card inside the table; both the face-up card and callout showed #23.
- These were focused spot checks, not a new 30-round audit. Keyboard, mobile, reduced-motion runtime, and audible output still need device/browser coverage.
