import { lessons, phrase, demonstration, scorePages, practiceRange } from './lessons.js';
import { playRecording } from './instruments.js';

// The first ledger line is C4. One diatonic step spans half a staff space.
function noteSymbol({ step, name, beats, beat }, split) {
  const second = beat % 8 >= 4;
  const x = 125 + (beat % 4) * 73 + (second && !split ? 300 : 0);
  const y = 110 - step * 8;
  const stem = step < 6 ? 'M9 0v-50' : 'M-9 0v50';
  const width = beats === 4 ? 12 : 9;
  const ledger = step === null || step > 0 ? '' :
    '<path d="M-17 110H17' + (step <= -2 ? ' M-17 126H17' : '') + '" stroke="currentColor" stroke-width="1.8"/>';
  const rest = '<path d="M-5 42L5 54L-3 66L5 73Q-11 68 -4 82" stroke="currentColor" stroke-width="4" fill="none"/>';
  const symbol = step === null ? rest : `${ledger}
    <g transform="translate(0 ${y})">
      ${beats !== 4 ? '<path d="' + stem + '" stroke="currentColor" stroke-width="2"/>' : ''}
      ${beats === 0.5 ? '<path d="M8 -50Q24 -39 18 -23Q19 -35 8 -40Z" fill="currentColor"/>' : ''}
      <ellipse rx="${width}" ry="6.6" transform="rotate(-20)" fill="currentColor" stroke="currentColor" stroke-width="2"/>
      ${beats > 1 ? '<ellipse rx="7" ry="3.5" transform="rotate(-24)" class="hollow"/>' : ''}
    </g>`;
  const halfWidth = beats === 0.5 ? 17 : 26;
  return `<g class="score-note" transform="translate(${x} ${second && split ? 174 : 0})">
    <rect x="-${halfWidth}" y="3" width="${halfWidth * 2}" height="168" rx="10"/>
    ${symbol}
    <text y="164" text-anchor="middle">${name}</text>
  </g>`;
}

function staff(width, last, second) {
  return `<g transform="translate(0 ${second ? 174 : 0})">
    <path d="${[30, 46, 62, 78, 94].map(y => 'M8 ' + y + 'H' + width).join(' ')}" stroke="#858d9d" stroke-width="1.55"/>
    <path d="M8 30v64 M398 30v64 M${width} 30v64 ${last ? 'M' + (width - 6) + ' 30v64' : ''}" stroke="#313947" stroke-width="2"/>
    ${last ? '<path d="M' + width + ' 30v64" stroke="#313947" stroke-width="5"/>' : ''}
    <path d="M39 87C16 75 48 51 55 74C64 101 16 105 17 74C18 51 61 34 42 6C21 21 51 94 46 111C43 122 28 119 29 110"
      fill="none" stroke="#232838" stroke-width="4.3" stroke-linecap="round"/>
    <circle cx="31" cy="110" r="5" fill="#232838"/>
    ${second ? '' : '<text x="68" y="60">4</text><text x="68" y="92">4</text>'}
  </g>`;
}

function scoreMarkup(visible, last, split) {
  const width = split ? 404 : 708;
  // Only the built-in, numeric lesson data and fixed solfège names enter the SVG.
  return `<svg viewBox="0 0 ${width} ${split ? 348 : 174}" aria-hidden="true">
    ${staff(width - 6, !split && last, false)}
    ${split ? staff(width - 6, last, true) : ''}
    ${visible.map(note => noteSymbol(note, split)).join('')}
  </svg>`;
}

