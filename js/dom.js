// 글은 모두 textContent로 넣는다(HTML로 해석하지 않는다).
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && !k.startsWith('aria') && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}

const toastEl = document.getElementById('toast');
let toastTimer;
export function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.classList.remove('show'); toastEl.textContent = ''; }, 4500);
}

/** choices: [{ label, value, kind }]. 닫으면 null */
export function ask(title, body, choices) {
  const dialog = document.getElementById('confirm');
  return new Promise((resolve) => {
    let picked = null;
    const pick = (v) => { picked = v; dialog.close(); };
    dialog.replaceChildren(
      h('h2', { id: 'confirm-title' }, title),
      ...[body].flat().map((t) => h('p', {}, t)),
      h('div', { class: 'row' },
        ...choices.map((c) => h('button', { type: 'button', class: `btn ${c.kind ?? ''}`, onclick: () => pick(c.value) }, c.label)),
        h('button', { type: 'button', class: 'btn', autofocus: true, onclick: () => pick(null) }, '그만두기')),
    );
    dialog.addEventListener('close', () => resolve(picked), { once: true });
    dialog.showModal();
  });
}
