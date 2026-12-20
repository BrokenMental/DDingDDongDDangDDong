import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceArrangement } from '../src/playback-range.js';
import { trackTiming } from '../src/quantize.js';

test('clips overlapping chords and keeps the live mixer without changing events', () => {
  const track = { offset: 1, duration: 4, events: [
    { start: 0, duration: 1 },
    { start: 0.5, duration: 3 },
    { start: 1, duration: 0.5 },
    { start: 1.5, duration: 1 },
    { start: 2, duration: 1 },
  ] };
  const original = structuredClone(track);
  const range = sliceArrangement({ tracks: [trackTiming(track, 120)] }, 2, 3);
  assert.equal(range.duration, 1);
  assert.equal(range.tracks[0].track, track);
  assert.equal(range.tracks[0].offset, 0);
  assert.deepEqual(range.tracks[0].events, [
    { start: 0, duration: 1 },
    { start: 0, duration: 0.5 },
    { start: 0.5, duration: 0.5 },
  ]);
  assert.deepEqual(track, original);
});

test('uses corrected onsets and preserves leading and trailing silence', () => {
  const track = { offset: 0.1, duration: 2, quantize: { division: 4, strength: 100 },
    events: [{ start: 0.33, duration: 0.125 }] };
  const project = { tracks: [trackTiming(track, 120)] };
  assert.deepEqual(sliceArrangement(project, 0, 0.5).tracks, []);
  const range = sliceArrangement(project, 0.25, 1);
  assert.equal(range.duration, 0.75);
  assert.deepEqual(range.tracks[0].events, [{ start: 0.25, duration: 0.125 }]);
});

test('drum hits before start and exactly at end do not repeat', () => {
  const events = [0, 0.1, 0.2].map(start => ({ instrument: 'drums', start, duration: 1 }));
  const range = sliceArrangement({ tracks: [{ events, offset: 0.1 }] }, 0.2, 0.3);
  assert.equal(range.tracks[0].events.length, 1);
  assert.equal(range.tracks[0].events[0].start, 0);
});
