import { Gain, Panner } from 'tone';

const defaults = {
  grand: [1.8, 35, 'hall'],
  piano: [0.6, 20, 'room'],
  synth: [0.3, 15, 'hall'],
  bass: [0.16, 0, 'room'],
  acoustic: [0.65, 20, 'room'],
  'bass-guitar': [0.18, 0, 'room'],
  drums: [0, 10, 'room'],
};
const rooms = { room: 0.55, hall: 1.8, cathedral: 3.6 };
const storageKey = 'dding-resonance-v1';

const presets = {
  ballad: {
    room: 'hall',
    grand: [1.5, 30], piano: [0.95, 28], synth: [0.7, 25], acoustic: [0.85, 24],
    bass: [0.22, 5], 'bass-guitar': [0.26, 6], drums: [0, 14],
  },
  newAge: {
    room: 'hall',
    grand: [2.3, 48], piano: [1.6, 42], synth: [1.4, 45], acoustic: [1.3, 38],
    bass: [0.32, 9], 'bass-guitar': [0.35, 10], drums: [0, 22],
  },
  jazz: {
    room: 'room',
    grand: [0.45, 15], piano: [0.3, 14], synth: [0.18, 10], acoustic: [0.35, 12],
    bass: [0.12, 3], 'bass-guitar': [0.15, 4], drums: [0, 8],
  },
  cinematic: {
    room: 'cathedral',
    grand: [2.8, 60], piano: [2.1, 55], synth: [2.4, 62], acoustic: [1.7, 48],
    bass: [0.45, 14], 'bass-guitar': [0.4, 12], drums: [0, 32],
  },
};

export function presetSettings(name, mood) {
  const preset = presets[mood];
  const [release, amount] = preset[name];
  return { release, amount, room: preset.room };
}

export function defaultSettings(name) {
  const [release, amount, room] = defaults[name];
  return { release, amount, room };
}

export function validSettings(name, saved) {
  return saved && typeof saved.room === 'string' && Object.hasOwn(rooms, saved.room) &&
    Number.isInteger(saved.amount) && saved.amount >= 0 && saved.amount <= 100 &&
    Number.isFinite(saved.release) && saved.release >= (name === 'drums' ? 0 : 0.05) && saved.release <= 3;
}

function loadSettings(name) {
  const settings = defaultSettings(name);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))?.[name];
    if (validSettings(name, saved)) {
      settings.amount = saved.amount;
      settings.room = saved.room;
      if (name !== 'drums') settings.release = saved.release;
    }
  } catch { /* Storage may be unavailable. */ }
  return settings;
}

export const settings = Object.fromEntries(Object.keys(defaults).map(name => [name, loadSettings(name)]));

export function saveSettings() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function tailSeconds({ release, amount, room }) {
  return release + (amount ? rooms[room] : 0) + 0.08;
}

// Share a synthetic stereo impulse across live and playback convolvers.
const impulses = new Map();
function impulse(context, room) {
  if (!impulses.has(room)) {
    const length = Math.ceil(rooms[room] * context.sampleRate);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = Math.floor(context.sampleRate * 0.012); i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
      }
    }
    impulses.set(room, buffer);
  }
  return impulses.get(room);
}

// One dry path per instrument and one shared convolver per space in this mix.
export function createMix(context, master, preferences, track, used) {
  // Keep stereo samples intact and pan the entire track, including its reverb.
  const panner = track ? new Panner({ pan: track.pan / 100, channelCount: 2 }).connect(master) : null;
  const output = new Gain(track ? track.volume / 100 : 1).connect(panner ?? master);
  const buses = new Map();
  const reverbs = new Map();

  function update(name) {
    const bus = buses.get(name);
    if (!bus) return;
    const { room, amount } = preferences[name];
    if (amount && !bus.sends.has(room)) {
      if (!reverbs.has(room)) {
        const reverb = context.createConvolver();
        reverb.buffer = impulse(context, room);
        reverb.connect(output.input);
        reverbs.set(room, reverb);
      }
      const send = new Gain(0).connect(reverbs.get(room));
      bus.input.connect(send);
      bus.sends.set(room, send);
    }
    for (const [space, send] of bus.sends) {
      send.gain.rampTo(space === room ? amount / 100 : 0, 0.015, context.immediate());
    }
  }

  return {
    update,
    updateTrack() {
      const now = context.immediate();
      output.gain.rampTo(track.volume / 100, 0.015, now);
      panner.pan.rampTo(track.pan / 100, 0.015, now);
    },
    input(name) {
      // Playback creates voices eagerly. Skip effect buses for unused voices.
      if (used && !used.has(name)) return output;
      if (!buses.has(name)) {
        buses.set(name, { input: new Gain().connect(output), sends: new Map() });
        update(name);
      }
      return buses.get(name).input;
    },
    stop() {
      output.gain.rampTo(0, 0.015, context.immediate());
      context.setTimeout(() => {
        for (const bus of buses.values()) {
          bus.input.dispose();
          for (const send of bus.sends.values()) send.dispose();
        }
        for (const reverb of reverbs.values()) reverb.disconnect();
        output.dispose();
        panner?.dispose();
      }, 0.02);
    },
  };
}
