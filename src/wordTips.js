// Word tips: a way to remember which characters make up a word, for a
// leech of the word rather than of one character (leeches.js, leechCause).
// From data/word-tips/ (see the README there). Plain calculation, no page.
//
// Each line of a file, with tabs between the columns:
//   the word in traditional characters, its numbered reading, the tip
// A tip names the word's characters only as {1}, {2}, …, so that one tip
// serves both scripts: the app puts in the characters of the script shown.

//   and, if given, each character's sense as used in this word, in order,
//   with "|" between them ("study|one who" for 學生; the owner, 2026-12-04:
//   a character's sense in general is often not its sense in the word)
//
// The tip is "-" for a word whose senses plainly add up to it (學生: study +
// one who): no tip, but its senses still serve Review's line.
//
// Returns a Map from word ID (traditional|reading, as the app's word IDs)
// to { tip, senses }: the tip, placeholders and all, or null; the senses,
// one for each character, or null.
export function parseWordTips(text) {
  const tips = new Map();
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) {
      continue;
    }
    const [traditional, reading, tip, senses] = line.split('\t');
    if (traditional && reading && tip) {
      const list = senses ? senses.split('|').map((sense) => sense.trim()) : null;
      const fits = list && list.length === Array.from(traditional).length && list.every(Boolean);
      const own = tip.trim() === '-' ? null : tip.trim();
      if (own || fits) {
        tips.set(`${traditional}|${reading}`, { tip: own, senses: fits ? list : null });
      }
    }
  }
  return tips;
}

// ---- A character's sense in the word's link (leechHelp.js) ----

// What CC-CEDICT says that is no meaning to remember a character by.
const NOT_A_SENSE = /^(surname|variant of|old variant|used in|abbr\.|see |classifier)/i;
// Senses of old texts only.
const OLD_SENSE = /\((archaic|literary|old|classical)[^)]*\)/i;
// A sense without its labels and notes: "(bound form) to practice" is
// "to practice".
const bareSense = (sense) => sense.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
// A sense as a key, so that the two dictionaries' wordings of it match:
// "learning", "to learn" and "learn" are one key (the owner, 2026-12-04:
// matching only the same words gave 學 "science", the first wording both
// dictionaries share). Each word loses an "-ing" and a final "e", the
// sense a leading "to", "a", "an" or "the".
const senseKey = (sense) =>
  bareSense(sense)
    .toLowerCase()
    .replace(/^(to|a|an|the) /, '')
    .split(' ')
    .map((word) => (word.length > 5 ? word.replace(/ing$/, '') : word).replace(/e$/, ''))
    .join(' ');

// The meaning of a character as read in a word, for the word's link: Make
// Me a Hanzi's senses in its order (the core meaning first: 尊 "to honor",
// where CC-CEDICT starts with "senior"), the first that CC-CEDICT also
// gives for this reading (假 jià "vacation", not jiǎ "fake"); if none is,
// CC-CEDICT's first for the reading (離 lí "to leave", where Make Me a
// Hanzi starts with "rare beast", which CC-CEDICT doesn't have at all);
// else Make Me a Hanzi's first. Compared on 196 characters of the owner's
// word leeches, 2026-12-04. Null if neither says anything.
//
// entries:    the character's dictionary entries (lookUp in dictionary.js)
// syllable:   its numbered syllable in the word ("li2", "lv4"), or null
// definition: Make Me a Hanzi's definition ("rare beast; strong; …"), or ''
export function charSense(entries, syllable, definition = '') {
  // Names (a capital: a surname, a place) are no sense.
  const own = entries.filter((entry) => entry.pinyin === entry.pinyin.toLowerCase());
  const plain = (pinyin) => pinyin.replace(/[1-5]$/, '');
  const wanted = syllable ? syllable.toLowerCase().replace(/ü|v/g, 'u:') : null;
  // The entries read so; else read so but for the tone (a neutral tone in
  // the word, 消息's xi); else the first.
  let read = own.filter((entry) => entry.pinyin === wanted);
  if (read.length === 0 && wanted) {
    read = own.filter((entry) => plain(entry.pinyin) === plain(wanted));
  }
  if (read.length === 0) {
    read = own.slice(0, 1);
  }
  const senses = read
    .flatMap((entry) => entry.meanings.flatMap((meaning) => meaning.split('; ')))
    .map((sense) => sense.trim())
    .filter((sense) => sense && !NOT_A_SENSE.test(sense) && !OLD_SENSE.test(sense));
  const known = new Set(senses.map(senseKey));
  const parts = definition
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.find((part) => known.has(senseKey(part))) || bareSense(senses[0] || '') || parts[0] || null;
}

// The tip with the word's characters (in the script shown) in place of
// {1}, {2}, …; null if it names a character the word doesn't have (the
// word written with other characters since).
export function fillWordTip(tip, chars) {
  let fits = true;
  const filled = tip.replace(/\{(\d+)\}/g, (_, number) => {
    const char = chars[Number(number) - 1];
    fits &&= char !== undefined;
    return char ?? '';
  });
  return fits ? filled : null;
}
