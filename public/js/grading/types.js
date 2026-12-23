// ─────────────────────────────────────────────────────────────
// 문제 유형 등록부
//
// 새 유형을 추가하려면 registerType({...})를 하나 더 쓰면 됩니다.
//   id           유형 이름 (worksheets 문서의 item.type 값)
//   label        교사 화면에 보이는 이름
//   input        'int'(숫자 칸), 'fraction'(분수 칸), 'mixed'(자연수 칸 + 분수 칸),
//                'symbol'(기호 버튼, symbols 목록), 'decimal'(소수점을 쓸 수 있는 칸)
//                (polygonArea 는 int 칸 + 도형 그림)
//   problemAfterHtml  (선택) 입력 칸 뒤에 보이는 문제 (예: 크기 비교의 오른쪽 분수)
//   doneHtml     (선택) 이미 맞힌 문항에 '맞았어요' 대신 보여 줄 모양
//   slotCount    입력 칸 수
//   problemHtml  학생 화면에서 입력 칸 앞에 보이는 문제
//   separator    입력 칸 사이 기호 (기본 ',')
//   grade        채점 → { correct, reason }
//   defaultHint  기본 힌트 (교사가 문항별 힌트를 적으면 그게 우선)
//   hintFor      (선택) 문항에 따라 다른 기본 힌트 (null 이면 defaultHint)
//   nearMiss     '거의 맞은' reason별 안내 문구 (힌트 대신 보여 줌)
//   editor       교사 화면 '학습지 관리'의 입력 칸과 저장 방법
//
// 문항(item) 모양: { no, type, problem, slots, answerHash?, hint? }
// 학생 입력(inputs): int → ['12', ...], fraction → [{n:'2', d:'6'}, ...],
//                   mixed → [{w:'1', n:'2', d:'6'}] (w는 비워도 됨)
// ─────────────────────────────────────────────────────────────

import { normalizeInt, normalizeFraction, normalizeDecimal } from './normalize.js';
import { hashAnswer } from './hash.js';
import { gcd, lcm, sameValue, evalExpr } from './math.js';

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

// ── compareFractions: 두 분수(대분수 포함)의 크기 비교 >, =, < ──────
// 분수 모양: { n, d } 또는 대분수 { w, n, d } (w = 자연수 부분)
// 정답을 저장하지 않고 두 분수의 크기로 채점합니다.
const improper = (f) => ({ n: (f.w || 0) * f.d + f.n, d: f.d });

export function mixedHtml(f) {
  if (f.w && !f.n) return `<span class="ptext">${esc(f.w)}</span>`; // 자연수 (예: 6 → { w: 6, n: 0, d: 1 })
  return f.w ? `<span class="mixed"><span class="whole">${esc(f.w)}</span>${fracHtml(f.n, f.d)}</span>` : fracHtml(f.n, f.d);
}

/** 교사 폼의 "2 1/7" 또는 "85/2"를 분수로 ("6" 같은 자연수는 { w: 6, n: 0, d: 1 }) */
export function parseMixedText(s) {
  const whole = String(s ?? '').trim().match(/^(\d+)$/);
  if (whole) return Number(whole[1]) > 0 ? { w: Number(whole[1]), n: 0, d: 1 } : null;
  const m = String(s ?? '').trim().match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (!m || Number(m[3]) === 0) return null;
  const f = { n: Number(m[2]), d: Number(m[3]) };
  if (m[1] && Number(m[1]) > 0) f.w = Number(m[1]);
  return f;
}
const mixedText = (f) => (f.w && !f.n ? `${f.w}` : f.w ? `${f.w} ${f.n}/${f.d}` : `${f.n}/${f.d}`);

export function compareSymbol(a, b) {
  const x = improper(a);
  const y = improper(b);
  const diff = x.n * y.d - y.n * x.d;
  return diff > 0 ? '>' : diff < 0 ? '<' : '=';
}

