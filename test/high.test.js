// Этап 58 «Запас „Высокой“»: свет ламп лавки и домика — только в своей комнате (наружу — сквозь дверь и окна),
// ночной свет карты базы от этих ламп за стены не выходит.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lampRoomAt } from '../client/lights.js';
import { shopRooms, SHOP, HALL, VDOOR } from '../client/shopplan.js';
import { houseRoom, HOUSE, ROOM } from '../client/houseplan.js';
import { glowSplat } from '../client/lightmap.js';

const by = 1.2; // пол (настил); числа ниже — от него
const HALL_L = [-10.8, by + 2.16, 12.95]; // лампа зала (shop.js)
const NOOK_L = [SHOP.x1 - 0.55, by + 2.17, 12.9]; // лампа продавца (scenery.js)
const HOUSE_L = [-32.55, by + 2.05, 10.25]; // лампа домика (house.js)

test('зал лавки: внутри светло, за стеной темно, в открытую дверь — полоса света на настил', () => {
  let door = 0;
  let vdoor = 0;
  const R = shopRooms(by, () => door, () => vdoor).hall;
  // внутри: пол, стены изнутри, потолок
  for (const P of [[-12.5, by, 11], [-9, by + 0.01, 15], [-12.84, by + 1.2, 13], [-10, by + 2.66, 12]]) assert.equal(lampRoomAt(R, HALL_L, P), 1, `внутри: ${P}`);
  // снаружи у северной стены — восточнее двери: темно и при открытой двери (луч упирается в стену)
  for (door of [0, 1]) {
    assert.equal(lampRoomAt(R, HALL_L, [-9.5, by, 9.6]), 0, `настил у стены, дверь ${door}`);
    assert.equal(lampRoomAt(R, HALL_L, [-13.5, by, 13]), 0, `за западной стеной, дверь ${door}`);
    assert.equal(lampRoomAt(R, HALL_L, [-10.5, by, 16.2]), 0, `за южной стеной, дверь ${door}`);
    assert.equal(lampRoomAt(R, HALL_L, [-10.8, by - 0.5, 12.9]), 0, `под полом, дверь ${door}`);
  }
  // перед дверью: закрыта — темно, открыта — светло, приоткрыта — вполсилы
  const front = [-11.7, by, 9.4];
  door = 0;
  assert.equal(lampRoomAt(R, HALL_L, front), 0);
  door = 1;
  assert.equal(lampRoomAt(R, HALL_L, front), 1);
  door = 0.5;
  assert.ok(Math.abs(lampRoomAt(R, HALL_L, front) - 0.5) < 1e-9);
  // в закуток продавца — только в открытую служебную дверь
  const nook = [-8.2, by + 0.5, 12.9];
  vdoor = 0;
  assert.equal(lampRoomAt(R, HALL_L, nook), 0);
  vdoor = 1;
  assert.equal(lampRoomAt(R, HALL_L, nook), 1);
});

