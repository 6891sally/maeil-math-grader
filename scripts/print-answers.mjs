// 시드 학습지의 정답 목록을 정답확인.md 로 만듭니다. (교사 확인용, 배포되지 않음)
// 사용법: npm run answers
import { writeFileSync } from 'node:fs';
import { SEED_WORKSHEETS, seedAnswer } from '../public/js/seed-data.js';
import { circled, noName } from '../public/js/grading/grade.js';
import { lcm } from '../public/js/grading/math.js';
import { compareSymbol, calcFraction, toMixed, polygonAreaOf, shapeText, areaFormula, decimalProduct } from '../public/js/grading/types.js';

const ft = (f) => (f.w && !f.n ? `${f.w}` : f.w ? `${f.w} ${f.n}/${f.d}` : `${f.n}/${f.d}`);

const lines = [
  '# 예시 학습지 정답 확인표',
  '',
  '> 이 파일은 선생님 확인용이에요. `public/` 밖에 있어서 배포되지 않아요.',
  '> 앱에는 숫자 정답이 **해시로만** 저장되고, 분수 문제는 정답 없이 규칙으로 채점해요.',
  '',
];
for (const ws of SEED_WORKSHEETS) {
  lines.push(`## ${ws.unitNo}. ${ws.unitName} – ${ws.title} (\`${ws.id}\`)`, '');
  const src = {
    nz9ppoz6: '정답지 없음 → 식을 직접 계산',
    zp355tgz: '정답지 없음 → 약수를 직접 계산',
    u80z415c: '정답지 있음 (_1.pdf) · 규칙 채점이라 다른 답도 맞음',
    xmy9p5w3: '정답지 있음 (_1.pdf) · 규칙 채점',
    jupv49gd: '정답지 있음 (_1.pdf) · 두 분수 크기로 채점 (정답지와 일치 확인)',
    y8k4h0ud: '정답지 있음 (_1.pdf) · 두 분수 크기로 채점 (정답지와 일치 확인)',
    zdhknyjj: '정답지 있음 (_1.pdf) · 두 분수 크기로 채점 (정답지와 일치 확인)',
    '01pwaz8a': '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    z1g0v0l6: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    zrkqipj8: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    ku4rynt9: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    mdmkyj7f: '정답지 있음 (직사각형과 평행사변형의 넓이 답지.pdf) · 넓이를 계산해서 채점 (정답지와 일치 확인)',
    rymzzlnt: '정답지 있음 (_1.pdf) · 넓이를 계산해서 채점 (정답지와 일치 확인)',
    epa1m6vq: '정답지 있음 (_1.pdf) · 넓이를 계산해서 채점 (정답지와 일치 확인)',
    '08mixnji': '정답지 있음 (_1.pdf) · 넓이를 계산해서 채점 (정답지와 일치 확인)',
    t4clkbef: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    j9g0vxvn: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    dpk5cj7b: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    '40m749g2': '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 값 일치 확인)',
    tzxws25l: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 일치 확인)',
    r05hxrby: '정답지 없음 → 식을 직접 계산',
    xo0ximl0: '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 일치 확인)',
    '23d7d8io': '정답지 있음 (_1.pdf) · 계산해서 채점 (정답지와 일치 확인)',
  }[ws.id];
  lines.push(`출처: ${src}`, '', '| 번호 | 문제 | 정답 | 채점 방법 |', '|---|---|---|---|');
  for (const it of ws.items) {
    const no = noName(it);
    if (it.answerHash) lines.push(`| ${no} | ${it.problem.text ?? ''} | (정답지 기준, 해시로 저장) | 해시 비교 |`);
    else if (it.type === 'number') lines.push(`| ${no} | ${it.problem.text} | **${seedAnswer(it)}** | 해시 비교 |`);
    else if (it.type === 'numberList')
      lines.push(`| ${no} | ${it.problem.text} | **${seedAnswer(it).split(',').join(', ')}** | 작은 순서 확인 후 해시 비교 (칸 ${seedAnswer(it).split(',').length}개) |`);
    else if (it.type === 'fractionPairLCD') {
      const { a, b } = it.problem;
      const L = lcm(a.d, b.d);
      lines.push(`| ${no} | ${a.n}/${a.d}, ${b.n}/${b.d} | **${(a.n * L) / a.d}/${L}, ${(b.n * L) / b.d}/${L}** | 크기 같음 + 공통분모 = 최소공배수 ${L} |`);
    } else if (it.type === 'equivalentFractions') {
      const { f } = it.problem;
      const ex = [2, 3, 4].map((k) => `${f.n * k}/${f.d * k}`).join(', ');
      lines.push(`| ${no} | ${f.n}/${f.d} | 예: ${ex} | 크기 같음 + 서로 다름 + 원래 분수와 다름 (3개) |`);
    } else if (it.type === 'compareFractions') {
      const { a, b } = it.problem;
      lines.push(`| ${no} | ${ft(a)} ○ ${ft(b)} | **${compareSymbol(a, b)}** | 두 분수 크기 비교 |`);
    } else if (it.type === 'decimalMul') {
      lines.push(`| ${no} | ${it.problem.factors.join(' × ')} | **${decimalProduct(it.problem.factors)}** | 계산해서 비교 (끝자리 0은 있어도 정답) |`);
    } else if (it.type === 'polygonArea') {
      lines.push(`| ${no} | ${shapeText(it.problem)} | **${polygonAreaOf(it.problem)} cm²** | ${areaFormula(it.problem)} 계산 |`);
    } else if (it.type === 'fractionCalc') {
      const { a, b, op } = it.problem;
      const r = toMixed(calcFraction(it.problem));
      const ans = [r.w || '', r.n ? `${r.n}/${r.d}` : ''].filter(Boolean).join(' ');
      const alt = it.problem.improperOk && r.w ? ` (또는 ${r.w * r.d + r.n}/${r.d})` : '';
      const rules = [it.problem.improperOk ? '가분수도 정답' : '대분수로', it.problem.reduceOk ? '약분 안 해도 정답' : '기약분수로'];
      const how = `계산해서 크기 비교 (${rules.join(', ')})`;
      lines.push(`| ${no} | ${ft(a)} ${{ '-': '−', '×': '×' }[op] ?? '+'} ${ft(b)} | **${ans}**${alt} | ${how} |`);
    }
  }
  lines.push('');
}
writeFileSync(new URL('../정답확인.md', import.meta.url), lines.join('\n'), 'utf8');
console.log('정답확인.md 를 만들었어요.');
