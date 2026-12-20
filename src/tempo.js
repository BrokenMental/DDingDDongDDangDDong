import { enableAudio, startClicks } from './instruments.js';

const key = 'dding-tempo-v1';
const valid = value => Number.isInteger(value) && value >= 40 && value <= 240;

export function setupTempo(onGridChange, save) {
  const input = document.querySelector('#bpm');
  const practice = document.querySelector('#practice');
  const click = document.querySelector('#metronome');
  const count = document.querySelector('#count-in');
  const sync = document.querySelector('#sync-tempo');
  const label = document.querySelector('#rate');
  const dots = document.querySelector('#beats').children;
  let bpm = 120;
  let reference = null;
  let stopClicks;
  let frame;
  let generation = 0;

  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (valid(saved?.bpm)) {
      bpm = saved.bpm;
      reference = valid(saved.reference) ? saved.reference : null;
      click.checked = saved.click === true;
      count.checked = saved.count === true;
    }
  } catch { /* Keep the initial tempo if storage is unavailable. */ }

  function display() {
    input.value = bpm;
    sync.checked = reference !== null;
    label.textContent = reference ? '(' + reference + ' 기준 · ' + (bpm / reference).toFixed(2) + '배)' : '';
  }
  display();

  function showBeat(beat) {
    for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('active', i === beat);
  }

  function stop() {
    generation++;
    cancelAnimationFrame(frame);
    stopClicks?.();
    stopClicks = undefined;
    showBeat(-1);
    practice.setAttribute('aria-pressed', 'false');
    practice.textContent = '박자 듣기';
  }

  function start(context, time, duration) {
    const beat = 60 / bpm;
    stopClicks = startClicks(context, time, beat, duration);
    function animate() {
      const elapsed = context.immediate() - time;
      if (elapsed >= duration) {
        showBeat(-1);
        return;
      }
      showBeat(elapsed < 0 ? -1 : Math.floor(elapsed / beat) % 4);
      frame = requestAnimationFrame(animate);
    }
    animate();
  }

  async function preview() {
    stop();
    const id = generation;
    practice.setAttribute('aria-pressed', 'true');
    practice.textContent = '박자 정지';
    try {
      const context = await enableAudio();
      if (id === generation) start(context, context.now(), Infinity);
    } catch {
      if (id === generation) {
        stop();
        label.textContent = '박자를 시작하지 못했습니다.';
      }
    }
  }

  practice.addEventListener('click', () => {
    if (practice.getAttribute('aria-pressed') === 'true') stop();
    else preview();
  });

  for (const control of [input, click, count, sync]) {
    control.addEventListener('change', () => {
      bpm = Math.max(40, Math.min(240, Math.round(input.valueAsNumber || bpm)));
      if (control === sync) reference = sync.checked ? bpm : null;
      display();
      if (control === input || control === sync) onGridChange();
      save();
      if (control === input && practice.getAttribute('aria-pressed') === 'true') preview();
    });
  }

  return {
    stop,
    snapshot() {
      return { bpm, reference, click: click.checked, count: count.checked };
    },
    restore(value) {
      stop();
      bpm = value.bpm;
      reference = value.reference;
      click.checked = value.click;
      count.checked = value.count;
      display();
    },
    get gridBpm() {
      return reference ?? bpm;
    },
    setBusy(busy) {
      for (const control of [input, practice, click, count, sync]) control.disabled = busy;
    },
    session(recording, duration = Infinity) {
      stop();
      const rate = reference ? bpm / reference : 1;
      const lead = recording && count.checked ? 240 / bpm : 0;
      return {
        rate, lead,
        beat: 60 / bpm,
        start(context, startAt) {
          if (lead || click.checked) start(context, startAt - lead, lead + (click.checked ? duration / rate : 0));
        },
      };
    },
  };
}
