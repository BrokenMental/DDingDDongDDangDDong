// All times are in quarter-note beats on the same audio clock.
export function rhythmAttempt(notes) {
  const pending = new Map();
  const expected = notes.flatMap(note => note.tones.map(({ sound, beats, dynamic, pedal }) => ({
    sound, beats, dynamic, pedal, note, start: null, lengthOK: false,
  })));
  const marks = new Map();
  const mark = (note, reason) => {
    if (!marks.has(note.beat)) marks.set(note.beat, new Set());
    marks.get(note.beat).add(reason);
  };
  const faults = {};
  const miss = page => { faults[page] = (faults[page] ?? 0) + 1; };
  const end = notes.at(-1).beat + notes.at(-1).beats;
  let extra = 0;

  return {
    end, marks,
    press(sound, time, expression) {
      if (time < -0.22 || time >= end) return;
      const hit = expected.find(e => e.sound === sound && e.start === null &&
        Math.abs(time - e.note.beat) <= Math.min(0.22, e.beats * 0.48));
      if (!hit) {
        const nearest = notes.reduce((a, b) => Math.abs(time - a.beat) <= Math.abs(time - b.beat) ? a : b);
        const correctPitch = nearest.tones.some(t => t.sound === sound);
        mark(nearest, correctPitch ? '박' : '음');
        extra++;
        miss(notes[0].page + Math.max(0, Math.floor(time / notes[0].pageLength)));
        return;
      }
      const previous = hit.note.stroke && hit.note.tones[hit.note.tones.findIndex(t => t.sound === sound) - 1];
      const separate = !hit.note.attackOnly && expected.some(other => other.note === hit.note &&
        other.start !== null && !pending.has(other.sound));
      if (separate || (previous && expected.some(other => other.note === hit.note &&
          other.sound === previous.sound && other.start === null))) {
        mark(hit.note, '박');
        extra++;
        miss(hit.note.page);
        return;
      }
      if (hit.dynamic) hit.expressive = hit.dynamic === expression?.dynamic && hit.pedal === expression?.pedal;
      hit.start = time;
      if (hit.note.attackOnly) hit.lengthOK = true;
      else pending.set(sound, hit);
    },
    release(sound, time) {
      const hit = pending.get(sound);
      if (!hit) return;
      pending.delete(sound);
      const duration = time - hit.start;
      hit.lengthOK = Math.abs(duration - hit.beats) <= Math.min(0.35, hit.beats * 0.3);
    },
    result() {
      const errors = { ...faults };
      let timing = 0;
      let length = 0;
      for (const hit of expected) {
        if (hit.start === null) mark(hit.note, '박');
        else if (!hit.lengthOK) mark(hit.note, '길');
        if (hit.dynamic && !hit.expressive) mark(hit.note, '표');
        if (hit.start !== null) timing++;
        if (hit.lengthOK) length++;
        else errors[hit.note.page] = (errors[hit.note.page] ?? 0) + 1;
      }
      const result = { timing, length, total: expected.length, extra, errors };
      if (expected.some(e => e.dynamic)) {
        result.expression = expected.filter(e => e.expressive).length;
        for (const hit of expected) if (!hit.expressive) errors[hit.note.page] = (errors[hit.note.page] ?? 0) + 1;
      }
      return result;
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

export function points({ timing, length, total, extra, expression }) {
  const raw = (timing + length + (expression ?? 0)) * 100 / ((expression === undefined ? 2 : 3) * (total + extra));
  return timing === total && length === total && (expression === undefined || expression === total) && !extra ? 100 : Math.min(99, Math.round(raw));
}

const validScore = entry => Number.isInteger(entry?.score) && entry.score >= 0 && entry.score <= 100 &&
  [60, 90, 120].includes(entry.bpm) && Number.isSafeInteger(entry.at) && entry.at > 0 && entry.at <= 8640000000000000;

export function readHistory(saved) {
  const history = Array.isArray(saved?.history) ? saved.history.filter(validScore).slice(-20) : [];
  const best = validScore(saved?.best) ? saved.best : undefined;
  return { history, best, attempts: Number.isSafeInteger(saved?.attempts) && saved.attempts >= history.length ?
    saved.attempts : history.length };
}

export function addScore(record, score, bpm) {
  const entry = { score, bpm, at: Date.now() };
  record.attempts++;
  record.history = [...record.history.slice(-19), entry];
  if (!record.best || score > record.best.score || (score === record.best.score && bpm > record.best.bpm)) {
    record.best = entry;
  }
}
