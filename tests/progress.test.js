import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyResults, emptyProgress, cellState, isPerfect } from '../public/js/progress.js';

const ws = { items: [{ no: 2 }, { no: 3 }, { no: 4 }] };

test('첫 제출: 맞은 문항·틀린 문항 기록', () => {
  const { next, wrongNos } = applyResults(emptyProgress('w', 5), ws, {
    2: { correct: true },
    3: { correct: false, reason: 'notLCD' },
    4: { correct: false, reason: 'wrong' },
  });
  assert.deepEqual(wrongNos, [3, 4]);
  assert.equal(next.done, false);
  assert.equal(next.submits, 1);
  assert.deepEqual(next.items[3], { status: 'wrong', tries: 1, reason: 'notLCD' });
});

test('다시 풀기: 틀린 문항만 다시 채점, 맞은 문항은 그대로', () => {
  let p = applyResults(emptyProgress('w', 5), ws, {
    2: { correct: true },
    3: { correct: false, reason: 'wrong' },
    4: { correct: true },
  }).next;
  const r = applyResults(p, ws, { 3: { correct: true } });
  p = r.next;
  assert.equal(p.done, true);
  assert.deepEqual(r.wrongNos, []);
  assert.equal(p.items[2].tries, 1);
  assert.equal(p.items[3].tries, 2);
  assert.equal(cellState(p.items[2]), 'green');
  assert.equal(cellState(p.items[3]), 'yellow');
  assert.equal(cellState(undefined), 'gray');
  assert.equal(cellState({ status: 'wrong', tries: 3 }), 'red');
  assert.equal(isPerfect(p, ws), false);
});

test('한 번에 다 맞으면 완벽 도장', () => {
  const { next } = applyResults(emptyProgress('w', 1), ws, {
    2: { correct: true },
    3: { correct: true },
    4: { correct: true },
  });
  assert.equal(isPerfect(next, ws), true);
});
