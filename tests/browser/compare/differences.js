// What differs between the two versions after the same action. Plain
// calculation, tested in tests/compare.test.js.

// Lists compared by what is in them, whatever the order: a line moved is not
// told. A line there twice in one version and once in the other is.
function onlyInFirst(first, second) {
  const left = [...second];
  return first.filter((entry) => {
    const place = left.indexOf(entry);
    if (place >= 0) {
      left.splice(place, 1);
    }
    return place < 0;
  });
}

const short = (value) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? 'nothing';
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
};

// stable, test: what page.js's `look` saw: { screen, lines, controls, saved }
// Returns a list of plain sentences, [] when the same. On different screens
// everything differs, so only that is told, and what is saved.
export function differences(stable, test) {
  const found = [];
  if (stable.screen !== test.screen) {
    found.push(`another screen: "${stable.screen}" in stable, "${test.screen}" in test`);
  }
  const parts = stable.screen === test.screen ? [['lines', 'text'], ['controls', 'control']] : [];
  for (const [name, what] of parts) {
    for (const entry of onlyInFirst(stable[name], test[name])) {
      found.push(`${what} only in stable: ${short(entry)}`);
    }
    for (const entry of onlyInFirst(test[name], stable[name])) {
      found.push(`${what} only in test: ${short(entry)}`);
    }
  }
  for (const store of new Set([...Object.keys(stable.saved), ...Object.keys(test.saved)])) {
    const [before, after] = [stable.saved[store] ?? {}, test.saved[store] ?? {}];
    for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[id] === after[id]) {
        continue;
      }
      if (before[id] === undefined || after[id] === undefined) {
        found.push(`saved only in ${before[id] === undefined ? 'test' : 'stable'}: ${store} ${id}`);
        continue;
      }
      const [a, b] = [JSON.parse(before[id]), JSON.parse(after[id])];
      for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (JSON.stringify(a[field]) !== JSON.stringify(b[field])) {
          found.push(`saved differently: ${store} ${id}, ${field}: ${short(a[field])} in stable, ${short(b[field])} in test`);
        }
      }
    }
  }
  return found;
}

// The same difference met with another word or number counts as the same
// kind, so that the report tells it once: the Chinese, the readings beside it
// and the numbers are left out.
export function kindOf(difference) {
  return difference
    .replace(/\p{Script=Han}+(\|[a-z0-9:]+)*/gu, '字')
    .replace(/[\p{Script=Bopomofo}ˊˇˋ˙]+/gu, '字')
    .replace(/[\d.,]+/g, '0');
}
