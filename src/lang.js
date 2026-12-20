// Telling the browser which language a piece of text is in.
//
// The page as a whole is marked as English (<html lang="en">). Chinese inside
// it needs its own mark, the `lang` attribute, for two reasons:
// - a screen reader reads text in the voice of its language; Chinese left
//   marked as English is read as "CJK ideograph", or not at all;
// - the device picks the font by it, and the regional forms with it: without
//   it a phone may show Japanese or mainland shapes for a Taiwan character.
// Taiwan forms for traditional, mainland forms for simplified (CLAUDE.md).

import { t } from './text.js';
import { meaningWithoutChinese } from './dictionary.js';

// The `lang` value for text in this script ('traditional' or 'simplified').
export function langFor(script) {
  return script === 'traditional' ? 'zh-Hant-TW' : 'zh-Hans-CN';
}

// One syllable of zhuyin (zhuyin.js): ˙ㄇㄚ, ㄒㄩㄝˊ, ㄉㄧㄢˇㄦ; and a run of
// them with spaces or commas between, as a reading is shown.
const ZHUYIN_SYLLABLE = '˙?[\\u3105-\\u312f]+[ˊˇˋ]?ㄦ?';
const CHINESE = new RegExp(`(\\p{Script=Han}+|${ZHUYIN_SYLLABLE}(?:,? ${ZHUYIN_SYLLABLE})*)`, 'u');

// Fills `element` with `text`, which may mix English and Chinese (a deck's
// name, such as "Chinese 中文"): each run of Chinese characters is put in a
// span of its own marked as Chinese in `script`. For text whose script is
// not known, the caller passes the script the learner studies in. Zhuyin
// (a reading, as readingStyle.js shows it) is marked too, always as Taiwan's,
// where it is used.
export function fillMixed(element, text, script) {
  const parts = text.split(CHINESE).map((part, index) => {
    // split() with a group in the pattern puts the matches at odd places.
    if (index % 2 === 0) {
      return part;
    }
    const span = document.createElement('span');
    if (/\p{Script=Han}/u.test(part)) {
      span.lang = langFor(script);
    } else {
      span.lang = langFor('traditional');
      span.className = 'zhuyin'; // broken onto lines only between syllables (style.css)
    }
    span.textContent = part;
    return span;
  });
  element.replaceChildren(...parts.filter((part) => part !== ''));
}

// Fills `element` with a reading as readingStyle.js shows it ("xuéxiào",
// "ㄒㄩㄝˊ ㄒㄧㄠˋ"), or a line with one in it, its zhuyin marked.
//
// A long name's pinyin has no spaces ("ZhōnghuáRénmínGònghéguó", as
// readings are stored), so nothing let it wrap and it ran off a phone's
// screen: it may now break before each capital inside it (a <wbr>, which
// shows nothing).
export function fillReading(element, text) {
  fillMixed(element, text, 'traditional');
  for (const node of [...element.childNodes]) {
    if (node.nodeType !== Node.TEXT_NODE || !/\p{Ll}\p{Lu}/u.test(node.textContent)) {
      continue;
    }
    const pieces = node.textContent.split(/(?<=\p{Ll})(?=\p{Lu})/u);
    node.replaceWith(...pieces.flatMap((piece, index) => (index === 0 ? [piece] : [document.createElement('wbr'), piece])));
  }
}

// Marks where Chinese was left out of a meaning until the box takes its
// place (a character for private use, never in a dictionary's text).
const GAP_MARK = '\uE000';

// Puts a meaning into `element` without its Chinese, a small gray box
// where it was (the owner chose it from pictures, 2026-10-24: "…" was
// unclear, and CC-CEDICT itself writes "..." for words left out). The
// box holds "…" out of sight, for the panel showing a cut-off meaning in
// full, and is named for a screen reader. Chinese kept (a radical's
// full form) is marked as Chinese in `script`, the word's as shown.
export function fillWithoutChinese(element, meaning, script) {
  const parts = meaningWithoutChinese(meaning, GAP_MARK).split(GAP_MARK);
  const mixed = (text) => {
    const holder = document.createElement('span');
    fillMixed(holder, text, script);
    return [...holder.childNodes];
  };
  element.replaceChildren(
    ...parts.flatMap((text, index) => {
      if (index === 0) {
        return mixed(text);
      }
      const box = document.createElement('span');
      box.className = 'chinese-gap';
      box.textContent = '…';
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', t('review.chineseLeftOut'));
      return [box, ...mixed(text)];
    }),
  );
}
