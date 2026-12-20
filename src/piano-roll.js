import { playRecording } from './instruments.js';
import { trackTiming } from './quantize.js';
import { copyPhrase, editedTake, pastePhrase, rollTime } from './roll-timing.js';

const rowHeight = 26;
const keyWidth = 76;
const seconds = value => Number(value.toFixed(4));

export function setupPianoRoll({ getSounds, instrumentNames, tempo, commit }) {
  const dialog = document.querySelector('#piano-roll');
  const field = id => dialog.querySelector('#roll-' + id);
  const board = field('board');
  const scroll = board.parentElement;
  const part = field('part');
  const grid = field('grid');
  const selection = field('selection');
  const pitch = field('pitch');
  const start = field('start');
  const length = field('length');
  const remove = field('delete');
  const preview = field('preview');
  const status = field('status');
  const history = [];
  const multi = field('multi');
  const copy = field('copy');
  const paste = field('paste');
  const position = field('position');
  const marker = document.createElement('div');
  marker.className = 'roll-position';
  let picked = new Set();
  let clipboard;
  let track, events, selected, sounds, beat, scale, drag, playback;

  function step() {
    return Number(grid.value) ? beat / Number(grid.value) : 0;
  }

  function stop() {
    playback?.stop();
    playback = undefined;
    preview.textContent = '미리 듣기';
  }

  function remember() {
    stop();
    history.push(structuredClone({ events, picked, part: part.value, position: position.value }));
    if (history.length > 50) history.shift();
  }

  function choose(notes) {
    picked = new Set(notes);
    selected = picked.size === 1 ? picked.values().next().value : undefined;
  }

  function refreshSelection(notes) {
    choose(notes);
    for (const button of board.querySelectorAll('.roll-note')) {
      button.setAttribute('aria-pressed', String(picked.has(events[Number(button.dataset.index)])));
    }
    showFields();
  }

  function toggleNote(note) {
    if (picked.has(note)) picked.delete(note);
    else picked.add(note);
    refreshSelection(picked);
  }

  function showPosition() {
    const x = position.valueAsNumber * scale;
    marker.hidden = !Number.isFinite(x) || x < 0 || keyWidth + x >= parseFloat(board.style.width);
    if (!marker.hidden) marker.style.left = keyWidth + x + 'px';
  }
  function setPosition(time) {
    position.value = Number(time.toFixed(9));
    showPosition();
  }
  position.oninput = showPosition;

  function showFields() {
    for (const control of [pitch, start, length]) control.disabled = !selected;
    selection.disabled = field('all').disabled = !selection.options.length;
    remove.disabled = copy.disabled = field('clear').disabled = !picked.size;
    remove.textContent = picked.size > 1 ? picked.size + '음 삭제' : '음 삭제';
    paste.disabled = clipboard?.instrument !== part.value;
    paste.textContent = clipboard ? '붙여넣기 (' + clipboard.notes.length + ')' : '붙여넣기';
    paste.title = clipboard ? instrumentNames.get(clipboard.instrument) + ' 트랙에 붙여넣기' : '먼저 음을 복사하세요.';
    pitch.value = selected?.sound ?? '';
    start.value = selected ? seconds(selected.start) : '';
    length.value = selected ? seconds(selected.duration) : '';
    selection.value = events.indexOf(selected);
    field('undo').disabled = !history.length;
    preview.disabled = !events.length;
    status.textContent = '트랙 시작 기준 · 전체 ' + events.length + '음 · 선택 ' + picked.size + '음';
  }

  function place(button, event) {
    const index = sounds.findIndex(item => item.sound === event.sound);
    button.style.top = (index + 1) * rowHeight + 1 + 'px';
    button.style.left = keyWidth + event.start * scale + 'px';
    button.style.width = Math.max(16, event.duration * scale) + 'px';
    button.title = sounds[index].name + ' · ' + seconds(event.start) + '초 · 길이 ' + seconds(event.duration) + '초';
    button.setAttribute('aria-label', button.title);
    button.firstElementChild.textContent = sounds[index].name;
    button.setAttribute('aria-pressed', String(picked.has(event)));
  }

  function draw(reveal = false) {
    // The focused note is about to be replaced. Keep shortcuts inside the editor.
    if (board.contains(document.activeElement)) scroll.focus({ preventScroll: true });
    const end = events.reduce((last, event) => Math.max(last, event.start + event.duration), track.duration);
    const beats = Math.max(12, Math.ceil(end / beat) + 4);
    scale = Math.min(112 / beat, 10000000 / (beats * beat));
    board.style.width = keyWidth + beats * beat * scale + 'px';
    board.style.setProperty('--beat', beat * scale + 'px');
    board.style.setProperty('--step', (step() || beat) * scale + 'px');
    board.replaceChildren();
    const ruler = document.createElement('div');
    ruler.className = 'roll-ruler';
    const corner = document.createElement('b');
    corner.textContent = '초';
    ruler.append(corner);
    const stride = Math.max(1, Math.ceil(beats / 500));
    for (let i = 0; i < beats; i += stride) {
      const mark = document.createElement('span');
      mark.textContent = seconds(i * beat);
      mark.style.left = keyWidth + i * beat * scale + 'px';
      ruler.append(mark);
    }
    board.append(ruler);
    for (const item of sounds) {
      const lane = document.createElement('div');
      lane.className = 'roll-lane';
      if (item.sound.includes('#')) lane.classList.add('sharp');
      const label = document.createElement('b');
      label.textContent = item.name;
      lane.append(label);
      board.append(lane);
    }
    selection.replaceChildren();
    let active;
    events.forEach((event, i) => {
      if (event.instrument !== part.value) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'roll-note';
      button.dataset.index = i;
      button.append(document.createElement('span'), document.createElement('i'));
      place(button, event);
      selection.add(new Option(button.title, i));
      board.append(button);
      if (picked.has(event) && (!active || event.start < events[active.dataset.index].start)) active = button;
    });
    board.append(marker);
    showPosition();
    showFields();
    if (reveal && active) {
      scroll.scrollLeft = Math.max(0, active.offsetLeft - keyWidth - 50);
      scroll.scrollTop = active.offsetTop - scroll.clientHeight / 2;
    }
  }

  function showPart(notes) {
    sounds = [...getSounds(part.value)].reverse();
    for (const note of events) {
      if (note.instrument === part.value && !sounds.some(item => item.sound === note.sound)) {
        sounds.push({ sound: note.sound, name: note.sound });
      }
    }
    pitch.replaceChildren(...sounds.map(item => new Option(item.name, item.sound)));
    choose(notes ?? events.filter(item => item.instrument === part.value).slice(0, 1));
    scroll.scrollLeft = scroll.scrollTop = 0;
    draw(true);
  }

  function add(sound, time, reveal) {
    remember();
    choose([{ instrument: part.value, sound, start: rollTime(time, step()), duration: step() || beat / 2 }]);
    events.push(selected);
    draw(reveal);
  }

  function deleteNote() {
    if (!picked.size) return;
    remember();
    events = events.filter(event => !picked.has(event));
    choose([]);
    draw();
  }

  multi.onclick = () => multi.setAttribute('aria-pressed', String(multi.getAttribute('aria-pressed') !== 'true'));
  field('all').onclick = () => refreshSelection(events.filter(event => event.instrument === part.value));
  field('clear').onclick = () => refreshSelection([]);
  copy.onclick = () => {
    clipboard = { instrument: part.value, ...copyPhrase(events.filter(note => picked.has(note))) };
    setPosition(clipboard.end);
    showFields();
    status.textContent = picked.size + '음을 복사했습니다. 시간 눈금에서 붙여넣을 위치를 바꿀 수 있습니다.';
  };
  paste.onclick = () => {
    const phrase = pastePhrase(clipboard, position.valueAsNumber);
    if (!phrase) {
      status.textContent = '붙여넣을 위치에 0 이상의 초를 입력하세요.';
      position.focus();
      return;
    }
    remember();
    events = events.concat(phrase.notes);
    choose(phrase.notes);
    setPosition(phrase.end);
    draw(true);
  };

  field('add').onclick = () => add(selected?.sound ?? sounds[Math.floor(sounds.length / 2)].sound,
    selected ? selected.start + selected.duration : 0, true);
  remove.onclick = deleteNote;
  field('undo').onclick = () => {
    stop();
    const previous = history.pop();
    events = previous.events;
    part.value = previous.part;
    position.value = previous.position;
    showPart(previous.picked);
  };
  part.onchange = () => showPart();
  grid.onchange = () => draw();
  selection.onchange = () => {
    const note = events[Number(selection.value)];
    if (multi.getAttribute('aria-pressed') === 'true') return toggleNote(note);
    choose([note]);
    draw(true);
  };
  pitch.onchange = () => {
    remember();
    selected.sound = pitch.value;
    draw(true);
  };
  for (const [control, key] of [[start, 'start'], [length, 'duration']]) {
    control.onchange = () => {
      const value = control.valueAsNumber;
      if (!Number.isFinite(value) || !control.validity.valid ||
          !Number.isSafeInteger(Math.round((value + (key === 'start' ? selected.duration : selected.start)) * 1000))) {
        showFields();
        status.textContent = '시각과 길이를 확인하세요.';
        return;
      }
      remember();
      selected[key] = value;
      draw(true);
    };
  }

  board.onpointerdown = event => {
    if (event.button !== 0 || drag) return;
    const button = event.target.closest('.roll-note');
    if (!button) return;
    if (toggleMode(event)) return;
    refreshSelection([events[Number(button.dataset.index)]]);
    board.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId, button, resize: event.target.tagName === 'I',
      x: event.clientX, y: event.clientY, before: { ...selected },
      row: sounds.findIndex(item => item.sound === selected.sound),
    };
  };
  board.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      stop();
      drag.moved = true;
    }
    if (drag.resize) {
      selected.duration = Math.max(step() || 0.001, rollTime(drag.before.duration + dx / scale, step()));
    } else {
      const row = Math.max(0, Math.min(sounds.length - 1, drag.row + Math.round(dy / rowHeight)));
      selected.sound = sounds[row].sound;
      selected.start = Math.abs(dx) < 3 ? drag.before.start : rollTime(drag.before.start + dx / scale, step());
    }
    place(drag.button, selected);
    showFields();
  };
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { moved, before } = drag;
    drag = undefined;
    if (moved) {
      const after = { ...selected };
      Object.assign(selected, before);
      if (event.type === 'pointerup') {
        remember();
        Object.assign(selected, after);
      }
      draw();
    }
  }
  board.onpointerup = board.onpointercancel = board.onlostpointercapture = endDrag;
  function toggleMode(event) {
    return event.shiftKey || event.ctrlKey || event.metaKey || multi.getAttribute('aria-pressed') === 'true';
  }
  board.onclick = event => {
    const button = event.target.closest('.roll-note');
    if (button) {
      const note = events[Number(button.dataset.index)];
      if (!toggleMode(event)) return refreshSelection([note]);
      return toggleNote(note);
    }
    const time = (event.clientX - board.getBoundingClientRect().left - keyWidth) / scale;
    if (event.target.closest('.roll-ruler') && !event.target.matches('b')) {
      setPosition(rollTime(time, step()));
      return;
    }
    if (!event.target.matches('.roll-lane')) return;
    if (toggleMode(event)) return;
    const row = Array.prototype.indexOf.call(board.children, event.target) - 1;
    add(sounds[row].sound, time, false);
  };

  preview.onclick = () => {
    if (playback) return stop();
    const timing = tempo.session(false);
    const take = { ...track, ...editedTake(track, events) };
    const clip = trackTiming(take, tempo.gridBpm);
    const origin = Math.min(track.offset, clip.offset + clip.events[0].start);
    const duration = clip.offset + clip.duration - origin;
    clip.offset -= origin;
    preview.textContent = '듣기 정지';
    playback = playRecording({ tracks: [clip], duration },
      { loop: false, voice: '', rate: timing.rate, lead: 0, onStart() {} },
      stop, () => {
        stop();
        status.textContent = '미리 듣기를 시작하지 못했습니다.';
      });
  };

  field('cancel').onclick = () => dialog.close();
  field('save').onclick = () => {
    stop();
    if (commit(track, editedTake(track, events))) dialog.close();
    else status.textContent = '저장할 수 없습니다. 브라우저 저장 공간을 확인하세요.';
  };
  dialog.onkeydown = event => {
    if (drag || event.target.matches('input, select')) return;
    if (event.key === 'Delete' && !event.repeat) deleteNote();
    const shortcut = { KeyA: 'all', KeyC: 'copy', KeyV: 'paste', KeyZ: 'undo' }[event.code];
    if (shortcut && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (!event.repeat) field(shortcut).click();
    }
  };
  dialog.onclose = () => {
    stop();
    drag = undefined;
    history.length = 0;
  };

  return (target, instrument) => {
    tempo.stop();
    track = target;
    events = structuredClone(track.events);
    position.value = 0;
    multi.setAttribute('aria-pressed', 'false');
    beat = 60 / tempo.gridBpm;
    field('name').textContent = track.name;
    field('quantized').hidden = !track.quantize;
    const parts = new Set([instrument, ...events.map(item => item.instrument)]);
    part.replaceChildren(...Array.from(parts, name => new Option(instrumentNames.get(name) ?? name, name)));
    part.disabled = parts.size === 1;
    dialog.showModal();
    showPart();
  };
}
