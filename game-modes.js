(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const modes = [...document.querySelectorAll('[data-mode]')];
  const scenes = [...document.querySelectorAll('[data-scene]')];
  let currentMode = 'die';
  let busy = false;
  let wheelAngle = 0;
  const motionOptions = { turns: 8, symbols: 3, shuffle: 3 };
  const modeDurations = { roulette: 9000, slots: 3600, cards: 7200 };
  let activeStudent = null;

  const getCount = () => window.fatesGetCount?.() || Math.max(1, Number($('studentCount').value) || 25);

  const rouletteTable = $('rouletteTable');
  const rouletteWheel = $('rouletteWheel');
  const slotMachine = $('slotMachine');
  const cardTable = $('cardTable');
  const drawnCard = $('drawnCard');
  const cardNumber = $('cardNumber');
  const cardCorner = $('cardCorner');
  const cardCornerBottom = $('cardCornerBottom');
  const cardSuitMark = $('cardSuitMark');
  const reels = [...document.querySelectorAll('.slot-reel')];

  function clearModeOutcomes() {
    rouletteTable.classList.remove('has-winner', 'spinning');
    rouletteWheel.querySelectorAll('.roulette-label').forEach((label) => label.classList.remove('winner'));
    slotMachine.classList.remove('jackpot', 'pulling');
    reels.forEach((reel) => {
      reel.classList.remove('winner', 'spinning');
      reel.querySelector('.slot-strip').style.transform = 'translateY(0)';
    });
    window.fatesSlots3D?.reset();
    cardTable.classList.remove('drawing', 'shuffling');
    drawnCard.classList.remove('turning', 'revealed', 'flight', 'settled');
    $('cardHand')?.classList.remove('reaching');
    document.querySelectorAll('.game-stage.celebrating').forEach((scene) => scene.classList.remove('celebrating'));
    document.querySelectorAll('.mode-burst').forEach((burst) => burst.remove());
  }
  window.fatesClearModeOutcomes = clearModeOutcomes;

  function setMode(mode) {
    if (busy) return;
    const gameCopy = {
      die: { eyebrow: 'FANTASY ROLL', title: 'Fate Die', subtitle: 'A faceted twenty-sided die calls one student.', caption: 'ROLL THE D20 - ONE STUDENT AT A TIME', ready: 'Ready. The D20 keeps every student in the pool until chosen.' },
      roulette: { eyebrow: 'CLASSIC CASINO', title: 'Roulette', subtitle: 'A numbered wheel slows beneath the fixed marker.', caption: "NUMBERED POCKETS - FIXED 3 O'CLOCK MARKER", ready: 'Ready. One numbered pocket will settle beneath the marker.' },
      slots: { eyebrow: 'LUCKY SLOTS', title: 'Lucky Slots', subtitle: 'Casino symbols fill leading zeroes in the student number.', caption: 'CASINO SYMBOLS - STUDENT NUMBER', ready: 'Lucky Slots are ready.' },
      cards: { eyebrow: "FATE'S DECK", title: "Fate's Deck", subtitle: 'The deck shuffles, then one vintage card turns face-up.', caption: 'SHUFFLE - DRAW - REVEAL', ready: "Fate's Deck is ready." },
    }[mode];
    if (currentMode !== mode) {
      // Results belong to their animation. Clear previous scene art when
      // switching so a shared callout can never contradict stale artwork.
      clearModeOutcomes();
      $('result').textContent = gameCopy.ready;
    }
    currentMode = mode;
    window.fatesMode = mode;
    modes.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
    scenes.forEach((scene) => {
      const active = scene.dataset.scene === mode;
      scene.hidden = !active;
      scene.setAttribute('aria-hidden', String(!active));
      scene.classList.toggle('is-active', active);
    });
    document.body.dataset.fatesMode = mode;
    document.querySelector('.app > .eyebrow').textContent = gameCopy.eyebrow;
    document.querySelector('.app > h1').textContent = gameCopy.title;
    document.querySelector('.app > .subtitle').textContent = gameCopy.subtitle;
    document.querySelectorAll('.stage-caption').forEach((caption) => { caption.textContent = gameCopy.caption; });
    const labels = {
      die: 'Roll the D20',
      roulette: 'Spin the Wheel',
      slots: 'Spin the Reels',
      cards: 'Draw a Card',
    };
    $('rollBtn').textContent = labels[mode];
    $('devToggle').hidden = mode !== 'die';
    if (mode !== 'die') $('devPanel').hidden = true;
    document.querySelectorAll('.scene-dev-panel').forEach((panel) => { panel.hidden = true; });
    document.querySelectorAll('.scene-dev-toggle').forEach((button) => button.setAttribute('aria-expanded', 'false'));
    updateDevReadout(mode, 'Ready');
    $('hint').textContent = mode === 'die'
      ? 'The die will call one student, then keep every number in the pool until used.'
      : (window.fatesGetModeText?.(mode)?.idleHint || gameCopy.ready);
  }

  window.fatesSelectMode = setMode;
  window.fatesGetModeDuration = (mode, fallback) => modeDurations[mode] || fallback;
  window.fatesShowHome = () => {
    document.body.classList.add('home-active');
    document.body.classList.remove('game-active');
    document.getElementById('homeScreen')?.removeAttribute('hidden');
    window.scrollTo(0, 0);
  };
  window.fatesShowGame = (mode = 'die') => {
    document.body.classList.remove('home-active');
    document.body.classList.add('game-active');
    document.getElementById('homeScreen')?.setAttribute('hidden', '');
    setMode(mode);
    window.scrollTo(0, 0);
  };

  modes.forEach((button) => button.addEventListener('click', () => { setMode(button.dataset.mode); updateDevReadout(button.dataset.mode); }));

  function buildWheel() {
    const count = getCount();
    const step = 360 / count;
    const ring = [];
    const labels = [];
    for (let i = 0; i < count; i += 1) {
      const start = i * step;
      const end = (i + 1) * step;
      const color = i === 0 ? '#136b44' : i % 2 ? '#a3262f' : '#17201d';
      ring.push(`${color} ${start}deg ${Math.max(start, end - Math.min(.65, step * .12))}deg`);
      ring.push(`#d9c9a7 ${Math.max(start, end - Math.min(.65, step * .12))}deg ${end}deg`);

      const angle = i * step - 90;
      const radians = angle * Math.PI / 180;
      const radius = 39;
      const label = document.createElement('span');
      label.className = `roulette-label${i === 0 ? ' green' : ''}`;
      label.dataset.student = String(i + 1);
      label.textContent = String(i + 1);
      label.style.left = `${50 + Math.cos(radians) * radius}%`;
      label.style.top = `${50 + Math.sin(radians) * radius}%`;
      label.style.fontSize = count > 100 ? '5px' : count > 60 ? '7px' : count > 36 ? '9px' : '';
      label.style.transform = `translate(-50%,-50%) rotate(${angle}deg)`;
      labels.push(label);
    }
    rouletteWheel.replaceChildren(...labels);
    rouletteWheel.style.backgroundImage = `radial-gradient(circle,#231a16 0 17%,#d9bd7a 17.5% 18.8%,#322219 19.5% 33%,#bb9654 33.5% 35%,transparent 35.5%),conic-gradient(from -${step / 2}deg,${ring.join(',')})`;
  }

  function buildReels() {
    const marquee = slotMachine.querySelector('.slot-marquee');
    if (marquee) marquee.textContent = "FATE'S JACKPOT";
    reels.forEach((reel) => {
      const strip = reel.querySelector('.slot-strip');
      strip.replaceChildren(...Array.from({ length: 40 * (motionOptions.symbols + 1) }, (_, i) => {
        const item = document.createElement('span');
        const symbols = ['🍒', '🍋', '🔔', '💎', '⭐', '7', 'BAR', '🍀'];
        const stride = motionOptions.symbols + 1;
        item.textContent = i % stride === 0 ? String((i / stride) % 10) : symbols[(i + reels.indexOf(reel)) % symbols.length];
        item.setAttribute('aria-hidden', 'true');
        return item;
      }));
    });
  }

  function wait(ms) {
    // Settle-aware: a tap/Space during a long animation resolves waits early.
    return new Promise((resolve) => {
      const started = performance.now();
      const check = () => {
        if (window.fatesSettleRequested?.() || performance.now() - started >= ms) { resolve(); return; }
        window.setTimeout(check, 40);
      };
      check();
    });
  }

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function celebrate(mode, student) {
    const scene = scenes.find((item) => item.dataset.scene === mode);
    if (!scene) return;
    scene.classList.remove('celebrating');
    void scene.offsetWidth;
    scene.classList.add('celebrating');
    if (mode === 'slots') {
      slotMachine.classList.remove('jackpot');
      void slotMachine.offsetWidth;
      slotMachine.classList.add('jackpot');
      window.fatesSlots3D?.celebrate();
    }
    if (reducedMotion) return;
    const burst = document.createElement('div');
    burst.className = `mode-burst burst-${mode}`;
    burst.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 18; i += 1) {
      const spark = document.createElement('i');
      spark.style.setProperty('--spark-angle', `${i * 20 + (student % 11)}deg`);
      spark.style.setProperty('--spark-distance', `${72 + (i % 4) * 18}px`);
      spark.style.setProperty('--spark-delay', `${(i % 5) * 18}ms`);
      burst.appendChild(spark);
    }
    scene.appendChild(burst);
    window.setTimeout(() => burst.remove(), 1100);
  }

  function spinRoulette(student, duration) {
    const count = getCount();
    const step = 360 / count;
    const selectedIndex = student - 1;
    const normalized = ((wheelAngle % 360) + 360) % 360;
    const desired = ((90 - selectedIndex * step % 360) + 360) % 360;
    const extra = ((desired - normalized) + 360) % 360;
    const startAngle = wheelAngle;
    const targetAngle = startAngle + 360 * motionOptions.turns + extra;
    wheelAngle = targetAngle;

    rouletteTable.classList.add('spinning');
    rouletteTable.classList.remove('has-winner');
    rouletteWheel.querySelectorAll('.roulette-label.winner').forEach((label) => label.classList.remove('winner'));
    rouletteWheel.style.transitionDuration = '0ms';
    rouletteWheel.style.setProperty('--wheel-rotation', `${startAngle}deg`);
    const spinDuration = duration;
    const start = performance.now();
    return new Promise((resolve) => {
      function step(now) {
        const progress = window.fatesSettleRequested?.() ? 1 : Math.min(1, (now - start) / spinDuration);
        // Keep the wheel coasting for several seconds, with a continuous natural slowdown.
        const eased = 1 - Math.pow(1 - progress, 3.2);
        rouletteWheel.style.setProperty('--wheel-rotation', `${startAngle + (targetAngle - startAngle) * eased}deg`);
        if (progress < 1) {
          requestAnimationFrame(step);
          return;
        }
        rouletteTable.classList.remove('spinning');
        rouletteWheel.querySelectorAll('.roulette-label').forEach((label) => {
          label.classList.toggle('winner', Number(label.dataset.student) === student);
        });
        rouletteTable.classList.add('has-winner');
        resolve();
      }
      requestAnimationFrame(step);
    });
  }

  async function spinSlots(student, duration) {
    const digits = String(student).padStart(3, '0');
    // Leading zeroes land on casino symbols; every other reel shows a digit.
    const isLeadingZero = (i) => digits[i] === '0'
      && [...digits.slice(0, i + 1)].every((digit) => digit === '0')
      && [...digits.slice(i + 1)].some((digit) => digit !== '0');

    // The chrome WebGL machine (slots3d.js) when it is running.
    const slots3d = window.fatesSlots3D;
    if (slots3d?.isActive?.()) {
      const shown = await slots3d.spin({
        faces: [...digits].map((digit, i) => (isLeadingZero(i) ? null : Number(digit))),
        duration,
        settleRequested: () => window.fatesSettleRequested?.(),
        onReelStop: () => window.fatesReelStop?.(),
      });
      if (shown) return;
    }

    // CSS reels: the fallback when WebGL is unavailable.
    slotMachine.classList.remove('pulling');
    void slotMachine.offsetWidth;
    slotMachine.classList.add('pulling');
    const casinoSymbols = ['🍒', '🍋', '🔔', '💎', '⭐', '7', 'BAR', '🍀'];
    const reelOutcomes = [];
    reels.forEach((reel, i) => {
      const strip = reel.querySelector('.slot-strip');
      const stride = motionOptions.symbols + 1;
      const targetCell = strip.children[(24 + Number(digits[i])) * stride];
      targetCell.textContent = isLeadingZero(i)
        ? casinoSymbols[window.crypto?.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] % casinoSymbols.length : Math.floor(Math.random() * casinoSymbols.length)]
        : digits[i];
      reelOutcomes[i] = targetCell.textContent;
    });
    reels.forEach((reel) => {
      reel.classList.add('spinning');
      reel.classList.remove('winner');
      reel.querySelector('.slot-strip').style.transform = 'translateY(0)';
    });
    const stopAt = [.70, .84, .98];
    const started = performance.now();
    await new Promise((resolve) => {
      function step(now) {
        const progress = window.fatesSettleRequested?.() ? 1 : Math.min(1, (now - started) / duration);
        reels.forEach((reel, i) => {
          const strip = reel.querySelector('.slot-strip');
          const stride = motionOptions.symbols + 1;
          const targetIndex = (24 + Number(digits[i])) * stride;
          const targetCell = strip.children[targetIndex];
          const targetOffset = targetCell.offsetTop - (reel.clientHeight - targetCell.offsetHeight) / 2;
          const reelProgress = Math.min(1, progress / stopAt[i]);
          const eased = reelProgress < .8 ? .94 * (1 - Math.pow(1 - reelProgress / .8, 2.2)) : .94 + .06 * (1 - Math.pow(1 - (reelProgress - .8) / .2, 3));
          strip.style.transform = `translateY(-${targetOffset * eased}px)`;
          if (reelProgress === 1 && reel.classList.contains('spinning')) {
            strip.style.transform = `translateY(-${targetOffset}px)`;
            reel.setAttribute('aria-label', `Reel ${i + 1}, ${reelOutcomes[i] === digits[i] ? `student digit ${digits[i]}` : `casino symbol ${reelOutcomes[i]}`}`);
            reel.classList.remove('spinning');
            reel.classList.add('winner');
            window.fatesReelStop?.();
          }
        });
        if (progress < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
    slotMachine.classList.remove('pulling');
  }

  async function drawCard(student, duration) {
    const suits = [
      { symbol: String.fromCharCode(0x2665), name: 'hearts', color: 'red' },
      { symbol: String.fromCharCode(0x2666), name: 'diamonds', color: 'red' },
      { symbol: String.fromCharCode(0x2663), name: 'clubs', color: 'black' },
      { symbol: String.fromCharCode(0x2660), name: 'spades', color: 'black' },
    ];
    const randomSuit = (() => {
      const values = new Uint32Array(1);
      if (window.crypto?.getRandomValues) { window.crypto.getRandomValues(values); return suits[values[0] % suits.length]; }
      return suits[Math.floor(Math.random() * suits.length)];
    })();
    cardTable.classList.remove('drawing');
    drawnCard.classList.remove('turning', 'revealed', 'flight', 'settled');
    cardNumber.textContent = String(student);
    const cardFace = drawnCard.querySelector('.card-face');
    cardFace.classList.toggle('red', randomSuit.color === 'red');
    cardFace.classList.toggle('black', randomSuit.color === 'black');
    cardCorner.textContent = `${student}\n${randomSuit.symbol}`;
    cardCornerBottom.textContent = `${student}\n${randomSuit.symbol}`;
    cardSuitMark.textContent = randomSuit.symbol;
    drawnCard.setAttribute('aria-label', `Face-down ${randomSuit.name} card for student ${student}`);
    const shuffleTime = Math.round(duration * .46);
    const flightTime = duration - shuffleTime;
    drawnCard.style.setProperty('--draw-duration', `${flightTime}ms`);
    cardTable.style.setProperty('--shuffle-passes', motionOptions.shuffle);
    cardTable.style.setProperty('--shuffle-duration', `${shuffleTime / motionOptions.shuffle}ms`);
    cardTable.classList.add('shuffling');
    await wait(shuffleTime);
    cardTable.classList.remove('shuffling');
    cardTable.classList.add('drawing');
    void drawnCard.offsetWidth;
    drawnCard.classList.add('flight');
    await wait(Math.round(flightTime * .8));
    drawnCard.classList.add('revealed');
    drawnCard.setAttribute('aria-label', `${randomSuit.color} ${randomSuit.name} card, student number ${student}`);
    await wait(flightTime - Math.round(flightTime * .8));
    cardTable.classList.remove('drawing');
    drawnCard.classList.remove('flight');
    drawnCard.classList.add('settled');
    drawnCard.style.removeProperty('--draw-duration');
  }

  // Tap/click on the active scene during a long animation settles it early.
  // Interactive controls (the in-cabinet SPIN button above all) must not
  // count as a settle tap — their click bubbles up here after starting a spin.
  document.addEventListener('click', (event) => {
    if (!busy) return;
    if (event.target.closest('button, input, select, a, summary, aside')) return;
    if (event.target.closest('.game-stage')) window.fatesRequestSettle?.();
  });

  window.fatesAnimateMode = async (mode, student, duration) => {
    busy = true;
    activeStudent = student;
    updateDevReadout(mode, 'Animating');
    modes.forEach((button) => { button.disabled = true; });
    const motionCopy = {
      roulette: 'The numbered wheel is spinning toward its marker…',
      slots: 'Reels in motion—hold your breath!',
      cards: 'The deck is being shuffled. Watch for the selected card to turn…',
    };
    if (motionCopy[mode]) $('hint').textContent = motionCopy[mode];
    try {
      if (mode === 'die') await wait(duration);
      if (mode === 'roulette') await spinRoulette(student, duration);
      if (mode === 'slots') await spinSlots(student, duration);
      if (mode === 'cards') await drawCard(student, duration);
      celebrate(mode, student);
    } finally {
      busy = false;
      updateDevReadout(mode, `Landed on student ${student}`);
      modes.forEach((button) => { button.disabled = false; });
    }
  };

  function updateDevReadout(mode = currentMode, state = 'Ready') {
    const readout = $(`${mode}Readout`);
    if (readout) readout.textContent = `${state}${activeStudent ? ` / student ${activeStudent}` : ''}`;
  }

  window.fatesGetModeText = (mode, student) => {
    const copy = {
      roulette: { ready: 'Roulette is ready.', idleHint: 'The numbered wheel will coast to a stop beneath its fixed marker.', rolling: 'Wheel spinning…', rollingHint: 'The numbered pockets are slowing toward the 3 o’clock marker.', result: `Roulette lands on Student #${student}.`, next: 'The wheel is ready for the next student.', complete: 'Every student has had a turn at the wheel.' },
      slots: { ready: 'Lucky Slots are ready.', idleHint: 'Casino symbols fill leading zeroes; the remaining reels show the student number.', rolling: 'Reels spinning…', rollingHint: 'The casino symbols and student digits are settling one reel at a time.', result: `Lucky reels call Student #${student}!`, next: 'The reels are ready for the next student.', complete: 'Every student has been called by Lucky Slots.' },
      cards: { ready: 'Fate’s Deck is ready.', idleHint: 'The deck will shuffle, draw one card, and turn it face-up.', rolling: 'Shuffling the deck…', rollingHint: 'The deck is shuffling; one card is moving to the reveal spot.', result: `The card reveals Student #${student}!`, next: 'The deck is ready for the next student.', complete: 'Every student has been revealed by Fate’s Deck.' },
    }[mode];
    return copy || (mode === 'die' ? { ready: undefined, idleHint: 'Every adventurer will be called exactly once.' } : undefined);
  };

  const rangeControls = [
    ['devTurns', 'turns', 'turnsOut', 'fates-motion-turns', 8],
    ['devSymbols', 'symbols', 'symbolOut', 'fates-motion-symbols', 3],
    ['devShuffle', 'shuffle', 'shuffleOut', 'fates-motion-shuffle', 3],
    ['devRouletteDuration', 'roulette', 'rouletteDurationOut', 'fates-duration-roulette', 9000],
    ['devSlotDuration', 'slots', 'slotDurationOut', 'fates-duration-slots', 3600],
    ['devCardDuration', 'cards', 'cardDurationOut', 'fates-duration-cards', 7200],
  ];
  function displayDuration(value) { return `${(Number(value) / 1000).toFixed(1)}s`; }
  rangeControls.forEach(([id, key, outputId, storageKey, defaultValue]) => {
    const input = $(id);
    if (!input) return;
    const stored = Number(localStorage.getItem(storageKey));
    const value = stored >= Number(input.min) && stored <= Number(input.max) ? stored : defaultValue;
    if (key === 'turns' || key === 'symbols' || key === 'shuffle') motionOptions[key] = value;
    else modeDurations[key] = value;
    input.value = value;
    $(outputId).textContent = key.includes('Duration') || ['roulette', 'slots', 'cards'].includes(key) ? displayDuration(value) : String(value);
    input.addEventListener('input', () => {
      const next = Number(input.value);
      if (key === 'turns' || key === 'symbols' || key === 'shuffle') motionOptions[key] = next;
      else modeDurations[key] = next;
      $(outputId).textContent = ['roulette', 'slots', 'cards'].includes(key) ? displayDuration(next) : String(next);
      localStorage.setItem(storageKey, String(next));
      if (key === 'symbols') buildReels();
    });
  });

  document.querySelectorAll('.scene-dev-toggle').forEach((button) => button.addEventListener('click', () => {
    const panel = $(button.getAttribute('aria-controls'));
    const opening = panel.hidden;
    document.querySelectorAll('.scene-dev-panel').forEach((item) => { item.hidden = true; });
    document.querySelectorAll('.scene-dev-toggle').forEach((item) => item.setAttribute('aria-expanded', 'false'));
    panel.hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
  }));
  document.querySelectorAll('[data-dev-close]').forEach((button) => button.addEventListener('click', () => {
    const panel = $(button.dataset.devClose);
    panel.hidden = true;
    $(`${panel.id.replace('DevPanel', 'DevToggle')}`).setAttribute('aria-expanded', 'false');
  }));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    document.querySelectorAll('.scene-dev-panel:not([hidden])').forEach((panel) => {
      panel.hidden = true;
      $(`${panel.id.replace('DevPanel', 'DevToggle')}`).setAttribute('aria-expanded', 'false');
    });
  });
  $('slotSpinBtn').addEventListener('click', () => $('rollBtn').click());
  $('devDefaults')?.addEventListener('click', () => {
    rangeControls.forEach(([id, key, outputId, storageKey, value]) => {
      if (key === 'turns' || key === 'symbols' || key === 'shuffle') motionOptions[key] = value;
      else modeDurations[key] = value;
      localStorage.removeItem(storageKey);
      $(id).value = value;
      $(outputId).textContent = ['roulette', 'slots', 'cards'].includes(key) ? displayDuration(value) : String(value);
    });
    buildReels();
  });
  $('setBtn').addEventListener('click', buildWheel);
  $('resetBtn').addEventListener('click', () => {
    buildWheel();
    rouletteTable.classList.remove('spinning');
    rouletteTable.classList.remove('has-winner');
    rouletteWheel.querySelectorAll('.winner').forEach((label) => label.classList.remove('winner'));
    wheelAngle = 0;
    rouletteWheel.style.transitionDuration = '0ms';
    rouletteWheel.style.setProperty('--wheel-rotation', '0deg');
    reels.forEach((reel) => { reel.classList.remove('winner', 'spinning'); reel.querySelector('.slot-strip').style.transform = 'translateY(0)'; });
    cardTable.classList.remove('drawing', 'shuffling');
    cardTable.style.removeProperty('--shuffle-passes');
    cardTable.style.removeProperty('--shuffle-duration');
    slotMachine.classList.remove('jackpot');
    window.fatesSlots3D?.reset();
    scenes.forEach((scene) => scene.classList.remove('celebrating'));
    cardTable.querySelector('.card-hand')?.classList.remove('reaching');
    drawnCard.classList.remove('turning', 'revealed', 'flight', 'settled');
    drawnCard.style.removeProperty('--draw-duration');
  });
  buildWheel();
  buildReels();
  setMode('die');
})();

import('./three-reveal.js?v=11').catch((error) => console.warn('Three.js reveal layer unavailable', error));
import('./home-screen.js?v=11').catch((error) => console.warn('Home screen unavailable', error));
