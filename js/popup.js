import { $, el, fadeIn, fadeOut, slideClose, slideOpen } from './dom.js';
import { cancelEdit, isEditing, openEdit, setupEdit } from './edit.js';
import { Sets, confirmDialog, notify, setIdFromName, showSaveError } from './functions.js';
import { LANGUAGES, initI18n, joinNames, setLanguage, t, tn, translatePage } from './i18n.js';
import { followHeight } from './height.js';
import { setupImport } from './import.js';
import { filterList, renderList } from './list.js';
import { onPrefChange, readPrefs, sharePrefs, writePref } from './prefs.js';
import { setupTooltips } from './tooltip.js';

// How long a notice such as "Work updated" stays
const FLASH_TIME = 3000;
// How long the other notices stay, and Undo with them
const NOTICE_TIME = 10000;
const NOTICE_STEP = 250;

let data = null;          // what Sets.read() returned
let saving = false;       // the save field is open
let searching = false;    // the search field is open
let message = '';         // extra text for the notice, about the last action
let flash = '';           // a short notice that goes away by itself
let busy = false;         // tabs are being opened

// ---------------------------------------------------------------------------
// Title bar
// ---------------------------------------------------------------------------

function noticeText() {
  const parts = [];
  if (data.undo?.type === 'replace') parts.push(tn('replaced', data.undo.count));
  if (data.undo?.type === 'import') parts.push(tn('listReplaced', data.undo.count));
  if (data.undo?.type === 'add') {
    parts.push(tn('opened', data.undo.opened));
    if (data.undo.already) parts.push(tn('already', data.undo.already));
  }
  if (message) parts.push(message);
  return parts.join(' · ');
}

function drawTitleBar() {
  const empty = !data.sets.length;
  const canSave = data.pinned > 0;
  const firstSave = empty && canSave;
  // With no sets the field is open by itself.  When the first ones arrive in
  // another way (import or sync), it closes, unless there is a name typed.
  if (!firstSave && !saving && !$('save_box').hidden) {
    if ($('save-name').value) saving = true;
    else $('save_box').hidden = true;
  }
  const saveOpen = firstSave || saving;
  const text = !saveOpen && !searching && !empty ? flash || noticeText() : '';

  const wasHidden = $('notice').hidden;
  $('notice_text').textContent = text;
  $('notice_text').title = text;
  $('notice_check').toggleAttribute('hidden', !flash); // svg elements have no .hidden
  $('notice_undo').hidden = !!flash || !data.undo;
  $('notice_close').hidden = !!flash;
  if (text && wasHidden) fadeIn($('notice'));
  else $('notice').hidden = !text;

  if (saveOpen && $('save_box').hidden) slideOpen($('save_box'));
  $('save_close').hidden = firstSave;
  $('save-name').placeholder = tn('saveName', data.pinned);
  $('save-name').setAttribute('aria-label', tn('saveName', data.pinned));
  $('save-button').disabled = !$('save-name').value.trim();

  $('save_open').hidden = empty || saveOpen;
  const compact = (!!text && !flash) || searching;
  $('save_open').classList.toggle('compact', compact);
  $('save_open').setAttribute('aria-disabled', String(!canSave));
  // With its text visible, the button needs no tooltip
  $('save_open').dataset.tip = canSave ? (compact ? t('savePinned') : '') : t('pinFirst');

  $('search_open').hidden = empty || saveOpen || searching || !!text;

  $('no_sets').hidden = !firstSave;
  $('welcome').hidden = !empty || canSave;
}

// Tell that something went well, without interrupting.
let flashTimer = 0;
function showFlash(text) {
  clearTimeout(flashTimer);
  flash = text;
  drawTitleBar();
  flashTimer = setTimeout(async () => {
    await fadeOut($('notice'));
    flash = '';
    drawTitleBar();
  }, FLASH_TIME);
}

function clearFlash() {
  clearTimeout(flashTimer);
  flash = '';
}

