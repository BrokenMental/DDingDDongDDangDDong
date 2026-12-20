import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, phrase, practiceRange, scorePages } from '../src/lessons.js';
import { rhythmAttempt, loadProgress, saveProgress, points, addScore, readHistory } from '../src/practice-results.js';

const score = (index, page = -1) => practiceRange(scorePages(phrase(lessons[index])), page);

test('all arrangements admit a perfect performance, including rests and the final release', () => {
  for (const [index] of lessons.entries()) {
    const notes = score(index);
    const run = rhythmAttempt(notes);
    let total = 0;
    for (const note of notes) {
      for (const tone of note.tones) {
        assert.match(tone.sound, /^([A-G]#?[34]|C5)$/);
        run.press(tone.sound, note.beat, tone);
        total++;
      }
      for (const tone of note.tones) run.release(tone.sound, note.beat + tone.beats);
    }
    assert.equal(points(run.result()), 100);
  }
  assert.equal(score(16).length, 42);
  assert.equal(score(16).flatMap(n => n.tones).length, 84);
});

test('late, short, missing and extra notes are distinct from count-in and silence', () => {
  const run = rhythmAttempt(score(0));
  run.press('C4', -1);
  run.press('C4', -0.1);
  run.release('C4', 0.1);
  run.press('D4', 1.25);
  run.press('E4', 2);
  run.release('E4', 2.95);
  run.press('D4', 3);
  run.press('C4', 8.2);
  assert.deepEqual(run.result(), { timing: 3, length: 1, total: 8, extra: 1, errors: { 0: 8 } });
  const part = rhythmAttempt(score(11, 1));
  part.press('C4', 7);
  assert.equal(part.result().extra, 1);
  assert.deepEqual(part.result().errors, { 1: 8 });
});

test('a chord requires overlapping keys and independent key releases', () => {
  const run = rhythmAttempt(score(14));
  run.press('C4', -0.1);
  run.release('C4', 0);
  run.press('E4', 0.1);
  assert.equal(run.result().timing, 1);
  run.press('F4', 2);
  run.press('D4', 2.05);
  run.release('F4', 4);
  run.release('D4', 3);
  assert.equal(run.result().length, 1);
  assert.equal(run.result().timing, 3);
});

test('reading progress survives reload and fails safely with corrupt or blocked storage', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  let data = '{';
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => data, setItem: (_, value) => { data = value; },
  } });
  assert.deepEqual(loadProgress().records, []);
  const progress = { index: 0, records: [{ position: 3, range: '-1', errors: { 0: 1 } }] };
  assert.equal(saveProgress(progress), true);
  assert.deepEqual(loadProgress(), progress);
  Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('blocked'); } });
  assert.equal(saveProgress(progress), false);
  assert.deepEqual(loadProgress().records, []);
});

test('a long bass note is graded separately from the right hand', () => {
  const run = rhythmAttempt(score(17));
  run.press('C3', 0);
  run.press('C4', 0);
  run.release('C4', 1);
  run.press('D4', 1);
  run.release('D4', 2);
  run.release('C3', 4);
  assert.equal(run.result().length, 3);
});

test('full score needs a clean take and extra presses lower the result', () => {
  const perfect = { timing: 8, length: 8, total: 8, extra: 0 };
  assert.equal(points(perfect), 100);
  assert.equal(points({ ...perfect, length: 0 }), 50);
  assert.equal(points({ ...perfect, extra: 2 }), 80);
  assert.equal(points({ timing: 120, length: 119, total: 120, extra: 0 }), 99);
});

test('records retain a personal best beyond the latest 20 and load older saves', () => {
  const record = readHistory({ position: 1 });
  addScore(record, 96, 60);
  addScore(record, 96, 90);
  for (let i = 0; i < 22; i++) addScore(record, i, 120);
  const saved = readHistory(JSON.parse(JSON.stringify(record)));
  assert.equal(saved.attempts, 24);
  assert.equal(saved.history.length, 20);
  assert.equal(saved.history[0].score, 2);
  assert.equal(saved.best.score, 96);
  assert.equal(saved.best.bpm, 90);
  assert.equal(readHistory({ history: [null, { score: 110 }] }).history.length, 0);
});

test('expression requires the indicated dynamic and pedal at the time of attack', () => {
  const notes = score(27);
  const run = rhythmAttempt(notes);
  for (const note of notes) {
    run.press(note.sound, note.beat, { dynamic: 'p', pedal: true });
    run.release(note.sound, note.beat + 1);
  }
  assert.equal(run.result().expression, 4);
  assert.equal(points(run.result()), 83);
});

test('extra input belongs to the correct 6/8 page', () => {
  const run = rhythmAttempt(score(24));
  const before = run.result().errors[1];
  run.press('C5', 6.5);
  assert.equal(run.result().errors[1], before + 1);
});
