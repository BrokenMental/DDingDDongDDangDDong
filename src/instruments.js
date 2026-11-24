import { Filter, FMSynth, Limiter, MembraneSynth, NoiseSynth, PolySynth, Synth, getContext, start } from 'tone';

let instruments;

function createInstruments() {
  const output = new Limiter(-3).toDestination();

  const piano = new PolySynth({
    voice: FMSynth,
    volume: -17,
    options: {
      harmonicity: 2,
      modulationIndex: 1.8,
      modulation: { type: 'sine' },
      envelope: { attack: 0.004, decay: 0.75, sustain: 0.17, release: 0.18 },
      modulationEnvelope: { attack: 0.003, decay: 0.23, sustain: 0.06, release: 0.15 },
    },
  }).connect(output);

  const synth = new PolySynth({
    voice: Synth,
    volume: -22,
    options: {
      oscillator: { type: 'sawtooth6' },
      envelope: { attack: 0.02, decay: 0.14, sustain: 0.68, release: 0.13 },
    },
  }).connect(output);

  const kick = new PolySynth({
    voice: MembraneSynth,
    volume: -11,
    options: {
      pitchDecay: 0.04,
      octaves: 4,
      envelope: { attack: 0.002, decay: 0.24, sustain: 0, release: 0.12 },
    },
  }).connect(output);

  const noiseDrum = (volume, decay, type, frequency) => {
    const filter = new Filter(frequency, type).connect(output);
    return (time) => {
      const hit = new NoiseSynth({
        volume,
        envelope: { attack: 0.002, decay, sustain: 0 },
      }).connect(filter);
      hit.triggerAttack(time);
      hit.context.setTimeout(() => hit.dispose(), decay + 0.03);
    };
  };

  return {
    piano,
    synth,
    drums: {
      kick: (time) => kick.triggerAttackRelease('C2', 0.24, time),
      snare: noiseDrum(-12, 0.18, 'bandpass', 1600),
      closedHat: noiseDrum(-17, 0.065, 'highpass', 7200),
      openHat: noiseDrum(-17, 0.32, 'highpass', 6200),
    },
  };
}

export function playSound(instrument, sound, onError) {
  let released = false;
  let stop;

  // Resume from the input event so the browser treats it as user-initiated audio.
  async function begin() {
    const context = getContext();
    if (context.state !== 'running') await start();
    if (released) return;

    context.lookAhead = 0.025;
    instruments ??= createInstruments();
    if (instrument === 'drums') {
      instruments.drums[sound](context.now());
    } else {
      const voice = instruments[instrument];
      voice.triggerAttack(sound);
      stop = () => voice.triggerRelease(sound);
    }
  }

  begin().catch(onError);
  return () => {
    released = true;
    stop?.();
  };
}
