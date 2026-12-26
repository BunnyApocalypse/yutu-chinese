// Serving the app, opening it in a browser and doing one action of a walk,
// for the comparison with stable (run.js) and the walks by the rules
// (rules.js); and the rules that hold in any version.

import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, APP_STARTED, waitForReload } from '../harness.js';
import { FIXED } from './page.js';
import { differences } from './differences.js';

export const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const FOLDER = path.join(PROJECT, 'local', 'compare');

// ---- Serving and opening ----

export const servers = [];
export async function serve(folder, name, port) {
  const server = spawn(process.execPath, [path.join(PROJECT, 'tests/browser/compare/serve.js'), String(port), path.join(FOLDER, `vite-${name}`)], {
    cwd: folder,
    // Never a real sync server.
    env: { ...process.env, VITE_SYNC_SERVER: 'http://127.0.0.1:9' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  servers.push(server);
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('exit', () => reject(new Error(`The server for ${name} did not start.`)));
  });
  return `http://127.0.0.1:${port}/`;
}

export async function open(url) {
  const page = await launchBrowser();
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FIXED });
  await page.send('Page.navigate', { url });
  await waitForReload(page, APP_STARTED, 60000);
  return page;
}

export const restart = async (page) => {
  await page.evaluate('window.loadedBefore = true');
  await page.send('Page.reload');
  await waitForReload(page);
};
export const turn = (page, wide) =>
  page.send('Emulation.setDeviceMetricsOverride', { width: wide ? 1000 : 393, height: 800, deviceScaleFactor: 1, mobile: true });

// ---- Doing one action in one page ----

// Returns false if what was to be tapped had gone meanwhile.
// medians: the strokes to write, the same in both versions.
async function draw(page, medians, wrong) {
  const area = await page.evaluate(`(() => { const box = document.getElementById('writing-area').getBoundingClientRect(); return { x: box.x, y: box.y, size: box.width }; })()`);
  // Where Hanzi Writer puts the character (drawStroke in harness.js).
  const padding = area.size * 0.06;
  const scale = (area.size - 2 * padding) / 1024;
  const strokes = wrong ? [[[512, 850], [512, 400], [512, -50]], ...medians] : medians;
  for (const stroke of strokes) {
    const points = stroke.map(([x, y]) => ({ x: area.x + padding + x * scale, y: area.y + padding + (900 - y) * scale }));
    const mouse = (type, point, more) => page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', ...more });
    await mouse('mousePressed', points[0], { clickCount: 1 });
    for (let index = 1; index < points.length; index++) {
      const [a, b] = [points[index - 1], points[index]];
      await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { buttons: 1 });
      await mouse('mouseMoved', b, { buttons: 1 });
    }
    await mouse('mouseReleased', points.at(-1), { clickCount: 1 });
    await page.evaluate('compare.quiet(30, 1500)');
  }
}

export async function act(page, action) {
  const name = JSON.stringify(action.name);
  const told = `for (const type of ['input', 'change']) element.dispatchEvent(new Event(type, { bubbles: true }));`;
  switch (action.do) {
    case 'restart':
      await restart(page);
      return true;
    case 'turn':
      await turn(page, action.wide);
      return true;
    case 'draw':
      if (action.medians) {
        await draw(page, action.medians, action.wrong);
      }
      return true;
  }
  const inPage = {
    // (twice: an impatient double tap, only by the walks in rules.js.)
    tap: `element.click(); ${action.twice ? 'if (element.getClientRects().length > 0 && !element.disabled) element.click();' : ''}`,
    choose: `element.selectedIndex = ${action.option}; ${told}`,
    type: `element.value = ${JSON.stringify(action.value)}; ${told}`,
    open: `const tab = document.getElementById('${action.id}'); if (!tab.hidden) tab.click();`,
    card: `for (const type of ['pointerdown', 'pointerup']) document.getElementById('card-face').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true }));`,
    close: `[...document.querySelectorAll('dialog[open]')].at(-1).close();`,
    later: `compare.tick(${action.ms}); document.dispatchEvent(new Event('visibilitychange'));`,
  }[action.do];
  // Two seconds go by with every action.
  return page.evaluate(`(() => {
    compare.tick(2000);
    const element = ${action.name === undefined ? 'null' : `compare.find(${name})`};
    if (${action.name !== undefined} && !element) return false;
    ${inPage}
    return true;
  })()`);
}

// ---- Rules that must hold in any version ----

// Returns what is broken, as sentences.
export function broken(page, action, before, now) {
  const found = [];
  found.push(...page.errors.splice(0).map((error) => `the page threw an error: ${error.slice(0, 500)}`));
  const old = action.do === 'restart' ? 0 : before.failures.length;
  found.push(...now.failures.slice(old).map((error) => `something failed unseen: ${error.slice(0, 500)}`));
  if (now.screen.includes('error-dialog')) {
    found.push('the error message came up');
  }
  if (now.studying.length > 1) {
    found.push(`${now.studying.length} study screens at once: ${now.studying.join(', ')}`);
  }
  if (Object.keys(before.saved.reviews).some((id) => !(id in now.saved.reviews))) {
    found.push('a review was deleted');
  }
  if (before.practice && now.practice && Object.keys(now.saved.reviews).length > Object.keys(before.saved.reviews).length) {
    found.push('practice saved a review');
  }
  if (action.do === 'restart') {
    const kept = differences({ ...now, screen: '', lines: [], controls: [], saved: before.saved }, { ...now, screen: '', lines: [], controls: [] })
      .filter((line) => /saved.*: (words|cards|reviews|decks) /.test(line));
    found.push(...kept.map((line) => `starting again changed what is saved: ${line.replace('in stable', 'before').replace('in test', 'after')}`));
  }
  return found;
}
