// What the browser tests share: serving the app, running several headless
// browsers side by side, and doing in a page what a hand would do (opening
// Free practice, drawing strokes, reading the status line).
//
// Nothing here is an npm dependency. The browser is the Chromium installed on
// this computer, started "headless" (without a window). It is driven through
// the DevTools protocol: the same channel the browser's own developer tools
// use, which takes commands such as "press the mouse button at this point" as
// JSON messages over a WebSocket.

import { spawn, execSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { inTaiwanOrder, withFangInEitherOrder, withChuiUprightLast, withRanUprightFirst, withReversedBranches } from '../../src/shortcuts.js';
import { withBackwardStrokesTurned } from '../../src/backwardStrokes.js';
import { withListedOrder, inCorrectedOrder, withTaiwanWei } from '../../src/standardOrders.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// How many browsers run side by side: half the processor's cores unless the
// BROWSERS environment variable says otherwise (BROWSERS=3 npm run test:browser).
export const BROWSER_COUNT =
  Number(process.env.BROWSERS) || Math.max(1, Math.floor(os.availableParallelism() / 2));

// Ports for the tests' servers. Each git worktree gets its own pair, worked
// out from its folder, so tests running in two worktrees at once (parallel
// Claude jobs) don't wait on or talk to each other's server.
// PORT_OFFSET=n sets it by hand.
//
// Chromium refuses to load anything from a few ports kept for other services
// ("unsafe ports"), with no page error to say so: the worktree
// `ts-fsrs-check` came out at 5060 (the telephone port, SIP), and its
// built-app tests failed every time with "The app did not start" (found
// 2026-12-08). A folder landing on one moves to the next number. The ports
// listed are those of Chromium's list within the range used here.
const UNSAFE_PORTS = new Set([5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697]);
const FOLDER_HASH = [...process.cwd()].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1000, 0);
let PORT_OFFSET = process.env.PORT_OFFSET === undefined ? FOLDER_HASH : Number(process.env.PORT_OFFSET);
while (UNSAFE_PORTS.has(5273 + PORT_OFFSET) || UNSAFE_PORTS.has(4273 + PORT_OFFSET)) {
  PORT_OFFSET += 1;
}
const DEV_PORT = 5273 + PORT_OFFSET;
const BUILT_PORT = 4273 + PORT_OFFSET;

// THROTTLE=4 slows every page's processor 4 times, to stand in for a tablet
// (`npm run test:browser:tablet`). The default, 1, is full speed.
const THROTTLE = Number(process.env.THROTTLE) || 1;

// The size of a phone screen, so the page is laid out as it is on the phone.
const SCREEN = { width: 393, height: 800 };

// ---- Serving the app ----

// VITE_LOG_FILE=path: each test server writes what Vite says (info and up)
// to that file, one line each with the time in milliseconds and the
// process, to line up with a test that waited in vain.
function fileLogger(file) {
  const write = (level) => (message) =>
    fs.appendFileSync(file, `${Date.now()} pid ${process.pid} ${level}: ${String(message).replace(/\s+/g, ' ')}\n`);
  return {
    hasWarned: false,
    info: write('info'),
    warn: write('warn'),
    warnOnce: write('warn'),
    error: write('error'),
    clearScreen() {},
    hasErrorLogged: () => false,
  };
}

// With VITE_LOG_FILE: every request for the page itself (arrived and
// answered), and any other request answered after more than 2 s.
function slowRequestLogger(file) {
  const log = (text) => fs.appendFileSync(file, `${Date.now()} pid ${process.pid} ${text}\n`);
  return {
    name: 'slow-request-logger',
    configureServer(server) {
      // Requests not yet answered, and every 5 s those older than 5 s.
      const open = new Map();
      setInterval(() => {
        for (const [request, start] of open) {
          if (Date.now() - start > 5000) {
            log(`still open after ${Date.now() - start} ms: ${request.method} ${request.url.slice(0, 120)}`);
          }
        }
      }, 5000).unref();
      server.middlewares.use((request, response, next) => {
        const start = Date.now();
        open.set(request, start);
        response.on('close', () => open.delete(request));
        // The browser marks a request for a page it is loading.
        const isPage = request.headers['sec-fetch-dest'] === 'document';
        if (isPage) {
          log(`page asked for: ${request.url}`);
        }
        response.on('finish', () => {
          const took = Date.now() - start;
          if (isPage || took > 2000) {
            log(`answered in ${took} ms: ${request.url.slice(0, 120)}`);
          }
        });
        response.on('close', () => {
          if (!response.writableFinished) {
            log(`closed unanswered after ${Date.now() - start} ms: ${request.url.slice(0, 120)}`);
          }
        });
        next();
      });
    },
  };
}

