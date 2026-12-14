// The loudspeaker beside an example sentence, on a card's tip (cardTip.js)
// and on the word's page (wordPage.js): it plays the native speaker's
// recording of the sentence (the owner, 2026-12-14, draft A of
// local/drafts/sentence-listen/). It is there only for a sentence she has
// read: none is spoken syllable by syllable or by the device's voice.

import { t } from './text.js';
import { hasSentenceRecording, speakSentence } from './speech.js';

// Puts the sentence's paragraph in a row with the loudspeaker at its end.
// The loudspeaker is added hidden and shown once the recording is known to
// be there (the list of recordings may still be loading).
//
// sentence:   the paragraph of the sentence, already filled
// simplified: the sentence in simplified characters, which names the recording
// settings:   { sound, volume }, as the app's settings have them
//
// Returns the row, to put where the paragraph was meant to go; or the
// paragraph itself with sound switched off.
export function withSentenceListen(sentence, simplified, settings) {
  if (settings.sound === 'off') {
    return sentence;
  }
  const row = document.createElement('div');
  row.className = 'sentence-row';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button sentence-listen';
  button.title = t('sentence.hearIt');
  button.setAttribute('aria-label', t('sentence.hearIt'));
  // The same picture as the loudspeaker in Review (index.html).
  button.innerHTML = document.getElementById('listen-button').innerHTML;
  button.hidden = true;
  // A tap on a card's face reveals or moves on; a tap on this must not.
  button.addEventListener('pointerup', (event) => event.stopPropagation());
  button.addEventListener('click', async (event) => {
    event.stopPropagation();
    const played = await speakSentence(simplified, settings.volume);
    // Noted for the browser tests; and the button says so if it failed.
    button.dataset.spoken = String(played);
    button.classList.toggle('no-sound', !played);
  });
  hasSentenceRecording(simplified).then((has) => {
    button.hidden = !has;
  });
  row.append(sentence, button);
  return row;
}
