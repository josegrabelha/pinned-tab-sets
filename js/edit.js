import { $, el, icon } from './dom.js';
import { COLORS, Sets, confirmDialog, setIdFromName, showSaveError } from './functions.js';
import { t } from './i18n.js';

// Edit view: name, color and links of a set.  Nothing is stored until Save, but
// an unfinished edit is kept as a draft, because the popup closes whenever the
// user clicks outside of it (for example, to copy a link).

let current = null; // { id, original, onClose }

const linkRows = () => [...$('edit_links').children];
const colorButtons = () => [...$('edit_colors').children];

const readForm = () => ({
  name: $('edit_name').value,
  color: colorButtons().find((b) => b.getAttribute('aria-checked') === 'true')?.dataset.color || 'none',
  tabs: linkRows().map((row) => row.querySelector('input').value)
});

const isDirty = () => JSON.stringify(readForm()) !== current.original;

// Turn what was typed into an address, or null if it cannot be one.
export function normalizeLink(text) {
  let value = text.trim();
  if (!value || /\s/.test(value)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    value = (/^(localhost|127\.|\[::1\])/i.test(value) ? 'http://' : 'https://') + value;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname;
    if (!/^[a-z0-9.\-_[\]:]+$/i.test(host)) return null;
    // Without "://" typed, require something that looks like a site
    if (!text.includes('://') && !host.includes('.') && host !== 'localhost') return null;
    return value;
  } catch (_) {
    return null;
  }
}

function changed() {
  const { tabs } = readForm();
  $('edit_count').textContent = t('editTabs', tabs.length);
  $('edit_error').hidden = true;
  $('edit_save').disabled = !!$('edit_view').querySelector('.invalid');
  if (isDirty()) Sets.draft.write({ id: current.id, ...readForm() });
  else Sets.draft.clear();
}

function setInvalid(input, message, text) {
  input.classList.toggle('invalid', !!text);
  input.setAttribute('aria-invalid', String(!!text));
  message.hidden = !text;
  message.textContent = text || '';
}

function addLinkRow(url = '') {
  const input = el('input', {
    type: 'text', inputmode: 'url', spellcheck: 'false', placeholder: 'https://', 'aria-label': t('link')
  });
  input.value = url;
  // Links that were already saved are kept as they are, whatever their kind
  if (url) input.dataset.saved = url;
  const remove = el('button', {
    type: 'button', class: 'icon-plain', 'data-tip': t('removeLink'), 'aria-label': t('removeLink')
  }, icon('delete'));
  const message = el('p', { class: 'error', hidden: true });
  const row = el('div', { class: 'edit-link' }, input, remove, message);

  input.addEventListener('input', () => {
    setInvalid(input, message, '');
    changed();
  });
  input.addEventListener('blur', () => checkLink(row));
  remove.addEventListener('click', () => {
    row.remove();
    changed();
  });
  $('edit_links').append(row);
  return input;
}

// Resolves to the address, '' for an empty row, or null when it is not valid.
function checkLink(row) {
  const input = row.querySelector('input');
  const text = input.value.trim();
  if (!text || text === input.dataset.saved) return text;
  const link = normalizeLink(text);
  setInvalid(input, row.querySelector('.error'), link ? '' : t('linkInvalid'));
  $('edit_save').disabled = !!$('edit_view').querySelector('.invalid');
  return link;
}

function close(saved) {
  const { onClose } = current;
  current = null;
  Sets.draft.clear();
  $('edit_view').hidden = true;
  $('list_view').hidden = false;
  onClose(saved);
}

export const isEditing = () => !!current;

export async function cancelEdit() {
  if (isDirty()) {
    if (!await confirmDialog(t('confirmDiscard'), '', t('discard'))) return;
  }
  close(false);
}

async function save(event) {
  event.preventDefault();
  const name = $('edit_name').value.trim();
  setInvalid($('edit_name'), $('edit_name_error'), name ? '' : t('nameRequired'));

  const links = linkRows().map(checkLink);
  if (!name || links.includes(null)) {
    $('edit_view').querySelector('.invalid')?.focus();
    $('edit_save').disabled = true;
    return;
  }
  const tabs = links.filter(Boolean);
  if (!tabs.length) {
    $('edit_error').textContent = t('linkRequired');
    $('edit_error').hidden = false;
    return;
  }

  const id = setIdFromName(name);
  if (id !== current.id && await Sets.exists(id)) {
    if (!await confirmDialog(t('replaceTitle', name), t('replaceText'), t('overwrite'))) return;
  }
  try {
    await Sets.edit(current.id, { name, color: readForm().color, tabs });
    close(true);
  } catch (err) {
    showSaveError(err);
  }
}

function selectColor(color) {
  colorButtons().forEach((button) => {
    const selected = button.dataset.color === color;
    button.setAttribute('aria-checked', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
}

function drawColors() {
  $('edit_colors').replaceChildren(...['none', ...COLORS].map((color) => {
    const label = t(`color_${color}`);
    const button = el('button', {
      type: 'button', role: 'radio', 'data-color': color, 'data-tip': label, 'aria-label': label
    });
    button.addEventListener('click', () => { selectColor(color); changed(); });
    return button;
  }));
}

function fillForm({ name, color, tabs }) {
  $('edit_name').value = name;
  selectColor(COLORS.includes(color) ? color : 'none');
  $('edit_links').replaceChildren();
  tabs.forEach(addLinkRow);
}

// Open the view for a set, continuing a draft if there is one.
export function openEdit(set, draft, onClose) {
  drawColors();
  setInvalid($('edit_name'), $('edit_name_error'), '');
  $('list_view').hidden = true;
  $('edit_view').hidden = false;

  fillForm({ name: set.set_name, color: set.color, tabs: set.tabs });
  current = { id: set.id, original: JSON.stringify(readForm()), onClose };
  if (draft) {
    fillForm(draft);
    linkRows().forEach((row) => {
      const input = row.querySelector('input');
      if (!set.tabs.includes(input.value)) delete input.dataset.saved;
      checkLink(row);
    });
  }
  changed();
  $('edit_links').scrollTop = 0;
  if (!draft) $('edit_name').focus();
}

export function setupEdit() {
  $('edit_view').addEventListener('submit', save);
  $('edit_back').addEventListener('click', cancelEdit);
  $('edit_cancel').addEventListener('click', cancelEdit);
  $('edit_name').addEventListener('input', () => {
    setInvalid($('edit_name'), $('edit_name_error'), '');
    changed();
  });
  $('edit_add').addEventListener('click', () => {
    const input = addLinkRow();
    changed();
    input.focus();
    input.scrollIntoView({ block: 'nearest' });
  });
  // Arrow keys move between colors, as in any group of radio buttons
  $('edit_colors').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = colorButtons();
    const next = buttons[(buttons.indexOf(event.target) + step + buttons.length) % buttons.length];
    next.click();
    next.focus();
  });
}
