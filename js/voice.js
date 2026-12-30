// 브라우저 음성 인식(듣기)과 음성 합성(읽기)을 감싼다.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
export const canListen = typeof Recognition === 'function';
export const canSpeak = Boolean(synth && window.SpeechSynthesisUtterance);

const WHY = {
  'not-allowed': '마이크 사용이 막혀 있어요. 브라우저 설정에서 허용하거나 글로 물어보세요',
  'service-not-allowed': '이 브라우저에서 음성 인식을 쓸 수 없어요. 글로 물어보세요',
  'audio-capture': '마이크를 찾지 못했어요. 연결을 확인하거나 글로 물어보세요',
  network: '음성 인식에 연결하지 못했어요. 글로 물어보세요',
  'language-not-supported': '이 브라우저는 한국어 음성 인식을 하지 못해요. 글로 물어보세요',
  'no-speech': '말소리를 듣지 못했어요. 다시 눌러 말해 주세요',
};
const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported']);

let active = null; // 지금 듣는 인식기는 늘 하나

function open(continuous, on) {
  active?.abort();
  const rec = new Recognition();
  const session = { abort() { if (active === session) active = null; try { rec.abort(); } catch { /* 이미 끝남 */ } } };
  active = session;
  const mine = () => active === session;
  rec.lang = 'ko-KR';
  rec.interimResults = true;
  rec.continuous = continuous;
  let error = null;
  rec.onresult = (e) => {
    if (!mine()) return;
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript.trim();
      if (e.results[i].isFinal) { if (text) on.final(text); if (!mine()) return; } else interim += text;
    }
    if (interim) on.interim?.(interim);
  };
  rec.onerror = (e) => { error = e.error; };
  rec.onend = () => { if (mine()) { active = null; on.end(error); } };
  try { rec.start(); } catch { active = null; on.end('service-not-allowed'); }
  return session;
}

/** 한 번 묻기. handlers: interim(text), done({ text } | { error, fatal }) */
export function listenOnce({ interim, done }) {
  const session = open(false, {
    interim,
    final(text) { session.abort(); done({ text }); },
    end(error) {
      if (error === 'aborted') return done({ error: '듣기가 멈췄어요. 다시 눌러 말해 주세요', fatal: false });
      done({ error: WHY[error] ?? WHY['no-speech'], fatal: FATAL.has(error) });
    },
  });
  return () => session.abort();
}

// 말로 넘기기: 켜 둔 동안 계속 듣는다. 읽는 소리를 명령으로 잘못 듣지 않게 읽는 동안은 멈춘다.
const hands = { on: false, session: null, timer: 0, quickEnds: 0, handlers: null };

function handsListen() {
  clearTimeout(hands.timer);
  if (!hands.on || speaking) return;
  const began = Date.now();
  hands.session = open(true, {
    final: (text) => { hands.quickEnds = 0; hands.handlers.heard(text); },
    end(error) {
      hands.quickEnds = Date.now() - began < 700 ? hands.quickEnds + 1 : 0;
      if (FATAL.has(error) || hands.quickEnds >= 4) {
        handsFree.stop();
        hands.handlers.stopped(WHY[error] ?? '말로 넘기기가 꺼졌어요. 버튼을 다시 눌러 주세요');
      } else hands.timer = setTimeout(handsListen, 300);
    },
  });
}

export const handsFree = {
  get on() { return hands.on; },
  start(handlers) { hands.handlers = handlers; hands.on = true; hands.quickEnds = 0; handsListen(); },
  stop() { hands.on = false; clearTimeout(hands.timer); hands.session?.abort(); hands.session = null; },
};

let speaking = null;

export function stopSpeaking() {
  const was = speaking;
  speaking = null;
  if (was) clearTimeout(was.timer);
  if (canSpeak) synth.cancel();
}

export function speak(text) {
  if (!canSpeak) return;
  stopSpeaking();
  const job = { timer: 0, utterance: new SpeechSynthesisUtterance(text) };
  const u = job.utterance;
  u.lang = 'ko-KR';
  const voice = synth.getVoices().find((v) => /^ko\b/i.test(v.lang));
  if (voice) u.voice = voice;
  u.rate = 0.95;
  const finish = () => {
    if (speaking !== job) return;
    clearTimeout(job.timer);
    speaking = null;
    handsListen();
  };
  u.onend = finish;
  u.onerror = finish;
  speaking = job;
  hands.session?.abort();
  clearTimeout(hands.timer);
  // 끝 신호를 주지 않는 브라우저에서도 다시 듣기 시작하게 한다.
  job.timer = setTimeout(finish, 4000 + text.length * 300);
  synth.speak(u);
}

/** 누르는 순간에 불러 두면, 말로 물은 뒤에도 소리를 낼 수 있게 허락받는 브라우저가 있다. */
export function unlockSpeech() {
  if (canSpeak) { stopSpeaking(); synth.speak(new SpeechSynthesisUtterance(' ')); }
}
