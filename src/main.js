import { bassPitch, playSound } from './instruments.js';
import { loadGrandSamples } from './grand-piano.js';
import { setupRecording } from './recording.js';

const keyboard = document.querySelector('.keyboard');
const pads = document.querySelector('.pads');
const instrumentButtons = document.querySelectorAll('[data-instrument]');
const keyboardSurface = document.querySelector('[data-surface="keyboard"]');
const drumSurface = document.querySelector('[data-surface="drums"]');
const audioError = document.querySelector('.audio-error');
const audioLoading = document.querySelector('.audio-loading');
const recorder = setupRecording();

const layout = [
  { code: 'KeyA', sound: 'C4' },
  { code: 'KeyW', sound: 'C#4', offset: 1 },
  { code: 'KeyS', sound: 'D4' },
  { code: 'KeyE', sound: 'D#4', offset: 2 },
  { code: 'KeyD', sound: 'E4' },
  { code: 'KeyF', sound: 'F4' },
  { code: 'KeyT', sound: 'F#4', offset: 4 },
  { code: 'KeyG', sound: 'G4' },
  { code: 'KeyY', sound: 'G#4', offset: 5 },
  { code: 'KeyH', sound: 'A4' },
  { code: 'KeyU', sound: 'A#4', offset: 6 },
  { code: 'KeyJ', sound: 'B4' },
  { code: 'KeyK', sound: 'C5' },
];

const drumLayout = [
  { code: 'KeyA', sound: 'kick', name: '킥' },
  { code: 'KeyS', sound: 'snare', name: '스네어' },
  { code: 'KeyD', sound: 'closedHat', name: '닫힌 하이햇' },
  { code: 'KeyF', sound: 'openHat', name: '열린 하이햇' },
];

const keysByCode = new Map();
const padsByCode = new Map();
const heldInputs = new Map();
let instrument = 'grand';
let loadingGrand = true;

function reportAudioError(error) {
  console.error(error);
  audioError.textContent = '소리를 시작하지 못했습니다. 건반이나 패드를 다시 눌러 보세요.';
}

loadGrandSamples().catch((error) => {
  if (instrument === 'grand') reportAudioError(error);
}).finally(() => {
  loadingGrand = false;
  audioLoading.hidden = true;
});

function pressNote(input, note) {
  if (heldInputs.has(input)) return;

  heldInputs.set(input, note);
  note.inputs.add(input);
  if (note.inputs.size === 1) {
    note.button.classList.add('is-pressed');
    audioError.textContent = '';
    recorder.noteOn(note, instrument);
    note.releaseSound = playSound(instrument, note.sound, reportAudioError);
  }
}

function releaseNote(input) {
  const note = heldInputs.get(input);
  if (!note) return;

  heldInputs.delete(input);
  note.inputs.delete(input);
  if (note.inputs.size === 0) {
    note.button.classList.remove('is-pressed');
    recorder.noteOff(note);
    note.releaseSound();
    note.releaseSound = undefined;
  }
}

function releaseAllNotes() {
  for (const input of heldInputs.keys()) releaseNote(input);
}

function createControl({ code, sound, name = sound.replace('#', '♯'), offset }, container, controls) {
  const button = document.createElement('button');
  const key = code.slice(-1);
  button.type = 'button';
  button.className = container === pads ? 'pad' : offset ? 'key key--black' : 'key key--white';
  button.setAttribute('aria-keyshortcuts', key);
  if (offset) button.style.setProperty('--offset', offset);

  const label = document.createElement('span');
  label.className = 'sound-name';
  label.textContent = name;
  const shortcut = document.createElement('kbd');
  shortcut.textContent = key;
  shortcut.setAttribute('aria-hidden', 'true');
  button.append(label, shortcut);

  const note = { button, sound, label, name, inputs: new Set() };
  controls.set(code, note);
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

for (const key of layout) createControl(key, keyboard, keysByCode);
for (const pad of drumLayout) createControl(pad, pads, padsByCode);

for (const button of instrumentButtons) {
  button.addEventListener('click', () => {
    const selected = button.dataset.instrument;
    if (selected === instrument) return;

    releaseAllNotes();
    instrument = selected;
    audioError.textContent = '';
    audioLoading.hidden = instrument !== 'grand' || !loadingGrand;
    keyboardSurface.hidden = instrument === 'drums';
    drumSurface.hidden = instrument !== 'drums';
    for (const key of keysByCode.values()) {
      key.label.textContent = instrument === 'bass' ? bassPitch(key.name) : key.name;
    }
    for (const option of instrumentButtons) {
      option.setAttribute('aria-pressed', option === button);
    }
  });
}

window.addEventListener('keydown', (event) => {
  const controls = instrument === 'drums' ? padsByCode : keysByCode;
  const note = controls.get(event.code);
  if (!note || event.defaultPrevented || event.isComposing || event.key === 'Process' ||
      event.ctrlKey || event.altKey || event.metaKey) return;

  const target = event.composedPath()[0];
  if (target instanceof Element &&
      (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;

  event.preventDefault();
  if (!event.repeat) pressNote(event.code, note);
});

window.addEventListener('keyup', (event) => releaseNote(event.code));
window.addEventListener('blur', releaseAllNotes);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAllNotes();
});
