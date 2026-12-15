// 시연 모드(학생 앱): 서버 없이 기기 안에서만 도는 가짜 서버. 시연 중에는 네트워크를 전혀 쓰지 않습니다.
// 가상 학생('학생 A')으로 오늘 할 일 → 사진 내기 → 채점 대기 → (몇 초 뒤) 선생님 피드백 → 질문 → 힌트까지.
// 데이터는 메모리 + localStorage(rr.sdemo.state)에만. 채점은 서버 가짜 생성기와 같은 규칙(shared/demo-data)의 예시.
import { demoGrade, demoPhotoSvg, demoYmd, addDays, DEMO_STUDENT } from './shared/demo-data.js';
import { S } from './shared/i18n.js';

const FLAG = 'rr.sdemo';
const STATE = 'rr.sdemo.state';
export const DEMO_TOKEN = 'demo-student';
export const DEMO_SCHEME = 'rr-demo:';
let memFlag = false;
let st = null;
const blobs = new Map();
const timers = new Set();
const ls = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 메모리로만 */
    }
  },
  del: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* 무시 */
    }
  },
};
export const isDemo = () => memFlag || ls.get(FLAG) === '1';
export function enterDemo() {
  memFlag = true;
  ls.set(FLAG, '1');
  st = null;
  load();
}
function clear() {
  ls.del(STATE);
  st = null;
  blobs.clear();
  timers.forEach(clearTimeout);
  timers.clear();
}
export function exitDemo() {
  memFlag = false;
  ls.del(FLAG);
  clear();
}
export function resetDemo() {
  clear();
  load();
}

