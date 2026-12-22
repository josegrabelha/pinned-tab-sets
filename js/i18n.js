// Translations.
//
// Texts live in _locales/<code>/messages.json, the standard extension format,
// so the browser can also use them for the manifest description.  They are read
// here directly, instead of through chrome.i18n, because chrome.i18n cannot be
// switched to a language other than the browser's.

import { readPrefs } from './prefs.js';

export const LANGUAGES = {
  de: 'Deutsch',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  pl: 'Polski',
  pt_BR: 'Português (Brasil)',
  ru: 'Русский',
  ja: '日本語',
  ko: '한국어',
  zh_CN: '简体中文'
};

const FALLBACK = 'en';
const cache = {};
let code = FALLBACK;
let plural = new Intl.PluralRules(FALLBACK);

// Closest available language for a browser tag such as "pt-PT" or "fr-CA".
export function matchLanguage(tag) {
  const [base, ...rest] = String(tag || '').toLowerCase().split(/[-_]/);
  if (base === 'zh') {
    // Only Simplified Chinese is available
    return rest.some((part) => ['tw', 'hk', 'mo', 'hant'].includes(part)) ? FALLBACK : 'zh_CN';
  }
  return Object.keys(LANGUAGES).find((id) => id.toLowerCase().split('_')[0] === base) || FALLBACK;
}

async function read(id) {
  if (!cache[id]) {
    const res = await fetch(chrome.runtime.getURL(`_locales/${id}/messages.json`));
    cache[id] = await res.json();
  }
  return cache[id];
}

// Load the texts for "browser" (the default) or for a specific language.
export async function setLanguage(choice) {
  const next = LANGUAGES[choice] ? choice : matchLanguage(chrome.i18n.getUILanguage());
  await Promise.all([read(FALLBACK), read(next).catch(() => { cache[next] = {}; })]);
  code = next;
  plural = new Intl.PluralRules(code.replace('_', '-'));
  document.documentElement.lang = code.replace('_', '-');
}

export async function initI18n() {
  const { language } = await readPrefs();
  await setLanguage(language);
  translatePage();
  return LANGUAGES[language] ? language : 'browser';
}

// Text for a key, with $1, $2... replaced.  Missing texts fall back to English.
export function t(key, ...values) {
  const entry = cache[code]?.[key] || cache[FALLBACK]?.[key];
  if (!entry) return key;
  return entry.message.replace(/\$(\d)/g, (_, n) => String(values[n - 1] ?? ''));
}

// Text that depends on a number: key_one, key_few, key_many, key_other.
// The number is always $1.
export function tn(key, count, ...values) {
  const form = `${key}_${plural.select(count)}`;
  const name = cache[code]?.[form] ? form : `${key}_other`;
  return t(name, count, ...values);
}

// Fill every element marked with data-i18n attributes.
export function translatePage(root = document) {
  const each = (attr, apply) => root.querySelectorAll(`[${attr}]`)
    .forEach((el) => apply(el, t(el.getAttribute(attr))));
  each('data-i18n', (el, text) => { el.textContent = text; });
  each('data-i18n-tip', (el, text) => { el.dataset.tip = text; });
  each('data-i18n-label', (el, text) => { el.setAttribute('aria-label', text); });
  each('data-i18n-placeholder', (el, text) => { el.placeholder = text; });
}

// "A, B and C" in the current language
export const joinNames = (names) =>
  new Intl.ListFormat(code.replace('_', '-'), { type: 'conjunction' }).format(names);
