import { pitchName } from './guitar-controls.js';
import { demonstration, practiceRange, scorePages } from './lessons.js';

export const tunings = new Map([
  ['acoustic', [40, 45, 50, 55, 59, 64]],
  ['bass-guitar', [28, 33, 38, 43]],
]);
export const courseNames = {
  grand: '피아노', acoustic: '통기타', 'bass-guitar': '베이스 기타', drums: '드럼', synth: '신스',
};

// Strings are indexed from lowest to highest. A muted string is never attacked.
const shapes = {
  Em: [0, 2, 2, 0, 0, 0], G: [3, 2, 0, 0, 0, 3],
  Am: [-1, 0, 2, 2, 1, 0], C: [-1, 3, 2, 0, 1, 0],
};
const pads = {
  A: ['kick', '킥'], S: ['snare', '스네어'], D: ['closedHat', '닫힌 하이햇'], F: ['openHat', '열린 하이햇'],
};
const keyboard = {
  U: [-1, 'B3', '낮은 시'], A: [0, 'C4', '도'], S: [1, 'D4', '레'], D: [2, 'E4', '미'],
  F: [3, 'F4', '파'], G: [4, 'G4', '솔'], H: [5, 'A4', '라'], J: [6, 'B4', '시'], K: [7, 'C5', '높은 도'],
};
const bass = { E: [0, 0, -5], G: [0, 3, -3], A: [1, 0, -2], B: [1, 2, -1], C: [1, 3, 0], D: [2, 0, 1] };

function pluck(instrument, string, fret, step) {
  const tuning = tunings.get(instrument);
  const pitch = pitchName(tuning[string] + fret);
  return { sound: string + '/' + fret, string, fret, pitch, step,
    name: (tuning.length - string) + '번 줄 ' + (fret ? fret + '프렛' : '개방') + ' ' + pitch,
    key: 'ASDFGH'[string] };
}

function attack(instrument, token) {
  if (instrument === 'acoustic') {
    if (/^\d\d$/.test(token)) return { tones: [pluck(instrument, Number(token[0]), Number(token[1]))] };
    const up = token.endsWith('↑');
    const chord = token.slice(0, -1);
    const shape = shapes[chord];
    const tones = shape.flatMap((fret, i) => fret < 0 ? [] : [pluck(instrument, i, fret)]);
    return { chord, shape, stroke: up ? '↑' : '↓', tones: up ? tones.reverse() : tones };
  }
  if (instrument === 'bass-guitar') return { tones: [pluck(instrument, ...bass[token])] };
  if (instrument === 'drums') return {
    tones: [...token].map(key => {
      const [sound, name] = pads[key];
      return { sound, key, name };
    }),
  };
  return { rests: [], tones: [...token].map(key => {
    const [step, sound, name] = keyboard[key];
    return { step, sound, name, key };
  }) };
}

function lesson(instrument, title, tip, measures, finale = false) {
  const timeline = measures.flatMap((measure, bar) => {
    const steps = measure.split(' ');
    const beats = 4 / steps.length;
    return steps.map((token, i) => {
      const event = attack(instrument, token);
      const tones = event.tones.map(t => ({ ...t, beats, instrument }));
      return { ...event, tones, sound: tones[0].sound, beat: bar * 4 + i * beats, beats,
        pulse: 1, pageLength: 8, attackOnly: instrument !== 'synth' };
    });
  });
  return { instrument, title, tip, timeline, finale, bars: measures.length, attackOnly: instrument !== 'synth' };
}

const guitar = (...args) => lesson('acoustic', ...args);
const low = (...args) => lesson('bass-guitar', ...args);
const drums = (...args) => lesson('drums', ...args);
const synth = (...args) => lesson('synth', ...args);

// Original 16-bar arrangement. All four parts share the same bar boundaries.
const harmony = 'Em G Am C Em G C Em Am C G Em Am C G Em'.split(' ');
const melody = [
  'D G J G', 'G S G J', 'H K J H', 'G D S A',
  'D G J K', 'J G S G', 'A D G D', 'S D',
  'H H K H', 'G D A D', 'G J H G', 'J G D S',
  'H K J H', 'G D G K', 'J H G S', 'D',
];
const rhythm = 'AD D SD D AD D SD D';
const fill = 'AD D SD D A S S F';
const finaleTitle = '밤 기차 · 합주';
const finaleTip = '16마디 창작곡입니다. 먼저 듣기는 합주 전체, 도전 반주는 다른 세 파트를 들려줍니다.';
const finales = [
  guitar(finaleTitle, finaleTip, harmony.map((c, i) => i === 15 ? 'Em↓' : c + '↓ ' + c + '↑'), true),
  low(finaleTitle, finaleTip, harmony.map((c, i) => i === 15 ? 'E' : c[0] + ' ' + c[0]), true),
  drums(finaleTitle, finaleTip, harmony.map((_, i) => i === 15 ? 'AF S A AS' : i % 4 === 3 ? fill : rhythm), true),
  synth(finaleTitle, finaleTip, melody, true),
];

