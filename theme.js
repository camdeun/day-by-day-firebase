/* Appearance preference. Only the non-sensitive theme name is stored on-device.
   Account preference is saved through the planner's existing cloud sync bridge. */
(() => {
  'use strict';
  const DEFAULT = 'pink';
  const CACHE = 'day-by-day-theme-v1';
  const GUEST = 'day-by-day-theme-login-v1';
  const valid = value => value === 'pink' || value === 'energy';
  const get = (storage, key) => {
    try { return window[storage].getItem(key); } catch { return null; }
  };
  const put = (storage, key, value) => {
    try {
      if (value === null) window[storage].removeItem(key);
      else window[storage].setItem(key, value);
    } catch { /* Private/restricted browsers still work for this session. */ }
  };
  let guestChoice = get('sessionStorage', GUEST);
  if (!valid(guestChoice)) guestChoice = null;
  let current = get('localStorage', CACHE);
  if (!valid(current)) current = DEFAULT;
  if (guestChoice) current = guestChoice;
  const syncButtons = () => {
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === current));
    });
  };
  function apply(value) {
    if (!valid(value)) return false;
    current = value;
    document.documentElement.dataset.plannerTheme = value;
    const sheet = document.getElementById('energyTheme');
    if (sheet) sheet.media = value === 'energy' ? 'all' : 'not all';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = value === 'energy' ? '#101d36' : '#e50077';
    put('localStorage', CACHE, value);
    syncButtons();
    return true;
  }
  window.plannerTheme = Object.freeze({
    current: () => current,
    applyAccount: apply,
    peekGuestChoice: () => guestChoice,
    consumeGuestChoice() {
      const chosen = guestChoice;
      guestChoice = null;
      put('sessionStorage', GUEST, null);
      return chosen;
    },
    chooseGuest(value) {
      if (!valid(value)) return false;
      guestChoice = value;
      put('sessionStorage', GUEST, value);
      return apply(value);
    }
  });
  // Run in the head so a returning user gets their chosen design on first paint.
  apply(current);
  document.addEventListener('DOMContentLoaded', syncButtons, { once: true });
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-theme-choice]');
    if (!button) return;
    const choice = button.dataset.themeChoice;
    if (!valid(choice)) return;
    if (button.dataset.themeContext === 'account') {
      window.plannerBridge?.setTheme(choice);
    } else {
      window.plannerTheme.chooseGuest(choice);
    }
  });
})();
