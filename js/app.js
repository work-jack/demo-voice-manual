import { h, toast } from './dom.js';
import { CHIPS } from './seed.js';
import { state, save, reload, addLog, KEY } from './store.js';
import { search } from './search.js';
import { moveStep, parseCommand } from './steps.js';
import * as voice from './voice.js';
import { manualView, formView } from './manual.js';
import { logView } from './log.js';

const main = document.getElementById('main');
let typing = !voice.canListen; // 글로 묻기
let stopListening = null;
let refreshStep = null; // 답·안경 화면이 떠 있을 때만 있다

const persist = () => { if (!save()) toast('이 브라우저에 저장하지 못했어요. 새로 열면 사라져요'); };
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

/* ---------- 묻기 ---------- */

function askQuestion(text, spoken = false) {
  const q = text.trim().slice(0, 100);
  if (!q) return;
  const r = search(q, state.items);
  addLog({ q, found: r.found, title: r.item?.title ?? '', at: Date.now() });
  state.current = r.found
    ? { id: r.item.id, step: 0, q, also: r.also?.id ?? null }
    : { id: null, step: 0, q, similar: r.similar.map((x) => x.id) };
  persist();
  go('#answer');
  announce();
  if (spoken && r.found) startHands();
}

function openItem(id) {
  state.current = { id, step: 0, q: state.current?.q ?? '', also: null };
  persist();
  go('#answer');
  announce();
}

function askView() {
  const status = h('p', { class: 'mic-status', role: 'status' });
  const input = h('input', { id: 'q', type: 'text', maxLength: 100, autocomplete: 'off', enterKeyHint: 'search', placeholder: '예: 우유 스팀 어떻게 쳐요?' });
  const form = h('form', { class: 'ask-form', onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) askQuestion(input.value); else { status.textContent = '물어볼 말을 적어 주세요'; input.focus(); } } },
    h('label', { for: 'q' }, '물어볼 말'), input, h('button', { class: 'btn primary', type: 'submit' }, '찾기'));

  const mic = h('button', { type: 'button', class: 'mic', 'aria-pressed': 'false' }, micIcon(), h('span', {}, '누르고 말하기'));
  const setMic = (on) => {
    mic.classList.toggle('on', on);
    mic.setAttribute('aria-pressed', String(on));
    mic.lastChild.textContent = on ? '듣고 있어요' : '누르고 말하기';
  };
  mic.addEventListener('click', () => {
    if (stopListening) { stopListening(); stopListening = null; setMic(false); status.textContent = ''; return; }
    voice.unlockSpeech();
    status.textContent = '한 번 누르고 바로 말하면 돼요';
    setMic(true);
    stopListening = voice.listenOnce({
      interim: (t) => { status.textContent = `“${t}”`; },
      done: ({ text, error, fatal }) => {
        stopListening = null;
        setMic(false);
        if (text) return askQuestion(text, true);
        if (fatal) { typing = true; render(); toast(error); } else status.textContent = error;
      },
    });
  });

  return h('section', { class: 'ask' },
    h('div', { class: 'ask-main' },
      h('h1', {}, typing ? '매뉴얼에 물어보세요' : '매뉴얼을 말로 물어보세요'),
      typing ? form : mic,
      status,
      voice.canListen
        ? h('button', { type: 'button', class: 'link', onclick: () => { stopListening?.(); stopListening = null; typing = !typing; render(); main.querySelector(typing ? '#q' : '.mic')?.focus(); } }, typing ? '말로 묻기' : '글로 묻기')
        : h('p', { class: 'hint' }, '이 브라우저는 음성 인식을 지원하지 않아 글로 물어요')),
    h('div', { class: 'ask-side' },
      h('h2', {}, '자주 묻는 질문'),
      h('ul', { class: 'chips' }, CHIPS.map((c) => h('li', {}, h('button', { type: 'button', class: 'chip', onclick: () => askQuestion(c) }, c))))));
}

function micIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M24 5a7 7 0 0 0-7 7v11a7 7 0 0 0 14 0V12a7 7 0 0 0-7-7z', 'M10 22a14 14 0 0 0 28 0M24 36v7']) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/* ---------- 답과 단계 ---------- */

function current() {
  const c = state.current;
  const item = c?.id ? state.items.find((x) => x.id === c.id) : null;
  return item ? { item, step: moveStep(c.step, item.steps.length, 'again').index } : null;
}

