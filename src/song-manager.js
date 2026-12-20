import { openLibrary, parseProject, projectFile, uniqueTitle, validSong } from './projects.js';
import { defaultSettings, settings, validSettings } from './resonance.js';
import { encodeWav, WavDurationError } from './wav.js';

export function setupSongs({ getSounds, snapshot, restore, prepare, renderAudio }) {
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
  let selection;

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

  function download(blob, extension) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = library.current.title.replace(/[\\/:*?"<>|]/g, '_') + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  function setLoading(busy) {
    loading = busy;
    for (const button of dialog.querySelectorAll('button, input')) button.disabled = busy;
  }
  field('wav').onclick = () => exportWav();
  field('range').onclick = () => exportWav(selection);
  async function exportWav(range) {
    if (loading) return;
    setLoading(true);
    message.textContent = '스테레오 WAV를 만드는 중입니다…';
    try {
      const audio = await renderAudio(range);
      if (!audio) {
        message.textContent = '소리가 나는 트랙이 없습니다. 녹음과 음소거, 음량을 확인하세요.';
        return;
      }
      const wav = encodeWav(audio);
      download(wav, range ? '-구간.wav' : '.wav');
      message.textContent = 'WAV 다운로드를 요청했습니다. ' + audio.duration.toFixed(2) + '초 · 44.1 kHz · 16비트 스테레오';
    } catch (error) {
      if (error instanceof WavDurationError) {
        message.textContent = error.message;
      } else {
        console.error(error);
        message.textContent = 'WAV를 만들지 못했습니다. 악기 소리와 브라우저 메모리를 확인하세요.';
      }
    } finally {
      setLoading(false);
    }
  }
  field('export').onclick = () => {
    const song = { ...snapshot(), title: library.current.title };
    download(new Blob([projectFile(song)], { type: 'application/json' }), '.dding.json');
    message.textContent = '프로젝트 다운로드를 요청했습니다.';
  };
  field('import').onclick = () => file.click();
  dialog.oncancel = event => { if (loading) event.preventDefault(); };
  file.onchange = async () => {
    const [source] = file.files;
    if (!source || loading) return;
    file.value = '';
    setLoading(true);
    message.textContent = '파일 확인 중';
    try {
      if (source.size > 16 * 1024 * 1024) throw new Error('File too large');
      const song = parseProject(await source.text(), validate);
      append(song);
    } catch {
      message.textContent = '파일을 열 수 없습니다. 이 앱에서 내보낸 16MB 이하의 프로젝트 JSON인지 확인하세요.';
    } finally {
      setLoading(false);
    }
  };

  display();
  if (library.blocked) warn('곡 목록을 읽을 수 없어 자동 저장이 중지됐습니다. 기존 저장 데이터는 유지됩니다.');
  return {
    initial: structuredClone(library.current),
    setRange(range, enabled) {
      selection = range;
      field('wav').textContent = enabled ? '전체 WAV 내보내기' : 'WAV 내보내기';
      field('range').hidden = !range;
      if (range) field('range').textContent = '구간 WAV 내보내기 (' + range.start.toFixed(2) + '–' + range.end.toFixed(2) + '초)';
    },
    save(tracks) { return commit(updatedSongs(tracks), library.active); },
    setBusy(busy) { list.disabled = manage.disabled = busy; },
  };
}
