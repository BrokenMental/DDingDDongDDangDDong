import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary, parseProject, projectFile, uniqueTitle, validSong } from '../src/projects.js';

const catalog = new Map([['grand', new Set(['C4'])], ['drums', new Set(['kick'])]]);
const validate = song => validSong(song, catalog, (_, value) => value?.room === 'hall');

function sample(title = '별빛') {
  return {
    title, voice: 'grand', loop: true,
    tempo: { bpm: 90, reference: 120, count: true, click: false },
    resonance: { grand: { room: 'hall', release: 1.8 }, drums: { room: 'hall', release: 0 } },
    tracks: [{
      id: 1, name: '반주', instrument: 'grand', duration: 2, offset: 0.5, muted: false,
      volume: 70, pan: -15, quantize: { division: 8, strength: 60 },
      events: [{ instrument: 'grand', sound: 'C4', start: 0.15, duration: 1.1 }],
    }],
  };
}

function memory() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

test('project format round-trips notes, mix, tempo, quantize and repetition', () => {
  const song = sample();
  song.tracks.push({
    id: 2, name: '킥', instrument: 'drums', duration: 1, offset: 0, muted: true, volume: 50, pan: 0,
    repeat: { instrument: 'drums', sound: 'kick', interval: 0.5, count: 2 },
    events: [0, 0.5].map(start => ({ instrument: 'drums', sound: 'kick', start, duration: 0.25 })),
  });
  assert.deepEqual(parseProject(projectFile(song), validate), song);
  song.tracks[1].repeat.count = 99;
  assert.throws(() => parseProject(projectFile(song), validate));
});

test('reject invalid file types, unsupported versions and malformed projects', () => {
  for (const text of ['not JSON', '{}', JSON.stringify(sample()), projectFile(sample()).replace('"version":1', '"version":2')]) {
    assert.throws(() => parseProject(text, validate));
  }
  for (const change of [
    song => { song.title = ' '; },
    song => { song.tempo.bpm = 0; },
    song => { song.tracks[0].events[0].sound = 'unknown'; },
    song => { song.tracks[0].events[0].start = -1; },
    song => { song.tracks[0].volume = 151; },
    song => { song.tracks.push(song.tracks[0]); },
    song => { song.resonance = {}; },
  ]) {
    const song = sample();
    change(song);
    assert.throws(() => parseProject(projectFile(song), validate));
  }
});

test('preserve first song and restore active song without colliding names', () => {
  const storage = memory();
  const first = sample();
  const library = openLibrary(storage, first, validate);
  const second = sample(uniqueTitle(library.songs, first.title));
  assert.equal(second.title, '별빛 (2)');
  library.commit([first, second], 1);
  const reopened = openLibrary(storage, sample('unused'), validate);
  assert.deepEqual(reopened.current, second);
  assert.deepEqual(reopened.songs[0], first);
  assert.equal(uniqueTitle(reopened.songs, '별빛'), '별빛 (3)');
  const title = '곡'.repeat(60);
  assert.equal(uniqueTitle([{ title }], title).length, 60);
});

test('quota errors and stale tabs cannot replace a saved library', () => {
  const storage = memory();
  const first = sample();
  const tab = openLibrary(storage, first, validate);
  const stale = openLibrary(storage, first, validate);
  tab.commit([first], 0);
  assert.throws(() => stale.commit([sample('stale')], 0));
  storage.setItem = () => { throw new Error('full'); };
  assert.throws(() => tab.commit([first, sample('new')], 1));
  assert.equal(tab.active, 0);
  assert.equal(tab.songs.length, 1);
  assert.deepEqual(openLibrary(storage, first, validate).current, first);
});

test('unreadable data remains untouched', () => {
  let writes = 0;
  const storage = { getItem: () => '{', setItem: () => writes++ };
  const library = openLibrary(storage, sample(), validate);
  assert.equal(library.blocked, true);
  assert.throws(() => library.commit([sample()], 0));
  assert.equal(writes, 0);
});
