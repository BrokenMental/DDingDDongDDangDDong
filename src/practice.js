import { lessons, phrase, demonstration, scorePages, practiceRange } from './lessons.js';
import { rhythmAttempt, loadProgress, saveProgress, points, addScore, readHistory } from './practice-results.js';
import { playRecording, enableAudio, startClicks } from './instruments.js';

function alteration(mark, x, y) {
  if (!mark) return '';
  const path = {
    '♯': 'M-4 -12v28 M4 -16v28 M-9 -3l18 -5 M-9 8l18 -5',
    '♭': 'M-4 -20V8Q10 0 4 -5Q0 -8 -4 0',
    '♮': 'M-4 -15V7L4 4V-7L-4 -4 M4 4V15',
  }[mark];
  return `<path transform="translate(${x} ${y})" d="${path}" stroke="currentColor" stroke-width="2.6" fill="none"/>`;
}

// The first ledger line is C4. One diatonic step spans half a staff space.
function noteSymbol({ step, name, beats, beat, tones, mark }, split, bass = false) {
  const chord = tones[1];
  const second = beat % 8 >= 4;
  const x = 125 + (beat % 4) * 73 + (second && !split ? 300 : 0) + (mark && beat % 4 === 0 ? 12 : 0);
  const y = (bass ? 14 : 110) - step * 8;
  const stem = step < (bass ? -6 : 6) ? 'M9 0v-50' : 'M-9 0v50';
  const width = beats === 4 ? 12 : 9;
  const ledger = bass || step === null || step > 0 ? '' :
    '<path d="M-17 110H17' + (step <= -2 ? ' M-17 126H17' : '') + '" stroke="currentColor" stroke-width="1.8"/>';
  const rest = '<path d="M-5 42L5 54L-3 66L5 73Q-11 68 -4 82" stroke="currentColor" stroke-width="4" fill="none"/>';
  const symbol = step === null ? rest : `${ledger}
    <g transform="translate(0 ${y})">
      ${alteration(mark, -23, 0)}
      ${beats !== 4 ? '<path d="' + stem + '" stroke="currentColor" stroke-width="2"/>' : ''}
      ${beats === 0.5 ? '<path d="M8 -50Q24 -39 18 -23Q19 -35 8 -40Z" fill="currentColor"/>' : ''}
      <ellipse rx="${width}" ry="6.6" transform="rotate(-20)" fill="currentColor" stroke="currentColor" stroke-width="2"/>
      ${chord ? '<ellipse cy="-16" rx="9" ry="6.6" fill="currentColor"/><ellipse cy="-16" rx="7" ry="3.5" class="hollow"/>' : ''}
      ${beats === 1.5 ? '<circle cx="16" cy="' + (step % 2 ? 0 : -7) + '" r="3" fill="currentColor"/>' : ''}
      ${beats >= 2 ? '<ellipse rx="7" ry="3.5" transform="rotate(-24)" class="hollow"/>' : ''}
    </g>`;
  const halfWidth = beats === 0.5 ? 17 : 26;
  return `<g class="score-note" transform="translate(${x} ${second && split ? 174 : 0})">
    <rect x="-${halfWidth}" y="3" width="${halfWidth * 2}" height="${bass ? 168 : 164}" rx="10"/>
    ${symbol}
    <text y="164" text-anchor="middle">${chord ? name + "·" + chord.name : name}</text>
  </g>`;
}

function staff(width, last, second, bass = false, signature) {
  return `<g transform="translate(0 ${second ? 174 : 0})">
    <path d="${[30, 46, 62, 78, 94].map(y => 'M8 ' + y + 'H' + width).join(' ')}" stroke="#858d9d" stroke-width="1.55"/>
    <path d="M8 30v64 M398 30v64 M${width} 30v64 ${last ? 'M' + (width - 6) + ' 30v64' : ''}" stroke="#313947" stroke-width="2"/>
    ${last ? '<path d="M' + width + ' 30v64" stroke="#313947" stroke-width="5"/>' : ''}
    ${bass ? '<path d="M18 46C19 21 59 26 47 56Q42 71 17 82Q44 63 39 42Q31 23 18 46Z" fill="#232838"/><circle cx="23" cy="46" r="6"/><circle cx="54" cy="38" r="3"/><circle cx="54" cy="54" r="3"/>' : `<path d="M39 87C16 75 48 51 55 74C64 101 16 105 17 74C18 51 61 34 42 6C21 21 51 94 46 111C43 122 28 119 29 110"
      fill="none" stroke="#232838" stroke-width="4.3" stroke-linecap="round"/>
    <circle cx="31" cy="110" r="5" fill="#232838"/>`}
    <g color="#232838">${alteration(signature, 68, signature === '♯' ? 30 : 62)}</g>
    ${second ? '' : `<g transform="translate(${signature ? 16 : 0} 0)"><text x="68" y="60">4</text><text x="68" y="92">4</text></g>`}
  </g>`;
}

