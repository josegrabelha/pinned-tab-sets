import { t } from './i18n.js';
import { isPref, readPrefs, writePref } from './prefs.js';

// The colors a tab set can have.  Only the name is stored; see css for values.
export const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];

// Data that must not outlive the browser session: which sets were opened
// together, the link that opened each tab, an unfinished edit, and the list that
// was just replaced by importing.  storage.session is kept in
// memory only.  Browsers without it use storage.local, cleared on startup.
const session = chrome.storage.session || chrome.storage.local;
const SESSION_KEYS = ['addedSets', 'openedTabs', 'editDraft', 'importUndo'];

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

// Show an error or a warning that has to be read.
export const notify = (text) => swal({ text });

// Ask before doing something.  Resolves to true only if the action is chosen.
// The focus starts on Cancel, so that Enter does not confirm by accident.
export async function confirmDialog(title, text, action, options) {
  return !!await swal({ title, text, buttons: [t('cancel'), action], dangerMode: true, ...options });
}

// Tell the user why a set could not be written.
export function showSaveError(err) {
  console.error('Failed to save tab set:', err);
  const tooBig = /quota/i.test(String(err?.message || err));
  notify(t(tooBig ? 'errorQuota' : 'errorSave'));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Storage key for a set name.  Names within Latin-1 keep the original btoa()
// key, so existing sets are untouched.  Other names (emoji, Japanese, Cyrillic)
// make btoa() throw, so those are encoded from their UTF-8 bytes instead.
export function setIdFromName(name) {
  try {
    return btoa(name);
  } catch (_) {
    return 'u:' + btoa(String.fromCharCode(...new TextEncoder().encode(name)));
  }
}

// Longest name that can be typed for a set
export const NAME_LENGTH = 30;

const isSet = (entry) => typeof entry?.set_name === 'string' && !!entry.set_name.trim();

const cleanTabs = (tabs) => (Array.isArray(tabs) ? tabs : [])
  .filter((url) => typeof url === 'string' && url.trim());

// The ids of the sets in the order of the list.  Sets that are not in the saved
// order, such as the ones that just came from another computer, go to the end.
function sortedIds(stored, order) {
  const ids = Object.keys(stored).filter((id) => isSet(stored[id]));
  const known = [...new Set(order)].filter((id) => ids.includes(id));
  return [...known, ...ids.filter((id) => !known.includes(id))];
}

const readStored = () => chrome.storage.sync.get(null);

async function readOrder(stored) {
  return sortedIds(stored, (await readPrefs(stored)).order);
}

// A tab that is still loading has its address in pendingUrl
const tabUrl = (tab) => tab.url || tab.pendingUrl || '';

// Two addresses that only differ in the #fragment or a final slash are the
// same page for the purposes of Undo and of not opening a tab twice.
const urlKey = (url) => url.replace(/#.*$/, '').replace(/\/$/, '');

// The site of an address, used to tell whether the pinned tabs changed.
// Many sites change their own address while in use, so comparing complete
// addresses would report a change almost all the time.
function siteOf(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol === 'http:' || protocol === 'https:') return hostname.replace(/^www\./, '');
  } catch (_) { }
  return urlKey(url);
}

const sameSites = (a, b) =>
  JSON.stringify(a.map(siteOf).sort()) === JSON.stringify(b.map(siteOf).sort());

// The id of the normal browser window that opened the popup.  In Firefox,
// windows.getCurrent() returns the popup itself, so use the active tab.
async function hostWindowId() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  if (typeof tab?.windowId === 'number') return tab.windowId;
  const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
  return win.id;
}

const pinnedTabs = (windowId) => chrome.tabs.query({ pinned: true, windowId });

// Open addresses as pinned tabs, one by one to keep their order.  An address
// that the browser refuses is skipped (its id is null) instead of stopping.
async function openPinned(urls, windowId) {
  const ids = [];
  for (const url of urls) {
    try {
      const tab = await chrome.tabs.create({ windowId, url, active: false, pinned: true });
      ids.push(tab.id);
    } catch (err) {
      console.warn('Could not open', url, err);
      ids.push(null);
    }
  }
  return ids;
}

