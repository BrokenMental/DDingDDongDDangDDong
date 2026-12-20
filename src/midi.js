// One selected input. MIDI note 60 is middle C, CC64 controls sustain.
export function midiReceiver({ press, release, pedal, enabled }) {
  const held = new Set();
  const pedals = new Set();
  function reset() {
    for (const id of held) release(id);
    held.clear();
    pedals.clear();
    pedal(false);
  }
  function receive({ data }) {
    if (data.length !== 3) return;
    const [status, number, value] = data;
    const command = status & 0xf0;
    const channel = status & 15;
    const id = 'midi-' + channel + '-' + number;
    if (command === 0xb0) {
      if (number === 120 || number === 123) reset();
      if (number === 64) {
        if (value >= 64 && enabled()) pedals.add(channel);
        else pedals.delete(channel);
        pedal(pedals.size > 0);
      }
    } else if (command === 0x80 || (command === 0x90 && !value)) {
      if (held.delete(id)) release(id);
    } else if (command === 0x90 && enabled() && number >= 48 && number <= 72) {
      if (held.has(id)) release(id);
      held.add(id);
      press(id, number, value / 127);
    }
  }
  return { receive, reset };
}

export function setupMidi(actions) {
  const field = id => document.getElementById(id);
  const button = field('midi-button');
  const dialog = field('midi-dialog');
  const status = field('midi-status');
  const devices = field('midi-devices');
  const connect = field('midi-connect');
  const receiver = midiReceiver(actions);
  let access;
  let input;

  function disconnect() {
    if (!input) return;
    input.onmidimessage = null;
    input.close?.().catch(() => {});
    input = undefined;
    receiver.reset();
    button.textContent = 'MIDI';
    connect.textContent = '연결';
    devices.disabled = false;
  }
  function refresh() {
    if (!access) return;
    const ports = [...access.inputs.values()].filter(port => port.state === 'connected');
    if (input && !ports.includes(input)) disconnect();
    const selected = devices.value;
    devices.replaceChildren(...ports.map(port => new Option(port.name || 'MIDI 입력', port.id)));
    if (ports.some(port => port.id === selected)) devices.value = selected;
    devices.hidden = !ports.length;
    status.textContent = input ? (input.name || 'MIDI') + ' 연결됨' : ports.length ?
      '사용할 장치를 선택하고 연결하세요.' : '입력 장치가 없습니다. USB 연결을 확인하세요.';
  }
  button.onclick = () => {
    actions.silence();
    refresh();
    dialog.showModal();
  };
  field('midi-close').onclick = () => dialog.close();
  connect.onclick = async () => {
    if (input) {
      disconnect();
      refresh();
      return;
    }
    if (!navigator.requestMIDIAccess || !window.isSecureContext) {
      status.textContent = 'Web MIDI 지원 브라우저에서 localhost 또는 HTTPS로 열어 주세요.';
      return;
    }
    connect.disabled = true;
    try {
      const audio = actions.enableAudio();
      const [granted] = await Promise.all([access ?? navigator.requestMIDIAccess({ sysex: false }), audio]);
      const first = !access;
      access = granted;
      access.onstatechange = refresh;
      refresh();
      if (!dialog.open || (first && devices.length > 1)) return;
      const port = access.inputs.get(devices.value);
      if (!port) return;
      await port.open();
      if (!dialog.open || port.state !== 'connected') {
        await port.close();
        return;
      }
      input = port;
      input.onmidimessage = receiver.receive;
      button.textContent = 'MIDI ●';
      connect.textContent = '연결 해제';
      devices.disabled = true;
      refresh();
      dialog.close();
    } catch {
      status.textContent = '연결하지 못했습니다. 브라우저의 MIDI 권한과 장치를 확인하세요.';
    } finally {
      connect.disabled = false;
    }
  };
  window.addEventListener('pagehide', disconnect);
  return receiver.reset;
}
