import { Filter, FMSynth, MembraneSynth, MonoSynth, NoiseSynth, PolySynth, Sampler, Synth, WaveShaper, getContext, start } from 'tone';
import { loadGrandSamples } from './grand-piano.js';
import { loadAcousticSamples, loadBassGuitarSamples } from './guitar-samples.js';
import { createMix, settings, tailSeconds } from './resonance.js';

let liveInstruments;
let liveMix;
let masterOutput;
// Set the scheduling horizon before the transport clock starts ticking.
getContext().lookAhead = 0.025;
const sampledInstruments = new Map([
  ['grand', { load: loadGrandSamples, volume: -9, attack: 0.003 }],
  ['acoustic', { load: loadAcousticSamples, volume: 0, attack: 0.002 }],
  ['bass-guitar', { load: loadBassGuitarSamples, volume: -9, attack: 0.002 }],
]);

export function isSampledInstrument(instrument) {
  return sampledInstruments.has(instrument);
}

export function isGuitar(instrument) {
  return instrument === 'acoustic' || instrument === 'bass-guitar';
}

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

function startMix(context, preferences, track, used) {
  masterOutput ??= createMasterOutput();
  return createMix(context, masterOutput, preferences, track, used);
}

function live(context) {
  liveMix ??= startMix(context, settings);
  liveInstruments ??= createInstruments(context, liveMix, settings);
  return liveInstruments;
}

export function updateResonance(name) {
  liveMix?.update(name);
  liveInstruments?.updateRelease(name);
}

function createInstruments(context, mix, preferences) {
  const filters = [];
  const activeHits = new Map();
  const samplers = new Map();
  let bass;

  const piano = new PolySynth({
    voice: FMSynth,
    volume: -17,
    options: {
      harmonicity: 2,
      modulationIndex: 1.8,
      modulation: { type: 'sine' },
      envelope: { attack: 0.004, decay: 0.75, sustain: 0.17, release: preferences.piano.release },
      modulationEnvelope: { attack: 0.003, decay: 0.23, sustain: 0.06, release: 0.15 },
    },
  }).connect(mix.input('piano'));

  const synth = new PolySynth({
    voice: Synth,
    volume: -22,
    options: {
      oscillator: { type: 'sawtooth6' },
      envelope: { attack: 0.02, decay: 0.14, sustain: 0.68, release: preferences.synth.release },
    },
  }).connect(mix.input('synth'));

  const kick = new PolySynth({
    voice: MembraneSynth,
    volume: -11,
    options: {
      pitchDecay: 0.04,
      octaves: 4,
      envelope: { attack: 0.002, decay: 0.24, sustain: 0, release: 0.12 },
    },
  }).connect(mix.input('drums'));

  const noiseDrum = (volume, decay, type, frequency) => {
    const filter = new Filter(frequency, type).connect(mix.input('drums'));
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
          envelope: { attack: 0.008, decay: 0.18, sustain: 0.72, release: preferences.bass.release },
        },
      }).connect(mix.input('bass'));
      return bass;
    },
    sampler(instrument, samples) {
      if (!samplers.has(instrument)) {
        const { release } = preferences[instrument];
        const { volume, attack } = sampledInstruments.get(instrument);
        samplers.set(instrument, new Sampler({ urls: samples, volume, attack, release }).connect(mix.input(instrument)));
      }
      return samplers.get(instrument);
    },
    updateRelease(name) {
      const { release } = preferences[name];
      if (samplers.has(name)) samplers.get(name).release = release;
      const poly = { piano, synth, bass }[name];
      poly?.set({ envelope: { release } });
    },
    drums: {
      kick: (time) => kick.triggerAttackRelease('C2', 0.24, time),
      snare: noiseDrum(-12, 0.18, 'bandpass', 1600),
      closedHat: noiseDrum(-17, 0.065, 'highpass', 7200),
      openHat: noiseDrum(-17, 0.32, 'highpass', 6200),
    },
    stop() {
      const fade = 0.015;
      context.setTimeout(() => {
        for (const [hit, timeout] of activeHits) {
          context.clearTimeout(timeout);
          hit.dispose();
        }
        activeHits.clear();
        bass?.dispose();
        for (const sampler of samplers.values()) sampler.dispose();
        for (const node of [piano, synth, kick, ...filters]) node.dispose();
      }, fade);
    },
  };
}

export async function enableAudio() {
  const context = getContext();
  if (context.state !== 'running') await start();
  return context;
}