const closeTabs = (ids) => Promise.all(ids.map((id) => chrome.tabs.remove(id).catch(() => { })));

// Per-window values: { [windowId]: value }
async function readWindow(area, key, windowId) {
  const data = await area.get(key);
  return data[key]?.[windowId] ?? null;
}

async function writeWindow(area, key, windowId, value) {
  const all = (await area.get(key))[key] || {};
  if (value === null) delete all[windowId];
  else all[windowId] = value;
  await area.set({ [key]: all });
}

const getActive = (win) => readWindow(chrome.storage.local, 'activeTabs', win);
const setActive = (win, id) => writeWindow(chrome.storage.local, 'activeTabs', win, id);
const getAdded = async (win) => (await readWindow(session, 'addedSets', win)) || [];
const setAdded = (win, list) => writeWindow(session, 'addedSets', win, list.length ? list : null);

// The saved link of each pinned tab of a window.  Many links redirect to another
// address, such as a login page, so the current address does not tell which link
// a tab came from.
//   links  { [tabId]: link }
//   base   the links that were pinned when the active set was opened or saved
const getOpened = async (win) => (await readWindow(session, 'openedTabs', win)) || { links: {}, base: null };
const setOpened = (win, opened) => writeWindow(session, 'openedTabs', win, opened);

const linksById = (ids, urls) =>
  Object.fromEntries(ids.map((id, i) => [id, urls[i]]).filter(([id]) => id !== null));

// Whether tabs were pinned or closed since the active set was opened or saved.
// Without that record (after updating the extension) there is no way to be sure,
// so nothing is reported.
function tabsChanged(set, tabs, opened) {
  if (!opened?.base) return false;
  const now = tabs.map((tab) => opened.links[tab.id] || tabUrl(tab)).filter(Boolean);
  return !sameSites(opened.base, now) && !sameSites(cleanTabs(set.tabs), now);
}

// What Undo would do now.  It is offered in the notice of the popup and goes away
// with it, so it is kept here and not in the storage.  The type is:
//   add      tabs were opened next to the others
//   replace  tabs that were not in any saved set were replaced
//   import   the whole list was replaced by importing
let lastUndo = null;

// ---------------------------------------------------------------------------
// Tab sets
// ---------------------------------------------------------------------------

