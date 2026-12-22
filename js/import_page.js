import { $ } from './dom.js';
import { notify } from './functions.js';
import { initI18n } from './i18n.js';
import { setupImport } from './import.js';
import { readPrefs } from './prefs.js';

// Import page, used by Firefox: there the popup closes when a file picker opens.

initI18n();

readPrefs().then(({ theme }) => AppTheme.apply(theme));

setupImport($('import_input'), async (result) => {
  await notify(result);
  // Show the list in the popup when the browser allows it, and close the page
  try { await chrome.action.openPopup(); } catch (_) { }
  const tab = await chrome.tabs.getCurrent();
  if (tab) chrome.tabs.remove(tab.id);
  else window.close();
});