// Count the time of a notice.  It stops while the mouse or the keyboard focus is
// on it.  When it ends, Undo is no longer offered.
let noticeTimer = 0;
function startNotice() {
  let left = NOTICE_TIME;
  noticeTimer = setInterval(() => {
    if (busy || $('notice').matches(':hover, :focus-within')) return;
    left -= NOTICE_STEP;
    if (left <= 0) endNotice();
  }, NOTICE_STEP);
}

function stopNotice() {
  clearInterval(noticeTimer);
  noticeTimer = 0;
}

async function endNotice() {
  stopNotice();
  Sets.dismissUndo();
  message = '';
  data.undo = null;
  if (flash) return; // it goes away by itself
  if (!$('notice').hidden) await fadeOut($('notice'));
  drawTitleBar();
}

async function openSave() {
  if (!data.pinned) return;
  if (searching) await closeSearch();
  saving = true;
  drawTitleBar();
  $('save-name').focus();
}

async function closeSave() {
  if (!saving) return;
  await slideClose($('save_box'));
  saving = false;
  $('save-name').value = '';
  drawTitleBar();
}

function openSearch() {
  if (searching || !data.sets.length) return;
  if (saving) {
    saving = false;
    $('save_box').hidden = true;
  }
  searching = true;
  // Keep the height while filtering, so the popup does not resize on every key
  $('list_view').style.minHeight = `${$('list_view').offsetHeight}px`;
  $('load-area').classList.add('searching');
  drawTitleBar();
  slideOpen($('search_box'));
  $('search_input').focus();
}

