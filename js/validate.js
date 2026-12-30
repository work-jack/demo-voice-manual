// 매뉴얼 항목 다듬기와 검사. 순수 함수.
import { CATEGORIES } from './seed.js';
import { compact } from './search.js';

export const LIMITS = { title: 30, alias: 30, aliases: 10, step: 40, minSteps: 2, maxSteps: 7, caution: 60 };

const line = (v) => String(v ?? '').normalize('NFC').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();

export function splitAliases(text) {
  return [...new Set(String(text ?? '').split(/[,;\n]/).map(line).filter(Boolean))];
}

export function normalizeItem(raw) {
  const aliases = Array.isArray(raw?.aliases) ? raw.aliases.join(';') : raw?.aliases;
  return {
    id: String(raw?.id ?? ''),
    title: line(raw?.title),
    aliases: splitAliases(aliases),
    category: line(raw?.category),
    steps: (Array.isArray(raw?.steps) ? raw.steps : []).map(line).filter(Boolean),
    caution: line(raw?.caution),
  };
}

/** 다듬은 항목을 검사한다. 돌려주는 값: { 칸이름: 고칠 점 } (비어 있으면 통과) */
export function validateItem(item, others = []) {
  const e = {};
  if (!compact(item.title)) e.title = '제목을 적어 주세요';
  else if (item.title.length > LIMITS.title) e.title = `제목은 ${LIMITS.title}자까지예요 (지금 ${item.title.length}자)`;
  else if (others.some((o) => o.id !== item.id && compact(o.title) === compact(item.title))) e.title = '같은 제목이 이미 있어요';

  if (item.aliases.length > LIMITS.aliases) e.aliases = `다른 이름은 ${LIMITS.aliases}개까지예요`;
  else if (item.aliases.some((a) => a.length > LIMITS.alias)) e.aliases = `다른 이름 하나는 ${LIMITS.alias}자까지예요`;

  if (!CATEGORIES.includes(item.category)) e.category = `분류는 ${CATEGORIES.join(', ')} 중 하나예요`;

  if (item.steps.length < LIMITS.minSteps || item.steps.length > LIMITS.maxSteps) {
    e.steps = `단계는 ${LIMITS.minSteps}~${LIMITS.maxSteps}개로 적어 주세요 (지금 ${item.steps.length}개)`;
  } else {
    const long = item.steps.findIndex((s) => s.length > LIMITS.step);
    if (long >= 0) e.steps = `${long + 1}단계가 ${item.steps[long].length}자예요. ${LIMITS.step}자 안으로 줄이거나 둘로 나눠 주세요`;
  }
  if (item.caution.length > LIMITS.caution) e.caution = `주의는 ${LIMITS.caution}자까지예요 (지금 ${item.caution.length}자)`;
  return e;
}

export function moveInList(list, from, to) {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
