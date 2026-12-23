# 매일수학 자동 채점

아이들은 종이 학습지에 풀고, 태블릿에서 번호별 답만 넣어요. 앱이 바로 채점해서 "③, ⑦번 다시 풀어 보세요"라고 알려 줘요.
선생님은 제출 현황과 오답을 실시간으로 봐요.

- 학생 화면: `index.html` (번호 고르기 → 단원별 학습지 **제목** 고르기 → 답 입력)
- 교사 화면: `teacher.html` (비밀번호 입력)
- 무료 Spark 요금제만 써요 (Hosting + Firestore + Authentication, Cloud Functions 없음)

---

## 폴더 구조

```
public/                  ← 배포되는 부분 (평문 정답 없음)
  index.html             학생 화면
  teacher.html           교사 화면
  css/style.css          공통 디자인 (글꼴 Jua)
  css/teacher.css        교사 화면 디자인
  js/firebase-config.js  ★ Firebase 설정 붙여 넣는 곳
  js/firebase.js         Firebase 연결 (localhost면 에뮬레이터로)
  js/student.js          학생 화면 동작
  js/teacher.js          교사 화면 동작
  js/progress.js         진행 상황 계산 (색깔, 도장)
  js/seed-data.js        예시 학습지 4개 (문제만, 정답은 계산해서 해시로 저장)
  js/grading/
    types.js             ★ 문제 유형 등록부 (채점 규칙·기본 힌트·교사 입력 칸)
    grade.js             채점 진입점, 힌트 고르기, ①②③ 표시
    normalize.js         입력값 정리 (공백, 전각 숫자, 쉼표)
    hash.js              SHA-256 정답 해시
    math.js              최소공배수, 약수, 식 계산
tests/                   채점 단위 테스트
scripts/                 에뮬레이터 교사 계정, 정답표 만들기, 배포 전 점검
samples/                 학습지 PDF (_1.pdf = 정답지)
firestore.rules          ★ 보안 규칙 (교사 uid 넣는 곳)
정답확인.md              예시 학습지 정답 확인표 (배포 안 됨)
```

## 데이터 구조 (Firestore)

| 위치 | 내용 | 누가 읽기 | 누가 쓰기 |
|---|---|---|---|
| `config/roster` | 학생 명단 `{ students: { 1: "1번 학생", … } }` (문서 1개라 읽기 1번) | 모두 | 교사 |
| `worksheets/{답안지 번호}` | 제목, 학기, 단원, 순서, 공개 여부, 문항 목록 | 학생은 공개된 것만, 교사는 전부 | 교사 |
| `progress/{답안지 번호}_{학생 번호}` | 문항별 상태·시도 횟수·틀린 이유, 완료 여부, 첫 제출·완료 시각 | 로그인한 사람 | 학생(추가·수정), 교사(삭제) |
| `attempts/{자동}` | 제출 1번에 문서 1개. 틀린 문항만 `{ 번호, 입력값, reason }` | 교사만 | 학생은 추가만 |

문항 모양: `{ no, type, problem, slots, answerHash?, hint }`
- `number`, `numberList`: 정답을 **SHA-256(답안지 번호 | 문항 번호 | 정리된 정답 | 고정 솔트)** 해시로만 저장
- `fractionPairLCD`, `equivalentFractions`, `compareFractions`, `fractionCalc`, `polygonArea`, `decimalMul`: 원래 분수(도형은 길이, 소수는 곱하는 수)만 저장하고 규칙으로 채점 (정답 저장 없음)

### 무료 한도 계산 (학생 20명, 하루 학습지 2장)
- 학생 1명이 앱을 열 때: 명단 1 + 학습지 수 + 내 진행 상황 수 ≈ 10~30 읽기
- 제출 1번: 쓰기 2번 (progress 1, 틀린 게 있으면 attempts 1) + 확인 읽기 1번
- 하루 합계 대략 읽기 2,000번, 쓰기 300번 이하 → 무료 한도(읽기 5만, 쓰기 2만)의 5% 미만

## 문제 유형과 채점 규칙

