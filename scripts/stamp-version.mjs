// 배포 직전에 public/ 의 js·css 주소 끝에 ?v=버전 을 붙입니다. (GitHub Actions에서만 실행)
// 이유: 태블릿 브라우저가 예전 js 파일을 기억하고 있으면 새 학습지(예: 마름모)를
//       예전 코드로 그리고 채점해 버려요. 주소가 바뀌면 브라우저가 새 파일을 받아요.
// 사용법: node scripts/stamp-version.mjs <폴더> <버전>
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const [root = 'public', version = String(Date.now())] = process.argv.slice(2);
const v = encodeURIComponent(version);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

let changed = 0;
for (const file of walk(root)) {
  const ext = extname(file);
  if (ext !== '.js' && ext !== '.html') continue;
  const before = readFileSync(file, 'utf8');
  let after = before;
  if (ext === '.js') {
    // import … from './x.js'  /  '../x.js'
    after = after.replace(/(from\s+['"])(\.{1,2}\/[^'"?]+\.js)(['"])/g, `$1$2?v=${v}$3`);
  } else {
    after = after
      .replace(/(<script[^>]+src=")(?!https?:)([^"?]+\.js)(")/g, `$1$2?v=${v}$3`)
      .replace(/(<link[^>]+href=")(?!https?:)([^"?]+\.css)(")/g, `$1$2?v=${v}$3`);
  }
  if (after !== before) {
    writeFileSync(file, after);
    changed++;
  }
}
console.log(`버전 ${version}: 파일 ${changed}개에 붙였어요.`);
