import { setupMidi } from './midi.js';
import { setupPractice } from './practice.js';
import { bassPitch, enableAudio, isGuitar, isSampledInstrument, playSound, prepareSampledInstrument, updateResonance } from './instruments.js';
import { setupRecording } from './recording.js';
import { createGuitarControls, guitarSounds } from './guitar-controls.js';
import { defaultSettings, presetSettings, settings } from './resonance.js';
import { setupCustomPresets } from './custom-presets.js';

const studio = document.querySelector('.studio');
const keyboard = document.querySelector('.keyboard');
const pads = document.querySelector('.pads');
const instrumentButtons = document.querySelectorAll('[data-instrument]');
const surfaces = document.querySelectorAll('[data-surface]');
const playHelp = document.querySelector('#play-help');
const audioError = document.querySelector('.audio-error');
const audioLoading = document.querySelector('.audio-loading');

const layout = [
  { code: 'KeyQ', sound: 'C3' },
  { code: 'Digit2', sound: 'C#3', offset: 1 },
  { code: 'KeyW', sound: 'D3' },
  { code: 'Digit3', sound: 'D#3', offset: 2 },
  { code: 'KeyE', sound: 'E3' },
  { code: 'KeyR', sound: 'F3' },
  { code: 'Digit5', sound: 'F#3', offset: 4 },
  { code: 'KeyT', sound: 'G3' },
  { code: 'Digit6', sound: 'G#3', offset: 5 },
  { code: 'KeyY', sound: 'A3' },
  { code: 'Digit7', sound: 'A#3', offset: 6 },
  { code: 'KeyU', sound: 'B3' },
  { code: 'KeyA', sound: 'C4' },
  { code: 'KeyZ', sound: 'C#4', offset: 8 },
  { code: 'KeyS', sound: 'D4' },
  { code: 'KeyX', sound: 'D#4', offset: 9 },
  { code: 'KeyD', sound: 'E4' },
  { code: 'KeyF', sound: 'F4' },
  { code: 'KeyV', sound: 'F#4', offset: 11 },
  { code: 'KeyG', sound: 'G4' },
  { code: 'KeyB', sound: 'G#4', offset: 12 },
  { code: 'KeyH', sound: 'A4' },
  { code: 'KeyN', sound: 'A#4', offset: 13 },
  { code: 'KeyJ', sound: 'B4' },
  { code: 'KeyK', sound: 'C5' },
];

const drumLayout = [
  { code: 'KeyA', sound: 'kick', name: '킥' },
  { code: 'KeyS', sound: 'snare', name: '스네어' },
  { code: 'KeyD', sound: 'closedHat', name: '닫힌 하이햇' },
  { code: 'KeyF', sound: 'openHat', name: '열린 하이햇' },
];

const guitarTunings = new Map([
  ['acoustic', [40, 45, 50, 55, 59, 64]],
  ['bass-guitar', [28, 33, 38, 43]],
]);

function getSounds(instrument) {
  if (instrument === 'drums') return drumLayout;
  if (guitarTunings.has(instrument)) return guitarSounds(guitarTunings.get(instrument));
  return layout.map(({ sound }) => {
    const pitch = instrument === 'bass' ? bassPitch(sound) : sound;
    return { sound: pitch, name: pitch.replace('#', '♯') };
  });
}

const keysByCode = new Map();
const padsByCode = new Map();
const guitars = new Map();
const heldInputs = new Map();
const heldSounds = new Map();
const preparedInstruments = new Set();
let instrument = 'grand';

const presetButtons = document.querySelectorAll('[data-preset]');
const release = document.querySelector('#release');
const ambience = document.querySelector('#ambience');
const room = document.querySelector('#room');
const pedal = document.querySelector('#pedal');
const sustained = new Map();
let spaceDown = false;
let latched = false;
let midiPedal = false;
let resetMidi;

