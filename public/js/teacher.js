// 교사 화면
import {
  auth, db, authReady, IS_LOCAL, CONFIG_MISSING, signInWithEmailAndPassword, signOut,
  doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, collection, query, where, onSnapshot, writeBatch,
} from './firebase.js';
import { TEACHER_EMAIL, TEACHER_PASSWORD_SUFFIX, CLASS_SIZE } from './firebase-config.js';
import { TYPES, getType, circled, noShort, noName } from './grading/grade.js';
import { esc } from './grading/types.js';
import { cellState, isPerfect } from './progress.js';
import { SEED_WORKSHEETS, buildSeedWorksheet, seedRoster } from './seed-data.js';

const $ = (id) => document.getElementById(id);

const REASON_LABEL = {
  wrong: '틀림',
  order: '수는 맞고 순서만 틀림',
  notLCD: '크기는 맞고 공통분모가 최소공배수가 아님',
  notCommon: '크기는 맞고 분모가 서로 다름',
  notEqual: '크기가 다름',
  same: '원래 분수를 그대로 씀',
  duplicate: '같은 분수를 반복',
  improper: '크기는 맞고 가분수로 씀',
  notReduced: '크기는 맞고 약분 안 함',
  notHalved: '2로 나누지 않음',
  perimeter: '길이를 더함',
  point: '숫자는 맞고 소수점 위치가 틀림',
  empty: '빈 칸',
};

const state = {
  roster: {}, // { 1: '이름' }
  worksheets: [], // 전체 (숨김 포함)
  boardWs: null,
  boardProgress: [],
  unsub: null,
  attemptsCache: {}, // wsId → attempts
  editing: null, // 수정 중인 학습지 (없으면 새 학습지)
};

function show(id) {
  for (const s of ['login', 'app', 'loading']) $(s).hidden = s !== id;
}

function toast(msg, ms = 2500) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

const studentNos = () =>
  Object.keys(state.roster).map(Number).sort((a, b) => a - b);
const nameOf = (no) => state.roster[no] ?? `${no}번`;
const wsLabel = (ws) => `${ws.semester} · ${ws.unitNo}. ${ws.unitName} – ${ws.title}`;
const fmtTime = (ts) => {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
};

// ── 로그인 ───────────────────────────────────────────
async function start() {
  $('envBadge').textContent = IS_LOCAL ? '로컬 에뮬레이터' : '';
  $('envBadge').hidden = !IS_LOCAL;
  if (CONFIG_MISSING) {
    $('loading').textContent = 'public/js/firebase-config.js 에 Firebase 설정을 넣어야 쓸 수 있어요. (README의 배포 안내 참고)';
    return;
  }
  const u = await authReady();
  if (u?.email === TEACHER_EMAIL) await enter();
  else {
    show('login');
    $('pin').focus();
  }
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pin = $('pin').value.trim();
  if (!pin) return;
  $('loginMsg').textContent = '';
  try {
    await signInWithEmailAndPassword(auth, TEACHER_EMAIL, pin + TEACHER_PASSWORD_SUFFIX);
    $('pin').value = '';
    await enter();
  } catch (err) {
    console.error(err);
    $('loginMsg').textContent =
      err.code === 'auth/too-many-requests'
        ? '너무 여러 번 틀렸어요. 잠시 뒤에 다시 해 주세요.'
        : err.code === 'auth/network-request-failed'
          ? '인터넷 연결을 확인해 주세요.'
          : '비밀번호가 맞지 않아요.';
  }
});

$('logoutBtn').addEventListener('click', async () => {
  state.unsub?.();
  await signOut(auth);
  location.reload();
});

async function enter() {
  show('loading');
  try {
    await loadBase();
  } catch (e) {
    console.error(e);
    $('loading').textContent = '데이터를 읽지 못했어요. 보안 규칙의 교사 uid를 확인해 주세요. (배포 안내 참고)';
    return;
  }
  show('app');
  renderBoardSelect();
  renderStudentSelect();
  renderSheetTable();
  renderRoster();
}