export const Sets = {

  // Everything the popup needs to draw the list, in a single round trip.
  async read() {
    const win = await hostWindowId();
    const reading = readStored();
    const [stored, prefs, local, sess, tabs] = await Promise.all([
      reading,
      readPrefs(reading),
      chrome.storage.local.get('activeTabs'),
      session.get(['addedSets', 'openedTabs', 'importUndo']),
      pinnedTabs(win)
    ]);

    // The import can happen in another page (Firefox), which leaves its Undo here.
    // Take it, so that it is offered only once.
    if (sess.importUndo) {
      lastUndo = { type: 'import', ...sess.importUndo };
      await session.remove('importUndo');
    }

    // Remove invalid entries from the sync area
    const invalid = Object.keys(stored).filter((id) => !isSet(stored[id]) && !isPref(id));
    if (invalid.length) chrome.storage.sync.remove(invalid);

    const order = sortedIds(stored, prefs.order);
    const pinnedIds = tabs.map((tab) => tab.id);
    // A set opened with + stops being marked when none of its tabs remain
    const added = (sess.addedSets?.[win] || [])
      .filter((entry) => stored[entry.id] && entry.tabIds.some((id) => pinnedIds.includes(id)))
      .map((entry) => entry.id);
    const activeId = local.activeTabs?.[win];
    const active = isSet(stored[activeId]) ? activeId : null;
    const changed = !!active && !added.length &&
      tabsChanged(stored[active], tabs, sess.openedTabs?.[win]);

    return {
      sets: order.map((id) => ({ id, ...stored[id], tabs: cleanTabs(stored[id].tabs) })),
      active,
      added,
      changed,
      pinned: tabs.length,
      undo: Sets.pendingUndo()
    };
  },

  // What the notice tells about Undo, if there is something to undo.
  pendingUndo() {
    if (!lastUndo) return null;
    const { type, ids, already, count, sets } = lastUndo;
    if (type === 'add') return { type, opened: ids.length, already };
    return { type, count: type === 'import' ? Object.keys(sets).length : count };
  },

  setOrder: (ids) => writePref('order', ids),

  async exists(id) {
    return isSet((await chrome.storage.sync.get(id))[id]);
  },

  // Save the pinned tabs under a name and make it the active set of the window.
  // Resolves to false when there is nothing to save.
  async save(name) {
    name = String(name || '').trim();
    if (!name) return false;
    const win = await hostWindowId();
    const pinned = (await pinnedTabs(win)).filter(tabUrl);
    const tabs = pinned.map(tabUrl);
    if (!tabs.length) return false;

    const id = setIdFromName(name);
    // When overwriting, keep the autoload and the color
    const stored = await readStored();
    const old = stored[id];
    const entry = { set_name: name, autoload: old?.autoload ? 1 : 0, tabs };
    if (COLORS.includes(old?.color)) entry.color = old.color;
    const order = await readOrder(stored);
    await chrome.storage.sync.set({ [id]: entry });
    if (!order.includes(id)) await Sets.setOrder([...order, id]);
    await setActive(win, id);
    await setAdded(win, []);
    await setOpened(win, { links: linksById(pinned.map((tab) => tab.id), tabs), base: tabs });
    if (lastUndo?.type === 'add') lastUndo = null;
    return true;
  },

  // Open a set and replace the pinned tabs of the window.  More sets can be
  // opened together with it (several sets with autoload).
  // Resolves to { opened, failed }.
  async load(id, windowId, together = []) {
    const win = windowId ?? await hostWindowId();
    const stored = await readStored();
    if (!isSet(stored[id])) return { opened: 0, failed: 0 };

    const old = await pinnedTabs(win);
    const [previousActive, previousAdded] = [await getActive(win), await getAdded(win)];
    const previousOpened = await getOpened(win);

    // Open the new tabs before closing the old ones: closing the last tab
    // would close the window.
    const newIds = [];
    const newLinks = {};
    const known = new Set();
    const added = [];
    let active = null;
    let failed = 0;
    for (const setId of [id, ...together]) {
      // The first set is opened as it is.  The next ones skip repeated tabs.
      const links = cleanTabs(stored[setId]?.tabs).filter((url) => setId === id || !known.has(urlKey(url)));
      const results = await openPinned(links, win);
      const ids = results.filter((tabId) => tabId !== null);
      links.forEach((url) => known.add(urlKey(url)));
      Object.assign(newLinks, linksById(results, links));
      failed += results.length - ids.length;
      if (!ids.length) continue;
      newIds.push(...ids);
      if (active) added.push({ id: setId, tabIds: ids });
      else active = setId;
    }
    if (!newIds.length) return { opened: 0, failed };

    // Offer Undo only if some of the replaced tabs are not in any saved set
    const saved = new Set(Object.values(stored).filter(isSet)
      .flatMap((entry) => cleanTabs(entry.tabs)).map(urlKey));
    const replaced = old.map((tab) => ({ id: tab.id, url: tabUrl(tab) })).filter((tab) => tab.url);
    // A tab that was redirected still counts as the link that opened it
    const isSaved = (tab) =>
      [tab.url, previousOpened.links[tab.id]].some((url) => url && saved.has(urlKey(url)));
    const unsaved = replaced.filter((tab) => !isSaved(tab));
    lastUndo = unsaved.length ? {
      type: 'replace', win, tabs: replaced, count: unsaved.length, newIds,
      active: previousActive, added: previousAdded, opened: previousOpened
    } : null;

    // Save the state first: closing tabs can also close the popup
    await setAdded(win, added);
    await setOpened(win, { links: newLinks, base: Object.values(newLinks) });
    await setActive(win, active);
    await closeTabs(old.map((tab) => tab.id));
    return { opened: newIds.length, failed };
  },

  // Open a set and keep the pinned tabs of the window.  Tabs that are already
  // pinned are not opened again.  Resolves to { opened, already, failed }.
  async add(id) {
    const win = await hostWindowId();
    const entry = (await chrome.storage.sync.get(id))[id];
    if (!isSet(entry)) return { opened: 0, already: 0, failed: 0 };

    const current = await pinnedTabs(win);
    const previousOpened = await getOpened(win);
    const known = new Set(current
      .flatMap((tab) => [tabUrl(tab), previousOpened.links[tab.id] || '']).filter(Boolean).map(urlKey));
    const wanted = cleanTabs(entry.tabs);
    const missing = wanted.filter((url) => !known.has(urlKey(url)));
    const [previousActive, previousAdded] = [await getActive(win), await getAdded(win)];

    const results = await openPinned(missing, win);
    const ids = results.filter((tabId) => tabId !== null);
    const already = wanted.length - missing.length;

    if (ids.length) {
      const newLinks = linksById(results, missing);
      await setOpened(win, {
        links: { ...previousOpened.links, ...newLinks },
        base: current.length ? previousOpened.base : Object.values(newLinks)
      });
      if (!current.length) {
        // Nothing else was pinned, so this is the same as loading it
        await setActive(win, id);
        await setAdded(win, []);
      } else if (id !== previousActive) {
        const others = previousAdded.filter((item) => item.id !== id);
        const mine = previousAdded.find((item) => item.id === id);
        await setAdded(win, [...others, { id, tabIds: [...(mine?.tabIds || []), ...ids] }]);
      }
      lastUndo = {
        type: 'add', win, ids, already,
        active: previousActive, added: previousAdded, opened: previousOpened
      };
    }
    return { opened: ids.length, already, failed: results.length - ids.length };
  },

  // Undo what the notice of the popup tells.
  async undo() {
    const undo = lastUndo;
    if (!undo) return;
    if (undo.type === 'import') {
      await undoImport(undo);
    } else if (undo.type === 'add') {
      await setActive(undo.win, undo.active);
      await setAdded(undo.win, undo.added);
      await setOpened(undo.win, undo.opened);
      await closeTabs(undo.ids);
    } else if (!await undoReplace(undo)) {
      return; // keep Undo available
    }
    lastUndo = null;
  },

  dismissUndo() {
    lastUndo = null;
  },

  // Change the name, color and links of a set.
  async edit(id, { name, color, tabs }) {
    const stored = await readStored();
    const old = stored[id];
    const order = await readOrder(stored);
    const newId = setIdFromName(name);
    const entry = { set_name: name, autoload: old?.autoload ? 1 : 0, tabs };
    if (COLORS.includes(color)) entry.color = color;
    await chrome.storage.sync.set({ [newId]: entry });
    if (newId === id) return;

    // The key comes from the name, so a new name moves the set
    await chrome.storage.sync.remove(id);
    const { activeTabs = {} } = await chrome.storage.local.get('activeTabs');
    const move = (key) => (key === id ? newId : key);
    for (const win of Object.keys(activeTabs)) activeTabs[win] = move(activeTabs[win]);
    await chrome.storage.local.set({ activeTabs });
    await Sets.setOrder(order.filter((key) => key !== newId).map(move));
    const { addedSets = {} } = await session.get('addedSets');
    for (const win of Object.keys(addedSets)) {
      addedSets[win] = addedSets[win]
        .filter((item) => item.id !== newId)
        .map((item) => ({ ...item, id: move(item.id) }));
    }
    await session.set({ addedSets });
  },

  async delete(id) {
    const order = await readOrder(await readStored());
    await chrome.storage.sync.remove(id);
    const { activeTabs = {} } = await chrome.storage.local.get('activeTabs');
    for (const win of Object.keys(activeTabs)) if (activeTabs[win] === id) delete activeTabs[win];
    await chrome.storage.local.set({ activeTabs });
    await Sets.setOrder(order.filter((key) => key !== id));
  },

  // Whether a set opens when the browser starts.  There can be several.
  async setAutoload(id, on) {
    const entry = (await chrome.storage.sync.get(id))[id];
    if (isSet(entry)) await chrome.storage.sync.set({ [id]: { ...entry, autoload: on ? 1 : 0 } });
  },

  // Called when the browser starts.  The first set of the list becomes the
  // active one, and the others are opened together with it.
  async autoLoad(windowId) {
    const stored = await readStored();
    const [first, ...others] = (await readOrder(stored)).filter((id) => stored[id].autoload == 1);
    if (first) await Sets.load(first, windowId, others);
    else await setActive(windowId, null);
  },

  // Resolves to false when there is nothing to export.
  async export() {
    const stored = await readStored();
    const sets = validSets(stored);
    if (!Object.keys(sets).length) return false;
    const payload = { ...sets, __sortOrder: (await readOrder(stored)).filter((id) => sets[id]) };
    const date = new Date().toISOString().replaceAll(/[.:]/g, '-');
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    saveAs(blob, `PinnedTabSets_export_${date}.json`);
    return true;
  },

  // Compare an exported file with the list, without changing anything.
  // Resolves to:
  //   sets       the sets of the file, in order
  //   current    how many sets are in the list
  //   conflicts  names that are also in the list, with different contents
  async readImport(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('bad-file');
    const { __sortOrder: order, ...rest } = data;
    const valid = validSets(rest);
    const byName = new Map();
    for (const id of sortedIds(valid, Array.isArray(order) ? order : [])) {
      byName.set(valid[id].set_name, valid[id]);
    }
    const stored = validSets(await readStored(), { empty: true });
    const mine = new Map(Object.values(stored).map((entry) => [entry.set_name, entry]));
    const sets = [...byName.values()];
    return {
      sets,
      current: mine.size,
      conflicts: sets.map((set) => set.set_name)
        .filter((name) => mine.has(name) && !sameContents(mine.get(name), byName.get(name)))
    };
  },

  // Add imported sets to the end of the list.  The sets already in it keep their
  // place and autoload.  With a repeated name and different contents, "replace"
  // decides between the one in the file and keeping both.
  // Resolves to { imported, same }.
  async addImport(sets, { replace }) {
    const stored = await readStored();
    const order = await readOrder(stored);
    const ids = new Map(order.map((id) => [stored[id].set_name.trim(), id]));
    const isFirst = !order.length;
    const changes = {};
    let same = 0;
    for (const set of sets) {
      const id = ids.get(set.set_name);
      if (id && sameContents(stored[id], set)) {
        same++;
      } else if (id && replace) {
        changes[id] = { ...set, autoload: stored[id].autoload ? 1 : 0 };
      } else {
        const name = id ? freeName(set.set_name, ids) : set.set_name;
        const newId = setIdFromName(name);
        ids.set(name, newId);
        order.push(newId);
        // Imported sets do not start opening by themselves next to others
        changes[newId] = { ...set, set_name: name, autoload: isFirst ? set.autoload : 0 };
      }
    }
    // All or nothing: the browser refuses the whole write if it does not fit
    if (Object.keys(changes).length) await chrome.storage.sync.set(changes);
    await Sets.setOrder([...new Set(order)]);
    return { imported: Object.keys(changes).length, same };
  },

  // Make the list equal to the imported one.  Undo brings the old one back.
  async replaceWithImport(sets) {
    const stored = await readStored();
    const order = await readOrder(stored);
    const old = Object.fromEntries(order.map((id) => [id, stored[id]]));
    const added = Object.fromEntries(sets.map((set) => [setIdFromName(set.set_name), set]));
    await chrome.storage.sync.remove(order);
    try {
      await chrome.storage.sync.set(added);
    } catch (err) {
      await chrome.storage.sync.remove(Object.keys(added));
      await chrome.storage.sync.set(old);
      throw err;
    }
    await Sets.setOrder(Object.keys(added));
    await session.set({ importUndo: { sets: old, order, added } });
    return { imported: sets.length, same: 0 };
  },

  draft: {
    read: async () => (await session.get('editDraft')).editDraft || null,
    write: (draft) => session.set({ editDraft: draft }),
    clear: () => session.remove('editDraft')
  }
};

