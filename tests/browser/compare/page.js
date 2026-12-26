// What the comparison (run.js) puts into and reads from a page, as JavaScript
// text for the page itself.

// The time the walks start at, on the page's fixed clock.
export const START = Date.parse('2026-12-26T10:00:00');

// Run in every page before the app's own code. The clock stands still but for
// `tick`, and randomness comes from a fixed seed, kept across reloads: so
// that the two versions, given the same actions, have to do the same.
export const FIXED = `(() => {
  const RealDate = Date;
  const now = () => Number(localStorage.getItem('compare-now') || ${START});
  window.Date = class extends RealDate {
    constructor(...given) {
      if (given.length > 0) super(...given);
      else super(now());
    }
    static now() { return now(); }
  };
  let seed = Number(localStorage.getItem('compare-seed') || 1);
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  // (Shuffling and IDs apart: animations may ask for the first at any time.)
  let idSeed = Number(localStorage.getItem('compare-id-seed') || 7);
  crypto.getRandomValues = (array) => {
    for (let i = 0; i < array.length; i++) {
      idSeed = (idSeed * 1103515245 + 12345) % 2147483648;
      array[i] = Math.floor(idSeed / 65536);
    }
    localStorage.setItem('compare-id-seed', idSeed);
    return array;
  };
  Math.random = random;
  window.open = () => null; // no other pages
  window.print = () => {};
  const compare = { failures: [], tick: (ms) => localStorage.setItem('compare-now', now() + ms) };
  addEventListener('unhandledrejection', (event) => compare.failures.push(String(event.reason?.stack || event.reason)));
  // Waits until nothing on the page has changed for a moment and no stroke
  // data is being handed over (data-busy, src/quiz.js).
  let changedAt = performance.now();
  new MutationObserver(() => { changedAt = performance.now(); })
    .observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  compare.quiet = (still = 100, limit = 4000) => new Promise((resolve) => {
    const start = performance.now();
    changedAt = start;
    (function look() {
      const time = performance.now();
      const busy = document.getElementById('writing-area')?.hasAttribute('data-busy');
      if ((time - changedAt > still && !busy) || time - start > limit) resolve();
      else setTimeout(look, 10);
    })();
  });

  // ---- What can be tapped, by a name that is the same in both versions ----

  const visible = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  // The pop-up on top, or the page.
  const top = () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  const text = (element) => element.textContent.replace(/\\s+/g, ' ').trim();
  const within = (surface) => [...surface.querySelectorAll('button, input:not([type=file]), select, textarea, summary')]
    .filter((element) => visible(element) && (surface !== document.body || !element.closest('dialog')));
  const nameOf = (element) => {
    const { dataset } = element;
    const own = element.id || [element.name, element.value, ...Object.entries(dataset).map((pair) => pair.join('='))].filter(Boolean).join(' ')
      || element.className || element.tagName.toLowerCase();
    return element.tagName === 'BUTTON' && !element.id ? own + ' "' + text(element).slice(0, 60) + '"' : own;
  };
  // [{ name, element }], a name met again numbered.
  compare.controls = () => {
    const met = new Map();
    return within(top()).map((element) => {
      const name = nameOf(element);
      met.set(name, (met.get(name) || 0) + 1);
      return { name: met.get(name) > 1 ? name + ' #' + met.get(name) : name, element };
    });
  };
  compare.find = (name) => compare.controls().find((control) => control.name === name)?.element;
  const state = (element) => (element.disabled ? ' (off)' : '')
    + (element.type === 'checkbox' || element.type === 'radio' ? (element.checked ? ' ticked' : '') : 'value' in element && element.tagName !== 'BUTTON' ? ' = ' + element.value : '');

  // ---- What there is to see, and what is saved ----

  // Comes and goes by the real clock, or belongs to one version by nature.
  const LEFT_OUT = '.top-pill-place, .top-pill, [class*=pill], .storage-message, script, style, svg, option';
  const linesOf = (surface) => {
    const lines = [];
    const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      const line = node.data.replace(/\\s+/g, ' ').trim()
        // The version shown in Settings.
        .replace(/[\\d.]+ \\([0-9a-f]{6,}, [\\d-]+\\)|\\([0-9a-f]{6,}, [\\d-]+\\)/, 'VERSION');
      if (line && !parent.closest(LEFT_OUT) && (surface !== document.body || !parent.closest('dialog')) && visible(parent)) lines.push(line);
    }
    return lines;
  };
  const saved = () => new Promise((resolve, reject) => {
    const opening = indexedDB.open('hanzi-trainer');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const stores = ['words', 'cards', 'reviews', 'settings', 'removed', 'decks'];
      const reading = database.transaction(stores);
      const found = {};
      for (const store of stores) {
        reading.objectStore(store).getAll().onsuccess = ({ target }) => {
          found[store] = Object.fromEntries(target.result.map((record) => {
            // Real time went into these.
            const { changedAt, duration, learnDuration, ...rest } = record;
            const key = record.key ?? record.id;
            const inOrder = Object.fromEntries(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)));
            return [key, JSON.stringify(inOrder)];
          }));
        };
      }
      reading.oncomplete = () => { database.close(); resolve(found); };
      reading.onabort = () => reject(reading.error);
    };
  });
  const shown = (id) => { const element = document.getElementById(id); return Boolean(element) && visible(element); };
  compare.look = async () => {
    await compare.quiet();
    const face = document.getElementById('card-face');
    return {
      screen: [
        text(document.getElementById('place-title')),
        ...['study-area', 'done-panel', 'review-start'].filter(shown),
        ...[...document.querySelectorAll('dialog[open]')].map((dialog) => 'pop-up ' + dialog.id),
      ].join(', '),
      studying: ['study-area', 'done-panel', 'review-start'].filter(shown),
      lines: linesOf(top()),
      controls: compare.controls().filter(({ element }) => !element.closest(LEFT_OUT)).map(({ name, element }) => name + state(element)),
      tappable: compare.controls().filter(({ element }) => !element.disabled && !element.closest(LEFT_OUT)).map(({ name, element }) => ({ name, kind: element.tagName === 'SELECT' ? 'select' : element.tagName === 'TEXTAREA' || ['text', 'search', 'number', 'range', ''].includes(element.type) ? element.type === 'number' || element.type === 'range' ? 'number' : 'text' : ['checkbox', 'radio'].includes(element.type) ? 'tick' : 'button', options: element.options?.length })),
      card: shown('card-face') && top() === document.body,
      writing: shown('writing-area') && top() === document.body && !/\\bpast\\b/.test(document.getElementById('writing-area').className),
      practice: /practice \\d|· practice/i.test(document.getElementById('card-type').textContent),
      failures: [...compare.failures],
      saved: await saved(),
    };
  };

  // ---- Which character is being written ----

  // The strokes on the writing area are told by their outlines, which Hanzi
  // Writer puts into the page as they are in the stroke data.
  compare.character = async (candidates) => {
    const outlines = new Set([...document.querySelectorAll('#writing-area path')].map((path) => path.getAttribute('d')));
    if (outlines.size === 0) return null;
    const { loadCharData } = await import('/src/charData.js');
    for (const script of ['traditional', 'simplified']) {
      for (const char of candidates) {
        const data = await loadCharData(char, script).catch(() => null);
        if (data?.strokes.every((stroke) => outlines.has(stroke))) return { char, medians: data.medians };
      }
    }
    return null;
  };
  window.compare = compare;
})();`;

// Fills the database as at the start of a walk, in place of what is there,
// with "What's new" and the offer of sync as already seen.
// records: { store: [record, …] }
export const fill = (records) => `import('/src/changes.js').then(({ CHANGES }) => new Promise((resolve, reject) => {
  const opening = indexedDB.open('hanzi-trainer');
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
    const database = opening.result;
    const names = [...database.objectStoreNames];
    const writing = database.transaction(names, 'readwrite');
    for (const name of names) writing.objectStore(name).clear();
    for (const [name, list] of Object.entries(${JSON.stringify(records)})) {
      for (const record of list) writing.objectStore(name).put(record);
    }
    writing.oncomplete = () => { database.close(); localStorage.clear(); localStorage.setItem('changes-seen', CHANGES[0].id); localStorage.setItem('sync-invite-shown', 'yes'); resolve(true); };
    writing.onabort = () => reject(writing.error);
  };
}))`;
