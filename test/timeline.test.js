import test from 'node:test';
import assert from 'node:assert/strict';
import { snapTime, zoomView } from '../src/timeline.js';

test('zoom preserves the time under the pointer and clamps to the song', () => {
  const view = zoomView({ scale: 1, left: 0 }, 4, 0.75);
  assert.equal(view.left + 0.75 / view.scale, 0.75);
  assert.deepEqual(zoomView(view, 0.5, 0.25), { scale: 1, left: 0 });
  assert.deepEqual(zoomView({ scale: 2, left: 0.5 }, 32, 1), { scale: 16, left: 15 / 16 });
  assert.deepEqual(zoomView({ scale: 4, left: 0 }, 2, 1), { scale: 2, left: 0 });
});

test('drag snapping uses song tempo and keeps free movement at millisecond precision', () => {
  assert.equal(snapTime(-1, 120, 0), 0);
  assert.equal(snapTime(0.8746, 120, 0), 0.875);
  assert.equal(snapTime(0.76, 120, 4), 1);
  assert.equal(snapTime(0.76, 120, 8), 0.75);
  assert.equal(snapTime(0.88, 120, 16), 0.875);
  assert.equal(snapTime(0.71, 90, 4), 60 / 90);
});
