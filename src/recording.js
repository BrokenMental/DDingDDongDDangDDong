import { createTrackHistory } from './track-history.js';
import { bassPitch, playRecording, renderRecording } from './instruments.js';
import { setupRepeatEditor } from './repeat-editor.js';
import { setupTempo } from './tempo.js';
import { trackTiming, validQuantize } from './quantize.js';
import { sliceArrangement } from './playback-range.js';
import { setupTimeline } from './timeline.js';
import { setupPianoRoll } from './piano-roll.js';
import { setupSongs } from './song-manager.js';
import { settings } from './resonance.js';

// Import the original single-song data only when no library exists.
const storageKey = 'DDiiiNGDDoooNG.tracks.v1';
const pitchClasses = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const drumNames = { kick: '킥', snare: '스네어', closedHat: '닫힌 하이햇', openHat: '열린 하이햇' };

function noteHeight({ instrument, sound }) {
  if (instrument === 'drums') return ['kick', 'snare', 'closedHat', 'openHat'].indexOf(sound);
  const pitch = /^([A-G])(#?)(\d+)$/.exec(sound);
  return pitch ? Number(pitch[3]) * 12 + pitchClasses[pitch[1]] + Number(Boolean(pitch[2])) : 0;
}

function validTime(value) {
  return Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 1000));
}

function validEvent(event) {
  return event && typeof event.instrument === 'string' && typeof event.sound === 'string' &&
    validTime(event.start) && validTime(event.duration) && event.duration > 0;
}

function readTracks() {
  try {
    const tracks = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(tracks)) {
      return tracks.filter((track) => track && Number.isSafeInteger(track.id) && typeof track.name === 'string' &&
        validTime(track.offset) && validTime(track.duration) && Array.isArray(track.events) &&
        track.events.every(validEvent)).map(track => ({
          ...track,
          instrument: track.instrument ?? track.events[0]?.instrument ?? 'grand',
          muted: Boolean(track.muted),
          quantize: !track.repeat && validQuantize(track.quantize) ? track.quantize : undefined,
          volume: Number.isInteger(track.volume) && track.volume >= 0 && track.volume <= 150 ? track.volume : 100,
          pan: Number.isInteger(track.pan) && Math.abs(track.pan) <= 100 ? track.pan : 0,
        }));
    }
  } catch (error) {
    console.warn('Could not read saved tracks', error);
  }
  return [];
}

