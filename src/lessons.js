// [diatonic steps from middle C, beats]. A null position is a quarter rest.
const lowerPitches = ['B3', 'A3', 'G3', 'F3', 'E3', 'D3', 'C3'];
const lowerNames = ['낮은 시', '낮은 라', '낮은 솔', '낮은 파', '낮은 미', '낮은 레', '낮은 도'];
export const pitches = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
export const names = ['도', '레', '미', '파', '솔', '라', '시', '높은 도'];

// C major study arrangements. The optional third value is a simultaneous pitch.
const opening = [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0];
const middle = [4, 4, 3, 3, 2, 2, 1];
const twinkle = [...opening, ...middle, ...middle, ...opening].map((step, i) =>
  [step, i % 7 === 6 ? 2 : 1]);
const bass = [-7, -7, -7, -7, -4, -4, -7, -4, -4, -7, -7, -3, -3, -7];
const response = [-7, -7, -4, -4, -7, -7, -3];
const left = [...bass, ...response, ...response, ...bass];
const duet = twinkle.map(([step, beats], i) => [step, beats, left[i]]);
const joy = [2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2];

// Original 16-bar melody. The returning theme varies the ending of the first phrase.
const theme = [
  [[0, 1], [2, 0.5], [3, 0.5], [4, 1], [2, 1]],
  [[5, 1], [4, 1], [2, 2]],
  [[3, 1], [2, 0.5], [1, 0.5], [0, 1], [-2, 1]],
  [[1, 2], [-3, 1], [null, 1]],
];
const answer = [
  [[0, 1], [2, 0.5], [3, 0.5], [4, 1], [5, 1]],
  [[7, 2], [6, 1], [5, 1]],
  [[4, 1], [2, 1], [3, 0.5], [2, 0.5], [1, 1]],
  [[0, 2], [0, 1], [null, 1]],
];
const bridge = [
  [[-2, 1], [0, 1], [2, 1], [5, 1]],
  [[4, 1], [3, 0.5], [2, 0.5], [1, 2]],
  [[-3, 1], [-1, 1], [1, 1], [3, 1]],
  [[2, 1], [1, 0.5], [2, 0.5], [4, 1], [null, 1]],
];
const ending = [
  theme[0],
  [[5, 1], [7, 1], [4, 2]],
  [[3, 0.5], [2, 0.5], [1, 1], [-3, 1], [-1, 1]],
  [[0, 4]],
];

const quarters = (...steps) => steps.map(step => [step, 1]);
const halves = (...steps) => steps.map(step => [step, 2]);
const repeatBar = bar => [...bar, ...bar];
const jacques = [
  ...repeatBar(quarters(0, 1, 2, 0)),
  ...repeatBar([...quarters(2, 3), [4, 2]]),
  ...repeatBar([[4, 0.5], [5, 0.5], [4, 0.5], [3, 0.5], ...quarters(2, 0)]),
  ...repeatBar([...quarters(0, -3), [0, 2]]),
];
const haydnOpening = [...quarters(0, 0, 2, 2, 4, 4), [2, 2]];

