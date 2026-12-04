// Word tips: a way to remember which characters make up a word, for a
// leech of the word rather than of one character (leeches.js, leechCause).
// From data/word-tips/ (see the README there). Plain calculation, no page.
//
// Each line of a file, with tabs between the columns:
//   the word in traditional characters, its numbered reading, the tip
// A tip names the word's characters only as {1}, {2}, …, so that one tip
// serves both scripts: the app puts in the characters of the script shown.

// Returns a Map from word ID (traditional|reading, as the app's word IDs)
// to the tip, placeholders and all.
export function parseWordTips(text) {
  const tips = new Map();
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) {
      continue;
    }
    const [traditional, reading, tip] = line.split('\t');
    if (traditional && reading && tip) {
      tips.set(`${traditional}|${reading}`, tip.trim());
    }
  }
  return tips;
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
