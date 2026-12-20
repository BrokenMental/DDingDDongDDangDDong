export function setupRepeatEditor({ instrumentNames, getInstrument, getSounds, saveRepeat }) {
  const toggle = document.querySelector('[data-add-repeat]');
  const form = document.querySelector('#repeat-editor');
  const fields = form.querySelector('.repeat-fields');
  const heading = form.querySelector('legend');
  const instrument = form.querySelector('#repeat-instrument');
  const sound = form.querySelector('#repeat-sound');
  const interval = form.querySelector('#repeat-interval');
  const count = form.querySelector('#repeat-count');
  const submit = form.querySelector('[data-confirm-repeat]');
  const error = form.querySelector('.repeat-error');
  let target;
  let opener;

  instrument.replaceChildren(...Array.from(instrumentNames, ([value, name]) => new Option(name, value)));

  function updateSounds() {
    sound.replaceChildren(...getSounds(instrument.value).map(({ name, sound: value }) => new Option(name, value)));
  }

  function open(track, source = toggle) {
    target = track;
    opener = source;
    const pattern = track?.repeat;
    instrument.value = instrumentNames.has(pattern?.instrument) ? pattern.instrument : getInstrument();
    updateSounds();
    if (pattern && Array.from(sound.options).some(({ value }) => value === pattern.sound)) sound.value = pattern.sound;
    interval.value = pattern?.interval ?? 0.5;
    count.value = pattern?.count ?? 8;
    heading.textContent = target ? `${target.name} 반복음 편집` : '반복음 추가';
    submit.textContent = target ? '저장' : '추가';
    error.textContent = '';
    form.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    instrument.focus();
  }

  function close() {
    form.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    opener?.focus();
    target = undefined;
    opener = undefined;
  }

  toggle.addEventListener('click', () => {
    if (form.hidden) open();
    else close();
  });
  instrument.addEventListener('change', updateSounds);
  form.querySelector('[data-cancel-repeat]').addEventListener('click', close);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (fields.disabled || !form.reportValidity()) return;

    const seconds = interval.valueAsNumber;
    const repetitions = count.valueAsNumber;
    if (!Number.isSafeInteger(Math.round(seconds * repetitions * 1000))) {
      error.textContent = '간격이나 횟수를 줄여 주세요.';
      return;
    }

    const track = target;
    const repeat = { instrument: instrument.value, sound: sound.value, interval: seconds, count: repetitions };
    close();
    saveRepeat(track, repeat);
  });

  return {
    close,
    open,
    closeFor(track) {
      if (target === track) close();
    },
    setBusy(busy) {
      toggle.disabled = busy;
      fields.disabled = busy;
    },
  };
}
