// 보안 규칙 배포 전 점검: 교사 uid를 넣었는지 확인합니다.
import { readFileSync } from 'node:fs';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
if (rules.includes("'PASTE_TEACHER_UID'")) {
  console.error('✗ firestore.rules 의 PASTE_TEACHER_UID 를 교사 계정 uid로 바꿔 주세요.');
  process.exit(1);
}
console.log('✓ 보안 규칙 준비 완료');
