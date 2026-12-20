// [diatonic steps from middle C, beats]. A null position is a quarter rest.
const lowerPitches = ['B3', 'A3', 'G3'];
const lowerNames = ['낮은 시', '낮은 라', '낮은 솔'];
export const pitches = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
export const names = ['도', '레', '미', '파', '솔', '라', '시', '높은 도'];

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
];

export function phrase(lesson) {
  let beat = 0;
  return lesson.notes.map(([step, beats]) => {
    const sound = step === null ? null : step < 0 ? lowerPitches[-step - 1] : pitches[step];
    const name = step === null ? '쉼' : step < 0 ? lowerNames[-step - 1] : names[step];
    const note = { step, sound, name, beat, beats };
    beat += beats;
    return note;
  });
}

export function demonstration(notes, bpm) {
  const seconds = 60 / bpm;
  const events = notes.filter(note => note.sound).map(({ sound, beat, beats }) => ({
    instrument: 'grand', sound, start: beat * seconds, duration: beats * seconds,
  }));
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
