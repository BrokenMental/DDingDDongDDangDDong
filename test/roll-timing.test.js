import test from 'node:test';
import assert from 'node:assert/strict';
import { editedTake, rollTime } from '../src/roll-timing.js';
import { trackTiming } from '../src/quantize.js';

test('dragging snaps to the edit grid or milliseconds and stops at zero', () => {
  assert.equal(rollTime(0.23, 0.125), 0.25);
  assert.equal(rollTime(0.2397, 0), 0.24);
  assert.equal(rollTime(-0.3, 0.125), 0);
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
