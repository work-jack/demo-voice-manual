import { h, ask, toast } from './dom.js';
import { state } from './store.js';
import { compact, search } from './search.js';

const when = (at) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function logView(persist) {
  if (!state.log.length) {
    return h('section', { class: 'log' }, h('h1', {}, '기록'),
      h('p', { class: 'empty' }, '아직 물은 질문이 없어요. 묻기 화면에서 물으면 여기에 남아요'), h('a', { class: 'btn primary', href: '#ask' }, '물어보러 가기'));
  }
  const missed = new Map();
  for (const x of state.log) {
    if (x.found) continue;
    const key = compact(x.q) || x.q;
    if (missed.has(key)) missed.get(key).n++; else missed.set(key, { q: x.q, n: 1 });
  }
  const rows = [...missed.values()].sort((a, b) => b.n - a.n);
  const clear = async () => {
    if (await ask('기록을 지울까요?', '물은 질문 기록만 지우고 매뉴얼은 그대로 둬요.', [{ label: '기록 지우기', value: true, kind: 'danger' }])) {
      state.log = [];
      persist();
      view.replaceWith(logView(persist));
      toast('기록을 지웠어요');
    }
  };
  const view = h('section', { class: 'log' },
    h('div', { class: 'head' }, h('h1', {}, '기록'), h('button', { type: 'button', class: 'btn', onclick: clear }, '기록 지우기')),
    h('p', { class: 'hint' }, '최근 100개까지, 이 브라우저에만 남아요'),
    h('div', { class: 'log-cols' },
      h('section', {}, h('h2', {}, '못 찾은 질문'),
        h('p', { class: 'hint' }, '매뉴얼을 더 채울 곳이에요'),
        rows.length
          ? h('ul', { class: 'missed' }, rows.map((r) => {
            const now = search(r.q, state.items);
            return h('li', {}, h('span', { class: 'q' }, r.q), h('span', { class: 'meta' }, `${r.n}번`, now.found ? `, 이제 “${now.item.title}”에서 찾아져요` : ''));
          }))
          : h('p', { class: 'empty' }, '못 찾은 질문이 없어요')),
      h('section', {}, h('h2', {}, '최근 물은 질문'),
        h('ul', { class: 'recent' }, state.log.map((x) => h('li', { class: x.found ? 'hit' : 'no' },
          h('span', { class: 'q' }, x.q),
          h('span', { class: 'meta' }, h('b', {}, x.found ? '찾음' : '못 찾음'), x.found ? ` ${x.title}` : '', h('time', {}, when(x.at)))))))));
  return view;
}
