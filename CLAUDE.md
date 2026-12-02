# Fate's Calling — notes for Claude

## Where changes go
- **Game changes go to `main`.** GitHub Pages publishes `main` (repo root) to https://reiiigns.github.io/fates-calling/, so `main` is the live build the class uses.
- Before changing anything, pull the latest `main`; the owner also commits to it directly. Build on top of it and never overwrite their work. If `main` moved while you worked, merge it in, re-apply your change and re-test before pushing.
- After pushing, watch the "pages build and deployment" workflow run for the new commit and report when it has succeeded.

## Layout
- `index.html`: **the live game**, the v2 "canvas" build. It is one self-contained file: CSS, the app script, the Three.js scenes, and inlined Three.js builds.
- `v2/index.html`: a mirror of `index.html` without the iPad home-screen meta tags. **Apply every game change to both files.**
- `v1/`: the original v1 app, kept for reference. Don't change it unless asked.
- `assets/fonts/`: Ultra and Zilla Slab, used by the slot machine and roulette. From `/v2/` they are reached as `../assets/`.
- `references/`: the photos the slot machine and roulette are modelled on.
- `sw.js` at the root only clears old v1 caches and unregisters itself; v2 has no offline cache.
- The root `game-modes.*`, `home-screen.js`, `three-reveal.js` and `vendor/` are v1 leftovers and are not loaded by `index.html`.

## Inside index.html
- **App script:** `GAMES` (copy), `DEV` (per-game settings), `pool`, `SFX`, `REVEAL_PAD`, and the `startPlay` → `scene.play(student, done, scale)` → `finishPlay` flow.
- **"THREE.JS SCENES" script:** runs on the page's r128 global `THREE`. It holds the die physics (`simulateDieRoll`/`searchDieRoll`) and the r128 fallback scenes for the die, roulette and deck, plus `mountScene()`, which picks each game's layer.
- **Three.js r186:** an inlined data-URI script, published as `window.__THREE186`.
- **Lucky Slots:** a base64 data-URI script (`window.fatesSlots3D`) rendering into `#slotsDom`. Its `BRAND`/`COPY` constants hold the machine's FATE lettering and slogans (decode, edit, re-encode). The DOM neon machine is its fallback.
- **Roulette:** a readable inline `<script id="roulette3d-module">` (`window.fatesRoulette3D`) rendering into `#rouletteDom`. `buildRoulette()` (r128) is its fallback.
- **Fate's Deck:** a readable inline `<script id="deck3d-module">` (`window.fatesDeck3D`) rendering into `#deckDom`. `buildDeck()` (r128) is its fallback.
- **Fate Die:** a readable inline `<script id="die3d-module">` (`window.fatesDie3D`) rendering into `#dieDom`. It calls the page's own `searchDieRoll` physics and keeps the locked top-down camera. `buildDie()` (r128) is its fallback.
- **Home cards:** the "v25 HOME CARD THUMBNAILS" script renders a snapshot of each game for its card.
- **Foley:** a readable inline `<script id="foley-module">` (`window.FOLEY`) synthesises every sound (no audio files) and re-points the page's `SFX` names at it, dispatching on `currentGame`. `FOLEY.hooks.onPlay`/`onLoop` let tests log what plays.
- **GPU memory:** each 3D module releases its drawing buffer when its game is off screen and rebuilds on a fresh canvas after a lost WebGL context (iPad Safari reclaims contexts under memory pressure). Keep both behaviours in any new 3D scene; without them a lost context drops the game to its fallback for good.
- **Version stamp:** `FATES CANVAS vNN` appears twice, in the header and the footer. Bump both for each release.

## Testing
- Serve the repo root locally (e.g. `python3 -m http.server`) and drive it with Playwright. Launch Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader` for WebGL.
- **Every result must match its animation.** For the roulette, `window.fatesRoulette3D.inspect()` reports which pocket the ball physically rests in; compare it with the header's "Last called".
- Also check:
  - for the deck, `window.fatesDeck3D.inspect()` reports the number painted on the revealed card and whether it faces the camera
  - for the die, `window.fatesDie3D.inspect()` reports the number on the face pointing up
  - class sizes 1–200, tap/Space settle, and Motion → Reduced
  - all four games, the fallback scene, and `/v2/index.html`
  - no page errors, and no 404s in the server log
- A "Multiple instances of Three.js" warning is expected, because r128 and r186 coexist on the page.