function renderResonance() {
  const current = settings[instrument];
  for (const button of presetButtons) {
    const preset = presetSettings(instrument, button.dataset.preset);
    const matches = current.release === preset.release && current.amount === preset.amount && current.room === preset.room;
    button.setAttribute('aria-pressed', String(matches));
  }
  release.parentElement.hidden = instrument === 'drums';
  pedal.hidden = isGuitar(instrument) || instrument === 'drums';
  release.value = current.release;
  ambience.value = current.amount;
  room.value = current.room;
  for (const [slider, value] of [[release, current.release.toFixed(2) + '초'], [ambience, current.amount + '%']]) {
    slider.previousElementSibling.value = value;
    slider.setAttribute('aria-valuetext', value);
  }
}

function changeSettings(current) {
  document.querySelector('#preset-status').textContent = '';
  settings[instrument] = current;
  updateResonance(instrument);
  renderResonance();
  recorder.saveSong();
}

for (const button of presetButtons) {
  button.addEventListener('click', () => changeSettings(presetSettings(instrument, button.dataset.preset)));
}
for (const control of [release, ambience, room]) {
  control.addEventListener('input', () => changeSettings({
    release: instrument === 'drums' ? 0 : release.valueAsNumber,
    amount: ambience.valueAsNumber,
    room: room.value,
  }));
}
document.querySelector('#reset-sound').addEventListener('click', () => changeSettings(defaultSettings(instrument)));
const showCustomPresets = setupCustomPresets(changeSettings);
showCustomPresets(instrument);
const recorder = setupRecording({
  getInstrument: () => instrument, getSounds, selectInstrument, releaseAllNotes,
  restoreResonance(values) {
    for (const name of Object.keys(settings)) {
      settings[name] = values[name];
      updateResonance(name);
    }
    document.querySelector('#preset-status').textContent = '';
    renderResonance();
  },
});

function finishNote(active) {
  recorder.noteOff(active);
  active.releaseSound();
  sustained.delete(active.sound);
}

function updatePedal() {
  pedal.setAttribute('aria-pressed', String(spaceDown || latched || midiPedal));
  document.getElementById('lesson-pedal').setAttribute('aria-pressed', String(spaceDown || latched || midiPedal));
  if (!spaceDown && !latched && !midiPedal) {
    for (const active of sustained.values()) finishNote(active);
  }
}

pedal.addEventListener('click', () => {
  latched = !latched;
  updatePedal();
});

function reportAudioError(error) {
  console.error(error);
  audioError.textContent = '소리를 시작하지 못했습니다. 건반이나 패드를 다시 눌러 보세요.';
}

function prepareSelectedInstrument() {
  const selected = instrument;
  audioLoading.hidden = !isSampledInstrument(selected) || preparedInstruments.has(selected);
  if (audioLoading.hidden) return;

  const label = Array.from(instrumentButtons).find((button) => button.dataset.instrument === selected).textContent;
  audioLoading.textContent = `${label} 소리 불러오는 중`;
  prepareSampledInstrument(selected).then(() => preparedInstruments.add(selected), (error) => {
    if (instrument === selected) reportAudioError(error);
  }).finally(() => {
    if (instrument === selected) audioLoading.hidden = true;
  });
}

prepareSelectedInstrument();

const playedNotes = document.querySelector('#played-notes');

function showPlayedNotes() {
  if (studio.dataset.mode !== 'play' || isGuitar(instrument) || instrument === 'drums') return;
  const names = Array.from(heldSounds.keys(), sound => {
    const pitch = instrument === 'bass' ? bassPitch(sound) : sound;
    return pitch.replace('#', '♯');
  });
  playedNotes.textContent = names.join(' · ');
}