export const bandLessons = [
  guitar('개방현과 타브', '타브 위쪽은 가는 1번 줄입니다. 0은 개방현입니다. 낮은 줄부터 A S D F G H로 튕기세요.',
    ['00 10 20 30', '40 50 40 30']),
  guitar('프렛으로 선율 만들기', '숫자는 프렛입니다. 지판에서 고른 뒤 줄을 튕기세요. 1번 줄은 Y·7·N으로 1~3프렛을 잡고 H로 칩니다.',
    ['50 51 53 51', '50 43 41 40']),
  guitar('Em과 G 코드', 'Em은 5·4번 줄 2프렛입니다. G는 6·5·1번 줄 3·2·3프렛입니다. 운지를 잡고 ↓로 쓸어 보세요.',
    ['Em↓ Em↓', 'G↓ G↓']),
  guitar('뮤트와 스트로크', '×는 해당 줄을 음소거합니다. Am과 C에서는 6번 줄을 뮤트하고 ↓는 굵은 줄부터, ↑는 가는 줄부터 칩니다.',
    ['Am↓ Am↑', 'C↓ C↑', 'G↓ G↑', 'Em↓ Em↑']),
  finales[0],
  low('낮은음자리표와 개방현', '베이스 악보는 실제 소리보다 한 옥타브 높게 씁니다. 4·3·2번 개방현을 A S D로 튕기세요.',
    ['E A D A', 'E E A A']),
  low('근음 이동', 'E는 4번 개방, G는 4번 3프렛, A는 3번 개방, C는 3번 3프렛입니다.',
    ['E G A C', 'C A G E']),
  low('두 박의 베이스라인', '화음의 바탕이 되는 근음을 두 박마다 짚으세요. 음을 바꿀 때 앞줄의 울림을 정리합니다.',
    ['E B', 'G D', 'A E', 'C G']),
  low('8분음표로 걷기', '한 박에 두 번씩 고르게 튕기세요. 3번 줄 2프렛 B에서 3프렛 C로 연결합니다.',
    ['E E G G A A B C', 'D D C B A G E E']),
  finales[1],
  drums('킥과 스네어', '아래쪽 음표는 킥(A), 가운데 음표는 스네어(S)입니다. 1·3박과 2·4박을 번갈아 칩니다.',
    ['A S A S', 'A S A S']),
  drums('하이햇 열고 닫기', '위쪽 ×는 닫힌 하이햇(D), 동그라미로 감싼 ×는 열린 하이햇(F)입니다.',
    ['D D D F', 'D D D D D D D F']),
  drums('기본 8비트', '같은 세로줄의 패드는 함께 칩니다. 자유 연습에서 하나씩 익히고 박자 도전에서는 동시에 누르세요.',
    [rhythm, rhythm]),
  drums('필인으로 연결하기', '네 마디 끝에 킥과 스네어를 이어 치고 열린 하이햇으로 다음 구간을 준비합니다.',
    [rhythm, rhythm, rhythm, fill]),
  finales[2],
  synth('신스 선율', 'A S D F G로 도레미파솔을 오르내리세요. 같은 음을 반복할 때는 건반을 놓고 다시 누릅니다.',
    ['A S D F', 'G D S A']),
  synth('세 음을 함께', '도·미·솔(A D G)을 동시에 누르고 두 박 유지합니다. 이어서 미·솔·시(D G J)로 바꾸세요.',
    ['ADG ADG', 'DGJ DGJ']),
  synth('코드 진행', 'Em → G → Am → C 순서입니다. G와 Am은 손을 크게 옮기지 않도록 자리바꿈을 썼습니다.',
    ['DGJ', 'USG', 'ADH', 'ADG']),
  synth('분산화음과 멜로디', '한꺼번에 잡던 화음을 한 음씩 펼쳐 연주합니다. 마지막 마디는 길게 마무리하세요.',
    ['D G J G D G J G', 'U S G S U S G S', 'A D H K', 'G D']),
  finales[3],
];

export function ensembleClip(instrument, page, bpm, backingOnly) {
  const clips = finales.filter(part => !backingOnly || part.instrument !== instrument).map(part =>
    demonstration(practiceRange(scorePages(part.timeline), page), bpm));
  return {
    duration: clips[0].duration,
    tracks: clips.flatMap(clip => clip.tracks.map(track => ({
      ...track, track: { ...track.track, volume: backingOnly ? 47 : 65 },
    }))),
  };
}
