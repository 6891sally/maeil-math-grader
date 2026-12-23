// 학생 입력값 정리: 앞뒤 공백, 전각 숫자(０１２), 쉼표(1,000), 앞자리 0 등을 정리합니다.

const FULLWIDTH_ZERO = 0xff10;

/** 전각 숫자·기호를 반각으로 바꿉니다. */
export function toHalfWidth(s) {
  return String(s ?? '')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - FULLWIDTH_ZERO + 48))
    .replace(/，/g, ',') // ，
    .replace(/　/g, ' '); // 전각 공백
}

/**
 * 자연수(0 포함) 입력을 정리해 "123" 같은 문자열로 돌려줍니다.
 * 숫자가 아니면 null.
 */
export function normalizeInt(raw) {
  const s = toHalfWidth(raw).replace(/[\s,_]/g, '');
  if (!/^\d+$/.test(s)) return null;
  return s.replace(/^0+(?=\d)/, '');
}

/** 분수 입력 {n, d}를 정리해 {n, d}(숫자)로 돌려줍니다. 비었거나 분모가 0이면 null. */
export function normalizeFraction(raw) {
  if (!raw) return null;
  const n = normalizeInt(raw.n);
  const d = normalizeInt(raw.d);
  if (n === null || d === null) return null;
  const nn = Number(n);
  const dd = Number(d);
  if (dd === 0) return null;
  return { n: nn, d: dd };
}

/** 입력 칸이 비었는지 (공백만 있어도 빈 칸) */
export function isBlank(raw) {
  return toHalfWidth(raw).trim() === '';
}

/**
 * 소수(자연수 포함) 입력을 정리해 "15.561" 같은 문자열로 돌려줍니다. 소수가 아니면 null.
 * 끝자리 0(15.5610)과 앞자리 0(015)은 지우고, .6은 0.6으로 봅니다.
 */
export function normalizeDecimal(raw) {
  const s = toHalfWidth(raw).replace(/[．。,]/g, '.').replace(/\s/g, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const [i, f = ''] = s.split('.');
  const int = i.replace(/^0+(?=\d)/, '') || '0';
  const frac = f.replace(/0+$/, '');
  return frac ? `${int}.${frac}` : int;
}
