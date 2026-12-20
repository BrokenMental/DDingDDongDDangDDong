export function rollTime(seconds, step) {
  return Math.max(0, step ? Math.round(seconds / step) * step : Math.round(seconds * 1000) / 1000);
}

export function editedTake(track, events) {
  const sorted = [...events].sort((a, b) => a.start - b.start);
  // Keep the recorded loop boundary unless a note extends it or the take is cleared.
  const duration = sorted.reduce((end, event) => Math.max(end, event.start + event.duration),
    sorted.length ? track.duration : 0);
  return { events: sorted, duration };
}