registerType({
  id: 'compareFractions',
  label: '분수 크기 비교 (>, =, <)',
  input: 'symbol',
  symbols: ['>', '=', '<'],
  slotCount: () => 1,
  problemHtml: ({ problem: { a } }) => mixedHtml(a),
  problemAfterHtml: ({ problem: { b } }) => mixedHtml(b),
  // 이미 맞힌 문항은 맞힌 기호를 동그라미에 보여 줌
  doneHtml: ({ problem: { a, b } }) => `<span class="syms"><span class="symbtn on">${esc(compareSymbol(a, b))}</span></span>`,
  async grade(item, inputs) {
    const v = String(inputs[0] ?? '').trim();
    if (!v) return no('empty');
    return v === compareSymbol(item.problem.a, item.problem.b) ? ok : no('wrong');
  },
  defaultHint: '자연수 부분부터 비교하거나, 가분수로 바꾸고 통분해서 분자를 비교해 보세요.',
  nearMiss: {},
  editor: {
    fields: [
      { key: 'a', label: '왼쪽 분수', placeholder: '2 1/7 또는 85/2' },
      { key: 'b', label: '오른쪽 분수', placeholder: '1 7/8' },
    ],
    toForm: (item) => ({ a: mixedText(item.problem.a), b: mixedText(item.problem.b) }),
    async build(v) {
      const a = parseMixedText(v.a);
      const b = parseMixedText(v.b);
      if (!a || !b) throw new Error('분수를 3/4 또는 대분수는 2 1/7처럼 적어 주세요.');
      return { problem: { a, b }, slots: 1 };
    },
  },
});

// ── fractionCalc: 분수의 덧셈·뺄셈·곱셈 (진분수·대분수·자연수) ───
// 문제: { a, b, op: '+' | '-' | '×', improperOk? } — a, b는 { n, d }, 대분수 { w, n, d }, 자연수 { w, n: 0, d: 1 }
// improperOk: true 이면 13/12 같은 가분수 답도 정답 (기약분수는 지켜야 함)
// reduceOk: true 이면 약분하지 않은 답(예: 10/12)도 정답
// 답은 자연수 칸(비워도 됨) + 분수 칸. 정답을 저장하지 않고 계산해서 채점합니다.
// 크기가 맞아도 기약분수가 아니거나 가분수로 쓰면 '거의 맞음' 안내를 보여 줘요.
export function calcFraction({ a, b, op }) {
  const x = improper(a);
  const y = improper(b);
  const n = op === '×' ? x.n * y.n : op === '-' ? x.n * y.d - y.n * x.d : x.n * y.d + y.n * x.d;
  const d = x.d * y.d;
  const g = gcd(Math.abs(n), d) || 1;
  return { n: n / g, d: d / g };
}

/** 기약분수 {n, d}를 대분수 모양 { w, n, d }로 (자연수면 n = 0) */
export function toMixed({ n, d }) {
  return { w: Math.floor(n / d), n: n % d, d };
}

const OP_TEXT = { '+': '+', '-': '−', '×': '×' };