| 유형 | 입력 | 채점 | 틀린 이유(reason) |
|---|---|---|---|
| `number` | 숫자 1칸 | 정답 해시와 비교 | `wrong` |
| `numberList` | 숫자 여러 칸 (정답 개수만큼) | 작은 순서인지 확인 후 목록 해시 비교 | `order` (수는 맞고 순서만 틀림), `wrong` |
| `fractionPairLCD` | 분수 2개 | 크기가 같고, 분모가 같고, 그 분모가 두 분모의 최소공배수 | `notEqual`, `notCommon`, `notLCD` |
| `equivalentFractions` | 분수 n개 | 모두 크기가 같고, 원래 분수와 다르고, 서로 다름 (5/10 같은 다른 답도 맞음) | `notEqual`, `same`, `duplicate` |
| `compareFractions` | 기호 버튼 >, =, < | 두 분수(대분수는 `{w, n, d}`)의 크기를 직접 비교 | `wrong` |
| `fractionCalc` | 자연수 칸(비워도 됨) + 분수 칸 | 계산한 값과 크기가 같고, 기약분수이며, 분수 부분이 진분수(대분수 꼴) | `wrong`, `improper`, `notReduced` |
| `polygonArea` | 숫자 1칸 + 도형 그림(SVG) | 직사각형·평행사변형·삼각형·사다리꼴·마름모의 넓이를 길이로 계산 | `wrong`, `notHalved`, `perimeter` |
| `decimalMul` | 소수 1칸 | 곱을 정확하게 계산해 비교 (15.5610 = 15.561) | `wrong`, `point` (숫자는 맞고 소수점 위치만 틀림) |

- '거의 맞은' 경우(`order`, `notLCD`, `notCommon`, `same`, `duplicate`)엔 일반 힌트 대신 따로 안내해요.
  예: "크기는 맞아요! 그런데 공통분모를 최소공배수로 해 볼까요?"
- 힌트는 문항을 한 번 틀린 뒤부터 그 문항 아래에 나와요. 교사가 문항별 힌트를 적으면 기본 힌트 대신 그게 나와요.

### 새 유형 추가하기
`public/js/grading/types.js` 맨 아래에 `registerType({...})`를 하나 더 쓰면 돼요.
`grade`(채점), `defaultHint`, `nearMiss`, `problemHtml`(학생 화면), `editor`(교사 입력 칸)만 채우면
학생 화면과 교사 화면에 자동으로 나와요. `tests/grading.test.js`에 테스트도 추가해 주세요.

---

## 로컬에서 테스트하기 (에뮬레이터)

처음 한 번만:

```powershell
npm install
```

1. 에뮬레이터 켜기 (창을 켜 둔 채로 두세요)

```powershell
npm run emulators
```

2. **다른** 터미널 창에서 에뮬레이터용 교사 계정 만들기 (비밀번호는 여기서만 입력해요)

```powershell
npm run dev:teacher -- <교사 비밀번호>
```

3. 브라우저에서 http://localhost:5000/teacher.html → 교사 비밀번호 → **내보내기 · 예시** 탭 → **예시 학습지 넣기**
4. 학생 화면은 http://127.0.0.1:5000 에서 열어 보세요. (localhost와 주소가 달라야 교사 로그인과 따로 테스트돼요)
5. 데이터는 http://127.0.0.1:4000 (에뮬레이터 화면)에서 볼 수 있어요. 에뮬레이터를 끄면 지워져요.

채점 단위 테스트:

```powershell
npm test
```

예시 학습지 정답표 다시 만들기 (`정답확인.md`):

```powershell
npm run answers
```

---

## 배포하기 (GitHub Pages + Firebase 무료)

화면(HTML·JS)은 **GitHub Pages**가, 로그인과 데이터는 **Firebase(Spark 무료)**가 맡아요.
`main` 브랜치에 올리면 GitHub Actions가 채점 테스트를 돌리고, 통과하면 `public/` 폴더를 자동으로 배포해요.

- 학생 주소: https://6891sally.github.io/maeil-math-grader/
- 교사 주소: https://6891sally.github.io/maeil-math-grader/teacher.html
- 공개 저장소라서 `samples/`(학습지 원본·정답지)와 `정답확인.md`는 올리지 않아요 (`.gitignore`).

### 1. Firebase 프로젝트 만들기 (Spark 무료)
1. https://console.firebase.google.com → **프로젝트 만들기** → 이름 입력 (예: `maeil-math-grader`) → 애널리틱스는 꺼도 돼요.
2. 새 프로젝트는 처음부터 **Spark(무료)**예요. 결제 카드를 넣으라는 화면이 나오면 진행하지 마세요.

### 2. 웹 앱 등록 → 설정 붙여 넣기
1. 프로젝트 첫 화면 **`</>` (웹)** → 앱 이름 입력 → **앱 등록** (Firebase Hosting 체크는 안 해도 돼요).
2. 나오는 `firebaseConfig` 값(apiKey, authDomain, projectId, appId)을 `public/js/firebase-config.js`의 `PRODUCTION_CONFIG`에 옮겨 적어요. (공개돼도 괜찮은 값이에요)

