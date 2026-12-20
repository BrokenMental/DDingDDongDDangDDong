import { settings, validSettings } from './resonance.js';

export function setupCustomPresets(apply) {
  const form = document.querySelector('#save-preset');
  const input = form.querySelector('input');
  const list = document.querySelector('#saved-presets');
  const status = document.querySelector('#preset-status');
  const count = document.querySelector('#preset-count');
  let instrument;
  let storageKey;

  function read() {
    const entries = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(entries)) throw new Error('Invalid preset list');
    const presets = new Map();
    for (const [name, value] of entries) {
      if (typeof name !== 'string' || !name.trim() || name.length > input.maxLength ||
          !validSettings(instrument, value) || (instrument === 'drums' && value.release !== 0)) {
        throw new Error('Invalid preset');
      }
      presets.set(name, value);
    }
    return presets;
  }

  function render(presets) {
    list.replaceChildren();
    count.textContent = '(' + presets.size + ')';
    for (const [name, value] of presets) {
      const row = document.createElement('li');
      const load = document.createElement('button');
      load.type = 'button';
      load.textContent = name;
      load.addEventListener('click', () => {
        apply({ ...value });
        status.textContent = '“' + name + '” 울림을 적용했습니다.';
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '삭제';
      remove.setAttribute('aria-label', name + ' 삭제');
      remove.addEventListener('click', () => edit(name, true));
      row.append(load, remove);
      list.append(row);
    }
  }

  function edit(name, deleting = false) {
    try {
      const presets = read();
      if (deleting) {
        if (!window.confirm('“' + name + '” 프리셋을 삭제할까요?')) return;
        presets.delete(name);
      } else {
        if (presets.has(name) && !window.confirm('“' + name + '”을 현재 울림으로 덮어쓸까요?')) return;
        presets.set(name, { ...settings[instrument] });
      }
      localStorage.setItem(storageKey, JSON.stringify([...presets]));
      render(presets);
      if (!deleting) {
        form.reset();
        input.blur();
      }
      status.textContent = '“' + name + (deleting ? '”을 삭제했습니다.' : '”을 저장했습니다.');
    } catch {
      status.textContent = '프리셋을 변경하지 못했습니다. 브라우저 저장 공간을 확인하세요.';
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = input.value.trim();
    if (name) edit(name);
    else {
      status.textContent = '공백 외에 이름을 입력하세요.';
      input.focus();
    }
  });

  return function selectInstrument(name) {
    instrument = name;
    storageKey = 'dding-custom-presets-v1-' + instrument;
    form.reset();
    status.textContent = '';
    try {
      render(read());
    } catch {
      render(new Map());
      status.textContent = '저장한 프리셋을 읽지 못했습니다.';
    }
  };
}