registerType({
  id: 'fractionCalc',
  label: '분수의 덧셈·뺄셈·곱셈',
  input: 'mixed',
  slotCount: () => 1,
  problemHtml: ({ problem: { a, b, op } }) =>
    `${mixedHtml(a)}<span class="arrow">${OP_TEXT[op] ?? esc(op)}</span>${mixedHtml(b)}<span class="arrow">=</span>`,
  async grade(item, inputs) {
    const v = inputs[0] || {};
    const w = normalizeInt(v.w);
    const hasFrac = String(v.n ?? '').trim() !== '' || String(v.d ?? '').trim() !== '';
    const f = hasFrac ? normalizeFraction(v) : null;
    if ((w === null && String(v.w ?? '').trim() !== '') || (hasFrac && !f) || (w === null && !f)) return no('empty');
    const W = Number(w ?? 0);
    const ans = calcFraction(item.problem);
    const got = f ? { n: W * f.d + f.n, d: f.d } : { n: W, d: 1 };
    if (!sameValue(got, ans)) return no('wrong');
    if (f && f.n >= f.d && !item.problem.improperOk) return no('improper');
    if (f && (f.n === 0 || (gcd(f.n, f.d) !== 1 && !item.problem.reduceOk))) return no('notReduced');
    return ok;
  },
  defaultHint: '두 분모의 최소공배수로 통분한 다음 계산해 보세요.',
  // 문항에 따라 다른 기본 힌트 (예전 grade.js가 캐시돼 있어도 defaultHint 문자열은 그대로 쓰여서 안전)
  hintFor: (item) =>
    item?.problem?.op === '×' ? '대분수는 가분수로 바꾼 다음, 분자는 분자끼리 분모는 분모끼리 곱해 보세요.' : null,
  nearMiss: {
    improper: '크기는 맞아요! 가분수를 대분수로 바꿔 볼까요?',
    notReduced: '크기는 맞아요! 약분해서 기약분수로 나타내 볼까요?',
  },
  editor: {
    fields: [
      { key: 'a', label: '앞 수', placeholder: '2 3/4, 1/2 또는 6' },
      { key: 'op', label: '+, − 또는 ×', placeholder: '+' },
      { key: 'b', label: '뒤 분수', placeholder: '1 1/3' },
      { key: 'improper', label: '가분수 답도 정답 (O/X)', placeholder: 'X' },
      { key: 'reduce', label: '약분 안 해도 정답 (O/X)', placeholder: 'X' },
    ],
    toForm: (item) => ({
      a: mixedText(item.problem.a), op: item.problem.op, b: mixedText(item.problem.b),
      improper: item.problem.improperOk ? 'O' : '',
      reduce: item.problem.reduceOk ? 'O' : '',
    }),
    async build(v) {
      const a = parseMixedText(v.a);
      const b = parseMixedText(v.b);
      const op = { '+': '+', '-': '-', '−': '-', '－': '-', '＋': '+', '×': '×', x: '×', X: '×', '*': '×', '＊': '×' }[String(v.op ?? '').trim() || '+'];
      if (!a || !b) throw new Error('분수를 3/4, 대분수는 2 1/7, 자연수는 6처럼 적어 주세요.');
      if (!op) throw new Error('+, − 또는 × 를 적어 주세요.');
      if (calcFraction({ a, b, op }).n < 0) throw new Error('답이 0보다 작아요. 앞뒤 분수를 확인해 주세요.');
      const problem = { a, b, op };
      const yes = (x) => /^(o|ㅇ|예|네|y|yes)$/i.test(String(x ?? '').trim());
      if (yes(v.improper)) problem.improperOk = true;
      if (yes(v.reduce)) problem.reduceOk = true;
      return { problem, slots: 1 };
    },
  },
});

// ── polygonArea: 직사각형·평행사변형·삼각형·사다리꼴·마름모의 넓이 ─
// 문제: { shape, a, b, c? } (단위 cm)
//   rect  a 가로, b 세로            para/tri  a 밑변, b 높이
//   trap  a 윗변, b 아랫변, c 높이   rhom      a 가로 대각선, b 세로 대각선
// 그림을 SVG로 그려 보여 주고, 정답을 저장하지 않고 넓이를 계산해서 채점합니다.
export const SHAPE_NAME = { rect: '직사각형', para: '평행사변형', tri: '삼각형', trap: '사다리꼴', rhom: '마름모' };

export function polygonAreaOf({ shape, a, b, c }) {
  if (shape === 'trap') return ((a + b) * c) / 2;
  return shape === 'tri' || shape === 'rhom' ? (a * b) / 2 : a * b;
}

/** 2로 나누기 전 값 (삼각형·사다리꼴·마름모에서 ÷ 2를 잊은 답) */
function beforeHalf({ shape, a, b, c }) {
  if (shape === 'trap') return (a + b) * c;
  return shape === 'tri' || shape === 'rhom' ? a * b : null;
}

function parseShape(s) {
  const t = String(s ?? '').replace(/\s/g, '');
  if (/^(직사각형|정사각형|사각형|rect)$/i.test(t)) return 'rect';
  if (/^(평행사변형|para)$/i.test(t)) return 'para';
  if (/^(삼각형|tri)$/i.test(t)) return 'tri';
  if (/^(사다리꼴|trap)$/i.test(t)) return 'trap';
  if (/^(마름모|rhom)$/i.test(t)) return 'rhom';
  return null;
}

