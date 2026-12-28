// The grammar patterns' texts and cards (data/grammar/patterns.json), a file
// of its own fetched the first time. Resolves to the list of patterns.
let patternsPromise = null;

export function loadPatterns() {
  // A failed fetch is tried again next time.
  patternsPromise ??= import('../data/grammar/patterns.json').then(
    (module) => module.default,
    (error) => {
      patternsPromise = null;
      throw error;
    },
  );
  return patternsPromise;
}
