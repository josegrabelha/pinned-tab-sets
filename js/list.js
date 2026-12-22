import { $, el, icon } from './dom.js';
import { COLORS } from './functions.js';
import { t, tn } from './i18n.js';
import { enableSorting } from './sorting.js';

function button(name, symbol, label, attrs) {
  return el('button', {
    type: 'button', class: `set-${name}`, 'data-action': name, 'data-tip': label, 'aria-label': label, ...attrs
  }, icon(symbol));
}

function dragHandle() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 12 18');
  svg.setAttribute('aria-hidden', 'true');
  for (const cy of [3, 9, 15]) {
    for (const cx of [3, 9]) {
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', cx);
      dot.setAttribute('cy', cy);
      dot.setAttribute('r', 1.5);
      svg.append(dot);
    }
  }
  return el('span', { class: 'drag-handle', 'data-tip': t('drag') }, svg);
}

function setRow(set, data) {
  const active = set.id === data.active;
  const changed = active && data.changed;
  const state = active ? ' active' : (data.added.includes(set.id) ? ' added' : '');

  const autoload = el('input', { type: 'checkbox', class: 'autoload-radio', 'aria-label': t('autoloadHint') });
  autoload.checked = !!set.autoload;

  return el('div', { class: `load-row${state}`, 'data-id': set.id },
    dragHandle(),
    el('span', { class: 'set-title' },
      COLORS.includes(set.color) ? el('span', { class: 'set-color', 'data-color': set.color }) : null,
      el('span', { class: 'set-name', title: set.set_name }, set.set_name),
      el('span', { class: 'set-count' }, tn('tabs', set.tabs.length))),
    el('label', { class: 'autoload-wrapper', 'data-tip': t('autoloadHint') },
      autoload,
      el('span', { class: 'switch' }),
      el('span', { class: 'autoload-desc' }, t('autoload'))),
    el('div', { class: 'button-wrap' },
      button('load', 'load', t('openReplace')),
      button('add', 'add', t('openKeep')),
      button('save', 'save', t(changed ? 'updateChanged' : 'update'), {
        class: `set-save${changed ? ' changed' : ''}`, 'aria-disabled': !active && 'true'
      }),
      button('edit', 'edit', t('edit')),
      button('delete', 'delete', t('delete'))));
}

// Draw the list, keeping its scroll position.
export function renderList(data, onReorder) {
  const area = $('load-area');
  const scroll = area.scrollTop;
  area.replaceChildren(...data.sets.map((set) => setRow(set, data)));
  area.scrollTop = scroll;
  enableSorting(area, onReorder);
}

// Ignore case and accents: "reuniao" finds "Reunião"
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// All links start the same way, so that part would match any search
const linkText = (text) => text.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^www\./i, '');

// Show only the sets whose name, or any link, contains the text.
export function filterList(data, text) {
  const query = plain(text.trim());
  const link = linkText(query);
  let found = 0;
  for (const row of $('load-area').children) {
    const set = data.sets.find((item) => item.id === row.dataset.id);
    const match = !query || plain(set.set_name).includes(query) ||
      (!!link && set.tabs.some((url) => plain(linkText(url)).includes(link)));
    row.hidden = !match;
    if (match) found++;
  }
  $('no_match').hidden = found > 0;
}
