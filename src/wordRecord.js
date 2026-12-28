// Every field a word record can have, declared once: who owns it, and how
// two devices' versions of it are combined. A sentence and a radical are
// word records too (sentences.js, radicals.js).
//
// Three roles:
//
//   form         What the word's pop-up panel edits (wordDialog.js). The
//                panel builds these afresh from its boxes.
//   kept         Study state and history the panel does not show. Editing
//                carries it over unchanged (keptOnEdit). Each names how
//                combining two devices treats it (`combine`, below).
//   bookkeeping  When the record was last saved (`changedAt`), stamped by
//                db.js. Left out when records are compared (changedFields)
//                or before a record is saved again (withoutBookkeeping).
//
// How a kept field is combined when two devices have the same word
// (mergeWords in merge.js). Every version of the word counts, on both sides
// and under its earlier IDs, whichever record is kept:
//
//   withRecord      Goes with the record kept (the one saved later).
//   earliest        The earliest time any version has.
//   follows: X      Taken from the version whose X was chosen, or left out
//                   if that version has none (learnDuration with learnedAt).
//   latestPerKind   An object of times by kind of card: for each kind, the
//                   latest time any version has.
//   allFormerIds    Every version's list together, without the word's own ID.
//
// Form fields always go with the record kept.
//
// A new field gets its line here; tests/wordRecord.test.js fails for a
// record carrying a field that is not declared.

export const WORD_FIELDS = {
  // Its ID follows from its characters and reading (`<traditional>|<pinyin>`,
  // CLAUDE.md), so it is built afresh with them.
  id: { role: 'form' },
  traditional: { role: 'form' },
  simplified: { role: 'form' },
  pinyin: { role: 'form' },
  // The reading in Taiwan, where it differs, and other readings.
  pinyinTaiwan: { role: 'form' },
  pinyinAlso: { role: 'form' },
  // The script this word is studied in, if not the one in Settings.
  cardScript: { role: 'form' },
  definition: { role: 'form' },
  // A sentence's word to fill in: { traditional, simplified }.
  cloze: { role: 'form' },
  // The IDs of the decks it is in.
  decks: { role: 'form' },

  // 'sentence' or 'radical'; none for a word.
  kind: { role: 'kept', combine: 'withRecord' },
  // For a grammar pattern's card (a sentence): the pattern's ID (grammar.js).
  pattern: { role: 'kept', combine: 'withRecord' },
  // Its place in the queue of new words, lowest first; may be negative.
  order: { role: 'kept', combine: 'withRecord' },
  addedAt: { role: 'kept', combine: 'withRecord' },
  // When its lesson in Learn was finished, and how long it took in ms
  // (timing.js; words learned from 2026-10-19).
  learnedAt: { role: 'kept', combine: 'earliest' },
  learnDuration: { role: 'kept', combine: { follows: 'learnedAt' } },
  // When its forms in the other script were learned (otherScript.js).
  formsLearnedAt: { role: 'kept', combine: 'earliest' },
  // By kind of card, when it was last started over (cardManager.js).
  startedOverAt: { role: 'kept', combine: 'latestPerKind' },
  // The kinds of card that are not to come up (leeches.js). Changed on the
  // word's page, not in the panel.
  suspended: { role: 'kept', combine: 'withRecord' },
  // When a word whose cards came from Anki or Skritter was brought over.
  importedAt: { role: 'kept', combine: 'withRecord' },
  // The learner's own way to remember which characters make up the word,
  // in place of the AI's word tip (ownTips.js). Written in Review or on the
  // word's page, not in the panel; none until the learner writes one.
  ownTip: { role: 'kept', combine: 'withRecord' },
  // The IDs it had before its characters or reading were corrected, so that
  // another device's records under an old ID can be matched to it.
  formerIds: { role: 'kept', combine: 'allFormerIds' },

  changedAt: { role: 'bookkeeping' },
};

const fieldsWithRole = (role) => Object.keys(WORD_FIELDS).filter((name) => WORD_FIELDS[name].role === role);
const KEPT = fieldsWithRole('kept');
const BOOKKEEPING = fieldsWithRole('bookkeeping');

// The fields of `word` that are not declared above (for the tests).
export function undeclaredFields(word) {
  return Object.keys(word).filter((name) => !(name in WORD_FIELDS));
}

// The fields editing carries over from the word as stored: its kept fields
// that it has.
export function keptOnEdit(word) {
  const kept = {};
  for (const name of KEPT) {
    if (word[name] !== undefined) {
      kept[name] = word[name];
    }
  }
  return kept;
}

// The word without `changedAt`, before it is saved again: db.js puts the
// time it is saved on it.
export function withoutBookkeeping(word) {
  const rest = { ...word };
  for (const name of BOOKKEEPING) {
    delete rest[name];
  }
  return rest;
}

// The names of the fields that differ between two versions of a word, apart
// from when each was saved. Compared as text, since some fields are lists
// or objects (`decks`, `startedOverAt`). `after` may be null (removed).
export function changedFields(before, after) {
  const other = after || {};
  const names = new Set([...Object.keys(before), ...Object.keys(other)]);
  return [...names].filter(
    (name) => !BOOKKEEPING.includes(name) && JSON.stringify(before[name]) !== JSON.stringify(other[name]),
  );
}

// ---- Combining two devices' versions (merge.js) ----

// The kept record with its kept fields combined from every version of the
// word, by each field's `combine` rule. `versions` are all the records of
// the word, in order (this device's first): where two are equally early,
// the first counts.
export function combineVersions(record, versions) {
  const combined = { ...record };
  // For `follows`: which version each earliest field was taken from.
  const chosenFrom = new Map();
  for (const name of KEPT) {
    const rule = WORD_FIELDS[name].combine;
    if (rule === 'earliest') {
      let chosen = null;
      for (const version of versions) {
        if (version[name] !== undefined && (chosen === null || version[name] < chosen[name])) {
          chosen = version;
        }
      }
      if (chosen !== null) {
        combined[name] = chosen[name];
        chosenFrom.set(name, chosen);
      }
    } else if (rule === 'latestPerKind') {
      const latest = {};
      for (const version of versions) {
        for (const [kind, time] of Object.entries(version[name] || {})) {
          latest[kind] = Math.max(time, latest[kind] ?? -1);
        }
      }
      if (Object.keys(latest).length > 0) {
        combined[name] = latest;
      }
    } else if (rule === 'allFormerIds') {
      const ids = [...new Set(versions.flatMap((version) => version[name] || []))].filter((id) => id !== record.id);
      if (ids.length > 0) {
        combined[name] = ids;
      }
    }
  }
  // After the fields they follow, which may come later in the list.
  for (const name of KEPT) {
    const rule = WORD_FIELDS[name].combine;
    if (rule && rule.follows && chosenFrom.has(rule.follows)) {
      const value = chosenFrom.get(rule.follows)[name];
      if (value === undefined) {
        delete combined[name];
      } else {
        combined[name] = value;
      }
    }
  }
  return combined;
}