function scoreMarkup(visible, last, split, { grandStaff: grand, signature }) {
  if (grand) split = false;
  const width = split ? 404 : 708;
  // Only the built-in, numeric lesson data and fixed solfège names enter the SVG.
  return `<svg viewBox="0 0 ${width} ${grand ? 342 : split ? 348 : 174}" aria-hidden="true">
    ${staff(width - 6, !split && last, false, false, signature)}
    ${split ? staff(width - 6, last, true, false, signature) : ''}
    ${grand ? '<path d="M8 30V262 M398 30V262 M702 30V262" stroke="#313947" stroke-width="2"/><g transform="translate(0 168)">' + staff(width - 6, last, false, true) + '</g>' : ''}
    ${visible.map((note, index) => {
      const symbols = grand ? note.tones.map((tone, i) =>
        `<g data-tone="${i}" transform="translate(0 ${tone.bass ? 168 : 0})">${noteSymbol({ ...tone, beat: note.beat, tones: [] }, false, tone.bass)}</g>`
      ).join('') : noteSymbol(note, split);
      return `<g data-attack="${index}">${symbols}</g>`;
    }).join('')}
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
  const challenge = field('challenge');
  const review = field('review');
  const progress = loadProgress();
  const held = new Set();
  let record;
  let selected;
  let attempt;
  let result;
  let repeating = false;
  let weakPage;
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
    score.innerHTML = scoreMarkup(visible, last, split, selected);
    score.setAttribute('aria-label', (selected.grandStaff ? '높은음자리표와 낮은음자리표' : '높은음자리표') + ' 4분의 4박자, ' +
      visible.map(note => (note.tones.map(t => t.name + ' ' + t.beats + '박').join('와 ') || '쉼')).join(', '));
  }

  function render(wrong = '') {
    const current = playback || attempt ? playing : position;
    const showingResult = result && !attempt && !playback;
    const target = notes[current];
    const page = (target ?? notes.at(-1)).page;
    const first = notes.findIndex(note => note.page === page);
    if (page !== displayedPage) draw(page);
    score.classList.toggle('with-hints', hints.checked);
    score.querySelectorAll('.score-note').forEach(group => {
      const index = first + Number(group.closest('[data-attack]').dataset.attack);
      const tone = notes[index].tones[Number(group.closest('[data-tone]')?.dataset.tone)];
      const sustained = tone && index < current && target && notes[index].beat + tone.beats > target.beat;
      group.classList.toggle('sustaining', !selected.recital && !showingResult && Boolean(sustained));
      group.classList.toggle('current', !showingResult && !selected.recital && index === current);
      group.classList.toggle('done', !selected.recital && index < current);
    });
    for (const [pitch, { button }] of controls) {
      button.classList.toggle('target-key', hints.checked && !showingResult && target?.tones.some(t => t.sound === pitch));
      button.classList.toggle('wrong-key', pitch === wrong);
    }
    const bars = pages.length > 1 ? barLabel(page) + ' · ' : '';
    if (!playback && !attempt) {
      const completed = notes[position - 1]?.count ?? 0;
      field('lesson-count').textContent = bars + completed + ' / ' + notes.at(-1).count;
    }
    const partial = range.value !== '-1';
    weakPage = pages.map((_, i) => i).filter(i => record.errors[i] > 0)
      .sort((a, b) => record.errors[b] - record.errors[a])[0];
    review.hidden = Boolean(playback || attempt || (weakPage === undefined && !repeating));
    review.textContent = repeating ? '반복 끝내기' : weakPage === undefined ? '' : barLabel(weakPage) + ' 반복';
    next.hidden = Boolean(playback || attempt || (target && !result?.perfect) || (!partial && exercise.selectedIndex === lessons.length - 1));
    next.textContent = partial ? '전체 연습 →' : '다음 연습 →';
    message.classList.toggle('mistake', Boolean(wrong));
    if (showingResult) {
      field('lesson-count').textContent = (partial ? '구간 ' : '') + result.score + '점' +
        (partial ? '' : ' · 최고 ' + record.best.score + '점');
      const { timing, length, total, extra } = result;
      message.textContent = '박자 ' + timing + '/' + total + ' · 길이 ' + length + '/' + total +
        (extra ? ' · 추가 입력 ' + extra : '') + (result.perfect ? ' · 성공!' : ' · 다시 도전해 보세요.');
      return;
    }
    if (attempt) {
      message.textContent = '박자에 맞춰 누르고 음표 길이만큼 유지하세요.';
      return;
    }
    if (!target) {
      const result = partial ? '구간을 마쳤어요! ' : '완주했어요! ';
      message.textContent = result + (misses ? '다시 시도한 횟수 ' + misses + '회' : '모든 음을 한 번에 맞혔어요.');
      return;
    }
    if (selected.recital) {
      message.textContent = wrong ? '다시 연주해 보세요.' : '악보만 보고 양손으로 연주하세요.';
      return;
    }
    if (!target.sound) {
      message.textContent = '한 박 쉬세요.';
      return;
    }
    const pause = !playback && notes[current - 1]?.sound === null ? '한 박 쉬고 ' : '';
    const hint = hints.checked ? target.tones.map(t => t.name + ' (' + controls.get(t.sound).key + ') ' + t.beats + '박').join(' + ') : '표시된 음';
    message.textContent = (wrong ? '방금 친 음은 ' + wrong.replace('#', '♯') + '예요. 다시 도전! ' : '') + pause + hint;
  }

  function save() {
    record.position = position;
    record.range = range.value;
    record.misses = misses;
    const i = exercise.selectedIndex;
    progress.index = i;
    progress.records[i] = record;
    exercise.options[i].text = (record.done ? '✓ ' : '') + (i + 1) + '. ' + selected.title;
    if (!saveProgress(progress)) field('lesson-tip').textContent = '저장 공간을 사용할 수 없어 이 창에서만 진도가 유지됩니다.';
  }

  function endPreview() {
    attempt?.stop?.();
    attempt = undefined;
    held.clear();
    listen.disabled = false;
    challenge.textContent = '박자 도전';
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

  function restart(resume = false) {
    endPreview();
    result = undefined;
    position = misses = 0;
    notes = practiceRange(pages, Number(range.value));
    if (resume === true && Number.isInteger(record.position) &&
        record.position >= 0 && record.position <= notes.length && notes[record.position]?.sound !== null) {
      position = record.position;
      misses = Number.isSafeInteger(record.misses) ? record.misses : 0;
    }
    field('lesson-tip').textContent = repeating ? '이 구간을 틀리면 다시 시작합니다. 실수 없이 끝까지 연주하세요.' : selected.tip;
    save();
    displayedPage = undefined;
    render();
  }

  function chooseLesson() {
    repeating = false;
    selected = lessons[exercise.selectedIndex];
    const saved = progress.records[exercise.selectedIndex];
    record = { ...readHistory(saved), done: saved?.done === true, errors: {}, position: saved?.position, misses: saved?.misses };
    hints.disabled = Boolean(selected.recital);
    hints.checked = !selected.recital && progress.hints !== false;
    lesson.classList.toggle('recital', Boolean(selected.recital));
    score.classList.toggle('grand', Boolean(selected.grandStaff));
    firstBar = selected.firstBar ?? 1;
    pages = scorePages(phrase(selected));
    range.replaceChildren(new Option('전체 ' + pages.length * 2 + '마디', '-1'));
    pages.forEach((_, i) => range.add(new Option(barLabel(i), i)));
    overview.hidden = range.hidden = pages.length === 1;
    pages.forEach((_, i) => {
      const errors = saved?.errors?.[i];
      if (Number.isSafeInteger(errors) && errors > 0) record.errors[i] = errors;
    });
    if (Array.from(range.options).some(o => o.value === saved?.range)) range.value = saved.range;
    restart(true);
  }

  lessons.forEach(({ title }, index) => exercise.add(new Option((progress.records[index]?.done === true ? '✓ ' : '') + (index + 1) + '. ' + title, index)));
  if (progress.index >= 0 && progress.index < lessons.length) exercise.selectedIndex = progress.index;
  exercise.onchange = () => {
    exercise.blur();
    chooseLesson();
  };
  range.onchange = () => {
    repeating = false;
    range.blur();
    restart();
  };
  speed.onchange = () => speed.blur();
  hints.onchange = () => {
    hints.blur();
    progress.hints = hints.checked;
    save();
    render();
  };
  field('restart').onclick = restart;
  next.onclick = () => {
    repeating = false;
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
      button.insertAdjacentHTML('beforeend', scoreMarkup(page, i === pages.length - 1, false, selected));
      if (i === displayedPage) button.setAttribute('aria-current', 'true');
      button.onclick = () => {
        repeating = false;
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
    endPreview();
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

  const journal = field('journal');
  const journalLesson = field('journal-lesson');
  function showHistory() {
    const { best, attempts, history } = readHistory(progress.records[journalLesson.selectedIndex]);
    field('journal-best').textContent = best ?
      '최고 ' + best.score + '점 · ' + best.bpm + ' BPM · 총 ' + attempts + '회' :
      '아직 기록이 없어요. 전체 범위에서 박자 도전을 해 보세요.';
    field('journal-list').replaceChildren(...history.reverse().map(entry => {
      const row = document.createElement('li');
      const meter = document.createElement('progress');
      const value = document.createElement('strong');
      meter.max = 100;
      meter.value = entry.score;
      meter.setAttribute('aria-hidden', 'true');
      value.textContent = entry.score + '점';
      const date = new Date(entry.at).toLocaleString('ko-KR', {
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
      });
      row.append(date + ' · ' + entry.bpm + ' BPM', meter, value);
      return row;
    }));
    journal.scrollTop = 0;
  }
  field('scores').onclick = () => {
    stop();
    journalLesson.replaceChildren(...lessons.map(({ title }, i) => {
      const { best } = readHistory(progress.records[i]);
      return new Option((i + 1) + '. ' + title + (best ? ' · ' + best.score + '점' : ''), i);
    }));
    journalLesson.selectedIndex = exercise.selectedIndex;
    showHistory();
    journal.showModal();
  };
  journalLesson.onchange = showHistory;
  field('close-journal').onclick = () => journal.close();

  review.onclick = () => {
    repeating = !repeating;
    range.value = repeating ? String(weakPage) : '-1';
    restart();
  };

  function finishAttempt() {
    const stats = attempt.grade.result();
    repeating = false;
    field('lesson-tip').textContent = selected.tip;
    endPreview();
    for (const page of new Set(notes.map(note => note.page))) {
      record.errors[page] = stats.errors[page] ?? 0;
    }
    const perfect = stats.length === stats.total && !stats.extra;
    if (perfect && range.value === '-1') {
      record.done = true;
      position = notes.length;
      misses = 0;
    }
    const score = points(stats);
    if (range.value === '-1') addScore(record, score, Number(speed.value));
    result = { ...stats, perfect, score };
    save();
    render();
  }

  challenge.onclick = async () => {
    if (attempt) return stop();
    endPreview();
    result = undefined;
    playing = 0;
    const run = { grade: rhythmAttempt(notes) };
    attempt = run;
    speed.disabled = listen.disabled = true;
    challenge.textContent = '도전 중지';
    field('lesson-count').textContent = '준비 중';
    render();
    try {
      const context = await enableAudio();
      if (attempt !== run) return;
      const seconds = 60 / Number(speed.value);
      const start = context.now();
      run.clock = () => (context.immediate() - start) / seconds - 4;
      run.stop = startClicks(context, start, seconds, (4 + run.grade.end) * seconds);
      let tick;
      function follow() {
        const time = run.clock();
        if (time >= run.grade.end + 0.6) return finishAttempt();
        const beat = Math.floor(time);
        if (tick !== beat) {
          tick = beat;
          const bar = firstBar + notes[0].page * 2 + Math.floor(time / 4);
          field('lesson-count').textContent = beat < 0 ? '준비 · ' + Math.min(4, -beat) :
            time >= run.grade.end ? '마무리' : bar + '마디 · ' + (beat % 4 + 1) + '박';
        }
        if (notes[playing + 1]?.beat <= time) {
          playing++;
          render();
        }
        frame = requestAnimationFrame(follow);
      }
      follow();
    } catch {
      if (attempt !== run) return;
      stop();
      message.textContent = '박자 도전을 시작하지 못했습니다. 다시 시도하세요.';
    }
  };

  window.addEventListener('blur', () => {
    if (attempt) stop();
  });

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
    release(sound) {
      held.delete(sound);
      if (attempt?.clock) attempt.grade.release(sound, attempt.clock());
    },
    press(sound) {
      if (lesson.hidden || playback) return;
      if (attempt) {
        if (attempt.clock) attempt.grade.press(sound, attempt.clock());
        return;
      }
      if (result) restart();
      const target = notes[position];
      if (!target) return;
      if (!target.tones.some(t => t.sound === sound)) {
        misses++;
        record.errors[target.page] = (record.errors[target.page] ?? 0) + 1;
        save();
        render(sound);
        return;
      }
      held.add(sound);
      if (!target.tones.every(t => held.has(t.sound))) return;
      held.clear();
      position++;
      while (notes[position]?.sound === null) position++;
      if (position === notes.length) {
        if (range.value === '-1') record.done = true;
        if (repeating && misses) {
          restart();
          message.textContent = '한 번 더! 실수 없이 치면 반복이 끝나요.';
          return;
        }
        if (!misses) {
          for (const note of notes) delete record.errors[note.page];
        }
        repeating = false;
        field('lesson-tip').textContent = selected.tip;
      }
      save();
      render();
    },
  };
}