async function loadBase() {
  const [r, ws] = await Promise.all([
    getDoc(doc(db, 'config', 'roster')),
    getDocs(collection(db, 'worksheets')),
  ]);
  state.roster = r.exists() ? r.data().students || {} : {};
  if (!Object.keys(state.roster).length) state.roster = seedRoster(CLASS_SIZE).students;
  state.worksheets = ws.docs.map((d) => ({ id: d.id, ...d.data() }));
  state.worksheets.sort((a, b) => (a.semester || '').localeCompare(b.semester || '') || (a.order ?? 0) - (b.order ?? 0));
}

// ── 탭 ──────────────────────────────────────────────
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  for (const x of $('tabs').children) x.classList.toggle('on', x === b);
  for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== `tab-${b.dataset.tab}`;
  if (b.dataset.tab === 'student') loadStudent();
});

// ── 1. 제출 현황판 (실시간) ──────────────────────────
function renderBoardSelect() {
  const sel = $('boardWs');
  const prev = sel.value;
  sel.innerHTML = state.worksheets
    .map((ws) => `<option value="${esc(ws.id)}">${esc(wsLabel(ws))}${ws.published ? '' : ' (숨김)'}</option>`)
    .join('');
  if (!state.worksheets.length) {
    sel.innerHTML = '<option>학습지가 없어요. "내보내기 · 예시" 탭에서 예시를 넣어 보세요.</option>';
    return;
  }
  sel.value = state.worksheets.some((w) => w.id === prev) ? prev : state.worksheets[0].id;
  watchBoard(sel.value);
}

$('boardWs').addEventListener('change', (e) => watchBoard(e.target.value));

function watchBoard(wsId) {
  state.unsub?.();
  state.boardWs = state.worksheets.find((w) => w.id === wsId);
  if (!state.boardWs) return;
  $('wrongPanel').hidden = true;
  state.unsub = onSnapshot(
    query(collection(db, 'progress'), where('wsId', '==', wsId)),
    (snap) => {
      state.boardProgress = snap.docs.map((d) => d.data());
      delete state.attemptsCache[wsId]; // 새 제출이 있으면 오답 목록도 다시 읽기
      renderBoard();
    },
    (err) => {
      console.error(err);
      toast('현황을 불러오지 못했어요.');
    },
  );
}

function renderBoard() {
  const ws = state.boardWs;
  const byNo = Object.fromEntries(state.boardProgress.map((p) => [p.studentNo, p]));
  const head = `<tr><th class="name">학생</th>${ws.items.map((it) => `<th>${noShort(it)}</th>`).join('')}<th>맞음</th></tr>`;
  const rows = studentNos()
    .map((no) => {
      const p = byNo[no];
      const cells = ws.items
        .map((it) => {
          const ip = p?.items?.[it.no];
          return `<td class="${cellState(ip)}" title="${ip ? `${ip.tries}번 시도` : '안 냄'}">${ip ? ip.tries : ''}</td>`;
        })
        .join('');
      const right = p ? ws.items.filter((it) => p.items?.[it.no]?.status === 'correct').length : 0;
      return `<tr class="${p?.done ? 'done' : ''}"><th class="name">${no}. ${esc(nameOf(no))}</th>${cells}
        <td class="sum">${p ? `${right}/${ws.items.length}` : '-'}</td></tr>`;
    })
    .join('');
  $('boardTable').innerHTML = head + rows;

  // 2. 미제출
  const missing = studentNos().filter((no) => !byNo[no]);
  $('missingCount').textContent = `${missing.length}명`;
  $('missingList').innerHTML = missing.length
    ? missing.map((no) => `<span class="chip">${no}. ${esc(nameOf(no))}</span>`).join('')
    : '<span class="note">모두 냈어요!</span>';

  // 3. 첫 시도 기준 오답률
  $('rateBars').innerHTML = ws.items
    .map((it) => {
      const tried = state.boardProgress.filter((p) => p.items?.[it.no]);
      const firstWrong = tried.filter((p) => !(p.items[it.no].status === 'correct' && p.items[it.no].tries === 1));
      const rate = tried.length ? Math.round((firstWrong.length / tried.length) * 100) : 0;
      return `<div class="rate" data-no="${it.no}"><span class="no">${noShort(it)}</span>
        <span class="track"><span class="fill" style="width:${rate}%"></span></span>
        <span class="val">${tried.length ? `${rate}% (${firstWrong.length}/${tried.length}명)` : '아직 없음'}</span></div>`;
    })
    .join('');
}