function announce() {
  if (!state.sound) return;
  const cur = current();
  if (cur) {
    const lead = cur.step === 0 ? `${cur.item.title}. ` : '';
    // 귀로만 듣는 사람도 주의를 놓치지 않게 첫 단계 뒤에 읽는다.
    const tail = cur.step === 0 && cur.item.caution ? ` 주의. ${cur.item.caution}.` : '';
    voice.speak(`${lead}${cur.step + 1}단계. ${cur.item.steps[cur.step]}.${tail}`);
  } else if (state.current?.similar) {
    const names = similarItems().map((x) => x.title);
    voice.speak(`매뉴얼에서 못 찾았어요.${names.length ? ` 비슷한 것. ${names.join(', ')}.` : ''}`);
  }
}

function doStep(action) {
  const cur = current();
  if (!cur || !refreshStep) return;
  const { index, edge } = moveStep(cur.step, cur.item.steps.length, action);
  if (edge) {
    const text = edge === 'end' ? '마지막 단계예요' : '첫 단계예요';
    toast(text);
    if (state.sound) voice.speak(text);
    return;
  }
  state.current.step = index;
  persist();
  refreshStep();
  announce();
}

function startHands() {
  voice.handsFree.start({
    heard(text) {
      const cmd = parseCommand(text);
      if (cmd) doStep(cmd);
      else toast(`들은 말: “${text.slice(0, 30)}”. 다음, 이전, 다시라고 말해 주세요`);
    },
    stopped(why) { toast(why); refreshStep?.(); },
  });
  refreshStep?.();
}

function setSound(on) {
  state.sound = on;
  persist();
  if (on) announce(); else { voice.stopSpeaking(); if (voice.handsFree.on) startHands(); }
  refreshStep?.();
}

const similarItems = () => (state.current?.similar ?? []).map((id) => state.items.find((x) => x.id === id)).filter(Boolean);

/** 글자를 줄여 세 줄 안에 넣는다. */
function fit(el, max, min) {
  for (let size = max; size >= min; size--) {
    el.style.fontSize = `${size}px`;
    if (el.scrollHeight <= size * 1.32 * 3 + 2 && el.scrollWidth <= el.clientWidth) return;
  }
}

function stepCard(glasses) {
  const count = h('p', { class: 'count' });
  const text = h('p', { class: 'step', 'data-testid': 'step' });
  const title = h('p', { class: 'card-title' });
  const bar = h('div', { class: 'bar', 'aria-hidden': 'true' });
  const card = h('div', { class: glasses ? 'card lens' : 'card' }, glasses && title, count, h('div', { class: 'step-box' }, text), bar);
  const update = () => {
    const { item, step } = current();
    title.textContent = item.title;
    count.textContent = `${step + 1} / ${item.steps.length} 단계`;
    text.textContent = item.steps[step];
    bar.replaceChildren(...item.steps.map((_, i) => h('i', { class: i <= step ? 'done' : '' })));
    // 소리를 끄면 화면 읽기 프로그램이 새 단계를 읽는다(둘이 겹치지 않게).
    text.setAttribute('aria-live', state.sound ? 'off' : 'polite');
    if (text.isConnected) fit(text, glasses ? 44 : window.innerWidth >= 700 ? 56 : 36, 16);
  };
  return { card, update };
}

function stepButtons(update) {
  const mk = (label, action, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, 'data-act': action, onclick: () => doStep(action) }, label);
  const next = mk('다음', 'next', 'primary next'), prev = mk('이전', 'prev');
  const box = h('div', { class: 'controls' }, next, prev, mk('다시 듣기', 'again'), mk('처음부터', 'first'));
  const sync = () => {
    const cur = current();
    next.setAttribute('aria-disabled', String(cur.step === cur.item.steps.length - 1));
    prev.setAttribute('aria-disabled', String(cur.step === 0));
  };
  sync();
  return { box, sync: () => { update(); sync(); } };
}

function toggles() {
  const sound = h('button', { type: 'button', class: 'btn toggle', disabled: !voice.canSpeak, onclick: () => setSound(!state.sound) });
  const hands = voice.canListen && h('button', { type: 'button', class: 'btn toggle', onclick: () => {
    if (voice.handsFree.on) { voice.handsFree.stop(); refreshStep?.(); } else { voice.unlockSpeech(); startHands(); }
  } });
  const sync = () => {
    sound.textContent = !voice.canSpeak ? '소리 지원 안 됨' : state.sound ? '소리 켜짐' : '소리 꺼짐';
    sound.setAttribute('aria-pressed', String(state.sound));
    if (hands) {
      hands.textContent = voice.handsFree.on ? '말로 넘기기 켜짐' : '말로 넘기기 꺼짐';
      hands.setAttribute('aria-pressed', String(voice.handsFree.on));
    }
  };
  sync();
  return { box: h('div', { class: 'toggles' }, sound, hands), sync };
}

