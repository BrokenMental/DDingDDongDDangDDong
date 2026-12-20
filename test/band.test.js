import test from 'node:test';
import assert from 'node:assert/strict';
import { bandLessons, ensembleClip, tunings } from '../src/band.js';
import { pitchName } from '../src/guitar-controls.js';
import { demonstration, practiceRange, scorePages } from '../src/lessons.js';
import { points, rhythmAttempt } from '../src/practice-results.js';
import { scoreMarkup } from '../src/score.js';

const parts = ['acoustic', 'bass-guitar', 'drums', 'synth'];
test('each instrument has four exercises leading to the same 16-bar finale', () => {
  for (const instrument of parts) {
    const lessons = bandLessons.filter(l => l.instrument === instrument);
    assert.equal(lessons.length, 5);
    assert.equal(lessons[4].bars, 16);
    assert.ok(lessons[4].finale);
    for (const lesson of lessons) {
      const pages = scorePages(lesson.timeline);
      assert.equal(pages.length * 2, lesson.bars);
      const notes = practiceRange(pages, -1);
      const grade = rhythmAttempt(notes);
      for (const page of pages) {
        for (const split of [true, false]) {
          const svg = scoreMarkup(page, true, split, lesson);
          assert.doesNotMatch(svg, /undefined|NaN/);
          assert.equal(svg.split('data-attack=').length - 1, page.length);
        }
      }
      for (const n of notes) {
        assert.equal(new Set(n.tones.map(t => t.sound)).size, n.tones.length);
        for (const [i, t] of n.tones.entries()) {
          if (tunings.has(instrument)) {
            assert.equal(t.pitch, pitchName(tunings.get(instrument)[t.string] + t.fret));
            assert.ok(t.fret >= 0 && t.fret <= 5);
          }
          grade.press(t.sound, n.beat + (n.stroke ? i * 0.036 : 0));
        }
        for (const t of n.tones) grade.release(t.sound, n.beat + n.beats);
      }
      assert.equal(points(grade.result()), 100, lesson.title);
      const clip = demonstration(notes, 120);
      assert.equal(clip.duration, lesson.bars * 2);
      for (const event of clip.tracks[0].events) {
        assert.equal(event.instrument, instrument);
        assert.ok(event.start + event.duration <= clip.duration + 1e-8);
        assert.doesNotMatch(event.sound, /\//);
      }
    }
  }
});

test('each selected pair has matching three-part accompaniment without the player', () => {
  for (const instrument of parts) {
    for (let page = -1; page < 8; page++) {
      const clip = ensembleClip(instrument, page, 90, true);
      assert.equal(clip.duration, (page < 0 ? 64 : 8) * 60 / 90);
      assert.deepEqual(clip.tracks.map(t => t.events[0].instrument), parts.filter(p => p !== instrument));
      assert.ok(clip.tracks.every(t => t.events[0].start === 0));
      assert.equal(ensembleClip(instrument, page, 90, false).tracks.length, 4);
    }
  }
});

test('a reversed sweep and incorrect fret do not complete a downstroke', () => {
  const notes = practiceRange(scorePages(bandLessons[2].timeline), -1);
  const grade = rhythmAttempt(notes);
  for (const t of [...notes[0].tones].reverse()) grade.press(t.sound, 0);
  grade.press('1/3', 0.12);
  assert.equal(grade.result().timing, 1);
  assert.ok(grade.result().extra > 0);
});

test('drums grade attacks without waiting for releases', () => {
  const notes = practiceRange(scorePages(bandLessons[12].timeline), -1);
  const grade = rhythmAttempt(notes);
  for (const note of notes) {
    for (const t of note.tones) grade.press(t.sound, note.beat);
  }
  assert.equal(points(grade.result()), 100);
});
