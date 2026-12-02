// The game scenes now use their dedicated CSS animations. A second WebGL
// layer added duplicate cards, a gold torus, and a roulette ball that obscured
// the player-facing outcomes. Keep the animation contract for compatibility.
const originalAnimate = window.fatesAnimateMode;
window.fatesAnimateMode = (mode, student, duration) => {
  if (typeof originalAnimate !== 'function') return Promise.resolve();
  return originalAnimate(mode, student, duration);
};
