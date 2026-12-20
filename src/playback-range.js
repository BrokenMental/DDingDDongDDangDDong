// Work in song seconds after quantization, before applying the playback rate.
export function sliceArrangement(project, start, end) {
  const tracks = [];
  for (const part of project.tracks) {
    const events = [];
    for (const event of part.events) {
      const onset = part.offset + event.start;
      const from = Math.max(start, onset);
      const to = Math.min(end, onset + event.duration);
      // A drum hit is a one-shot. Never retrigger an earlier hit at the boundary.
      if (to - from < 1e-9 || (event.instrument === 'drums' && onset < start - 1e-9)) continue;
      events.push({ ...event, start: from - start, duration: to - from });
    }
    if (events.length) tracks.push({ track: part.track, offset: 0, events });
  }
  return { tracks, duration: end - start };
}
