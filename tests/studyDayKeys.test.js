// Tests for studyDayKeys in src/streak.js: the study day found once per
// quarter hour is always the one studyDayKey finds, in time zones whose
// offsets are not whole hours and across summer time.
//
// A file of its own, since it changes the time zone of the whole test
// process (Node reads process.env.TZ again when it is set).
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { studyDayKey, studyDayKeys } from '../src/streak.js';

const ZONES = [
  'Asia/Kolkata', // +5:30
  'Asia/Kathmandu', // +5:45
  'Australia/Lord_Howe', // +10:30, +11 in summer: a half-hour change
  'America/New_York', // summer time
  'Pacific/Chatham', // +12:45, +13:45 in summer
];

test('a day found once per quarter hour is the day of every time in it, in every time zone', () => {
  const before = process.env.TZ;
  try {
    for (const zone of ZONES) {
      process.env.TZ = zone;
      const dayOf = studyDayKeys();
      // Every minute of 2026, a year with both summer time changes.
      const start = Date.UTC(2026, 0, 1);
      const end = Date.UTC(2027, 0, 1);
      for (let time = start; time < end; time += 60 * 1000) {
        const expected = studyDayKey(time);
        if (dayOf(time) !== expected) {
          assert.fail(`${zone}, ${new Date(time).toISOString()}: ${dayOf(time)}, not ${expected}`);
        }
      }
      // And the minute before and after each day's 4:00, to the millisecond.
      for (let time = start; time < end; time += 24 * 60 * 60 * 1000) {
        const fourOClock = new Date(time);
        fourOClock.setHours(4, 0, 0, 0);
        for (const near of [fourOClock.getTime() - 1, fourOClock.getTime(), fourOClock.getTime() + 1]) {
          assert.equal(dayOf(near), studyDayKey(near), `${zone}, ${new Date(near).toISOString()}`);
        }
      }
    }
  } finally {
    if (before === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = before;
    }
  }
});
