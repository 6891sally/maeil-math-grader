// ─────────────────────────────────────────────────────────────
// 문제 유형 등록부
//
// 새 유형을 추가하려면 registerType({...})를 하나 더 쓰면 됩니다.
//   id           유형 이름 (worksheets 문서의 item.type 값)
//   label        교사 화면에 보이는 이름
//   input        'int'(숫자 칸) 또는 'fraction'(분수 칸)
//   slotCount    입력 칸 수
//   problemHtml  학생 화면에서 입력 칸 앞에 보이는 문제
//   separator    입력 칸 사이 기호 (기본 ',')
//   grade        채점 → { correct, reason }
//   defaultHint  기본 힌트 (교사가 문항별 힌트를 적으면 그게 우선)
//   nearMiss     '거의 맞은' reason별 안내 문구 (힌트 대신 보여 줌)
//   editor       교사 화면 '학습지 관리'의 입력 칸과 저장 방법
//
// 문항(item) 모양: { no, type, problem, slots, answerHash?, hint? }
// 학생 입력(inputs): int → ['12', ...], fraction → [{n:'2', d:'6'}, ...]
// ─────────────────────────────────────────────────────────────

import { normalizeInt, normalizeFraction } from './normalize.js';
import { hashAnswer } from './hash.js';
import { lcm, sameValue, evalExpr } from './math.js';

export const TYPES = {};

export function registerType(def) {
  TYPES[def.id] = def;
}

export function getType(id) {
  const t = TYPES[id];
  if (!t) throw new Error(`알 수 없는 문제 유형: ${id}`);
  return t;
}

const ok = { correct: true, reason: null };
const no = (reason) => ({ correct: false, reason });

export function fracHtml(n, d) {
  return `<span class="frac"><span class="fn">${esc(n)}</span><span class="fd">${esc(d)}</span></span>`;
}

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** 교사 폼의 "3/4" 같은 글자를 {n, d}로 */
export function parseFractionText(s) {
  const m = String(s ?? '').replace(/\s/g, '').match(/^(\d+)\/(\d+)$/);
  if (!m || Number(m[2]) === 0) return null;
  return { n: Number(m[1]), d: Number(m[2]) };
}

function parseIntList(s) {
  const parts = String(s ?? '')
    .split(/[,\s，、]+/)
    .filter(Boolean)
    .map(normalizeInt);
  if (!parts.length || parts.some((p) => p === null)) return null;
  return parts;
}

// ── number: 숫자 1칸 (예: 혼합 계산) ─────────────────────────
registerType({
  id: 'number',
  label: '숫자 1칸 (예: 혼합 계산)',
  input: 'int',
  slotCount: () => 1,
  problemHtml: (item) => `<span class="ptext">${esc(item.problem.text)}</span>`,
  async grade(item, inputs, { worksheetId }) {
    const v = normalizeInt(inputs[0]);
    if (v === null) return no('empty');
    const h = await hashAnswer(worksheetId, item.no, v);
    return h === item.answerHash ? ok : no('wrong');
  },
  defaultHint: '×, ÷를 먼저 계산했나요? 앞에서부터 차례로 계산해 보세요.',
  nearMiss: {},
  editor: {
    fields: [
      { key: 'text', label: '문제', placeholder: '30 − 56 ÷ 7 + 2 × 9 =' },
      { key: 'answer', label: '정답', placeholder: '비우면 식을 자동 계산', secret: true },
    ],
    toForm: (item) => ({ text: item.problem.text, answer: '' }),
    async build(v, { worksheetId, no: itemNo, existing }) {
      const text = String(v.text ?? '').trim();
      if (!text) throw new Error('문제를 적어 주세요.');
      let answer = normalizeInt(v.answer);
      if (answer === null && String(v.answer ?? '').trim() === '') {
        if (existing?.answerHash) return { problem: { text }, slots: 1, answerHash: existing.answerHash };
        const auto = evalExpr(text);
        if (auto === null) throw new Error('정답을 적어 주세요. (식을 자동 계산할 수 없어요)');
        answer = String(auto);
      }
      if (answer === null) throw new Error('정답은 숫자로 적어 주세요.');
      return { problem: { text }, slots: 1, answerHash: await hashAnswer(worksheetId, itemNo, answer) };
    },
  },
});

