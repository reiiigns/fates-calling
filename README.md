# Fate's Calling

An offline-ready classroom picker with four selectable games: a 3D D20, roulette wheel, slot machine, and a deck of cards. All four call from the same cryptographically shuffled student pool, so each student is selected once per round.

Live site: https://reiiigns.github.io/fates-calling/

## Features

- Random, cryptographically backed selection without repeats until the pool resets
- Canvas-rendered 3D D20 with gemstone and metallic materials
- Selectable roulette, slot-machine, and card-draw scenes with distinct reveal animations
- Impact feedback with scene lighting, winner rings, jackpot motion, card-reveal glow, and celebration sparks
- Adjustable class size from 1 to 200; every game displays the same student number range
- Active class pool survives a reload, so a round does not silently duplicate students
- Touch, keyboard, and iPad-responsive controls
- Generated in-browser roll and landing sounds; no external audio assets
- Local developer settings persistence plus JSON export/import
- Offline support after the initial online load

The roulette, slot, and card scenes use local CSS/JavaScript animations; they add no runtime network dependency. (`three-reveal.js` is a small compatibility stub kept for the animation contract; the vendored Three.js build is not loaded by the games.) The supplied visual references are in `references/`.

## Game previews

Tap any image to inspect the mode on GitHub or GitHub Pages:

![Game selection home screen](screenshots/home.png)

| Fate Die | Roulette |
|---|---|
| ![Fate Die](screenshots/fates-die.png) | ![Roulette](screenshots/fates-roulette.png) |

| Lucky Slots | Fate's Deck |
|---|---|
| ![Lucky Slots](screenshots/fates-slots.png) | ![Fate's Deck](screenshots/fates-deck.png) |

## Install on iPad

1. Open https://reiiigns.github.io/fates-calling/ in Safari.
2. Tap **Share**.
3. Choose **Add to Home Screen**.
4. Tap **Add**.
5. Open Fate's Calling from the Home Screen.
6. After the first online launch completes, test it with Wi-Fi disabled.

The app is configured for standalone display. iPad Safari does not expose normal web fullscreen consistently, so **Fullscreen** uses Theater Mode as its reliable fallback.

## Developer panel

Tap **DEV** to adjust die material, timing, audio, sizing, copy, colors, and font. Changes save in the browser. Use **Export settings** to save a JSON backup or **Import settings** to restore one.

## Updating

Edit the static files in the repository root, commit, and push to `main`. GitHub Pages publishes from that branch/root. The service worker uses network-first caching: an online reload refreshes app resources and records them for the next offline launch. If changing the precached file list, update `ASSETS` in `sw.js` and bump its `CACHE` version. `game-modes.js`, `game-modes.css`, and `three-reveal.js` contain the additional scenes and must remain in the precache list.

## Troubleshooting

- **No sound:** iPad/browser audio starts only after a user interaction. Roll once with Sound enabled.
- **Old version appears:** reload while online, then close and reopen the Home Screen app.
- **Offline does not work:** open the app online once and wait for it to finish loading before testing offline.
