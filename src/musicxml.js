import { meterInfo } from './lessons.js';

// Import only a single, uncompressed melody. Keep source markup out of the UI.
export function parseMusicXML(source) {
  const fail = reason => { throw new Error(reason); };
  if (source.length > 1048576 || /<!ENTITY|<!DOCTYPE[^>]*\[/i.test(source)) {
    fail('1MB 이하이고 내부 엔티티가 없는 MusicXML 파일을 선택하세요.');
  }
  const xml = new DOMParser().parseFromString(source.replace(/<!DOCTYPE[^>]*>/i, ''), 'application/xml');
  const root = xml.documentElement;
  if (root.localName !== 'score-partwise' || xml.querySelector('parsererror')) {
    fail('압축하지 않은 score-partwise MusicXML(.musicxml, .xml) 파일을 선택하세요.');
  }
  const parts = root.querySelectorAll(':scope > part');
  if (parts.length !== 1 || root.querySelector('backup, forward, chord, grace, transpose, unpitched, time-modification, tie, tied, repeat')) {
    fail('현재는 반복·장식음·붙임줄·셋잇단음표가 없는 단일 파트의 한 줄 선율을 지원합니다.');
  }
  const bars = parts[0].querySelectorAll(':scope > measure');
  if (!bars.length || bars.length > 128) fail('1~128마디의 악보를 선택하세요.');
  const text = (node, path) => node.querySelector(path)?.textContent.trim();
  const notes = [];
  let divisions;
  let meter;
  let key;
  bars.forEach((measure, index) => {
    const invalid = reason => fail((index + 1) + '마디 · ' + reason);
    const attributes = measure.querySelector('attributes');
    if (measure.querySelectorAll('attributes').length > 1) invalid('마디 중간 속성 변경은 지원하지 않습니다.');
    const current = attributes?.querySelector('time');
    const time = current ? text(current, 'beats') + '/' + text(current, 'beat-type') : meter ?? '4/4';
    if (!['3/4', '4/4', '6/8'].includes(time) || (meter && time !== meter)) invalid('곡 전체에 3/4, 4/4, 6/8 중 하나를 사용하세요.');
    meter = time;
    const fifths = Number(text(measure, 'key > fifths') ?? key ?? 0);
    if (![0, 1, -1].includes(fifths) || (index && fifths !== key)) invalid('조표는 곡 전체에 ♯ 또는 ♭ 한 개까지 지원합니다.');
    key = fifths;
    divisions = Number(text(measure, 'divisions') ?? divisions);
    if (!Number.isSafeInteger(divisions) || divisions < 1) invalid('4분음표 기준 길이(divisions)를 확인하세요.');
    let duration = 0;
    const changed = new Map();
    for (const n of measure.querySelectorAll(':scope > note')) {
      const beats = Number(text(n, 'duration')) / divisions;
      if (![0.5, 1, 1.5, 2, 3, 4].includes(beats)) invalid('8분음표부터 온음표, 점4분·점2분음표까지 지원합니다.');
      duration += beats;
      if (n.querySelector('rest')) {
        if (![0.5, 1, 2, 4].includes(beats)) invalid('점쉼표는 지원하지 않습니다.');
        notes.push([null, beats]);
        continue;
      }
      const letter = text(n, 'pitch > step');
      const octave = Number(text(n, 'pitch > octave'));
      const alter = Number(text(n, 'pitch > alter') ?? 0);
      const step = (octave - 4) * 7 + 'CDEFGAB'.indexOf(letter);
      if (!letter || !/^[A-G]$/.test(letter) || !Number.isInteger(octave) || step < -3 || step > 7 ||
          ![-1, 0, 1].includes(alter) || (alter === 1 && 'EB'.includes(letter)) ||
          (alter === -1 && ('FC'.includes(letter) || step === -3))) {
        invalid('높은음자리표 솔3~도5 범위에서 기본 검은 건반과 흰 건반을 사용하세요.');
      }
      const signature = key === 1 && letter === 'F' ? 1 : key === -1 && letter === 'B' ? -1 : 0;
      const previous = changed.get(step) ?? signature;
      const mark = previous === alter ? null : ['♭', '♮', '♯'][alter + 1];
      changed.set(step, alter);
      notes.push([step, beats, null, mark]);
    }
    if (duration !== meterInfo(meter).bar) invalid('마디 길이가 맞지 않습니다. 못갖춘마디는 지원하지 않습니다.');
  });
  if (!notes.some(([step]) => step !== null)) fail('연주할 음이 없습니다.');
  return {
    title: (text(root, 'work-title') || text(root, 'movement-title') || '내 악보').slice(0, 48),
    notes, meter, bars: bars.length, imported: true,
    signature: key === 1 ? '♯' : key === -1 ? '♭' : undefined,
    tip: '내 악보 · ' + meter + ' · 음높이와 길이 중심으로 읽습니다. 악보와 기록은 새로고침 전까지만 유지됩니다.',
  };
}
