// Diatonic steps from middle C. Each entry is [staff position, quarter-note beats].
export const pitches = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
export const names = ['도', '레', '미', '파', '솔', '라', '시', '높은 도'];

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
];

export function phrase(lesson) {
  let beat = 0;
  return lesson.notes.map(([step, beats]) => {
    const note = { step, sound: pitches[step], name: names[step], beat, beats };
    beat += beats;
    return note;
  });
}

export function demonstration(notes, bpm) {
  const seconds = 60 / bpm;
  const events = notes.map(({ sound, beat, beats }) => ({
    instrument: 'grand', sound, start: beat * seconds, duration: beats * seconds,
  }));
  const last = events.at(-1);
  return {
    duration: last.start + last.duration,
    tracks: [{ track: { volume: 100, pan: 0 }, offset: 0, events }],
  };
}
