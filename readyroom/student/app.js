// 학생 앱: 선생님 코드로 시작 → (만 14세 미만은 보호자 동의 대기) → 오늘 할 일 → 숙제 사진 내기(끌어 놓기·고르기·붙여 넣기·사진 찍기)
// → 피드백 보기 · 질문하고 힌트 받기 · 알림(누르면 그 화면으로). 화면 글은 shared/i18n(한국어·영어 묶음)에서만.
import { S, APP_TITLE, langSwitchHtml, wireLangSwitch } from './shared/i18n.js';
import { shrinkImage, shrinkForUpload, putPhoto, putHomeworkPhoto, photoQuality, photoSrc, MAX_PHOTOS } from './shared/image.js';
import { api, setToken, getToken, fullUrl, isDemo, startDemo, resetDemo, hasServer } from './api.js';

const T = S.student;
const $app = document.getElementById('app');
document.title = APP_TITLE;
wireLangSwitch();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s, r = document) => r.querySelector(s);
const m = /^(.*?)\s*\((.*?)\)$/.exec(APP_TITLE);
const brand = `<div class="brand">${esc(m ? m[1] : APP_TITLE)}${m ? `<small>${esc(m[2])}</small>` : ''}</div>`;
const md = (s) => {
  const [y, mo, d] = s.split('-').map(Number);
  const dt = new Date(y, mo - 1, d);
  return S.fmt.dateShort(mo, d, S.fmt.days[dt.getDay()]);
};
let HOME = null;

function bar(unread = 0) {
  return `<header class="top">${brand}<button class="bell" id="bell" aria-label="${esc(T.notif)}">${esc(T.notif)}${unread ? ` <span class="num">${unread}</span>` : ''}</button></header>`;
}
function wireBar() {
  $('#bell').onclick = () => go('#/notifications');
}

// ---------------- 코드로 시작 ----------------
function join() {
  const D = S.demo;
  $app.innerHTML = `<main><div class="langrow">${langSwitchHtml()}</div><div class="jtop">${brand}<button class="link" type="button" data-demo>${esc(D.studentTry)}</button></div>
    ${hasServer() ? '' : `<div class="notice nosrv" role="status"><p>${esc(D.studentNoServer)}</p><button class="btn dark" type="button" data-demo>${esc(D.studentTry)}</button></div>`}
    <h1>${esc(T.title)}</h1>
    <form id="f" novalidate>
      <label class="field code"><span>${esc(T.code)}</span><input name="code" maxlength="12" autocomplete="one-time-code" required></label>
      <label class="field"><span>${esc(T.name)}</span><input name="display_name" maxlength="30"></label>
      <label class="field"><span>${esc(T.birthYear)}</span><input name="birth_year" inputmode="numeric" maxlength="4"></label>
      <p class="err" id="err"></p>
      <button class="btn dark" style="width:100%">${esc(T.start)}</button>
    </form></main>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    const body = { code: b.code, display_name: b.display_name || undefined, birth_year: b.birth_year ? Number(b.birth_year) : undefined, device: 'Android' };
    const r = await api('/student/join', { method: 'POST', body });
    if (!r.ok && r.code === 'network') {
      $('#err').innerHTML = `${esc(r.noServer ? D.noServer : D.cantReach)} <button type="button" class="btn small" data-demo>${esc(D.studentTry)}</button>`;
      return wireDemo();
    }
    if (!r.ok) return ($('#err').textContent = S.errors[r.code] || S.errors.network);
    setToken(r.data.token);
    go('#/');
  };
  wireDemo();
}
function wireDemo() {
  for (const b of $app.querySelectorAll('[data-demo]'))
    b.onclick = () => {
      startDemo();
      HOME = null;
      go('#/');
    };
}

// ---------------- 시연 모드 띠 · 시연 알림 ----------------
function paintDemoBar() {
  let bar = document.getElementById('demoBar');
  if (!isDemo()) return bar?.remove();
  if (bar) return;
  bar = document.createElement('div');
  bar.id = 'demoBar';
  bar.className = 'demobar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>${esc(S.demo.bar)}</span><span class="grow"></span><button type="button" class="link" id="demoReset">${esc(S.demo.reset)}</button><button type="button" class="btn small" id="demoEnd">${esc(S.demo.end)}</button>`;
  document.body.insertBefore(bar, $app);
  bar.querySelector('#demoReset').onclick = () => {
    if (!confirm(S.demo.resetAsk)) return;
    resetDemo();
    HOME = null;
    go('#/');
  };
  bar.querySelector('#demoEnd').onclick = () => {
    setToken(null);
    HOME = null;
    go('#/');
  };
}
// 시연: 몇 초 뒤 선생님 피드백·힌트가 '도착'하면 보던 화면을 새로 그리고 위에 알림
window.addEventListener('rr-demo-change', async (e) => {
  HOME = null;
  const typing = document.activeElement && ['TEXTAREA', 'INPUT'].includes(document.activeElement.tagName) && document.activeElement.value;
  if (!typing) await route();
  const msg = e.detail?.message;
  const main = $app.querySelector('main');
  if (msg && main) {
    const p = document.createElement('p');
    p.className = 'notice arrived';
    p.setAttribute('role', 'status');
    p.textContent = msg;
    main.prepend(p);
  }
  const b = $('#bell');
  if (b && typing) b.innerHTML = `${esc(T.notif)} <span class="num">1</span>`;
});