function answerView() {
  const cur = current();
  if (!cur) return state.current?.similar ? missView() : null;
  const { card, update } = stepCard(false);
  const buttons = stepButtons(update);
  const tg = toggles();
  const also = state.items.find((x) => x.id === state.current.also);
  refreshStep = () => { buttons.sync(); tg.sync(); };
  return h('section', { class: 'answer' },
    state.current.q && h('p', { class: 'asked' }, `물은 말: ${state.current.q}`),
    h('h1', {}, cur.item.title),
    card,
    cur.item.caution && h('p', { class: 'caution' }, h('b', {}, '주의'), ' ', cur.item.caution),
    buttons.box,
    tg.box,
    also && h('p', { class: 'also' }, '이것을 찾으셨나요? ', h('button', { type: 'button', class: 'link', onclick: () => openItem(also.id) }, also.title)),
    h('p', { class: 'after' }, h('a', { href: '#ask' }, '새로 묻기'), h('a', { href: '#glasses' }, '안경 보기로 열기')));
}

function missView() {
  const list = similarItems();
  return h('section', { class: 'answer miss' },
    h('p', { class: 'asked' }, `물은 말: ${state.current.q}`),
    h('h1', {}, '매뉴얼에서 못 찾았어요'),
    list.length
      ? [h('p', {}, '비슷한 것:'), h('ul', { class: 'chips' }, list.map((x) => h('li', {}, h('button', { type: 'button', class: 'chip', onclick: () => openItem(x.id) }, x.title))))]
      : h('p', {}, '매뉴얼이 비어 있어요. 매뉴얼 화면에서 항목을 더해 주세요'),
    h('p', { class: 'after' }, h('a', { href: '#ask' }, '새로 묻기'), h('a', { href: '#manual/new/asked' }, '이 질문을 매뉴얼에 더하기')));
}

function glassesView() {
  if (!current()) {
    if (!state.items.length) return h('section', { class: 'glasses' }, h('h1', {}, '안경 보기'), h('p', {}, '매뉴얼이 비어 있어 보여 줄 단계가 없어요'));
    state.current = { id: state.items[0].id, step: 0, q: '', also: null };
  }
  const { card, update } = stepCard(true);
  const buttons = stepButtons(update);
  const tg = toggles();
  refreshStep = () => { buttons.sync(); tg.sync(); };
  return h('section', { class: 'glasses' },
    h('h1', { class: 'sr' }, '안경 보기'),
    card,
    h('p', { class: 'lens-note' }, '화면이 있는 안경에 띄울 때의 모습을 보여 주는 견본이에요'),
    buttons.box,
    tg.box,
    h('p', { class: 'after' }, h('a', { href: '#answer' }, '답 화면으로'), h('a', { href: '#ask' }, '새로 묻기')));
}

/* ---------- 화면 바꾸기 ---------- */

let shown = null;
function render() {
  const hash = location.hash || '#ask';
  const [name, sub, id] = hash.slice(1).split('/');
  const stepping = name === 'answer' || name === 'glasses';
  stopListening?.();
  stopListening = null;
  if (!stepping) { voice.handsFree.stop(); voice.stopSpeaking(); }
  refreshStep = null;

  let view;
  if (name === 'answer') view = answerView();
  else if (name === 'glasses') view = glassesView();
  else if (name === 'manual' && sub) view = formView(sub === 'edit' ? id ?? '' : null, persist, id === 'asked');
  else if (name === 'manual') view = manualView(persist);
  else if (name === 'log') view = logView(persist);
  else view = askView();
  if (!view) { location.replace(name === 'manual' ? '#manual' : '#ask'); return; }

  document.body.dataset.view = name;
  main.replaceChildren(view);
  refreshStep?.();
  const tab = name === 'answer' || !['glasses', 'manual', 'log'].includes(name) ? '#ask' : `#${name}`;
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.getAttribute('href') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (shown !== null && shown !== hash) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  shown = hash;
}

window.addEventListener('hashchange', render);
window.addEventListener('resize', () => refreshStep?.());
document.fonts?.ready.then(() => refreshStep?.());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && voice.handsFree.on) { voice.handsFree.stop(); refreshStep?.(); }
});
document.addEventListener('keydown', (e) => {
  if (!refreshStep || e.altKey || e.ctrlKey || e.metaKey) return;
  const action = { ArrowRight: 'next', ArrowLeft: 'prev' }[e.key];
  if (action) { e.preventDefault(); doStep(action); }
});
// 다른 탭에서 고친 내용을 덮어쓰지 않게 다시 읽는다. 적던 양식은 그대로 둔다.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return;
  reload();
  if (!location.hash.startsWith('#manual/')) render();
});
render();