export function setupRecording({ getInstrument, getSounds, selectInstrument, releaseAllNotes, restoreResonance }) {
  const addButton = document.querySelector('[data-add-track]');
  const playButton = document.querySelector('[data-play]');
  const voiceSelect = document.querySelector('#playback-voice');
  const loopInput = document.querySelector('#playback-loop');
  const rangeEnabled = document.querySelector('#range-enabled');
  const rangeFields = document.querySelector('#range-fields');
  const rangeStart = document.querySelector('#range-start');
  const rangeEnd = document.querySelector('#range-end');
  const trackEditor = document.querySelector('.track-editor');
  const modes = document.querySelectorAll('[data-mode-choice]');
  const fold = document.querySelector('#fold-tracks');
  function setFolded(folded) {
    trackEditor.hidden = folded || !tracks.length;
    fold.setAttribute('aria-expanded', String(!folded));
    fold.textContent = folded ? '펼치기' : '접기';
  }
  fold.onclick = () => setFolded(!trackEditor.hidden);
  const trackList = document.querySelector('.track-list');
  const trackTemplate = document.querySelector('#track-row');
  const status = document.querySelector('.recording-status');
  const instrumentNames = new Map(Array.from(document.querySelectorAll('[data-instrument]'), (button) => [button.dataset.instrument, button.textContent]));
  const repeatEditor = setupRepeatEditor({ instrumentNames, getInstrument, getSounds, saveRepeat });
  let tracks = readTracks();
  let history;
  const undo = document.querySelector('#undo');
  const redo = document.querySelector('#redo');
  const tempo = setupTempo(() => {
    renderNotes();
    render();
  }, () => songs.save());
  const openRoll = setupPianoRoll({ getSounds, instrumentNames, tempo, commit: commitRoll });
  const activeEvents = new Map();
  const rows = new Map();
  let nextId;
  let selectedTrack;
  let draft;
  let playback;
  let playbackClock;
  let playbackDuration = 0;
  let playbackOffset = 0;
  let selection;
  let timelineDuration = 4;
  let playheadFrame;
  const timeline = setupTimeline(trackEditor, {
    gridBpm: () => tempo.gridBpm,
    selectRange(start, end) {
      rangeEnabled.checked = true;
      rangeStart.value = start;
      rangeEnd.value = end;
      render();
    },
  });
  const songs = setupSongs({
    getSounds, restore: restoreSong,
    renderAudio(range) {
      const project = range ? sliceArrangement(arrangement(), range.start, range.end) : arrangement();
      project.tracks = project.tracks.filter(({ track }) => track.volume > 0);
      if (!project.tracks.length) return null;
      const { rate } = tempo.session(false);
      return renderRecording(project, voiceSelect.value, rate);
    },
    prepare() {
      tempo.stop();
      releaseAllNotes();
    },
    snapshot(source = tracks) {
      return {
        tracks: source, tempo: tempo.snapshot(), resonance: structuredClone(settings),
        voice: voiceSelect.value, loop: loopInput.checked,
      };
    },
  });

  function restoreSong(song) {
    releaseAllNotes();
    if (!document.querySelector('#repeat-editor').hidden) repeatEditor.close();
    tempo.restore(song.tempo);
    timeline.reset();
    restoreResonance(song.resonance);
    voiceSelect.value = song.voice;
    loopInput.checked = song.loop;
    rangeEnabled.checked = false;
    rangeStart.value = '0';
    rangeEnd.value = '';
    selectedTrack = undefined;
    setFolded(false);
    history = createTrackHistory(song.tracks);
    displayTracks(song.tracks, new Set());
  }

  function displayTracks(next, expanded) {
    const selectedId = selectedTrack?.id;
    tracks = next;
    selectedTrack = tracks.find(track => track.id === selectedId);
    nextId = tracks.reduce((latest, track) => Math.max(latest, track.id), 0) + 1;
    rows.clear();
    trackList.replaceChildren();
    for (const track of tracks) {
      addRow(track, expanded.has(track.id));
    }
    renderNotes();
    render();
  }

  function arrangement(exclude) {
    const recorded = tracks.filter(track => track !== exclude && track.events.length)
      .map(track => trackTiming(track, tempo.gridBpm));
    return {
      tracks: recorded.filter(({ track }) => !track.muted),
      duration: recorded.reduce((latest, track) => Math.max(latest, track.offset + track.duration), 0),
    };
  }

  function updateRange(project, busy) {
    if (!project.duration) rangeEnabled.checked = false;
    rangeEnabled.disabled = busy || !project.duration;
    rangeFields.hidden = !rangeEnabled.checked;
    rangeStart.disabled = rangeEnd.disabled = busy;
    selection = undefined;
    let error = '';
    if (rangeEnabled.checked) {
      const start = rangeStart.valueAsNumber;
      const useSongEnd = rangeEnd.value === '' && !rangeEnd.validity.badInput;
      const end = useSongEnd ? project.duration : rangeEnd.valueAsNumber;
      if (!(start >= 0 && end - start >= 0.05 - 1e-9 && end <= project.duration + 1e-9)) {
        error = '곡 안에서 0.05초 이상 선택하세요. 끝을 비우면 곡 끝까지 선택됩니다.';
      } else if (!sliceArrangement(project, start, end).tracks.length) {
        error = '선택 구간에 재생할 음이 없습니다. 구간과 음소거를 확인하세요.';
      } else {
        selection = { start, end };
        trackEditor.style.setProperty('--range-start', start / timelineDuration * 100 + '%');
        trackEditor.style.setProperty('--range-end', end / timelineDuration * 100 + '%');
      }
    }
    trackEditor.classList.toggle('has-range', Boolean(selection && !draft));
    songs.setRange(selection, rangeEnabled.checked);
    return error;
  }

  for (const control of [rangeEnabled, rangeStart, rangeEnd]) {
    control.addEventListener('input', render);
  }

  function render() {
    const project = arrangement();
    const busy = Boolean(draft || playback);
    timeline.setEditable(!busy, project.duration);
    const rangeError = updateRange(project, busy);
    tempo.setBusy(busy);
    songs.setBusy(busy);
    for (const button of modes) button.disabled = busy;
    addButton.disabled = busy;
    undo.disabled = busy || !history.canUndo;
    redo.disabled = busy || !history.canRedo;
    repeatEditor.setBusy(busy);
    playButton.setAttribute('aria-pressed', String(Boolean(playback && !draft)));
    playButton.textContent = playback && !draft ? '재생 정지' : '재생';
    playButton.disabled = Boolean(draft) || (!playback && (!project.tracks.length || Boolean(rangeError)));
    loopInput.disabled = busy || !project.tracks.length;
    voiceSelect.disabled = loopInput.disabled || !project.tracks.some(({ events }) => events.some(({ instrument }) => instrument !== 'drums'));
    fold.hidden = !tracks.length;
    fold.disabled = Boolean(draft);
    trackEditor.hidden = !tracks.length || fold.getAttribute('aria-expanded') === 'false';
    for (const [track, row] of rows) {
      const selected = track === selectedTrack;
      const recording = track === draft?.track;
      const record = row.querySelector('[data-track-record]');
      const recordLabel = recording ? '녹음 종료' : track.events.length ? '다시 녹음' : '녹음';
      row.classList.toggle('is-selected', selected);
      row.classList.toggle('is-recording', recording);
      row.querySelector('[data-track-select]').setAttribute('aria-pressed', selected);
      record.textContent = recordLabel;
      record.setAttribute('aria-label', `${track.name} ${recordLabel}`);
      row.querySelector('[data-track-repeat]').hidden = !track.repeat;
      row.querySelector('[data-track-roll]').hidden = Boolean(track.repeat);
      row.querySelector('.quantize').hidden = !track.events.length || Boolean(track.repeat);
      const division = row.querySelector('[data-division]');
      division.value = track.quantize?.division ?? 0;
      const strength = row.querySelector('[data-strength]');
      strength.value = track.quantize?.strength ?? 100;
      strength.previousElementSibling.value = strength.value + '%';
      strength.setAttribute('aria-valuetext', strength.value + '%');
      row.querySelector('[data-quantize-state]').textContent = track.quantize
        ? division.selectedOptions[0].textContent + ' · ' + strength.value + '%' : '꺼짐';
      for (const control of row.querySelectorAll('button, input, select')) {
        control.disabled = control.closest('.track-mix, [data-mix]') ? recording : busy && !(recording && control === record);
      }
      strength.disabled = busy || !track.quantize;
    }

    if (draft) {
      if (!draft.elapsed) status.textContent = '녹음 준비 중';
      else status.textContent = recordingLabel();
    } else if (playback) {
      status.textContent = loopInput.checked ? '반복 재생 중' : '재생 중';
    } else {
      const summary = tracks.length ? `${tracks.length}개 트랙 · ${project.duration.toFixed(1)}초` : '아래에서 악기를 고른 뒤 트랙을 추가하세요.';
      status.textContent = rangeError || (selection ? summary + ' · 선택 ' + (selection.end - selection.start).toFixed(2) + '초' : summary);
    }
    cancelAnimationFrame(playheadFrame);
    updatePlayhead();
  }

  function navigate(direction) {
    if (draft || playback || timeline.dragging || document.querySelector('dialog[open]')) return;
    const next = history[direction](songs.save);
    if (!next) return;
    if (next.length && !tracks.length) setFolded(false);
    if (!document.querySelector('#repeat-editor').hidden) repeatEditor.close();
    const expanded = new Set(tracks
      .filter(track => !rows.get(track).querySelector('.mix-panel').hidden)
      .map(track => track.id));
    displayTracks(next, expanded);
  }

  undo.onclick = () => navigate('undo');
  redo.onclick = () => navigate('redo');
  window.addEventListener('keydown', event => {
    if (document.querySelector('.recording').hidden) return;
    if (event.defaultPrevented || event.isComposing || event.code !== 'KeyZ' ||
        !(event.ctrlKey || event.metaKey) || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.target.isContentEditable || event.target.closest?.(
      'input:not([type=range],[type=checkbox]), textarea, select, [role=textbox]'
    )) return;
    event.preventDefault();
    if (!event.repeat) navigate(event.shiftKey ? 'redo' : 'undo');
  });

  function save(refreshNotes = true) {
    history.record(tracks);
    songs.save();
    if (refreshNotes) renderNotes();
    render();
  }

  function commitRoll(track, changes) {
    const updated = { ...track, ...changes };
    if (!songs.save(tracks.map(item => item === track ? updated : item))) return false;
    Object.assign(track, changes);
    history.record(tracks);
    renderNotes();
    render();
    return true;
  }

  function renderNotes(minimumDuration = 0) {
    timelineDuration = Math.max(4, Math.ceil(arrangement().duration), Math.ceil(minimumDuration));
    timeline.resize(timelineDuration);
    for (const track of tracks) {
      const row = rows.get(track);
      const lane = row.querySelector('.track-notes');
      row.querySelector('[data-track-instrument]').textContent = instrumentNames.get(trackInstrument(track));
      lane.classList.toggle('is-muted', track.muted);
      lane.setAttribute('aria-label', `${track.name} ${track.repeat ? '반복음' : '녹음 노트'} ${track.events.length}개`);
      const { events, offset } = trackTiming(track, tempo.gridBpm);
      const heights = events.map(noteHeight);
      const highest = heights.reduce((peak, value) => Math.max(peak, value), -Infinity);
      const lowest = heights.reduce((floor, value) => Math.min(floor, value), Infinity);
      const notes = events.map((event, index) => {
        const note = document.createElement('span');
        const start = offset + event.start;
        const label = drumNames[event.sound] ?? event.sound.replace('#', '♯');
        note.className = 'recorded-note';
        note.dataset.instrumentKind = event.instrument;
        note.textContent = label;
        note.title = `${label} · 시작 ${start.toFixed(2)}초 · 길이 ${event.duration.toFixed(2)}초`;
        if (track.quantize) note.title += ' · 원래 시작 ' + (track.offset + track.events[index].start).toFixed(2) + '초';
        note.style.left = `${start / timelineDuration * 100}%`;
        note.style.width = `${event.duration / timelineDuration * 100}%`;
        note.style.setProperty('--note-y', highest === lowest ? 0.5 : (highest - heights[index]) / (highest - lowest));
        return note;
      });
      lane.querySelector('.track-clips').replaceChildren(...notes);
    }
  }

  function recordingLabel() {
    return draft.track.name + (draft.backing && playback ? ' · 반주와 함께 녹음 중' : ' · 녹음 중');
  }

  function updatePlayhead() {
    const clock = draft?.elapsed ?? playbackClock;
    trackEditor.classList.toggle('has-playhead', Boolean(clock));
    if (!clock) return;

    const elapsed = clock();
    if (draft?.timing.lead) {
      const remaining = Math.min(4, Math.ceil(-elapsed / draft.timing.rate / draft.timing.beat));
      const text = remaining > 0 ? '녹음 시작까지 ' + remaining + '박' : recordingLabel();
      if (status.textContent !== text) status.textContent = text;
    }
    let position = Math.max(0, elapsed);
    if (draft && position > timelineDuration) renderNotes(position);
    if (!draft && loopInput.checked && playbackDuration) position %= playbackDuration;
    if (!draft) position = playbackOffset + Math.min(position, playbackDuration);
    timeline.follow(position);
    trackEditor.style.setProperty('--playhead', `${Math.min(position / timelineDuration * 100, 100)}%`);
    playheadFrame = requestAnimationFrame(updatePlayhead);
  }

  function trackInstrument(track) {
    const instrument = track.instrument ?? track.events[0]?.instrument;
    return instrumentNames.has(instrument) ? instrument : 'grand';
  }

  function chooseTrack(track) {
    selectedTrack = track;
    if (track) selectInstrument(trackInstrument(track));
    render();
  }

  function addRow(track, expanded = false) {
    const row = trackTemplate.content.firstElementChild.cloneNode(true);
    const panel = row.querySelector('.mix-panel');
    const toggle = row.querySelector('[data-mix]');
    panel.id = 'mix-' + track.id;
    toggle.setAttribute('aria-controls', panel.id);
    function showPanel(open) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    }
    showPanel(expanded);
    toggle.onclick = () => showPanel(panel.hidden);
    const name = row.querySelector('[data-track-name]');
    const offset = row.querySelector('[data-track-offset]');
    const mute = row.querySelector('[data-track-mute]');
    const remove = row.querySelector('[data-track-delete]');
    const select = row.querySelector('[data-track-select]');
    const record = row.querySelector('[data-track-record]');
    const repeat = row.querySelector('[data-track-repeat]');
    const roll = row.querySelector('[data-track-roll]');
    const division = row.querySelector('[data-division]');
    const strength = row.querySelector('[data-strength]');
    const volume = row.querySelector('[data-track-volume]');
    const pan = row.querySelector('[data-track-pan]');
    const reset = row.querySelector('[data-track-reset]');
    rows.set(track, row);

    division.addEventListener('change', () => {
      track.quantize = Number(division.value)
        ? { division: Number(division.value), strength: strength.valueAsNumber } : undefined;
      save();
    });
    strength.addEventListener('input', () => {
      track.quantize.strength = strength.valueAsNumber;
      renderNotes();
      render();
    });
    strength.addEventListener('change', () => save(false));

    function showMix() {
      const position = track.pan === 0 ? '중앙' : (track.pan < 0 ? '왼쪽 ' : '오른쪽 ') + Math.abs(track.pan);
      for (const [slider, value, text] of [[volume, track.volume, track.volume + '%'], [pan, track.pan, position]]) {
        slider.value = value;
        slider.previousElementSibling.value = text;
        slider.setAttribute('aria-valuetext', text);
      }
    }

    function updateMix() {
      track.volume = volume.valueAsNumber;
      track.pan = pan.valueAsNumber;
      showMix();
      playback?.updateTrack(track);
    }

    showMix();
    for (const slider of [volume, pan]) {
      slider.addEventListener('input', updateMix);
      slider.addEventListener('change', () => save(false));
    }
    reset.addEventListener('click', () => {
      volume.value = 100;
      pan.value = 0;
      updateMix();
      save(false);
    });

    function updateLabels() {
      row.setAttribute('aria-label', track.name);
      division.setAttribute('aria-label', track.name + ' 박자 보정 간격');
      strength.setAttribute('aria-label', track.name + ' 박자 보정 강도');
      volume.setAttribute('aria-label', track.name + ' 음량');
      pan.setAttribute('aria-label', track.name + ' 좌우 위치');
      reset.setAttribute('aria-label', track.name + ' 음량과 좌우 위치 초기화');
      remove.setAttribute('aria-label', `${track.name} 삭제`);
      select.setAttribute('aria-label', `${track.name} 선택`);
      repeat.setAttribute('aria-label', `${track.name} 반복 편집`);
      roll.setAttribute('aria-label', track.name + ' 피아노 롤');
    }

    name.value = track.name;
    offset.value = track.offset;
    mute.checked = track.muted;
    updateLabels();
    select.addEventListener('click', () => chooseTrack(track));
    record.addEventListener('click', () => recordTrack(track));
    repeat.addEventListener('click', () => repeatEditor.open(track, repeat));
    roll.addEventListener('click', () => {
      releaseAllNotes();
      openRoll(track, trackInstrument(track));
    });
    name.addEventListener('change', () => {
      track.name = name.value.trim() || `트랙 ${track.id}`;
      name.value = track.name;
      updateLabels();
      save();
    });
    offset.addEventListener('change', () => {
      track.offset = validTime(offset.valueAsNumber) ? offset.valueAsNumber : track.offset;
      offset.value = track.offset;
      save();
    });
    mute.addEventListener('change', () => {
      track.muted = mute.checked;
      save();
    });
    remove.addEventListener('click', () => {
      repeatEditor.closeFor(track);
      const index = tracks.indexOf(track);
      tracks.splice(index, 1);
      const neighbor = tracks[index] ?? tracks[index - 1];
      rows.delete(track);
      row.remove();
      if (track === selectedTrack) chooseTrack(neighbor);
      save();
      (rows.get(neighbor)?.querySelector('[data-track-select]') ?? addButton).focus();
    });
    trackList.append(row);
  }

  function finishPlayback() {
    if (!draft) tempo.stop();
    playback = undefined;
    playbackClock = undefined;
    render();
  }

  function playbackError(error) {
    console.error(error);
    if (draft && !draft.elapsed) draft = undefined;
    renderNotes();
    finishPlayback();
    if (!draft) status.textContent = '연주를 재생할 수 없습니다. 다시 시도해 주세요.';
  }

  function endEvent(event, end) {
    event.duration = Math.max(0.001, end - event.start);
  }

  function finishRecording() {
    tempo.stop();
    playback?.stop();
    playback = undefined;
    playbackClock = undefined;
    const { track, events, elapsed } = draft;
    const end = elapsed?.() ?? 0;
    for (const event of activeEvents.values()) endEvent(event, end);
    activeEvents.clear();
    draft = undefined;
    if (!events.length) {
      renderNotes();
      render();
      return;
    }

    const offset = Math.min(track.offset, events[0].start);
    track.duration = events.reduce((latest, event) => Math.max(latest, event.start + event.duration), end) - offset;
    track.offset = offset;
    track.events = events.map((event) => ({ ...event, start: event.start - offset }));
    track.instrument = events[0].instrument;
    delete track.repeat;
    delete track.quantize;
    rows.get(track).querySelector('[data-track-offset]').value = offset;
    save();
  }

  function appendTrack({ name, instrument = getInstrument(), events = [], duration = 0, repeat } = {}) {
    const id = nextId++;
    const track = { id, name: name ?? `트랙 ${id}`, instrument, offset: 0, muted: false, volume: 100, pan: 0, events, duration, repeat };
    tracks.push(track);
    setFolded(false);
    addRow(track);
    return track;
  }

  function saveRepeat(target, repeat) {
    const { instrument, sound, interval, count } = repeat;
    const noteLength = Math.min(0.25, interval * 0.75);
    const events = Array.from({ length: count }, (_, index) => ({ instrument, sound, start: index * interval, duration: noteLength }));
    const duration = count * interval;
    const name = `${drumNames[sound] ?? sound.replace('#', '♯')} 반복`;
    const track = target ?? appendTrack({ name, instrument, events, duration, repeat });
    if (target) Object.assign(track, { instrument, events, duration, repeat });
    chooseTrack(track);
    save();
  }

  addButton.addEventListener('click', () => {
    const track = appendTrack();
    chooseTrack(track);
    save();
  });

  function recordTrack(track) {
    if (draft) {
      if (draft.track === track) finishRecording();
      return;
    }
    if (playback) return;

    repeatEditor.closeFor(track);
    if (track !== selectedTrack) chooseTrack(track);
    const backing = arrangement(track);
    const timing = tempo.session(true);
    draft = { track, events: [], timing, backing: backing.tracks.length > 0 };
    playback = playRecording(backing, {
      loop: false,
      voice: voiceSelect.value,
      rate: timing.rate,
      lead: timing.lead,
      onStart(elapsed, context, startAt) {
        timing.start(context, startAt);
        draft.elapsed = elapsed;
        render();
      },
    }, finishPlayback, playbackError);
    render();
  }

  playButton.addEventListener('click', () => {
    if (playback) {
      playback.stop();
      finishPlayback();
    } else {
      const project = selection ? sliceArrangement(arrangement(), selection.start, selection.end) : arrangement();
      playbackOffset = selection?.start ?? 0;
      const timing = tempo.session(false, loopInput.checked ? Infinity : project.duration);
      playbackDuration = project.duration;
      playback = playRecording(project, {
        loop: loopInput.checked,
        voice: voiceSelect.value,
        rate: timing.rate,
        lead: 0,
        onStart(elapsed, context, startAt) {
          timing.start(context, startAt);
          playbackClock = elapsed;
          render();
        },
      }, finishPlayback, playbackError);
      render();
    }
  });

  loopInput.onchange = voiceSelect.onchange = () => songs.save();
  restoreSong(songs.initial);

  return {
    leaveComposer() {
      tempo.stop();
      timeline.cancel();
    },
    saveSong: () => songs.save(),
    noteOn(note, instrument) {
      if (!draft?.elapsed || (draft.timing.lead && draft.elapsed() < 0)) return;
      const sound = instrument === 'bass' ? bassPitch(note.sound) : note.sound;
      const event = { instrument, sound, start: Math.max(0, draft.elapsed()), duration: 0 };
      draft.events.push(event);
      activeEvents.set(note, event);
    },
    noteOff(note) {
      const event = activeEvents.get(note);
      if (!event) return;
      endEvent(event, draft.elapsed());
      activeEvents.delete(note);
    },
  };
}