// Bring back the pinned tabs from before opening a set.  Resolves to false when
// none of them could be opened.
async function undoReplace({ win, tabs, newIds, active, added, opened }) {
  const results = await openPinned(tabs.map((tab) => tab.url), win);
  if (results.every((tabId) => tabId === null)) return false;
  // The tabs are new, so point what is known about them to their new ids
  const renamed = new Map(tabs.map((tab, i) => [tab.id, results[i]]));
  await setActive(win, active);
  await setAdded(win, added
    .map((entry) => ({ ...entry, tabIds: entry.tabIds.map((tabId) => renamed.get(tabId)).filter(Boolean) }))
    .filter((entry) => entry.tabIds.length));
  await setOpened(win, {
    links: linksById(results, tabs.map((tab) => opened.links[tab.id] || tab.url)),
    base: opened.base
  });
  await closeTabs(newIds);
  return true;
}

// Bring back the list from before replacing it with an imported one.  Sets that
// were created since then are kept.
async function undoImport({ sets, order, added }) {
  const stored = await readStored();
  const untouched = Object.keys(added).filter((id) => JSON.stringify(stored[id]) === JSON.stringify(added[id]));
  await chrome.storage.sync.remove(untouched);
  await chrome.storage.sync.set(sets);
  await Sets.setOrder([...order, ...(await readOrder(stored)).filter((id) => !untouched.includes(id) && !sets[id])]);
}