test('закуток продавца: свет — в окно прилавка на рынок, под окном и за глухими стенами темно', () => {
  let vdoor = 0;
  const R = shopRooms(by, () => 0, () => vdoor).nook;
  assert.equal(lampRoomAt(R, NOOK_L, [-8, by + 0.95, 12.9]), 1, 'стол продавца');
  assert.equal(lampRoomAt(R, NOOK_L, [-6, by, 10.7]), 1, 'настил рынка — сквозь окно');
  assert.equal(lampRoomAt(R, NOOK_L, [-4.5, by + 1, 13.5]), 1, 'прилавок рынка напротив окна');
  assert.equal(lampRoomAt(R, NOOK_L, [-6.9, by, 12.9]), 0, 'у самой стены под окном — стена заслоняет');
  assert.equal(lampRoomAt(R, NOOK_L, [-8, by, 9.5]), 0, 'за северной стеной');
  assert.equal(lampRoomAt(R, NOOK_L, [-8, by, 16.3]), 0, 'за южной стеной');
  // в зал — только в открытую служебную дверь
  assert.equal(lampRoomAt(R, NOOK_L, [-9.6, by + 0.3, 12.9]), 0);
  vdoor = 1;
  assert.equal(lampRoomAt(R, NOOK_L, [-9.6, by + 0.3, 12.9]), 1);
  // коробка проёма перекрывает грань комнаты: иначе свет не вышел бы и в открытый проём
  const H = shopRooms(by).hall;
  assert.ok(H.holes[0].box[2] < HALL.z0 && H.holes[0].box[5] > HALL.z0 && H.holes[1].box[0] < HALL.x1 && H.holes[1].box[3] > HALL.x1);
  assert.ok(R.holes[0].box[0] < R.box[3] && R.holes[0].box[3] > R.box[3] && R.holes[1].box[0] < R.box[0] && R.holes[1].box[3] > R.box[0]);
  assert.ok(R.holes[1].box[2] === VDOOR.z0 && R.holes[1].box[5] === VDOOR.z1);
});

test('домик: свет — в дверь и в окна, за стенами темно', () => {
  let door = 0;
  const R = houseRoom(by, () => door);
  assert.equal(lampRoomAt(R, HOUSE_L, [-33, by, 9.5]), 1, 'пол');
  assert.equal(lampRoomAt(R, HOUSE_L, [-32, by + 3.2, 10.2]), 1, 'скат крыши изнутри');
  assert.equal(lampRoomAt(R, HOUSE_L, [-35.6, by, 10.2]), 0, 'за западной стеной');
  assert.equal(lampRoomAt(R, HOUSE_L, [-29.4, by, 11.6]), 0, 'у восточной стены южнее двери');
  const out = [-29.2, by, 9.8];
  assert.equal(lampRoomAt(R, HOUSE_L, out), 0, 'перед закрытой дверью');
  door = 1;
  assert.equal(lampRoomAt(R, HOUSE_L, out), 1, 'перед открытой дверью');
  // окно на север, к морю: луч через окно на мостки
  assert.equal(lampRoomAt(R, HOUSE_L, [-31.4, by, 5.5]), 1, 'мостки напротив окна, поодаль');
  assert.equal(lampRoomAt(R, HOUSE_L, [-31.4, by + 0.2, 7.5]), 0, 'у самой стены под окном — стена заслоняет');
  assert.ok(R.box[0] === ROOM.x0 && R.box[3] === ROOM.x1 && R.holes[0].box[3] > HOUSE.x1);
});

test('ночной свет карты базы: пятно лампы в комнате — только внутри неё', () => {
  const cell = 1.25;
  const n = 64;
  const x0 = -40;
  const z1 = 40;
  const box = shopRooms(by).hall.box;
  const L = [HALL_L[0], HALL_L[1], HALL_L[2], 1, 0.85, 0.6, 0.5, 2.5];
  const open = glowSplat([L], x0, z1, cell, n);
  const shut = glowSplat([[...L, box]], x0, z1, cell, n);
  let inside = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell;
      const z = z1 - (j + 0.5) * cell;
      const o = (j * n + i) * 4;
      const inBox = x > box[0] && x < box[3] && z > box[2] && z < box[5];
      if (!inBox) assert.equal(shut.B[o], 0, `снаружи пятна нет: ${x}, ${z}`);
      else if (shut.B[o] > 0) {
        inside++;
        assert.ok(Math.abs(shut.B[o] - open.B[o]) < 1e-9, 'внутри — как прежде');
      }
    }
  assert.ok(inside >= 4, `внутри пятно есть: ${inside} клеток`);
  // снаружи без комнаты пятно было: у северной стены лавки
  const i = Math.floor((-9.5 - x0) / cell);
  const j = Math.floor((z1 - 9.6) / cell);
  assert.ok(open.B[(j * n + i) * 4] > 0.02);
});
