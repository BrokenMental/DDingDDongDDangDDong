import { Gain } from 'tone';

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

export function defaultSettings(name) {
  const [release, amount, room] = defaults[name];
  return { release, amount, room };
}

function loadSettings(name) {
  const settings = defaultSettings(name);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))?.[name];
    if (saved && Object.hasOwn(rooms, saved.room) && typeof saved.room === 'string' &&
        Number.isInteger(saved.amount) && saved.amount >= 0 && saved.amount <= 100 &&
        Number.isFinite(saved.release) && saved.release >= (name === 'drums' ? 0 : 0.05) && saved.release <= 3) {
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
export function createMix(context, master, preferences) {
  const output = new Gain().connect(master);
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
    input(name) {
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
      }, 0.02);
    },
  };
}
