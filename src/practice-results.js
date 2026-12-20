// All times are in quarter-note beats on the same audio clock.
export function rhythmAttempt(notes) {
  const pending = new Map();
  const expected = notes.flatMap(note => note.tones.map(({ sound }) => ({
    sound, note, start: null, lengthOK: false,
  })));
  const faults = {};
  const miss = page => { faults[page] = (faults[page] ?? 0) + 1; };
  const end = notes.at(-1).beat + notes.at(-1).beats;
  let extra = 0;

  return {
    end,
    press(sound, time) {
      if (time < -0.22 || time >= end) return;
      const hit = expected.find(e => e.sound === sound && e.start === null && Math.abs(time - e.note.beat) <= 0.22);
      if (!hit) {
        extra++;
        miss(notes[0].page + Math.max(0, Math.floor(time / 8)));
        return;
      }
      const separate = expected.some(other => other.note === hit.note &&
        other.start !== null && !pending.has(other.sound));
      if (separate) {
        extra++;
        miss(hit.note.page);
        return;
      }
      hit.start = time;
      pending.set(sound, hit);
    },
    release(sound, time) {
      const hit = pending.get(sound);
      if (!hit) return;
      pending.delete(sound);
      const duration = time - hit.start;
      hit.lengthOK = Math.abs(duration - hit.note.beats) <= Math.min(0.35, hit.note.beats * 0.3);
    },
    result() {
      const errors = { ...faults };
      let timing = 0;
      let length = 0;
      for (const hit of expected) {
        if (hit.start !== null) timing++;
        if (hit.lengthOK) length++;
        else errors[hit.note.page] = (errors[hit.note.page] ?? 0) + 1;
      }
      return { timing, length, total: expected.length, extra, errors };
    },
  };
}

const key = 'dding-reading-v1';

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.records) && Number.isInteger(saved.index)) return saved;
  } catch { /* Practice also works in browsers that block storage. */ }
  return { index: 0, records: [] };
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(key, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
