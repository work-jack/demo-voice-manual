// 단계 넘기기와 말 명령. 순수 함수.
export function moveStep(index, total, action) {
  const last = Math.max(0, total - 1);
  const now = Math.min(Math.max(0, Math.trunc(index) || 0), last);
  switch (action) {
    case 'next': return now < last ? { index: now + 1, edge: null } : { index: last, edge: 'end' };
    case 'prev': return now > 0 ? { index: now - 1, edge: null } : { index: 0, edge: 'start' };
    case 'first': return { index: 0, edge: null };
    default: return { index: now, edge: null };
  }
}

/** 들은 말이 넘기기 명령이면 'next' | 'prev' | 'first' | 'again', 아니면 null */
export function parseCommand(heard) {
  const s = String(heard ?? '').normalize('NFC').replace(/[^가-힣]/g, '');
  if (!s || s.length > 10) return null;
  if (/^(다시)?처음(부터|으로)?(다시)?(요|이요|해줘|들려줘|가줘)?$/.test(s)) return 'first';
  if (/^(다음){1,3}(단계|거|것|으로)?(로)?(요|이요|은|은요|넘어가|넘겨|넘겨줘|가줘|알려줘|뭐야)?$/.test(s)) return 'next';
  if (/^(이전|뒤로)(단계|거|것|으로)?(로)?(요|이요|가|가줘|돌아가)?$/.test(s)) return 'prev';
  if (/^(한번더|(한번)?다시(한번)?)(듣기|들려줘|말해줘|읽어줘|들려주세요|말해주세요|읽어주세요|요)?$/.test(s)) return 'again';
  return null;
}
