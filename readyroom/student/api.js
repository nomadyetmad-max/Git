// 서버와 대화하는 작은 도우미. 서버 주소는 빌드 때 config.js(window.RR_SERVER)에 들어갑니다.
// 생성(자료 만들기 등)은 반드시 gen.request(작업종류, {프리셋 번호·입력·선택값})로만 — 앱에는 양식·프롬프트 글이 없습니다.
// 시연 모드: 서버 없이 기기 안 가짜 서버(demo-api.js)로만 — 네트워크를 쓰지 않음.
import { isDemo, demoCall, enterDemo, exitDemo, DEMO_TOKEN, DEMO_SCHEME } from './demo-api.js';
export { isDemo, resetDemo } from './demo-api.js';
const KEY = 'rr.stoken'; // 강사 앱('rr.token')과 같은 웹 주소에서 겹치지 않게
const base = () => (window.RR_SERVER || '').replace(/\/$/, '');
export const hasServer = () => !!base();
export const startDemo = () => enterDemo();
export const getToken = () => (isDemo() ? DEMO_TOKEN : localStorage.getItem(KEY));
export const setToken = (t) => {
  if (isDemo() && !t) return exitDemo(); // 시연 중 나가기 = 시연 끝내기
  return t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY);
};

export async function api(path, { method = 'GET', body } = {}) {
  if (isDemo()) return demoCall(path, method, body);
  if (!base()) return { ok: false, code: 'network', noServer: true };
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
    return { ok: false, code: 'network' };
  }
}

/** 서버 주소 앞에 붙여 완전한 주소로(사진 올리기·보기용 서명 주소). 시연 중에는 기기 안 주소(rr-demo:) */
export const fullUrl = (p) => (isDemo() ? DEMO_SCHEME + p : base() + p);
