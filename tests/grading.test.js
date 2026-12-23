import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeInt, normalizeFraction } from '../public/js/grading/normalize.js';
import { hashAnswer } from '../public/js/grading/hash.js';
import { evalExpr, divisors, lcm } from '../public/js/grading/math.js';
import { gradeItem, hasBlank, feedbackFor, circled, listNos, getType } from '../public/js/grading/grade.js';

const WS = 'test1234';
const ctx = { worksheetId: WS };
const fr = (n, d) => ({ n: String(n), d: String(d) });

describe('입력값 정리', () => {
  test('공백·전각 숫자·쉼표·앞자리 0', () => {
    assert.equal(normalizeInt(' 40 '), '40');
    assert.equal(normalizeInt('４０'), '40');
    assert.equal(normalizeInt('1,000'), '1000');
    assert.equal(normalizeInt('007'), '7');
    assert.equal(normalizeInt('0'), '0');
    assert.equal(normalizeInt(''), null);
    assert.equal(normalizeInt('4a'), null);
    assert.equal(normalizeInt('-3'), null);
  });
  test('분수: 분모 0이나 빈 칸은 null', () => {
    assert.deepEqual(normalizeFraction(fr(' ２ ', '6')), { n: 2, d: 6 });
    assert.equal(normalizeFraction(fr('1', '0')), null);
    assert.equal(normalizeFraction(fr('', '3')), null);
  });
});

describe('수학 도우미', () => {
  test('혼합 계산은 ×, ÷ 먼저 앞에서부터', () => {
    assert.equal(evalExpr('60 − 72 ÷ 8 + 3 × 2 ='), 57); // 학습지 ① 예시
    assert.equal(evalExpr('90 ÷ 5 × 2 + 4 − 3'), 37);
    assert.equal(evalExpr('(3 + 5) × 2'), 16);
    assert.equal(evalExpr('7 ÷ 2'), null); // 자연수가 아님
    assert.equal(evalExpr('3 + '), null);
  });
  test('약수와 최소공배수', () => {
    assert.deepEqual(divisors(26), [1, 2, 13, 26]);
    assert.equal(lcm(8, 5), 40);
    assert.equal(lcm(8, 2), 8);
  });
});

describe('number', () => {
  const item = { no: 2, type: 'number', problem: { text: '20 − 12 ÷ 4 + 3 × 5 =' }, slots: 1 };
  test('정답 해시와 같으면 맞음, 정리 후 비교', async () => {
    item.answerHash = await hashAnswer(WS, 2, '32');
    assert.deepEqual(await gradeItem(item, ['32'], ctx), { correct: true, reason: null });
    assert.equal((await gradeItem(item, ['３２ '], ctx)).correct, true);
    assert.equal((await gradeItem(item, ['032'], ctx)).correct, true);
    assert.deepEqual(await gradeItem(item, ['33'], ctx), { correct: false, reason: 'wrong' });
    assert.deepEqual(await gradeItem(item, [''], ctx), { correct: false, reason: 'empty' });
  });
  test('같은 정답이라도 차시·문항이 다르면 해시가 다름', async () => {
    assert.notEqual(await hashAnswer(WS, 2, '40'), await hashAnswer(WS, 3, '40'));
    assert.notEqual(await hashAnswer(WS, 2, '40'), await hashAnswer('other', 2, '40'));
  });
});

describe('numberList', () => {
  const item = { no: 6, type: 'numberList', problem: { text: '18의 약수' }, slots: 6 };
  test('작은 순서대로 모두 맞으면 맞음', async () => {
    item.answerHash = await hashAnswer(WS, 6, '1,2,3,6,9,18');
    const r = await gradeItem(item, ['1', '2', '3', '6', '9', '18'], ctx);
    assert.deepEqual(r, { correct: true, reason: null });
  });
  test('수는 맞는데 순서가 틀리면 reason: order', async () => {
    const r = await gradeItem(item, ['18', '1', '2', '3', '6', '9'], ctx);
    assert.deepEqual(r, { correct: false, reason: 'order' });
    assert.equal(feedbackFor(item, r.reason).kind, 'near');
    assert.equal(feedbackFor(item, r.reason).text, '작은 수부터 순서대로 써 볼까요?');
  });
  test('수가 틀리면 순서와 상관없이 wrong', async () => {
    assert.equal((await gradeItem(item, ['1', '2', '3', '6', '9', '17'], ctx)).reason, 'wrong');
    assert.equal((await gradeItem(item, ['17', '1', '2', '3', '6', '9'], ctx)).reason, 'wrong');
    assert.equal((await gradeItem(item, ['1', '1', '3', '6', '9', '18'], ctx)).reason, 'wrong');
  });
  test('빈 칸이 있으면 empty', async () => {
    assert.equal((await gradeItem(item, ['1', '2', '', '6', '9', '18'], ctx)).reason, 'empty');
  });
});