export function setupPractice(keys) {
  const field = id => document.getElementById(id);
  const lesson = field('lesson');
  const exercise = field('exercise');
  const range = field('lesson-range');
  const sheet = field('sheet');
  const overview = field('open-sheet');
  const listen = field('listen');
  const speed = field('lesson-speed');
  const hints = field('hints');
  const score = field('score');
  const next = field('next-lesson');
  const message = field('lesson-message');
  const narrow = matchMedia('(max-width: 38rem)');
  const controls = new Map(Array.from(keys, ([code, key]) => [key.sound, { button: key.button, key: code.slice(-1) }]));
  let firstBar;
  let pages;
  let notes;
  let displayedPage;
  let position = 0;
  let misses = 0;
  let playback;
  let frame;
  let playing = 0;

  function barLabel(page) {
    const bar = firstBar + page * 2;
    return bar + '–' + (bar + 1) + '마디';
  }

  function draw(page) {
    displayedPage = page;
    const visible = pages[page];
    const last = page === pages.length - 1;
    const split = narrow.matches;
    score.innerHTML = scoreMarkup(visible, last, split);
    score.setAttribute('aria-label', '높은음자리표 4분의 4박자, ' +
      visible.map(note => note.name + ' ' + note.beats + '박').join(', '));
  }

  function render(wrong = '') {
    const current = playback ? playing : position;
    const target = notes[current];
    const page = (target ?? notes.at(-1)).page;
    const first = notes.findIndex(note => note.page === page);
    if (page !== displayedPage) draw(page);
    score.classList.toggle('with-hints', hints.checked);
    score.querySelectorAll('.score-note').forEach((group, i) => {
      group.classList.toggle('current', first + i === current);
      group.classList.toggle('done', first + i < current);
    });
    for (const [pitch, { button }] of controls) {
      button.classList.toggle('target-key', hints.checked && pitch === target?.sound);
      button.classList.toggle('wrong-key', pitch === wrong);
    }
    const bars = pages.length > 1 ? barLabel(page) + ' · ' : '';
    if (!playback) {
      const completed = notes[position - 1]?.count ?? 0;
      field('lesson-count').textContent = bars + completed + ' / ' + notes.at(-1).count;
    }
    const partial = range.value !== '-1';
    next.hidden = Boolean(playback || target || (!partial && exercise.selectedIndex === lessons.length - 1));
    next.textContent = partial ? '전체 연습 →' : '다음 연습 →';
    message.classList.toggle('mistake', Boolean(wrong));
    if (!target) {
      const result = partial ? '구간을 마쳤어요! ' : '완주했어요! ';
      message.textContent = result + (misses ? '다시 시도한 횟수 ' + misses + '회' : '모든 음을 한 번에 맞혔어요.');
      return;
    }
    if (!target.sound) {
      message.textContent = '한 박 쉬세요.';
      return;
    }
    const pause = !playback && notes[current - 1]?.sound === null ? '한 박 쉬고 ' : '';
    const hint = hints.checked ? target.name + ' (' + target.sound + ') · ' + controls.get(target.sound).key + ' 키' : '표시된 음';
    message.textContent = (wrong ? '방금 친 음은 ' + wrong.replace('#', '♯') + '예요. 다시 도전! ' : '') + pause + hint + ' · ' + target.beats + '박';
  }

  function endPreview() {
    cancelAnimationFrame(frame);
    playback?.stop();
    playback = undefined;
    speed.disabled = false;
    listen.textContent = '▶ 먼저 듣기';
  }

  function stop() {
    endPreview();
    render();
  }

  function restart() {
    endPreview();
    position = misses = 0;
    notes = practiceRange(pages, Number(range.value));
    displayedPage = undefined;
    render();
  }

  function chooseLesson() {
    const selected = lessons[exercise.selectedIndex];
    firstBar = selected.firstBar ?? 1;
    pages = scorePages(phrase(selected));
    range.replaceChildren(new Option('전체 ' + pages.length * 2 + '마디', '-1'));
    pages.forEach((_, i) => range.add(new Option(barLabel(i), i)));
    overview.hidden = range.hidden = pages.length === 1;
    field('lesson-tip').textContent = selected.tip;
    restart();
  }

  lessons.forEach(({ title }, index) => exercise.add(new Option((index + 1) + '. ' + title, index)));
  exercise.onchange = () => {
    exercise.blur();
    chooseLesson();
  };
  range.onchange = () => {
    range.blur();
    restart();
  };
  speed.onchange = () => speed.blur();
  hints.onchange = () => {
    hints.blur();
    render();
  };
  field('restart').onclick = restart;
  next.onclick = () => {
    if (range.value !== '-1') {
      range.value = '-1';
      restart();
      return;
    }
    exercise.selectedIndex++;
    chooseLesson();
  };
  narrow.onchange = () => {
    if (!lesson.hidden) {
      displayedPage = undefined;
      render();
    }
  };

  overview.onclick = () => {
    stop();
    field('sheet-title').textContent = lessons[exercise.selectedIndex].title;
    const list = field('sheet-pages');
    list.classList.toggle('with-hints', hints.checked);
    list.replaceChildren(...pages.map((page, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = barLabel(i);
      button.insertAdjacentHTML('beforeend', scoreMarkup(page, i === pages.length - 1, false));
      if (i === displayedPage) button.setAttribute('aria-current', 'true');
      button.onclick = () => {
        sheet.close();
        range.value = String(i);
        restart();
      };
      return button;
    }));
    sheet.showModal();
    sheet.scrollTop = 0;
  };
  field('close-sheet').onclick = () => sheet.close();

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
            const bar = firstBar + notes[index].page * 2 + (lastBeat % 8 >= 4 ? 1 : 0);
            field('lesson-count').textContent = '시범 · ' + bar + '마디 ' + (lastBeat % 4 + 1) + '박';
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
      if (!notes) chooseLesson();
      else {
        displayedPage = undefined;
        render();
      }
    },
    close() {
      endPreview();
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
      // Pitch practice is self-paced. The demonstration observes the actual silence.
      position++;
      while (notes[position]?.sound === null) position++;
      render();
    },
  };
}
