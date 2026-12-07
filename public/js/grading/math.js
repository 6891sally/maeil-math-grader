// 수학 도우미: 최대공약수, 최소공배수, 분수 크기 비교, 약수, 식 계산

export function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function lcm(a, b) {
  return (a / gcd(a, b)) * b;
}

/** 두 분수의 크기가 같은지 (a.n/a.d == b.n/b.d) */
export function sameValue(a, b) {
  return a.n * b.d === b.n * a.d;
}

export function divisors(n) {
  const out = [];
  for (let i = 1; i <= n; i++) if (n % i === 0) out.push(i);
  return out;
}

/**
 * + − × ÷ ( ) 가 있는 자연수 식을 계산합니다. (×, ÷ 먼저, 앞에서부터)
 * 결과가 자연수가 아니거나 식이 잘못되면 null.
 * 예: evalExpr("30 − 56 ÷ 7 + 2 × 9") === 40
 */
export function evalExpr(expr) {
  const src = String(expr)
    .replace(/[=\s]/g, '')
    .replace(/[×xX*]/g, '*')
    .replace(/[÷/:]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/＋/g, '+');
  const tokens = src.match(/\d+|[+\-*/()]/g);
  if (!tokens || tokens.join('') !== src) return null;

  // 분수(유리수)로 정확하게 계산
  const F = (n, d = 1) => {
    if (d === 0) throw new Error('div0');
    const g = gcd(n, d) || 1;
    return { n: n / g, d: d / g };
  };
  const ops = {
    '+': (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d),
    '-': (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d),
    '*': (a, b) => F(a.n * b.n, a.d * b.d),
    '/': (a, b) => F(a.n * b.d, a.d * b.n),
  };
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  function factor() {
    const t = next();
    if (t === '(') {
      const v = sum();
      if (next() !== ')') throw new Error('paren');
      return v;
    }
    if (/^\d+$/.test(t ?? '')) return F(Number(t));
    throw new Error('token');
  }
  function term() {
    let v = factor();
    while (peek() === '*' || peek() === '/') v = ops[next()](v, factor());
    return v;
  }
  function sum() {
    let v = term();
    while (peek() === '+' || peek() === '-') v = ops[next()](v, term());
    return v;
  }
  try {
    const v = sum();
    if (i !== tokens.length) return null;
    if (v.d !== 1 && v.d !== -1) return null;
    const r = v.n / v.d;
    return r >= 0 ? r : null;
  } catch {
    return null;
  }
}
