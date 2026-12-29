// "Grammar in Learn" (Settings › Daily study): what shows under it once it is
// off, a way to take the patterns already learned out of Review too. Nothing
// is deleted: their cards only stop coming up (kindFits in cardCatalog.js),
// and go on where they were when grammar is turned on again. The owner chose
// this from pictures, 2026-12-29. See docs/grammar.md.

import { ask } from './confirm.js';
import { isPatternCard } from './grammar.js';
import { GRAMMAR_SHOWN } from './grammarPage.js';
import { t } from './text.js';

const byId = (id) => document.getElementById(id);

// Returns { open() }: opens Settings at this setting.
export function createGrammarSetting(settings, data) {
  const checkbox = byId('grammar-checkbox');
  const off = byId('grammar-off');
  const line = byId('grammar-off-line');
  const removeButton = byId('grammar-remove');
  byId('grammar-setting').hidden = !GRAMMAR_SHOWN;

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
  byId('settings-button').addEventListener('click', show);

  return {
    open() {
      byId('settings-button').click();
      document.querySelector('#settings-nav button[data-group="settings-studying"]').click();
      byId('grammar-setting').scrollIntoView({ block: 'center' });
      checkbox.focus();
    },
  };
}
