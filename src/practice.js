import { meterInfo, phrase, demonstration, scorePages, practiceRange } from './lessons.js';
import { rhythmAttempt, loadProgress, saveProgress, points, addScore, readHistory } from './practice-results.js';
import { playRecording, enableAudio, startClicks } from './instruments.js';

import { studies, handPart, createDiary, renderDiary } from './study.js';
import { setupClassics, paintMarks, moveCursor } from './study-view.js';
import { scoreMarkup } from './score.js';
import { saveReading, setupLibrary } from './score-library.js';

import { bandLessons, courseNames, ensembleClip } from './band.js';

const builtIn = [...studies, ...bandLessons];
const instrumentOf = lesson => lesson.instrument ?? 'grand';
const courseNumber = i => i < studies.length ? i + 1 : (i - studies.length) % 5 + 1;

export function setupPractice(keys, releaseAllNotes, surfaces) {
  const lessons = [...builtIn];
  let meter;
  let importedRecord;
  let bars;
  const field = id => document.getElementById(id);
  const lesson = field('lesson');
  const exercise = field('exercise');
  const course = field('course');
  const originalShapes = new Map();
  const pads = Array.from(surfaces.pads.values());
  for (const [instrument, label] of Object.entries(courseNames)) course.add(new Option(label, instrument));
  function clearGuide() {
    for (const guitar of surfaces.guitars.values()) guitar.guide();
    for (const pad of pads) pad.button.classList.remove('target-key', 'wrong-key');
  }
  function updateGuide(target, wrong) {
    const guitar = surfaces.guitars.get(course.value);
    const shown = hints.checked && target;
    if (guitar) {
      const mute = shown && target.shape ? target.shape.flatMap((f, i) => f < 0 ? [i] : []) : [];
      guitar.guide(shown ? target.tones : [], mute);
    }
    if (course.value === 'drums') {
      for (const { button, sound } of pads) {
        button.classList.toggle('target-key', Boolean(shown && target.tones.some(t => t.sound === sound)));
        button.classList.toggle('wrong-key', wrong === sound);
      }
    }
  }
  function selectSurface() {
    clearGuide();
    surfaces.select(course.value);
    for (let i = 0; i < exercise.options.length; i++) {
      exercise.options[i].hidden = instrumentOf(lessons[i]) !== course.value;
    }
  }
  const range = field('lesson-range');
  const sheet = field('sheet');
  const overview = field('open-sheet');
  const listen = field('listen');
  const speed = field('lesson-speed');
  const hints = field('hints');
  const score = field('score');
  const zoom = field('score-zoom');
  const hand = field('study-hand');
  const solo = () => hand.value !== 'both';
  const diary = createDiary();
  let marks = new Map();
  let fullNotes;
  const heldDuringStudy = new Set();
  function cursor(beat) {
    moveCursor(score, beat, meter, focusBar, beat < 0 || (selected.recital && !playback && !attempt));
  }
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
    score.setAttribute('aria-label', (selected.instrument ? courseNames[selected.instrument] : selected.grandStaff ? '높은음자리표와 낮은음자리표' : '높은음자리표') + ' ' + (selected.meter || '4/4') + '박자, ' +
      visible.map(note => (note.tones.map(t => t.name + ' ' + durationLabel(t.beats)).join('와 ') || '쉼')).join(', '));
  }

  function render(wrong = '') {
    const current = playback || attempt ? playing : result ? Math.max(0, notes.findIndex(n => marks.has(n.beat))) : position;
    const showingResult = result && !attempt && !playback;
    const target = notes[current];
    const page = (target ?? notes.at(-1)).page;
    const half = Number(zoom.value) > 1 && !pages[page].some(note => note.tie)
      ? Math.floor((target ?? notes.at(-1)).beat % meter.pageLength / meter.bar) : -1;
    const first = notes.findIndex(note => note.page === page &&
      (half < 0 || Math.floor(note.beat % meter.pageLength / meter.bar) === half));
    if (page !== displayedPage || half !== focusBar) draw(page, half);
    score.classList.toggle('with-hints', hints.checked);
    paintMarks(score, notes, first, playback || attempt ? new Map() : marks);
    cursor(!showingResult && target ? target.beat : -1);
    score.querySelectorAll('.score-note').forEach(group => {
      const index = first + Number(group.closest('[data-attack]').dataset.attack);
      const tone = fullNotes[index].tones[Number(group.closest('[data-tone]')?.dataset.tone)];
      const sustained = tone && index < current && target && notes[index].beat + tone.beats > target.beat;
      group.classList.toggle('other-hand', Boolean(solo() && tone && tone.bass !== (hand.value === 'left')));
      group.classList.toggle('sustaining', !selected.recital && !showingResult && Boolean(sustained));
      group.classList.toggle('current', !showingResult && !selected.recital && index === current);
      group.classList.toggle('done', !selected.recital && index < current);
    });
    for (const [pitch, { button }] of controls) {
      button.classList.toggle('target-key', hints.checked && !showingResult && target?.tones.some(t => t.sound === pitch));
      button.classList.toggle('wrong-key', pitch === wrong);
    }
    updateGuide(showingResult ? null : target, wrong);
    const bars = half >= 0 ? (firstBar + 2 * page + half) + '마디 · ' : pages.length > 1 ? barLabel(page) + ' · ' : '';
    if (!playback && !attempt) {
      const completed = notes[position - 1]?.count ?? 0;
      field('lesson-count').textContent = bars + completed + ' / ' + notes.at(-1).count;
    }
    const partial = range.value !== '-1';
    overview.hidden = pages.length === 1 && !marks.size;
    weakPage = pages.map((_, i) => i).filter(i => record.errors[i] > 0)
      .sort((a, b) => record.errors[b] - record.errors[a])[0];
    review.hidden = Boolean(playback || attempt || (weakPage === undefined && !repeating));
    review.textContent = repeating ? '반복 끝내기' : weakPage === undefined ? '' : barLabel(weakPage) + ' 반복';
    const following = lessons[exercise.selectedIndex + 1];
    const last = !following || instrumentOf(following) !== course.value;
    next.hidden = Boolean(playback || attempt || solo() || (target && !result?.perfect) || (!partial && last));
    next.textContent = partial ? '전체 연습 →' : '다음 연습 →';
    message.classList.toggle('mistake', Boolean(wrong));
    if (showingResult) {
      field('lesson-count').textContent = (solo() ? '한 손 ' : partial ? '구간 ' : '') + result.score + '점' +
        (partial || solo() ? '' : ' · 최고 ' + record.best.score + '점');
      const { timing, length, total, extra } = result;
      message.textContent = (selected.attackOnly ? '타격 ' : '박자 ') + timing + '/' + total +
        (selected.attackOnly ? '' : ' · 길이 ' + length + '/' + total) +
        (result.expression === undefined ? '' : ' · 표현 ' + result.expression + '/' + total) +
        (extra ? ' · 추가 입력 ' + extra : '') + (result.perfect ? ' · 성공!' : ' · 다시 도전해 보세요.');
      return;
    }
    if (attempt) {
      message.textContent = selected.attackOnly ? '악보에 맞춰 소리를 내세요. 시작 시점을 채점합니다.' : selected.expression ? '누르는 순간의 강약과 페달도 채점합니다.' : '박자에 맞춰 누르고 음표 길이만큼 유지하세요.';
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
    if (solo() && !target.sound) {
      message.textContent = '반대 손이 연주하는 동안 기다리세요.';
      return;
    }
    if (!target.sound) {
      message.textContent = durationLabel(target.beats) + ' 쉬세요.';
      return;
    }
    const pause = !playback && notes[current - 1]?.sound === null ? durationLabel(notes[current - 1].beats) + ' 쉬고 ' : '';
    if (selected.attackOnly) {
      const detail = target.stroke ?
        target.chord + ' ' + target.stroke + ' · 6→1번 줄 ' + target.shape.map(f => f < 0 ? '×' : f).join(' ') :
        target.tones.map(t => t.name + ' (' + t.key + ')').join(' + ');
      message.textContent = (wrong ? '다시 시도하세요. ' : '') + (hints.checked ? detail : '표시된 위치') +
        ' · ' + durationLabel(target.beats);
      return;
    }
    const hint = hints.checked ? target.tones.map(t => t.name + ' (' + controls.get(t.sound).key + ') ' + durationLabel(t.beats)).join(' + ') : '표시된 음';
    message.textContent = (wrong ? '방금 친 음은 ' + wrong.replace('#', '♯') + '예요. 다시 도전! ' : '') + pause + hint;
  }

  function save() {
    if (solo()) return;
    record.position = position;
    record.range = range.value;
    record.misses = misses;
    const i = exercise.selectedIndex;
    if (selected.imported) importedRecord = record;
    else {
      progress.index = i;
      progress.courses = { ...progress.courses, [course.value]: i };
      progress.records[i] = record;
    }
    exercise.options[i].text = (record.done ? '✓ ' : '') + (selected.imported ? '내 악보 · ' : courseNumber(i) + '. ') + selected.title;
    if (!saveReading(selected, record) || (!selected.imported && !saveProgress(progress))) field('lesson-tip').textContent = '저장 공간을 사용할 수 없어 이 창에서만 진도가 유지됩니다.';
  }

  function endPreview() {
    diary.pause();
    heldDuringStudy.clear();
    attempt?.stop?.();
    attempt?.backing?.stop();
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
    marks = new Map();
    fullNotes = practiceRange(pages, Number(range.value));
    notes = handPart(fullNotes, hand.value);
    if (!notes.at(-1).count) {
      hand.value = 'both';
      field('backing-label').hidden = true;
      chooseLesson();
      message.textContent = '선택한 손의 음표가 없어 양손 연습으로 돌아왔어요.';
      return;
    }
    while (notes[position]?.sound === null) position++;
    if (resume === true && Number.isInteger(record.position) &&
        record.position >= 0 && record.position <= notes.length && notes[record.position]?.sound !== null) {
      position = record.position;
      misses = Number.isSafeInteger(record.misses) ? record.misses : 0;
    }
    field('lesson-tip').textContent = repeating ? '이 구간을 틀리면 다시 시작합니다. 실수 없이 끝까지 연주하세요.' :
      solo() ? '선택한 손만 연주하세요. 박자 도전에서는 반대 손의 자동 반주를 켤 수 있어요.' : selected.tip;
    save();
    displayedPage = undefined;
    render();
  }

  function chooseLesson() {
    repeating = false;
    releaseAllNotes();
    selected = lessons[exercise.selectedIndex];
    course.value = instrumentOf(selected);
    selectSurface();
    surfaces.guitars.get(course.value)?.setShape([]);
    hand.value = 'both';
    hand.hidden = !selected.grandStaff;
    field('backing-label').hidden = !selected.finale;
    field('backing-name').textContent = selected.finale ? '합주 반주' : '도전 반주';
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

  lessons.forEach(({ title }, index) => exercise.add(new Option((progress.records[index]?.done === true ? '✓ ' : '') + courseNumber(index) + '. ' + title, index)));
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
  setupClassics(index => {
    field('score-library').close();
    exercise.selectedIndex = index;
    chooseLesson();
  });
  hand.onchange = () => {
    hand.blur();
    releaseAllNotes();
    repeating = false;
    field('backing-label').hidden = !solo();
    if (!solo()) return chooseLesson();
    record = { errors: {} };
    restart();
  };
  field('backing').onchange = () => {
    field('backing').blur();
    if (attempt) stop();
  };
  course.onchange = () => {
    course.blur();
    const saved = progress.courses?.[course.value];
    exercise.selectedIndex = Number.isInteger(saved) && builtIn[saved] && instrumentOf(builtIn[saved]) === course.value ?
      saved : lessons.findIndex(l => instrumentOf(l) === course.value);
    chooseLesson();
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
    field('mark-guide').hidden = !marks.size;
    list.classList.toggle('with-hints', hints.checked);
    list.replaceChildren(...pages.map((page, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = barLabel(i);
      button.insertAdjacentHTML('beforeend', scoreMarkup(page, i === pages.length - 1, false, selected));
      const start = notes.findIndex(n => n.page === i);
      if (start >= 0) paintMarks(button, notes, start, marks);
      if (i === displayedPage) button.setAttribute('aria-current', 'true');
      button.onclick = () => {
        repeating = false;
        sheet.close();
        if (pages.length === 1) return;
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
    const clip = selected.finale ? ensembleClip(course.value, Number(range.value), bpm, false) :
      demonstration(fullNotes, bpm);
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
          cursor(beat);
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
  let weekOffset = 0;
  function showWeek(offset) {
    weekOffset = Math.min(0, offset);
    const end = new Date();
    end.setDate(end.getDate() + weekOffset * 7);
    field('week-next').disabled = weekOffset === 0;
    renderDiary(diary.week(end), field('study-week'));
  }
  field('week-prev').onclick = () => showWeek(weekOffset - 1);
  field('week-next').onclick = () => showWeek(weekOffset + 1);
  field('scores').onclick = () => {
    stop();
    showWeek(0);
    field('course-progress').replaceChildren(...Object.entries(courseNames).map(([instrument, label]) => {
      const indices = builtIn.map((_, i) => i).filter(i => instrumentOf(builtIn[i]) === instrument);
      const done = indices.filter(i => progress.records[i]?.done).length;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label + ' ' + done + '/' + indices.length;
      button.onclick = () => {
        journal.close();
        course.value = instrument;
        course.onchange();
      };
      return button;
    }));
    journalLesson.replaceChildren(...lessons.map(({ title, instrument }, i) => {
      const { best } = readHistory(recordAt(i));
      return new Option((lessons[i].imported ? '내 악보 · ' : (instrument ? courseNames[instrument] + ' ' : '') + courseNumber(i) + '. ') + title + (best ? ' · ' + best.score + '점' : ''), i);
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
    marks = attempt.grade.marks;
    repeating = false;
    field('lesson-tip').textContent = selected.tip;
    endPreview();
    for (const page of new Set(notes.map(note => note.page))) {
      record.errors[page] = stats.errors[page] ?? 0;
    }
    const score = points(stats);
    const perfect = score === 100;
    if (perfect && !solo() && range.value === '-1') {
      record.done = true;
      position = notes.length;
      misses = 0;
    }
    diary.update('score', score);
    if (perfect && !solo() && range.value === '-1') diary.update('complete');
    if (!solo() && range.value === '-1') addScore(record, score, Number(speed.value));
    result = { ...stats, perfect, score };
    save();
    render();
  }

  challenge.onclick = async () => {
    if (attempt) return stop();
    endPreview();
    result = undefined;
    playing = 0;
    marks = new Map();
    const run = { grade: rhythmAttempt(notes) };
    attempt = run;
    speed.disabled = listen.disabled = true;
    challenge.textContent = '도전 중지';
    field('lesson-count').textContent = '준비 중';
    render();
    const seconds = 60 / Number(speed.value);
    const lead = meter.clicks * seconds;
    function begin(context, start) {
      if (attempt !== run) return;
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
        cursor(time < run.grade.end ? time : -1);
        frame = requestAnimationFrame(follow);
      }
      follow();
    }
    function failed() {
      if (attempt !== run) return;
      stop();
      message.textContent = '박자 도전을 시작하지 못했습니다. 다시 시도하세요.';
    }
    try {
      if ((solo() || selected.finale) && field('backing').checked) {
        const bpm = Number(speed.value);
        const clip = selected.finale ? ensembleClip(course.value, Number(range.value), bpm, true) :
          demonstration(handPart(fullNotes, hand.value === 'left' ? 'right' : 'left'), bpm);
        run.backing = playRecording(clip, {
          voice: '', lead, rate: 1, loop: false,
          onStart(_, context, startAt) { begin(context, startAt - lead); },
        }, () => {}, failed);
      } else {
        const context = await enableAudio();
        begin(context, context.now());
      }
    } catch { failed(); }
  };

  window.addEventListener('blur', () => {
    diary.pause();
    if (attempt) stop();
  });

  return {
    pause() {
      if (playback || attempt) stop();
    },
    open() {
      for (const [name, guitar] of surfaces.guitars) originalShapes.set(name, guitar.shape());
      lesson.hidden = false;
      restoreLibrary();
      if (!notes) chooseLesson();
      else {
        selectSurface();
        surfaces.guitars.get(course.value)?.setShape([]);
        displayedPage = undefined;
        render();
      }
    },
    close() {
      endPreview();
      lesson.hidden = true;
      clearGuide();
      for (const [name, shape] of originalShapes) surfaces.guitars.get(name).setShape(shape);
      for (const { button } of controls.values()) button.classList.remove('target-key', 'wrong-key');
    },
    velocity() {
      return !lesson.hidden && selected?.expression && expression().dynamic === 'p' ? 0.42 : 1;
    },
    release(sound) {
      if (!selected?.attackOnly) held.delete(sound);
      if (heldDuringStudy.delete(sound)) diary.update('release');
      if (attempt?.clock) attempt.grade.release(sound, attempt.clock());
    },
    press(sound, velocity) {
      if (lesson.hidden || playback) return;
      if (result) restart();
      if (!attempt && !notes[position]) return;
      heldDuringStudy.add(sound);
      diary.update('press');
      if (attempt) {
        if (attempt.clock) attempt.grade.press(sound, attempt.clock(), expression(velocity));
        return;
      }
      const target = notes[position];
      if (!target) return;
      const badStroke = target.stroke && target.tones[held.size]?.sound !== sound;
      if (badStroke || !target.tones.some(t => t.sound === sound)) {
        if (target.stroke) held.clear();
        marks.set(target.beat, new Set(['음']));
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
          marks.set(target.beat, new Set(['표']));
          misses++;
          record.errors[target.page] = (record.errors[target.page] ?? 0) + 1;
          save();
          render();
          message.textContent = goal.dynamic === 'p' ? 'p · 여리게와 페달을 켜고 다시 누르세요.' : 'f · 세게로 바꾸고 페달을 놓으세요.';
          return;
        }
      }
      held.add(sound);
      if (!target.tones.every(t => held.has(t.sound))) {
        if (selected.instrument === 'drums') {
          updateGuide({ tones: target.tones.filter(t => !held.has(t.sound)) });
        }
        return;
      }
      held.clear();
      position++;
      while (notes[position]?.sound === null) position++;
      if (position === notes.length) {
        if (!solo() && range.value === '-1') {
          record.done = true;
          diary.update('complete');
        }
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
