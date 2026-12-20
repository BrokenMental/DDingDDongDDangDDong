import { meterInfo } from './lessons.js';

const text = (node, path) => node.querySelector(path)?.textContent.trim();
const fail = reason => { throw new Error(reason); };
const names = ['도', '레', '미', '파', '솔', '라', '시'];
const pitches = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function pitch(node, bass, key, changed, invalid) {
  const letter = text(node, 'pitch > step');
  const octave = Number(text(node, 'pitch > octave'));
  const alter = Number(text(node, 'pitch > alter') ?? 0);
  const degree = 'CDEFGAB'.indexOf(letter);
  const step = (octave - 4) * 7 + degree;
  const midi = 12 * (octave + 1) + [0, 2, 4, 5, 7, 9, 11][degree] + alter;
  if (!letter || !/^[A-G]$/.test(letter) || !Number.isInteger(octave) ||
      ![-1, 0, 1].includes(alter) || midi < 48 || midi > 72 ||
      (bass ? step < -7 || step > 0 : step < -3 || step > 7)) {
    invalid('오른손은 솔3~도5, 왼손은 도3~도4 안에서 연주할 수 있습니다.');
  }
  const signature = key === 1 && letter === 'F' ? 1 : key === -1 && letter === 'B' ? -1 : 0;
  const previous = changed.get(step) ?? signature;
  changed.set(step, alter);
  const mark = ['♭', '♮', '♯'][alter + 1];
  const name = (step < 0 ? '낮은 ' : step === 7 ? '높은 ' : '') + names[degree] + (alter ? mark : '');
  return { step, name, sound: pitches[midi % 12] + (Math.floor(midi / 12) - 1),
    bass, mark: previous === alter ? null : mark };
}

