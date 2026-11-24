import { Filter, FMSynth, Gain, Limiter, MembraneSynth, NoiseSynth, PolySynth, Sampler, Synth, getContext, start } from 'tone';
import { loadGrandSamples } from './grand-piano.js';

let liveInstruments;
let masterOutput;
const grandRelease = 0.9;

function createInstruments(context) {
  masterOutput ??= new Limiter(-3).toDestination();
  const output = new Gain().connect(masterOutput);
  const filters = [];
  const activeHits = new Map();
  let grand;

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
        grand?.dispose();
        for (const node of [piano, synth, kick, ...filters, output]) node.dispose();
      }, fade);
    },
  };
}

async function enableAudio() {
  const context = getContext();
  if (context.state !== 'running') await start();
  context.lookAhead = 0.025;
  return context;
}

export function playSound(instrument, sound, onError) {
  let released = false;
  let stop;

  // Resume from the input event so the browser treats it as user-initiated audio.
  async function begin() {
    const context = await enableAudio();
    const samples = instrument === 'grand' ? await loadGrandSamples() : undefined;
    if (released) return;

    liveInstruments ??= createInstruments(context);
    if (instrument === 'drums') {
      liveInstruments.drums[sound](context.now());
    } else {
      const voice = samples ? liveInstruments.addGrand(samples) : liveInstruments[instrument];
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

export function playRecording(recording, { loop, voice }, onEnd, onError) {
  const scheduled = [];
  let transport;
  let instruments;
  let cancelled = false;

  function stop() {
    if (cancelled) return;
    cancelled = true;
    if (transport) {
      transport.stop(transport.context.immediate());
      for (const eventId of scheduled) transport.clear(eventId);
      transport.loop = false;
    }
    instruments?.stop();
  }

  async function begin() {
    const context = await enableAudio();
    if (cancelled) return;

    const needsGrand = recording.events.some(({ instrument }) => instrument !== 'drums' && (voice || instrument) === 'grand');
    const samples = needsGrand ? await loadGrandSamples() : undefined;
    if (cancelled) return;

    instruments = createInstruments(context);
    const grand = samples && instruments.addGrand(samples);
    transport = context.transport;
    transport.loop = loop;
    if (loop) transport.setLoopPoints(0, recording.duration);

    for (const { instrument, sound, start, duration } of recording.events) {
      const eventId = transport.schedule((time) => {
        if (cancelled) return;
        try {
          if (instrument === 'drums') {
            instruments.drums[sound](time);
          } else {
            const selected = voice || instrument;
            const pitched = selected === 'grand' ? grand : instruments[selected];
            pitched.triggerAttackRelease(sound, duration, time);
          }
        } catch (error) {
          fail(error);
        }
      }, start);
      scheduled.push(eventId);
    }

    if (!loop) {
      // Let the final release or drum tail decay before disconnecting the playback instruments.
      scheduled.push(transport.schedule(() => {
        stop();
        onEnd();
      }, recording.duration + (needsGrand ? grandRelease + 0.08 : 0.4)));
    }
    transport.start(context.now(), 0);
  }

  function fail(error) {
    if (cancelled) return;
    stop();
    onError(error);
  }

  begin().catch(fail);
  return stop;
}
