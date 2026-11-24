import { ToneAudioBuffer } from 'tone';
import c3 from './audio/grand/C3.mp3';
import d3 from './audio/grand/D3.mp3';
import e3 from './audio/grand/E3.mp3';
import fSharp3 from './audio/grand/Fs3.mp3';
import gSharp3 from './audio/grand/Gs3.mp3';
import aSharp3 from './audio/grand/As3.mp3';
import c4 from './audio/grand/C4.mp3';
import d4 from './audio/grand/D4.mp3';
import e4 from './audio/grand/E4.mp3';
import fSharp4 from './audio/grand/Fs4.mp3';
import gSharp4 from './audio/grand/Gs4.mp3';
import aSharp4 from './audio/grand/As4.mp3';
import c5 from './audio/grand/C5.mp3';

const urls = {
  C3: c3, D3: d3, E3: e3, 'F#3': fSharp3, 'G#3': gSharp3, 'A#3': aSharp3,
  C4: c4, D4: d4, E4: e4, 'F#4': fSharp4, 'G#4': gSharp4, 'A#4': aSharp4, C5: c5,
};
let samples;

export function loadGrandSamples() {
  samples ??= Promise.all(Object.entries(urls).map(async ([note, url]) => [note, await ToneAudioBuffer.load(url)]))
    .then(Object.fromEntries)
    .catch((error) => {
      samples = undefined;
      throw error;
    });
  return samples;
}
