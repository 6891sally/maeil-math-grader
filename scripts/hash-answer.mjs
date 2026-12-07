// 정답 해시 만들기 (seed-data.js 의 answerHash 용)
// 사용법: npm run hash -- <답안지번호> <문항번호> <정답>
//   예: npm run hash -- 52tuqgwa 2 "12, 24, 36"
// numberList 는 쉼표로 나누어 작은 순서로 정리한 뒤 해시합니다.
import { hashAnswer } from '../public/js/grading/hash.js';
import { normalizeInt } from '../public/js/grading/normalize.js';

const [wsId, no, ...rest] = process.argv.slice(2);
const raw = rest.join(' ');
if (!wsId || !no || !raw) {
  console.error('사용법: npm run hash -- <답안지번호> <문항번호> <정답>');
  process.exit(1);
}
const parts = raw.split(/[,\s]+/).filter(Boolean).map(normalizeInt);
if (parts.some((p) => p === null)) {
  console.error('정답은 숫자로 적어 주세요.');
  process.exit(1);
}
const canonical = parts.length > 1 ? parts.map(Number).sort((a, b) => a - b).join(',') : parts[0];
console.log(JSON.stringify({ slots: parts.length, answerHash: await hashAnswer(wsId, Number(no), canonical) }));
