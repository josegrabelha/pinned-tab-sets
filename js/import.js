import { Sets, notify, showSaveError } from './functions.js';
import { joinNames, t, tn } from './i18n.js';

// Names shown in the question about repeated names
const NAMES_SHOWN = 3;

function ask(title, text, buttons) {
  return swal({
    title, text, dangerMode: true, className: 'dialog-wide',
    buttons: { cancel: { text: t('cancel'), value: null, visible: true }, ...buttons }
  });
}

// Ask what is needed and import.  Resolves to { imported, same, replaced }, or to
// null if the user cancels.
async function importSets(data) {
  const { sets, current, conflicts } = await Sets.readImport(data);
  if (!sets.length) throw new Error('no-sets');
  if (!current) return Sets.addImport(sets, { replace: false });

  const choice = await ask(tn('importAskTitle', sets.length), tn('importAskText', current), {
    replace: { text: t('replaceList'), value: 'replace', className: 'swal-button--danger' },
    add: { text: t('addToList'), value: 'add' }
  });
  if (!choice) return null;
  if (choice === 'replace') return { ...await Sets.replaceWithImport(sets), replaced: true };

  let replace = false;
  if (conflicts.length) {
    const names = conflicts.slice(0, NAMES_SHOWN);
    if (conflicts.length > NAMES_SHOWN) names.push(`+${conflicts.length - NAMES_SHOWN}`);
    const answer = await ask(tn('conflictTitle', conflicts.length), t('conflictText', joinNames(names)), {
      replace: { text: t('overwrite'), value: 'replace', className: 'swal-button--danger' },
      both: { text: t('keepBoth'), value: 'both' }
    });
    if (!answer) return null;
    replace = answer === 'replace';
  }
  return Sets.addImport(sets, { replace });
}

// Import the file chosen in an <input type="file">.  Then onDone receives a text
// with the result, and whether the whole list was replaced.
export function setupImport(input, onDone) {
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    try {
      const text = await file.text();
      input.value = '';
      const result = await importSets(JSON.parse(text));
      if (!result) return;
      const { imported, same, replaced } = result;
      const parts = [];
      if (imported) parts.push(tn('imported', imported));
      if (same) parts.push(tn('existed', same));
      onDone(parts.join(' · '), !!replaced);
    } catch (err) {
      input.value = '';
      if (err.message === 'no-sets') notify(t('importNone'));
      else if (err.message === 'bad-file' || err instanceof SyntaxError) notify(t('importFailed'));
      else showSaveError(err);
    }
  });
}
