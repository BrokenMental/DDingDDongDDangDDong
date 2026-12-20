const limit = 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });
const invalid = () => { throw Error('손상되었거나 지원하지 않는 MXL 파일입니다.'); };

// Read only the directory, container and selected score. Never extract files to disk.
export async function zipReader(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let end = data.length - 22;
  while (end >= 0 && end >= data.length - 65557 &&
    (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== data.length)) end--;
  if (end < 0 || end < data.length - 65557 || u32(end + 4) || u16(end + 10) > 512) invalid();
  const entries = new Map();
  let pos = u32(end + 16);
  for (let n = 0; n < u16(end + 10); n++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) invalid();
    const name = decoder.decode(data.subarray(pos + 46, pos + 46 + u16(pos + 28)));
    if (entries.has(name)) invalid();
    entries.set(name, pos);
    pos += 46 + u16(pos + 28) + u16(pos + 30) + u16(pos + 32);
  }
  if (pos !== end) invalid();

  return async name => {
    const i = entries.get(name);
    if (i === undefined || u16(i + 8) & 1) invalid();
    const method = u16(i + 10);
    const size = u32(i + 24);
    const local = u32(i + 42);
    if (size > limit) throw Error('압축 해제한 악보는 1MB 이하여야 합니다.');
    if (local + 30 > end || u32(local) !== 0x04034b50 || u16(local + 8) !== method) invalid();
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    const finish = start + u32(i + 20);
    if (finish > u32(end + 16)) invalid();
    const packed = data.subarray(start, finish);
    let bytes = packed;
    if (method === 8) {
      if (!globalThis.DecompressionStream) throw Error('이 브라우저에서는 압축하지 않은 악보를 사용하세요.');
      const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const reader = stream.getReader();
      bytes = new Uint8Array(size);
      let written = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (written + value.length > size) {
          await reader.cancel();
          invalid();
        }
        bytes.set(value, written);
        written += value.length;
      }
      if (written !== size) invalid();
    } else if (method !== 0 || packed.length !== size) invalid();
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    if ((~crc >>> 0) !== u32(i + 16)) invalid();
    return decoder.decode(bytes);
  };
}

export async function readScoreFile(file) {
  if (file.size > 4 * limit) throw Error('파일은 최대 4MB까지 열 수 있습니다.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 80 || bytes[1] !== 75) {
    if (bytes.length > limit) throw Error('압축하지 않은 악보는 1MB 이하여야 합니다.');
    return decoder.decode(bytes);
  }
  const extract = await zipReader(bytes);
  const container = await extract('META-INF/container.xml');
  if (/<!ENTITY|<!DOCTYPE/i.test(container)) invalid();
  const doc = new DOMParser().parseFromString(container, 'application/xml');
  const path = doc.querySelector('container > rootfiles > rootfile')?.getAttribute('full-path');
  if (!path || doc.querySelector('parsererror')) invalid();
  return extract(path);
}