function pressNote(input, note, velocity) {
  if (heldInputs.has(input)) return;

  heldInputs.set(input, note);
  note.inputs.add(input);
  if (note.inputs.size === 1) {
    note.button.classList.add('is-pressed');
    audioError.textContent = '';
    let active = heldSounds.get(note.sound);
    if (!active) {
      if (sustained.has(note.sound)) finishNote(sustained.get(note.sound));
      active = { sound: note.sound, controls: new Set() };
      heldSounds.set(note.sound, active);
      showPlayedNotes();
      practice.press(note.sound, velocity);
      recorder.noteOn(active, instrument);
      active.releaseSound = playSound(instrument, note.sound, reportAudioError, velocity ?? practice.velocity());
    }
    active.controls.add(note);
  }
}

function releaseNote(input) {
  const note = heldInputs.get(input);
  if (!note) return;

  heldInputs.delete(input);
  note.inputs.delete(input);
  if (note.inputs.size === 0) {
    note.button.classList.remove('is-pressed');
    const active = heldSounds.get(note.sound);
    active.controls.delete(note);
    if (active.controls.size === 0) {
      practice.release(note.sound);
      if (spaceDown || latched || midiPedal) sustained.set(note.sound, active);
      else finishNote(active);
      heldSounds.delete(note.sound);
      showPlayedNotes();
    }
  }
}

function releaseAllNotes() {
  resetMidi?.();
  latched = spaceDown = midiPedal = false;
  updatePedal();
  guitars.get(instrument)?.cancel();
  for (const input of heldInputs.keys()) releaseNote(input);
}

function createControl({ code, sound, name = sound.replace('#', '♯'), offset }, container, controls, kind = 'key') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = kind === 'key' ? `key key--${offset ? 'black' : 'white'}` : kind;
  if (offset) button.style.setProperty('--offset', offset);

  const label = document.createElement('span');
  label.className = 'sound-name';
  label.textContent = name;
  button.append(label);

  const note = { button, sound, label, name, inputs: new Set() };
  if (code) {
    const key = code.slice(-1);
    const shortcut = document.createElement('kbd');
    shortcut.textContent = key;
    shortcut.setAttribute('aria-hidden', 'true');
    button.append(shortcut);
    button.setAttribute('aria-keyshortcuts', key);
    controls.set(code, note);
  }
  container.append(button);

  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    pressNote(event.pointerId, note);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (event) => releaseNote(event.pointerId));
  }
  button.addEventListener('click', (event) => {
    if (event.detail !== 0) return;
    const input = Symbol();
    pressNote(input, note);
    window.setTimeout(() => releaseNote(input), 160);
  });
}

const whiteKeys = layout.filter(({ offset }) => !offset).length;
keyboard.style.setProperty('--white-keys', whiteKeys);
for (const key of layout) createControl(key, keyboard, keysByCode);
for (const pad of drumLayout) createControl(pad, pads, padsByCode, 'pad');

const strumTemplate = document.querySelector('#strum-controls');
for (const [name, tuning] of guitarTunings) {
  const surface = document.querySelector(`[data-surface="${name}"]`);
  surface.querySelector('.guitar-layout').append(strumTemplate.content.cloneNode(true));
  guitars.set(name, createGuitarControls(surface, tuning, pressNote, releaseNote));
}

function selectInstrument(selected) {
  if (selected === instrument) return;

  releaseAllNotes();
  instrument = selected;
  showCustomPresets(instrument);
  renderResonance();
  audioError.textContent = '';
  prepareSelectedInstrument();
  const guitar = isGuitar(instrument);
  const activeSurface = guitar || instrument === 'drums' ? instrument : 'keyboard';
  for (const surface of surfaces) surface.hidden = surface.dataset.surface !== activeSurface;
  playHelp.textContent = guitar ? '프렛을 고르거나 표시된 키를 잡고 줄을 쓸어요. ↑·↓ 키로도 스트럼할 수 있어요.' : '화면에서 누르거나 표시된 컴퓨터 키로 연주하세요.';
  for (const key of keysByCode.values()) {
    key.label.textContent = instrument === 'bass' ? bassPitch(key.name) : key.name;
  }
  for (const option of instrumentButtons) {
    option.setAttribute('aria-pressed', option.dataset.instrument === instrument);
  }
}