/** 그림 설명 (화면 읽기용, 정답확인표) */
export function shapeText({ shape, a, b, c }) {
  const n = SHAPE_NAME[shape];
  if (shape === 'rect') return `${n} 가로 ${a}cm, 세로 ${b}cm`;
  if (shape === 'trap') return `${n} 윗변 ${a}cm, 아랫변 ${b}cm, 높이 ${c}cm`;
  if (shape === 'rhom') return `${n} 대각선 ${a}cm, ${b}cm`;
  return `${n} 밑변 ${a}cm, 높이 ${b}cm`;
}

/** 넓이 식 (정답확인표) */
export function areaFormula({ shape, a, b, c }) {
  if (shape === 'trap') return `(${a} + ${b}) × ${c} ÷ 2`;
  return shape === 'tri' || shape === 'rhom' ? `${a} × ${b} ÷ 2` : `${a} × ${b}`;
}

/** 도형 그림 (학습지처럼 길이 표시) */
export function shapeSvg({ shape, a, b, c }) {
  const S = 18; // 1 cm 당 px
  const ink = 'var(--ink, #3b3350)';
  const dim = '#5cc6e0';
  const txt = (x, y, s, anchor = 'middle') =>
    `<text x="${x}" y="${y}" font-size="19" text-anchor="${anchor}" dominant-baseline="middle" fill="${ink}" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(s)} cm</text>`;
  const right = (x, y) => `<path d="M${x} ${y - 8}h8v8" fill="none" stroke="#e05a5a" stroke-width="1.5"/>`;
  const arcTop = (x, y, w) => `<path d="M${x} ${y - 2}q${w / 2} -12 ${w} 0" fill="none" stroke="${dim}" stroke-dasharray="3 3"/>`;
  const arcBottom = (x, y, w) => `<path d="M${x} ${y + 2}q${w / 2} 12 ${w} 0" fill="none" stroke="${dim}" stroke-dasharray="3 3"/>`;
  const arcSide = (x, y, h) => `<path d="M${x + 2} ${y}q12 ${h / 2} 0 ${h}" fill="none" stroke="${dim}" stroke-dasharray="3 3"/>`;
  const poly = (pts) => `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="#fff" stroke="${ink}" stroke-width="2"/>`;
  const dash = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ink}" stroke-dasharray="4 3"/>`;
  let body;
  let vw;
  let vh;
  if (shape === 'rect') {
    const W = a * S;
    const H = b * S;
    const x0 = 10;
    const y0 = 30;
    body =
      `<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="#fff" stroke="${ink}" stroke-width="2"/>` +
      arcTop(x0, y0, W) + arcSide(x0 + W, y0, H) +
      txt(x0 + W / 2, y0 - 15, a) +
      txt(x0 + W + 12, y0 + H / 2, b, 'start');
    vw = x0 + W + 66;
    vh = y0 + H + 10;
  } else if (shape === 'trap') {
    const T = a * S;
    const B = b * S;
    const H = c * S;
    const Wm = Math.max(T, B);
    const x0 = 10;
    const y0 = 30;
    const yb = y0 + H;
    const xt = x0 + (Wm - T) / 2;
    const xb = x0 + (Wm - B) / 2;
    const hx = x0 + Wm / 2;
    body =
      poly([[xb, yb], [xb + B, yb], [xt + T, y0], [xt, y0]]) +
      dash(hx, y0, hx, yb) + right(hx, yb) + arcSide(hx, y0, H) +
      arcTop(xt, y0, T) + arcBottom(xb, yb, B) +
      txt(xt + T / 2, y0 - 15, a) +
      txt(xb + B / 2, yb + 18, b) +
      txt(hx + 14, y0 + H / 2, c, 'start');
    vw = Math.max(x0 + Wm, hx + 72) + 10;
    vh = yb + 32;
  } else if (shape === 'rhom') {
    const W = a * S * 1.2; // 마름모는 조금 크게
    const H = b * S * 1.2;
    const x0 = 10;
    const y0 = 10;
    const cx = x0 + W / 2;
    const cy = y0 + H / 2;
    body =
      poly([[x0, cy], [cx, y0], [x0 + W, cy], [cx, y0 + H]]) +
      dash(x0, cy, x0 + W, cy) + dash(cx, y0, cx, y0 + H) +
      `<path d="M${cx} ${cy - 8}h8v8" fill="none" stroke="#e05a5a" stroke-width="1.5"/>` +
      `<path d="M${cx + 2} ${y0}q12 ${H / 2} 0 ${H}" fill="none" stroke="${dim}" stroke-dasharray="3 3"/>` +
      `<path d="M${x0} ${cy + 2}q${W / 2} 12 ${W} 0" fill="none" stroke="${dim}" stroke-dasharray="3 3"/>` +
      txt(cx + 8, cy - 14, b, 'start') +
      txt(cx - 8, cy + 15, a, 'end');
    vw = x0 + W + 10;
    vh = y0 + H + 10;
  } else {
    const W = a * S;
    const H = b * S;
    const x0 = 10;
    const y0 = 10;
    const yb = y0 + H; // 밑변 y
    const sk = shape === 'para' ? Math.round(H * 0.35) : 0;
    const apex = x0 + W * 0.5; // 삼각형 꼭짓점 x
    const hx = shape === 'para' ? x0 + sk + (W - sk) * 0.5 : apex; // 높이 선 x
    body =
      (shape === 'para'
        ? poly([[x0, yb], [x0 + W, yb], [x0 + W + sk, y0], [x0 + sk, y0]])
        : poly([[x0, yb], [x0 + W, yb], [apex, y0]])) +
      dash(hx, y0, hx, yb) + right(hx, yb) + arcSide(hx, y0, H) + arcBottom(x0, yb, W) +
      (shape === 'tri'
        ? `<line x1="${hx + 9}" y1="${y0 + H / 2}" x2="${x0 + W + 8}" y2="${y0 + H / 2}" stroke="${ink}"/>` + txt(x0 + W + 12, y0 + H / 2, b, 'start')
        : txt(hx + 14, y0 + H / 2, b, 'start')) +
      txt(x0 + W / 2, yb + 18, a);
    vw = Math.max(x0 + W + sk, hx + 72, shape === 'tri' ? x0 + W + 70 : 0) + 10;
    vh = yb + 32;
  }
  return `<span class="shape"><svg width="${vw}" height="${vh}" viewBox="0 0 ${vw} ${vh}" role="img" aria-label="${esc(shapeText({ shape, a, b, c }))}">${body}</svg></span>`;
}