async function loadHome() {
  const r = await api('/student/home');
  if (!r.ok && r.code === 'consent_required') {
    $app.innerHTML = `<main>${brand}<p class="notice">${esc(T.consentWait)}</p></main>`;
    return null;
  }
  if (!r.ok) {
    if (r.status === 401) {
      setToken(null);
      join();
    } else $app.innerHTML = `<main>${brand}<p class="notice">${esc(S.errors[r.code] || S.errors.network)}</p></main>`;
    return null;
  }
  HOME = r.data;
  return HOME;
}

const stateOf = (h) => (!h.submission ? 'none' : h.submission.state === 'returned' ? 'returned' : 'checking');

// ---------------- 오늘 할 일 ----------------
async function home() {
  const d = await loadHome();
  if (!d) return;
  const row = (h) => {
    const st = stateOf(h);
    const label = st === 'none' ? T.stNone : st === 'checking' ? T.stChecking : `${T.stReturned}${h.submission.score != null && h.submission.total ? ' · ' + T.score(h.submission.score, h.submission.total) : ''}`;
    return `<a class="todo s-${st}" href="#/hw/${esc(h.id)}"><span><b>${esc(h.title)}</b><small>${esc(h.class_name)}${h.due_date ? ' · ' + esc(T.due(md(h.due_date))) : ''}</small></span><span class="st">${esc(label)}</span></a>`;
  };
  $app.innerHTML = `${bar(d.unread)}<main><p class="muted">${esc(T.hi(d.student.display_name))}</p><h1>${esc(T.home)}</h1>
    <div class="list">${d.todo.length ? d.todo.map(row).join('') : `<div class="muted">${esc(T.empty)}</div>`}</div>
    <p class="foot"><a class="link" href="#/ask">${esc(T.myQuestions)}</a> · <button class="link muted" id="leave">${esc(T.leave)}</button></p><p class="foot">${langSwitchHtml()}</p></main>`;
  wireBar();
  $('#leave').onclick = () => {
    if (confirm(T.leaveAsk)) {
      setToken(null);
      go('#/');
    }
  };
  pollNotifications(d.unread);
}