// Starts Vite's dev server for the tests alone, on its own port, so it does
// not matter whether `npm run dev` is running. Returns the address and a
// function that stops the server.
export async function startApp() {
  const server = await createServer({
    // Only this computer needs to reach it (vite.config.js opens the usual
    // dev server to the LAN for the phone).
    server: { host: '127.0.0.1', port: DEV_PORT },
    logLevel: process.env.VITE_LOG_FILE ? 'info' : 'error',
    ...(process.env.VITE_LOG_FILE && {
      customLogger: fileLogger(process.env.VITE_LOG_FILE),
      plugins: [slowRequestLogger(process.env.VITE_LOG_FILE)],
    }),
  });
  await server.listen();
  return { url: server.resolvedUrls.local[0], close: () => server.close() };
}

// Builds the app and serves the result the way GitHub Pages does: as plain
// files, in a folder below the top of the site, with a real "not found" for
// anything that isn't there. Unlike the dev server this has the service
// worker, so it is what the offline test uses. Returns the address and a
// function that stops the server, as if the connection had gone.
//
// app.audioDelayMs (0 at first, changed by a test at any time) holds back
// every recording that long, as a slow phone connection would.
let builtAlready = false;
export async function startBuiltApp() {
  // Built once for a test file, however many of its parts start the app.
  if (!builtAlready) {
    execSync('npm run build', { stdio: 'ignore' });
    builtAlready = true;
  }
  const app = { audioDelayMs: 0 };
  const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    // As GitHub Pages sends them: the recordings of "Basics of Chinese" are
    // among the app's own files, saved as they were served (basicsSounds.js).
    '.mp3': 'audio/mpeg',
  };
  const FOLDER = '/yutu-chinese/';
  const server = http.createServer((request, response) => {
    const asked = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const inFolder = asked.startsWith(FOLDER) ? asked.slice(FOLDER.length) || 'index.html' : null;
    const file = inFolder === null ? null : path.join('dist', inFolder);
    // path.join has resolved any "..", so a file outside dist/ is refused here.
    if (!file || !file.startsWith('dist') || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    const send = () => {
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain; charset=utf-8' });
      fs.createReadStream(file).pipe(response);
    };
    if (app.audioDelayMs && file.endsWith('.mp3')) {
      setTimeout(send, app.audioDelayMs);
    } else {
      send();
    }
  });
  await new Promise((resolve) => server.listen(BUILT_PORT, '127.0.0.1', resolve));
  return Object.assign(app, {
    url: `http://127.0.0.1:${BUILT_PORT}${FOLDER}`,
    close() {
      // Also drops the connections browsers keep open for later requests.
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  });
}

// ---- Browsers ----

const BROWSER_NAMES = ['chromium-browser', 'chromium', 'google-chrome', 'google-chrome-stable'];

// Finds the browser program: CHROME_PATH if set, otherwise the first of the
// usual names found on the PATH.
function findBrowser() {
  if (process.env.CHROME_PATH) {
    return process.env.CHROME_PATH;
  }
  for (const folder of (process.env.PATH || '').split(path.delimiter)) {
    for (const name of BROWSER_NAMES) {
      const candidate = path.join(folder, name);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  throw new Error(
    `The browser tests need Chromium or Chrome, and none of ${BROWSER_NAMES.join(', ')} was found. ` +
      'Install one, or set CHROME_PATH to the program to use.',
  );
}

// Every browser started and not yet closed, so none is left running if the
// tests are interrupted.
const runningBrowsers = new Set();
process.on('exit', () => {
  for (const browser of runningBrowsers) {
    browser.kill();
  }
});

// Starts one headless browser with a single page, and returns the page:
//   send(method, params, sessionId)   a DevTools protocol command; returns its
//                          result. With a sessionId, to another target the
//                          page has, such as a worker (Target.setAutoAttach).
//   on(method, handler)    hears the protocol's events of that name
//   evaluate(expression)   runs JavaScript in the page and returns its value
//                          (waiting for it, if it is a promise)
//   errors                 the uncaught errors the page has thrown
//   close()
// Where the test browsers keep their files: inside the project, in local/
// (left out of the repository, and not watched by the dev server), never
// elsewhere on the computer (the owner, 2026-10-19, after finding the files
// the tests had saved in ~/Downloads). Each browser's folder is removed when
// it stops.
const TEST_BROWSERS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'local', 'test-browsers');

export async function launchBrowser() {
  // Each browser gets its own folder: an empty profile, so each has its own
  // IndexedDB and settings and nothing of yours is touched, and a place for
  // the files the app saves (backups, the leech prompt), which would
  // otherwise go to the Downloads folder.
  fs.mkdirSync(TEST_BROWSERS_DIR, { recursive: true });
  const folder = fs.mkdtempSync(path.join(TEST_BROWSERS_DIR, 'browser-'));
  const profile = path.join(folder, 'profile');
  const downloads = path.join(folder, 'downloads');
  const child = spawn(
    findBrowser(),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      // The tests make the app speak words; the browser plays them as usual
      // but with its sound switched off, so nothing is heard while they run.
      '--mute-audio',
      `--user-data-dir=${profile}`,
      `--window-size=${SCREEN.width + 30},${SCREEN.height + 100}`,
      // Port 0 lets the browser pick a free port; it reports which below.
      '--remote-debugging-port=0',
      'about:blank',
    ],
    // "detached" puts the browser and the helper programs it starts in a
    // group of their own, so they can all be stopped together.
    { detached: true, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const browser = {
    kill() {
      try {
        process.kill(-child.pid, 'SIGKILL'); // minus: the whole group
      } catch {
        // already gone
      }
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    },
  };
  runningBrowsers.add(browser);

  // The browser announces where it listens for DevTools on its error output.
  let startTimer;
  const port = await new Promise((resolve, reject) => {
    let output = '';
    child.stderr.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (match) {
        resolve(match[1]);
      }
    });
    child.on('exit', () => reject(new Error(`The browser stopped before it was ready:\n${output}`)));
    startTimer = setTimeout(() => reject(new Error(`The browser did not start in time:\n${output}`)), 20000);
  });
  // A timer left running would keep the tests from ending until it ran out.
  clearTimeout(startTimer);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('Could not connect to the browser.'));
  });

  // Each command gets a number, and the browser's answer carries the same
  // number, which is how an answer finds the command that is waiting for it.
  let nextId = 1;
  const waiting = new Map();
  const errors = [];
  const listeners = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    for (const handler of listeners.get(message.method) || []) {
      handler(message.params, message.sessionId);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      errors.push(details.exception?.description || details.text);
    }
    if (waiting.has(message.id)) {
      waiting.get(message.id)(message);
      waiting.delete(message.id);
    }
  };

  async function send(method, params = {}, sessionId = undefined) {
    const id = nextId++;
    const answer = await new Promise((resolve) => {
      waiting.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }));
    });
    if (answer.error) {
      throw new Error(`${method}: ${answer.error.message}`);
    }
    return answer.result;
  }

  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error(`In the page: ${details.exception?.description || details.text}`);
    }
    return result.result.value;
  }

  await send('Runtime.enable'); // needed to be told about the page's errors
  // Files the app saves go into the browser's own folder (see above).
  await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  // For waitForReload's report when a reload never comes: the last message
  // each worker sent the page, and when the page began to leave
  // (beforeunload: a reload was asked for, the next page not yet there).
  // Run in every page before the app's own code; the app is not changed.
  await send('Page.enable');
  // VITE_LOG_FILE: the browser's own account of each page load, to the same file.
  if (process.env.VITE_LOG_FILE) {
    const tag = `pid ${process.pid} browser ${path.basename(folder)}`;
    const note = (text) => fs.appendFileSync(process.env.VITE_LOG_FILE, `${Date.now()} ${tag} ${text}\n`);
    const documents = new Set();
    for (const method of ['Page.frameRequestedNavigation', 'Page.frameStartedLoading', 'Page.frameStoppedLoading', 'Page.navigatedWithinDocument', 'Page.frameNavigated', 'Page.lifecycleEvent', 'Page.downloadWillBegin']) {
      listeners.set(method, [(params) => {
        if (method === 'Page.lifecycleEvent' && !['init', 'load'].includes(params.name)) return;
        note(`${method} ${params.reason || ''} ${params.disposition || ''} ${params.name || ''} ${params.url || params.frame?.url || ''}`.slice(0, 250));
      }]);
    }
    listeners.set('Network.requestWillBeSent', [(params) => {
      if (params.type === 'Document') {
        documents.add(params.requestId);
        note(`document request sent: ${params.request.url}`);
      }
    }]);
    for (const method of ['Network.responseReceived', 'Network.loadingFailed', 'Network.loadingFinished', 'Network.requestServedFromCache']) {
      listeners.set(method, [(params) => {
        if (documents.has(params.requestId)) {
          note(`document ${method} ${params.errorText || ''} ${params.canceled ? 'canceled' : ''} ${params.response?.status || ''}`);
        }
      }]);
    }
    await send('Network.enable');
    await send('Page.setLifecycleEventsEnabled', { enabled: true });
  }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__workerSaid = [];
      const Original = window.Worker;
      window.Worker = class extends Original {
        constructor(...args) {
          super(...args);
          const entry = { url: String(args[0]).split('/').pop().split('?')[0], last: null };
          window.__workerSaid.push(entry);
          this.addEventListener('message', ({ data }) => {
            entry.last = { type: data && data.type, saved: data && data.saved, at: Date.now() };
          });
        }
      };
      addEventListener('beforeunload', () => { window.__leavingAt = Date.now(); });
    })();`,
  });
  await send('Emulation.setDeviceMetricsOverride', { ...SCREEN, deviceScaleFactor: 1, mobile: true });
  if (THROTTLE > 1) {
    await send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  }

  return {
    send,
    evaluate,
    on(method, handler) {
      listeners.set(method, [...(listeners.get(method) || []), handler]);
    },
    errors,
    close() {
      socket.close();
      browser.kill();
      runningBrowsers.delete(browser);
    },
  };
}

// Starts `count` browsers, each with the app open in Free practice, and
// returns:
//   use(task)   waits for a free page, runs task(page) and returns its result
//   errors()    the uncaught errors of all pages
//   close()
// A test calls use() and gets whichever browser is free next, so the tests
// spread themselves over the browsers.
//
// The app opens with its introduction the first time, learning simplified
// and mainland pronunciation only. Here the introduction is skipped and the
// settings are both scripts with cards in traditional, and both
// pronunciations with the mainland one first, unless `keepWelcome` is true (for the test of the
// introduction itself).
export async function startBrowsers(appUrl, count = BROWSER_COUNT, { keepWelcome = false } = {}) {
  const pages = await Promise.all(Array.from({ length: count }, launchBrowser));
  await Promise.all(pages.map((page) => openFreePractice(page, appUrl, keepWelcome)));

  const free = [...pages];
  const queue = []; // tasks waiting for a page

  return {
    async use(task) {
      const page = free.pop() || (await new Promise((resolve) => queue.push(resolve)));
      try {
        return await task(page);
      } finally {
        // Hand the page straight to the next in line, if there is one.
        if (queue.length > 0) {
          queue.shift()(page);
        } else {
          free.push(page);
        }
      }
    },
    errors: () => pages.flatMap((page) => page.errors),
    close() {
      for (const page of pages) {
        page.close();
      }
    },
  };
}

// ---- Doing things in the page ----

// JavaScript text for "the page's status line", used in the snippets below:
// the stroke count and the rest, as in "3/7 · No mistakes" (or just "No
// mistakes" once the character is finished). The count is read even where it
// is hidden (Review), so that the tests can tell a stroke was taken.
const STATUS = `[document.getElementById('stroke-count').textContent, document.getElementById('status').textContent].filter(Boolean).join(' · ')`;
// The quiz can take a stroke: see setBusy in src/quiz.js.
const NOT_BUSY = `!document.getElementById('writing-area').hasAttribute('data-busy')`;

// Waits, inside the page, until `condition` (JavaScript text) is true, looking
// every few milliseconds. Returns the status line as it is then, or after
// `limit` milliseconds if the condition never comes true.
function waitInPage(page, condition, limit) {
  return page.evaluate(`new Promise((resolve) => {
    const start = performance.now();
    (function look() {
      if ((${condition}) || performance.now() - start > ${limit}) {
        resolve(${STATUS});
      } else {
        setTimeout(look, 5);
      }
    })();
  })`);
}

// The app has started, in Review: a card, the start screen, or "all done".
export const APP_STARTED = `document.getElementById('card-type').textContent !== '' ||
  !document.getElementById('done-panel').hidden ||
  !document.getElementById('review-start').hidden`;

// Waits until the page has loaded again and `condition` (JavaScript text) is
// true in it. Before the reload, the caller sets `window.loadedBefore = true`
// on the page, a mark the freshly loaded page won't have.
//
// Up to 30 s by the clock (2026-12-03): each file had its own loop of 100
// tries 100 ms apart, and in a full run, with several files and the writing
// grid going at once through the dev server, a restart could take longer
// than those 10 s ("the app did not start again", passing alone). A restart
// over 10 s is noted in the output, to see how often it happens.
export async function waitForReload(page, condition = APP_STARTED, limit = 30000) {
  const start = Date.now();
  while (Date.now() - start < limit) {
    await sleep(100);
    let started = false;
    try {
      started = await page.evaluate(`!window.loadedBefore && document.readyState !== 'loading' && (${condition})`);
    } catch {
      // The page was between two loads; try again.
    }
    if (started) {
      const took = Date.now() - start;
      if (took > 10000) {
        console.log(`# slow restart: ${(took / 1000).toFixed(1)} s`);
      }
      return;
    }
  }
  // What the page shows, to tell "never reloaded" (stuck before it, as in a
  // pop-up or a save that never finished) from "reloaded but not started".
  const seen = await page
    .evaluate(`JSON.stringify({
      reloaded: !window.loadedBefore,
      readyState: document.readyState,
      // A dialog's id and the end of its text, where a note such as the
      // import's "Saving…" is.
      openDialogs: [...document.querySelectorAll('dialog[open]')].map(
        (dialog) => dialog.id + ': …' + dialog.textContent.replace(/\\s+/g, ' ').trim().slice(-240)),
      buttonsOff: [...document.querySelectorAll('dialog[open] button:disabled')].map((button) => button.id),
      // How many seconds ago: each worker's last message, and the page
      // beginning to leave (null: it never did).
      visibility: document.visibilityState,
      workers: (window.__workerSaid || []).map((w) => w.url + ': ' + (w.last ? w.last.type + (w.last.saved != null ? ' ' + w.last.saved : '') + ' ' + ((Date.now() - w.last.at) / 1000).toFixed(1) + ' s ago' : 'nothing')),
      leaving: window.__leavingAt ? ((Date.now() - window.__leavingAt) / 1000).toFixed(1) + ' s ago' : null,
    })`)
    .catch((error) => `(page not reachable: ${error.message})`);
  throw new Error(`The app did not start again within ${limit / 1000} s (waiting for: ${condition}); the page: ${seen}`);
}

