import { parseMusicXML } from './musicxml.js';
import { readScoreFile } from './mxl.js';
import { scorePages } from './lessons.js';

const prefix = 'dding-sheet-v1:';
const progressKey = id => 'dding-sheet-progress-v1:' + id;
const last = 'dding-last-sheet-v1';

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function entries() {
  const scores = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const item = load(key);
      if (typeof item?.source === 'string' && typeof item.title === 'string') {
        scores.push({ ...item, id: key.slice(prefix.length) });
      }
    }
  } catch { /* A blocked library still allows temporary practice. */ }
  return scores.sort((a, b) => b.date - a.date);
}

function validate(source) {
  const music = parseMusicXML(source);
  if (scorePages(music.timeline).some(page => page.every(note => !note.sound))) {
    throw Error('두 마디 전체가 쉼표인 구간은 지원하지 않습니다.');
  }
  return music;
}

export function saveReading(music, record) {
  if (!music.imported) {
    try { localStorage.removeItem(last); } catch { /* Session only. */ }
    return true;
  }
  if (!music.id || !save(progressKey(music.id), record)) return false;
  return save(last, music.id);
}

export function setupLibrary({ stop, select, removed, current }) {
  const field = id => document.getElementById(id);
  const library = field('score-library');
  const file = field('score-file');
  const status = field('library-status');
  const show = (music, id) => {
    if (library.open) library.close();
    select({ ...music, id }, id ? load(progressKey(id)) : null);
  };
  function refresh() {
    const list = field('library-list');
    list.replaceChildren();
    for (const item of entries()) {
      const row = document.createElement('div');
      const open = document.createElement('button');
      const remove = document.createElement('button');
      const record = load(progressKey(item.id));
      const best = record?.best?.score;
      const label = document.createElement('small');
      label.textContent = item.bars + '마디 · ' + item.meter + (item.grand ? ' · 양손' : '') +
        (record?.done ? ' · 완주' : '') + (Number.isInteger(best) ? ' · 최고 ' + best + '점' : '');
      open.textContent = item.title;
      open.append(label);
      open.onclick = () => {
        try { show(validate(item.source), item.id); }
        catch (error) { status.textContent = error.message; }
      };
      remove.textContent = '삭제';
      remove.setAttribute('aria-label', item.title + ' 삭제');
      remove.onclick = () => {
        if (!confirm('〈' + item.title + '〉 악보와 연습 기록을 이 브라우저에서 삭제할까요?')) return;
        try {
          localStorage.removeItem(prefix + item.id);
          localStorage.removeItem(progressKey(item.id));
          removed(item.id);
          refresh();
        } catch { status.textContent = '삭제하지 못했습니다. 브라우저 저장 권한을 확인하세요.'; }
      };
      row.append(open, remove);
      list.append(row);
    }
    status.textContent = list.children.length ? '악보를 선택하면 마지막 연습 위치로 돌아갑니다.' :
      'MusicXML을 열면 악보와 진도가 이 브라우저에 저장됩니다.';
  }

  field('library-open').onclick = () => {
    stop();
    refresh();
    library.showModal();
  };
  field('close-library').onclick = () => library.close();
  field('import-score').onclick = () => file.click();
  file.onchange = async () => {
    const upload = file.files[0];
    file.value = '';
    if (!upload) return;
    try {
      const source = await readScoreFile(upload);
      const music = validate(source);
      if (!library.open) return;
      const existing = entries().find(item => item.source === source);
      let id = existing?.id;
      if (!existing) {
        id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
        if (!save(prefix + id, { title: music.title, source, date: Date.now(),
          bars: music.bars, meter: music.meter, grand: music.grandStaff })) id = null;
      }
      show(music, id);
    } catch (error) {
      status.textContent = '불러오기 실패 · ' + error.message;
    }
  };

  return () => {
    if (current()) return;
    const id = load(last);
    const item = typeof id === 'string' && load(prefix + id);
    if (item) {
      try { show(validate(item.source), id); }
      catch { /* Fall back to the built-in exercise without deleting user files. */ }
    }
  };
}
