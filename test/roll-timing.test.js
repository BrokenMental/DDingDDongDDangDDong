import test from 'node:test';
import assert from 'node:assert/strict';
import { copyPhrase, editedTake, pastePhrase, rollTime } from '../src/roll-timing.js';
import { trackTiming } from '../src/quantize.js';

test('dragging snaps to the edit grid or milliseconds and stops at zero', () => {
  assert.equal(rollTime(0.23, 0.125), 0.25);
  assert.equal(rollTime(0.2397, 0), 0.24);
  assert.equal(rollTime(-0.3, 0.125), 0);
});

test('copy keeps chord onsets, note lengths and off-grid timing even after source edits', () => {
  const notes = [
    { instrument: 'grand', sound: 'G4', start: 1.33, duration: 0.1 },
    { instrument: 'grand', sound: 'C4', start: 1, duration: 0.75 },
    { instrument: 'grand', sound: 'E4', start: 1, duration: 0.25 },
  ];
  const phrase = copyPhrase(notes);
  assert.equal(phrase.end, 1.75);
  notes[1].sound = 'D4';
  const first = pastePhrase(phrase, 3);
  assert.deepEqual(first.notes.map(e => e.start), [3.33, 3, 3]);
  assert.deepEqual(first.notes.map(e => e.duration), [0.1, 0.75, 0.25]);
  assert.equal(first.notes[1].sound, 'C4');
  first.notes[1].sound = 'F4';
  const second = pastePhrase(phrase, first.end);
  assert.equal(second.notes[1].sound, 'C4');
  assert.equal(second.end, 4.5);
  assert.equal(editedTake({ duration: 2 }, second.notes).duration, 4.5);
});

test('invalid paste targets are rejected and zero is a valid start', () => {
  const clip = copyPhrase([{ sound: 'kick', instrument: 'drums', start: 2, duration: 0.12 }]);
  for (const time of [-1, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(pastePhrase(clip, time), null);
  }
  assert.deepEqual(pastePhrase(clip, 0).notes, [{ sound: 'kick', instrument: 'drums', start: 0, duration: 0.12 }]);
});

test('editing keeps the track boundary, extends it for long notes and clears an empty take', () => {
  const track = { duration: 2 };
  assert.equal(editedTake(track, [{ start: 0, duration: 1 }]).duration, 2);
  assert.equal(editedTake(track, [{ start: 1, duration: 2 }]).duration, 3);
  assert.equal(editedTake(track, []).duration, 0);
});

test('sorting mixed parts keeps chords stable and does not change the working copy', () => {
  const notes = [
    { instrument: 'drums', sound: 'kick', start: 0.5, duration: 0.1 },
    { instrument: 'grand', sound: 'C4', start: 0.1, duration: 0.2 },
    { instrument: 'grand', sound: 'G4', start: 0.1, duration: 0.2 },
  ];
  const track = { duration: 1, offset: 0.2, quantize: { division: 8, strength: 100 } };
  const edit = editedTake(track, notes);
  assert.deepEqual(edit.events.map(note => note.sound), ['C4', 'G4', 'kick']);
  assert.deepEqual(notes.map(note => note.sound), ['kick', 'C4', 'G4']);
  const clip = trackTiming({ ...track, ...edit }, 120);
  assert.deepEqual(clip.events.map(note => note.start), [0.25, 0.25, 0.75]);
  assert.equal(edit.events[0].start, 0.1);
});
