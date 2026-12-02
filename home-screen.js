const MODES = [
  { id: 'die', title: 'Fate Die', eyebrow: 'Fantasy roll', copy: 'Roll a faceted D20 to call one student.', image: './screenshots/thumb-die.svg' },
  { id: 'roulette', title: 'Roulette', eyebrow: 'Classic casino', copy: 'Watch the numbered wheel slow beneath its fixed marker.', image: './screenshots/thumb-roulette.svg' },
  { id: 'slots', title: 'Lucky Slots', eyebrow: 'Casino reels', copy: 'Casino symbols replace leading zeroes in the number.', image: './screenshots/thumb-slots.jpg' },
  { id: 'cards', title: "Fate's Deck", eyebrow: 'Vintage draw', copy: 'Shuffle the deck, draw a card, and turn it face-up.', image: './screenshots/thumb-cards.svg' },
];

function buildHome() {
  if (document.getElementById('homeScreen')) return;
  const home = document.createElement('section');
  home.id = 'homeScreen';
  home.className = 'home-screen';
  home.setAttribute('aria-labelledby', 'homeTitle');
  home.innerHTML = '<div class="home-kicker">THE WHEEL OF FATE</div><h1 id="homeTitle">Choose your game</h1><p class="home-subtitle">Four ways to call the next student.</p><div class="home-grid"></div><p class="home-footer">Choose a game to begin.</p>';

  const grid = home.querySelector('.home-grid');
  MODES.forEach((config) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `home-card home-${config.id}`;
    card.dataset.mode = config.id;
    card.setAttribute('aria-label', `${config.title}. ${config.copy} Enter game.`);
    card.innerHTML = `<span class="home-card-art"><img class="home-card-image" src="${config.image}" alt=""><span class="home-card-glint" aria-hidden="true"></span></span><span class="home-card-copy"><span class="home-card-eyebrow">${config.eyebrow}</span><strong>${config.title}</strong><small>${config.copy}</small><span class="home-card-cta">Enter game <b aria-hidden="true">→</b></span></span>`;
    card.addEventListener('click', () => window.fatesShowGame?.(config.id));
    grid.appendChild(card);
  });

  const app = document.querySelector('.app');
  app.prepend(home);
  const returnButton = document.createElement('button');
  returnButton.className = 'home-return';
  returnButton.type = 'button';
  returnButton.textContent = '← Games';
  returnButton.addEventListener('click', () => window.fatesShowHome?.());
  app.appendChild(returnButton);
  window.fatesShowHome?.();
}

buildHome();
