// 정답 해시: SHA-256(차시ID | 문항번호 | 정리된 정답 | 고정 솔트)
// 브라우저와 Node(테스트)에서 똑같이 동작합니다.

export const SALT = 'maeil-math-grader::v1';

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** canonical: 정리된 정답 문자열 (number: "40", numberList: "1,2,4") */
export function hashAnswer(worksheetId, itemNo, canonical) {
  return sha256Hex(`${worksheetId}|${itemNo}|${canonical}|${SALT}`);
}
