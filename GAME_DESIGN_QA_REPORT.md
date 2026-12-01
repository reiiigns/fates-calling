# Game Design QA Report

**Build:** `http://127.0.0.1:8765/`  
**Environment:** Chrome, desktop viewport observed at roughly 1490 × 1024 CSS pixels; class size set to 40. The same remaining-student pool was used across the three modes.  
**Coverage:** 10 complete player-initiated rounds per mode (30 total). Screenshots were inspected during play through the live browser. The browser QA interface did not expose a way for this subagent to export those frames to local files.

## Post-fix focused verification

After the 30-round baseline audit, the four confirmed defects were addressed. In the live browser, roulette settled Student #22 under the 3 o'clock marker; changing modes cleared the old highlight and reset the result callout to Ready. Cards showed the reaching hand and a face-up Student #5 card with no separate WebGL ring/slab overlay. Slots settled at `009` with the Student #9 callout and no translucent slab behind the cabinet. Resetting the pool cleared those digits back to `000` and returned the result text to its ready state. These were focused spot checks, not a second 10-round suite. Reduced-motion runtime, keyboard activation, mobile sizing, and audible sound remain unverified.

## Findings

### Major — Mode changes leave the previous game's result on the new game's artwork

**Confirmed across roulette and slots.** After all 10 rounds in each mode, cards were played through to Student #2. Returning to roulette showed “Student #2 has been chosen!” while the wheel still highlighted Student #27 under the marker. Returning to slots showed “Student #2 has been chosen!” while the reels still showed `019`. This is easy to reproduce by making a result in one game, making a different result in another, then re-entering the first game. It makes the visual result disagree with the announced selection. Clear per-mode result artwork on entry, or synchronize that artwork to the latest called student.

### Major — The card motion layers a 3D ring and card slab over the 2D hand draw

**Reproduced in both captured motion samples (2/2).** Draw a card and inspect the table about 0.8 seconds into the animation. A gold circular torus appears beside the selected card, and translucent pink card planes show through/behind the 2D card and hand. The hand is now visible and the card does turn face-up, but the extra geometry reads as an unrelated ring and a card-phasing glitch. The 3D reveal code adds a torus emblem and attaches its canvas above the card table; remove that overlay for cards or remove the emblem/planes and retest the 2D draw.

### Minor — Roulette marker tip only barely catches the rim

At rest and during the spin the marker is at 3 o'clock. Its tip reaches the wheel edge, but nearly all of the triangular marker sits outside the outer rim, so it reads as floating beside the wheel rather than mounted on the rim. Move the marker inward several pixels so its body overlaps the rim visibly, then verify the winning pocket remains under its tip.

### Polish — Slot scene retains a translucent rectangular slab behind the controls

After the reels settle, a pink translucent rectangular plane remains visible behind and below the Spin button, extending outside the main cabinet face. It is more noticeable in the bright neon scene and weakens the cabinet silhouette. Check the Three.js overlay and machine pseudo-elements; keep the frame/reels contained within the cabinet silhouette.

## Per-game assessment

| Game | Animation | Shading/layers | Layout | Art/style | Interaction/state | Sound | Mobile/accessibility |
|---|---:|---:|---:|---:|---:|---|---|
| Roulette | 4/5 — 6.5-second spin coasts down smoothly | 4/5 — clear depth on the table and wheel | 4/5 — no result-text overlap at the observed desktop size | 4/5 — readable red/black pockets and strong casino palette | 3/5 — all 10 calls completed, but a later mode switch leaves stale highlighted artwork | Not rated by ear; sound was not exposed by the browser observation tool | Not exercised at a mobile viewport; AX exposes a named spin button and student pool disclosure |
| Lucky Slots | 3/5 — staggered stopping reads well, though total motion is brief | 3/5 — attractive glow, with the extra slab behind the cabinet | 4/5 — button and callout remain unobscured | 4/5 — neon cabinet and symbols read as a slot machine | 4/5 — all 10 settled reels exactly matched their callout; cross-mode return showed stale `019` vs Student #2 | Not rated by ear; sound was not exposed by the browser observation tool | Not exercised at a mobile viewport; Spin has an accessible name and is reachable inside the cabinet |
| Fate's Deck | 3/5 — shuffle, hand reach, lift, and turn are present | 2/5 — repeated ring/card ghosting breaks the depth cues | 4/5 — hand/table/callout do not overlap at the observed desktop size | 4/5 — paper card face is an improvement and suits/readout are legible | 3/5 — 10 card IDs matched the callout; draw animation still has the confirmed overlay defect | Not rated by ear; sound was not exposed by the browser observation tool | Not exercised at a mobile viewport; selected-card label includes number and suit |

The three developer buttons opened their own scoped controls: Roulette showed wheel turns/duration; Slots showed symbol density/duration; Cards showed shuffle passes/draw duration. The primary actions remained visible with the panels closed. The slot cabinet uses an internal Spin button and no floating lever. During the 10 slot rounds every displayed three-digit result, including leading zeroes, matched the callout.

Reduced-motion behavior, keyboard-triggered rounds, mobile viewport sizing/touch, and audible output were not independently exercised. Static CSS provides reduced-motion overrides and a Space shortcut, but those are not counted as runtime-verified results. No visible browser error appeared during play; console logs were unavailable to the browser observation surface.

## 30-round ledger

| Round | Roulette | Slots: reels -> callout | Fate's Deck |
|---:|---:|---|---:|
| 1 | 7 | `015` -> 15 | 33 |
| 2 | 22 | `032` -> 32 | 31 |
| 3 | 6 | `014` -> 14 | 25 |
| 4 | 16 | `013` -> 13 | 38 |
| 5 | 34 | `030` -> 30 | 26 |
| 6 | 28 | `036` -> 36 | 12 |
| 7 | 29 | `010` -> 10 | 4 |
| 8 | 37 | `040` -> 40 | 23 |
| 9 | 1 | `020` -> 20 | 21 |
| 10 | 27 | `019` -> 19 | 2 |

All calls were unique while using the shared 40-student pool. Each animation settled before the next player action was available.

## Next three refinements

1. Recheck reduced-motion behavior on a browser that supports the system preference.
2. Recheck touch sizing at a mobile viewport and keyboard activation.
3. Listen to the sound cues on a device with audio output enabled.

## Projector refinement verification (2026-10-27)

The original 30-round baseline remains above. The following focused checks cover the subsequent projector and presentation changes; they are spot checks, not a repeat of the 30-round suite.

- **Projector picker:** At 1204x856, the four updated game thumbnails and their game-specific descriptions fit in the picker viewport.
- **Roulette:** The wheel now fits above the callout, and the fixed pointer overlaps the rim at 3 o'clock. The 9-second coast-down settled on Student #20 under the marker, and the result callout also named Student #20. The Roulette developer panel showed only its controls.
- **Lucky Slots:** The slot grid remains bounded to the cabinet window. A focused run showed a random clover in the leading-zero reel followed by digits `17`, with the callout naming Student #17.
- **Fate's Deck:** A full shuffle and reveal showed Student #12 on the face-up card and in the callout. The card remained inside the tabletop; the hand and separate WebGL overlay are hidden. The draw setting can be tuned up to 12 seconds.
- **Copy:** Active game headings, subtitles, ready messages, animation hints, results, and next-student prompts now describe the selected game. Game headings target the active game rather than the hidden picker heading.
- **Slot internals:** The reel strip uses a bounded grid so its many symbol cells cannot enlarge the playfield beyond the screen.

Keyboard, mobile, reduced-motion runtime, and audible output still need device/browser coverage.
