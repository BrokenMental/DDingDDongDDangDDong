import { lessons } from './lessons.js';

// Short C-major studies written for the two-octave keyboard.
const canon = {
  title: '파헬벨 · 캐논',
  tip: '캐논의 첫 선율과 반복 저음을 다장조로 옮겼어요. 한 마디에 한 번씩 양손을 바꿔 보세요.',
  grandStaff: true,
  notes: [2, 1, 0, -1, -2, -3, -2, -1].map(step => [step, 4]),
  bass: [-7, -3, -2, -5, -4, -7, -4, -3].map(step => [step, 4]),
};
const prelude = {
  title: '바흐 · 다장조 전주곡',
  tip: '평균율 1권 첫 네 마디의 화성을 이용한 분산화음 연습입니다. 왼손은 길게 두고 오른손을 고르게 움직이세요.',
  grandStaff: true,
  notes: [[0, 2, 4, 7], [1, 3, 5, 7], [1, 3, 4, 6], [0, 2, 4, 7]]
    .flatMap(([a, b, c, d]) => [a, b, c, d, b, c, d, c].map(step => [step, 0.5])),
  bass: [-7, -7, -1, -7].map(step => [step, 4]),
};
export const studies = [...lessons, canon, prelude];
export const classics = [
  [13, '베토벤', '초급', '환희의 송가'],
  [30, '파헬벨', '초급', '캐논'],
  [22, '하이든', '중급', '놀람 교향곡'],
  [28, '페촐트', '중급', '미뉴에트'],
  [31, '바흐', '중급', '다장조 전주곡'],
  [29, '베토벤', '고급', '엘리제를 위하여'],
];

export function handPart(notes, hand) {
  if (hand === 'both') return notes;
  let count = 0;
  return notes.map(note => {
    const tones = note.tones.filter(tone => tone.bass === (hand === 'left'));
    if (tones.length) count++;
    return { ...note, tones, count, sound: tones[0]?.sound ?? null };
  });
}

export function dayKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

const storageKey = 'dding-study-days-v1';

// Count playing time, excluding listening, background tabs and long pauses.
export function createDiary(storage = () => localStorage) {
  let previous;
  let days = {};
  try {
    const saved = JSON.parse(storage().getItem(storageKey));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) days = saved;
  } catch { /* Session only. */ }

  function update(kind, points, now = new Date()) {
    const key = dayKey(now);
    if (typeof days[key] !== 'object' || Array.isArray(days[key])) delete days[key];
    const day = days[key] ??= { ms: 0, presses: 0, attempts: 0, total: 0, completed: 0 };
    if (kind === 'press' || kind === 'release') {
      const delta = now.getTime() - previous;
      if (delta > 0 && delta <= 10000) {
        const midnight = new Date(now).setHours(0, 0, 0, 0);
        const today = Math.min(delta, now.getTime() - midnight);
        day.ms += today;
        if (today < delta) days[dayKey(new Date(previous))].ms += delta - today;
      }
      previous = now.getTime();
      if (kind === 'press') day.presses++;
    }
    if (kind === 'score') {
      day.attempts++;
      day.total += points;
    }
    if (kind === 'complete') day.completed++;
    try { storage().setItem(storageKey, JSON.stringify(days)); }
    catch { /* Retain the in-memory diary. */ }
  }

  function week(now = new Date()) {
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(now);
      date.setDate(date.getDate() + i - 6);
      const key = dayKey(date);
      const row = days[key];
      return { date: key, ms: row?.ms || 0, presses: row?.presses || 0,
        completed: row?.completed || 0, attempts: row?.attempts || 0,
        average: row?.attempts ? Math.round(row.total / row.attempts) : null };
    });
  }
  return { update, week, pause() { previous = undefined; } };
}

export function renderDiary(rows, container) {
  const time = ms => Math.floor(ms / 60000) + '분 ' + Math.floor(ms / 1000) % 60 + '초';
  const total = name => rows.reduce((sum, day) => sum + day[name], 0);
  const stats = document.createElement('p');
  stats.textContent = rows[0].date + ' ~ ' + rows.at(-1).date + ' · ' + time(total('ms')) + ' · 입력 ' + total('presses') + '회 · 완주 ' + total('completed') + '회';
  const max = Math.max(1000, ...rows.map(day => day.ms));
  const chart = rows.map(day => {
    const row = document.createElement('div');
    const bar = document.createElement('progress');
    bar.max = max;
    bar.value = day.ms;
    bar.setAttribute('aria-label', day.date + ' 연습 시간');
    const summary = document.createElement('span');
    summary.textContent = time(day.ms) + (day.average === null ? ' · 도전 없음' :
      ' · ' + day.attempts + '회 평균 ' + day.average + '점');
    row.append(day.date.slice(5).replace('-', '/'), bar, summary);
    return row;
  });
  container.replaceChildren(stats, ...chart);
}
