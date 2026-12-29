// Asking before something that cannot be undone, and saying that something
// went wrong: in a panel of the app's own (index.html), where the browser's
// plain "OK / Cancel" box would look foreign and cannot say what its buttons
// do.

import { t } from './text.js';
import { fillMixed } from './lang.js';

const byId = (id) => document.getElementById(id);

// Asks a question.
//
// question: what is about to happen, as a question ("Remove 愛 from your words?")
// detail:   what that means, in a sentence or two
// yes:      the wording of the button that goes ahead ("Remove")
// no:       the wording of the one that does not; left out, there is only
//           the one button (for a message that is not a question)
// script:   'traditional' or 'simplified' when the text has Chinese in it,
//           to mark that as Chinese for screen readers and fonts
//
// danger:   true when going ahead removes, replaces or resets something: its
//           button is red, and Enter cancels (the owner, 2026-12-29: Remove
//           had the focus, so Enter twice removed every word selected)
// closed:   the answer when it is closed with its ✕, the Esc key or Back.
//           Usually the same as `no`; apart where both buttons do something
//           ("Save", "Discard") and closing means neither
//
// Returns a promise for true if the first button was tapped, false for the
// other one, `closed` otherwise.
// The question being asked: { answer, resolve }, until the panel closes.
let asking = null;

export function ask({ question, detail = '', yes, no = t('common.cancel'), script = null, danger = false, closed = false }) {
  const dialog = byId('confirm-dialog');
  listenOnce(dialog);
  if (script) {
    // Chinese in the text is marked as Chinese in that script (lang.js).
    fillMixed(byId('confirm-question'), question, script);
    fillMixed(byId('confirm-detail'), detail, script);
  } else {
    byId('confirm-question').textContent = question;
    byId('confirm-detail').textContent = detail;
  }
  const yesButton = byId('confirm-yes');
  yesButton.textContent = yes;
  yesButton.classList.toggle('primary', !danger);
  yesButton.classList.toggle('danger-fill', danger);
  const noButton = byId('confirm-no');
  noButton.textContent = no || '';
  noButton.hidden = !no;
  // A question asked again straight after the last one closed: the last
  // one's "close" has not come yet (the browser sends it a moment later),
  // so it is answered here, and that late "close" is ignored (below).
  if (asking) {
    asking.resolve(asking.answer);
  }
  return new Promise((resolve) => {
    asking = { answer: closed, resolve };
    // showModal() puts it on top of whatever panel is already open.
    dialog.showModal();
    // Otherwise the first button has the focus.
    if (danger && no) {
      noButton.focus();
    }
  });
}

// The panel's buttons and its "close" are listened to once, for every
// question, rather than by each question in turn: a late "close" would
// otherwise reach the next question's listeners and answer it "no" (it
// did, in the browser tests, when Remove was tapped again at once).
let listening = false;
function listenOnce(dialog) {
  if (listening) {
    return;
  }
  listening = true;
  byId('confirm-yes').addEventListener('click', () => {
    if (asking) {
      asking.answer = true;
    }
    dialog.close();
  });
  byId('confirm-no').addEventListener('click', () => {
    if (asking) {
      asking.answer = false;
    }
    dialog.close();
  });
  byId('confirm-close').addEventListener('click', () => dialog.close());
  // Closed by the app on Escape: left to Chromium, the panel the question is
  // about can close with it.
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
    }
  });
  // "close" comes however the panel was closed, the Esc key and its ✕
  // included. Open again by then, it belongs to a question already answered.
  dialog.addEventListener('close', () => {
    if (dialog.open || !asking) {
      return;
    }
    const { answer, resolve } = asking;
    asking = null;
    resolve(answer);
  });
}

// Says something that needs no answer.
export const tell = (question, detail = '') => ask({ question, detail, yes: t('common.ok'), no: null });
