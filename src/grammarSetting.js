// "Grammar in Learn" (Settings › Daily study): what shows under it once it is
// off, a way to take the patterns already learned out of Review too. Nothing
// is deleted: their cards only stop coming up (kindFits in cardCatalog.js),
// and go on where they were when grammar is turned on again. The owner chose
// this from pictures, 2026-12-29. See docs/grammar.md.

import { ask } from './confirm.js';
import { isPatternCard, levelsFor, startFrom } from './grammar.js';
import { levelName } from './grammarText.js';
import { GRAMMAR_SHOWN } from './grammarPage.js';
import { t } from './text.js';

const byId = (id) => document.getElementById(id);

// Returns { open(), openStart() }: open Settings at this setting, or at the
// level grammar begins at.
export function createGrammarSetting(settings, data) {
  const checkbox = byId('grammar-checkbox');
  const off = byId('grammar-off');
  const line = byId('grammar-off-line');
  const removeButton = byId('grammar-remove');
  byId('grammar-setting').hidden = !GRAMMAR_SHOWN;
  byId('grammar-from-setting').hidden = !GRAMMAR_SHOWN;

  // "Grammar begins at": the levels of the list the learner goes by, and the
  // one chosen, should it be of the other list.
  const from = byId('grammar-from-select');
  const levels = [...byId('grammar-levels').children];
  const options = [...from.options];
  for (const option of options) {
    const start = startFrom(option.value);
    option.textContent = start ? levelName(start.by, start.level) : t('grammar.startBeginning');
  }
  function showStart() {
    const by = levelsFor(settings);
    from.replaceChildren(...options.filter(({ value }) => value === settings.grammarFrom || (startFrom(value)?.by ?? by) === by));
    from.value = settings.grammarFrom;
    for (const button of levels) {
      button.classList.toggle('selected', button.value === by);
      button.setAttribute('aria-pressed', String(button.value === by));
    }
  }
  // "Grammar levels": HSK's or Taiwan's, as at the top of the Grammar list.
  // A level that grammar already begins at stays, so that what comes up in
  // Learn doesn't change by it (the owner, from pictures, 2027-01-01).
  for (const button of levels) {
    button.addEventListener('click', async () => {
      await settings.change('grammarLevels', button.value, { quiet: true });
      showStart();
    });
  }
  // (After any change in the panel: the script decides the list of levels.)
  byId('settings-panel').addEventListener('change', showStart);

  const learned = () => data.words().filter(isPatternCard).length;

  function show() {
    const count = learned();
    off.hidden = checkbox.checked;
    line.textContent = t(count === 0 ? 'grammar.offNone' : settings.grammarCards ? 'grammar.offStillThere' : 'grammar.offRemoved', { count });
    removeButton.hidden = count === 0 || !settings.grammarCards;
  }

  checkbox.addEventListener('change', async () => {
    show();
    if (checkbox.checked && !settings.grammarCards) {
      await settings.change('grammarCards', true);
    }
  });
  removeButton.addEventListener('click', async () => {
    const sure = await ask({
      question: t('grammar.removeQuestion', { count: learned() }),
      detail: t('grammar.removeDetail'),
      yes: t('edit.remove'),
      danger: true,
      no: t('grammar.keepThem'),
    });
    if (sure) {
      await settings.change('grammarCards', false);
      show();
      checkbox.focus();
    }
  });
  byId('settings-button').addEventListener('click', () => {
    show();
    showStart();
  });

  function openAt(control) {
    byId('settings-button').click();
    document.querySelector('#settings-nav button[data-group="settings-studying"]').click();
    control.scrollIntoView({ block: 'center' });
    control.focus();
  }

  return {
    open: () => openAt(checkbox),
    openStart: () => openAt(from),
  };
}
