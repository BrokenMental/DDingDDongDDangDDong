import test from 'node:test';
import assert from 'node:assert/strict';
import { midiReceiver } from '../src/midi.js';

function harness() {
  const held = new Map();
  const releases = [];
  let sustain;
  let active = true;
  const receiver = midiReceiver({
    enabled: () => active,
    press: (id, note, velocity) => held.set(id, { note, velocity }),
    release: id => { held.delete(id); releases.push(id); },
    pedal: down => { sustain = down; },
  });
  return {
    send: (...data) => receiver.receive({ data }), reset: receiver.reset,
    held, releases, pedal: () => sustain, hide: () => { active = false; },
  };
}

test('MIDI keyboard spans C3 to C5 and handles Note On with zero velocity', () => {
  const m = harness();
  for (const n of [47, 48, 60, 72, 73]) m.send(0x90, n, 127);
  assert.deepEqual([...m.held.values()].map(n => n.note), [48, 60, 72]);
  m.send(0x90, 60, 0);
  m.send(0x80, 72, 10);
  assert.equal(m.held.size, 1);
  m.send(0x90, 48, 50);
  assert.equal(m.held.get('midi-0-48').velocity, 50 / 127);
  assert.equal(m.releases.length, 3);
  m.hide();
  m.send(0x90, 60, 100);
  m.send(0x80, 48, 0);
  assert.equal(m.held.size, 0);
});

test('sustain across channels, all notes off and device reset release held inputs', () => {
  const m = harness();
  m.send(0xb1, 64, 127);
  m.send(0xb0, 64, 64);
  m.send(0xb1, 64, 63);
  assert.ok(m.pedal());
  m.send(0x90, 60, 45);
  m.send(0x91, 60, 80);
  assert.equal(m.held.size, 2);
  m.send(0xb0, 123, 0);
  assert.equal(m.held.size, 0);
  assert.equal(m.pedal(), false);
  m.send(0x90, 60, 80);
  m.reset();
  assert.equal(m.held.size, 0);
});