// 4. 자주 나온 오답
$('rateBars').addEventListener('click', (e) => {
  const r = e.target.closest('.rate');
  if (r) showWrongAnswers(Number(r.dataset.no));
});
$('boardTable').addEventListener('click', (e) => {
  const th = e.target.closest('tr:first-child th');
  if (!th || th.classList.contains('name')) return;
  const idx = [...th.parentNode.children].indexOf(th) - 1;
  const it = state.boardWs.items[idx];
  if (it) showWrongAnswers(it.no);
});

async function showWrongAnswers(no) {
  const ws = state.boardWs;
  for (const r of $('rateBars').children) r.classList.toggle('on', Number(r.dataset.no) === no);
  $('wrongPanel').hidden = false;
  const wItem = ws.items.find((it) => it.no === no);
  $('wrongTitle').textContent = `${wItem ? noName(wItem) : no}번 자주 나온 오답`;
  $('wrongList').innerHTML = '<p class="note">불러오는 중…</p>';
  try {
    if (!state.attemptsCache[ws.id]) {
      const snap = await getDocs(query(collection(db, 'attempts'), where('wsId', '==', ws.id)));
      state.attemptsCache[ws.id] = snap.docs.map((d) => d.data());
    }
  } catch (e) {
    console.error(e);
    $('wrongList').innerHTML = '<p class="bad-text">불러오지 못했어요.</p>';
    return;
  }
  const counts = new Map();
  for (const a of state.attemptsCache[ws.id]) {
    for (const w of a.wrong || []) {
      if (w.no !== no) continue;
      const key = w.input;
      const c = counts.get(key) || { n: 0, students: new Set(), reason: w.reason };
      c.n++;
      c.students.add(a.studentNo);
      counts.set(key, c);
    }
  }
  const list = [...counts.entries()].sort((a, b) => b[1].n - a[1].n);
  $('wrongList').innerHTML = list.length
    ? list
        .map(([ans, c]) => `<div class="wrong-row"><span class="ans">${esc(ans)}</span><span class="cnt">${c.n}번</span>
          <span class="why">${esc(REASON_LABEL[c.reason] || c.reason)} · ${[...c.students].sort((a, b) => a - b).map((s) => `${s}번`).join(', ')}</span></div>`)
        .join('')
    : '<p class="note">아직 틀린 답이 없어요.</p>';
  $('wrongPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── 5. 학생별 기록 + 9. 초기화 ───────────────────────
function renderStudentSelect() {
  $('stuSel').innerHTML = studentNos().map((no) => `<option value="${no}">${no}. ${esc(nameOf(no))}</option>`).join('');
}
$('stuSel').addEventListener('change', loadStudent);

async function loadStudent() {
  const no = Number($('stuSel').value);
  if (!no) return;
  $('stuTable').innerHTML = '<tr><td>불러오는 중…</td></tr>';
  const snap = await getDocs(query(collection(db, 'progress'), where('studentNo', '==', no)));
  const byWs = Object.fromEntries(snap.docs.map((d) => [d.data().wsId, d.data()]));
  $('stuTable').innerHTML =
    '<tr><th>학습지</th><th>통과</th><th>맞음</th><th>제출 횟수</th><th>문항별 시도</th><th>첫 제출</th><th>완료</th><th></th></tr>' +
    state.worksheets
      .map((ws) => {
        const p = byWs[ws.id];
        if (!p) return `<tr><td>${esc(ws.title)}</td><td colspan="7" class="note">아직 안 냄</td></tr>`;
        const right = ws.items.filter((it) => p.items?.[it.no]?.status === 'correct').length;
        const per = ws.items
          .map((it) => {
            const ip = p.items?.[it.no];
            return ip ? `${noShort(it)}${ip.status === 'correct' ? '✓' : '✗'}${ip.tries}` : `${noShort(it)}-`;
          })
          .join(' ');
        const pass = p.done ? (isPerfect(p, ws) ? '🥇 한 번에' : '🏅 통과') : '진행 중';
        return `<tr><td>${esc(ws.title)}</td><td>${pass}</td><td>${right}/${ws.items.length}</td><td>${p.submits || 0}</td>
          <td style="font-size:14px">${per}</td><td>${fmtTime(p.firstAt)}</td><td>${fmtTime(p.doneAt)}</td>
          <td><button class="linkish danger" data-reset="${esc(ws.id)}">기록 초기화</button></td></tr>`;
      })
      .join('');
}

$('stuTable').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-reset]');
  if (!b) return;
  const no = Number($('stuSel').value);
  const ws = state.worksheets.find((w) => w.id === b.dataset.reset);
  if (!confirm(`${no}번 ${nameOf(no)}의 "${ws.title}" 기록을 모두 지울까요?\n(되돌릴 수 없어요)`)) return;
  try {
    await resetRecord(ws.id, no);
    toast('기록을 지웠어요.');
    loadStudent();
  } catch (err) {
    console.error(err);
    toast('지우지 못했어요.');
  }
});

