// CSV 만들기·읽기. 순수 함수.
import { LIMITS, normalizeItem, validateItem } from './validate.js';
import { compact } from './search.js';

const STEP_HEADS = Array.from({ length: LIMITS.maxSteps }, (_, i) => `단계${i + 1}`);
export const HEADER = ['제목', '다른 이름', '분류', ...STEP_HEADS, '주의'];
const BOM = '\ufeff';

// 표 프로그램이 수식으로 읽지 않게 = + - @ 앞에 '를 붙이고, 읽을 때 뗀다.
const guard = (s) => (/^'*[=+\-@]/.test(s) ? `'${s}` : s);
const unguard = (s) => (/^'+[=+\-@]/.test(s) ? s.slice(1) : s);
const cell = (value) => {
  const s = guard(String(value ?? ''));
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(items) {
  const rows = items.map((it) => [it.title, it.aliases.join('; '), it.category, ...STEP_HEADS.map((_, i) => it.steps[i] ?? ''), it.caution]);
  return BOM + [HEADER, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function parseRows(text) {
  const s = String(text).replace(/^\ufeff/, '');
  const rows = [];
  let row = [], field = '', quoted = false;
  const endField = () => { row.push(field); field = ''; };
  const endRow = () => { endField(); rows.push(row); row = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') endField();
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; endRow(); } else field += c;
  }
  if (quoted) throw new Error('따옴표가 닫히지 않았어요');
  if (field !== '' || row.length) endRow();
  return rows;
}

/** { items, errors }. errors가 하나라도 있으면 올리지 않는 것이 원칙이다. */
export function fromCsv(text) {
  let rows;
  try { rows = parseRows(text); } catch (err) { return { items: [], errors: [err.message] }; }
  const head = (rows[0] ?? []).map((h) => h.trim());
  const missing = ['제목', '분류', '단계1', '단계2'].filter((h) => !head.includes(h));
  if (missing.length) return { items: [], errors: [`첫 줄에 이 칸이 없어요: ${missing.join(', ')}`] };

  const items = [], errors = [], seen = new Set();
  rows.slice(1).forEach((r, i) => {
    if (r.every((v) => !v.trim())) return;
    const get = (name) => { const at = head.indexOf(name); return at < 0 ? '' : unguard(r[at] ?? ''); };
    const item = normalizeItem({
      title: get('제목'), aliases: get('다른 이름'), category: get('분류'),
      steps: STEP_HEADS.map(get), caution: get('주의'),
    });
    const problems = Object.values(validateItem(item));
    if (r.length > head.length && r.slice(head.length).some((v) => v.trim())) problems.push('칸이 첫 줄보다 많아요');
    if (item.title && seen.has(compact(item.title))) problems.push('파일 안에 같은 제목이 있어요');
    seen.add(compact(item.title));
    if (problems.length) errors.push(`${i + 2}번째 줄${item.title ? ` (${item.title.slice(0, 30)})` : ''}: ${problems.join(' / ')}`);
    else items.push(item);
  });
  if (!items.length && !errors.length) errors.push('읽을 항목이 없어요');
  return { items, errors };
}

/** 제목이 같으면 내용을 바꾸고(id 유지), 없으면 뒤에 더한다. */
export function mergeItems(current, incoming, newId) {
  const next = [...current];
  for (const item of incoming) {
    const at = next.findIndex((x) => compact(x.title) === compact(item.title));
    if (at >= 0) next[at] = { ...item, id: next[at].id };
    else next.push({ ...item, id: newId() });
  }
  return next;
}
