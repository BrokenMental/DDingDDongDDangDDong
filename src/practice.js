import { lessons as builtIn, meterInfo, phrase, demonstration, scorePages, practiceRange } from './lessons.js';
import { rhythmAttempt, loadProgress, saveProgress, points, addScore, readHistory } from './practice-results.js';
import { playRecording, enableAudio, startClicks } from './instruments.js';

import { scoreMarkup } from './score.js';
import { saveReading, setupLibrary } from './score-library.js';

export function setupPractice(keys, releaseAllNotes) {
  const lessons = [...builtIn];
  let meter;
  let importedRecord;
  let bars;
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
  const zoom = field('score-zoom');
  let focusBar;
  function setZoom(value) {
    zoom.value = value;
    score.classList.toggle('reduced', value === '0.8');
    score.classList.toggle('zoomed', Number(value) > 1);
    score.style.setProperty('--reading-height', value === '1.6' ? '48svh' : '37svh');
    displayedPage = undefined;
    if (notes) render();
  }
  const next = field('next-lesson');
  const message = field('lesson-message');
  const narrow = matchMedia('(max-width: 38rem)');
  const controls = new Map(Array.from(keys, ([code, key]) => [key.sound, { button: key.button, key: code.slice(-1) }]));
  const challenge = field('challenge');
  const review = field('review');
  const progress = loadProgress();
  const recordAt = i => i === builtIn.length ? importedRecord : progress.records[i];
  const dynamic = field('dynamic');
  const pedal = field('lesson-pedal');
  const expression = velocity => ({
    dynamic: velocity !== undefined ? (velocity < 0.6 ? 'p' : 'f') : dynamic.getAttribute('aria-pressed') === 'true' ? 'f' : 'p',
    pedal: pedal.getAttribute('aria-pressed') === 'true',
  });
  dynamic.onclick = () => {
    const loud = expression().dynamic === 'p';
    dynamic.setAttribute('aria-pressed', String(loud));
    dynamic.textContent = loud ? 'f · 세게' : 'p · 여리게';
    dynamic.blur();
  };
  pedal.onclick = () => {
    field('pedal').click();
    pedal.blur();
  };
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

  function durationLabel(beats) {
    const pulses = beats / meter.pulse;
    return (Math.abs(pulses - 1 / 3) < 0.001 ? '⅓' : Math.round(pulses * 100) / 100) + '박';
  }

  function barLabel(page) {
    const bar = firstBar + page * 2;
    return page * 2 + 1 === bars ? bar + '마디' : bar + '–' + (bar + 1) + '마디';
  }

  function draw(page, half) {
    displayedPage = page;
    focusBar = half;
    const offset = page * meter.pageLength + half * meter.bar;
    const visible = half < 0 ? pages[page] : pages[page]
      .filter(n => n.beat >= offset && n.beat < offset + meter.bar)
      .map(n => ({ ...n, beat: n.beat - offset }));
    const last = page === pages.length - 1 && (half !== 0 || bars % 2 === 1);
    const split = narrow.matches;
    score.innerHTML = scoreMarkup(visible, last, split, selected);
    score.setAttribute('aria-label', (selected.grandStaff ? '높은음자리표와 낮은음자리표' : '높은음자리표') + ' ' + (selected.meter || '4/4') + '박자, ' +
      visible.map(note => (note.tones.map(t => t.name + ' ' + durationLabel(t.beats)).join('와 ') || '쉼')).join(', '));
  }

  function render(wrong = '') {
    const current = playback || attempt ? playing : position;
    const showingResult = result && !attempt && !playback;
    const target = notes[current];
    const page = (target ?? notes.at(-1)).page;
    const half = Number(zoom.value) > 1 && !pages[page].some(note => note.tie)
      ? Math.floor((target ?? notes.at(-1)).beat % meter.pageLength / meter.bar) : -1;
    const first = notes.findIndex(note => note.page === page &&
      (half < 0 || Math.floor(note.beat % meter.pageLength / meter.bar) === half));
    if (page !== displayedPage || half !== focusBar) draw(page, half);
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
    const bars = half >= 0 ? (firstBar + 2 * page + half) + '마디 · ' : pages.length > 1 ? barLabel(page) + ' · ' : '';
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
        (result.expression === undefined ? '' : ' · 표현 ' + result.expression + '/' + total) +
        (extra ? ' · 추가 입력 ' + extra : '') + (result.perfect ? ' · 성공!' : ' · 다시 도전해 보세요.');
      return;
    }
    if (attempt) {
      message.textContent = selected.expression ? '누르는 순간의 강약과 페달도 채점합니다.' : '박자에 맞춰 누르고 음표 길이만큼 유지하세요.';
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
      message.textContent = durationLabel(target.beats) + ' 쉬세요.';
      return;
    }
    const pause = !playback && notes[current - 1]?.sound === null ? durationLabel(notes[current - 1].beats) + ' 쉬고 ' : '';
    const hint = hints.checked ? target.tones.map(t => t.name + ' (' + controls.get(t.sound).key + ') ' + durationLabel(t.beats)).join(' + ') : '표시된 음';
    message.textContent = (wrong ? '방금 친 음은 ' + wrong.replace('#', '♯') + '예요. 다시 도전! ' : '') + pause + hint;
  }

  function save() {
    record.position = position;
    record.range = range.value;
    record.misses = misses;
    const i = exercise.selectedIndex;
    if (selected.imported) importedRecord = record;
    else {
      progress.index = i;
      progress.records[i] = record;
    }
    exercise.options[i].text = (record.done ? '✓ ' : '') + (selected.imported ? '내 악보 · ' : (i + 1) + '. ') + selected.title;
    if (!saveReading(selected, record) || (!selected.imported && !saveProgress(progress))) field('lesson-tip').textContent = '저장 공간을 사용할 수 없어 이 창에서만 진도가 유지됩니다.';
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
    while (notes[position]?.sound === null) position++;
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
    const saved = recordAt(exercise.selectedIndex);
    dynamic.hidden = pedal.hidden = !selected.expression;
    if (expression().dynamic === 'f') dynamic.click();
    if (expression().pedal) releaseAllNotes();
    record = { ...readHistory(saved), done: saved?.done === true, errors: {}, position: saved?.position, misses: saved?.misses };
    hints.disabled = Boolean(selected.recital);
    hints.checked = !selected.recital && progress.hints !== false;
    lesson.classList.toggle('recital', Boolean(selected.recital));
    score.classList.toggle('grand', Boolean(selected.grandStaff));
    meter = meterInfo(selected.meter);
    firstBar = selected.firstBar ?? 1;
    pages = scorePages(phrase(selected));
    bars = selected.bars ?? pages.length * 2;
    range.replaceChildren(new Option('전체 ' + bars + '마디', '-1'));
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
  const restoreLibrary = setupLibrary({
    stop, current: () => selected,
    select(music, saved) {
      releaseAllNotes();
      importedRecord = saved;
      lessons[builtIn.length] = music;
      exercise.options[builtIn.length] = new Option(music.title, builtIn.length);
      exercise.selectedIndex = builtIn.length;
      chooseLesson();
    },
    removed(id) {
      if (lessons[builtIn.length]?.id !== id) return;
      lessons.pop();
      exercise.remove(builtIn.length);
      importedRecord = undefined;
      if (selected.imported) {
        exercise.selectedIndex = builtIn[progress.index] ? progress.index : 0;
        chooseLesson();
      } else render();
    },
  });
  setZoom(['0.8', '1.3', '1.6'].includes(progress.zoom) ? progress.zoom : '1');
  zoom.onchange = () => {
    zoom.blur();
    progress.zoom = zoom.value;
    saveProgress(progress);
    setZoom(zoom.value);
  };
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
    if (!selected.imported) progress.hints = hints.checked;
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
          const beat = elapsed() * bpm / 60 * meter.pulse;
          const index = notes.findIndex(note => note.beat + note.beats > beat);
          // The transport also schedules an effects tail. Resume practice on the last beat boundary.
          if (index < 0) return stop();
          if (Math.floor(beat / meter.pulse) !== lastBeat) {
            lastBeat = Math.floor(beat / meter.pulse);
            const bar = firstBar + notes[index].page * 2 + (lastBeat % (2 * meter.clicks) >= meter.clicks ? 1 : 0);
            field('lesson-count').textContent = '시범 · ' + bar + '마디 ' + (lastBeat % meter.clicks + 1) + '박';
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
    const { best, attempts, history } = readHistory(recordAt(journalLesson.selectedIndex));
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
      const { best } = readHistory(recordAt(i));
      return new Option((lessons[i].imported ? '내 악보 · ' : (i + 1) + '. ') + title + (best ? ' · ' + best.score + '점' : ''), i);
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
    const perfect = points(stats) === 100;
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
      run.clock = () => (context.immediate() - start) / seconds * meter.pulse - meter.bar;
      run.stop = startClicks(context, start, seconds, (meter.bar + run.grade.end) / meter.pulse * seconds, meter.clicks);
      let tick;
      function follow() {
        const time = run.clock();
        if (time >= run.grade.end + 0.6) return finishAttempt();
        const beat = Math.floor(time / meter.pulse);
        if (tick !== beat) {
          tick = beat;
          const bar = firstBar + notes[0].page * 2 + Math.floor(time / meter.bar);
          field('lesson-count').textContent = beat < 0 ? '준비 · ' + Math.min(meter.clicks, -beat) :
            time >= run.grade.end ? '마무리' : bar + '마디 · ' + (beat % meter.clicks + 1) + '박';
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
    pause() {
      if (playback || attempt) stop();
    },
    open() {
      lesson.hidden = false;
      restoreLibrary();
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
    velocity() {
      return !lesson.hidden && selected?.expression && expression().dynamic === 'p' ? 0.42 : 1;
    },
    release(sound) {
      held.delete(sound);
      if (attempt?.clock) attempt.grade.release(sound, attempt.clock());
    },
    press(sound, velocity) {
      if (lesson.hidden || playback) return;
      if (attempt) {
        if (attempt.clock) attempt.grade.press(sound, attempt.clock(), expression(velocity));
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
      if (selected.expression) {
        const goal = target.tones[0];
        const actual = expression(velocity);
        if (goal.dynamic !== actual.dynamic || goal.pedal !== actual.pedal) {
          misses++;
          record.errors[target.page] = (record.errors[target.page] ?? 0) + 1;
          save();
          render();
          message.textContent = goal.dynamic === 'p' ? 'p · 여리게와 페달을 켜고 다시 누르세요.' : 'f · 세게로 바꾸고 페달을 놓으세요.';
          return;
        }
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