async function closeSearch() {
  if (!searching) return;
  $('search_input').value = '';
  filterList(data, '');
  await slideClose($('search_box'));
  searching = false;
  $('list_view').style.minHeight = '';
  $('load-area').classList.remove('searching');
  drawTitleBar();
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

async function refresh(reading = Sets.read()) {
  data = await reading;
  renderList(data, (order) => Sets.setOrder(order));
  $('no_match').hidden = true;
  if (searching) filterList(data, $('search_input').value);
  drawTitleBar();
  if (!noticeText()) stopNotice();
  else if (!noticeTimer) startNotice();
}

// Run an action that opens or closes tabs, one at a time.
async function run(action) {
  if (busy) return;
  busy = true;
  message = '';
  clearFlash();
  stopNotice();
  try {
    await closeSearch();
    await action();
  } catch (err) {
    console.error(err);
  } finally {
    busy = false;
  }
  await refresh();
}

const failedText = (count) => (count ? tn('failed', count) : '');

const actions = {
  load: (set) => run(async () => {
    message = failedText((await Sets.load(set.id)).failed);
  }),

  add: (set) => run(async () => {
    const { opened, already, failed } = await Sets.add(set.id);
    message = failedText(failed);
    // Nothing to undo, but say why nothing happened
    if (!opened && already) message = [tn('already', already), message].filter(Boolean).join(' · ');
  }),

  async save(set) {
    const others = data.sets.filter((item) => data.added.includes(item.id)).map((item) => item.set_name);
    const text = others.length
      ? t('updateMixedText', data.pinned, joinNames(others))
      : t('updateText', set.tabs.length, data.pinned);
    if (!await confirmDialog(t('updateTitle', set.set_name), data.pinned ? text : '', t('updateAction'))) return;
    try {
      const saved = await Sets.save(set.set_name);
      message = '';
      await refresh();
      if (saved) showFlash(t('updatedName', set.set_name));
      else notify(t('nothingToSave'));
    } catch (err) {
      showSaveError(err);
    }
  },

  edit: (set) => edit(set),

  async delete(set) {
    const text = t('deleteText', set.tabs.length);
    const options = { className: 'dialog-delete' };
    if (!await confirmDialog(t('deleteTitle', set.set_name), text, t('delete'), options)) return;
    await Sets.delete(set.id);
    if (data.sets.length === 1) await closeSearch();
    await refresh();
  }
};

function edit(set, draft) {
  openEdit(set, draft, (saved) => {
    if (saved) refresh();
  });
}

async function saveNew() {
  const name = $('save-name').value.trim();
  if (!name) return;
  if (await Sets.exists(setIdFromName(name))) {
    if (!await confirmDialog(t('replaceTitle', name), t('replaceText'), t('overwrite'))) return;
  }
  try {
    if (!await Sets.save(name)) {
      notify(t('nothingToSave'));
      return;
    }
    message = '';
    if (saving) await closeSave();
    $('save_box').hidden = true;
    $('save-name').value = '';
    await refresh();
    // A new set goes to the end of the list, which can be out of view
    $('load-area').querySelector('.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (err) {
    showSaveError(err);
  }
}

function setupList() {
  $('load-area').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    const { id } = button.closest('.load-row').dataset;
    actions[button.dataset.action](data.sets.find((set) => set.id === id));
  });

  $('load-area').addEventListener('change', (event) => {
    if (!event.target.matches('.autoload-radio')) return;
    const { id } = event.target.closest('.load-row').dataset;
    Sets.setAutoload(id, event.target.checked).catch(showSaveError);
  });

  $('notice_undo').addEventListener('click', () => run(() => Sets.undo()));
  $('notice_close').addEventListener('click', endNotice);

  $('save_open').addEventListener('click', openSave);
  $('save_close').addEventListener('click', closeSave);
  $('save-button').addEventListener('click', saveNew);
  $('save-name').addEventListener('input', () => {
    $('save-button').disabled = !$('save-name').value.trim();
  });
  $('save-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) saveNew();
  });

  // Clicking elsewhere closes the field, unless there is something typed
  $('save_box').addEventListener('focusout', (event) => {
    if (!$('save-name').value && !$('save_box').contains(event.relatedTarget)) closeSave();
  });

  $('search_open').addEventListener('click', openSearch);
  $('search_close').addEventListener('click', closeSearch);
  $('search_input').addEventListener('input', () => filterList(data, $('search_input').value));
  $('search_input').addEventListener('blur', (event) => {
    if (!$('search_input').value && event.relatedTarget !== $('search_close')) closeSearch();
  });

  // On a new computer the sets can arrive from sync while the popup is open
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && data && !data.sets.length && !isEditing()) refresh();
  });
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const menus = [];

// A button that opens the menu next to it.
function setupMenu(wrapId, buttonId, onOpen = () => { }) {
  const wrap = $(wrapId);
  const button = $(buttonId);
  const menu = {
    isOpen: () => wrap.classList.contains('open'),
    contains: (node) => wrap.contains(node),
    toggle(open) {
      wrap.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
      if (open) onOpen();
    },
    close() {
      menu.toggle(false);
      button.focus();
    }
  };
  button.addEventListener('click', () => menu.toggle(!menu.isOpen()));
  menus.push(menu);
  return menu;
}

function setupTheme() {
  const menu = setupMenu('theme_wrap', 'theme_btn');
  const options = document.querySelectorAll('[data-theme-option]');

  const show = (theme) => {
    const current = AppTheme.apply(theme);
    options.forEach((option) => {
      option.setAttribute('aria-checked', String(option.dataset.themeOption === current));
    });
  };

  readPrefs().then(({ theme }) => show(theme));
  onPrefChange('theme', show);

  options.forEach((option) => {
    option.addEventListener('click', () => {
      const theme = option.dataset.themeOption;
      show(theme);
      menu.close();
      writePref('theme', theme);
    });
  });
}

