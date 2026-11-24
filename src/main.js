import { bassPitch, isGuitar, isSampledInstrument, playSound, prepareSampledInstrument } from './instruments.js';
import { setupRecording } from './recording.js';
import { createGuitarControls, guitarSounds } from './guitar-controls.js';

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
const recorder = setupRecording({ getInstrument: () => instrument, getSounds, selectInstrument });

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

function pressNote(input, note) {
  if (heldInputs.has(input)) return;

  heldInputs.set(input, note);
  note.inputs.add(input);
  if (note.inputs.size === 1) {
    note.button.classList.add('is-pressed');
    audioError.textContent = '';
    let active = heldSounds.get(note.sound);
    if (!active) {
      active = { sound: note.sound, controls: new Set() };
      heldSounds.set(note.sound, active);
      recorder.noteOn(active, instrument);
      active.releaseSound = playSound(instrument, note.sound, reportAudioError);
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
      recorder.noteOff(active);
      active.releaseSound();
      heldSounds.delete(note.sound);
    }
  }
}

function releaseAllNotes() {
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

keyboard.style.setProperty('--white-keys', layout.filter(({ offset }) => !offset).length);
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

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing || event.key === 'Process' ||
      event.ctrlKey || event.altKey || event.metaKey) return;

  const target = event.composedPath()[0];
  if (target instanceof Element &&
      (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;

  const guitar = guitars.get(instrument);
  if (guitar) {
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
  guitars.get(instrument)?.keyUp(event.code);
  releaseNote(event.code);
});
window.addEventListener('blur', releaseAllNotes);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAllNotes();
});
