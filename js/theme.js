// Theme handling shared by the popup and the import page.
// Loaded in <head> before the stylesheet so the right theme is applied before
// the first paint, without a flash of the wrong one.
//
// The preference itself is in prefs.js.  localStorage only holds a copy, because
// it is the one that can be read synchronously here.
globalThis.AppTheme = (() => {
  const OPTIONS = ['system', 'light', 'dark'];
  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  let current = 'system';

  function render() {
    root.dataset.theme = current;
    root.classList.toggle('dark-mode', current === 'dark' || (current === 'system' && systemDark.matches));
  }

  function apply(theme) {
    current = OPTIONS.includes(theme) ? theme : 'system';
    render();
    try { localStorage.setItem('theme', current); } catch (_) { }
    return current;
  }

  // Follow the system while the page is open
  systemDark.addEventListener('change', render);

  let cached = null;
  try { cached = localStorage.getItem('theme'); } catch (_) { }
  current = OPTIONS.includes(cached) ? cached : 'system';
  render();

  return { apply };
})();