async function resetRecord(wsId, studentNo) {
  const at = await getDocs(query(collection(db, 'attempts'), where('wsId', '==', wsId), where('studentNo', '==', studentNo)));
  const batch = writeBatch(db);
  at.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'progress', `${wsId}_${studentNo}`));
  await batch.commit();
  delete state.attemptsCache[wsId];
}

// ── 6. 학습지 관리 ──────────────────────────────────
function renderSheetTable() {
  $('sheetTable').innerHTML =
    '<tr><th>단원</th><th>제목</th><th>답안지 번호</th><th>문항</th><th>공개</th><th></th></tr>' +
    state.worksheets
      .map((ws) => `<tr><td>${esc(ws.semester)} · ${esc(ws.unitNo)}. ${esc(ws.unitName)}</td><td>${esc(ws.title)}</td>
        <td class="note">${esc(ws.id)}</td><td>${ws.items.length}</td>
        <td><button class="switch ${ws.published ? 'on' : 'off'}" data-toggle="${esc(ws.id)}">${ws.published ? '공개' : '숨김'}</button></td>
        <td><button class="linkish" data-edit="${esc(ws.id)}">수정</button></td></tr>`)
      .join('');
}

$('sheetTable').addEventListener('click', async (e) => {
  const t = e.target.closest('[data-toggle]');
  if (t) {
    const ws = state.worksheets.find((w) => w.id === t.dataset.toggle);
    try {
      await updateDoc(doc(db, 'worksheets', ws.id), { published: !ws.published });
      ws.published = !ws.published;
      renderSheetTable();
      renderBoardSelect();
    } catch (err) {
      console.error(err);
      toast('바꾸지 못했어요.');
    }
  }
  const ed = e.target.closest('[data-edit]');
  if (ed) openForm(state.worksheets.find((w) => w.id === ed.dataset.edit));
});

$('newSheetBtn').addEventListener('click', () => openForm(null));
$('cancelFormBtn').addEventListener('click', () => ($('sheetForm').hidden = true));
$('addItemBtn').addEventListener('click', () => {
  const rows = [...$('itemRows').children];
  const lastNo = rows.length ? Number(rows.at(-1).querySelector('[name=no]').value) || rows.length : 0;
  const lastType = rows.length ? rows.at(-1).querySelector('[name=type]').value : 'number';
  addItemRow({ no: lastNo + 1, type: lastType });
});

function openForm(ws) {
  state.editing = ws;
  const f = $('sheetForm');
  f.reset();
  f.hidden = false;
  $('formMsg').textContent = '';
  $('formTitle').textContent = ws ? `학습지 수정 – ${ws.title}` : '새 학습지';
  $('editNote').hidden = !ws;
  f.elements.id.readOnly = !!ws; // 답안지 번호가 바뀌면 정답 해시가 맞지 않아서 잠급니다
  $('itemRows').innerHTML = '';
  if (ws) {
    for (const k of ['id', 'semester', 'unitNo', 'unitName', 'title', 'order', 'instruction']) f.elements[k].value = k === 'id' ? ws.id : ws[k] ?? '';
    f.elements.published.checked = !!ws.published;
    for (const it of ws.items) addItemRow({ no: it.no, type: it.type, values: getType(it.type).editor.toForm(it), hint: it.hint, existing: it });
  } else {
    addItemRow({ no: 1, type: 'number' });
  }
  f.scrollIntoView({ behavior: 'smooth' });
}

