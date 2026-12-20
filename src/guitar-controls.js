const pitchClasses = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const pickKeys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH'];
const fretKeys = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY'],
  ['Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN'],
];
const stringInterval = 18;
const ringDuration = 950;
const lastFret = 5;

export function pitchName(midi) {
  return `${pitchClasses[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

export function guitarSounds(tuning) {
  const sounds = new Set();
  for (const open of tuning) {
    for (let fret = 0; fret <= lastFret; fret++) sounds.add(pitchName(open + fret));
  }
  return Array.from(sounds, (sound) => ({ sound, name: sound.replace('#', '♯') }));
}

function makeButton(className, text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  return button;
}

export function createGuitarControls(surface, tuning, pressNote, releaseNote) {
  const board = surface.querySelector('.fretboard');
  const panel = surface.querySelector('.strum-strings');
  const stringKeys = pickKeys.slice(0, tuning.length);
  const keyboardFrets = new Map();
  const keyboardPicks = new Map();
  const scheduled = new Set();
  let pointer;
  let nextPickAt = 0;

  const heading = document.createElement('div');
  heading.className = 'fret-row fret-head';
  heading.setAttribute('aria-hidden', 'true');
  for (const name of ['줄', '개방', '1', '2', '3', '4', '5', '뮤트']) {
    const cell = document.createElement('span');
    cell.textContent = name;
    heading.append(cell);
  }
  board.append(heading);

  const strings = tuning.map((open, index) => {
    const row = document.createElement('div');
    row.className = 'fret-row';
    const number = tuning.length - index;
    const label = document.createElement('span');
    label.className = 'string-label';
    label.textContent = pitchName(open);
    row.append(label);

    const mute = makeButton('string-mute', '×');
    mute.setAttribute('aria-label', `${number}번 줄 음소거`);
    const pickButton = makeButton('strum-string', `${number}번 줄`);
    pickButton.dataset.string = index;
    pickButton.setAttribute('aria-keyshortcuts', stringKeys[index].slice(-1));
    const shortcut = document.createElement('kbd');
    shortcut.textContent = stringKeys[index].slice(-1);
    shortcut.setAttribute('aria-hidden', 'true');
    pickButton.append(shortcut);
    panel.append(pickButton);

    const string = { selected: 0, fret: 0, held: new Map(), notes: [], mute, pickButton };
    for (let fret = 0; fret <= lastFret; fret++) {
      const sound = pitchName(open + fret);
      const name = sound.replace('#', '♯');
      const button = makeButton('fret', name);
      const position = fret === 0 ? '개방현' : `${fret} 프렛`;
      button.setAttribute('aria-label', `${number}번 줄 ${position} ${name}`);
      const code = fretKeys[fret - 1]?.[index];
      if (code) {
        const key = code.slice(-1);
        const shortcut = document.createElement('kbd');
        shortcut.textContent = key;
        shortcut.setAttribute('aria-hidden', 'true');
        button.append(shortcut);
        button.setAttribute('aria-keyshortcuts', key);
        keyboardFrets.set(code, { string, fret });
      }
      button.addEventListener('click', () => {
        string.selected = fret;
        string.muted = false;
        updateString(string);
      });
      string.notes.push({ button, sound, position: index + '/' + fret, inputs: new Set() });
      row.append(button);
    }
    row.append(mute);
    board.append(row);
    mute.addEventListener('click', () => {
      string.muted = !string.muted;
      updateString(string);
    });
    pickButton.addEventListener('click', (event) => {
      if (event.detail === 0) pick(string);
    });
    return string;
  });

  function damp(string) {
    if (!string.playing) return;
    clearTimeout(string.playing.timer);
    releaseNote(string.playing.input);
    string.playing = undefined;
    string.pickButton.classList.remove('is-pressed');
  }

  function updateString(string) {
    const fret = string.held.size ? Math.max(...string.held.values()) : string.selected;
    if (string.fret !== fret || string.muted) damp(string);
    string.fret = fret;
    for (const [index, { button }] of string.notes.entries()) {
      button.setAttribute('aria-pressed', !string.muted && index === fret);
    }
    string.mute.setAttribute('aria-pressed', Boolean(string.muted));
    string.pickButton.classList.toggle('is-muted', Boolean(string.muted));
    string.pickButton.setAttribute('aria-disabled', Boolean(string.muted));
  }

  function pick(string, held = false) {
    if (string.muted) return;
    damp(string);
    const input = Symbol();
    pressNote(input, string.notes[string.fret]);
    const timer = held ? undefined : setTimeout(() => damp(string), ringDuration);
    string.playing = { input, timer };
    string.pickButton.classList.add('is-pressed');
    return input;
  }

  function clearScheduled() {
    for (const timer of scheduled) clearTimeout(timer);
    scheduled.clear();
    nextPickAt = 0;
  }

  function sweep(indices) {
    for (const index of indices) {
      const string = strings[index];
      if (string.muted) continue;
      const now = performance.now();
      const delay = Math.max(0, nextPickAt - now);
      nextPickAt = now + delay + stringInterval;
      if (!delay) {
        pick(string);
      } else {
        const timer = setTimeout(() => {
          scheduled.delete(timer);
          pick(string);
        }, delay);
        scheduled.add(timer);
      }
    }
  }

  function strum(direction) {
    clearScheduled();
    const indices = strings.map((_, index) => index);
    sweep(direction === 'up' ? indices.reverse() : indices);
  }

  panel.addEventListener('pointerdown', (event) => {
    const button = event.target.closest('[data-string]');
    if (event.button !== 0 || pointer || !button) return;
    clearScheduled();
    pointer = { id: event.pointerId, index: Number(button.dataset.string) };
    panel.setPointerCapture(event.pointerId);
    sweep([pointer.index]);
  });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer?.id) return;
    if (!event.buttons) {
      pointer = undefined;
      return;
    }
    const end = strings.findIndex(({ pickButton }) => event.clientY <= pickButton.getBoundingClientRect().bottom);
    const index = end < 0 ? strings.length - 1 : end;
    const step = Math.sign(index - pointer.index);
    if (!step) return;
    const crossed = [];
    for (let i = pointer.index + step; i !== index + step; i += step) crossed.push(i);
    pointer.index = index;
    sweep(crossed);
  });

  window.addEventListener('pointerup', (event) => {
    if (event.pointerId === pointer?.id) pointer = undefined;
  });

  function cancelPointer(event) {
    if (event.pointerId !== pointer?.id) return;
    pointer = undefined;
    clearScheduled();
    strings.forEach(damp);
  }

  window.addEventListener('pointercancel', cancelPointer);
  for (const button of surface.querySelectorAll('[data-strum]')) {
    button.addEventListener('click', () => strum(button.dataset.strum));
  }
  strings.forEach(updateString);

  return {
    shape() {
      return strings.map(s => s.muted ? -1 : s.selected);
    },
    setShape(shape) {
      strings.forEach((s, i) => {
        s.selected = Math.max(0, shape[i] ?? 0);
        s.muted = shape[i] === -1;
        updateString(s);
      });
    },
    guide(tones = [], mute = []) {
      strings.forEach((s, i) => {
        s.mute.classList.toggle('target-key', mute.includes(i));
        for (const note of s.notes) {
          note.button.classList.toggle('target-key', tones.some(t => t.sound === note.position));
        }
        s.pickButton.classList.toggle('target-key', tones.some(t => t.string === i));
      });
    },
    handles(code) {
      return code === 'ArrowDown' || code === 'ArrowUp' || keyboardFrets.has(code) || stringKeys.includes(code);
    },
    keyDown(code) {
      if (code === 'ArrowDown' || code === 'ArrowUp') {
        strum(code === 'ArrowUp' ? 'up' : 'down');
        return;
      }
      const fret = keyboardFrets.get(code);
      if (fret) {
        fret.string.held.set(code, fret.fret);
        updateString(fret.string);
        return;
      }
      const string = strings[stringKeys.indexOf(code)];
      keyboardPicks.set(code, { string, input: pick(string, true) });
    },
    keyUp(code) {
      const fret = keyboardFrets.get(code);
      if (fret?.string.held.delete(code)) updateString(fret.string);
      const pressed = keyboardPicks.get(code);
      if (pressed) {
        if (pressed.input === pressed.string.playing?.input) damp(pressed.string);
        keyboardPicks.delete(code);
      }
    },
    cancel() {
      clearScheduled();
      const pointerId = pointer?.id;
      pointer = undefined;
      if (pointerId !== undefined && panel.hasPointerCapture(pointerId)) panel.releasePointerCapture(pointerId);
      keyboardPicks.clear();
      for (const string of strings) {
        damp(string);
        string.held.clear();
        updateString(string);
      }
    },
  };
}
