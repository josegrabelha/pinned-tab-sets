// Preferences that follow the user between computers: the order of the list, the
// theme and the language.
//
// They are kept in storage.sync, next to the tab sets, with a copy in
// storage.local.  The copy matters because versions up to 1.3.5 delete from
// storage.sync everything that is not a tab set, so a computer that was not
// updated yet can remove them.

const NAMES = {
  order: { sync: '__order', local: 'sortOrder' },
  theme: { sync: '__theme', local: 'theme' },
  language: { sync: '__language', local: 'language' }
};
const SYNC_KEYS = Object.values(NAMES).map((name) => name.sync);

// Whether a key of storage.sync is a preference instead of a tab set
export const isPref = (key) => SYNC_KEYS.includes(key);

// Read the preferences.  What is in storage.sync wins.  A preference that was
// never chosen is undefined.
export async function readPrefs(synced = chrome.storage.sync.get(SYNC_KEYS)) {
  const [sync, local] = await Promise.all([
    synced,
    chrome.storage.local.get([...Object.values(NAMES).map((name) => name.local), 'dark_mode'])
  ]);
  const read = (name) => sync[NAMES[name].sync] ?? local[NAMES[name].local];
  const order = read('order');
  return {
    order: Array.isArray(order) ? order : [],
    // Versions up to 1.3.5 used a dark_mode boolean, which only exists if the
    // user changed the toggle
    theme: read('theme') ?? (typeof local.dark_mode === 'boolean' ? (local.dark_mode ? 'dark' : 'light') : undefined),
    language: read('language')
  };
}

export async function writePref(name, value) {
  await chrome.storage.local.set({ [NAMES[name].local]: value });
  if (name === 'theme') chrome.storage.local.remove('dark_mode');
  try {
    await chrome.storage.sync.set({ [NAMES[name].sync]: value });
  } catch (err) {
    // The local copy is enough for this computer
    console.warn('Could not sync', name, err);
  }
}

// Bring both storages in line: share what only this computer has, and update
// the local copy of what came from another one.
export async function sharePrefs() {
  const [sync, prefs] = await Promise.all([chrome.storage.sync.get(SYNC_KEYS), readPrefs()]);
  const share = {};
  const copy = {};
  for (const [name, keys] of Object.entries(NAMES)) {
    const value = prefs[name];
    if (value === undefined || (name === 'order' && !value.length)) continue;
    if (sync[keys.sync] === undefined) share[keys.sync] = value;
    copy[keys.local] = value;
  }
  if (Object.keys(copy).length) await chrome.storage.local.set(copy);
  if (Object.keys(share).length) await chrome.storage.sync.set(share);
  if (prefs.theme) await chrome.storage.local.remove('dark_mode');
}

// Call back when the theme or the language is changed in another computer.
export function onPrefChange(name, callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = area === 'sync' && changes[NAMES[name].sync];
    // Removed by an old version: keep what we have
    if (!change || change.newValue === undefined) return;
    chrome.storage.local.set({ [NAMES[name].local]: change.newValue });
    callback(change.newValue);
  });
}
