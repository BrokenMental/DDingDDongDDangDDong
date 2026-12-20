export class WavDurationError extends RangeError {}

// RIFF PCM stores a left/right pair of little-endian signed samples per frame.
export function encodeWav(buffer) {
  const { length, sampleRate } = buffer;
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const dataSize = length * 4;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  function tag(offset, name) {
    for (let i = 0; i < name.length; i++) view.setUint8(offset + i, name.charCodeAt(i));
  }
  tag(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, dataSize, true);
  function pcm(sample) {
    return Math.round(Math.max(-1, Math.min(1, sample)) * (sample < 0 ? 32768 : 32767));
  }
  for (let i = 0; i < length; i++) {
    view.setInt16(44 + i * 4, pcm(left[i]), true);
    view.setInt16(46 + i * 4, pcm(right[i]), true);
  }
  return new Blob([view], { type: 'audio/wav' });
}
