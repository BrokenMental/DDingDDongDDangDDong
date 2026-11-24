import { Filter, FMSynth, Gain, MembraneSynth, MonoSynth, NoiseSynth, PolySynth, Sampler, Synth, WaveShaper, getContext, start } from 'tone';
import { loadGrandSamples } from './grand-piano.js';

let liveInstruments;
let masterOutput;
const grandRelease = 0.9;
const playbackLookAhead = 0.025;

export function bassPitch(sound) {
  return shiftOctave(sound, -2);
}

function shiftOctave(sound, amount) {
  return sound.replace(/\d+$/, (octave) => Number(octave) + amount);
}

function createMasterOutput() {
  const knee = 0.5;
  const span = 10 ** (-3 / 20) - knee;
  // Limit peaks in the mix without buffering the signal.
  return new WaveShaper((sample) => {
    const magnitude = Math.abs(sample);
    if (magnitude <= knee) return sample;
    return Math.sign(sample) * (knee + span * Math.tanh((magnitude - knee) / span));
  }, 2049).toDestination();
}

function createInstruments(context) {
  masterOutput ??= createMasterOutput();
  const output = new Gain().connect(masterOutput);
  const filters = [];
  const activeHits = new Map();
  let grand;
  let bass;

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
    filters.push(filter);
    return (time) => {
      const hit = new NoiseSynth({
        volume,
        envelope: { attack: 0.002, decay, sustain: 0 },
      }).connect(filter);
      hit.triggerAttack(time);
      const timeout = context.setTimeout(() => {
        activeHits.delete(hit);
        hit.dispose();
      }, decay + 0.03);
      activeHits.set(hit, timeout);
    };
  };

  return {
    piano,
    synth,
    get bass() {
      bass ??= new PolySynth({
        voice: MonoSynth,
        volume: -15,
        options: {
          oscillator: { type: 'triangle' },
          filter: { type: 'lowpass', Q: 1 },
          filterEnvelope: { baseFrequency: 190, octaves: 2, attack: 0.008, decay: 0.2, sustain: 0.22, release: 0.15 },
          envelope: { attack: 0.008, decay: 0.18, sustain: 0.72, release: 0.16 },
        },
      }).connect(output);
      return bass;
    },
    addGrand(samples) {
      grand ??= new Sampler({ urls: samples, volume: -9, attack: 0.003, release: grandRelease }).connect(output);
      return grand;
    },
    drums: {
      kick: (time) => kick.triggerAttackRelease('C2', 0.24, time),
      snare: noiseDrum(-12, 0.18, 'bandpass', 1600),
      closedHat: noiseDrum(-17, 0.065, 'highpass', 7200),
      openHat: noiseDrum(-17, 0.32, 'highpass', 6200),
    },
    stop() {
      const fade = 0.015;
      output.gain.rampTo(0, fade, context.immediate());
      context.setTimeout(() => {
        for (const [hit, timeout] of activeHits) {
          context.clearTimeout(timeout);
          hit.dispose();
        }
        activeHits.clear();
        bass?.dispose();
        grand?.dispose();
        for (const node of [piano, synth, kick, ...filters, output]) node.dispose();
      }, fade);
    },
  };
}

async function enableAudio() {
  const context = getContext();
  if (context.state !== 'running') await start();
  context.lookAhead = playbackLookAhead;
  return context;
}

export async function prepareGrandPiano() {
  const samples = await loadGrandSamples();
  liveInstruments ??= createInstruments(getContext());
  return liveInstruments.addGrand(samples);
}

export function playSound(instrument, sound, onError) {
  let released = false;
  let stop;

  // Resume from the input event so the browser treats it as user-initiated audio.
  async function begin() {
    const context = await enableAudio();
    const grand = instrument === 'grand' ? await prepareGrandPiano() : undefined;
    if (released) return;

    liveInstruments ??= createInstruments(context);
    if (instrument === 'drums') {
      liveInstruments.drums[sound](context.immediate());
    } else {
      const voice = grand ?? liveInstruments[instrument];
      const note = instrument === 'bass' ? bassPitch(sound) : sound;
      const attackAt = context.immediate();
      voice.triggerAttack(note, attackAt);
      stop = () => voice.triggerRelease(note, Math.max(attackAt + 0.001, context.immediate()));
    }
  }

  begin().catch(onError);
  return () => {
    released = true;
    stop?.();
  };
}

export function playRecording(recording, { loop, voice, onStart }, onEnd, onError) {
  const scheduled = [];
  const trackInstruments = [];
  let transport;
  let cancelled = false;

  function stop() {
    if (cancelled) return;
    cancelled = true;
    if (transport) {
      transport.stop(transport.context.immediate());
      for (const eventId of scheduled) transport.clear(eventId);
      transport.loop = false;
    }
    for (const instruments of trackInstruments) instruments.stop();
  }

  async function begin() {
    const context = await enableAudio();
    if (cancelled) return;

    const needsGrand = recording.tracks.some(({ events }) => events.some(({ instrument }) => instrument !== 'drums' && (voice || instrument) === 'grand'));
    const samples = needsGrand ? await loadGrandSamples() : undefined;
    if (cancelled) return;

    transport = context.transport;
    transport.loop = loop;
    if (loop) transport.setLoopPoints(0, recording.duration);

    for (const track of recording.tracks) {
      const instruments = createInstruments(context);
      trackInstruments.push(instruments);
      for (const { instrument, sound, start, duration } of track.events) {
        const selected = instrument === 'drums' ? 'drums' : voice || instrument;
        const octaveShift = (instrument === 'bass' ? 2 : 0) - (selected === 'bass' ? 2 : 0);
        const note = octaveShift ? shiftOctave(sound, octaveShift) : sound;
        const eventId = transport.schedule((time) => {
          if (cancelled) return;
          try {
            if (selected === 'drums') {
              instruments.drums[sound](time);
            } else {
              const pitched = selected === 'grand' ? instruments.addGrand(samples) : instruments[selected];
              pitched.triggerAttackRelease(note, duration, time);
            }
          } catch (error) {
            fail(error);
          }
        }, track.offset + start);
        scheduled.push(eventId);
      }
    }

    if (!loop) {
      // Let the final release or drum tail decay before disconnecting the playback instruments.
      scheduled.push(transport.schedule(() => {
        stop();
        onEnd();
      }, recording.duration + (needsGrand ? grandRelease + 0.08 : 0.4)));
    }
    const startAt = context.now();
    transport.start(startAt, 0);
    // Record against the same clock time used to start a live note over the backing tracks.
    onStart?.(() => context.immediate() - startAt);
  }

  function fail(error) {
    if (cancelled) return;
    stop();
    onError(error);
  }

  begin().catch(fail);
  return stop;
}
