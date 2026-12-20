import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrackHistory } from '../src/track-history.js';

const save = () => true;

test('restore moves, note edits and deletion without sharing live objects', () => {
  const tracks = [{ id: 1, offset: 0, events: [{ sound: 'C4' }] }];
  const history = createTrackHistory(tracks);
  tracks[0].offset = 2;
  history.record(tracks);
  tracks[0].events[0].sound = 'D4';
  history.record(tracks);
  history.record([]);
  const restored = history.undo(save);
  assert.deepEqual(restored, tracks);
  restored[0].events.length = 0;
  assert.equal(history.undo(save)[0].events[0].sound, 'C4');
  assert.equal(history.undo(save)[0].offset, 0);
  assert.equal(history.canUndo, false);
  assert.equal(history.redo(save)[0].offset, 2);
  assert.equal(history.redo(save)[0].events[0].sound, 'D4');
  assert.deepEqual(history.redo(save), []);
  assert.equal(history.canRedo, false);
});

test('failed saves and no-ops preserve redo, a new edit clears it', () => {
  const history = createTrackHistory([]);
  history.record([{ id: 1 }]);
  assert.equal(history.undo(() => false), undefined);
  assert.deepEqual(history.undo(save), []);
  history.record([]);
  history.redo(() => false);
  assert.equal(history.canRedo, true);
  history.record([{ id: 2 }]);
  assert.equal(history.canRedo, false);
  assert.deepEqual(history.undo(save), []);
});

test('trim oldest edits by count and size while retaining one undo', () => {
  for (const [limit, budget, expected] of [[2, 100, 2], [50, 1, 1]]) {
    const history = createTrackHistory([], limit, budget);
    for (let i = 1; i <= 4; i++) history.record([i]);
    for (let i = 1; i <= expected; i++) assert.deepEqual(history.undo(save), [4 - i]);
    assert.equal(history.canUndo, false);
  }
});
