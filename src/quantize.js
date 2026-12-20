export function validQuantize(value) {
  return [4, 8, 16, 32].includes(value?.division) &&
    Number.isInteger(value.strength) && value.strength >= 0 && value.strength <= 100;
}

// Project onto the song grid without changing the take or its live mixer controls.
export function trackTiming(track, bpm) {
  const { events, offset, duration, quantize } = track;
  if (track.repeat || !validQuantize(quantize) || !quantize.strength) {
    return { track, events, offset, duration };
  }
  const step = 240 / (bpm * quantize.division);
  const weight = quantize.strength / 100;
  let end = offset + duration;
  const aligned = events.map(event => {
    const original = offset + event.start;
    const target = Math.round(original / step) * step;
    const start = original + (target - original) * weight;
    end = Math.max(end, start + event.duration);
    return { ...event, start };
  });
  return { track, events: aligned, offset: 0, duration: end };
}