// Loads the page again, as closing and reopening the app would, and waits
// until the app has started. It comes up in Review.
export async function reloadApp(page) {
  await page.evaluate('window.loadedBefore = true');
  await page.send('Page.reload');
  await waitForReload(page);
}

// Opens the app and switches to Free practice, which starts on its default word.
async function openFreePractice(page, appUrl, keepWelcome = false) {
  await page.send('Page.navigate', { url: appUrl });
  // The first time the dev server serves the app it may make the page reload
  // itself once, so keep trying until the app has really started.
  for (let attempt = 0; attempt < 100; attempt++) {
    await sleep(200);
    try {
      const status = await page.evaluate(`(() => {
        // The app has started once Review shows a card or says nothing is due.
        // (A tab tapped before that is only opened once the app has started.)
        const started =
          document.getElementById('card-type').textContent !== '' ||
          !document.getElementById('done-panel').hidden ||
          !document.getElementById('review-start').hidden;
        // The introduction lies over the page and would catch the strokes.
        if (started && !${keepWelcome} && document.getElementById('welcome').open) {
          document.getElementById('welcome-skip').click();
        }
        // A new device learns simplified and mainland pronunciation only. The tests were written for
        // both scripts with cards in traditional (the Taiwan stroke data and
        // its two stroke orders), so that is chosen here.
        const script = document.getElementById('script-select');
        if (started && !${keepWelcome} && script.value !== 'both-traditional') {
          script.value = 'both-traditional';
          script.dispatchEvent(new Event('change', { bubbles: true }));
          return '';
        }
        // Likewise both pronunciations, the mainland one first.
        const pronunciation = document.getElementById('pronunciation-select');
        if (started && !${keepWelcome} && pronunciation.value !== 'mainland') {
          pronunciation.value = 'mainland';
          pronunciation.dispatchEvent(new Event('change', { bubbles: true }));
          return '';
        }
        // The tips the first time each screen is opened lie over the page
        // and could catch strokes; they are switched off as Settings does
        // it (tips.browser.js switches them back on).
        const tips = document.getElementById('tips-checkbox');
        if (started && !${keepWelcome} && tips.checked) {
          tips.checked = false;
          tips.dispatchEvent(new Event('change', { bubbles: true }));
          return '';
        }
        // Likewise the streak screen, which a test learning or grading
        // enough in a day would set off (streak.browser.js turns it on).
        const streaks = document.getElementById('streaks-checkbox');
        if (started && !${keepWelcome} && streaks.checked) {
          streaks.checked = false;
          streaks.dispatchEvent(new Event('change', { bubbles: true }));
          return '';
        }
        // Likewise example sentences added when a word is learned (on by
        // default since 2026-12-14): they would add cards, and a pop-up the
        // first time, to every test learning a word
        // (exampleSentences.browser.js turns it on).
        const exampleSentences = document.getElementById('example-sentences-checkbox');
        if (started && !${keepWelcome} && exampleSentences.checked) {
          exampleSentences.checked = false;
          exampleSentences.dispatchEvent(new Event('change', { bubbles: true }));
          return '';
        }
        // Likewise the screen asking how many cards to review, so that
        // Review goes straight to the cards as the tests expect
        // (review.browser.js turns it on).
        const reviewStart = document.getElementById('review-start-checkbox');
        if (started && !${keepWelcome} && reviewStart.checked) {
          reviewStart.checked = false;
          reviewStart.dispatchEvent(new Event('change', { bubbles: true }));
          return '';
        }
        const tab = document.getElementById('practice-button');
        if (started && !tab.classList.contains('selected')) {
          tab.click();
        }
        return tab.classList.contains('selected') && ${NOT_BUSY} ? ${STATUS} : '';
      })()`);
      if (status.startsWith('1/')) {
        return;
      }
    } catch {
      // The page was between two loads; try again.
    }
  }
  throw new Error(`The app did not start in the browser. Page errors: ${page.errors.join('\n') || 'none'}`);
}

