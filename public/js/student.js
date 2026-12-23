// 학생 화면: 번호 고르기 → 학습지 목록(제목) → 답 입력·채점
import {
  auth, db, authReady, signInAnonymously, CONFIG_MISSING,
  doc, getDoc, getDocs, setDoc, addDoc, collection, query, where, serverTimestamp,
} from './firebase.js';
import { CLASS_SIZE } from './firebase-config.js';
import { getType, gradeItem, hasBlank, feedbackFor, noMark, listItems } from './grading/grade.js';
import { esc } from './grading/types.js';
import { toHalfWidth } from './grading/normalize.js';
import { progressId, emptyProgress, applyResults, isPerfect } from './progress.js';

const $ = (id) => document.getElementById(id);
const NO_KEY = 'maeil.studentNo';

const state = {
  studentNo: null,
  roster: {},
  worksheets: null, // [{id, ...data}]
  progress: {}, // wsId → progress
  ws: null, // 지금 푸는 학습지
  shown: {}, // 이번에 맞힌 문항의 입력값 (화면에만, 저장하지 않음)
};

function show(id) {
  for (const s of ['pick', 'list', 'solve', 'loading']) $(s).hidden = s !== id;
  window.scrollTo(0, 0);
}

function toast(msg, ms = 2500) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

const nameOf = (no) => state.roster[no] || `${no}번 학생`;
const savedNo = () => {
  try { return Number(localStorage.getItem(NO_KEY)) || null; } catch { return null; }
};
const saveNo = (no) => {
  try { no ? localStorage.setItem(NO_KEY, String(no)) : localStorage.removeItem(NO_KEY); } catch {}
};

// ── 시작 ─────────────────────────────────────────────
async function start() {
  if (CONFIG_MISSING) {
    $('loading').textContent = '아직 준비 중이에요. 선생님이 Firebase 설정을 마치면 열려요.';
    return;
  }
  try {
    if (!(await authReady())) await signInAnonymously(auth);
    const r = await getDoc(doc(db, 'config', 'roster'));
    state.roster = r.exists() ? r.data().students || {} : {};
  } catch (e) {
    console.error(e);
    $('loading').textContent = '연결하지 못했어요. 선생님께 알려 주세요.';
    return;
  }
  const no = savedNo();
  if (no && state.roster[no] !== undefined) await openList(no);
  else showPick();
}

// ── 1. 번호 고르기 ───────────────────────────────────
function showPick() {
  const nos = Object.keys(state.roster).map(Number).sort((a, b) => a - b);
  const list = nos.length ? nos : Array.from({ length: CLASS_SIZE }, (_, i) => i + 1);
  $('numGrid').innerHTML = list
    .map((n) => `<button class="num-btn" data-no="${n}"><b>${n}</b><span>${esc(nameOf(n))}</span></button>`)
    .join('');
  show('pick');
}

$('numGrid').addEventListener('click', (e) => {
  const b = e.target.closest('.num-btn');
  if (!b) return;
  const no = Number(b.dataset.no);
  if (!confirm(`${no}번 ${nameOf(no)} 맞나요?`)) return;
  openList(no);
});

$('changeNum').addEventListener('click', () => {
  saveNo(null);
  state.studentNo = null;
  state.progress = {};
  showPick();
});

// ── 2. 학습지 목록 (제목으로 보여 줌) ─────────────────
async function openList(no) {
  show('loading');
  state.studentNo = no;
  saveNo(no);
  try {
    if (!state.worksheets) {
      const snap = await getDocs(query(collection(db, 'worksheets'), where('published', '==', true)));
      state.worksheets = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      state.worksheets.sort((a, b) => (a.semester || '').localeCompare(b.semester || '') || (a.order ?? 0) - (b.order ?? 0));
    }
    const ps = await getDocs(query(collection(db, 'progress'), where('studentNo', '==', no)));
    state.progress = {};
    ps.forEach((d) => (state.progress[d.data().wsId] = d.data()));
  } catch (e) {
    console.error(e);
    toast('불러오지 못했어요. 다시 해 볼까요?');
    showPick();
    return;
  }
  renderList();
}

function semesterLabel(s) {
  const [g, t] = String(s || '').split('-');
  return g && t ? `${g}학년 ${t}학기` : '';
}

