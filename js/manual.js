import { h, toast, ask } from './dom.js';
import { CATEGORIES } from './seed.js';
import { state, reset, newId } from './store.js';
import { compact } from './search.js';
import { LIMITS, normalizeItem, validateItem, moveInList } from './validate.js';
import { toCsv, fromCsv, mergeItems } from './csv.js';

const filter = { category: '', text: '' };
const drafts = new Map(); // 적다가 다른 화면에 다녀와도 남게

/* ---------- 목록 ---------- */

export function manualView(persist) {
  const count = h('p', { class: 'count-line', role: 'status' });
  const list = h('ul', { class: 'items' });
  const errors = h('div', { class: 'errors', role: 'alert', hidden: true });

  const draw = () => {
    const word = compact(filter.text);
    const rows = state.items.filter((x) => (!filter.category || x.category === filter.category)
      && (!word || compact([x.title, ...x.aliases, ...x.steps, x.caution].join(' ')).includes(word)));
    count.textContent = `${rows.length}개`;
    list.replaceChildren(...rows.map((x) => h('li', {},
      h('div', { class: 'item-text' },
        h('h2', {}, x.title),
        h('p', {}, `${x.category}, ${x.steps.length}단계${x.aliases.length ? `. 다른 이름: ${x.aliases.join(', ')}` : ''}`)),
      h('div', { class: 'item-act' },
        h('a', { class: 'btn small', href: `#manual/edit/${x.id}`, 'aria-label': `${x.title} 고치기` }, '고치기'),
        h('button', { type: 'button', class: 'btn small', 'aria-label': `${x.title} 지우기`, onclick: () => remove(x) }, '지우기')))));
    if (!rows.length) list.append(h('li', { class: 'empty' }, state.items.length ? '맞는 항목이 없어요. 분류나 찾는 말을 바꿔 보세요' : '항목이 없어요. 항목을 더하거나 견본 자료로 되돌리세요'));
  };

  const remove = async (x) => {
    if (await ask('이 항목을 지울까요?', `“${x.title}”을(를) 지우면 되돌릴 수 없어요.`, [{ label: '지우기', value: true, kind: 'danger' }])) {
      state.items = state.items.filter((y) => y.id !== x.id);
      persist(); draw(); toast('지웠어요');
      search.focus();
    }
  };

  const search = h('input', { id: 'find', type: 'search', value: filter.text, oninput: (e) => { filter.text = e.target.value; draw(); } });
  const pick = h('select', { id: 'cat', onchange: (e) => { filter.category = e.target.value; draw(); } },
    h('option', { value: '' }, '모든 분류'), CATEGORIES.map((c) => h('option', { value: c, selected: c === filter.category }, c)));

  const file = h('input', { id: 'csv', type: 'file', class: 'sr', accept: '.csv,text/csv', onchange: async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) await upload(f);
  } });

  const upload = async (f) => {
    errors.hidden = true;
    if (f.size > 1_000_000) return showErrors(['파일이 너무 커요. 1MB 안으로 줄여 주세요']);
    let text;
    try {
      const bytes = await f.arrayBuffer();
      // 표 프로그램이 예전 한글 방식(CP949)으로 저장한 파일도 읽는다.
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('euc-kr').decode(bytes); }
    } catch { return showErrors(['파일을 읽지 못했어요. 다시 골라 주세요']); }
    const r = fromCsv(text);
    if (r.errors.length) return showErrors(r.errors);
    const how = await ask(`${r.items.length}개 항목을 읽었어요`, ['합치면 같은 제목은 파일 내용으로 바뀌고 새 제목은 더해져요.', '모두 바꾸면 지금 있는 항목은 사라져요.'],
      [{ label: '합치기', value: 'merge', kind: 'primary' }, { label: '모두 바꾸기', value: 'replace', kind: 'danger' }]);
    if (!how) return;
    state.items = mergeItems(how === 'merge' ? state.items : [], r.items, newId);
    persist(); draw(); toast(`${r.items.length}개 항목을 올렸어요`);
  };
  const showErrors = (list) => {
    errors.replaceChildren(h('b', {}, 'CSV를 올리지 못했어요. 바뀐 내용은 없어요'),
      h('ul', {}, list.slice(0, 8).map((t) => h('li', {}, t))), list.length > 8 ? h('p', {}, `이 밖에 ${list.length - 8}줄 더 있어요`) : '');
    errors.hidden = false;
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(state.items)], { type: 'text/csv;charset=utf-8' }));
    h('a', { href: url, download: '모퉁이커피-매뉴얼.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const restore = async () => {
    if (await ask('견본 자료로 되돌릴까요?', '더하거나 고친 매뉴얼과 기록이 모두 사라지고 처음 상태가 돼요.', [{ label: '되돌리기', value: true, kind: 'danger' }])) {
      const ok = reset();
      drafts.clear();
      filter.category = filter.text = '';
      search.value = pick.value = '';
      errors.hidden = true;
      draw(); toast(ok ? '견본 자료로 되돌렸어요' : '이 브라우저에 저장하지 못했어요');
    }
  };

  draw();
  return h('section', { class: 'manual' },
    h('div', { class: 'head' }, h('h1', {}, '매뉴얼 관리'), h('a', { class: 'btn primary', href: '#manual/new' }, '항목 더하기')),
    h('p', { class: 'hint' }, '견본이라 바로 열려요. 실제 납품본은 로그인 뒤에 열려요'),
    h('div', { class: 'filters' },
      h('div', {}, h('label', { for: 'find' }, '찾기'), search),
      h('div', {}, h('label', { for: 'cat' }, '분류'), pick)),
    errors, count, list,
    h('div', { class: 'row tools' },
      h('button', { type: 'button', class: 'btn', onclick: download }, 'CSV 내려받기'),
      file, h('label', { class: 'btn', for: 'csv' }, 'CSV 올리기'),
      h('button', { type: 'button', class: 'btn', onclick: restore }, '견본 자료로 되돌리기')));
}