// ---------------- 숙제 하나: 내기 · 피드백 · 질문 ----------------
async function homework(id) {
  const d = HOME || (await loadHome());
  if (!d) return;
  const h = d.todo.find((x) => x.id === id);
  if (!h) return go('#/');
  const st = stateOf(h);
  const sub = h.submission;
  $app.innerHTML = `${bar(d.unread)}<main><a class="link muted" href="#/">${esc(T.back)}</a>
    <h1 class="hwtitle">${esc(h.title)}</h1><p class="muted">${esc(h.class_name)}${h.due_date ? ' · ' + esc(T.due(md(h.due_date))) : ''}</p>
    ${st === 'returned' ? `<section class="fbbox"><h2>${esc(T.feedback)}${sub.score != null && sub.total ? ` <span class="num big">${esc(T.score(sub.score, sub.total))}</span>` : ''}</h2>${sub.wrong.length ? `<p class="acc">${esc(T.wrong(sub.wrong))}</p>` : ''}<p class="fbtext">${esc(sub.feedback || '')}</p></section>` : ''}
    ${st === 'checking' ? `<p class="notice">${esc(T.checking)}</p>` : ''}
    ${sub ? `<section><h2>${esc(T.myPhotos)}</h2><div class="thumbs" id="mine"></div></section>` : ''}
    <section><h2>${esc(sub ? T.resubmit : T.submitTitle)}</h2><p class="muted">${esc(T.submitHint)}</p>
      <p class="shot" id="shotTip"><b>${esc(T.shotTip)}</b> ${esc(T.shotTipBody)}</p>
      <div id="dz"></div>
      <label class="btn cam">${esc(T.camera)}<input type="file" accept="image/*" capture="environment" id="cam" hidden></label>
      <div class="thumbs" id="pre"></div>
      <div id="qwarn"></div>
      <p class="err" id="say" aria-live="polite"></p>
      <button class="btn dark wide" id="send" disabled>${esc(T.submit)}</button></section>
    <section><h2>${esc(T.ask)}</h2><p class="muted">${esc(T.askHint)}</p>
      <textarea id="qtext" rows="3" maxlength="500" placeholder="${esc(T.askPh)}" aria-label="${esc(T.ask)}"></textarea>
      <div id="qdz"></div><p class="muted small" id="qsay" aria-live="polite"></p>
      <button class="btn" id="qsend">${esc(T.askSend)}</button></section></main>`;
  wireBar();
  if (sub) loadMine(sub.id);
  // 사진 고르기: 끌어 놓기 + 고르기 + 붙여 넣기 + 사진 찍기
  const picked = [];
  const paint = () => {
    $('#pre').innerHTML = picked.map((p, i) => `<figure><img alt="" src="${esc(p.url)}"><button class="link" data-rm="${i}">${esc(T.remove)}</button></figure>`).join('');
    $('#send').disabled = !picked.length;
    paintWarn();
  };
  // 어둡거나 흐린 사진: 막지 않고 다시 찍을지만 물음
  const paintWarn = () => {
    const dark = [];
    const blur = [];
    picked.forEach((p, i) => {
      if (p.q?.dark) dark.push(i + 1);
      if (p.q?.blurry) blur.push(i + 1);
    });
    const all = [...new Set([...dark, ...blur])].sort((a, b) => a - b);
    const box = $('#qwarn');
    if (!all.length) return (box.innerHTML = '');
    const w = dark.length && blur.length ? T.warnBoth : dark.length ? T.warnDark : T.warnBlur;
    box.innerHTML = `<div class="qwarn" role="alert"><b>${esc(T.warnWhich(all))} ${esc(w)}</b> — ${esc(T.warnAsk)}
      <div class="qrow"><button type="button" class="btn small" id="retake">${esc(T.retake)}</button><button type="button" class="btn small" id="sendAny">${esc(T.sendAnyway)}</button></div></div>`;
    $('#retake').onclick = () => {
      for (let i = picked.length - 1; i >= 0; i--) if (picked[i].q?.dark || picked[i].q?.blurry) picked.splice(i, 1);
      paint();
      $('#cam').click();
    };
    $('#sendAny').onclick = () => $('#send').click();
  };
  const add = (files) => {
    for (const f of files) {
      if (picked.length >= MAX_PHOTOS) {
        $('#say').textContent = T.tooMany;
        break;
      }
      const p = { file: f, url: URL.createObjectURL(f), q: null };
      picked.push(p);
      photoQuality(f).then((q) => {
        p.q = q;
        if (picked.includes(p)) paintWarn();
      });
    }
    paint();
  };
  dropzone($('#dz'), add, T.dropLabel, T.pick, true);
  $('#cam').onchange = (e) => {
    add([...e.target.files]);
    e.target.value = '';
  };
  $('#pre').onclick = (e) => {
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    picked.splice(Number(b.dataset.rm), 1);
    paint();
  };
  $('#send').onclick = async () => {
    $('#send').disabled = true;
    const keys = [];
    const parts = [];
    for (const [i, p] of picked.entries()) {
      $('#say').textContent = T.uploading(i + 1, picked.length);
      const up = await uploadHw(id, p.file);
      if (!up) {
        $('#say').textContent = S.errors.network;
        $('#send').disabled = false;
        return;
      }
      keys.push(up.key);
      for (const x of up.parts) parts.push({ of: up.key, ...x });
    }
    const r = await api(`/student/homework/${id}/submit`, { method: 'POST', body: { keys, ...(parts.length ? { parts } : {}) } });
    if (!r.ok) {
      $('#say').textContent = S.errors[r.code] || S.errors.network;
      $('#send').disabled = false;
      return;
    }
    HOME = null;
    await loadHome();
    homework(id);
    $('#say').textContent = T.submitted;
  };
  // 질문
  let qfile = null;
  dropzone($('#qdz'), (fs) => {
    qfile = fs[0];
    $('#qsay').textContent = qfile.name || T.askPhoto;
  }, T.askPhoto, T.pick, false);
  $('#qsend').onclick = async () => {
    const text = $('#qtext').value.trim();
    if (!text) return;
    let key;
    if (qfile) key = await upload(id, qfile);
    const r = await api('/student/questions', { method: 'POST', body: { homework_id: id, text, key } });
    if (!r.ok) return ($('#qsay').textContent = S.errors[r.code] || S.errors.network);
    $('#qtext').value = '';
    qfile = null;
    $('#qsay').textContent = T.askSent;
  };
}