const CLASS = '고1 내신 A반';
function seed() {
  const t = demoYmd(new Date());
  const now = Date.now();
  return {
    v: 1,
    day: t,
    seq: 10,
    todo: [
      { id: 'demo-shw-1', title: '워크북 20~23번 p.6~9', class_name: CLASS, due_date: t, total: 20, created_at: now - 4 * 86400000, sub: null },
      { id: 'demo-shw-2', title: '단어 시험 준비 Day 3', class_name: CLASS, due_date: addDays(t, 3), total: 10, created_at: now - 4 * 86400000 + 1000, sub: null },
      {
        id: 'demo-shw-0',
        title: '워크북 18~19번',
        class_name: CLASS,
        due_date: addDays(t, -4),
        total: 10,
        created_at: now - 7 * 86400000,
        sub: { id: 'demo-ssub-0', state: 'returned', score: 9, total: 10, wrong: ['7'], feedback: '7번은 선지 두 개를 비교할 때 글의 마지막 문장을 다시 봐요. 나머지는 아주 좋아요.', photos: ['draw:demo-shw-0:1'] },
      },
    ],
    questions: [{ id: 'demo-sq-0', homework_id: 'demo-shw-0', homework_title: '워크북 18~19번', text: '19번 빈칸 앞에 not이 있으면 답이 반대가 되나요?', hint: '빈칸 문장의 not과 앞 문장의 but을 같이 보세요. 두 번 뒤집으면 어떻게 될까요?', hint_at: now - 5 * 86400000, created_at: now - 6 * 86400000 }],
    notifs: [{ id: 'demo-sn-0', kind: 'feedback', view: 'sub', target: 'demo-ssub-0', body: "'워크북 18~19번' 숙제 피드백이 왔어요.", created_at: now - 5 * 86400000, read_at: now - 5 * 86400000 }],
  };
}
function load() {
  if (st && st.day === demoYmd(new Date())) return st;
  try {
    const s = JSON.parse(ls.get(STATE) || 'null');
    st = s && s.v === 1 && s.day === demoYmd(new Date()) ? s : null;
  } catch {
    st = null;
  }
  if (!st) {
    st = seed();
    save();
  }
  return st;
}
const save = () => ls.set(STATE, JSON.stringify(st));
const nid = (p) => `demo-${p}-${++st.seq}${Math.random().toString(36).slice(2, 6)}`;
function later(ms, fn) {
  const t = setTimeout(() => {
    timers.delete(t);
    if (!isDemo()) return;
    load();
    const msg = fn();
    save();
    window.dispatchEvent(new CustomEvent('rr-demo-change', { detail: { message: msg || '' } }));
  }, ms);
  timers.add(t);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class E extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const hwOf = (id) => {
  const h = st.todo.find((x) => x.id === id);
  if (!h) throw new E('not_found');
  return h;
};
const view = (h) => ({
  id: h.id,
  title: h.title,
  due_date: h.due_date,
  class_name: h.class_name,
  submission: h.sub ? { id: h.sub.id, state: h.sub.state, photos: h.sub.photos.length, score: h.sub.state === 'returned' ? h.sub.score : null, total: h.sub.state === 'returned' ? h.sub.total : null, feedback: h.sub.state === 'returned' ? h.sub.feedback : null, wrong: h.sub.state === 'returned' ? h.sub.wrong : [] } : null,
});
const notify = (kind, view, target, body) => st.notifs.unshift({ id: nid('sn'), kind, view, target, body, created_at: Date.now(), read_at: null });

const R = (method, re, fn) => ({ method, re: new RegExp('^' + re + '$'), fn });
const ID = '([A-Za-z0-9-]{4,64})';
const ROUTES = [
  R('POST', '/student/join', () => {
    throw new E('network');
  }),
  R('GET', '/student/home', () => ({ student: { id: 'demo-stu-a', display_name: DEMO_STUDENT }, classes: [{ id: 'demo-cls-a', name: CLASS }], todo: [...st.todo].sort((a, b) => b.created_at - a.created_at).map(view), unread: st.notifs.filter((n) => !n.read_at).length })),
  R('POST', `/student/homework/${ID}/upload-url`, (m) => {
    hwOf(m[1]);
    const key = `demo/photo/${nid('f')}`;
    return { url: `/demo/put/${encodeURIComponent(key)}`, key, expires_at: Date.now() + 600000 };
  }),
  R('POST', `/student/homework/${ID}/submit`, (m, b) => {
    const h = hwOf(m[1]);
    const keys = Array.isArray(b.keys) ? b.keys : [];
    if (!keys.length) throw new E('bad_request');
    h.sub = { id: h.sub?.id || nid('ssub'), state: 'checking', score: null, total: h.total, wrong: [], feedback: null, photos: [...(h.sub?.photos || []), ...keys].slice(-8) };
    const sid = h.sub.id;
    // 선생님이 확인하고 피드백을 보낸 것처럼(시연에서는 몇 초 뒤)
    later(4000, () => {
      const x = st.todo.find((y) => y.sub?.id === sid);
      if (!x || x.sub.state === 'returned') return '';
      const g = demoGrade(x.sub.photos.length, x.total);
      const wrong = [...g.wrong.map((w) => w.no), ...g.check.map((c) => c.no)];
      Object.assign(x.sub, { state: 'returned', score: x.total - wrong.length, total: x.total, wrong, feedback: g.feedback });
      notify('feedback', 'sub', sid, `'${x.title}' 숙제 피드백이 왔어요.`);
      return S.demo.feedbackCame;
    });
    return { submission: { id: sid, status: 'submitted' } };
  }),
  R('GET', `/student/submissions/${ID}`, (m) => {
    const h = st.todo.find((x) => x.sub?.id === m[1]);
    if (!h) throw new E('not_found');
    const v = view(h).submission;
    return { submission: { ...v, homework_id: h.id, photos: h.sub.photos.map((k, i) => ({ id: `${m[1]}-${i}`, url: `/demo/photo/${encodeURIComponent(k)}` })) } };
  }),
  R('POST', '/student/questions', (_m, b) => {
    const h = hwOf(String(b.homework_id || ''));
    const text = String(b.text || '').trim();
    if (!text) throw new E('bad_request');
    const q = { id: nid('sq'), homework_id: h.id, homework_title: h.title, text: text.slice(0, 500), hint: null, hint_at: null, created_at: Date.now() };
    st.questions.unshift(q);
    later(5000, () => {
      const x = st.questions.find((y) => y.id === q.id);
      if (!x || x.hint) return '';
      x.hint = '정답 대신 힌트예요: 그 문항의 두 번째 문장 주어가 무엇인지 먼저 찾아보세요.';
      x.hint_at = Date.now();
      notify('hint', 'ask', x.id, '질문에 선생님 힌트가 왔어요.');
      return S.demo.hintCame;
    });
    return { id: q.id };
  }),
  R('GET', '/student/questions', () => ({ questions: st.questions.map((q) => ({ ...q })) })),
  R('GET', '/notifications', () => ({ notifications: st.notifs.slice(0, 50), unread: st.notifs.filter((n) => !n.read_at).length })),
  R('POST', '/notifications/read', (_m, b) => {
    for (const n of st.notifs) if (!n.read_at && (b.all === true || (b.ids || []).includes(n.id))) n.read_at = Date.now();
    return {};
  }),
];

/** api.js 가 시연 중 부르는 곳(실제 서버와 같은 응답 모양) */
export async function demoCall(path, method = 'GET', body) {
  load();
  const u = new URL(path, 'https://demo.invalid');
  await wait(60);
  for (const r of ROUTES) {
    if (r.method !== method) continue;
    const m = r.re.exec(u.pathname);
    if (!m) continue;
    try {
      const data = await r.fn(m, body ? JSON.parse(JSON.stringify(body)) : {}, u.searchParams);
      save();
      return { ok: true, data: { ok: true, ...data } };
    } catch (e) {
      save();
      return { ok: false, code: e instanceof E ? e.code : 'bad_request', status: 400 };
    }
  }
  return { ok: false, code: 'not_found', status: 404 };
}

function photoFor(key) {
  if (blobs.has(key)) return blobs.get(key);
  const [, hid, page] = String(key).split(':');
  const h = st.todo.find((x) => x.id === hid);
  return new Blob([demoPhotoSvg({ seed: key, title: h?.title || '숙제', name: DEMO_STUDENT, total: h?.total, page: Number(page) || 1 })], { type: 'image/svg+xml' });
}
async function demoFetch(path, init = {}) {
  load();
  const p = decodeURIComponent(new URL(path, 'https://demo.invalid').pathname);
  if ((init.method || 'GET').toUpperCase() === 'PUT' && p.startsWith('/demo/put/')) {
    if (init.body instanceof Blob) blobs.set(p.slice('/demo/put/'.length), init.body);
    return new Response('{}', { status: 200 });
  }
  if (p.startsWith('/demo/photo/')) return new Response(photoFor(p.slice('/demo/photo/'.length)), { status: 200 });
  return new Response('', { status: 404 });
}

// fetch 가로채기: rr-demo: 주소는 기기 안에서, 시연 중에는 앱 파일(같은 출처) 말고는 어디로도 나가지 않게 막음
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url || '';
  if (url.startsWith(DEMO_SCHEME)) return demoFetch(url.slice(DEMO_SCHEME.length), init);
  if (isDemo()) {
    let same = false;
    try {
      const t = new URL(url, document.baseURI);
      const server = (window.RR_SERVER || '').replace(/\/$/, '');
      same = t.protocol === location.protocol && t.host === location.host && !(server && t.href.startsWith(server));
    } catch {
      same = false;
    }
    if (!same) return Promise.reject(new TypeError('demo mode: network off'));
  }
  return realFetch(input, init);
};
