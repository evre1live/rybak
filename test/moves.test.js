// Этап 45 «Герои в движении»: клипы Quaternius в общем файле движений, и игра просит только те, что в нём есть.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { IDLES, IDLE_OPT, THROW, LIFT, EMOTES } from '../client/mocap.js';

const lib = JSON.parse(fs.readFileSync(new URL('../public/models/mocap.json', import.meta.url), 'utf8'));
const dur = (k) => (lib.clips[k].n - 1) / lib.fps;

test('в файле движений — и прежние клипы, и рыбацкие этапа 45', () => {
  for (const k of ['greet_01', 'clap', 'dance_01', 'look_around', 'u_throw', 'u_pickup', 'u_fold', 'u_drink', 'u_crouch']) assert.ok(lib.clips[k] && lib.clips[k].n > 2, k);
  assert.equal(lib.keys.length, 20);
  for (const [k, c] of Object.entries(lib.clips)) {
    const q = Buffer.from(c.q, 'base64');
    assert.equal(q.length, c.n * lib.keys.length * 4 * 2, `${k}: повороты на каждый кадр и сустав`);
  }
});

test('игра просит только существующие клипы, и времена внутри них', () => {
  for (const k of IDLES) assert.ok(lib.clips[k], `стойка ${k}`);
  for (const k of Object.keys(IDLE_OPT)) assert.ok(lib.clips[k] && lib.clips[k].loop, `${k} — по кругу`);
  for (const e of Object.values(EMOTES)) for (const k of e.clips || [e.clip]) assert.ok(lib.clips[k], `жест ${k}`);
  assert.ok(THROW.wind > 0 && THROW.wind < THROW.rel && THROW.rel <= dur(THROW.clip), 'замах раньше броска, бросок внутри клипа');
  assert.ok(LIFT.len <= dur(LIFT.clip) + 0.05, 'подъём улова не длиннее клипа');
});