// The browser can give a tab a new id, such as when it unloads the tab to save
// memory.  Several can change at once, so handle one at a time.
let replacing = Promise.resolve();
export function tabReplaced(newId, oldId) {
  replacing = replacing.then(() => moveTab(newId, oldId)).catch(console.error);
  return replacing;
}

async function moveTab(newId, oldId) {
  const { openedTabs = {}, addedSets = {} } = await session.get(['openedTabs', 'addedSets']);
  const move = (ids) => ids.map((id) => (id === oldId ? newId : id));
  for (const { links } of Object.values(openedTabs)) {
    if (!links[oldId]) continue;
    links[newId] = links[oldId];
    delete links[oldId];
  }
  for (const entry of Object.values(addedSets).flat()) entry.tabIds = move(entry.tabIds);
  await session.set({ openedTabs, addedSets });
}

// Whether two sets have the same links and color.  Autoload does not count.
const sameContents = (a, b) => JSON.stringify([cleanTabs(a.tabs), a.color || null]) ===
  JSON.stringify([cleanTabs(b.tabs), b.color || null]);

// "Work" -> "Work (2)", within the longest name allowed
function freeName(name, used) {
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const free = [...name].slice(0, NAME_LENGTH - suffix.length).join('').trimEnd() + suffix;
    if (!used.has(free)) return free;
  }
}

