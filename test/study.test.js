import test from 'node:test';
import assert from 'node:assert/strict';
import { studies, classics, handPart, createDiary } from '../src/study.js';
import { demonstration, phrase, practiceRange, scorePages } from '../src/lessons.js';
import { rhythmAttempt } from '../src/practice-results.js';

const range = lesson => practiceRange(scorePages(phrase(lesson)), -1);

test('classical catalog references six complete exercises and preserves the first 30 lessons', () => {
  assert.equal(new Set(classics.map(row => row[0])).size, 6);
  assert.equal(studies[29].title, '베토벤 · 엘리제를 위하여');
  for (const [index] of classics) {
    const notes = range(studies[index]);
    assert.equal(demonstration(notes, 60).duration % 2, 0);
    for (const n of notes) {
      assert.equal(n.tones.length, new Set(n.tones.map(t => t.sound)).size);
    }
  }
});

test('hand filtering keeps attack indices, durations and silence in the backing part', () => {
  for (const lesson of studies.filter(l => l.grandStaff)) {
    const notes = range(lesson);
    const left = handPart(notes, 'left');
    const right = handPart(notes, 'right');
    assert.equal(demonstration(left, 90).duration, demonstration(right, 90).duration);
    for (const [i, n] of notes.entries()) {
      assert.equal(left[i].beat, n.beat);
      assert.equal(right[i].beat, n.beat);
      assert.ok(left[i].tones.every(t => t.bass));
      assert.ok(right[i].tones.every(t => !t.bass));
      assert.equal(left[i].tones.length + right[i].tones.length, n.tones.length);
    }
    const grade = rhythmAttempt(left);
    for (const note of left) {
      for (const tone of note.tones) grade.press(tone.sound, note.beat);
      for (const tone of note.tones) grade.release(tone.sound, note.beat + tone.beats);
    }
    assert.equal(grade.result().length, left.flatMap(n => n.tones).length);
    assert.equal(grade.marks.size, 0);
  }
});

test('wrong pitch, omitted attack and short release have different marks', () => {
  const grade = rhythmAttempt(range(studies[0]));
  grade.press('B4', 0);
  grade.press('D4', 1);
  grade.release('D4', 1.2);
  grade.result();
  assert.ok(grade.marks.get(0).has('음'));
  assert.ok(grade.marks.get(1).has('길'));
  assert.ok(grade.marks.get(2).has('박'));
});

test('daily diary excludes idle gaps, respects pause and splits local dates', () => {
  const diary = createDiary(() => null);
  const start = new Date(2040, 0, 3, 10);
  const at = seconds => new Date(start.getTime() + seconds * 1000);
  diary.update('press', null, start);
  diary.update('release', null, at(1));
  diary.update('press', null, at(20));
  diary.pause();
  diary.update('press', null, at(21));
  diary.update('score', 85, at(21));
  diary.update('score', 95, at(21));
  diary.update('complete', null, at(21));
  const rows = diary.week(at(86400));
  assert.equal(rows.length, 7);
  assert.deepEqual(rows.at(-2), { date: '2040-01-03', ms: 1000, presses: 3, completed: 1, attempts: 2, average: 90 });
  assert.equal(rows.at(-1).ms, 0);
});

test('practice crossing midnight is split between the two days and survives reload', () => {
  let value;
  const store = () => ({ getItem: () => value, setItem: (_, data) => { value = data; } });
  const diary = createDiary(store);
  diary.update('press', null, new Date(2040, 1, 1, 23, 59, 58));
  const end = new Date(2040, 1, 2, 0, 0, 1);
  diary.update('release', null, end);
  assert.deepEqual(createDiary(store).week(end).slice(-2).map(day => day.ms), [2000, 1000]);
});
