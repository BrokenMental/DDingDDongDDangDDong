import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeWav } from '../src/wav.js';

test('WAV header describes interleaved stereo PCM16 with clipped peaks', async () => {
  const channels = [[-1, 0, 2], [1, -0.5, -2]];
  const blob = encodeWav({ length: 3, sampleRate: 44100, getChannelData: i => channels[i] });
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(blob.type, 'audio/wav');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
  assert.equal(bytes.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(bytes.readUInt32LE(16), 16);
  assert.equal(bytes.readUInt16LE(20), 1);
  assert.equal(bytes.readUInt16LE(22), 2);
  assert.equal(bytes.readUInt32LE(24), 44100);
  assert.equal(bytes.readUInt32LE(28), 176400);
  assert.equal(bytes.readUInt16LE(32), 4);
  assert.equal(bytes.readUInt16LE(34), 16);
  assert.equal(bytes.toString('ascii', 36, 40), 'data');
  assert.equal(bytes.readUInt32LE(40), 12);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => bytes.readInt16LE(44 + i * 2)),
    [-32768, 32767, 0, -16384, 32767, -32768]);
});
