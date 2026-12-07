// 로컬 에뮬레이터에 교사 계정을 만듭니다. (실제 Firebase에는 영향 없음)
// 사용법: npm run dev:teacher -- <교사 비밀번호>
// 비밀번호를 코드에 적지 않으려고 명령줄에서 받습니다.
import { TEACHER_EMAIL, TEACHER_PASSWORD_SUFFIX } from '../public/js/firebase-config.js';

const pin = process.argv[2];
if (!pin) {
  console.error('사용법: npm run dev:teacher -- <교사 비밀번호>');
  process.exit(1);
}

const base = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-math';
const res = await fetch(`${base}/accounts`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
  body: JSON.stringify({ localId: 'emulator-teacher', email: TEACHER_EMAIL, password: pin + TEACHER_PASSWORD_SUFFIX }),
});
const body = await res.json();
if (res.ok) console.log(`에뮬레이터 교사 계정을 만들었어요: ${TEACHER_EMAIL} (uid: ${body.localId})`);
else if (/DUPLICATE|EXISTS/.test(JSON.stringify(body))) console.log('이미 교사 계정이 있어요.');
else {
  console.error('만들지 못했어요. 에뮬레이터가 켜져 있나요? (npm run emulators)', body);
  process.exit(1);
}