describe('fractionPairLCD', () => {
  const item = { no: 5, type: 'fractionPairLCD', problem: { a: { n: 6, d: 8 }, b: { n: 5, d: 6 } }, slots: 2 };
  test('최소공배수 24로 통분하면 맞음', async () => {
    assert.deepEqual(await gradeItem(item, [fr(18, 24), fr(20, 24)], ctx), { correct: true, reason: null });
  });
  test('크기는 맞는데 공통분모가 최소공배수가 아니면 notLCD', async () => {
    const r = await gradeItem(item, [fr(36, 48), fr(40, 48)], ctx); // 두 분모를 곱한 답
    assert.deepEqual(r, { correct: false, reason: 'notLCD' });
    assert.equal(feedbackFor(item, r.reason).text, '크기는 맞아요! 그런데 공통분모를 최소공배수로 해 볼까요?');
  });
  test('기약분수로 줄인 더 작은 공통분모(12)도 학습지 기준 notLCD', async () => {
    assert.equal((await gradeItem(item, [fr(9, 12), fr(10, 12)], ctx)).reason, 'notLCD');
  });
  test('크기는 맞지만 분모가 서로 다르면 notCommon', async () => {
    assert.equal((await gradeItem(item, [fr(18, 24), fr(5, 6)], ctx)).reason, 'notCommon');
  });
  test('크기가 다르면 notEqual (분자만 바꾸지 않은 실수)', async () => {
    assert.equal((await gradeItem(item, [fr(6, 24), fr(5, 24)], ctx)).reason, 'notEqual');
  });
  test('한쪽 분모가 이미 최소공배수면 원래 분수 그대로도 맞음 (5/6, 1/3 → 5/6, 2/6)', async () => {
    const it = { no: 6, type: 'fractionPairLCD', problem: { a: { n: 5, d: 6 }, b: { n: 1, d: 3 } }, slots: 2 };
    assert.equal((await gradeItem(it, [fr(5, 6), fr(2, 6)], ctx)).correct, true);
    assert.equal((await gradeItem(it, [fr(10, 12), fr(4, 12)], ctx)).reason, 'notLCD');
  });
  test('분모 0, 빈 칸은 empty', async () => {
    assert.equal((await gradeItem(item, [fr(18, 0), fr(20, 24)], ctx)).reason, 'empty');
  });
});

