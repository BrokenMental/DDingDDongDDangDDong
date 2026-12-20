import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, phrase, demonstration } from '../src/lessons.js';

test('each exercise contains two complete 4/4 bars on the displayed octave', () => {
  for (const lesson of lessons) {
    const notes = phrase(lesson);
    let total = 0;
    for (const note of notes) {
      assert.match(note.sound, /^([A-G]4|C5)$/);
      assert.ok(note.name);
      assert.equal(note.beat, total);
      assert.ok([1, 2, 4].includes(note.beats));
      assert.ok(note.beat % 4 + note.beats <= 4);
      total += note.beats;
    }
    assert.equal(total, 8);
  }
});

test('staff and demonstration agree at all practice speeds', () => {
  for (const bpm of [60, 90, 120]) {
    for (const lesson of lessons) {
      const notes = phrase(lesson);
      const clip = demonstration(notes, bpm);
      assert.ok(Math.abs(clip.duration - 480 / bpm) < 1e-9);
      assert.deepEqual(clip.tracks[0].events.map(e => e.sound), notes.map(n => n.sound));
      clip.tracks[0].events.forEach((event, i) => {
        assert.equal(event.instrument, 'grand');
        assert.ok(Math.abs(event.start - notes[i].beat * 60 / bpm) < 1e-9);
        assert.ok(Math.abs(event.duration - notes[i].beats * 60 / bpm) < 1e-9);
      });
    }
  }
});