function addItemRow({ no, type, values = {}, hint = '', existing = null }) {
  const row = document.createElement('div');
  row.className = 'item-row';
  row._existing = existing;
  row._orig = existing;
  row.innerHTML = `
    <label>번호<input name="no" class="tin no" inputmode="numeric" value="${esc(no)}"></label>
    <label>유형<select name="type" class="tin">${Object.values(TYPES)
      .map((t) => `<option value="${t.id}" ${t.id === type ? 'selected' : ''}>${esc(t.label)}</option>`)
      .join('')}</select></label>
    <span class="fields"></span>
    <label>힌트 (비우면 기본 힌트)<input name="hint" class="tin hint" value="${esc(hint)}"></label>
    <button type="button" class="linkish danger" data-del>삭제</button>`;
  const fillFields = (vals) => {
    const t = getType(row.querySelector('[name=type]').value);
    row.querySelector('.fields').innerHTML = t.editor.fields
      .map((f) => `<label>${esc(f.label)}<input class="tin" data-key="${f.key}" placeholder="${esc(
        row._existing && f.secret ? '비우면 기존 정답 유지' : f.placeholder,
      )}" value="${esc(vals[f.key] ?? '')}"></label>`)
      .join('');
    row.querySelector('[name=hint]').placeholder = t.hintFor?.(row._existing) || t.defaultHint;
  };
  fillFields(values);
  row.querySelector('[name=type]').addEventListener('change', () => {
    row._existing = null; // 유형이 바뀌면 기존 정답은 못 씀
    fillFields({});
  });
  row.querySelector('[data-del]').addEventListener('click', () => row.remove());
  $('itemRows').append(row);
}

$('sheetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  $('formMsg').textContent = '';
  const id = f.elements.id.value.trim();
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(id)) return ($('formMsg').textContent = '답안지 번호는 영어·숫자로 적어 주세요.');
  if (!state.editing && state.worksheets.some((w) => w.id === id)) {
    return ($('formMsg').textContent = '이미 있는 답안지 번호예요. 목록에서 "수정"을 눌러 주세요.');
  }
  const items = [];
  const seen = new Set();
  try {
    for (const row of $('itemRows').children) {
      const no = Number(row.querySelector('[name=no]').value);
      if (!Number.isInteger(no) || no < 1) throw new Error('문항 번호를 확인해 주세요.');
      if (seen.has(no)) throw new Error(`${no}번이 두 번 있어요.`);
      seen.add(no);
      const type = row.querySelector('[name=type]').value;
      const values = Object.fromEntries([...row.querySelectorAll('[data-key]')].map((i) => [i.dataset.key, i.value]));
      // 번호가 바뀌면 기존 해시를 쓸 수 없음
      const existing = row._existing && row._existing.no === no && row._existing.type === type ? row._existing : null;
      let built;
      try {
        built = await getType(type).editor.build(values, { worksheetId: id, no, existing });
      } catch (err) {
        throw new Error(`${circled(no)}번: ${err.message}`);
      }
      // 부분 정보(label, part, section)는 학습지 관리에서 보이지 않지만 그대로 지킵니다
      const keep = Object.fromEntries(['label', 'part', 'section'].filter((k) => row._orig?.[k] != null).map((k) => [k, row._orig[k]]));
      items.push({ no, type, hint: row.querySelector('[name=hint]').value.trim(), ...keep, ...built });
    }
  } catch (err) {
    $('formMsg').textContent = err.message;
    return;
  }
  if (!items.length) return ($('formMsg').textContent = '문항을 하나 이상 넣어 주세요.');
  items.sort((a, b) => a.no - b.no);
  const data = {
    semester: f.elements.semester.value,
    unitNo: Number(f.elements.unitNo.value) || 0,
    unitName: f.elements.unitName.value.trim(),
    title: f.elements.title.value.trim(),
    instruction: f.elements.instruction.value.trim(),
    order: Number(f.elements.order.value) || 0,
    published: f.elements.published.checked,
    items,
  };
  try {
    await setDoc(doc(db, 'worksheets', id), data);
  } catch (err) {
    console.error(err);
    $('formMsg').textContent = '저장하지 못했어요.';
    return;
  }
  toast('저장했어요.');
  f.hidden = true;
  await loadBase();
  renderSheetTable();
  renderBoardSelect();
});