function renderList() {
  $('whoName').textContent = `${state.studentNo}번 ${nameOf(state.studentNo)}`;
  const stamps = Object.values(state.progress).filter((p) => p.done).length;
  $('stampCount').textContent = `🏅 도장 ${stamps}개`;

  const groups = new Map();
  for (const ws of state.worksheets) {
    const key = `${ws.semester}|${ws.unitNo}|${ws.unitName}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ws);
  }
  if (!groups.size) {
    $('wsList').innerHTML = '<p class="empty-note">아직 학습지가 없어요.</p>';
  } else {
    $('wsList').innerHTML = [...groups.values()]
      .map((list) => {
        const w = list[0];
        return `<h2 class="unit"><small>${esc(semesterLabel(w.semester))}</small>${esc(w.unitNo)}. ${esc(w.unitName)}</h2>
          <div class="ws-grid">${list.map(wsCard).join('')}</div>`;
      })
      .join('');
  }
  show('list');
}

function wsCard(ws) {
  const p = state.progress[ws.id];
  const total = ws.items.length;
  const right = p ? ws.items.filter((it) => p.items?.[it.no]?.status === 'correct').length : 0;
  let meta = `${total}문제`;
  let stamp = '';
  if (p?.done) {
    meta = '다 맞았어요!';
    stamp = isPerfect(p, ws)
      ? '<span class="stamp gold mini-stamp">한 번에<br>통과!</span>'
      : '<span class="stamp mini-stamp">참<br>잘했어요</span>';
  } else if (p) meta = `${right} / ${total} 맞았어요 · 이어서 풀기`;
  return `<button class="ws-card ${p?.done ? 'done' : ''}" data-id="${esc(ws.id)}">
      ${esc(ws.title)}<span class="meta">${meta}</span>${stamp}</button>`;
}

$('wsList').addEventListener('click', (e) => {
  const c = e.target.closest('.ws-card');
  if (c) openWorksheet(c.dataset.id);
});

// ── 3. 답 입력 ───────────────────────────────────────
function openWorksheet(id) {
  state.ws = state.worksheets.find((w) => w.id === id);
  state.shown = {};
  $('wsTitle').textContent = state.ws.title;
  $('wsInstruction').textContent = state.ws.instruction || '';
  $('whoName2').textContent = `${state.studentNo}번`;
  renderItems();
  const p = currentProgress();
  const wrong = state.ws.items.filter((it) => p.items?.[it.no]?.status === 'wrong');
  setMsg(p.done ? '모두 맞았어요! 👏' : wrong.length ? `${listItems(wrong)} 다시 풀어 보세요.` : '다 풀면 제출해 주세요.');
  $('submitBtn').disabled = !!p.done;
  show('solve');
}

function currentProgress() {
  return state.progress[state.ws.id] || emptyProgress(state.ws.id, state.studentNo);
}

function setMsg(text, bad = false) {
  $('resultMsg').textContent = text;
  $('resultMsg').classList.toggle('bad', bad);
}

const numInput = (cls = '') =>
  `<input class="in ${cls}" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" autocomplete="off" maxlength="6">`;

// 소수 칸: 소수점이 있는 숫자 키패드
const decInput = () =>
  `<input class="in dec" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" maxlength="9">`;

const symInput = (symbols) =>
  `<span class="syms"><input type="hidden">${symbols
    .map((v) => `<button type="button" class="symbtn" data-v="${esc(v)}" aria-label="${esc(v)}">${esc(v)}</button>`)
    .join('')}</span>`;

function renderItems() {
  const p = currentProgress();
  $('items').innerHTML = state.ws.items
    .map((item, i, all) => {
      const t = getType(item.type);
      // 부분이 바뀌면 그 부분의 안내 문구를 제목으로 (예: 직사각형 → 평행사변형)
      const head = item.section && item.section !== all[i - 1]?.section ? `<h3 class="section-head">${esc(item.section)}</h3>` : '';
      const ip = p.items?.[item.no];
      const status = ip?.status || '';
      const n = t.slotCount(item);
      let inputs;
      if (status === 'correct' && !state.shown[item.no]) {
        inputs = t.doneHtml?.(item) ?? '<span class="done-label">맞았어요</span>';
      } else {
        const one = t.input === 'fraction'
          ? () => `<span class="fin">${numInput()}<span class="bar"></span>${numInput()}</span>`
          : t.input === 'mixed'
            ? () => `<span class="min">${numInput('whole')}<span class="fin">${numInput()}<span class="bar"></span>${numInput()}</span></span>`
          : t.input === 'symbol'
            ? () => symInput(t.symbols)
          : t.input === 'decimal'
            ? decInput
            : () => numInput(item.type === 'number' ? 'wide' : '');
        inputs = `<span class="answers">${Array.from({ length: n }, one).join(`<span class="sep">${t.separator ?? ','}</span>`)}</span>`;
      }
      let fb = '';
      if (status === 'wrong') {
        const f = feedbackFor(item, ip.reason);
        fb = `<div class="feedback ${f.kind}">${esc(f.text)}</div>`;
      }
      const mark = status === 'correct' ? '<span class="check">✓</span>' : '';
      return `${head}<div class="item ${status}" data-no="${item.no}">${mark}
        <div class="row"><span class="no">${noMark(item)}</span>${t.problemHtml(item)}${inputs}${t.problemAfterHtml?.(item) ?? ''}</div>${fb}</div>`;
    })
    .join('');

  // 이번에 맞힌 문항은 입력값을 그대로 보여 주고 잠금
  for (const [no, vals] of Object.entries(state.shown)) {
    const el = itemEl(no);
    fillInputs(el, vals);
    el.querySelectorAll('input, .symbtn').forEach((i) => (i.disabled = true));
  }
}

const itemEl = (no) => $('items').querySelector(`.item[data-no="${no}"]`);

function readInputs(item) {
  const t = getType(item.type);
  const ins = [...itemEl(item.no).querySelectorAll('input')].map((i) => i.value);
  if (t.input === 'mixed') {
    const out = [];
    for (let i = 0; i < ins.length; i += 3) out.push({ w: ins[i], n: ins[i + 1], d: ins[i + 2] });
    return out;
  }
  if (t.input !== 'fraction') return ins;
  const out = [];
  for (let i = 0; i < ins.length; i += 2) out.push({ n: ins[i], d: ins[i + 1] });
  return out;
}

function fillInputs(el, vals) {
  const flat = vals.flatMap((v) => (typeof v !== 'object' ? [v] : 'w' in v ? [v.w, v.n, v.d] : [v.n, v.d]));
  el.querySelectorAll('input').forEach((i, k) => (i.value = flat[k] ?? ''));
  el.querySelectorAll('.syms').forEach(syncSym);
}

// 기호 고르기 (>, =, <): 숨은 칸에 값을 넣고 버튼 색을 바꿈
function syncSym(box) {
  const v = box.querySelector('input').value;
  box.querySelectorAll('.symbtn').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
}
$('items').addEventListener('click', (e) => {
  const b = e.target.closest('.symbtn');
  if (!b || b.disabled) return;
  const box = b.closest('.syms');
  const input = box.querySelector('input');
  input.value = b.dataset.v;
  input.classList.remove('need');
  syncSym(box);
});

// 숫자만 남기고, '다음' 키를 누르면 다음 칸으로
$('items').addEventListener('input', (e) => {
  if (!e.target.matches('.in')) return;
  e.target.classList.remove('need');
  const raw = toHalfWidth(e.target.value);
  const v = e.target.matches('.dec')
    ? raw.replace(/[．。,]/g, '.').replace(/[^0-9.]/g, '').replace(/\./g, (d, k, all) => (all.indexOf('.') === k ? d : '')) // 소수점은 하나만
    : raw.replace(/[^0-9]/g, '');
  if (v !== e.target.value) e.target.value = v;
});
$('items').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches('.in')) return;
  e.preventDefault();
  const all = [...$('items').querySelectorAll('.in:not(:disabled)')];
  const next = all.slice(all.indexOf(e.target) + 1).find((i) => !i.value) || all[all.indexOf(e.target) + 1];
  if (next) next.focus();
  else {
    e.target.blur();
    $('submitBtn').focus();
  }
});

