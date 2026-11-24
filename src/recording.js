import { playRecording } from './instruments.js';

export function setupRecording() {
  const recordButton = document.querySelector('[data-record]');
  const playButton = document.querySelector('[data-play]');
  const voiceSelect = document.querySelector('#playback-voice');
  const loopInput = document.querySelector('#playback-loop');
  const status = document.querySelector('.recording-status');
  const activeEvents = new Map();
  let draft;
  let recording;
  let stopPlayback;

  function render() {
    recordButton.textContent = draft ? '녹음 종료' : '녹음';
    recordButton.disabled = Boolean(stopPlayback);
    playButton.textContent = stopPlayback ? '재생 정지' : '재생';
    playButton.disabled = Boolean(draft) || !recording;
    loopInput.disabled = Boolean(draft || stopPlayback) || !recording;
    voiceSelect.disabled = loopInput.disabled || !recording?.events.some(({ instrument }) => instrument !== 'drums');

    if (draft) {
      status.textContent = '녹음 중';
    } else if (stopPlayback) {
      status.textContent = loopInput.checked ? '반복 재생 중' : '재생 중';
    } else if (recording) {
      status.textContent = `${recording.events.length}개 이벤트 · ${recording.duration.toFixed(1)}초`;
    } else {
      status.textContent = '녹음된 연주가 없습니다.';
    }
  }

  function endEvent(event, end) {
    event.duration = Math.max(0.001, end - event.start);
  }

  recordButton.addEventListener('click', () => {
    if (draft) {
      const end = (performance.now() - draft.startedAt) / 1000;
      for (const event of activeEvents.values()) endEvent(event, end);
      activeEvents.clear();
      if (draft.events.length) {
        const lastEnd = draft.events.reduce((latest, event) => Math.max(latest, event.start + event.duration), end);
        recording = { events: draft.events, duration: lastEnd };
        voiceSelect.value = '';
      }
      draft = undefined;
    } else {
      draft = { startedAt: performance.now(), events: [] };
    }
    render();
  });

  function finishPlayback() {
    stopPlayback = undefined;
    render();
  }

  playButton.addEventListener('click', () => {
    if (stopPlayback) {
      stopPlayback();
      finishPlayback();
    } else {
      stopPlayback = playRecording(recording, { loop: loopInput.checked, voice: voiceSelect.value }, finishPlayback, (error) => {
        finishPlayback();
        console.error(error);
        status.textContent = '녹음을 재생할 수 없습니다. 다시 시도해 주세요.';
      });
      render();
    }
  });

  render();

  return {
    noteOn(note, instrument) {
      if (!draft) return;
      const start = (performance.now() - draft.startedAt) / 1000;
      const event = { instrument, sound: note.sound, start, duration: 0 };
      draft.events.push(event);
      activeEvents.set(note, event);
    },
    noteOff(note) {
      const event = activeEvents.get(note);
      if (!event) return;
      endEvent(event, (performance.now() - draft.startedAt) / 1000);
      activeEvents.delete(note);
    },
  };
}
