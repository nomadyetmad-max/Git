// 서버와 대화하는 작은 도우미. 서버 주소는 빌드 때 config.js(window.RR_SERVER)에 들어갑니다.
// 생성(자료 만들기 등)은 반드시 gen.request(작업종류, {프리셋 번호·입력·선택값})로만 — 앱에는 양식 글이 없습니다.
// 오프라인: 읽은 화면은 이 기기에 잠깐 기억(cache), 저장할 것은 '보낼 목록'(outbox)에 두었다가 연결되면 순서대로 보냅니다.
// 시연 모드: 서버 없이 기기 안 가짜 서버(demo-api.js)로만 — 네트워크·기억(cache)·보낼 목록을 쓰지 않음.
import { isDemo, demoCall, enterDemo, exitDemo, DEMO_TOKEN, DEMO_SCHEME } from './demo-api.js';
export { isDemo, resetDemo } from './demo-api.js';
const KEY = 'rr.token';
const OUTBOX = 'rr.outbox';
const CACHE = 'rr.cache:';
export const getToken = () => (isDemo() ? DEMO_TOKEN : localStorage.getItem(KEY));
/** 서버 주소가 빌드에 들어 있는지(없으면 가입·로그인 대신 시연 모드를 안내) */
export const hasServer = () => !!base();
export function startDemo() {
  enterDemo();
}
export const setToken = (t) => {
  if (isDemo() && !t) exitDemo(); // 시연 중 로그아웃 = 시연 끝내기
  if (t) localStorage.setItem(KEY, t);
  else {
    localStorage.removeItem(KEY);
    // 로그아웃하면 이 기기에 남은 화면 기억·보낼 목록도 지움(다른 선생님이 같은 기기를 쓸 때 대비)
    for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE) || k === OUTBOX) localStorage.removeItem(k);
  }
};

const base = () => (window.RR_SERVER || '').replace(/\/$/, '');

async function raw(path, method, body) {
  if (isDemo()) return demoCall(path, method, body);
  if (!base()) return { ok: false, code: 'network', net: true, noServer: true };
  const headers = {};
  const t = getToken();
  if (t) headers.authorization = 'Bearer ' + t;
  if (body !== undefined) headers['content-type'] = 'application/json';
  try {
    const r = await fetch(base() + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, code: data?.error?.code || 'network', status: r.status };
    return { ok: true, data };
  } catch {
    return { ok: false, code: 'network', net: true };
  }
}

/** 일반 호출. cache:true 면 성공한 GET 결과를 기억했다가 연결이 끊기면 그걸 돌려줌(offline:true) */
export async function api(path, { method = 'GET', body, cache = false } = {}) {
  const r = await raw(path, method, body);
  if (cache && method === 'GET' && !isDemo()) {
    if (r.ok) {
      try {
        localStorage.setItem(CACHE + path, JSON.stringify(r.data));
      } catch {
        /* 저장 공간이 차면 기억하지 않음 */
      }
    } else if (r.net) {
      const c = cached(path);
      if (c) return { ok: true, data: c, offline: true };
    }
  }
  return r;
}

export function cached(path) {
  if (isDemo()) return null;
  try {
    return JSON.parse(localStorage.getItem(CACHE + path) || 'null');
  } catch {
    return null;
  }
}
export function patchCache(path, fn) {
  if (isDemo()) return;
  const c = cached(path);
  if (!c) return;
  fn(c);
  try {
    localStorage.setItem(CACHE + path, JSON.stringify(c));
  } catch {
    /* 무시 */
  }
}

// ---------- 보낼 목록(오프라인 저장) ----------
const readBox = () => {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) || '[]');
  } catch {
    return [];
  }
};
const writeBox = (b) => localStorage.setItem(OUTBOX, JSON.stringify(b));
export const pending = () => (isDemo() ? 0 : readBox().length);
const listeners = new Set();
export const onPending = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((f) => f(pending()));

/** 저장 호출: 연결이 안 되면 보낼 목록에 넣고 {ok:true, queued:true}. 앞에 밀린 것이 있으면 순서를 지키려고 뒤에 붙임 */
export async function send(path, { method = 'POST', body } = {}) {
  if (isDemo()) return raw(path, method, body);
  if (pending()) {
    writeBox([...readBox(), { path, method, body, at: Date.now() }]);
    emit();
    flush();
    return { ok: true, queued: true };
  }
  const r = await raw(path, method, body);
  if (r.net) {
    writeBox([...readBox(), { path, method, body, at: Date.now() }]);
    emit();
    return { ok: true, queued: true };
  }
  return r;
}

let flushing = false;
/** 밀린 것 보내기: 연결 오류면 멈추고 다음에, 서버가 거절한 것(4xx)은 버림 */
export async function flush() {
  if (flushing || isDemo() || !getToken()) return;
  flushing = true;
  try {
    let box = readBox();
    while (box.length) {
      const it = box[0];
      const r = await raw(it.path, it.method, it.body);
      if (r.net) break;
      box = readBox().slice(1);
      writeBox(box);
      emit();
    }
  } finally {
    flushing = false;
  }
}
window.addEventListener('online', () => flush());
setInterval(() => pending() && flush(), 30000);

/** 생성 작업 요청: kind = material | exam_paper | ocr_book, preset = 'p_main' 같은 번호.
 *  지문은 passages(글) 또는 source({book_id, item_ids} — 교재 문항 번호) 중 하나만. 양식 글은 앱에 없음 */
export const gen = {
  request: (kind, { preset, passages, source, options, request, when = 'night' }) => api(`/gen/${kind}`, { method: 'POST', body: { preset, passages, source, options, request, when } }),
  readBook: (body) => api('/gen/ocr_book', { method: 'POST', body }),
  status: (jobId) => api(`/gen/jobs/${jobId}`),
  list: () => api('/gen/jobs'),
};

/** 파일 하나를 서버 임시 주소로 올리기(교재 PDF·쪽 사진) → 열쇠(key) 또는 null */
export async function uploadFile(blob, purpose, type = blob.type) {
  const u = await api('/files/upload-url', { method: 'POST', body: { purpose, content_type: type, size: blob.size } });
  if (!u.ok) return null;
  try {
    const r = await fetch(fullUrl(u.data.url), { method: 'PUT', headers: { 'content-type': type }, body: blob });
    return r.ok ? u.data.key : null;
  } catch {
    return null;
  }
}

/** 서버 주소 앞에 붙여 완전한 주소로(자료 열기용 서명 주소). 시연 중에는 기기 안 주소(rr-demo:) */
export const fullUrl = (p) => (isDemo() ? DEMO_SCHEME + p : base() + p);
