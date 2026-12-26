// Choosing another sync server, for anyone running their own
// (deploy/README.md): an address box folded away, since few need it. In
// Settings under "Sync server: <name>" (syncPanel.js), and in the
// introduction under "Self-hosting?" on the first screen's code box and
// under the last screen's new code (welcome.js; the owner, 2026-11-08).
//
// Each place has the same elements in index.html, their IDs starting with
// its own prefix: <prefix>-server-fold (the <details> fold), -summary,
// -form, -input, -use, -usual and -note. A new address is taken only once
// it answers (serverAnswers). All of them show the one server chosen, kept
// in the sync store (syncControl.js); choosing it is only for while sync is
// off, as a learner's files are on the server their sync began with.

import { readServerAddress, serverAnswers } from './syncServer.js';
import { t } from './text.js';

const byId = (id) => document.getElementById(id);

// The server's name alone, as shown.
export const hostOf = (address) => new URL(address).host;

// What is wrong with a server, in words, from a reason: 'notAddress',
// 'notSecure' (readServerAddress) or 'noAnswer'.
const PROBLEMS = {
  notAddress: 'sync.serverProblem.notAddress',
  notSecure: 'sync.serverProblem.notSecure',
  noAnswer: 'sync.serverProblem.noAnswer',
};
export const serverProblemText = (reason) => t(PROBLEMS[reason]);

// Every chooser made, to show a choice made in one in the others too.
const choosers = [];

// Chooses the server from a sync link where there is no chooser to show it
// in (the sync invitation, syncInvite.js), once it answers. Resolves to
// null once chosen, or a reason: 'notAddress', 'notSecure', 'noAnswer'.
export async function chooseServerFromLink(control, address) {
  const { address: checked, reason } = readServerAddress(address);
  if (reason) {
    return reason;
  }
  if (!(await serverAnswers(checked))) {
    return 'noAnswer';
  }
  await control.chooseServer(checked);
  await Promise.all(choosers.map((chooser) => chooser.refresh()));
  return null;
}

// prefix:   the start of its elements' IDs
// control:  from createSyncControl (syncControl.js)
// summary:  true where the fold's line names the server (Settings); else
//           it keeps its own text ("Self-hosting?")
// onChosen(address): called after a server was chosen (null: the usual one)
//
// Returns:
//   refresh()
//   useFromLink(address): opens the fold and tries the server from a sync
//     link, as if typed and tapped; null for a link that names none
//   ready(): called before joining. Waits for a server still being tried,
//     and tries one from a link again if it didn't answer. Resolves to null,
//     or the reason not to join (see serverProblemText): joining would go
//     through another server than the code's.
//   forgetLink(): the code is not the link's any more (another was typed),
//     so neither is its server
export function createServerChoice(prefix, control, { summary = false, onChosen = () => {} } = {}) {
  const fold = byId(`${prefix}-server-fold`);
  const form = byId(`${prefix}-server-form`);
  const input = byId(`${prefix}-server-input`);
  const usual = byId(`${prefix}-server-usual`);
  const note = byId(`${prefix}-server-note`);

  async function refresh() {
    const address = await control.server();
    if (summary) {
      byId(`${prefix}-server-summary`).textContent = t('sync.serverSummary', { host: address ? hostOf(address) : '–' });
    }
    usual.hidden = !control.usualServer || address === control.usualServer;
  }

  // The server from a sync link, until it is chosen; and the try under way,
  // a promise for null or a reason.
  let fromLink = null;
  let trying = null;

  async function chosen(address) {
    fromLink = null;
    await control.chooseServer(address);
    note.hidden = false;
    note.textContent = t('sync.serverChosen', { host: hostOf(address || control.usualServer) });
    await Promise.all(choosers.map((chooser) => chooser.refresh()));
    await onChosen(address);
  }

  // Chooses the server typed, once it answers; null, or the reason not.
  async function tryTyped() {
    note.hidden = false;
    const { address, reason } = readServerAddress(input.value);
    if (reason) {
      note.textContent = serverProblemText(reason);
      return reason;
    }
    note.textContent = t('sync.serverChecking');
    if (!(await serverAnswers(address))) {
      note.textContent = serverProblemText('noAnswer');
      return 'noAnswer';
    }
    input.value = '';
    await chosen(address);
    return null;
  }

  function startTrying() {
    const attempt = tryTyped().finally(() => {
      // (Unless another was begun meanwhile.)
      if (trying === attempt) {
        trying = null;
      }
    });
    trying = attempt;
    return attempt;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    startTrying();
  });
  // An address of one's own, in place of the link's.
  input.addEventListener('input', () => {
    fromLink = null;
  });
  usual.addEventListener('click', () => chosen(null));

  const chooser = {
    refresh,
    useFromLink(address) {
      fromLink = address;
      if (address) {
        fold.open = true;
        input.value = address;
        startTrying();
      }
    },
    async ready() {
      if (trying) {
        return trying;
      }
      if (fromLink) {
        input.value = fromLink;
        return startTrying();
      }
      return null;
    },
    forgetLink() {
      fromLink = null;
    },
  };
  choosers.push(chooser);
  refresh();
  return chooser;
}