// ── numberList: 숫자 여러 칸, 작은 순서대로 (예: 약수 구하기) ──
registerType({
  id: 'numberList',
  label: '숫자 여러 칸, 작은 순서 (예: 약수)',
  input: 'int',
  slotCount: (item) => item.slots,
  problemHtml: (item) => `<span class="ptext">${esc(item.problem.text)}</span><span class="arrow">→</span>`,
  async grade(item, inputs, { worksheetId }) {
    const vals = inputs.map(normalizeInt);
    if (vals.some((v) => v === null)) return no('empty');
    const nums = vals.map(Number);
    const ascending = nums.every((x, i) => i === 0 || nums[i - 1] < x);
    const hashOf = (list) => hashAnswer(worksheetId, item.no, list.join(','));
    if (ascending) {
      return (await hashOf(nums)) === item.answerHash ? ok : no('wrong');
    }
    // 순서만 틀렸는지 확인: 정렬해서 맞으면 'order'
    const sorted = [...nums].sort((a, b) => a - b);
    const distinct = sorted.every((x, i) => i === 0 || sorted[i - 1] < x);
    if (distinct && (await hashOf(sorted)) === item.answerHash) return no('order');
    return no('wrong');
  },
  defaultHint: '1부터 차례로 나누어떨어지는지 확인해 보세요. 빠뜨린 수가 없나요?',
  nearMiss: { order: '작은 수부터 순서대로 써 볼까요?' },
  editor: {
    fields: [
      { key: 'text', label: '문제', placeholder: '12의 약수' },
      { key: 'answer', label: '정답 (쉼표로)', placeholder: '1, 2, 3, 4, 6, 12', secret: true },
    ],
    toForm: (item) => ({ text: item.problem.text, answer: '' }),
    async build(v, { worksheetId, no: itemNo, existing }) {
      const text = String(v.text ?? '').trim();
      if (!text) throw new Error('문제를 적어 주세요.');
      if (String(v.answer ?? '').trim() === '' && existing?.answerHash) {
        return { problem: { text }, slots: existing.slots, answerHash: existing.answerHash };
      }
      const list = parseIntList(v.answer);
      if (!list) throw new Error('정답을 쉼표로 나누어 숫자로 적어 주세요.');
      const nums = list.map(Number).sort((a, b) => a - b);
      return {
        problem: { text },
        slots: nums.length,
        answerHash: await hashAnswer(worksheetId, itemNo, nums.join(',')),
      };
    },
  },
});

// ── fractionPairLCD: 분수 2개를 최소공배수로 통분 ───────────────
// 정답을 저장하지 않고 원래 분수만으로 채점합니다.
registerType({
  id: 'fractionPairLCD',
  label: '분수 통분 (최소공배수)',
  input: 'fraction',
  slotCount: () => 2,
  problemHtml: ({ problem: { a, b } }) =>
    `${fracHtml(a.n, a.d)}<span class="sep">,</span>${fracHtml(b.n, b.d)}<span class="arrow">→</span>`,
  async grade(item, inputs) {
    const { a, b } = item.problem;
    const x = normalizeFraction(inputs[0]);
    const y = normalizeFraction(inputs[1]);
    if (!x || !y) return no('empty');
    if (!sameValue(x, a) || !sameValue(y, b)) return no('notEqual');
    if (x.d !== y.d) return no('notCommon');
    if (x.d !== lcm(a.d, b.d)) return no('notLCD');
    return ok;
  },
  defaultHint: '두 분모의 최소공배수를 먼저 구해 보세요.',
  nearMiss: {
    notLCD: '크기는 맞아요! 그런데 공통분모를 최소공배수로 해 볼까요?',
    notCommon: '크기는 맞아요! 두 분모를 똑같이 맞춰 볼까요?',
  },
  editor: {
    fields: [
      { key: 'a', label: '첫째 분수', placeholder: '1/3' },
      { key: 'b', label: '둘째 분수', placeholder: '1/2' },
    ],
    toForm: (item) => ({ a: `${item.problem.a.n}/${item.problem.a.d}`, b: `${item.problem.b.n}/${item.problem.b.d}` }),
    async build(v) {
      const a = parseFractionText(v.a);
      const b = parseFractionText(v.b);
      if (!a || !b) throw new Error('분수를 3/4처럼 적어 주세요.');
      return { problem: { a, b }, slots: 2 };
    },
  },
});

// ── equivalentFractions: 크기가 같은 분수 n개 ──────────────────
// 정답지에 없는 답(예: 1/2 → 5/10)도 맞게 채점합니다.
registerType({
  id: 'equivalentFractions',
  label: '크기가 같은 분수 만들기',
  input: 'fraction',
  slotCount: (item) => item.slots,
  problemHtml: ({ problem: { f } }) => `${fracHtml(f.n, f.d)}<span class="arrow">=</span>`,
  async grade(item, inputs) {
    const { f } = item.problem;
    const fs = inputs.map(normalizeFraction);
    if (fs.some((x) => !x)) return no('empty');
    if (fs.some((x) => !sameValue(x, f))) return no('notEqual');
    if (fs.some((x) => x.n === f.n && x.d === f.d)) return no('same');
    const keys = new Set(fs.map((x) => `${x.n}/${x.d}`));
    if (keys.size !== fs.length) return no('duplicate');
    return ok;
  },
  defaultHint: '분모와 분자에 같은 수를 곱해 보세요.',
  nearMiss: {
    same: '주어진 분수와 다른 모양으로 써 볼까요?',
    duplicate: '크기는 맞아요! 서로 다른 분수로 써 볼까요?',
  },
  editor: {
    fields: [
      { key: 'f', label: '분수', placeholder: '1/5' },
      { key: 'count', label: '만들 개수', placeholder: '3' },
    ],
    toForm: (item) => ({ f: `${item.problem.f.n}/${item.problem.f.d}`, count: String(item.slots) }),
    async build(v) {
      const f = parseFractionText(v.f);
      if (!f) throw new Error('분수를 1/5처럼 적어 주세요.');
      const count = Number(normalizeInt(v.count) ?? 3) || 3;
      return { problem: { f }, slots: Math.min(count, 6) };
    },
  },
});
