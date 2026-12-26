// Writes recorded handwriting again in the app as it is now, and tells every
// stroke judged otherwise than when it was written: how a change to the
// grading does on a real hand, which the tests' shaken strokes only imitate.
//
//   node scripts/replay-handwriting.js local/raw-input-logs/*.json
//
// A recording is made on a device: Settings › For testing, "Record raw
// input", then saved as a file (src/rawInputLog.js). It is the learner's own
// handwriting: it stays in local/, never in the repository.
//
// The mouse draws each stroke through the recorded points, so a stroke at
// the very edge of being accepted may go the other way; one that does at
// every run is worth a look.

import fs from 'node:fs';
import { startApp, startBrowsers, startWriting, writingArea, drawStroke, reloadApp } from '../tests/browser/harness.js';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Say which recordings: node scripts/replay-handwriting.js local/raw-input-logs/*.json');
  process.exit(2);
}
const written = files
  .flatMap((file) => JSON.parse(fs.readFileSync(file, 'utf8')).characters)
  .filter((entry) => entry.strokes.length > 0);

// Taken, whichever way (a shortcut, the first stroke anywhere…), or not.
const taken = (verdict) => (verdict === 'mistake' ? 'refused' : 'accepted');

const app = await startApp();
const browsers = await startBrowsers(app.url, 1);
let changed = 0;
let same = 0;
let failed = false;
try {
  await browsers.use(async (page) => {
    let script = null;
    for (const entry of written) {
      if (entry.script !== script) {
        script = entry.script;
        await page.evaluate(`import('/src/db.js').then((db) => db.setSetting('script', ${JSON.stringify(script)}))`);
        await reloadApp(page);
      }
      await page.evaluate(`import('/src/rawInputLog.js').then((log) => { log.clearRecording(); log.setRecording(true); })`);
      await page.evaluate(`import('/src/quiz.js').then((quiz) => quiz.setLeniency(${entry.leniency}))`);
      await startWriting(page, entry.char);
      const area = await writingArea(page);
      for (const { points } of entry.strokes) {
        await drawStroke(page, area, points);
      }
      const now = await page.evaluate(`import('/src/rawInputLog.js').then((log) => log.recordedCharacters().at(-1)?.strokes.map((stroke) => stroke.verdict) ?? [])`);
      const differ = [];
      entry.strokes.forEach((stroke, index) => {
        const verdict = now[index];
        if (verdict !== undefined && taken(verdict) === taken(stroke.verdict)) {
          same += 1;
        } else {
          changed += 1;
          differ.push(`  drawing ${index + 1}, for stroke ${stroke.expected + 1}: was ${stroke.verdict}, now ${verdict ?? 'not judged'}`);
        }
      });
      console.log(`${entry.char} (${entry.script}, ${entry.strokes.length} drawings): ${differ.length === 0 ? 'the same' : `${differ.length} otherwise`}`);
      if (differ.length > 0) {
        console.log(differ.slice(0, 8).join('\n') + (differ.length > 8 ? `\n  and ${differ.length - 8} more` : ''));
      }
    }
  });
} catch (error) {
  console.error(error);
  failed = true;
} finally {
  browsers.close();
  await app.close();
}
console.log(`\n${same} drawings judged as before, ${changed} otherwise.`);
process.exit(failed ? 1 : 0);