registerType({
  id: 'polygonArea',
  label: '도형의 넓이 (직사각형·평행사변형·삼각형·사다리꼴·마름모)',
  input: 'int',
  slotCount: () => 1,
  // 모르는 도형이면 엉뚱한 그림·채점 대신 새로고침 안내 (앞으로 도형이 늘어날 때를 대비)
  problemHtml: (item) =>
    SHAPE_NAME[item.problem.shape] ? shapeSvg(item.problem) : '<span class="ptext">화면을 새로고침해 주세요.</span>',
  problemAfterHtml: () => `<span class="ptext">cm²</span>`,
  doneHtml: (item) => `<span class="ptext done-num">${polygonAreaOf(item.problem)}</span>`,
  async grade(item, inputs) {
    const v = normalizeInt(inputs[0]);
    if (v === null) return no('empty');
    const { shape, a, b, c } = item.problem;
    if (!SHAPE_NAME[shape]) return no('empty');
    const got = Number(v);
    if (got === polygonAreaOf(item.problem)) return ok;
    if (got === beforeHalf(item.problem)) return no('notHalved');
    const sums = shape === 'trap' ? [a + b + c] : shape === 'rect' || shape === 'para' ? [2 * (a + b)] : [a + b];
    if (sums.includes(got)) return no('perimeter');
    return no('wrong');
  },
  defaultHint: '(직사각형) 가로 × 세로, (평행사변형) 밑변 × 높이, (삼각형) 밑변 × 높이 ÷ 2, (사다리꼴) (윗변 + 아랫변) × 높이 ÷ 2, (마름모) 한 대각선 × 다른 대각선 ÷ 2 예요.',
  nearMiss: {
    notHalved: '거의 다 왔어요! 마지막에 2로 나누었나요?',
    perimeter: '길이를 더하기만 했네요. 넓이를 구하는 식을 다시 떠올려 보세요.',
  },
  editor: {
    fields: [
      { key: 'shape', label: '도형 (직사각형/평행사변형/삼각형/사다리꼴/마름모)', placeholder: '직사각형' },
      { key: 'a', label: '가로·밑변·윗변·대각선 (cm)', placeholder: '6' },
      { key: 'b', label: '세로·높이·아랫변·다른 대각선 (cm)', placeholder: '4' },
      { key: 'c', label: '사다리꼴의 높이 (cm, 사다리꼴만)', placeholder: '' },
    ],
    toForm: (item) => ({
      shape: SHAPE_NAME[item.problem.shape], a: String(item.problem.a), b: String(item.problem.b),
      c: item.problem.c == null ? '' : String(item.problem.c),
    }),
    async build(v) {
      const shape = parseShape(v.shape || '직사각형');
      if (!shape) throw new Error('도형은 직사각형, 평행사변형, 삼각형, 사다리꼴, 마름모 중 하나로 적어 주세요.');
      const len = (x) => Number(normalizeInt(x));
      const ok20 = (n) => n > 0 && n <= 20;
      const a = len(v.a);
      const b = len(v.b);
      if (!(ok20(a) && ok20(b))) throw new Error('길이는 1~20 사이의 자연수로 적어 주세요.');
      const problem = { shape, a, b };
      if (shape === 'trap') {
        problem.c = len(v.c);
        if (!ok20(problem.c)) throw new Error('사다리꼴의 높이를 1~20 사이의 자연수로 적어 주세요.');
      }
      if (!Number.isInteger(polygonAreaOf(problem))) throw new Error('넓이가 자연수가 되도록 길이를 바꿔 주세요. (2로 나누어떨어져야 해요)');
      return { problem, slots: 1 };
    },
  },
});

