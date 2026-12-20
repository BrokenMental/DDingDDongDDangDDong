import { lessons, phrase, demonstration } from './lessons.js';
import { playRecording } from './instruments.js';

// The first ledger line is C4. One diatonic step spans half a staff space.
function noteSymbol({ step, name, beats, beat }, split) {
  const x = 130 + (beat % 4) * 74 + (beat >= 4 && !split ? 300 : 0);
  const y = 110 - step * 8;
  const stem = step < 6 ? 'M9 0v-50' : 'M-9 0v50';
  const width = beats === 4 ? 12 : 9;
  return `<g class="score-note" transform="translate(${x} ${beat >= 4 && split ? 156 : 0})">
    <rect x="-32" y="6" width="64" height="146" rx="12"/>
    <g transform="translate(0 ${y})">
      ${step === 0 ? '<path d="M-17 0H17" stroke="currentColor" stroke-width="1.8"/>' : ''}
      ${beats !== 4 ? '<path d="' + stem + '" stroke="currentColor" stroke-width="2"/>' : ''}
      <ellipse rx="${width}" ry="6.6" transform="rotate(-20)" fill="currentColor" stroke="currentColor" stroke-width="2"/>
      ${beats > 1 ? '<ellipse rx="7" ry="3.5" transform="rotate(-24)" class="hollow"/>' : ''}
    </g>
    <text y="144" text-anchor="middle">${name}</text>
  </g>`;
}

function staff(width, last, second) {
  return `<g transform="translate(0 ${second ? 156 : 0})">
    <path d="${[30, 46, 62, 78, 94].map(y => 'M8 ' + y + 'H' + width).join(' ')}" stroke="#858d9d" stroke-width="1.55"/>
    <path d="M8 30v64 M398 30v64 ${last ? 'M' + (width - 6) + ' 30v64' : ''}" stroke="#313947" stroke-width="2"/>
    ${last ? '<path d="M' + width + ' 30v64" stroke="#313947" stroke-width="5"/>' : ''}
    <path d="M39 87C16 75 48 51 55 74C64 101 16 105 17 74C18 51 61 34 42 6C21 21 51 94 46 111C43 122 28 119 29 110"
      fill="none" stroke="#232838" stroke-width="4.3" stroke-linecap="round"/>
    <circle cx="31" cy="110" r="5" fill="#232838"/>
    ${second ? '' : '<text x="68" y="60">4</text><text x="68" y="92">4</text>'}
  </g>`;
}

export function setupPractice(keys) {
  const field = id => document.getElementById(id);
  const lesson = field('lesson');
  const exercise = field('exercise');
  const listen = field('listen');
  const speed = field('lesson-speed');
  const hints = field('hints');
  const score = field('score');
  const next = field('next-lesson');
  const message = field('lesson-message');
  const narrow = matchMedia('(max-width: 38rem)');
  const controls = new Map(Array.from(keys, ([code, key]) => [key.sound, { button: key.button, key: code.slice(-1) }]));
  let notes;
  let position = 0;
  let misses = 0;
  let playback;
  let frame;
  let playing = 0;

  function draw() {
    const split = narrow.matches;
    const width = split ? 404 : 708;
    // Only the built-in, numeric lesson data and fixed solfège names enter the SVG.
    score.innerHTML = `<svg viewBox="0 0 ${width} ${split ? 312 : 156}" aria-hidden="true">
      ${staff(width - 6, !split, false)}
      ${split ? staff(width - 6, true, true) : ''}
      ${notes.map(note => noteSymbol(note, split)).join('')}
    </svg>`;
    score.setAttribute('aria-label', '높은음자리표 4분의 4박자, ' +
      notes.map(note => note.name + ' ' + note.beats + '박').join(', '));
  }

  function render(wrong = '') {
    const current = playback ? playing : position;
    const target = notes[current];
    score.classList.toggle('with-hints', hints.checked);
    score.querySelectorAll('.score-note').forEach((group, i) => {
      group.classList.toggle('current', i === current);
      group.classList.toggle('done', i < current);
    });
    for (const [pitch, { button }] of controls) {
      button.classList.toggle('target-key', hints.checked && pitch === target?.sound);
      button.classList.toggle('wrong-key', pitch === wrong);
    }
    if (!playback) field('lesson-count').textContent = position + ' / ' + notes.length;
    next.hidden = Boolean(playback || target || exercise.selectedIndex === lessons.length - 1);
    message.classList.toggle('mistake', Boolean(wrong));
    if (!target) {
      message.textContent = '완주했어요! ' + (misses ? '다시 시도한 횟수 ' + misses + '회' : '모든 음을 한 번에 맞혔어요.');
      return;
    }
    const hint = hints.checked ? target.name + ' (' + target.sound + ') · ' + controls.get(target.sound).key + ' 키' : '표시된 음';
    message.textContent = (wrong ? '방금 친 음은 ' + wrong.replace('#', '♯') + '예요. 다시 도전! ' : '') + hint + ' · ' + target.beats + '박';
  }

  function stop() {
    cancelAnimationFrame(frame);
    playback?.stop();
    playback = undefined;
    speed.disabled = false;
    listen.textContent = '▶ 먼저 듣기';
    if (notes) render();
  }

  function restart() {
    stop();
    position = misses = 0;
    const selected = lessons[exercise.selectedIndex];
    notes = phrase(selected);
    field('lesson-tip').textContent = selected.tip;
    draw();
    render();
  }

  lessons.forEach(({ title }, index) => exercise.add(new Option((index + 1) + '. ' + title, index)));
  exercise.onchange = () => {
    exercise.blur();
    restart();
  };
  speed.onchange = () => speed.blur();
  hints.onchange = () => {
    hints.blur();
    render();
  };
  field('restart').onclick = restart;
  next.onclick = () => {
    exercise.selectedIndex++;
    restart();
  };
  narrow.onchange = () => {
    if (!lesson.hidden) {
      draw();
      render();
    }
  };

  listen.onclick = () => {
    if (playback) return stop();
    const bpm = Number(speed.value);
    const clip = demonstration(notes, bpm);
    playing = 0;
    field('lesson-count').textContent = '시범 준비 중';
    speed.disabled = true;
    listen.textContent = '■ 듣기 정지';
    playback = playRecording(clip, {
      voice: '', lead: 0, rate: 1, loop: false,
      onStart(elapsed) {
        let lastBeat = -1;
        function follow() {
          const beat = elapsed() * bpm / 60;
          const index = notes.findIndex(note => note.beat + note.beats > beat);
          // The transport also schedules an effects tail. Resume practice on the last beat boundary.
          if (index < 0) return stop();
          if (Math.floor(beat) !== lastBeat) {
            lastBeat = Math.floor(beat);
            field('lesson-count').textContent = '시범 · ' + (lastBeat % 4 + 1) + ' / 4박';
          }
          if (playing !== index) {
            playing = index;
            render();
          }
          frame = requestAnimationFrame(follow);
        }
        follow();
      },
    }, stop, () => {
      stop();
      message.textContent = '시범을 시작하지 못했습니다. 다시 눌러 주세요.';
    });
    render();
  };

  return {
    open() {
      lesson.hidden = false;
      if (!notes) restart();
      else {
        draw();
        render();
      }
    },
    close() {
      stop();
      lesson.hidden = true;
      for (const { button } of controls.values()) button.classList.remove('target-key', 'wrong-key');
    },
    press(sound) {
      if (lesson.hidden || playback || !notes[position]) return;
      if (notes[position].sound !== sound) {
        misses++;
        render(sound);
        return;
      }
      position++;
      render();
    },
  };
}