// Starts a writing card in Free practice for `word`, and waits until its
// first character can be written.
export async function startWriting(page, word) {
  await page.evaluate(`(() => {
    // Emptied first, so that the new card's "1/..." can be told from the
    // same count left over from the card before.
    document.getElementById('stroke-count').textContent = '';
    document.getElementById('word-input').value = ${JSON.stringify(word)};
    document.getElementById('practice-type').value = 'writing';
    document.getElementById('word-form').requestSubmit();
  })()`);
  const status = await waitInPage(page, `(${STATUS}).startsWith('1/') && ${NOT_BUSY}`, 5000);
  if (!status.startsWith('1/')) {
    throw new Error(`The writing card for ${word} did not start. Status line: "${status}"`);
  }
}

export const statusText = (page) => page.evaluate(STATUS);

// Taps the element with this id.
export const tap = (page, id) => page.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);

// Types into the text box with this id, replacing what was there.
export const type = (page, id, text) =>
  page.evaluate(`(() => {
    const box = document.getElementById(${JSON.stringify(id)});
    box.value = ${JSON.stringify(text)};
    // What a text box announces when someone types in it.
    box.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);

// Opens the Decks tab on the page of a deck, where words are added. The tab
// opens on its front page; this then opens "Chinese 中文", the deck the app
// starts with, or the first deck listed if that is gone.
// Picks one of the forms of the panel for adding to a deck, as its tab does:
// 'add-word-fold', 'add-list-fold' or 'add-sentence-fold'. The forms are in a
// panel since 2026-10-16, and text in the ones not chosen is hidden, so
// textOf reads it as ''. The panel itself need not be open for the tests,
// and is left closed, so that it never covers the writing area.
export const useAddForm = (page, form) =>
  page.evaluate(`document.querySelector('#add-choices [data-add="${form}"]').click()`);

export async function openDeckPage(page) {
  await tap(page, 'decks-tab');
  await waitUntil(page, `document.querySelectorAll('#deck-list li').length > 0`, 'the Decks tab');
  // A tap on a deck's row studies it; its › opens its page (since 2026-10-16).
  await page.evaluate(`(() => {
    const rows = [...document.querySelectorAll('#deck-list li')];
    const row = rows.find((li) => li.querySelector('.entry-characters').textContent === 'Chinese 中文') || rows[0];
    row.querySelector('.deck-open').click();
  })()`);
  await waitUntil(page, `!document.getElementById('deck-adding').hidden`, 'a deck\'s page');
  await useAddForm(page, 'add-word-fold');
}

// Opens Learn from the Decks tab, on the row of "Chinese 中文" (the deck the
// app starts with; the first deck if that is gone). That deck is then the
// one studied. A tap on the row starts Learn while words wait in it, but
// Review once all are learned, so this goes through the deck's page and its
// Learn button, which is there either way (hidden once all are learned).
export async function openLearn(page) {
  await openDeckPage(page);
  // The title in the app's language (an atlas walk in Italian or German);
  // the built app has no src/ to ask, and is always walked in English.
  const title = await page.evaluate(`import('/src/text.js').then((text) => text.t('menu.learn')).catch(() => 'Learn')`);
  await tap(page, 'deck-learn-button');
  await waitUntil(page, `document.getElementById('place-title').textContent === ${JSON.stringify(title)}`, 'Learn');
}

// The app starts with no words. This gives it the test word list
// (tests/words.tsv, 109 common words) through the Decks tab's "Add a list",
// and goes back to Free practice.
export async function addTestWords(page) {
  const list = fs.readFileSync('tests/words.tsv', 'utf8');
  const count = list.split('\n').filter((line) => line.trim() !== '').length;
  await openDeckPage(page);
  await pasteList(page, list);
  await tap(page, 'add-list-button');
  await waitUntil(page, `document.getElementById('word-count').textContent === '${count}'`, 'the test words');
  await tap(page, 'practice-button');
  await waitInPage(page, `(${STATUS}).startsWith('1/') && ${NOT_BUSY}`, 5000);
}

// Pastes `text` into "A list of words" (opening its box with "Or paste a
// list") and waits until the app has read it: once typing pauses, the list
// is read by itself (addListForm.js).
export async function pasteList(page, text) {
  await useAddForm(page, 'add-list-fold');
  await tap(page, 'list-paste-button');
  await type(page, 'list-text', text);
  await waitUntil(page, `document.getElementById('list-found').dataset.state === 'read'`, 'the list to be read', 30000);
}

// For page.evaluate: from then on, the app's question before something that
// cannot be undone (confirm.js) is answered with its first button, as soon
// as it comes up. (Until the page is loaded again.)
export const ANSWER_YES = `setInterval(() => {
  if (document.getElementById('confirm-dialog').open) {
    document.getElementById('confirm-yes').click();
  }
}, 20)`;

// Picks the option with this value in the drop-down list with this id.
export const choose = (page, id, value) =>
  page.evaluate(`(() => {
    const list = document.getElementById(${JSON.stringify(id)});
    list.value = ${JSON.stringify(value)};
    // What a drop-down list announces when someone picks from it.
    list.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);

// Ticks these decks and nothing else in Review's chooser, with its panel
// open ([] for all words; '#other-cards' for the cards in the other
// script), unfolding decks until each is listed; then taps Done and waits
// for the panel to close.
export async function tickDecks(page, ids) {
  await page.evaluate(`(() => {
    const list = document.getElementById('deck-choice-list');
    // "All words" unticks everything else.
    list.querySelector('input[value=""]').click();
    for (const id of ${JSON.stringify(ids)}) {
      const wanted = () => [...list.querySelectorAll('input')].find((box) => box.value === id);
      while (!wanted()) {
        const folded = list.querySelector('.deck-fold[aria-expanded="false"]');
        if (!folded) {
          throw new Error('No deck ' + id + ' in the chooser');
        }
        folded.click();
      }
      wanted().click();
    }
    document.getElementById('deck-choice-done').click();
  })()`);
  await waitUntil(page, `!document.getElementById('deck-choice-dialog').open`, 'the deck chooser to close');
}

// Chooses the deck studied in Review or Learn ('' for all words) as a
// learner would: opens the panel (deckChooser.js), unfolds decks until the
// one wanted is listed, and taps it (in Review, ticks it alone). Then waits
// for the panel to close.
export async function studyDeck(page, deckId) {
  await tap(page, 'deck-choice-button');
  if (await page.evaluate(`document.querySelector('#deck-choice-list input').type === 'checkbox'`)) {
    await tickDecks(page, deckId ? [deckId] : []);
    return;
  }
  await page.evaluate(`(() => {
    const list = document.getElementById('deck-choice-list');
    const wanted = () => [...list.querySelectorAll('input')].find((radio) => radio.value === ${JSON.stringify(deckId)});
    while (!wanted()) {
      const folded = list.querySelector('.deck-fold[aria-expanded="false"]');
      if (!folded) {
        throw new Error('No deck ' + ${JSON.stringify(deckId)} + ' in the chooser');
      }
      folded.click();
    }
    wanted().click();
  })()`);
  await waitUntil(page, `!document.getElementById('deck-choice-dialog').open`, 'the deck chooser to close');
}

// The text of the element with this id, or of the first element matching a
// CSS selector such as '#word-list li'. '' if there is none or it is hidden.
// Opens Settings on one group of settings, such as 'settings-data'. The
// groups are shown one at a time since 2026-10-16; text in the others is
// hidden, so textOf reads it as ''.
export async function openSettings(page, group) {
  await tap(page, 'settings-button');
  await page.evaluate(`document.querySelector('#settings-nav [data-group="${group}"]').click()`);
}

export const textOf = (page, idOrSelector) =>
  page.evaluate(`(() => {
    const wanted = ${JSON.stringify(idOrSelector)};
    const element = document.getElementById(wanted) || document.querySelector(wanted);
    return element && !element.closest('[hidden]') ? element.textContent.trim() : '';
  })()`);

// Waits until `condition` (JavaScript text, run in the page) is true. Fails
// the test if it isn't within `limit` milliseconds (five seconds unless given).
export async function waitUntil(page, condition, description = condition, limit = 5000) {
  const cameTrue = await page.evaluate(`new Promise((resolve) => {
    const start = performance.now();
    (function look() {
      if (${condition}) resolve(true);
      else if (performance.now() - start > ${limit}) resolve(false);
      else setTimeout(look, 10);
    })();
  })`);
  if (!cameTrue) {
    throw new Error(`Waited in vain for: ${description}`);
  }
}

// True if the element with this id is on the page and not hidden.
export const isShown = (page, id) =>
  page.evaluate(`!document.getElementById(${JSON.stringify(id)}).hasAttribute('hidden')`);

// The writing area's place on the screen, for drawStroke. Ask for it once a
// card is showing; it stays put while a character is written.
export async function writingArea(page) {
  return page.evaluate(`(() => {
    const box = document.getElementById('writing-area').getBoundingClientRect();
    return { x: box.x, y: box.y, size: box.width };
  })()`);
}

// Draws one stroke with the mouse and waits until the app has dealt with it.
//   area:   from writingArea()
//   points: the stroke as [x, y] pairs in the stroke data's own coordinates
//           (0 to 1024 across; y runs upward, from -124 at the bottom to 900
//           at the top)
//   pauseMs: a wait between the mouse's moves, for drawing slowly (a slow
//           line upward is a stroke, not a swipe: SWIPE_MAX_MS in
//           src/gestures.js)
// Returns the status line afterward.
export async function drawStroke(page, area, points, { pauseMs = 0 } = {}) {
  // The same arithmetic Hanzi Writer uses to place the character in the box
  // (the padding is set where it is created, in src/quiz.js).
  const padding = area.size * 0.06;
  const scale = (area.size - 2 * padding) / 1024;
  const onScreen = points.map(([x, y]) => ({
    x: area.x + padding + x * scale,
    y: area.y + padding + (900 - y) * scale,
  }));

  const before = await statusText(page);
  const mouse = (type, point, extra) =>
    page.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', ...extra });
  await mouse('mousePressed', onScreen[0], { clickCount: 1 });
  for (let i = 1; i < onScreen.length; i++) {
    // A few steps along each segment, as a moving hand would report.
    for (let step = 1; step <= 3; step++) {
      const from = onScreen[i - 1];
      const to = onScreen[i];
      const point = { x: from.x + ((to.x - from.x) * step) / 3, y: from.y + ((to.y - from.y) * step) / 3 };
      await mouse('mouseMoved', point, { buttons: 1 });
      if (pauseMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, pauseMs));
      }
    }
  }
  await mouse('mouseReleased', onScreen[onScreen.length - 1], { clickCount: 1 });

  // Accepted or not, a stroke changes the status line (the stroke number or
  // the mistake count). If it stays the same, the stroke was ignored.
  return waitInPage(page, `${STATUS} !== ${JSON.stringify(before)} && ${NOT_BUSY}`, 1500);
}

// ---- Stroke data ----

// The stroke data the app uses for a character in Traditional mode, read from
// the same files it serves: the Taiwan set where that has the character, the
// big set otherwise (as loadCharData in src/charData.js decides).
export function loadStrokeData(char) {
  const fileName = `${char.codePointAt(0).toString(16)}.json`;
  for (const folder of ['public/char-data-tw', 'public/char-data']) {
    const file = path.join(folder, fileName);
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      // As src/charData.js hands it over when writing traditional.
      const inOrder = withTaiwanWei(char, folder === 'public/char-data' ? inTaiwanOrder(inCorrectedOrder(char, withBackwardStrokesTurned(char, data))) : data);
      const found = withReversedBranches(withRanUprightFirst(withChuiUprightLast(withFangInEitherOrder(inOrder))));
      return withListedOrder(char, found);
    }
  }
  throw new Error(`No stroke data for ${char}. Run "node scripts/copy-char-data.js" first.`);
}
