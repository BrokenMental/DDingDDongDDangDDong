import { validQuantize } from './quantize.js';

const format = 'DDingDDongDDangDDong';
const validTime = value => Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 1000));
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const bpm = value => integer(value, 40, 240);
const validTitle = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 60;

export function projectFile(song) {
  return JSON.stringify({ format, version: 1, song });
}

export function uniqueTitle(songs, proposed) {
  const used = new Set(songs.map(song => song.title));
  const base = proposed.trim().slice(0, 60) || '새 곡';
  let title = base;
  for (let i = 2; used.has(title); i++) {
    const suffix = ' (' + i + ')';
    title = base.slice(0, 60 - suffix.length).trimEnd() + suffix;
  }
  return title;
}

export function validSong(song, catalog, validSettings) {
  if (!validTitle(song?.title) || !Array.isArray(song.tracks)) return false;
  const { tempo, resonance, voice, loop } = song;
  if (!bpm(tempo?.bpm) || !(tempo.reference === null || bpm(tempo.reference)) ||
      typeof tempo.click !== 'boolean' || typeof tempo.count !== 'boolean' ||
      typeof loop !== 'boolean' || (voice !== '' && (!catalog.has(voice) || voice === 'drums'))) return false;
  for (const name of catalog.keys()) {
    if (!validSettings(name, resonance?.[name]) || (name === 'drums' && resonance[name].release !== 0)) return false;
  }

  const ids = new Set();
  const validSound = note => catalog.get(note?.instrument)?.has(note.sound);
  return song.tracks.every(track => {
    if (!integer(track?.id, 0, Number.MAX_SAFE_INTEGER - 1) || ids.has(track.id) ||
        !validTitle(track.name) || !catalog.has(track.instrument) || typeof track.muted !== 'boolean' ||
        !validTime(track.offset) || !validTime(track.duration) ||
        !integer(track.volume, 0, 150) || !integer(track.pan, -100, 100) ||
        (track.quantize !== undefined && !validQuantize(track.quantize)) ||
        !Array.isArray(track.events)) return false;
    ids.add(track.id);
    const repeat = track.repeat;
    if (repeat !== undefined && (!validSound(repeat) || repeat.instrument !== track.instrument ||
        !integer(repeat.count, 1, 512) || repeat.count !== track.events.length ||
        !validTime(repeat.interval) || repeat.interval < 0.05 || track.quantize)) return false;
    return track.events.every(note => validSound(note) && validTime(note.start) &&
      validTime(note.duration) && note.duration > 0 && note.start + note.duration <= track.duration + 1e-6);
  });
}

export function parseProject(text, validate) {
  const data = JSON.parse(text);
  if (data?.format !== format || data.version !== 1 || !validate(data.song)) {
    throw new Error('Invalid project');
  }
  return data.song;
}

export function openLibrary(storage, initial, validate) {
  const key = 'dding-songs-v1';
  let previous = null;
  let library = { active: 0, songs: [initial] };
  let blocked = false;
  try {
    previous = storage.getItem(key);
    if (previous !== null) {
      const data = JSON.parse(previous);
      if (!Array.isArray(data.songs) || !integer(data.active, 0, data.songs.length - 1) ||
          !data.songs.every(validate) || new Set(data.songs.map(song => song.title)).size !== data.songs.length) {
        throw new Error('Invalid library');
      }
      library = data;
    }
  } catch {
    blocked = true;
  }

  return {
    get songs() { return library.songs; },
    get active() { return library.active; },
    get current() { return library.songs[library.active]; },
    get blocked() { return blocked; },
    commit(songs, active) {
      // Publish the new selection and its contents together, only after storage succeeds.
      if (blocked || storage.getItem(key) !== previous) throw new Error('Library changed');
      if (!songs[active] || !songs.every(validate)) throw new Error('Invalid song');
      const next = { songs, active };
      const text = JSON.stringify(next);
      storage.setItem(key, text);
      library = next;
      previous = text;
    },
  };
}
