import { ToneAudioBuffer } from 'tone';

export function createSampleLoader(urls) {
  let samples;
  return () => {
    samples ??= Promise.all(Object.entries(urls).map(async ([note, url]) => [note, await ToneAudioBuffer.load(url)]))
      .then(Object.fromEntries)
      .catch((error) => {
        samples = undefined;
        throw error;
      });
    return samples;
  };
}
