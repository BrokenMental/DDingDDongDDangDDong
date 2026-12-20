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
function noteSymbol(note, split, bass = false) {
  const { step, name, beat, tones, mark, tie, slur, triplet, dynamic, pedal, pageLength } = note;
  const beats = tie || note.beats;
  const bar = pageLength / 2;
  const spacing = 292 / bar;
  const chord = tones[1];
  const second = beat % pageLength >= bar;
  const x = 125 + (beat % bar) * spacing + (second && !split ? 300 : 0) + (mark && beat % bar === 0 ? 12 : 0);
  const y = (bass ? 14 : 110) - step * 8;
  const stem = step < (bass ? -6 : 6) ? 'M9 0v-50' : 'M-9 0v50';
  const width = beats === 4 ? 12 : 9;
  const ledger = bass && step >= 0 ? '<path d="M-17 14H17" stroke="currentColor" stroke-width="1.8"/>' : bass || step === null || step > 0 ? '' :
    '<path d="M-17 110H17' + (step <= -2 ? ' M-17 126H17' : '') + '" stroke="currentColor" stroke-width="1.8"/>';
  const rest = beats === 4 || beats === 2 ?
    '<rect x="-10" y="' + (beats === 4 ? 46 : 54) + '" width="20" height="8" style="fill:currentColor;stroke:none"/>' :
    beats === 0.5 ? '<path d="M7 44L-5 80M7 44Q-7 58 -7 43" fill="none" stroke="currentColor" stroke-width="4"/>' : '<path d="M-5 42L5 54L-3 66L5 73Q-11 68 -4 82" stroke="currentColor" stroke-width="4" fill="none"/>';
  const symbol = step === null ? rest : `${ledger}
    <g transform="translate(0 ${y})">
      ${alteration(mark, -23, 0)}
      ${beats !== 4 ? '<path d="' + stem + '" stroke="currentColor" stroke-width="2"/>' : ''}
      ${beats <= 0.5 ? '<path transform="rotate(' + (step < (bass ? -6 : 6) ? 0 : 180) + ')" d="M8 -50Q24 -39 18 -23Q19 -35 8 -40Z" fill="currentColor"/>' : ''}
      <ellipse rx="${width}" ry="6.6" transform="rotate(-20)" fill="currentColor" stroke="currentColor" stroke-width="2"/>
      ${chord ? '<ellipse cy="-16" rx="9" ry="6.6" fill="currentColor"/><ellipse cy="-16" rx="7" ry="3.5" class="hollow"/>' : ''}
      ${beats === 1.5 || beats === 3 ? '<circle cx="16" cy="' + (step % 2 ? 0 : -7) + '" r="3" fill="currentColor"/>' : ''}
      ${beats >= 2 ? '<ellipse rx="7" ry="3.5" transform="rotate(-24)" class="hollow"/>' : ''}
    </g>`;
  const halfWidth = triplet ? 11 : beats === 0.5 ? 17 : 26;
  const endX = spacing * (tie || slur || 0) + (tie ? 8 : 0);
  const arc = tie || slur ? `<path d="M0 ${y + 11} q${endX / 2} 27 ${endX} ${slur ? -16 : 0}" fill="none" stroke="currentColor" stroke-width="2.5"/>` : '';
  const bracket = triplet === 1 ? `<path d="M-7 21v-6H${spacing * 2 / 3 + 8}v6" fill="none" stroke="currentColor" stroke-width="2"/><text class="notation" x="${spacing / 3}" y="12" text-anchor="middle">3</text>` : '';
  const expression = dynamic && beat % bar === 0 ?
    `<text class="notation" x="-18" y="133">${dynamic}${pedal ? '  Ped.' : ''}</text>${pedal ? '<text class="notation" x="247" y="133">✱</text>' : ''}` : '';
  return `<g class="score-note" transform="translate(${x} ${second && split ? 174 : 0})">
    <rect x="-${halfWidth}" y="3" width="${halfWidth * 2}" height="${bass ? 168 : 164}" rx="10"/>
    ${symbol}${arc}${bracket}${expression}
    <text y="164" text-anchor="middle">${chord ? name + "·" + chord.name : name}</text>
  </g>${tie ? noteSymbol({ ...note, beat: beat + tie, beats: note.beats - tie, tie: null, mark: null }, split, bass) : ''}`;
}

function staff(width, last, second, bass = false, signature, meter = '4/4') {
  return `<g transform="translate(0 ${second ? 174 : 0})">
    <path d="${[30, 46, 62, 78, 94].map(y => 'M8 ' + y + 'H' + width).join(' ')}" stroke="#858d9d" stroke-width="1.55"/>
    <path d="M8 30v64 M398 30v64 M${width} 30v64 ${last ? 'M' + (width - 6) + ' 30v64' : ''}" stroke="#313947" stroke-width="2"/>
    ${last ? '<path d="M' + width + ' 30v64" stroke="#313947" stroke-width="5"/>' : ''}
    ${bass ? '<path d="M18 46C19 21 59 26 47 56Q42 71 17 82Q44 63 39 42Q31 23 18 46Z" fill="#232838"/><circle cx="23" cy="46" r="6"/><circle cx="54" cy="38" r="3"/><circle cx="54" cy="54" r="3"/>' : `<path d="M39 87C16 75 48 51 55 74C64 101 16 105 17 74C18 51 61 34 42 6C21 21 51 94 46 111C43 122 28 119 29 110"
      fill="none" stroke="#232838" stroke-width="4.3" stroke-linecap="round"/>
    <circle cx="31" cy="110" r="5" fill="#232838"/>`}
    <g color="#232838">${alteration(signature, 68, (signature === '♯' ? 30 : 62) + (bass ? 16 : 0))}</g>
    ${second ? '' : `<g transform="translate(${signature ? 16 : 0} 0)"><text x="68" y="60">${meter[0]}</text><text x="68" y="92">${meter[2]}</text></g>`}
  </g>`;
}