export const lessons = [
  {
    title: '가운데 도부터',
    tip: '오선 아래 짧은 줄에 걸린 음은 가운데 도예요. 왼쪽부터 파란 음을 보고 건반을 눌러 보세요.',
    notes: [[0, 1], [1, 1], [2, 1], [1, 1], [0, 1], [2, 1], [1, 1], [0, 1]],
  },
  {
    title: '줄과 칸 읽기',
    tip: '높은음자리표에서 맨 아래 줄은 미, 바로 위 칸은 파, 두 번째 줄은 솔이에요. 검은 머리에 기둥이 달린 4분음표는 한 박이에요.',
    notes: [[2, 1], [3, 1], [4, 1], [3, 1], [2, 1], [4, 1], [3, 1], [2, 1]],
  },
  {
    title: '두 박씩 늘이기',
    tip: '4분의 4박자에서는 한 마디가 네 박이에요. 머리가 비고 기둥이 달린 2분음표는 두 박 동안 눌러 보세요.',
    notes: [[0, 1], [2, 1], [4, 2], [3, 1], [1, 1], [0, 2]],
  },
  {
    title: '높은 도까지',
    tip: '두 번째 줄 솔에서 한 칸씩 올라가면 라, 시, 높은 도예요. 오선의 한가운데 줄은 시입니다.',
    notes: [[4, 1], [5, 1], [6, 1], [7, 1], [6, 1], [5, 1], [4, 2]],
  },
  {
    title: '한 옥타브 오르기',
    tip: '가운데 도에서 높은 도까지 흰 건반 여덟 개를 순서대로 연주하세요. 줄과 칸이 번갈아 나와요.',
    notes: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]],
  },
  {
    title: '네 박으로 마무리',
    tip: '기둥 없이 둥글고 속이 빈 온음표는 네 박이에요. 시범을 듣고 마지막 도에서 하나부터 넷까지 세어 보세요.',
    notes: [[4, 1], [2, 1], [3, 1], [1, 1], [0, 4]],
  },
  {
    title: '가운데 도 아래로',
    tip: '가운데 도 왼쪽의 낮은 시·라·솔로 내려가세요. 아래 두 번째 덧줄에 걸친 음은 낮은 라입니다.',
    notes: [[0, 1], [-1, 1], [-2, 1], [-3, 1], [-2, 1], [-1, 1], [0, 2]],
  },
  {
    title: '반 박씩 나누기',
    tip: '꼬리가 하나 달린 8분음표 두 개를 한 박에 연주하세요. ‘하나, 둘 앤, 셋, 넷’을 세며 천천히 시작해 보세요.',
    notes: [
      [0, 1], [1, 0.5], [2, 0.5], [3, 1], [4, 1],
      [4, 1], [3, 0.5], [2, 0.5], [1, 2],
      [0, 0.5], [1, 0.5], [2, 1], [1, 0.5], [2, 0.5], [3, 1],
      [4, 1], [1, 1], [0, 2],
    ],
  },
  {
    title: '쉼표와 도약',
    tip: '4분쉼표에서 건반을 놓고 한 박 쉬세요. 미리 듣기로 쉬는 자리를 확인하고 낮은 솔에서 높은 솔까지 이동해 보세요.',
    notes: [
      [-3, 1], [-1, 1], [1, 1], [null, 1],
      [0, 1], [2, 1], [4, 1], [null, 1],
      [5, 1], [4, 0.5], [3, 0.5], [2, 1], [null, 1],
      [1, 1], [-1, 1], [0, 2],
    ],
  },
  {
    title: '별빛 산책 · 앞부분',
    tip: '첫 네 마디와 다음 네 마디의 끝을 비교하세요. 어려운 두 마디는 전체 악보에서 골라 연습해 보세요.',
    notes: [...theme, ...answer].flat(),
  },
  {
    title: '별빛 산책 · 뒷부분',
    firstBar: 9,
    tip: '낮은 라에서 시작해 음을 건너뛰며 올라가세요. 익숙한 첫 선율이 돌아오면 마지막 도까지 이어 보세요.',
    notes: [...bridge, ...ending].flat(),
  },
  {
    title: '별빛 산책 · 전곡',
    tip: '16마디를 이어서 연주하세요. 두 마디마다 악보가 넘어갑니다. 익숙해지면 힌트를 끄고 도전하세요.',
    notes: [...theme, ...answer, ...bridge, ...ending].flat(),
  },
  {
    title: '작은 별 · 선율',
    tip: '같은 음이 반복되면 건반을 놓았다 다시 누르세요. 두 마디 끝마다 두 박을 채워 보세요.',
    notes: twinkle,
  },
  {
    title: '환희의 송가 · 주제',
    tip: '베토벤 교향곡 9번의 주제예요. 점4분음표는 한 박 반, 뒤따르는 8분음표는 반 박입니다.',
    notes: [...joy.map(n => [n, 1]), [2, 1.5], [1, 0.5], [1, 2],
      ...joy.map(n => [n, 1]), [1, 1.5], [0, 0.5], [0, 2]],
  },
  {
    title: '두 음 화음',
    tip: '세로로 나란한 음표는 함께 눌러요. 한 음을 누른 채 다른 음을 더하고 다음 화음 전에 놓으세요.',
    notes: [[0, 2, 2], [1, 2, 3], [2, 2, 4], [0, 2, 2]],
  },
  {
    title: '작은 별 · 양손 첫걸음',
    tip: '위 오선은 오른손, 아래 낮은음자리표는 왼손이에요. 첫 음은 가운데 도(A)와 낮은 도(Q)를 함께 누르세요.',
    grandStaff: true,
    notes: duet.slice(0, 14),
  },
  {
    title: '작은 별 · 양손 완주',
    tip: '힌트 없이 양손으로 12마디를 연주하세요. 두 마디마다 악보가 넘어갑니다.',
    grandStaff: true, recital: true,
    notes: duet,
  },
  {
    title: '양손 · 서로 다른 박자',
    tip: '왼손 도(Q)를 네 박 누른 채 오른손으로 도레미솔을 칩니다. 세 번째 마디부터는 오른손을 길게 유지하세요.',
    grandStaff: true,
    notes: [...quarters(0, 1, 2, 4, 3, 2, 1, 0), [4, 4], ...halves(2, 0)],
    bass: [[-7, 4], ...halves(-4, -7), ...quarters(-7, -5, -3, -5, -7, -3), [-7, 2]],
  },
  {
    title: '임시표 · ♯ ♭ ♮',
    tip: '♯은 반음 올림, ♭은 반음 내림, ♮은 제자리예요. 임시표는 같은 마디의 같은 높이에 계속 적용됩니다.',
    notes: [[3, 1, null, '♯'], [3, 1], [3, 1, null, '♮'], [4, 1],
      [6, 1, null, '♭'], [6, 1], [6, 1, null, '♮'], [7, 1]],
  },
  {
    title: '사장조 · 파♯',
    tip: '높은음자리표 옆 ♯ 하나는 모든 파를 파♯(V)로 바꿔요. 낮은 솔에서 시작해 한 옥타브를 오르내리세요.',
    signature: '♯',
    notes: quarters(-3, -2, -1, 0, 1, 2, 3, 4, 4, 3, 2, 1, 0, -1, -2, -3),
  },
  {
    title: '바장조 · 시♭',
    tip: '조표의 ♭ 하나는 모든 시를 시♭으로 바꿔요. 시♭(N)과 라♯은 같은 검은 건반입니다.',
    signature: '♭',
    notes: [...quarters(3, 4, 5, 6, 7, 6), [5, 2], ...quarters(6, 5, 4, 3), ...halves(0, 3)],
  },
  {
    title: '프레르 자크 · 양손',
    tip: '프랑스 동요예요. 다섯째 마디에서 왼손 도를 누른 채 오른손으로 8분음표 네 개를 이어 보세요.',
    grandStaff: true,
    notes: jacques,
    bass: [...halves(-7, -7, -7, -7, -7, -3, -7, -3), [-7, 4], [-7, 4], [-7, 4], [-7, 4]],
  },
  {
    title: '놀람 교향곡 · 양손 실전',
    tip: '하이든 교향곡 94번 2악장 첫 주제를 4/4박자로 바꾼 연습곡입니다. 일곱째 마디의 임시표에 주의하세요.',
    grandStaff: true, recital: true,
    notes: [...haydnOpening, ...quarters(3, 3, 1, 1, -1, -1), [-3, 2], ...haydnOpening,
      [7, 1], [7, 1], [3, 1, null, '♯'], [3, 1], ...halves(4, -3)],
    bass: [[-7, 4], ...halves(-7, -5), [-4, 4], [-6, 4], [-7, 4], ...halves(-7, -5), ...halves(-7, -6), [-3, 2], [-6, 2]],
  },
];