describe('equivalentFractions', () => {
  const item = { no: 2, type: 'equivalentFractions', problem: { f: { n: 2, d: 7 } }, slots: 3 };
  test('분모·분자에 2, 3, 4를 곱한 답', async () => {
    assert.equal((await gradeItem(item, [fr(4, 14), fr(6, 21), fr(8, 28)], ctx)).correct, true);
  });
  test('정답지에 없는 다른 답도 맞음', async () => {
    assert.equal((await gradeItem(item, [fr(10, 35), fr(20, 70), fr(200, 700)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [fr(40, 140), fr(4, 14), fr(14, 49)], ctx)).correct, true); // 순서 상관없음
    const half = { no: 1, type: 'equivalentFractions', problem: { f: { n: 1, d: 2 } }, slots: 3 };
    assert.equal((await gradeItem(half, [fr(5, 10), fr(50, 100), fr(6, 12)], ctx)).correct, true);
  });
  test('원래 분수보다 간단한 분수(약분)도 크기가 같으면 맞음', async () => {
    const it = { no: 1, type: 'equivalentFractions', problem: { f: { n: 4, d: 8 } }, slots: 3 };
    assert.equal((await gradeItem(it, [fr(1, 2), fr(2, 4), fr(8, 16)], ctx)).correct, true);
  });
  test('크기가 다르면 notEqual', async () => {
    assert.equal((await gradeItem(item, [fr(4, 14), fr(6, 21), fr(8, 29)], ctx)).reason, 'notEqual');
    assert.equal((await gradeItem(item, [fr(4, 7), fr(6, 21), fr(8, 28)], ctx)).reason, 'notEqual'); // 분자만 곱함
  });
  test('원래 분수와 똑같으면 same', async () => {
    assert.equal((await gradeItem(item, [fr(2, 7), fr(4, 14), fr(6, 21)], ctx)).reason, 'same');
  });
  test('서로 같은 분수가 있으면 duplicate', async () => {
    const r = await gradeItem(item, [fr(4, 14), fr(4, 14), fr(6, 21)], ctx);
    assert.equal(r.reason, 'duplicate');
    assert.equal(feedbackFor(item, r.reason).kind, 'near');
  });
});

describe('힌트·표시', () => {
  test('교사 힌트가 있으면 기본 힌트 대신', () => {
    const it = { type: 'number', hint: '나눗셈부터!' };
    assert.equal(feedbackFor(it, 'wrong').text, '나눗셈부터!');
    assert.equal(feedbackFor({ type: 'number', hint: '' }, 'wrong').text, getType('number').defaultHint);
  });
  test('거의 맞은 안내가 교사 힌트보다 먼저', () => {
    const it = { type: 'fractionPairLCD', hint: '교사 힌트' };
    assert.equal(feedbackFor(it, 'notLCD').kind, 'near');
    assert.equal(feedbackFor(it, 'notEqual').text, '교사 힌트');
  });
  test('동그라미 번호', () => {
    assert.equal(circled(3), '③');
    assert.equal(circled(12), '⑫');
    assert.equal(circled(21), '㉑');
    assert.equal(listNos([3, 7, 10]), '③, ⑦, ⑩번');
  });
  test('빈 칸 확인', () => {
    assert.equal(hasBlank({ type: 'fractionPairLCD', slots: 2 }, [fr(1, 2), fr('', 2)]), true);
    assert.equal(hasBlank({ type: 'numberList', slots: 2 }, ['1', '2']), false);
  });
});

describe('유형 등록부의 교사 편집기', () => {
  test('number: 정답을 비우면 식을 계산해 해시로 저장', async () => {
    const built = await getType('number').editor.build({ text: '90 ÷ 5 × 2 + 4 − 3 =', answer: '' }, { worksheetId: WS, no: 4 });
    assert.equal(built.answerHash, await hashAnswer(WS, 4, '37'));
    assert.equal(JSON.stringify(built).includes('"37"'), false);
  });
  test('numberList: 칸 수는 정답 개수, 순서는 정렬', async () => {
    const built = await getType('numberList').editor.build({ text: '22의 약수', answer: '22, 1, 11, 2' }, { worksheetId: WS, no: 2 });
    assert.equal(built.slots, 4);
    assert.equal(built.answerHash, await hashAnswer(WS, 2, '1,2,11,22'));
  });
  test('fractionPairLCD: 원래 분수만 저장', async () => {
    const built = await getType('fractionPairLCD').editor.build({ a: '2/9', b: '1/6' });
    assert.deepEqual(built, { problem: { a: { n: 2, d: 9 }, b: { n: 1, d: 6 } }, slots: 2 });
  });
});


describe('학습지 목록(seed-data)의 미리 만든 해시', async () => {
  const { buildSeedWorksheet } = await import('../public/js/seed-data.js');
  test('answerHash가 있으면 계산 대신 그대로 쓰고, 평문은 저장하지 않음', async () => {
    const h = await hashAnswer('demo0001', 2, '6,12,18');
    const { data } = await buildSeedWorksheet({
      id: 'demo0001', semester: '5-1', unitNo: 2, unitName: '약수와 배수', title: '배수 구하기', order: 1,
      items: [{ no: 2, type: 'numberList', problem: { text: '6의 배수 (작은 수부터 3개)' }, slots: 3, answerHash: h }],
    });
    assert.equal(data.items[0].answerHash, h);
    assert.equal(data.items[0].slots, 3);
    const r = await gradeItem(data.items[0], ['6', '12', '18'], { worksheetId: 'demo0001' });
    assert.equal(r.correct, true);
  });
});

describe('compareFractions (분수 크기 비교)', () => {
  const t = getType('compareFractions');
  const item = (a, b) => ({ no: 2, type: 'compareFractions', problem: { a, b }, slots: 1 });
  test('진분수·가분수·대분수 비교', async () => {
    assert.equal((await gradeItem(item({ n: 2, d: 5 }, { n: 3, d: 7 }), ['<'], ctx)).correct, true);
    assert.equal((await gradeItem(item({ n: 2, d: 5 }, { n: 3, d: 7 }), ['>'], ctx)).reason, 'wrong');
    assert.equal((await gradeItem(item({ w: 3, n: 1, d: 4 }, { n: 13, d: 4 }), ['='], ctx)).correct, true);
    assert.equal((await gradeItem(item({ w: 2, n: 1, d: 3 }, { n: 9, d: 5 }), ['>'], ctx)).correct, true);
  });
  test('빈 칸', async () => {
    assert.equal((await gradeItem(item({ n: 1, d: 2 }, { n: 1, d: 3 }), [''], ctx)).reason, 'empty');
    assert.equal(hasBlank(item({ n: 1, d: 2 }, { n: 1, d: 3 }), ['']), true);
    assert.equal(hasBlank(item({ n: 1, d: 2 }, { n: 1, d: 3 }), ['>']), false);
  });
  test('교사 폼: 대분수 "3 2/5"와 가분수 "17/5"', async () => {
    const built = await t.editor.build({ a: '3 2/5', b: '17/5' });
    assert.deepEqual(built, { problem: { a: { w: 3, n: 2, d: 5 }, b: { n: 17, d: 5 } }, slots: 1 });
    assert.deepEqual(t.editor.toForm(built), { a: '3 2/5', b: '17/5' });
    await assert.rejects(t.editor.build({ a: '3/0', b: '1/2' }));
  });
});

describe('fractionCalc (분수의 덧셈·뺄셈)', () => {
  const t = getType('fractionCalc');
  const item = (a, op, b) => ({ no: 3, type: 'fractionCalc', problem: { a, op, b }, slots: 1 });
  const mx = (w, n, d) => ({ w: String(w), n: String(n), d: String(d) });
  const add = item({ n: 3, d: 8 }, '+', { n: 5, d: 6 }); // 29/24 = 1 5/24
  const sub = item({ w: 5, n: 1, d: 6 }, '-', { w: 2, n: 1, d: 3 }); // 2 5/6
  test('대분수로 쓴 기약분수만 정답', async () => {
    assert.equal((await gradeItem(add, [mx(1, 5, 24)], ctx)).correct, true);
    assert.equal((await gradeItem(sub, [mx(2, 5, 6)], ctx)).correct, true);
    assert.equal((await gradeItem(add, [mx(1, 7, 24)], ctx)).reason, 'wrong');
  });
  test('거의 맞음: 가분수, 약분 안 함', async () => {
    assert.equal((await gradeItem(add, [mx('', 29, 24)], ctx)).reason, 'improper');
    assert.equal((await gradeItem(add, [mx(1, 10, 48)], ctx)).reason, 'notReduced');
    assert.equal(feedbackFor(add, 'improper').kind, 'near');
  });
  test('진분수 답은 자연수 칸을 비워도 됨, 자연수 답은 분수 칸을 비워도 됨', async () => {
    const p = item({ n: 1, d: 6 }, '+', { n: 1, d: 4 }); // 5/12
    assert.equal((await gradeItem(p, [mx('', 5, 12)], ctx)).correct, true);
    assert.equal((await gradeItem(p, [mx('0', 5, 12)], ctx)).correct, true);
    const whole = item({ n: 1, d: 2 }, '+', { n: 1, d: 2 });
    assert.equal((await gradeItem(whole, [mx(1, '', '')], ctx)).correct, true);
  });
  test('빈 칸', () => {
    assert.equal(hasBlank(add, [mx('', '', '')]), true);
    assert.equal(hasBlank(add, [mx(1, 5, '')]), true);
    assert.equal(hasBlank(add, [mx('', 5, 24)]), false);
    assert.equal(hasBlank(add, [mx(2, '', '')]), false);
  });
  test('교사 폼', async () => {
    const built = await t.editor.build({ a: '3 1/2', op: '−', b: '1/3' });
    assert.deepEqual(built, { problem: { a: { w: 3, n: 1, d: 2 }, b: { n: 1, d: 3 }, op: '-' }, slots: 1 });
    assert.deepEqual(t.editor.toForm(built), { a: '3 1/2', op: '-', b: '1/3', improper: '', reduce: '' });
    await assert.rejects(t.editor.build({ a: '1/3', op: '-', b: '1/2' }));
  });
});

describe('fractionCalc 가분수 허용 (improperOk)', () => {
  const item = { no: 5, type: 'fractionCalc', problem: { a: { n: 1, d: 4 }, op: '+', b: { n: 5, d: 6 }, improperOk: true }, slots: 1 };
  const mx = (w, n, d) => ({ w: String(w), n: String(n), d: String(d) });
  test('13/12와 1 1/12 모두 정답, 약분 안 한 26/24는 거의 맞음', async () => {
    assert.equal((await gradeItem(item, [mx('', 13, 12)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx(1, 1, 12)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx('', 26, 24)], ctx)).reason, 'notReduced');
  });
  test('교사 폼의 O 표시', async () => {
    const t = getType('fractionCalc');
    const built = await t.editor.build({ a: '1/4', op: '+', b: '5/6', improper: 'O' });
    assert.equal(built.problem.improperOk, true);
    assert.equal(t.editor.toForm(built).improper, 'O');
    assert.equal('improperOk' in (await t.editor.build({ a: '1/4', op: '+', b: '5/6', improper: '' })).problem, false);
  });
});

describe('fractionCalc 약분 안 해도 정답 (reduceOk)', () => {
  const mx = (w, n, d) => ({ w: String(w), n: String(n), d: String(d) });
  const item = { no: 1, type: 'fractionCalc', problem: { a: { w: 1, n: 1, d: 4 }, op: '+', b: { w: 1, n: 1, d: 4 }, reduceOk: true }, slots: 1 };
  test('2 2/4, 2 1/2 모두 정답 · 가분수는 여전히 안내 · 틀린 값은 오답', async () => {
    assert.equal((await gradeItem(item, [mx(2, 2, 4)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx(2, 1, 2)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx('', 10, 4)], ctx)).reason, 'improper');
    assert.equal((await gradeItem(item, [mx(2, 3, 4)], ctx)).reason, 'wrong');
  });
  test('improperOk와 함께면 26/24도 정답', async () => {
    const both = { no: 5, type: 'fractionCalc', problem: { a: { n: 1, d: 4 }, op: '+', b: { n: 5, d: 6 }, improperOk: true, reduceOk: true }, slots: 1 };
    assert.equal((await gradeItem(both, [mx('', 26, 24)], ctx)).correct, true);
    assert.equal((await gradeItem(both, [mx(1, 2, 24)], ctx)).correct, true);
  });
  test('교사 폼의 O 표시', async () => {
    const t = getType('fractionCalc');
    const built = await t.editor.build({ a: '1/4', op: '+', b: '5/6', reduce: 'O' });
    assert.equal(built.problem.reduceOk, true);
    assert.equal(t.editor.toForm(built).reduce, 'O');
  });
});

describe('polygonArea', () => {
  const it3 = (shape, a, b) => ({ no: 2, type: 'polygonArea', problem: { shape, a, b }, slots: 1 });
  test('넓이 계산 채점', async () => {
    assert.equal((await gradeItem(it3('rect', 9, 6), ['54'], ctx)).correct, true);
    assert.equal((await gradeItem(it3('para', 8, 7), ['56'], ctx)).correct, true);
    assert.equal((await gradeItem(it3('tri', 6, 8), ['24'], ctx)).correct, true);
    assert.equal((await gradeItem(it3('tri', 6, 8), ['48'], ctx)).reason, 'notHalved');
    assert.equal((await gradeItem(it3('rect', 9, 6), ['30'], ctx)).reason, 'perimeter');
    assert.equal((await gradeItem(it3('rect', 9, 6), ['55'], ctx)).reason, 'wrong');
    assert.equal((await gradeItem(it3('rect', 9, 6), [''], ctx)).reason, 'empty');
    assert.equal(feedbackFor(it3('tri', 6, 8), 'notHalved').kind, 'near');
  });
  test('그림에 길이 표시', () => {
    const html = getType('polygonArea').problemHtml(it3('para', 8, 7));
    assert.match(html, /<svg/);
    assert.match(html, /8 cm/);
    assert.match(html, /7 cm/);
  });
  test('교사 폼', async () => {
    const t = getType('polygonArea');
    const built = await t.editor.build({ shape: '평행사변형', a: '8', b: '7' });
    assert.deepEqual(built.problem, { shape: 'para', a: 8, b: 7 });
    assert.deepEqual(t.editor.toForm(built), { shape: '평행사변형', a: '8', b: '7', c: '' });
    await assert.rejects(t.editor.build({ shape: '원', a: '8', b: '7' }));
    await assert.rejects(t.editor.build({ shape: '삼각형', a: '3', b: '5' }));
  });
});

describe('부분 번호 (label, part)', () => {
  test('표시 번호와 목록', async () => {
    const { noMark, noName, noShort, listItems } = await import('../public/js/grading/grade.js');
    const r = { no: 3, label: 3, part: '직사각형' };
    const p = { no: 13, label: 3, part: '평행사변형' };
    assert.equal(noMark(p), '③');
    assert.equal(noName(p), '평행사변형 ③');
    assert.equal(noShort(p), '평③');
    assert.equal(noMark({ no: 5 }), '⑤');
    assert.equal(listItems([r, p]), '직사각형 ③, 평행사변형 ③번');
  });
});

describe('polygonArea 사다리꼴·마름모', () => {
  const trap = { no: 2, type: 'polygonArea', problem: { shape: 'trap', a: 8, b: 10, c: 11 }, slots: 1 };
  const rhom = { no: 2, type: 'polygonArea', problem: { shape: 'rhom', a: 11, b: 8 }, slots: 1 };
  test('넓이 계산 채점', async () => {
    assert.equal((await gradeItem(trap, ['99'], ctx)).correct, true);
    assert.equal((await gradeItem(trap, ['198'], ctx)).reason, 'notHalved');
    assert.equal((await gradeItem(trap, ['29'], ctx)).reason, 'perimeter');
    assert.equal((await gradeItem(rhom, ['44'], ctx)).correct, true);
    assert.equal((await gradeItem(rhom, ['88'], ctx)).reason, 'notHalved');
    assert.equal((await gradeItem(rhom, ['45'], ctx)).reason, 'wrong');
  });
  test('그림', () => {
    const t = getType('polygonArea');
    assert.match(t.problemHtml(trap), /11 cm/);
    assert.match(t.problemHtml(rhom), /<svg/);
  });
  test('교사 폼', async () => {
    const t = getType('polygonArea');
    const built = await t.editor.build({ shape: '사다리꼴', a: '8', b: '10', c: '11' });
    assert.deepEqual(built.problem, { shape: 'trap', a: 8, b: 10, c: 11 });
    assert.equal(t.editor.toForm(built).c, '11');
    await assert.rejects(t.editor.build({ shape: '사다리꼴', a: '8', b: '10', c: '' }));
    await assert.rejects(t.editor.build({ shape: '사다리꼴', a: '3', b: '4', c: '5' }));
    assert.deepEqual((await t.editor.build({ shape: '마름모', a: '6', b: '6' })).problem, { shape: 'rhom', a: 6, b: 6 });
    await assert.rejects(t.editor.build({ shape: '마름모', a: '3', b: '5' }));
  });
});

describe('fractionCalc 곱셈 (자연수 포함)', () => {
  const mx = (w, n, d) => ({ w: String(w), n: String(n), d: String(d) });
  const N = (w) => ({ w, n: 0, d: 1 });
  const item = { no: 2, type: 'fractionCalc', problem: { a: { w: 2, n: 3, d: 4 }, op: '×', b: N(6), improperOk: true, reduceOk: true }, slots: 1 };
  test('16 1/2, 33/2, 66/4 모두 정답', async () => {
    assert.equal((await gradeItem(item, [mx(16, 1, 2)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx('', 33, 2)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx('', 66, 4)], ctx)).correct, true);
    assert.equal((await gradeItem(item, [mx(12, 3, 4)], ctx)).reason, 'wrong');
  });
  test('자연수 표시와 곱셈 힌트', () => {
    const t = getType('fractionCalc');
    const html = t.problemHtml(item);
    assert.match(html, /×/);
    assert.match(html, /<span class="ptext">6<\/span>/);
    assert.match(feedbackFor(item, 'wrong').text, /곱해/);
    assert.match(feedbackFor({ ...item, problem: { ...item.problem, op: '+' } }, 'wrong').text, /통분/);
  });
  test('교사 폼: 자연수와 ×', async () => {
    const t = getType('fractionCalc');
    const built = await t.editor.build({ a: '6', op: 'x', b: '3/8' });
    assert.deepEqual(built.problem, { a: { w: 6, n: 0, d: 1 }, b: { n: 3, d: 8 }, op: '×' });
    assert.equal(t.editor.toForm(built).a, '6');
  });
});

describe('배포 버전 붙이기 (stamp-version)', () => {
  test('상대 경로 import 와 html 의 js·css 에만 ?v= 를 붙임', async () => {
    const { mkdtempSync, writeFileSync, readFileSync, mkdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { execFileSync } = await import('node:child_process');
    const dir = mkdtempSync(join(tmpdir(), 'stamp-'));
    mkdirSync(join(dir, 'js'));
    writeFileSync(join(dir, 'js', 'a.js'), "import { x } from './b.js';\nimport { y } from 'https://cdn.example/c.js';\n");
    writeFileSync(join(dir, 'index.html'), '<link rel="stylesheet" href="css/s.css" /><link href="https://f.example/x.css" rel="stylesheet" /><script type="module" src="js/a.js"></script>');
    execFileSync(process.execPath, ['scripts/stamp-version.mjs', dir, 'abc']);
    const js = readFileSync(join(dir, 'js', 'a.js'), 'utf8');
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    assert.match(js, /'\.\/b\.js\?v=abc'/);
    assert.match(js, /'https:\/\/cdn\.example\/c\.js'/);
    assert.match(html, /css\/s\.css\?v=abc/);
    assert.match(html, /js\/a\.js\?v=abc/);
    assert.match(html, /https:\/\/f\.example\/x\.css"/);
  });
  test('모르는 도형은 새로고침 안내', async () => {
    const it = { no: 2, type: 'polygonArea', problem: { shape: 'hexagon', a: 3, b: 4 }, slots: 1 };
    assert.match(getType('polygonArea').problemHtml(it), /새로고침/);
    assert.equal((await gradeItem(it, ['12'], ctx)).correct, false);
  });
});

describe('decimalMul 소수의 곱셈', () => {
  const it2 = (...factors) => ({ no: 2, type: 'decimalMul', problem: { factors }, slots: 1 });
  const g = async (item, v) => (await gradeItem(item, [v], ctx)).reason;
  test('값이 같으면 정답', async () => {
    for (const v of ['15.561', '15.5610', '015.561', '１５．５６１', '15,561']) assert.equal(await g(it2('4.94', '3.15'), v), null, v);
    assert.equal(await g(it2('0.5', '0.4', '0.6'), '.12'), null);
    assert.equal(await g(it2('2.5', '4'), '10'), null);
    assert.equal(await g(it2('2.5', '4'), '10.0'), null);
  });
  test('소수점 위치만 틀림 · 틀림 · 잘못된 입력', async () => {
    assert.equal(await g(it2('8.7', '5'), '4.35'), 'point');
    assert.equal(await g(it2('0.6', '0.2', '0.7'), '0.84'), 'point');
    assert.equal(await g(it2('8.7', '5'), '43.6'), 'wrong');
    for (const v of ['', '.', '1.2.3']) assert.equal(await g(it2('8.7', '5'), v), 'empty', v);
    assert.equal(feedbackFor(it2('8.7', '5'), 'point').kind, 'near');
  });
  test('교사 폼', async () => {
    const t = getType('decimalMul');
    const built = await t.editor.build({ text: '0.8 x 0.9 × 2 =' });
    assert.deepEqual(built.problem, { factors: ['0.8', '0.9', '2'] });
    assert.deepEqual(t.editor.toForm(built), { text: '0.8 × 0.9 × 2' });
    await assert.rejects(t.editor.build({ text: '0.8' }));
    await assert.rejects(t.editor.build({ text: '0.8 × 가' }));
  });
});
