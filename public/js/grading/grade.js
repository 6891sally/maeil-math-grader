// 채점 진입점: 유형에 맞는 채점 함수를 불러 결과를 돌려줍니다.

import { getType, TYPES } from './types.js';
import { isBlank } from './normalize.js';

export { TYPES, getType };

/** 문항 하나 채점 → { correct, reason } */
export async function gradeItem(item, inputs, ctx) {
  return getType(item.type).grade(item, inputs, ctx);
}

/** 입력 칸이 하나라도 비었는지 */
export function hasBlank(item, inputs) {
  const t = getType(item.type);
  const n = t.slotCount(item);
  for (let i = 0; i < n; i++) {
    const v = inputs?.[i];
    if (t.input === 'fraction') {
      if (!v || isBlank(v.n) || isBlank(v.d)) return true;
    } else if (t.input === 'mixed') {
      // 자연수 칸은 비워도 되지만, 분수 칸은 둘 다 쓰거나 둘 다 비워야 해요
      if (!v || isBlank(v.n) !== isBlank(v.d)) return true;
      if (isBlank(v.w) && isBlank(v.n)) return true;
    } else if (isBlank(v)) return true;
  }
  return false;
}

/**
 * 틀린 문항 옆에 보여 줄 안내 문구.
 * '거의 맞은' 경우(nearMiss)엔 그 안내, 아니면 교사 힌트 → 기본 힌트.
 */
export function feedbackFor(item, reason) {
  const t = getType(item.type);
  if (reason && t.nearMiss?.[reason]) return { kind: 'near', text: t.nearMiss[reason] };
  const custom = String(item.hint ?? '').trim();
  return { kind: 'hint', text: custom || t.hintFor?.(item) || t.defaultHint };
}

/** ①②③ … (1~50) */
export function circled(n) {
  if (n >= 1 && n <= 20) return String.fromCharCode(0x2460 + n - 1);
  if (n >= 21 && n <= 35) return String.fromCharCode(0x3251 + n - 21);
  if (n >= 36 && n <= 50) return String.fromCharCode(0x32b1 + n - 36);
  return `(${n})`;
}

/** 문항 번호 표시. 한 학습지에 부분(part)이 여럿이면 label(종이의 번호)을 씁니다. */
export function noMark(item) {
  return circled(item.label ?? item.no);
}
/** 부분 이름까지 붙인 번호 (예: "평행사변형 ②") */
export function noName(item) {
  return item.part ? `${item.part} ${noMark(item)}` : noMark(item);
}
/** 좁은 표용 (예: "평②") */
export function noShort(item) {
  return item.part ? `${item.part[0]}${noMark(item)}` : noMark(item);
}
/** "②, 평행사변형 ③번" */
export function listItems(items) {
  return items.map(noName).join(', ') + '번';
}

/** "③, ⑦, ⑩번" */
export function listNos(nos) {
  return nos.map(circled).join(', ') + '번';
}
