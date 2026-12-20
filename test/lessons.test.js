import test from 'node:test';
import assert from 'node:assert/strict';
import { lessons, phrase, meterInfo, demonstration, scorePages, practiceRange } from '../src/lessons.js';

test('lessons progress from two bars to independent voices and key signatures', () => {
  assert.deepEqual(lessons.map(lesson => scorePages(phrase(lesson)).length * 2),
    [2, 2, 2, 2, 2, 2, 2, 4, 4, 8, 8, 16, 12, 8, 2, 4, 12, 4, 2, 4, 4, 8, 8, 4, 4, 2, 2, 2, 8, 4]);
  assert.deepEqual(lessons[11].notes, [...lessons[9].notes, ...lessons[10].notes]);
  for (const lesson of lessons) {
    const notes = phrase(lesson);
    const { bar, pageLength } = meterInfo(lesson.meter);
    let total = 0;
    for (const note of notes) {
      if (note.sound === null) {
        assert.equal(note.beats, 1);
        assert.equal(note.name, '쉼');
      } else {
        assert.match(note.sound, /^([A-G]3|[A-G]#?4|C5)$/);
        assert.ok(note.name);
      }
      assert.ok(Math.abs(note.beat - total) < 1e-9);
      assert.ok([0.5, 1, 1.5, 2, 3, 4].includes(note.beats) || Math.abs(note.beats - 1/3) < 1e-9);
      assert.ok(note.tie || note.beat % bar + note.beats <= bar);
      total += note.beats;
    }
    assert.equal(Math.round(total) % pageLength, 0);
  }
});

test('playback observes rests, including the end of a selected pair of bars', () => {
  for (const bpm of [60, 90, 120]) {
    for (const lesson of lessons) {
      const { pulse, clicks } = meterInfo(lesson.meter);
      const pages = scorePages(phrase(lesson));
      for (let index = -1; index < pages.length; index++) {
        const notes = practiceRange(pages, index);
        const clip = demonstration(notes, bpm);
        const sounded = notes.filter(note => note.sound);
        const bars = index === -1 ? pages.length * 2 : 2;
        assert.equal(notes[0].beat, 0);
        assert.equal(notes[0].page, Math.max(0, index));
        assert.equal(notes.at(-1).count, sounded.length);
        const tones = sounded.flatMap(n => n.tones.map(t => ({ ...n, ...t })));
        assert.ok(Math.abs(clip.duration - bars * clicks * 60 / bpm) < 1e-9);
        assert.deepEqual(clip.tracks[0].events.map(e => e.sound), tones.map(n => n.sound));
        clip.tracks[0].events.forEach((event, i) => {
          assert.equal(event.instrument, 'grand');
          assert.ok(Math.abs(event.start - tones[i].beat * 60 / bpm / pulse) < 1e-9);
          const n = tones[i];
          const duration = n.pedal ? 4 - n.beat % 4 : n.beats + (n.slur || n.legato ? 0.05 : 0);
          assert.ok(Math.abs(event.duration - duration * 60 / bpm / pulse) < 1e-9);
        });
      }
    }
  }
});

test('the finale uses both octaves, eighth notes and rests in eight pages', () => {
  const pages = scorePages(phrase(lessons[11]));
  const score = practiceRange(pages, -1);
  assert.equal(score.at(-1).count, 60);
  assert.deepEqual(score.filter(note => note.beat % 8 === 0).map(n => n.page), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.ok(score.some(note => note.sound === 'G3'));
  assert.ok(score.some(note => note.sound === 'C5'));
  assert.ok(score.some(note => note.beats === 0.5));
  assert.ok(score.some(note => note.sound === null));
  const segment = practiceRange(pages, 1);
  assert.equal(segment.at(-1).sound, null);
  assert.equal(demonstration(segment, 120).duration, 4);
  assert.equal(pages[1][0].beat, 8);
});

test('accidentals carry through the measure and key signatures choose black keys', () => {
  assert.deepEqual(phrase(lessons[18]).map(n => n.sound),
    ['F#4', 'F#4', 'F4', 'G4', 'A#4', 'A#4', 'B4', 'C5']);
  assert.equal(phrase(lessons[19]).filter(n => n.sound === 'F#4').length, 2);
  assert.equal(phrase(lessons[20]).filter(n => n.name === '시♭').length, 3);
  assert.deepEqual(phrase(lessons[22]).slice(-4).map(n => n.sound), ['F#4', 'F#4', 'G4', 'G3']);
});

test('each hand fills every measure and can sustain across attacks in either direction', () => {
  for (const lesson of lessons.filter(l => l.grandStaff)) {
    const timeline = phrase(lesson);
    const ends = [0, 0];
    for (const note of timeline) {
      assert.equal(new Set(note.tones.map(t => t.sound)).size, note.tones.length);
      for (const tone of note.tones) {
        const hand = Number(tone.bass);
        assert.equal(ends[hand], note.beat);
        assert.ok(note.beat % meterInfo(lesson.meter).bar + tone.beats <= meterInfo(lesson.meter).bar);
        ends[hand] += tone.beats;
      }
    }
    assert.equal(ends[0], ends[1]);
  }
  const notes = phrase(lessons[17]);
  assert.deepEqual(notes[0].tones.map(t => t.beats), [1, 4]);
  assert.deepEqual(notes.find(n => n.beat === 8).tones.map(t => t.beats), [4, 1]);
});

test('three quarter and compound duple meters share notation length but have different pulses', () => {
  const waltz = phrase(lessons[23]);
  const compound = phrase(lessons[24]);
  assert.equal(demonstration(waltz, 60).duration, 12);
  assert.equal(demonstration(compound, 60).duration, 8);
  assert.equal(practiceRange(scorePages(compound), 1)[0].page, 1);
  assert.deepEqual(meterInfo('6/8'), { bar: 3, pulse: 1.5, clicks: 2, pageLength: 6 });
});

test('ties sustain one attack, slurs overlap and triplets take up exactly one beat', () => {
  const clip = demonstration(phrase(lessons[25]), 60);
  const events = clip.tracks[0].events;
  assert.equal(events.length, 7);
  assert.equal(events[3].duration, 2);
  assert.ok(events[1].start + events[1].duration > events[2].start);
  assert.equal(phrase(lessons[26])[3].beat, 1);
  assert.equal(demonstration(phrase(lessons[26]), 60).duration, 8);
});

test('expression demonstration changes attack velocity and sustains only the first bar', () => {
  const events = demonstration(phrase(lessons[27]), 60).tracks[0].events;
  assert.deepEqual(events.map(n => n.duration), [4, 3, 2, 1, 1, 1, 1, 1]);
  assert.ok(events[0].velocity < events[4].velocity);
});