export function parseMusicXML(source) {
  if (source.length > 1048576 || /<!ENTITY|<!DOCTYPE[^>]*\[/i.test(source)) {
    fail('1MB 이하이고 내부 엔티티가 없는 MusicXML 파일을 선택하세요.');
  }
  const xml = new DOMParser().parseFromString(source.replace(/<!DOCTYPE[^>]*>/i, ''), 'application/xml');
  const root = xml.documentElement;
  if (root.localName !== 'score-partwise' || xml.querySelector('parsererror')) {
    fail('score-partwise MusicXML 파일을 선택하세요.');
  }
  const parts = [...root.querySelectorAll(':scope > part')].map(p => [...p.querySelectorAll(':scope > measure')]);
  if (!parts.length || parts.length > 2 || root.querySelector('grace, transpose, unpitched, time-modification, tie, tied, repeat')) {
    fail('반복·장식음·붙임줄·셋잇단음표가 없는 한두 파트의 악보를 선택하세요.');
  }
  const bars = parts[0].length;
  if (!bars || bars > 128 || parts.some(p => p.length !== bars)) fail('파트마다 같은 길이의 1~128마디 악보를 선택하세요.');
  let meter;
  let key;
  let grandStaff = parts.length === 2;
  const divisions = [];
  const attacks = new Map();
  for (let index = 0; index < bars; index++) {
    const invalid = reason => fail((index + 1) + '마디 · ' + reason);
    const occupied = [new Set(), new Set()];
    for (const [part, measures] of parts.entries()) {
      const measure = measures[index];
      if (measure.querySelectorAll('attributes').length > 1) invalid('마디 중간 속성 변경은 지원하지 않습니다.');
      const current = measure.querySelector('attributes > time');
      const time = current ? text(current, 'beats') + '/' + text(current, 'beat-type') : meter ?? '4/4';
      if (!['3/4', '4/4', '6/8'].includes(time) || (meter && time !== meter)) invalid('곡 전체에 3/4, 4/4, 6/8 중 하나를 사용하세요.');
      meter = time;
      const { bar, pageLength, pulse } = meterInfo(meter);
      const fifths = Number(text(measure, 'key > fifths') ?? key ?? 0);
      if (![0, 1, -1].includes(fifths) || (key !== undefined && fifths !== key)) invalid('조표는 곡 전체에 ♯ 또는 ♭ 한 개까지 지원합니다.');
      key = fifths;
      const units = Number(text(measure, 'divisions') ?? divisions[part]);
      if (!Number.isSafeInteger(units) || units < 1) invalid('4분음표 기준 길이(divisions)를 확인하세요.');
      divisions[part] = units;
      const staves = Number(text(measure, 'staves') ?? 1);
      if (staves > 2 || (parts.length === 2 && staves > 1)) invalid('오선 두 개까지 지원합니다.');
      if (staves === 2) grandStaff = true;
      const changed = [new Map(), new Map()];
      let cursor = 0;
      let last;
      for (const node of measure.children) {
        if (!['note', 'backup', 'forward'].includes(node.localName)) continue;
        const beats = Number(text(node, 'duration')) / units;
        if (node.localName !== 'note') {
          cursor += node.localName === 'backup' ? -beats : beats;
          if (!(beats > 0) || cursor < 0 || cursor > bar || !Number.isInteger(cursor * 2)) invalid('성부 위치가 맞지 않습니다.');
          last = null;
          continue;
        }
        if (![0.5, 1, 1.5, 2, 3, 4].includes(beats)) invalid('8분음표부터 온음표, 점4분·점2분음표까지 지원합니다.');
        const staff = Number(text(node, 'staff') ?? 1);
        if (![1, 2].includes(staff) || (parts.length === 2 && staff !== 1)) invalid('오선 번호를 확인하세요.');
        const hand = part || staff - 1;
        if (hand) grandStaff = true;
        const rest = Boolean(node.querySelector('rest'));
        const chord = Boolean(node.querySelector('chord'));
        if (chord && (!last || rest || last.rest || last.hand !== hand || last.beats !== beats)) {
          invalid('화음은 같은 오선에서 같은 길이의 음표로 구성해야 합니다.');
        }
        const start = chord ? last.start : cursor;
        if (!chord) {
          if (start + beats > bar) invalid('마디 길이가 맞지 않습니다.');
          for (let offset = start; offset < start + beats; offset += 0.5) {
            if (occupied[hand].has(offset)) invalid('한 오선에 여러 성부가 겹칩니다.');
            occupied[hand].add(offset);
          }
          cursor += beats;
          last = { start, beats, hand, rest };
        }
        const beat = index * bar + start;
        const event = attacks.get(beat) ?? { beat, pageLength, pulse, tones: [], rests: [] };
        if (rest) {
          if (beats !== bar && ![0.5, 1, 2, 4].includes(beats)) invalid('점쉼표는 지원하지 않습니다.');
          event.rests.push({ bass: Boolean(hand), beats: beats === bar ? 4 : beats, step: null, name: '쉼' });
        } else {
          const tone = pitch(node, Boolean(hand), key, changed[hand], invalid);
          if (event.tones.some(t => t.sound === tone.sound)) invalid('동시에 같은 건반을 두 번 칠 수 없습니다.');
          event.tones.push({ ...tone, beats });
        }
        attacks.set(beat, event);
      }
    }
    const { bar } = meterInfo(meter);
    if (occupied[0].size !== bar * 2 || occupied[1].size !== (grandStaff ? bar * 2 : 0)) {
      invalid('각 오선을 쉼표까지 한 마디로 채워 주세요.');
    }
  }
  const sequence = [...attacks.values()].sort((a, b) => a.beat - b.beat);
  const held = new Map();
  const timeline = sequence.map((event, i) => {
    for (const tone of event.tones) {
      if (held.get(tone.sound) > event.beat) fail('양손이 같은 건반을 겹쳐 누르는 악보입니다.');
      held.set(tone.sound, event.beat + tone.beats);
    }
    return { ...event, sound: event.tones[0]?.sound ?? null,
      beats: (sequence[i + 1]?.beat ?? bars * meterInfo(meter).bar) - event.beat };
  });
  if (!timeline.some(event => event.sound)) fail('연주할 음이 없습니다.');
  return {
    title: (text(root, 'work-title') || text(root, 'movement-title') || '내 악보').slice(0, 48),
    timeline, meter, bars, grandStaff, imported: true,
    signature: key === 1 ? '♯' : key === -1 ? '♭' : undefined,
    tip: '내 악보 · ' + meter + (grandStaff ? ' · 위 오선은 오른손, 아래 오선은 왼손입니다.' : ' · 같은 위치의 음은 함께 누르세요.'),
  };
}