/** 숙제 사진: 긴 변 3000px(서버 한도 안으로 압축) + 채점용 조각 2~3개 */
async function uploadHw(homeworkId, file) {
  const blob = await shrinkForUpload(file);
  return putHomeworkPhoto(
    blob,
    async (type, size) => {
      const u = await api(`/student/homework/${homeworkId}/upload-url`, { method: 'POST', body: { content_type: type, size } });
      return u.ok ? u.data : null;
    },
    fullUrl,
  );
}

async function upload(homeworkId, file) {
  const blob = await shrinkImage(file);
  return putPhoto(
    blob,
    async (type, size) => {
      const u = await api(`/student/homework/${homeworkId}/upload-url`, { method: 'POST', body: { content_type: type, size } });
      return u.ok ? u.data : null;
    },
    fullUrl,
  );
}

async function loadMine(subId) {
  const r = await api(`/student/submissions/${subId}`);
  const el = $('#mine');
  if (!r.ok || !el) return;
  const srcs = await Promise.all(r.data.submission.photos.map((p) => photoSrc(fullUrl(p.url))));
  el.innerHTML = srcs.map((s) => `<figure><img alt="" src="${esc(s)}"></figure>`).join('');
}

/** 끌어 놓기 + [사진 고르기] + 붙여 넣기 */
function dropzone(el, onFiles, label, pick, multiple) {
  el.className = 'dz';
  el.tabIndex = 0;
  el.innerHTML = `<span>${esc(label)}</span><button type="button" class="btn small">${esc(pick)}</button><input type="file" accept="image/*" ${multiple ? 'multiple' : ''} hidden>`;
  const inp = $('input', el);
  const give = (list) => {
    const fs = [...list].filter((f) => f.type.startsWith('image/'));
    if (fs.length) onFiles(multiple ? fs : fs.slice(0, 1));
  };
  $('button', el).onclick = () => inp.click();
  inp.onchange = () => {
    give(inp.files);
    inp.value = '';
  };
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.classList.add('over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    give(e.dataTransfer?.files || []);
  });
  el.addEventListener('paste', (e) => {
    const fs = [...(e.clipboardData?.items || [])].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter(Boolean);
    if (fs.length) {
      e.preventDefault();
      give(fs);
    }
  });
}

