// The settings the learner chooses: loading them, changing them, and the
// panel for it. What each setting is, its default and its control in the
// panel are declared in settingsList.js; this file goes by that list. They
// are kept in the database's `settings` store, one record per setting.

import { getAll, putAll } from './db.js';
import { SETTINGS, settingsFrom, optionsOf, optionFor, settingsForOption, wholeNumber } from './settingsList.js';
import { speak } from './speech.js';
import { setTheme } from './theme.js';
import { setFont } from './font.js';
import { setReadingStyle } from './readingStyle.js';
import { closeOnTapBeside } from './dialogs.js';
import { setTargetRetention } from './scheduler.js';
import { LANGUAGE_NAMES, language, setLanguage, formatPercent, t } from './text.js';

// Settings kept in a second place too, by the code that applies them: told
// when the app starts, at every change, and after a sync.
const APPLY = {
  theme: setTheme,
  font: setFont,
  readingStyle: setReadingStyle,
  targetRetention: setTargetRetention,
};

const byId = (id) => document.getElementById(id);

// onChange: called after any setting changes
//
// Returns an object whose properties are the current settings, by the names
// in settingsList.js, and these functions:
//   change(key, value):  saves a setting and tells the rest of the app
//   changeAll({ key: value, ... }): several that belong together: all in
//                        effect at once, saved together, the app told once
//   reload():            reads them all again, after syncing brought some
//                        from another device (syncControl.js), and tells the
//                        rest of the app if any changed
export async function createSettings(onChange) {
  const panel = byId('settings-panel');
  const settings = settingsFrom(await getAll('settings'));
  const applyAll = () => {
    for (const [key, apply] of Object.entries(APPLY)) {
      apply(settings[key]);
    }
  };
  applyAll();

  // quiet: true to save it without telling the screen (onChange), which
  // would start the card on screen over (review.refresh): for a setting
  // changed from a card, whose effect begins with the next one.
  async function changeAll(values, { quiet = false } = {}) {
    for (const key of Object.keys(values)) {
      if (!(key in SETTINGS)) {
        throw new Error(`No such setting: ${key} (settingsList.js)`);
      }
    }
    // In effect at once, before they are saved, and all of them before
    // anything that looks at the settings sees one without the others.
    Object.assign(settings, values);
    for (const [key, value] of Object.entries(values)) {
      APPLY[key]?.(value);
    }
    await putAll('settings', Object.entries(values).map(([key, value]) => ({ key, value })));
    if (!quiet) {
      onChange();
    }
  }
  const change = (key, value, how) => changeAll({ [key]: value }, how);

  // ---- The panel's controls ----

  // The choices written as the language writes a percentage.
  for (const option of optionsOf(SETTINGS.targetRetention.control)) {
    byId(SETTINGS.targetRetention.control.select).append(new Option(formatPercent(Number(option)), option));
  }

  // By kind of control (settingsList.js), its element or elements; how it
  // shows the settings; and what the learner put in it, as settings to change
  // ({ key: value }), or null to leave them as they are.
  const KINDS = {
    checkbox: {
      elements: (control) => [byId(control.checkbox)],
      show: ([box], key) => {
        box.checked = settings[key];
      },
      read: ([box], key) => ({ [key]: box.checked }),
    },
    select: {
      elements: (control) => [byId(control.select)],
      show: ([select], key, control) => {
        select.value = optionFor(key, control, settings);
      },
      read: ([select], key, control) => settingsForOption(key, control, select.value),
    },
    radios: {
      elements: (control) => [...document.querySelectorAll(`input[name="${control.radios}"]`)],
      show: (radios, key, control) => {
        for (const radio of radios) {
          radio.checked = radio.value === optionFor(key, control, settings);
        }
      },
      read: (radios, key, control) => settingsForOption(key, control, radios.find((radio) => radio.checked).value),
    },
    number: {
      elements: (control) => [byId(control.number)],
      show: ([input], key) => {
        input.value = settings[key];
      },
      read: ([input], key, control) => ({ [key]: wholeNumber(input.value, control, settings[key]) }),
    },
    percent: {
      elements: (control) => [byId(control.percent)],
      show: ([slider], key) => {
        slider.value = Math.round(settings[key] * 100);
      },
      read: ([slider], key) => ({ [key]: Number(slider.value) / 100 }),
    },
    // One box for each choice; its data attribute says which.
    checkboxes: {
      elements: (control) => [...document.querySelectorAll(`#settings-panel [${control.checkboxes}]`)],
      show: (boxes, key, control) => {
        for (const box of boxes) {
          box.checked = settings[key].includes(box.getAttribute(control.checkboxes));
        }
      },
      // At least one stays on: with none there would be nothing to review.
      // The last one is ticked again, with a line saying so (it looked like a
      // broken tap).
      read: (boxes, key, control) => {
        const ticked = boxes.filter((box) => box.checked).map((box) => box.getAttribute(control.checkboxes));
        byId(control.note).hidden = ticked.length > 0;
        return ticked.length > 0 ? { [key]: ticked } : null;
      },
    },
  };

  // Each setting with a control: { key, show(), read(), elements }.
  const controls = Object.entries(SETTINGS)
    .filter(([, { control }]) => control)
    .map(([key, { control }]) => {
      const kind = KINDS[Object.keys(KINDS).find((name) => name in control)];
      const elements = kind.elements(control);
      return { key, elements, show: () => kind.show(elements, key, control), read: () => kind.read(elements, key, control) };
    });

  // The parts of the panel that matter only with a setting on.
  function showDependents() {
    for (const [key, { shows, enables }] of Object.entries(SETTINGS)) {
      const on = Boolean(settings[key]) && settings[key] !== 'off';
      if (shows) {
        byId(shows).hidden = !on;
      }
      if (enables) {
        byId(enables).disabled = !on;
      }
    }
  }

  // "Also learn to read …" is named after the script the cards are not in,
  // which the Script setting just above it decides.
  function nameOtherScript() {
    const simplifiedIsOther = settings.script === 'traditional';
    byId('other-script-legend').innerHTML = simplifiedIsOther
      ? t('settings.otherScriptLegendSimplified')
      : t('settings.otherScriptLegendTraditional');
    byId('other-script-hint').innerHTML = simplifiedIsOther
      ? t('settings.otherScriptHintSimplified')
      : t('settings.otherScriptHintTraditional');
  }

  // Shows the current settings in the panel's controls.
  function fillPanel() {
    for (const { show } of controls) {
      show();
    }
    showDependents();
    nameOtherScript();
  }

  for (const { key, elements, show, read } of controls) {
    for (const element of elements) {
      element.addEventListener('change', async () => {
        const values = read();
        const saved = values && changeAll(values);
        // Whatever was typed, the box shows what it was taken as.
        show();
        showDependents();
        if (key === 'script') {
          nameOtherScript();
        }
        await saved;
        if (key === 'volume' && settings.sound !== 'off') {
          speakSample();
        }
      });
    }
  }

  // "change" comes when the slider is let go of. A word is spoken then, so
  // the new volume can be heard against whatever else is playing.
  function speakSample() {
    speak({ simplified: '中文', traditional: '中文', pinyin: 'Zhong1wen2' }, 'Zhong1wen2', 'mainland', settings.volume);
  }

  // The language is not kept in the database but by the browser for this
  // device (src/text.js), and the app starts again in it. Each is named in
  // itself and marked with its own lang, for screen readers.
  const languageSelect = byId('language-select');
  for (const [code, name] of Object.entries(LANGUAGE_NAMES)) {
    const option = new Option(name, code);
    option.lang = code;
    languageSelect.append(option);
  }
  languageSelect.value = language === 'pseudo' ? 'en' : language;
  languageSelect.addEventListener('change', () => setLanguage(languageSelect.value));

  // A "?" beside a setting shows its explanation: while a mouse is over it,
  // and on a tap or click until the next one (a finger cannot hover). Which
  // explanation is the button's, its aria-controls attribute says.
  for (const helpButton of panel.querySelectorAll('.help-button')) {
    const hint = document.getElementById(helpButton.getAttribute('aria-controls'));
    let pinned = false;
    const showHint = (shown) => {
      hint.hidden = !shown;
      helpButton.setAttribute('aria-expanded', String(shown));
    };
    helpButton.addEventListener('click', () => {
      pinned = !pinned;
      showHint(pinned);
    });
    // Pointer events cover mouse, finger and pen; pointerType says which.
    helpButton.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') {
        showHint(true);
      }
    });
    helpButton.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') {
        showHint(pinned);
      }
    });
  }

  // ---- One group at a time ----
  //
  // The panel shows one group of settings at a time (the owner, 2026-10-16,
  // from a tester's suggestion; until then each group folded away). On a
  // narrow screen it opens on the list of groups, a tap on one shows only
  // that group, and "‹ Settings" goes back to the list. On a wide screen the
  // list stays at the side, and the first group is shown to begin with.
  // `data-view` on the panel ('list' or 'group') tells the style sheet which
  // to show on a narrow screen.
  const wide = window.matchMedia('(min-width: 720px)');
  const navButtons = [...panel.querySelectorAll('#settings-nav button')];
  const groups = [...panel.querySelectorAll('.settings-group')];
  const backButton = panel.querySelector('#settings-back');
  const title = panel.querySelector('#settings-title');

  // Shows the group with this ID, or the list if it is null.
  function showGroup(id) {
    for (const group of groups) {
      group.hidden = group.id !== id;
    }
    for (const button of navButtons) {
      button.setAttribute('aria-current', String(button.dataset.group === id));
    }
    panel.dataset.view = id === null ? 'list' : 'group';
    // "‹ Settings" in place of the title, on a narrow screen inside a group.
    const inGroup = id !== null && !wide.matches;
    backButton.hidden = !inGroup;
    title.hidden = inGroup;
    panel.scrollTop = 0;
  }

  for (const button of navButtons) {
    button.addEventListener('click', () => showGroup(button.dataset.group));
  }
  backButton.addEventListener('click', () => showGroup(null));
  // Turning a tablet can make the screen wide or narrow while it is open.
  wide.addEventListener('change', () => {
    const shown = groups.find((group) => !group.hidden);
    showGroup(shown ? shown.id : wide.matches ? groups[0].id : null);
  });

  // showModal() opens a <dialog> on top of the page and dims the rest.
  byId('settings-button').addEventListener('click', () => {
    fillPanel();
    showGroup(wide.matches ? groups[0].id : null);
    panel.showModal();
    // Focus on the first group, not on Done at the top, so that a keyboard
    // user's Enter just after opening doesn't close the panel again
    // (run-through pass 7). A tap doesn't show a focus ring for it.
    navButtons[0].focus();
  });
  byId('settings-close').addEventListener('click', () => panel.close());
  // A tap beside the panel closes it too (dialogs.js).
  closeOnTapBeside(panel);

  // A setting not saved here (none from another device either) keeps what
  // it has: syncing only ever adds or changes settings, never deletes them.
  async function reload() {
    const stored = settingsFrom(await getAll('settings'), settings);
    const changed = Object.keys(SETTINGS).filter((key) => JSON.stringify(stored[key]) !== JSON.stringify(settings[key]));
    if (changed.length > 0) {
      Object.assign(settings, stored);
      applyAll();
      fillPanel();
      onChange();
    }
  }

  fillPanel();
  settings.change = change;
  settings.changeAll = changeAll;
  settings.reload = reload;
  return settings;
}
