import { createSampleLoader } from './sample-loader.js';
import steelE2 from './audio/guitars/steel-E2.mp3';
import steelA2 from './audio/guitars/steel-A2.mp3';
import steelD3 from './audio/guitars/steel-D3.mp3';
import steelG3 from './audio/guitars/steel-G3.mp3';
import steelB3 from './audio/guitars/steel-B3.mp3';
import steelE4 from './audio/guitars/steel-E4.mp3';
import steelA4 from './audio/guitars/steel-A4.mp3';
import bassE1 from './audio/guitars/bass-E1.mp3';
import bassG1 from './audio/guitars/bass-G1.mp3';
import bassA1 from './audio/guitars/bass-A1.mp3';
import bassB1 from './audio/guitars/bass-B1.mp3';
import bassD2 from './audio/guitars/bass-D2.mp3';
import bassDSharp2 from './audio/guitars/bass-Ds2.mp3';

export const loadAcousticSamples = createSampleLoader({ E2: steelE2, A2: steelA2, D3: steelD3, G3: steelG3, B3: steelB3, E4: steelE4, A4: steelA4 });
export const loadBassGuitarSamples = createSampleLoader({ E1: bassE1, G1: bassG1, A1: bassA1, B1: bassB1, D2: bassD2, 'D#2': bassDSharp2 });