/* ---------- 더하기·고치기 ---------- */

/** id가 null이면 새 항목. fromMiss면 방금 못 찾은 질문을 다른 이름에 넣어 둔다. 없는 id면 null을 돌려준다. */
export function formView(id, persist, fromMiss = false) {
  const old = id === null ? null : state.items.find((x) => x.id === id);
  if (id !== null && !old) return null;
  const missed = fromMiss && state.current?.similar ? state.current.q : '';
  const key = id ?? `새 항목:${missed}`;
  if (!drafts.has(key)) {
    drafts.set(key, old
      ? { title: old.title, aliases: old.aliases.join(', '), category: old.category, steps: [...old.steps], caution: old.caution }
      : { title: '', aliases: missed.slice(0, LIMITS.alias).replace(/[,;]/g, ' '), category: CATEGORIES[0], steps: ['', ''], caution: '' });
  }
  const d = drafts.get(key);
  const errorEls = {};
  const bind = (name) => (e) => { d[name] = e.target.value; };
  const field = (name, label, control, hint) => {
    errorEls[name] = h('p', { class: 'error', id: `err-${name}` });
    control.setAttribute('aria-describedby', `err-${name}`);
    return h('div', { class: 'field' }, h('label', { for: control.id }, label), hint && h('p', { class: 'hint' }, hint), control, errorEls[name]);
  };

  const title = h('input', { id: 'f-title', type: 'text', value: d.title, oninput: bind('title') });
  const aliases = h('input', { id: 'f-aliases', type: 'text', value: d.aliases, oninput: bind('aliases') });
  const category = h('select', { id: 'f-category', onchange: bind('category') }, CATEGORIES.map((c) => h('option', { value: c, selected: c === d.category }, c)));
  const caution = h('input', { id: 'f-caution', type: 'text', value: d.caution, oninput: bind('caution') });

  const steps = h('ol', { class: 'steps-edit' });
  const add = h('button', { type: 'button', class: 'btn', onclick: () => { d.steps.push(''); drawSteps(); steps.lastChild.querySelector('input').focus(); } }, '단계 더하기');
  const drawSteps = () => {
    steps.replaceChildren(...d.steps.map((s, i) => {
      const shift = (to) => () => {
        d.steps = moveInList(d.steps, i, to);
        drawSteps();
        const again = steps.children[to].querySelector(to < i ? '.up' : '.down');
        (again.disabled ? steps.children[to].querySelector('input') : again).focus();
      };
      return h('li', {},
        h('input', { id: `f-step-${i}`, type: 'text', value: s, 'aria-label': `${i + 1}단계`, 'aria-describedby': 'err-steps', oninput: (e) => { d.steps[i] = e.target.value; } }),
        h('div', { class: 'step-act' },
          h('button', { type: 'button', class: 'btn small up', disabled: i === 0, 'aria-label': `${i + 1}단계 위로`, onclick: shift(i - 1) }, '위로'),
          h('button', { type: 'button', class: 'btn small down', disabled: i === d.steps.length - 1, 'aria-label': `${i + 1}단계 아래로`, onclick: shift(i + 1) }, '아래로'),
          h('button', { type: 'button', class: 'btn small', disabled: d.steps.length <= LIMITS.minSteps, 'aria-label': `${i + 1}단계 빼기`, onclick: () => { d.steps.splice(i, 1); drawSteps(); steps.children[Math.min(i, d.steps.length - 1)].querySelector('input').focus(); } }, '빼기')));
    }));
    add.disabled = d.steps.length >= LIMITS.maxSteps;
  };
  drawSteps();
  errorEls.steps = h('p', { class: 'error', id: 'err-steps' });

  const submit = (e) => {
    e.preventDefault();
    const item = normalizeItem({ ...d, id: old?.id ?? newId() });
    const problems = validateItem(item, state.items);
    for (const [name, el] of Object.entries(errorEls)) el.textContent = problems[name] ?? '';
    const first = Object.keys(problems)[0];
    if (first) { form.querySelector(first === 'steps' ? '#f-step-0' : `#f-${first}`).focus(); return; }
    // 다른 탭에서 지운 항목을 고치던 중이었다면 새로 더한다.
    const at = state.items.findIndex((x) => x.id === item.id);
    if (at >= 0) state.items[at] = item; else state.items.push(item);
    drafts.delete(key);
    persist();
    toast(old ? '고쳤어요' : '더했어요');
    location.hash = '#manual';
  };

  const form = h('form', { class: 'form', noValidate: true, onsubmit: submit },
    h('h1', {}, old ? '항목 고치기' : '항목 더하기'),
    field('title', '제목', title),
    field('aliases', '다른 이름', aliases, '직원들이 부르는 말을 쉼표로 나눠 적으면 더 잘 찾아요'),
    field('category', '분류', category),
    h('fieldset', { class: 'field' }, h('legend', {}, '단계'),
      h('p', { class: 'hint' }, `${LIMITS.minSteps}~${LIMITS.maxSteps}개, 한 단계는 ${LIMITS.step}자까지예요. 한 단계에 한 가지 일만 적어 주세요`),
      steps, errorEls.steps, add),
    field('caution', '주의 한 줄', caution, '비워 둬도 돼요'),
    h('div', { class: 'row' },
      h('button', { type: 'submit', class: 'btn primary' }, '저장'),
      h('a', { class: 'btn', href: '#manual', onclick: () => drafts.delete(key) }, '그만두기')));
  return form;
}
