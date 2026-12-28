// The new HSK decks, offered once to someone with decks of the HSK 3.0 list of
// 2021 (the owner, 2026-12-28): a pop-up when the app starts, before "What's
// new". It is closed only with "Add … decks" or "Not now"; Back, Escape and a
// tap beside it do nothing, so that it isn't lost by a stray tap. What it is
// worked out from is in newHskDecks.js.
//
// That it was answered is kept in the database and follows the learner to
// their other devices, unlike the invitation to sync: the decks do too.

import { getSetting, setSetting, putAll } from './db.js';
import { levelsToOffer, wordsPutFirst, settingsForNewDecks, NEW_LIST } from './newHskDecks.js';
import { levelsOfReadyList } from './words.js';
import { t } from './text.js';

const ANSWERED = 'newHskDecksAnswered';

const byId = (id) => document.getElementById(id);

// data:       studyData.js
// settings:   settings.js
// wordsPanel: wordsPanel.js (the lists, and adding levels)
//
// Returns { openIfNew(isFirstUse) }, which resolves once the pop-up is
// closed: true if it was shown, false if there was nothing to offer.
export function createHskOffer({ data, settings, wordsPanel }) {
  const dialog = byId('hsk-offer-dialog');
  const levelBoxes = byId('hsk-offer-levels');
  const firstBox = byId('hsk-offer-first');
  const addButton = byId('hsk-offer-add');
  const notNowButton = byId('hsk-offer-not-now');
  const status = byId('hsk-offer-status');

  const ticked = () => [...levelBoxes.querySelectorAll('input:checked')].map((box) => box.value);

  function showCount() {
    const count = ticked().length;
    addButton.textContent = t('hskOffer.add', { count });
    addButton.disabled = count === 0;
    firstBox.disabled = count === 0;
  }

  function levelRow({ level, count, newCount }) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = level;
    box.checked = true;
    box.addEventListener('change', showCount);
    const words = document.createElement('span');
    words.className = 'soft';
    words.textContent = t('hskOffer.words', { count }) + t('ready.newCount', { count: newCount });
    const text = document.createElement('span');
    text.append(`HSK ${level} `, words);
    const label = document.createElement('label');
    label.append(box, text);
    return label;
  }

  // Adds the levels, and puts their words first if asked to.
  async function add(levels, first, entries) {
    await wordsPanel.addReadyLevels(NEW_LIST, levels);
    if (first) {
      const cards = new Map(data.cardList().map((card) => [card.id, card]));
      await putAll('words', wordsPutFirst(entries, levels, data.words(), cards));
      await data.reload();
    }
    const changes = settingsForNewDecks(settings, levels, first);
    if (Object.keys(changes).length > 0) {
      await settings.changeAll(changes);
    }
  }

  // Opens it, and resolves once it was answered.
  function open(entries, levels) {
    levelBoxes.replaceChildren(
      ...levelsOfReadyList(entries, data.words())
        .filter(({ level }) => levels.includes(level))
        .map(levelRow),
    );
    firstBox.checked = true;
    status.textContent = '';
    showCount();
    return new Promise((resolve) => {
      let answered = false;
      const finish = async () => {
        await setSetting(ANSWERED, true);
        answered = true;
        dialog.close();
        resolve();
      };
      // Escape and the phone's Back ask a panel to close, which it refuses.
      dialog.oncancel = (event) => event.preventDefault();
      // Chromium closes a panel on the second Escape in a row whatever it
      // says: it is opened again.
      dialog.onclose = () => {
        if (!answered) {
          dialog.showModal();
        }
      };
      notNowButton.onclick = finish;
      addButton.onclick = async () => {
        const controls = [...dialog.querySelectorAll('input, button')];
        const [chosen, first] = [ticked(), firstBox.checked];
        for (const control of controls) {
          control.disabled = true;
        }
        status.textContent = t('ready.adding');
        try {
          await add(chosen, first, entries);
          await finish();
        } catch (error) {
          console.error(error);
          status.textContent = t('hskOffer.failed');
        } finally {
          for (const control of controls) {
            control.disabled = false;
          }
        }
      };
      dialog.showModal();
    });
  }

  return {
    async openIfNew(isFirstUse) {
      if (isFirstUse || (await getSetting(ANSWERED, false))) {
        return false;
      }
      const levels = levelsToOffer(data.decks());
      if (levels.length === 0) {
        return false;
      }
      let entries;
      try {
        entries = await wordsPanel.readyEntries(NEW_LIST);
      } catch {
        return false; // without a connection, the first time: asked at the next start
      }
      await open(entries, levels);
      return true;
    },
  };
}