### 3. 로그인 방법 켜기
**빌드 → Authentication → 시작하기 → 로그인 방법**에서
- **익명** 사용 설정 (학생용)
- **이메일/비밀번호** 사용 설정 (교사용)

### 4. 교사 계정 만들기
1. Authentication → **사용자 → 사용자 추가**
   - 이메일: `teacher@class.local`
   - 비밀번호: 교사 비밀번호 뒤에 `-math` (예: 1234면 `1234-math`)
2. 만든 사용자의 **사용자 UID**를 복사해 `firestore.rules`의 `PASTE_TEACHER_UID` 자리에 넣어요.

### 5. Firestore 만들기 + 보안 규칙 올리기
1. **빌드 → Firestore Database → 데이터베이스 만들기** → 위치 **asia-northeast3 (서울)** → **프로덕션 모드**.
2. 보안 규칙 올리기 (둘 중 하나)
   - 콘솔에서: Firestore → **규칙** 탭 → `firestore.rules` 내용을 전부 붙여 넣고 **게시**
   - 터미널에서: `npx firebase login` (한 번만) → `npx firebase use --add` → `npm run deploy:rules`

### 6. GitHub에 올리기
```powershell
git add -A
```
```powershell
git commit -m "Firebase 설정 추가"
```
```powershell
git push
```
1~2분 뒤 저장소의 **Actions** 탭에서 초록 체크가 뜨면 배포 끝이에요.

### 7. 처음 쓰기
1. 교사 주소 → 교사 비밀번호 → **내보내기 · 예시** 탭 → **예시 학습지 넣기**.
2. **학생 명단** 탭에서 이름을 바꾸고 **명단 저장**.
3. 학생 태블릿에서 학생 주소를 열고 크롬 메뉴 → **홈 화면에 추가**.

> 학습지·명단·기록은 Firebase에 있어서, 코드를 다시 배포해도 지워지지 않아요.

### 새 학습지 넣기 – Claude에게 부탁하기 (추천)
1. 학습지 PDF(정답지 `_1.pdf`가 있으면 같이)를 `samples/` 폴더에 넣어요.
2. Claude에게 "samples에 넣은 학습지 추가해 줘"라고 말해요.
3. Claude가 PDF를 읽고 `public/js/seed-data.js`에 문제를 추가하고, 정답 확인표(`정답확인.md`)를 보여 준 뒤 GitHub에 올려요.
   - 혼합 계산·약수는 식·수를 보고 정답을 계산하고, 분수 문제는 규칙으로 채점해요.
   - 계산할 수 없는 정답은 해시로만 넣어요 (`npm run hash`). 평문 정답은 공개 저장소에 올라가지 않아요.
4. 배포가 끝나면 교사 화면 **내보내기 · 예시 → 새 학습지 불러오기**를 눌러요. 아직 없는 학습지만 추가되고, 이미 있는 학습지의 공개/숨김·힌트는 그대로예요.

### 새 학습지 넣기 – 직접 입력
교사 화면 **학습지 관리 → + 새 학습지**
- 답안지 번호: 학습지 오른쪽 위의 번호 (예: `xmy9p5w3`). 학생에게는 보이지 않고, 학생은 **제목**을 보고 들어가요.
- 문항마다 유형을 고르면 알맞은 칸이 나와요. `number`는 정답을 비우면 식을 자동 계산해요.
- 저장하면 정답은 해시로 바뀌어서 다시 볼 수 없어요. 수정할 때 정답 칸을 비워 두면 기존 정답이 유지돼요.

---

## 알아 두면 좋은 점
- **정답 보호의 한계**: 해시는 학생이 읽을 수 있어요. 숫자 답은 범위가 작아서 컴퓨터를 잘 아는 사람이 일부러 하나씩 대입하면 알아낼 수 있어요. 초등 교실에서 '정답이 그냥 보이지 않게' 하는 수준의 보호예요.
- **익명 로그인**이라 학생이 다른 번호를 고를 수 있어요. 번호를 누르면 "○번 ○○○ 맞나요?"를 한 번 물어봐요. 잘못 들어간 기록은 **학생별 기록 → 기록 초기화**로 지워요.
- **다음 칸 이동**: 숫자 키패드의 **다음(이동)** 키를 누르면 다음 빈칸으로 넘어가요. 답의 자릿수를 미리 알면 정답 힌트가 되어서, 글자 수로 자동 이동하지는 않아요.
- 이미 맞은 문항은 다시 들어오면 ✓ "맞았어요"로만 보여요. (학생 답을 저장해 두면 다른 학생이 볼 수 있어서 저장하지 않아요)
- 교사 비밀번호를 여러 번 틀리면 Firebase가 잠시 로그인을 막아요.