export function phrase(lesson) {
  // Merge attacks, keeping each hand's sustain independent of the next attack.
  const attacks = new Map();
  function addVoice(sequence, bass) {
    let beat = 0;
    const accidental = new Map();
    for (const [step, beats, harmony, mark] of sequence) {
      if (beat % 4 === 0) accidental.clear();
      if (mark) accidental.set(step, mark);
      const attack = attacks.get(beat) ?? { beat, tones: [] };
      function addTone(value, lower, symbol) {
        const degree = (value + 7) % 7;
        const signature = (degree === 3 && lesson.signature === '♯') || (degree === 6 && lesson.signature === '♭');
        const alteration = accidental.get(value) ?? (signature ? lesson.signature : '');
        const natural = value < 0 ? lowerPitches[-value - 1] : pitches[value];
        const name = value < 0 ? lowerNames[-value - 1] : names[value];
        const sound = alteration === '♯' ? 'F#' + natural[1] : alteration === '♭' ? 'A#' + natural[1] : natural;
        attack.tones.push({ step: value, sound, name: name + (alteration === '♮' ? '' : alteration),
          beats, bass: lower, mark: symbol });
      }
      if (step !== null) addTone(step, bass, mark);
      if (harmony != null) addTone(harmony, Boolean(lesson.grandStaff));
      attacks.set(beat, attack);
      beat += beats;
    }
    return beat;
  }
  const end = addVoice(lesson.notes, false);
  if (lesson.bass && addVoice(lesson.bass, true) !== end) throw Error('Unequal voice lengths');
  const sequence = Array.from(attacks.values()).sort((a, b) => a.beat - b.beat);
  return sequence.map(({ tones, beat }, i) => ({
    ...(tones[0] ?? { step: null, name: '쉼', sound: null }),
    tones, beat, beats: (sequence[i + 1]?.beat ?? end) - beat,
  }));
}

export function demonstration(notes, bpm) {
  const seconds = 60 / bpm;
  const events = notes.flatMap(({ tones, beat }) => tones.map(({ sound, beats }) => ({
    instrument: 'grand', sound, start: beat * seconds, duration: beats * seconds,
  })));
  const last = notes.at(-1);
  return {
    duration: (last.beat + last.beats) * seconds,
    tracks: [{ track: { volume: 100, pan: 0 }, offset: 0, events }],
  };
}

// A selected pair of measures keeps its original page number but starts playback at zero.
export function scorePages(notes) {
  const pages = [];
  for (const note of notes) {
    const page = Math.floor(note.beat / 8);
    (pages[page] ??= []).push(note);
  }
  return pages;
}

export function practiceRange(pages, page) {
  const selected = page < 0 ? pages.flat() : pages[page];
  let count = 0;
  return selected.map(note => ({
    ...note,
    page: Math.floor(note.beat / 8),
    beat: note.beat - selected[0].beat,
    count: note.sound ? ++count : count,
  }));
}