// ---------------- 내 질문 ----------------
async function questions() {
  const d = HOME || (await loadHome());
  if (!d) return;
  const r = await api('/student/questions');
  const list = r.ok ? r.data.questions : [];
  $app.innerHTML = `${bar(d.unread)}<main><a class="link muted" href="#/">${esc(T.back)}</a><h1>${esc(T.myQuestions)}</h1>
    <div class="list">${list.length ? list.map((q) => `<div class="qa"><small class="muted">${esc(q.homework_title || '')}</small><p>${esc(q.text)}</p><p class="${q.hint ? 'hint' : 'muted'}">${q.hint ? `<b>${esc(T.hint)}</b> ${esc(q.hint)}` : esc(T.waitHint)}</p></div>`).join('') : `<div class="muted">${esc(T.noQuestions)}</div>`}</div></main>`;
  wireBar();
}

// ---------------- 알림 ----------------
async function notifications() {
  const r = await api('/notifications');
  const list = r.ok ? r.data.notifications : [];
  $app.innerHTML = `${bar(0)}<main><a class="link muted" href="#/">${esc(T.back)}</a><h1>${esc(T.notif)}</h1>
    <div class="list">${list.length ? list.map((n) => `<button class="nitem${n.read_at ? '' : ' unread'}" data-nid="${esc(n.id)}" data-view="${esc(n.view)}" data-target="${esc(n.target || '')}">${esc(n.body)}</button>`).join('') : `<div class="muted">${esc(T.notifEmpty)}</div>`}</div></main>`;
  wireBar();
  $app.onclick = async (e) => {
    const b = e.target.closest('[data-nid]');
    if (!b) return;
    $app.onclick = null;
    await api('/notifications/read', { method: 'POST', body: { ids: [b.dataset.nid] } });
    HOME = null;
    openTarget(b.dataset.view, b.dataset.target);
  };
}

/** 알림을 누르면 그 화면으로: sub(피드백) · hw(숙제) · ask(질문 힌트) */
async function openTarget(view, target) {
  const t = String(target || '').replace(/[^A-Za-z0-9-]/g, '');
  if (view === 'sub' && t) {
    const r = await api(`/student/submissions/${t}`);
    return go(r.ok ? `#/hw/${r.data.submission.homework_id}` : '#/');
  }
  if (view === 'hw' && t) return go(`#/hw/${t}`);
  if (view === 'ask') return go('#/ask');
  go('#/');
}

// 앱이 켜져 있는 동안 1분마다 새 알림 확인 → 휴대폰 알림(앱 기능이 있을 때만)으로도 띄움
let pollT = 0;
function pollNotifications() {
  clearInterval(pollT);
  pollT = setInterval(async () => {
    const r = await api('/notifications');
    if (!r.ok) return;
    const last = localStorage.getItem('rr.lastNotif') || '';
    const fresh = r.data.notifications.filter((n) => !n.read_at && n.id !== last && n.created_at > Number(localStorage.getItem('rr.lastNotifAt') || 0));
    if (!fresh.length) return;
    localStorage.setItem('rr.lastNotif', fresh[0].id);
    localStorage.setItem('rr.lastNotifAt', String(fresh[0].created_at));
    const LN = window.Capacitor?.Plugins?.LocalNotifications;
    if (LN)
      try {
        await LN.schedule({ notifications: fresh.slice(0, 3).map((n, i) => ({ id: Date.now() % 100000 + i, title: APP_TITLE, body: n.body, extra: { view: n.view, target: n.target } })) });
      } catch {
        /* 알림 권한 없음 */
      }
    const b = $('#bell');
    if (b) b.innerHTML = `${esc(T.notif)} <span class="num">${r.data.unread}</span>`;
  }, 60000);
}
try {
  window.Capacitor?.Plugins?.LocalNotifications?.addListener('localNotificationActionPerformed', (e) => openTarget(e?.notification?.extra?.view, e?.notification?.extra?.target));
} catch {
  /* 알림 기능 없음 */
}

// ---------------- 길 찾기 ----------------
function go(h) {
  if (location.hash === h) route();
  else location.hash = h;
}
function route() {
  paintDemoBar();
  window.scrollTo(0, 0);
  $app.onclick = null;
  if (!getToken()) return join();
  const [, v, a] = (location.hash || '#/').split('/');
  if (v === 'hw' && a) return homework(a);
  if (v === 'sub' && a) return openTarget('sub', a);
  if (v === 'ask') return questions();
  if (v === 'notifications') return notifications();
  return home();
}
window.addEventListener('hashchange', route);
route();