// ── decimalMul: 소수의 곱셈 (자연수 포함, 두 수 이상) ─────────
// 문제: { factors: ['6.4', '4'] } — 소수점 오차가 없도록 글자로 저장하고 정수로 바꿔 곱합니다.
// 정답을 저장하지 않고 계산해서 채점합니다. 15.561과 15.5610은 같은 답이에요.
const splitDecimal = (s) => {
  const [i, f = ''] = s.split('.');
  return { n: BigInt(i + f), p: f.length };
};

export function decimalProduct(factors) {
  let n = 1n;
  let p = 0;
  for (const f of factors) {
    const x = splitDecimal(f);
    n *= x.n;
    p += x.p;
  }
  const digits = String(n).padStart(p + 1, '0');
  return normalizeDecimal(p ? `${digits.slice(0, -p)}.${digits.slice(-p)}` : digits);
}

/** 소수점과 앞뒤 0을 뺀 숫자 배열 (자릿점만 틀린 답 찾기) */
const digitsOnly = (s) => s.replace('.', '').replace(/^0+|0+$/g, '');

registerType({
  id: 'decimalMul',
  label: '소수의 곱셈',
  input: 'decimal',
  slotCount: () => 1,
  problemHtml: (item) => `<span class="ptext">${esc(item.problem.factors.join(' × '))} =</span>`,
  doneHtml: (item) => `<span class="ptext done-num">${decimalProduct(item.problem.factors)}</span>`,
  async grade(item, inputs) {
    const v = normalizeDecimal(inputs[0]);
    if (v === null) return no('empty');
    const ans = decimalProduct(item.problem.factors);
    if (v === ans) return ok;
    return no(digitsOnly(v) === digitsOnly(ans) ? 'point' : 'wrong');
  },
  defaultHint: '자연수의 곱셈처럼 계산한 다음, 곱하는 수들의 소수점 아래 자리 수를 모두 더한 만큼 소수점을 찍어 보세요.',
  nearMiss: {
    point: '숫자는 맞아요! 소수점의 위치를 다시 확인해 볼까요?',
  },
  editor: {
    fields: [{ key: 'text', label: '곱셈식', placeholder: '6.4 × 4' }],
    toForm: (item) => ({ text: item.problem.factors.join(' × ') }),
    async build(v) {
      const factors = String(v.text ?? '').replace(/[=\s]/g, '').split(/[×xX*＊]/).map(normalizeDecimal);
      if (factors.length < 2 || factors.includes(null)) throw new Error('곱셈식을 6.4 × 4처럼 적어 주세요.');
      return { problem: { factors }, slots: 1 };
    },
  },
});
