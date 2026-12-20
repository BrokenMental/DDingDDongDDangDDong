import test from 'node:test';
import assert from 'node:assert/strict';
import { trackTiming } from '../src/quantize.js';

function take(strength = 100, division = 8) {
  return {
    offset: 0.2, duration: 0.6, quantize: { division, strength },
    events: ['C4', 'E4', 'G4'].map((sound, i) => ({
      instrument: 'grand', sound, start: [0.01, 0.07, 0.48][i], duration: 0.12,
    })),
  };
}

test('snap on the song grid, preserve chords and extend the end for a delayed note', () => {
  const track = take();
  const original = structuredClone(track);
  const result = trackTiming(track, 120);
  assert.deepEqual(result.events.map(e => result.offset + e.start), [0.25, 0.25, 0.75]);
  assert.equal(result.duration, 0.87);
  assert.deepEqual(result.events.map(e => e.duration), [0.12, 0.12, 0.12]);
  assert.deepEqual(track, original);
  assert.equal(result.track, track);
});

test('strength interpolates from the original take without accumulating corrections', () => {
  const track = take(50);
  const first = trackTiming(track, 120);
  assert.ok(Math.abs(first.events[0].start - 0.23) < 1e-9);
  assert.deepEqual(trackTiming(track, 120), first);
  track.quantize.strength = 0;
  assert.equal(trackTiming(track, 120).events, track.events);
});

test('subdivisions follow tempo, including an onset before the track offset', () => {
  for (const [division, expected] of [[4, 0], [8, 0.25], [16, 0.25], [32, 0.1875]]) {
    assert.equal(trackTiming(take(100, division), 120).events[0].start, expected);
  }
  assert.equal(trackTiming(take(), 60).events[0].start, 0);
});

test('preserve trailing silence and bypass repeat patterns and missing or invalid settings', () => {
  const track = take();
  track.duration = 2;
  assert.equal(trackTiming(track, 120).duration, 2.2);
  for (const options of [{ repeat: {} }, { quantize: undefined }, { quantize: { division: 0, strength: 80 } },
    { quantize: { division: 8, strength: 101 } }]) {
    assert.equal(trackTiming({ ...track, ...options }, 120).events, track.events);
  }
});
