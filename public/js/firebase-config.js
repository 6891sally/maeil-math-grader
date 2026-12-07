// ─────────────────────────────────────────────────────────────
// Firebase 설정
// 배포할 때: Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) → SDK 설정의
// firebaseConfig 값을 아래 PRODUCTION_CONFIG에 붙여 넣으세요.
// (이 값들은 공개되어도 괜찮은 값입니다. 보안은 firestore.rules가 지켜요.)
// ─────────────────────────────────────────────────────────────
export const PRODUCTION_CONFIG = {
  apiKey: 'AIzaSyDasbOL4Rpty45TNbIA-oFiyY52pwbv5SY',
  authDomain: 'maeil-math-grader.firebaseapp.com',
  projectId: 'maeil-math-grader',
  appId: '1:456399864820:web:389b6d166f68b6040dafa1',
};

// 로컬 에뮬레이터용 (npm run emulators). 'demo-'로 시작하면 실제 프로젝트 없이 동작해요.
export const EMULATOR_CONFIG = {
  apiKey: 'demo-key',
  authDomain: 'demo-math.firebaseapp.com',
  projectId: 'demo-math',
};

// 교사 로그인: 입력한 비밀번호 + 접미사로 이 계정에 로그인합니다.
// (비밀번호 자체는 코드 어디에도 없어요. Firebase Auth에만 있어요.)
export const TEACHER_EMAIL = 'teacher@class.local';
export const TEACHER_PASSWORD_SUFFIX = '-math';

export const CLASS_SIZE = 20;
