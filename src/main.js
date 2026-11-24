const keyboard = document.querySelector('.keyboard');
const audioError = document.querySelector('.audio-error');

const layout = [
  { code: 'KeyA', name: 'C4', midi: 60 },
  { code: 'KeyW', name: 'C♯4', midi: 61, offset: 1 },
  { code: 'KeyS', name: 'D4', midi: 62 },
  { code: 'KeyE', name: 'D♯4', midi: 63, offset: 2 },
  { code: 'KeyD', name: 'E4', midi: 64 },
  { code: 'KeyF', name: 'F4', midi: 65 },
  { code: 'KeyT', name: 'F♯4', midi: 66, offset: 4 },
  { code: 'KeyG', name: 'G4', midi: 67 },
  { code: 'KeyY', name: 'G♯4', midi: 68, offset: 5 },
  { code: 'KeyH', name: 'A4', midi: 69 },
  { code: 'KeyU', name: 'A♯4', midi: 70, offset: 6 },
  { code: 'KeyJ', name: 'B4', midi: 71 },
  { code: 'KeyK', name: 'C5', midi: 72 },
];

const notesByCode = new Map();
const heldInputs = new Map();
let audioContext;

const attack = 0.012;
const release = 0.06;
const volume = 0.07;

function reportAudioError() {
  audioError.textContent = '소리를 시작하지 못했습니다. 건반을 다시 눌러 보세요.';
}

function startVoice(midi) {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== 'running') {
      audioContext.resume().then(() => { audioError.textContent = ''; }, reportAudioError);
    } else {
      audioError.textContent = '';
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const start = audioContext.currentTime;
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.addEventListener('ended', () => gain.disconnect(), { once: true });
    oscillator.start(start);
    return { oscillator, gain, start };
  } catch {
    reportAudioError();
  }
}

function stopVoice({ oscillator, gain, start }) {
  const now = audioContext.currentTime;
  if (audioContext.state !== 'running') {
    oscillator.stop(now);
    return;
  }

  const level = volume * Math.min(1, (now - start) / attack);
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(level, now);
  gain.gain.linearRampToValueAtTime(0, now + release);
  oscillator.stop(now + release);
}

function pressNote(input, note) {
  if (heldInputs.has(input)) return;

  heldInputs.set(input, note);
  note.inputs.add(input);
  if (note.inputs.size === 1) {
    note.button.classList.add('is-pressed');
    note.voice = startVoice(note.midi);
  }
}

function releaseNote(input) {
  const note = heldInputs.get(input);
  if (!note) return;

  heldInputs.delete(input);
  note.inputs.delete(input);
  if (note.inputs.size === 0) {
    note.button.classList.remove('is-pressed');
    if (note.voice) stopVoice(note.voice);
    note.voice = undefined;
  }
}

function releaseAllNotes() {
  for (const input of heldInputs.keys()) releaseNote(input);
}

for (const { code, name, midi, offset } of layout) {
  const button = document.createElement('button');
  const key = code.slice(-1);
  button.type = 'button';
  button.className = offset ? 'key key--black' : 'key key--white';
  button.setAttribute('aria-keyshortcuts', key);
  if (offset) button.style.setProperty('--offset', offset);

  const label = document.createElement('span');
  label.className = 'key-note';
  label.textContent = name;
  const shortcut = document.createElement('kbd');
  shortcut.textContent = key;
  shortcut.setAttribute('aria-hidden', 'true');
  button.append(label, shortcut);

  const note = { button, midi, inputs: new Set(), voice: undefined };
  notesByCode.set(code, note);
  keyboard.append(button);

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

window.addEventListener('keydown', (event) => {
  const note = notesByCode.get(event.code);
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