// Keep only sets with a name and at least one address, and only known fields.
function validSets(data, { empty = false } = {}) {
  const sets = {};
  for (const [id, entry] of Object.entries(data)) {
    if (!isSet(entry)) continue;
    const tabs = cleanTabs(entry.tabs);
    if (!tabs.length && !empty) continue;
    sets[id] = { set_name: entry.set_name.trim(), autoload: entry.autoload ? 1 : 0, tabs };
    if (COLORS.includes(entry.color)) sets[id].color = entry.color;
  }
  return sets;
}

// ---------------------------------------------------------------------------
// Browser startup
// ---------------------------------------------------------------------------

export const Autoload = (() => {
  let ranOnce = false;

  return {
    // Forget what only made sense in the previous browser session.  Window and
    // tab ids change on every start.  User preferences are not touched.
    async reset() {
      await chrome.storage.local.remove(['activeTabs', ...SESSION_KEYS]);
    },

    async windowCreated(window) {
      ranOnce = true;
      const windows = await chrome.windows.getAll();
      if (windows.length < 2 && window.type === 'normal') {
        await Sets.autoLoad(window.id);
      }
    },

    // windows.onCreated does not fire reliably for the first window, so run the
    // autoload directly.  Wait a little first, so that browsers that do fire it
    // (Brave) do not load the set twice.
    async manual() {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!ranOnce) await Autoload.windowCreated(await chrome.windows.getCurrent());
    }
  };
})();
