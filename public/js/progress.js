// progress 문서 계산 (화면·Firebase와 분리해서 테스트하기 쉽게)
//
// progress/{worksheetId}_{studentNo}
// {
//   wsId, studentNo, done, submits,
//   items: { "2": { status: 'correct'|'wrong', tries: 1, reason: null }, ... },
//   firstAt, doneAt, updatedAt, uid
// }

export function progressId(wsId, studentNo) {
  return `${wsId}_${studentNo}`;
}

export function emptyProgress(wsId, studentNo) {
  return { wsId, studentNo, done: false, submits: 0, items: {} };
}

/**
 * 채점 결과를 progress에 반영합니다.
 * results: { [no]: { correct, reason } }
 * 반환: { next, wrongNos }
 */
export function applyResults(prev, worksheet, results) {
  const items = { ...(prev.items || {}) };
  for (const [no, r] of Object.entries(results)) {
    const old = items[no] || { tries: 0 };
    items[no] = {
      status: r.correct ? 'correct' : 'wrong',
      tries: (old.tries || 0) + 1,
      reason: r.correct ? null : r.reason || 'wrong',
    };
  }
  const wrongNos = worksheet.items.map((it) => it.no).filter((no) => items[no]?.status !== 'correct');
  return {
    next: { ...prev, items, submits: (prev.submits || 0) + 1, done: wrongNos.length === 0 },
    wrongNos,
  };
}

/**
 * 교사 현황판 칸 색깔
 * green: 한 번에 맞음 / yellow: 다시 풀어서 맞음 / red: 아직 틀림 / gray: 아직 안 냄
 */
export function cellState(itemProgress) {
  if (!itemProgress) return 'gray';
  if (itemProgress.status === 'correct') return itemProgress.tries <= 1 ? 'green' : 'yellow';
  return 'red';
}

/** 한 번에 다 맞았는지 (완벽 도장) */
export function isPerfect(progress, worksheet) {
  return !!progress?.done && worksheet.items.every((it) => (progress.items?.[it.no]?.tries || 0) <= 1);
}
