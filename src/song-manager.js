import { openLibrary, parseProject, projectFile, uniqueTitle, validSong } from './projects.js';
import { defaultSettings, settings, validSettings } from './resonance.js';

export function setupSongs({ getSounds, snapshot, restore, prepare }) {
  const list = document.querySelector('#song-list');
  const manage = document.querySelector('#manage-songs');
  const dialog = document.querySelector('#song-manager');
  const field = id => document.querySelector('#song-' + id);
  const title = field('title');
  const file = field('file');
  const message = field('message');
  const warning = field('warning');
  const instruments = Object.keys(settings);
  const catalog = new Map(instruments.map(name => [name, new Set(getSounds(name).map(item => item.sound))]));
  const validate = song => validSong(song, catalog, validSettings);
  const initial = { ...snapshot(), title: '나의 첫 곡' };
  let storage;
  try { storage = window.localStorage; } catch { /* A blocked library still allows export. */ }
  const library = openLibrary(storage, initial, validate);
  let loading = false;

  function display() {
    list.replaceChildren(...library.songs.map((song, index) => new Option(song.title, index)));
    list.selectedIndex = library.active;
  }

  function warn(text) {
    warning.hidden = !text;
    warning.textContent = text;
    message.textContent = text;
  }

  function updatedSongs(tracks) {
    const songs = library.songs.slice();
    songs[library.active] = { ...snapshot(tracks), title: library.current.title };
    return songs;
  }

  function commit(songs, index, switchSong = false) {
    try {
      library.commit(songs, index);
    } catch {
      list.selectedIndex = library.active;
      warn('저장할 수 없습니다. 변경 내용을 파일로 내보낸 뒤 다른 탭과 저장 공간을 확인하세요.');
      return false;
    }
    warn('');
    if (switchSong) {
      display();
      restore(structuredClone(library.current));
      dialog.close();
    }
    return true;
  }

  function append(song) {
    const songs = updatedSongs();
    const name = uniqueTitle(songs, song.title);
    songs.push({ ...song, title: name });
    commit(songs, songs.length - 1, true);
  }

  list.onchange = () => {
    commit(updatedSongs(), list.selectedIndex, true);
    list.blur();
  };
  manage.onclick = () => {
    prepare();
    document.querySelector('#current-song').textContent = '현재 곡 · ' + library.current.title;
    title.value = library.current.title;
    message.textContent = warning.textContent;
    dialog.showModal();
    title.select();
  };
  field('close').onclick = () => dialog.close();
  field('rename').onclick = () => {
    const name = title.value.trim();
    if (!name || library.songs.some((song, i) => i !== library.active && song.title === name)) {
      message.textContent = '비어 있지 않은 다른 제목을 입력하세요.';
      return;
    }
    const songs = updatedSongs();
    songs[library.active].title = name;
    if (commit(songs, library.active)) {
      display();
      dialog.close();
    }
  };
  function blankSong(name = '새 곡') {
    return {
      title: name, tracks: [], loop: false, voice: '',
      tempo: { bpm: 120, reference: null, count: false, click: false },
      resonance: Object.fromEntries(instruments.map(name => [name, defaultSettings(name)])),
    };
  }
  field('new').onclick = () => append(blankSong(title.value.trim() === library.current.title ? '새 곡' : title.value));
  field('copy').onclick = () => append({ ...snapshot(), title: title.value.trim() || library.current.title });
  field('delete').onclick = () => {
    if (!window.confirm('“' + library.current.title + '” 곡을 삭제할까요? 이 작업은 되돌릴 수 없습니다.')) return;
    const songs = library.songs.filter((_, i) => i !== library.active);
    if (!songs.length) songs.push(blankSong());
    commit(songs, Math.min(library.active, songs.length - 1), true);
  };

  field('export').onclick = () => {
    const song = { ...snapshot(), title: library.current.title };
    const blob = new Blob([projectFile(song)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = song.title.replace(/[\\/:*?"<>|]/g, '_') + '.dding.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    message.textContent = '프로젝트 다운로드를 요청했습니다.';
  };
  field('import').onclick = () => file.click();
  dialog.oncancel = event => { if (loading) event.preventDefault(); };
  file.onchange = async () => {
    const [source] = file.files;
    if (!source || loading) return;
    file.value = '';
    loading = true;
    for (const button of dialog.querySelectorAll('button')) button.disabled = true;
    message.textContent = '파일 확인 중';
    try {
      if (source.size > 16 * 1024 * 1024) throw new Error('File too large');
      const song = parseProject(await source.text(), validate);
      append(song);
    } catch {
      message.textContent = '파일을 열 수 없습니다. 이 앱에서 내보낸 16MB 이하의 프로젝트 JSON인지 확인하세요.';
    } finally {
      loading = false;
      for (const button of dialog.querySelectorAll('button')) button.disabled = false;
    }
  };

  display();
  if (library.blocked) warn('곡 목록을 읽을 수 없어 자동 저장이 중지됐습니다. 기존 저장 데이터는 유지됩니다.');
  return {
    initial: structuredClone(library.current),
    save(tracks) { return commit(updatedSongs(tracks), library.active); },
    setBusy(busy) { list.disabled = manage.disabled = busy; },
  };
}
