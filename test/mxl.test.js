import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zipReader, readScoreFile } from '../src/mxl.js';

const example = readFileSync(new URL('../docs/duet.mxl', import.meta.url));

test('MXL reads stored and deflated files in the example without extracting to disk', async () => {
  const read = await zipReader(example);
  assert.equal(await read('mimetype'), 'application/vnd.recordare.musicxml');
  assert.match(await read('META-INF/container.xml'), /full-path="score.musicxml"/);
  const score = await read('score.musicxml');
  assert.match(score, /아침 종소리/);
  assert.match(score, /<chord\/>/);
  assert.match(score, /<backup>/);
  await assert.rejects(read('missing'));
});

test('MXL rejects damaged archives, bad checksums and oversized scores', async () => {
  await assert.rejects(zipReader(example.subarray(0, -1)));
  const corrupt = Buffer.from(example);
  corrupt[corrupt.indexOf('application/vnd.recordare.musicxml')] ^= 1;
  const read = await zipReader(corrupt);
  await assert.rejects(read('mimetype'));
  const oversized = Buffer.from(example);
  oversized.writeUInt32LE(1048577, oversized.indexOf(Buffer.from([80, 75, 1, 2])) + 24);
  const limited = await zipReader(oversized);
  await assert.rejects(limited('mimetype'), /1MB/);
  await assert.rejects(readScoreFile({ size: 4194305 }), /4MB/);
});
