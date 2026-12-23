// 예시 학습지 (samples/ 폴더의 매일수학 학습지)
// 문제만 적혀 있습니다. 정답은 문제에서 계산해서 '해시'로만 저장합니다.
//   number     → 식을 계산 (evalExpr)
//   numberList → 약수를 계산 (divisorsOf)
//   분수 유형·도형 넓이·소수 곱셈 → 정답 저장 없이 규칙(계산)으로 채점
//   그 밖의 정답 → answerHash 에 미리 만든 해시를 넣음 (npm run hash -- <답안지번호> <문항번호> <정답>)
// ①번은 학습지에 풀이 예시로 나와 있어서 넣지 않았습니다.
// 새 학습지는 배열 끝에 추가하고, 교사 화면 '새 학습지 불러오기'로 넣습니다.

import { evalExpr, divisors } from './grading/math.js';
import { hashAnswer } from './grading/hash.js';

const F = (n, d) => ({ n, d });
const M = (w, n, d) => ({ w, n, d }); // 대분수 w n/d
const N = (w) => ({ w, n: 0, d: 1 }); // 자연수

export const SEED_WORKSHEETS = [
  {
    id: 'nz9ppoz6',
    semester: '5-1',
    unitNo: 1,
    unitName: '자연수의 혼합 계산',
    title: '덧셈, 뺄셈, 곱셈, 나눗셈의 혼합 계산',
    instruction: '계산을 하세요.',
    order: 10,
    items: [
      [2, '30 − 56 ÷ 7 + 2 × 9 ='],
      [3, '3 + 7 × 6 ÷ 2 − 5 ='],
      [4, '80 ÷ 4 × 3 + 5 − 1 ='],
      [5, '72 × 3 ÷ 8 + 3 − 8 ='],
      [6, '42 ÷ 6 × 5 + 1 − 7 ='],
      [7, '40 × 6 ÷ 4 + 7 − 2 ='],
      [8, '62 × 2 ÷ 4 + 6 − 3 ='],
    ].map(([no, text]) => ({ no, type: 'number', problem: { text } })),
  },
  {
    id: 'zp355tgz',
    semester: '5-1',
    unitNo: 2,
    unitName: '약수와 배수',
    title: '약수 구하기',
    instruction: '약수를 작은 순서로 구하세요.',
    order: 20,
    items: [
      [2, 82], [3, 7], [4, 4], [5, 95], [6, 45], [7, 38],
      [8, 87], [9, 33], [10, 27], [11, 28], [12, 93],
    ].map(([no, n]) => ({ no, type: 'numberList', problem: { text: `${n}의 약수` }, divisorsOf: n })),
  },
  {
    id: 'u80z415c',
    semester: '5-1',
    unitNo: 4,
    unitName: '약분과 통분',
    title: '크기가 같은 분수 만들기',
    instruction: '다음 분수와 크기가 같은 분수를 3개 만드세요.',
    order: 40,
    items: [
      [2, F(1, 5)], [3, F(1, 8)], [4, F(4, 5)], [5, F(7, 8)], [6, F(3, 4)], [7, F(1, 7)],
      [8, F(5, 6)], [9, F(1, 3)], [10, F(1, 6)], [11, F(8, 9)], [12, F(1, 4)],
    ].map(([no, f]) => ({ no, type: 'equivalentFractions', problem: { f }, slots: 3 })),
  },
  {
    id: 'xmy9p5w3',
    semester: '5-1',
    unitNo: 4,
    unitName: '약분과 통분',
    title: '분수 통분하기',
    instruction: '최소공배수를 공통분모로 하여 두 분수를 통분하세요.',
    order: 41,
    items: [
      [2, F(1, 3), F(1, 2)], [3, F(3, 8), F(3, 6)], [4, F(1, 7), F(2, 3)], [5, F(4, 8), F(4, 5)],
      [6, F(7, 8), F(1, 2)], [7, F(1, 4), F(2, 5)], [8, F(5, 6), F(1, 5)], [9, F(8, 9), F(3, 8)],
      [10, F(2, 7), F(1, 5)], [11, F(3, 4), F(6, 7)], [12, F(2, 5), F(6, 7)],
    ].map(([no, a, b]) => ({ no, type: 'fractionPairLCD', problem: { a, b }, slots: 2 })),
  },
  {
    id: 'jupv49gd',
    semester: '5-1',
    unitNo: 4,
    unitName: '약분과 통분',
    title: '분수의 크기 비교 (진분수, 가분수)',
    instruction: '두 분수의 크기를 비교하여 >, =, < 중 알맞은 것을 고르세요.',
    order: 42,
    items: [
      [2, F(1, 14), F(1, 13)], [3, F(16, 3), F(68, 6)], [4, F(3, 14), F(1, 2)], [5, F(12, 6), F(40, 4)],
      [6, F(1, 13), F(3, 8)], [7, F(75, 4), F(86, 7)], [8, F(1, 4), F(1, 9)], [9, F(49, 8), F(57, 7)],
      [10, F(36, 2), F(53, 7)], [11, F(5, 14), F(1, 10)], [12, F(3, 8), F(1, 2)],
    ].map(([no, a, b]) => ({ no, type: 'compareFractions', problem: { a, b }, slots: 1 })),
  },
  {
    id: 'y8k4h0ud',
    semester: '5-1',
    unitNo: 4,
    unitName: '약분과 통분',
    title: '분수의 크기 비교 (대분수)',
    instruction: '두 분수의 크기를 비교하여 >, =, < 중 알맞은 것을 고르세요.',
    order: 43,
    items: [
      [2, M(8, 1, 2), M(8, 2, 3)], [3, M(6, 2, 3), M(6, 1, 2)], [4, M(1, 5, 7), M(1, 1, 2)],
      [5, M(2, 5, 6), M(2, 2, 5)], [6, M(1, 2, 4), M(5, 3, 7)], [7, M(3, 1, 7), M(3, 3, 6)],
      [8, M(1, 6, 8), M(4, 3, 4)], [9, M(1, 4, 8), M(8, 4, 5)], [10, M(5, 4, 6), M(5, 2, 3)],
      [11, M(4, 1, 2), M(4, 3, 5)], [12, M(9, 3, 4), M(9, 1, 2)],
    ].map(([no, a, b]) => ({ no, type: 'compareFractions', problem: { a, b }, slots: 1 })),
  },
  {
    id: 'zdhknyjj',
    semester: '5-1',
    unitNo: 4,
    unitName: '약분과 통분',
    title: '분수의 크기 비교 (혼합)',
    instruction: '두 분수의 크기를 비교하여 >, =, < 중 알맞은 것을 고르세요.',
    order: 44,
    items: [
      [2, M(9, 1, 5), F(15, 6)], [3, F(10, 2), M(7, 3, 7)], [4, F(8, 3), M(8, 3, 4)], [5, M(3, 1, 2), F(20, 5)],
      [6, F(15, 7), M(6, 4, 6)], [7, M(6, 1, 3), F(15, 8)], [8, M(7, 2, 9), F(9, 4)], [9, F(16, 6), M(3, 1, 4)],
      [10, F(8, 7), M(2, 7, 9)], [11, F(10, 3), M(2, 3, 6)], [12, M(2, 1, 6), F(18, 7)],
    ].map(([no, a, b]) => ({ no, type: 'compareFractions', problem: { a, b }, slots: 1 })),
  },
  {
    id: '01pwaz8a',
    semester: '5-1',
    unitNo: 5,
    unitName: '분수의 덧셈과 뺄셈',
    title: '진분수의 덧셈',
    instruction: '분수의 덧셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 50,
    items: [
      [2, F(1, 5), F(1, 2)], [3, F(2, 3), F(1, 4)], [4, F(1, 2), F(1, 5)], [5, F(1, 4), F(5, 6)],
      [6, F(2, 5), F(1, 2)], [7, F(2, 3), F(4, 5)], [8, F(3, 4), F(1, 3)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '+', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'z1g0v0l6',
    semester: '5-1',
    unitNo: 5,
    unitName: '분수의 덧셈과 뺄셈',
    title: '진분수의 뺄셈',
    instruction: '분수의 뺄셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 51,
    items: [
      [2, F(4, 5), F(3, 8)], [3, F(4, 5), F(3, 4)], [4, F(8, 9), F(7, 8)], [5, F(3, 4), F(3, 7)],
      [6, F(5, 6), F(4, 5)], [7, F(4, 5), F(4, 7)], [8, F(3, 4), F(4, 9)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '-', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'zrkqipj8',
    semester: '5-1',
    unitNo: 5,
    unitName: '분수의 덧셈과 뺄셈',
    title: '대분수의 덧셈',
    instruction: '분수의 덧셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 52,
    items: [
      [2, M(2, 7, 8), M(7, 5, 9)], [3, M(1, 6, 7), M(2, 4, 9)], [4, M(9, 5, 7), M(1, 3, 4)], [5, M(2, 5, 6), M(7, 3, 5)],
      [6, M(6, 7, 9), M(7, 3, 5)], [7, M(3, 4, 9), M(1, 4, 7)], [8, M(2, 3, 4), M(3, 7, 9)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '+', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'ku4rynt9',
    semester: '5-1',
    unitNo: 5,
    unitName: '분수의 덧셈과 뺄셈',
    title: '대분수의 뺄셈',
    instruction: '분수의 뺄셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 53,
    items: [
      [2, M(5, 5, 7), M(4, 4, 9)], [3, M(8, 3, 4), M(4, 3, 5)], [4, M(8, 3, 4), M(6, 3, 5)], [5, M(6, 3, 4), M(5, 4, 7)],
      [6, M(8, 3, 4), M(5, 3, 8)], [7, M(8, 4, 5), M(3, 3, 7)], [8, M(4, 8, 9), M(2, 3, 4)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '-', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'mdmkyj7f',
    semester: '5-1',
    unitNo: 6,
    unitName: '다각형의 둘레와 넓이',
    title: '직사각형과 평행사변형의 넓이',
    instruction: '',
    order: 60,
    // 한 장에 두 부분 → 번호는 종이처럼 각 부분 ②~⑧ (label), 저장용 번호(no)는 평행사변형에 10을 더함
    items: [
      ...[[2, 9, 6], [3, 6, 7], [4, 7, 5], [5, 4, 8], [6, 6, 4], [7, 5, 6], [8, 5, 8]].map(([label, a, b]) => ({
        no: label, label, part: '직사각형', section: '직사각형의 넓이를 구하세요.',
        type: 'polygonArea', problem: { shape: 'rect', a, b }, slots: 1,
      })),
      ...[[2, 9, 6], [3, 8, 7], [4, 9, 7], [5, 9, 5], [6, 6, 7], [7, 7, 4], [8, 8, 5]].map(([label, a, b]) => ({
        no: label + 10, label, part: '평행사변형', section: '평행사변형의 넓이를 구하세요.',
        type: 'polygonArea', problem: { shape: 'para', a, b }, slots: 1,
      })),
    ],
  },
  {
    id: 'rymzzlnt',
    semester: '5-1',
    unitNo: 6,
    unitName: '다각형의 둘레와 넓이',
    title: '삼각형의 넓이',
    instruction: '삼각형의 넓이를 구하세요.',
    order: 61,
    items: [
      [2, 6, 8], [3, 7, 4], [4, 6, 5], [5, 4, 4], [6, 6, 4], [7, 9, 4], [8, 8, 9],
    ].map(([no, a, b]) => ({ no, type: 'polygonArea', problem: { shape: 'tri', a, b }, slots: 1 })),
  },
  {
    id: 'epa1m6vq',
    semester: '5-1',
    unitNo: 6,
    unitName: '다각형의 둘레와 넓이',
    title: '사다리꼴의 넓이',
    instruction: '사다리꼴의 넓이를 구하세요.',
    order: 62,
    items: [ // [번호, 윗변, 아랫변, 높이]
      [2, 8, 10, 11], [3, 10, 11, 10], [4, 11, 6, 6], [5, 8, 6, 11], [6, 10, 6, 8], [7, 7, 11, 9], [8, 6, 9, 10],
    ].map(([no, a, b, c]) => ({ no, type: 'polygonArea', problem: { shape: 'trap', a, b, c }, slots: 1 })),
  },
  {
    id: '08mixnji',
    semester: '5-1',
    unitNo: 6,
    unitName: '다각형의 둘레와 넓이',
    title: '마름모의 넓이',
    instruction: '마름모의 넓이를 구하세요.',
    order: 63,
    items: [ // [번호, 가로 대각선, 세로 대각선]
      [2, 11, 8], [3, 9, 6], [4, 8, 6], [5, 7, 6], [6, 8, 8], [7, 6, 6], [8, 8, 11],
    ].map(([no, a, b]) => ({ no, type: 'polygonArea', problem: { shape: 'rhom', a, b }, slots: 1 })),
  },
  {
    id: 't4clkbef',
    semester: '5-2',
    unitNo: 2,
    unitName: '분수의 곱셈',
    title: '진분수×진분수',
    instruction: '곱셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 220,
    items: [
      [2, F(4, 7), F(3, 4)], [3, F(4, 5), F(3, 5)], [4, F(3, 4), F(3, 5)], [5, F(5, 6), F(3, 4)],
      [6, F(3, 4), F(5, 8)], [7, F(4, 5), F(3, 7)], [8, F(5, 7), F(5, 6)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '×', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'j9g0vxvn',
    semester: '5-2',
    unitNo: 2,
    unitName: '분수의 곱셈',
    title: '진분수×자연수',
    instruction: '곱셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 221,
    items: [
      [2, N(8), F(4, 7)], [3, N(9), F(5, 6)], [4, N(3), F(3, 4)], [5, F(4, 5), N(3)],
      [6, N(5), F(3, 4)], [7, F(7, 8), N(9)], [8, F(8, 9), N(5)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '×', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'dpk5cj7b',
    semester: '5-2',
    unitNo: 2,
    unitName: '분수의 곱셈',
    title: '대분수×자연수',
    instruction: '곱셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 222,
    items: [
      [2, M(2, 3, 4), N(6)], [3, M(4, 5, 8), N(9)], [4, N(9), M(2, 3, 5)], [5, M(3, 3, 4), N(3)],
      [6, M(2, 3, 8), N(6)], [7, N(8), M(3, 3, 5)], [8, N(9), M(2, 6, 7)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '×', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: '40m749g2',
    semester: '5-2',
    unitNo: 2,
    unitName: '분수의 곱셈',
    title: '대분수×대분수',
    instruction: '곱셈을 하세요. (약분하지 않아도, 가분수로 써도 정답이에요)',
    order: 223,
    items: [
      [2, M(1, 5, 6), M(4, 3, 4)], [3, M(2, 4, 5), M(4, 5, 8)], [4, M(3, 3, 4), M(4, 5, 8)], [5, M(4, 4, 9), M(1, 7, 8)],
      [6, M(4, 5, 6), M(2, 5, 6)], [7, M(1, 7, 9), M(5, 7, 8)], [8, M(3, 5, 7), M(4, 3, 8)],
    ].map(([no, a, b]) => ({ no, type: 'fractionCalc', problem: { a, op: '×', b, improperOk: true, reduceOk: true }, slots: 1 })),
  },
  {
    id: 'tzxws25l',
    semester: '5-2',
    unitNo: 4,
    unitName: '소수의 곱셈',
    title: '소수와 자연수의 곱셈',
    instruction: '소수의 곱셈을 하세요.',
    order: 240,
    items: [
      [2, '8.7', '5'],
      [3, '1.3', '2'],
      [4, '8.9', '2'],
      [5, '7.4', '7'],
      [6, '4.6', '8'],
      [7, '6.5', '7'],
      [8, '0.6', '9'],
    ].map(([no, ...factors]) => ({ no, type: 'decimalMul', problem: { factors }, slots: 1 })),
  },
  {
    id: 'r05hxrby',
    semester: '5-2',
    unitNo: 4,
    unitName: '소수의 곱셈',
    title: '소수×소수 (소수 한 자리 수)',
    instruction: '소수의 곱셈을 하세요.',
    order: 241,
    items: [
      [2, '5.7', '5.2'],
      [3, '6.2', '8.3'],
      [4, '5.3', '0.9'],
      [5, '9.2', '9.1'],
      [6, '1.4', '4.3'],
      [7, '3.5', '5.5'],
      [8, '1.2', '0.3'],
    ].map(([no, ...factors]) => ({ no, type: 'decimalMul', problem: { factors }, slots: 1 })),
  },
  {
    id: 'xo0ximl0',
    semester: '5-2',
    unitNo: 4,
    unitName: '소수의 곱셈',
    title: '소수×소수 (소수 두 자리 수)',
    instruction: '소수의 곱셈을 하세요.',
    order: 242,
    items: [
      [2, '6.11', '6.84'],
      [3, '4.94', '3.15'],
      [4, '8.91', '9.21'],
      [5, '4.14', '9.66'],
      [6, '2.93', '1.21'],
      [7, '1.48', '6.13'],
      [8, '3.65', '4.84'],
    ].map(([no, ...factors]) => ({ no, type: 'decimalMul', problem: { factors }, slots: 1 })),
  },
  {
    id: '23d7d8io',
    semester: '5-2',
    unitNo: 4,
    unitName: '소수의 곱셈',
    title: '세 소수의 곱셈',
    instruction: '소수의 곱셈을 하세요.',
    order: 243,
    items: [
      [2, '0.8', '0.9', '0.2'],
      [3, '0.8', '0.8', '0.7'],
      [4, '0.6', '0.2', '0.7'],
      [5, '0.3', '0.3', '0.8'],
      [6, '0.8', '0.2', '0.4'],
      [7, '0.4', '0.9', '0.6'],
      [8, '0.5', '0.4', '0.6'],
    ].map(([no, ...factors]) => ({ no, type: 'decimalMul', problem: { factors }, slots: 1 })),
  },
];

/** 시드 문항의 정답(정리된 문자열)을 계산합니다. 분수 유형은 null. */
export function seedAnswer(item) {
  if (item.answerHash) return null;
  if (item.type === 'number') return String(evalExpr(item.problem.text));
  if (item.type === 'numberList') return divisors(item.divisorsOf).join(',');
  return null;
}

/** Firestore에 저장할 모양으로 바꿉니다 (정답 → 해시, 평문은 버림). */
export async function buildSeedWorksheet(ws) {
  const items = [];
  for (const it of ws.items) {
    const out = { no: it.no, type: it.type, problem: it.problem, hint: it.hint || '' };
    for (const k of ['label', 'part', 'section']) if (it[k] != null) out[k] = it[k];
    if (it.answerHash) {
      // 계산으로 만들 수 없는 정답: scripts/hash-answer.mjs 로 미리 만든 해시
      out.answerHash = it.answerHash;
      out.slots = it.slots;
      items.push(out);
      continue;
    }
    const ans = seedAnswer(it);
    if (ans !== null) {
      out.answerHash = await hashAnswer(ws.id, it.no, ans);
      out.slots = it.type === 'numberList' ? ans.split(',').length : 1;
    } else {
      out.slots = it.slots;
    }
    items.push(out);
  }
  const { id, semester, unitNo, unitName, title, instruction, order } = ws;
  return { id, data: { semester, unitNo, unitName, title, instruction, order, published: true, items } };
}

export function seedRoster(count = 20) {
  const students = {};
  for (let i = 1; i <= count; i++) students[i] = `${i}번 학생`;
  return { students };
}
