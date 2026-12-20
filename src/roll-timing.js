export function rollTime(seconds, step) {
  return Math.max(0, step ? Math.round(seconds / step) * step : Math.round(seconds * 1000) / 1000);
}

// Only the first onset moves to the target. The other notes keep their spacing.
export function copyPhrase(notes) {
  const origin = notes.reduce((first, note) => Math.min(first, note.start), Infinity);
  const end = notes.reduce((last, note) => Math.max(last, note.start + note.duration), 0);
  return {
    end,
    notes: notes.map(note => ({ ...note, start: note.start - origin })),
  };
}

export function pastePhrase(phrase, position) {
  if (!Number.isFinite(position) || position < 0) return null;
  const notes = phrase.notes.map(note => ({ ...note, start: position + note.start }));
  const end = notes.reduce((last, note) => Math.max(last, note.start + note.duration), position);
  if (!Number.isSafeInteger(Math.round(end * 1000)) || end <= position) return null;
  return { notes, end };
}

export function editedTake(track, events) {
  const sorted = [...events].sort((a, b) => a.start - b.start);
  // Keep the recorded loop boundary unless a note extends it or the take is cleared.
  const duration = sorted.reduce((end, event) => Math.max(end, event.start + event.duration),
    sorted.length ? track.duration : 0);
  return { events: sorted, duration };
}