// ── 7. 학생 명단 ────────────────────────────────────
function renderRoster() {
  $('rosterRows').innerHTML = studentNos()
    .map((no) => `<label><b>${no}</b><input class="tin" data-no="${no}" value="${esc(nameOf(no))}"></label>`)
    .join('');
}
function readRoster() {
  const out = {};
  for (const i of $('rosterRows').querySelectorAll('input')) out[i.dataset.no] = i.value.trim() || `${i.dataset.no}번 학생`;
  return out;
}
$('addStuBtn').addEventListener('click', () => {
  state.roster = readRoster();
  const next = (studentNos().at(-1) || 0) + 1;
  state.roster[next] = `${next}번 학생`;
  renderRoster();
});
$('delStuBtn').addEventListener('click', () => {
  state.roster = readRoster();
  const last = studentNos().at(-1);
  if (last && confirm(`${last}번을 명단에서 뺄까요? (기록은 남아요)`)) delete state.roster[last];
  renderRoster();
});
$('saveRosterBtn').addEventListener('click', async () => {
  state.roster = readRoster();
  try {
    await setDoc(doc(db, 'config', 'roster'), { students: state.roster });
    toast('명단을 저장했어요.');
    renderStudentSelect();
    if (state.boardWs) renderBoard();
  } catch (err) {
    console.error(err);
    toast('저장하지 못했어요.');
  }
});

// ── 8. CSV 내보내기 ─────────────────────────────────
$('csvBtn').addEventListener('click', async () => {
  try {
    const snap = await getDocs(collection(db, 'progress'));
    const all = snap.docs.map((d) => d.data());
    const header = ['번호', '이름', '학기', '단원', '제목', '답안지 번호', '통과', '한 번에 통과', '맞은 문항', '문항 수',
      '첫 시도 정답 수', '제출 횟수', '첫 제출', '완료', '문항별(✓맞음 ✗틀림 숫자=시도)'];
    const rows = [header];
    for (const ws of state.worksheets) {
      for (const no of studentNos()) {
        const p = all.find((x) => x.wsId === ws.id && x.studentNo === no);
        const items = p?.items || {};
        const right = ws.items.filter((it) => items[it.no]?.status === 'correct').length;
        const first = ws.items.filter((it) => items[it.no]?.status === 'correct' && items[it.no].tries === 1).length;
        rows.push([
          no, nameOf(no), ws.semester, `${ws.unitNo}. ${ws.unitName}`, ws.title, ws.id,
          p ? (p.done ? 'O' : 'X') : '미제출', p && isPerfect(p, ws) ? 'O' : '', p ? right : '', ws.items.length,
          p ? first : '', p?.submits ?? '', fmtTime(p?.firstAt), fmtTime(p?.doneAt),
          p ? ws.items.map((it) => (items[it.no] ? `${it.no}${items[it.no].status === 'correct' ? '✓' : '✗'}${items[it.no].tries}` : `${it.no}-`)).join(' ') : '',
        ]);
      }
    }
    const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const d = new Date();
    a.download = `매일수학_기록_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (err) {
    console.error(err);
    toast('내보내지 못했어요.');
  }
});

// ── 새 학습지 불러오기 (seed-data.js 중 아직 없는 것만) ─────
$('seedBtn').addEventListener('click', async () => {
  const have = new Set(state.worksheets.map((w) => w.id));
  const fresh = SEED_WORKSHEETS.filter((ws) => !have.has(ws.id));
  if (!fresh.length) {
    toast('새로 불러올 학습지가 없어요.');
    return;
  }
  if (!confirm(`새 학습지 ${fresh.length}개를 불러올까요?\n${fresh.map((w) => `· ${w.title}`).join('\n')}`)) return;
  try {
    const batch = writeBatch(db);
    for (const ws of fresh) {
      const { id, data } = await buildSeedWorksheet(ws);
      batch.set(doc(db, 'worksheets', id), data);
    }
    const r = await getDoc(doc(db, 'config', 'roster'));
    if (!r.exists()) batch.set(doc(db, 'config', 'roster'), seedRoster(CLASS_SIZE));
    await batch.commit();
    toast(`학습지 ${fresh.length}개를 불러왔어요.`);
    await loadBase();
    renderSheetTable();
    renderBoardSelect();
    renderStudentSelect();
    renderRoster();
  } catch (err) {
    console.error(err);
    toast('넣지 못했어요.');
  }
});

start();
