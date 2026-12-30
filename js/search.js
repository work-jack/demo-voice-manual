// 매뉴얼 찾기. 화면·저장소를 건드리지 않는 순수 함수만 둔다.
export const THRESHOLD = 0.54;

const STOP = new Set(('손님 고객 손님께서 어떻게 어떡해 어떡하죠 어떡하지 어째 어찌 뭐 뭐야 뭐예요 뭔가요 뭘 무엇 무슨 언제 몇 개 몇개 어디 어디서 어디에 어딨어 얼마나 왜 좀 그 이 저 거 것 게 수 때 할때 ' +
  '해 해요 하지 하죠 하나요 하는 하는법 하는지 하면 하려면 해야 해야해 해야돼 해줘 할까 할까요 합니까 하고 하는데 되나요 돼 돼요 되요 될까요 되는 안 안돼 안돼요 안되요 ' +
  '있어 있어요 있나요 있대 있대요 있는 있으면 없어 없어요 나요 인가요 이에요 예요 알려 알려줘 알려줘요 알려주세요 가르쳐줘 가르쳐주세요 말해줘 보여줘 찾아줘 ' +
  '방법 법 레시피 매뉴얼 만드는 만들어 만들어요 만들지 만들기 만들어줘 만들죠 주세요 줘 지금 오늘 빨리 다시 그냥 혹시 저기 그리고 물으면 물어보면 달라고 달래요 달라는데').split(' '));

const JOSA = ['에서는', '으로', '에서', '에는', '이랑', '하고', '부터', '까지', '이요', '한테', '은', '는', '이', '가', '을', '를', '에', '의', '도', '로', '랑', '와', '과', '만', '요'];
const VERB_TAIL = /^([가-힣a-z0-9]{2,}?)(하|해|할|한|합|했|되|된|돼|될|됐)[가-힣]{0,6}$/;
const VERB_LIKE = /(어요|아요|해요|워요|춰요|려요|쳐요|켜요|나요|까요|을까|할까|었어|았어|졌어|는데|으면|려면|하면|줘|세요|습니다|네요|대요|래요|지요|죠)$/;

export function clean(text) {
  return String(text ?? '').normalize('NFC').toLowerCase()
    .replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]+/g, ' ').trim();
}
export const compact = (text) => clean(text).replace(/ /g, '');

function variants(raw) {
  const out = new Set([raw]);
  let word = raw;
  for (let i = 0; i < 2; i++) {
    const j = JOSA.find((x) => word.endsWith(x) && word.length > x.length);
    if (!j) break;
    word = word.slice(0, -j.length);
    out.add(word);
  }
  const verb = VERB_TAIL.exec(raw);
  if (verb) out.add(verb[1]);
  return [...out];
}

/** 질문을 뜻 있는 낱말로 나눈다. 각 낱말은 조사를 뗀 후보를 함께 가진다. */
export function tokenize(question) {
  return clean(question).split(' ').filter(Boolean)
    .map((raw) => ({ raw, variants: variants(raw) }))
    .filter((t) => !t.variants.some((v) => STOP.has(v)));
}

function matchName(token, name) {
  let best = 0;
  for (const v of token.variants) {
    if (name.words.includes(v)) return 1;
    if (v.length < 2) continue;
    if (name.compact.includes(v)) { best = Math.max(best, 0.9); continue; }
    // 붙여 쓴 말("우유발주기준")은 이름의 낱말이 덮는 글자 비율로 본다.
    let rest = v;
    for (const w of name.words) if (w.length >= 2) rest = rest.replace(w, '');
    const covered = 1 - rest.length / v.length;
    if (covered >= 0.6) best = Math.max(best, covered * 0.9);
  }
  return best;
}

const prepare = (text) => ({ words: clean(text).split(' ').filter(Boolean), compact: compact(text) });
const bigrams = (s) => { const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; };
function dice(a, b) {
  const x = bigrams(a), y = bigrams(b);
  if (!x.size || !y.size) return a && a === b ? 1 : 0;
  let same = 0;
  for (const g of x) if (y.has(g)) same++;
  return (2 * same) / (x.size + y.size);
}

/** 모든 항목에 점수를 매겨 높은 순으로 돌려준다. score 0~1. */
export function rank(question, items) {
  const tokens = tokenize(question);
  const q = compact(question);
  const qCore = tokens.map((t) => t.raw).join('');
  const docs = items.map((item) => ({
    item,
    names: [item.title, ...item.aliases].map(prepare),
    body: prepare([...item.steps, item.caution].join(' ')).compact,
  }));

  const hits = docs.map((d) => tokens.map((t) => Math.max(0, ...d.names.map((n) => matchName(t, n)))));
  // 여러 항목에 나오는 낱말("우유")은 가볍게, 매뉴얼에 없는 낱말은 무겁게 본다.
  const weights = tokens.map((t, i) => {
    const df = hits.filter((h) => h[i] >= 0.6).length;
    if (!df) return VERB_LIKE.test(t.raw) ? 0.4 : 1;
    return Math.log(1 + items.length / df) / Math.log(1 + items.length);
  });
  const total = weights.reduce((a, b) => a + b, 0);

  return docs.map((d, di) => {
    const near = Math.max(0, ...d.names.map((n) => Math.max(dice(q, n.compact), dice(qCore, n.compact))));
    let score = 0;
    if (total > 0) {
      const covered = tokens.reduce((sum, t, i) => {
        const inBody = t.variants.some((v) => v.length >= 2 && d.body.includes(v)) ? 0.35 : 0;
        return sum + weights[i] * Math.max(hits[di][i], inBody);
      }, 0) / total;
      // 질문이 한 이름을 얼마나 꽉 채우는지. 낱말이 여러 이름에 흩어지면 낮아진다.
      const focus = Math.max(0, ...d.names.map((n) => {
        const got = tokens.reduce((s, t, i) => s + weights[i] * matchName(t, n), 0) / total;
        const used = n.words.filter((w) => tokens.some((t) => t.variants.some((v) => v === w || (v.length >= 2 && w.length >= 2 && (v.includes(w) || w.includes(v)))))).length;
        return got * (0.5 + 0.5 * (used / Math.max(1, n.words.length)));
      }));
      score = 0.7 * covered + 0.3 * focus;
    }
    if (q && d.names.some((n) => n.compact === q)) score = 1;
    return { item: d.item, score, near };
  }).sort((a, b) => b.score - a.score || b.near - a.near);
}

/**
 * 가장 잘 맞는 항목 하나를 고른다. 기준 아래면 item은 null이고 가까운 둘을 준다.
 * also: 점수가 거의 같은 다른 항목(있을 때만 하나).
 */
export function search(question, items) {
  const ranked = rank(question, items);
  const [first, second] = ranked;
  if (first && first.score >= THRESHOLD) {
    const also = second && second.score >= THRESHOLD && first.score - second.score < 0.08 ? second.item : null;
    return { found: true, item: first.item, score: first.score, also, similar: [] };
  }
  const similar = [...ranked].sort((a, b) => (b.score + b.near) - (a.score + a.near)).slice(0, 2).map((r) => r.item);
  return { found: false, item: null, score: first ? first.score : 0, also: null, similar };
}