function setupMainMenu(language) {
  const showLanguages = (show) => {
    $('menu_main').hidden = show;
    $('menu_languages').hidden = !show;
  };
  const menu = setupMenu('main_wrap', 'menu_btn', () => showLanguages(false));

  // Language
  for (const [code, name] of Object.entries(LANGUAGES)) {
    const check = document.querySelector('[data-language="browser"] .menu-check').cloneNode(true);
    $('language_list').append(el('button', {
      class: 'menu-item', role: 'menuitemradio', 'data-language': code, lang: code.replace('_', '-')
    }, name, check));
  }
  const options = document.querySelectorAll('[data-language]');
  const showLanguage = (choice) => {
    $('language_current').textContent = LANGUAGES[choice]?.replace(/ \(.*/, '') || t('browser');
    options.forEach((option) => {
      option.setAttribute('aria-checked', String(option.dataset.language === choice));
    });
  };
  showLanguage(language);
  $('menu_language').addEventListener('click', () => showLanguages(true));
  $('language_back').addEventListener('click', () => showLanguages(false));
  const useLanguage = async (choice) => {
    await setLanguage(choice);
    translatePage();
    showLanguage(choice);
    if (!isEditing()) refresh();
  };
  onPrefChange('language', useLanguage);
  options.forEach((option) => {
    option.addEventListener('click', async () => {
      const choice = option.dataset.language;
      menu.close();
      await writePref('language', choice);
      await useLanguage(choice);
    });
  });

  // Export and import
  $('menu_export').addEventListener('click', async () => {
    menu.close();
    try {
      if (!await Sets.export()) notify(t('exportNone'));
    } catch (_) {
      notify(t('exportFailed'));
    }
  });
  const importSets = async () => {
    menu.toggle(false);
    if (/firefox/i.test(navigator.userAgent)) {
      // The popup closes when a file picker opens, so use a page
      await chrome.tabs.create({ url: chrome.runtime.getURL('import.html') });
      window.close();
    } else {
      $('import_input').click();
    }
  };
  $('menu_import').addEventListener('click', importSets);
  $('welcome_import').addEventListener('click', importSets);
  $('menu_report').addEventListener('click', () => menu.toggle(false));
  setupImport($('import_input'), async (result, replaced) => {
    if (isEditing()) return;
    message = '';
    clearFlash();
    stopNotice();
    await refresh();
    // After replacing the list, the notice with Undo already tells it
    if (!replaced) showFlash(result);
  });
}

// ---------------------------------------------------------------------------
// Keyboard and outside clicks
// ---------------------------------------------------------------------------

// What Escape should close, if anything.  With nothing open the browser closes
// the popup, as usual.
function escapeAction() {
  if (document.querySelector('.swal-overlay--show-modal')) return () => swal.close();
  const menu = menus.find((item) => item.isOpen());
  if (menu) return () => menu.close();
  if (isEditing()) return cancelEdit;
  if (searching) return closeSearch;
  if (saving) return closeSave;
  return null;
}

function setupKeyboard() {
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const action = escapeAction();
      if (!action) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      action();
    } else if (event.key.toLowerCase() === 'f' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
      if (!data || isEditing() || !data.sets.length) return;
      event.preventDefault();
      if (searching) $('search_input').focus();
      else openSearch();
    }
  }, true);

  document.addEventListener('click', (event) => {
    menus.forEach((menu) => {
      if (menu.isOpen() && !menu.contains(event.target)) menu.toggle(false);
    });
  }, true);
}

// ---------------------------------------------------------------------------

async function start() {
  const height = followHeight($('app'));
  // Start reading the sets now, while the texts load
  const reading = Sets.read();
  setupTheme();
  setupKeyboard();
  setupTooltips();
  const language = await initI18n();
  setupMainMenu(language);
  setupEdit();
  setupList();
  await refresh(reading);

  const draft = await Sets.draft.read();
  const set = draft && data.sets.find((item) => item.id === draft.id);
  if (set) edit(set, draft);
  else if (!data.sets.length && data.pinned) $('save-name').focus();
  height.animate();
  sharePrefs();
}

start().catch((err) => console.error('Failed to start:', err));