function rhythmStaff(width, last, second, tab) {
  const lines = tab ? [36, 54, 72, 90, 108, 126] : [30, 46, 62, 78, 94];
  const start = lines[0], height = lines.at(-1) - start;
  return `<g transform="translate(0 ${second ? 174 : 0})">
    <path d="${lines.map(y => 'M8 ' + y + 'H' + width).join(' ')}" stroke="#858d9d" stroke-width="1.4"/>
    <path d="M8 ${start}v${height} M398 ${start}v${height} M${width} ${start}v${height}" stroke="#313947" stroke-width="2"/>
    ${last ? '<path d="M' + (width - 5) + ' ' + start + 'v' + height + '" stroke="#313947" stroke-width="3"/>' : ''}
    ${tab ? '<text class="tab-label" x="15" y="86">TAB</text>' :
      '<path d="M30 43v38 M42 43v38" stroke="#313947" stroke-width="7"/>'}
    <text x="68" y="${start + 30}">4</text><text x="68" y="${start + 62}">4</text>
  </g>`;
}

function rhythmSymbol(note, split, tab) {
  const second = note.beat % 8 >= 4;
  const x = 125 + (note.beat % 4) * 73 + (second && !split ? 300 : 0);
  const w = note.beats === 0.5 ? 16 : 24;
  const tabNotes = () => {
    const frets = note.shape ?? Array.from({ length: 6 }, (_, i) => note.tones[0].string === i ? note.tones[0].fret : null);
    return frets.map((fret, i) => fret === null ? '' :
      `<text class="notation fret-number" y="${132 - i * 18}" text-anchor="middle">${fret < 0 ? '×' : fret}</text>`).join('') +
      (note.stroke ? `<text class="notation" y="21" text-anchor="middle">${note.chord} ${note.stroke}</text>` : '');
  };
  const drums = () => note.tones.map(({ sound }) => {
    const y = { kick: 86, snare: 54, closedHat: 22, openHat: 22 }[sound];
    const head = y === 22 ? '<path d="M-6 -6L6 6M-6 6L6 -6" stroke="currentColor" stroke-width="3"/>' :
      '<ellipse rx="8" ry="6" transform="rotate(-20)" fill="currentColor"/>';
    const tail = note.beats === 0.5 ? '<path d="M-6 39q-14 -9 -10 -20" stroke="currentColor" fill="none" stroke-width="3"/>' : '';
    return `<g transform="translate(0 ${y})">${head}
      ${sound === 'openHat' ? '<circle r="10" fill="none" stroke="currentColor" stroke-width="2"/>' : ''}
      <path d="M-6 4V40" stroke="currentColor" stroke-width="2"/>${tail}</g>`;
  }).join('');
  return `<g class="score-note" transform="translate(${x} ${second && split ? 174 : 0})">
    <rect x="-${w}" y="3" width="${2 * w}" height="167" rx="9"/>
    ${tab ? tabNotes() : drums()}
    <text text-anchor="middle" y="160">${note.stroke || note.tones.map(t => t.key).join('+')}</text>
  </g>`;
}

export function scoreMarkup(visible, last, split, { grandStaff: grand, signature, meter, instrument }) {
  const tab = instrument === 'acoustic';
  const rhythm = tab || instrument === 'drums';
  const bass = instrument === 'bass-guitar';
  const system = (width, end, row) => rhythm ? rhythmStaff(width, end, row, tab) :
    staff(width, end, row, bass, signature, meter);
  if (visible.some(n => n.tie)) split = false;
  if (grand) split = false;
  const single = visible.every(note => note.beat % note.pageLength < note.pageLength / 2);
  if (single) split = false;
  const width = split || single ? 404 : 708;
  // Only the built-in, numeric lesson data and fixed solfège names enter the SVG.
  return `<svg viewBox="0 0 ${width} ${grand ? 342 : split ? 348 : 174}" aria-hidden="true">
    ${system(width - 6, !split && last, false)}
    ${split ? system(width - 6, last, true) : ''}
    ${grand ? '<path d="M8 30V262 M398 30V262 ' + (single ? '' : 'M702 30V262') + '" stroke="#313947" stroke-width="2"/><g transform="translate(0 168)">' + staff(width - 6, last, false, true, signature, meter) + '</g>' : ''}
    <path class="play-cursor" d="M0 8V${grand ? 327 : 145}" visibility="hidden"/>
    ${visible.map((note, index) => {
      const symbols = rhythm ? rhythmSymbol(note, split, tab) : bass ?
        noteSymbol({ ...note, ...note.tones[0], tones: [], name: note.tones[0].pitch }, split, true) :
        grand || note.rests ? [...note.tones, ...(note.rests ?? [])].map((tone, i) => {
        const peers = note.tones.filter(t => t.bass === tone.bass);
        const name = peers.length > 1 ? (tone === peers[0] ? peers.map(t => t.name.replace('낮은 ', '')).join('·') : '') : tone.name;
        const symbol = noteSymbol({ ...tone, name, beat: note.beat, pageLength: note.pageLength, tones: [] }, split, tone.bass);
        return `<g data-tone="${i}" transform="translate(0 ${tone.bass ? 168 : 0})">${symbol}</g>`;
      }).join('') : noteSymbol(note, split);
      return `<g data-attack="${index}">${symbols}</g>`;
    }).join('')}
  </svg>`;
}