for (const button of instrumentButtons) {
  button.addEventListener('click', () => selectInstrument(button.dataset.instrument));
}

// Return pointer users to playing mode while preserving keyboard button activation.
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (event.detail && button === document.activeElement && !button.closest('dialog')) button.blur();
});
room.addEventListener('change', () => room.blur());

window.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return;
  if (event.defaultPrevented || event.isComposing || event.key === 'Process' ||
      event.ctrlKey || event.altKey || event.metaKey) return;

  const target = event.composedPath()[0];
  if (target instanceof Element &&
      (target.isContentEditable || target.closest('input:not([type="range"]), textarea, select, [role="textbox"]'))) return;

  if (event.code === 'Space' && !pedal.hidden) {
    if (target instanceof Element && target.closest('button, summary')) return;
    event.preventDefault();
    if (!event.repeat) {
      spaceDown = true;
      updatePedal();
    }
    return;
  }

  const guitar = guitars.get(instrument);
  if (guitar) {
    if (target instanceof HTMLInputElement && target.type === 'range' && event.code.startsWith('Arrow')) return;
    if (guitar.handles(event.code)) {
      event.preventDefault();
      if (!event.repeat) guitar.keyDown(event.code);
    }
    return;
  }

  const controls = instrument === 'drums' ? padsByCode : keysByCode;
  const note = controls.get(event.code);
  if (!note) return;
  event.preventDefault();
  if (!event.repeat) pressNote(event.code, note);
});

window.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && spaceDown) {
    spaceDown = false;
    updatePedal();
  }
  guitars.get(instrument)?.keyUp(event.code);
  releaseNote(event.code);
});
window.addEventListener('blur', releaseAllNotes);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAllNotes();
});

for (const button of document.querySelectorAll('[data-panel]')) {
  const panel = document.getElementById(button.dataset.panel);
  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
  });
}

const composer = document.querySelector('.recording');
const practice = setupPractice(keysByCode, releaseAllNotes);
resetMidi = setupMidi({
  enableAudio,
  silence() {
    practice.pause();
    releaseAllNotes();
  },
  enabled: () => !document.hidden && document.hasFocus() && !document.querySelector('dialog[open]') &&
    instrument !== 'drums' && !isGuitar(instrument),
  press: (id, midi, velocity) => pressNote(id, keysByCode.get(layout[midi - 48].code), velocity),
  release: releaseNote,
  pedal(down) {
    midiPedal = down;
    updatePedal();
  },
});
const modeButtons = document.querySelectorAll('[data-mode-choice]');
let previousInstrument;
// Start on the lesson octave once. Mode changes keep the current horizontal position.
const viewport = keyboard.parentElement;
viewport.scrollLeft = viewport.scrollWidth - viewport.clientWidth;

for (const button of modeButtons) {
  button.onclick = () => {
    const mode = button.dataset.modeChoice;
    if (studio.dataset.mode === mode) return;
    releaseAllNotes();
    if (!composer.hidden) recorder.leaveComposer();
    const leavingLesson = studio.dataset.mode === 'learn';
    if (leavingLesson) practice.close();
    if (mode === 'learn') {
      previousInstrument = instrument;
      selectInstrument('grand');
      practice.open();
    }
    studio.dataset.mode = mode;
    composer.hidden = mode !== 'compose';
    if (leavingLesson) {
      if (location.hash === '#learn') history.replaceState(null, '', location.pathname + location.search);
      selectInstrument(previousInstrument);
    }
    keyboard.setAttribute('aria-describedby', (mode === 'learn' ? 'lesson-message' : 'play-help') + ' keyboard-scroll-help');
    for (const option of modeButtons) option.setAttribute('aria-pressed', String(button === option));
  };
}

function openLessonLink() {
  if (location.hash === '#learn' && !document.querySelector('dialog[open]')) {
    document.querySelector('[data-mode-choice="learn"]').click();
  }
}

window.addEventListener('hashchange', openLessonLink);
openLessonLink();