// Loop one bar on the audio clock so UI scheduling never sets the beat.
export function startClicks(context, startAt, beat, duration) {
  masterOutput ??= createMasterOutput();
  const rate = context.sampleRate;
  const buffer = context.createBuffer(2, Math.round(4 * beat * rate), rate);
  const data = buffer.getChannelData(0);
  for (let n = 0; n < 4; n++) {
    const offset = Math.round(n * beat * rate);
    const frequency = n === 0 ? 1320 : 880;
    for (let i = 0; i < rate * 0.05; i++) {
      const t = i / rate;
      data[offset + i] = 0.18 * Math.sin(2 * Math.PI * frequency * t) * Math.exp(-105 * t);
    }
  }
  buffer.getChannelData(1).set(data);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = buffer.duration / (4 * beat);
  source.connect(masterOutput.input);
  source.start(startAt);
  if (Number.isFinite(duration)) source.stop(startAt + duration);
  return () => {
    source.stop();
    source.disconnect();
  };
}

export async function prepareSampledInstrument(instrument) {
  const samples = await sampledInstruments.get(instrument).load();
  return live(getContext()).sampler(instrument, samples);
}

export function playSound(instrument, sound, onError) {
  let released = false;
  let stop;

  // Resume from the input event so the browser treats it as user-initiated audio.
  async function begin() {
    const context = await enableAudio();
    const sampler = isSampledInstrument(instrument) ? await prepareSampledInstrument(instrument) : undefined;
    if (released) return;

    const instruments = live(context);
    if (instrument === 'drums') {
      instruments.drums[sound](context.immediate());
    } else {
      const voice = sampler ?? instruments[instrument];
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

export function playRecording(recording, { loop, voice, onStart, rate, lead }, onEnd, onError) {
  const scheduled = [];
  const trackInstruments = [];
  const preferences = structuredClone(settings);
  const mixes = new Map();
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
    for (const mix of mixes.values()) mix.stop();
    mixes.clear();
    for (const instruments of trackInstruments) instruments.stop();
  }

  async function begin() {
    const context = await enableAudio();
    if (cancelled) return;

    const sampled = new Set();
    for (const { events } of recording.tracks) {
      for (const { instrument } of events) {
        if (instrument !== 'drums' && isSampledInstrument(voice || instrument)) sampled.add(voice || instrument);
      }
    }
    const samples = new Map(await Promise.all(Array.from(sampled, async (instrument) => [instrument, await sampledInstruments.get(instrument).load()])));
    if (cancelled) return;

    if (recording.tracks.length) {
      transport = context.transport;
      transport.loop = loop;
      if (loop) transport.setLoopPoints(0, recording.duration / rate);
    }

    const playbackVoice = instrument => instrument === 'drums' ? 'drums' : voice || instrument;
    let tail = 0.4;
    for (const { track, events, offset } of recording.tracks) {
      const used = new Set(events.map(event => playbackVoice(event.instrument)));
      const mix = startMix(context, preferences, track, used);
      mixes.set(track, mix);
      const instruments = createInstruments(context, mix, preferences);
      trackInstruments.push(instruments);
      for (const { instrument, sound, start, duration } of events) {
        const selected = playbackVoice(instrument);
        tail = Math.max(tail, tailSeconds(preferences[selected]) + (selected === 'drums' ? 0.4 : 0));
        const octaveShift = isGuitar(instrument) || isGuitar(selected) ? 0 : (instrument === 'bass' ? 2 : 0) - (selected === 'bass' ? 2 : 0);
        const note = octaveShift ? shiftOctave(sound, octaveShift) : sound;
        const eventId = transport.schedule((time) => {
          if (cancelled) return;
          try {
            if (selected === 'drums') {
              instruments.drums[sound](time);
            } else {
              const pitched = samples.has(selected) ? instruments.sampler(selected, samples.get(selected)) : instruments[selected];
              pitched.triggerAttackRelease(note, duration / rate, time);
            }
          } catch (error) {
            fail(error);
          }
        }, (offset + start) / rate);
        scheduled.push(eventId);
      }
    }

    if (transport && !loop) {
      // Let the final release or drum tail decay before disconnecting the playback instruments.
      scheduled.push(transport.schedule(() => {
        stop();
        onEnd();
      }, recording.duration / rate + tail));
    }
    const startAt = context.now() + lead;
    transport?.start(startAt, 0);
    // Record against the same clock time used to start a live note over the backing tracks.
    onStart(() => (context.immediate() - startAt) * rate, context, startAt);
  }

  function fail(error) {
    if (cancelled) return;
    stop();
    onError(error);
  }

  begin().catch(fail);
  return {
    stop,
    updateTrack(track) {
      mixes.get(track)?.updateTrack();
    },
  };
}