$('backBtn').addEventListener('click', renderList);

$('submitBtn').addEventListener('click', submit);

async function submit() {
  const ws = state.ws;
  const prev = currentProgress();
  const todo = ws.items.filter((it) => prev.items?.[it.no]?.status !== 'correct');
  if (!todo.length) return;

  // 빈 칸 확인
  const inputs = {};
  let firstBlank = null;
  for (const it of todo) {
    inputs[it.no] = readInputs(it);
    if (hasBlank(it, inputs[it.no])) {
      itemEl(it.no).querySelectorAll('input').forEach((i) => {
        if (!i.value && !i.classList.contains('whole')) {
          i.classList.add('need');
          firstBlank ??= i;
        }
      });
    }
  }
  if (firstBlank) {
    setMsg('빈 칸을 모두 채워 주세요.', true);
    if (firstBlank.type === 'hidden') firstBlank.closest('.item').scrollIntoView({ behavior: 'smooth', block: 'center' });
    else firstBlank.focus();
    return;
  }

  $('submitBtn').disabled = true;
  setMsg('채점하고 있어요…');
  const results = {};
  for (const it of todo) results[it.no] = await gradeItem(it, inputs[it.no], { worksheetId: ws.id });
  const { next, wrongNos } = applyResults(prev, ws, results);

  const wrong = todo
    .filter((it) => !results[it.no].correct)
    .map((it) => ({ no: it.no, input: inputText(inputs[it.no]), reason: results[it.no].reason }));

  try {
    const pid = progressId(ws.id, state.studentNo);
    await setDoc(doc(db, 'progress', pid), {
      wsId: ws.id,
      studentNo: state.studentNo,
      items: next.items,
      submits: next.submits,
      done: next.done,
      firstAt: prev.firstAt ?? serverTimestamp(),
      doneAt: next.done ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
      uid: auth.currentUser.uid,
    });
    if (wrong.length) {
      await addDoc(collection(db, 'attempts'), {
        wsId: ws.id,
        studentNo: state.studentNo,
        at: serverTimestamp(),
        uid: auth.currentUser.uid,
        wrong,
      });
    }
  } catch (e) {
    console.error(e);
    $('submitBtn').disabled = false;
    setMsg('저장하지 못했어요. 다시 제출해 주세요.', true);
    return;
  }

  state.progress[ws.id] = { ...next, firstAt: prev.firstAt ?? new Date() };
  for (const it of todo) if (results[it.no].correct) state.shown[it.no] = inputs[it.no];

  // 틀린 문항은 입력값을 남겨 두고 고칠 수 있게
  const keep = {};
  for (const it of todo) if (!results[it.no].correct) keep[it.no] = inputs[it.no];
  renderItems();
  for (const [no, vals] of Object.entries(keep)) fillInputs(itemEl(no), vals);

  if (next.done) {
    setMsg('모두 맞았어요! 👏');
    celebrate(isPerfect(next, ws));
  } else {
    $('submitBtn').disabled = false;
    setMsg(`${listItems(ws.items.filter((it) => wrongNos.includes(it.no)))} 다시 풀어 보세요.`, true);
    itemEl(wrongNos[0])?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function inputText(vals) {
  const fr = (v) => (v.n.trim() || v.d.trim() ? `${v.n.trim()}/${v.d.trim()}` : '');
  return vals
    .map((v) => (typeof v !== 'object' ? String(v).trim() : 'w' in v ? [v.w.trim(), fr(v)].filter(Boolean).join(' ') : fr(v)))
    .join(', ');
}

// ── 축하 화면 ────────────────────────────────────────
function celebrate(perfect) {
  $('celebrateTitle').textContent = perfect ? '한 번에 다 맞았어요!' : '다 맞았어요!';
  $('celebrateText').textContent = perfect ? '정말 대단해요! 금 도장을 받았어요.' : '끝까지 다시 풀었어요. 멋져요!';
  const s = $('bigStamp');
  s.className = `stamp big-stamp ${perfect ? 'gold' : ''}`;
  s.innerHTML = perfect ? '한 번에<br>통과!' : '참<br>잘했어요';
  $('celebrate').hidden = false;
  confetti();
}

$('celebrateOk').addEventListener('click', () => {
  $('celebrate').hidden = true;
  renderList();
});

function confetti() {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  c.width = innerWidth;
  c.height = innerHeight;
  document.body.append(c);
  const g = c.getContext('2d');
  const colors = ['#ff8a3d', '#4a8cff', '#2fb36d', '#f5b800', '#ef5350', '#b36bff'];
  const ps = Array.from({ length: 140 }, () => ({
    x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5,
    vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4,
    r: 5 + Math.random() * 6, a: Math.random() * 6, col: colors[(Math.random() * colors.length) | 0],
  }));
  const t0 = performance.now();
  (function frame(t) {
    g.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.a += 0.1;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.col;
      g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore();
    }
    if (t - t0 < 3500) requestAnimationFrame(frame);
    else c.remove();
  })(t0);
}

start();
