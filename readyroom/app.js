// 강사 앱: 첫 실행·가입/로그인 → 시작 화면 → 홈(시안 2) · 수업 모드(시안 3) · 숙제 모드(시안 4) · 반/시간표 · 수업 준비 · 지난 기록
// 화면 글은 shared/i18n(한국어 strings.ko · 영어 strings.en)에서만 가져옵니다. 생성(자료 만들기 등)은 api.js 의 gen.request 로만.
import { S, APP_TITLE, langSwitchHtml, wireLangSwitch } from './shared/i18n.js';
import { api, send, setToken, getToken, flush, pending, onPending, isDemo, startDemo, resetDemo, hasServer } from './api.js';
import { LEGAL_LINKS } from './legal.js';
import { esc, $, $$, fDate, hm, ymd, toast, modal, ask, icon, isNative } from './ui.js';
import { lessonList, lessonScreen } from './lesson.js';
import { classesView, timetableView, prepView, historyView } from './manage.js';
import { homeworkView } from './homework.js';
import { booksView } from './books.js';
import { makeView } from './make.js';
import { settingsView } from './settings.js';

const $app = document.getElementById('app');
document.title = APP_TITLE;
wireLangSwitch();
const [name, tentative] = (() => {
  const m = /^(.*?)\s*\((.*?)\)$/.exec(APP_TITLE);
  return m ? [m[1], m[2]] : [APP_TITLE, ''];
})();
const brandHtml = () => `<div class="brand">${esc(name)}${tentative ? `<small>${esc(tentative)}</small>` : ''}</div>`;
let role = 'teacher';
export let ME = null;

// ---------------- 첫 실행·가입 ----------------
function welcome() {
  const W = S.welcome;
  const rows = ['teacher', 'director', 'student', 'parent']
    .map((r) => {
      const x = W.roles[r];
      const disabled = r === 'parent';
      return `<button class="choice" data-role="${r}" aria-pressed="${r === role}" ${disabled ? 'disabled' : ''}>
        <span><b>${esc(x.title)}</b><span class="d">${esc(x.desc)}</span></span><span class="t">${esc(r === role ? W.roles.teacher.tag : x.tag)}</span></button>`;
    })
    .join('');
  $app.innerHTML = `<main class="welcome">
    <div class="langrow">${langSwitchHtml()}</div>
    <div class="topbar">${brandHtml()}<button class="link" id="demo">${esc(S.common.demo)}</button></div>
    <h1 class="hero">${esc(W.headline1)}<br><em>${esc(W.headlineAccent)}</em>${esc(W.headline2)}</h1>
    <p class="sub">${esc(W.sub)}</p>
    ${hasServer() ? '' : noServerBox()}
    <p class="label">${esc(W.who)}</p>
    <div class="roles">${rows}</div>
    <div class="stack">
      <button class="btn dark" id="google">${esc(W.google)}</button>
      <button class="btn" id="email">${esc(W.email)}</button>
    </div>
    <p class="foot">${esc(W.haveAccount)} · <button class="link" id="login">${esc(W.login)}</button></p>
    ${LEGAL_LINKS.length ? `<p class="foot muted">${LEGAL_LINKS.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join(' · ')}</p>` : ''}
    <p class="err" id="err"></p>
  </main>`;
  $$('.choice', $app).forEach((b) =>
    b.addEventListener('click', () => {
      role = b.dataset.role;
      if (role === 'student') return go('#/student');
      welcome();
    }),
  );
  $('#email').onclick = () => go('#/signup');
  $('#login').onclick = () => go('#/login');
  $('#google').onclick = () => ($('#err').textContent = hasServer() ? S.auth.googleNotReady : S.demo.noServer);
  wireDemoButtons();
}

/** 서버가 아직 없을 때(빌드에 서버 주소 없음): 가입·로그인 대신 시연 모드로 안내 */
const noServerBox = () => `<div class="notice nosrv" role="status"><b>${esc(S.demo.noServer)}</b><p>${esc(S.demo.noServerSub)}</p><button class="btn dark" data-demo>${esc(S.demo.tryDemo)}</button></div>`;
function wireDemoButtons() {
  $$('#demo, [data-demo]', $app).forEach((b) =>
    (b.onclick = () => {
      startDemo();
      ME = null;
      go('#/start');
    }),
  );
}

function form(kind) {
  const A = S.auth;
  const signup = kind === 'signup';
  $app.innerHTML = `<main class="form">
    <div class="langrow">${langSwitchHtml()}</div>
    ${brandHtml()}
    <button class="link" id="back">${esc(A.back)}</button>
    <h1>${esc(signup ? A.signupTitle : A.loginTitle)}</h1>
    ${hasServer() ? '' : noServerBox()}
    <form id="f" novalidate>
      ${signup ? `<label class="field"><span>${esc(A.name)}</span><input name="display_name" autocomplete="name" required maxlength="40"></label>` : ''}
      ${signup && role === 'director' ? `<label class="field"><span>${esc(A.academy)}</span><input name="academy_name" required maxlength="60"></label>` : ''}
      <label class="field"><span>${esc(A.email)}</span><input name="email" type="email" autocomplete="email" required></label>
      <label class="field"><span>${esc(A.password)}</span><input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required minlength="${signup ? 8 : 1}"></label>
      <p class="err" id="err"></p>
      <button class="btn dark" style="width:100%">${esc(signup ? A.submitSignup : A.submitLogin)}</button>
    </form>
  </main>`;
  $('#back').onclick = () => go('#/');
  wireDemoButtons();
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    body.device = navigator.userAgent.includes('Electron') ? 'Windows' : 'Android';
    if (signup) body.role = role === 'director' ? 'director' : 'teacher';
    const r = await api(signup ? '/auth/signup' : '/auth/login', { method: 'POST', body });
    if (!r.ok && r.code === 'network') {
      // 서버에 닿지 않음: 알 수 없는 오류 대신 쉬운 말 + 시연 모드 버튼
      $('#err').innerHTML = `${esc(r.noServer ? S.demo.noServer : S.demo.cantReach)} <button type="button" class="btn small" data-demo>${esc(S.demo.tryDemo)}</button>`;
      return wireDemoButtons();
    }
    if (!r.ok) return ($('#err').textContent = S.errors[r.code] || S.errors.network);
    setToken(r.data.token);
    ME = null;
    go('#/start');
  };
}

// ---------------- 로그인한 뒤 공통 틀 ----------------
const NAV = (n) => [
  ['top', 'home', n.home],
  ['top', 'lesson', n.lesson],
  ['top', 'homework', n.homework],
  ['grp', '', n.groupClass],
  ['s2', 'classes', n.classes],
  ['s2', 'timetable', n.timetable],
  ['grp', '', n.groupPrep],
  ['s2', 'prep', n.prep],
  ['s2', 'history', n.history],
  ['s2', 'books', n.books],
  ['s2', 'make', n.make],
  ['s2', 'exam', n.exam],
  ['grp', '', n.groupReport],
  ['s2', 'stats', n.stats],
  ['s2', 'briefing', n.briefing],
  ['grp', '', n.groupSettings],
  ['s2', 'plan', n.plan],
  ['s2', 'settings', n.settings],
];
export const VIEW_NAMES = Object.fromEntries(NAV(S.shell.nav).filter((x) => x[1]).map((x) => [x[1], x[2]]));

async function loadMe() {
  if (ME) return ME;
  const r = await api('/me', { cache: true });
  if (!r.ok) {
    if (r.status === 401) {
      setToken(null);
      go('#/');
    }
    return null;
  }
  ME = r.data;
  return ME;
}

/** 시작 화면 프로필: [OOO 학원] / [OOO 선생님] — 학원 공간이 아니면 '소속 학원이 없습니다.' */
export function profileLines(me) {
  const n = (me?.user?.display_name || '').trim();
  const ws = me?.workspace;
  const acad = ws && ws.kind === 'academy' ? S.start.academyName(ws.name.trim()) : S.start.noAcademy;
  return [acad, n ? `${n} ${S.start.teacherSuffix}`.trim() : S.start.teacherSuffix];
}

let hwBadge = 0;
/** 왼쪽 묶음 메뉴 + 본문. 본문 html은 render(main)로 채움 */
let shellSeq = 0;
export async function shell(view, render) {
  const seq = ++shellSeq;
  const me = await loadMe();
  if (!me || seq !== shellSeq) return; // 그사이 다른 화면을 열었으면 늦게 온 이 화면은 그리지 않음
  const H = S.shell;
  const nav = NAV(H.nav)
    .map(([k, id, label]) =>
      k === 'grp'
        ? `<li class="grp">${esc(label)}</li>`
        : `<li><a href="#/${id}" class="${k}" ${id === view ? 'aria-current="page"' : ''} data-id="${id}">${esc(label)}${id === 'homework' && hwBadge ? `<span class="cnt num">${hwBadge}</span>` : ''}</a></li>`,
    )
    .join('');
  const [l1, l2] = profileLines(me);
  $app.innerHTML = `<div class="shell">
    <aside class="side" id="side">${brandHtml()}<button class="sbell" id="bell2">${icon('bell', 18)}<span>${esc(S.notif.title)}</span><span class="num bellN" hidden></span></button><ul class="nav">${nav}</ul>
      <div class="who"><span>${esc(l1)}</span><br><span>${esc(l2)}</span><br>${esc(H.planName[me.plan] || '')}<br><button class="link" id="logout">${esc(H.logout)}</button><br>${langSwitchHtml()}</div>
    </aside>
    <div class="scrim" id="scrim" hidden></div>
    <div class="mainwrap">
      <div class="mbar"><button class="iconbtn" id="navOpen" aria-label="${esc(H.menu)}" aria-expanded="false">${icon('menu')}</button>${brandHtml()}<span class="grow"></span>
        <button class="iconbtn bell" id="bell" aria-label="${esc(S.notif.title)}">${icon('bell')}<span class="num bellN" id="bellN" hidden></span></button></div>
      <div class="offline" id="offline" hidden></div>
      <main class="main" id="main"></main>
    </div></div>`;
  $('#logout').onclick = async () => {
    await api('/auth/logout', { method: 'POST', body: {} });
    setToken(null);
    ME = null;
    go('#/');
  };
  const side = $('#side');
  const openNav = (on) => {
    document.body.classList.toggle('navOpen', on);
    $('#scrim').hidden = !on;
    $('#navOpen').setAttribute('aria-expanded', String(on));
  };
  $('#navOpen').onclick = () => openNav(!document.body.classList.contains('navOpen'));
  $('#scrim').onclick = () => openNav(false);
  side.addEventListener('click', (e) => e.target.closest('a') && openNav(false));
  $('#bell').onclick = () => openNotifications();
  $('#bell2').onclick = () => openNotifications();
  paintOffline(pending());
  refreshBell();
  await render($('#main'), me);
}

function paintOffline(n) {
  const el = document.getElementById('offline');
  if (!el) return;
  el.hidden = !n && navigator.onLine;
  el.textContent = n ? S.offline.queued(n) : S.offline.noNet;
}
onPending(paintOffline);
window.addEventListener('offline', () => paintOffline(pending()));
window.addEventListener('online', () => paintOffline(pending()));

async function refreshBell() {
  const r = await api('/notifications');
  if (!r.ok) return;
  const n = r.data.unread;
  for (const el of document.querySelectorAll('.bellN')) {
    el.hidden = !n;
    el.textContent = n > 99 ? '99+' : String(n);
  }
}

/** 알림함: 누르면 읽음 표시 후 그 화면으로 바로 */
async function openNotifications() {
  const r = await api('/notifications');
  const list = r.ok ? r.data.notifications : [];
  const m = modal(
    `<header class="mh"><h3>${esc(S.notif.title)}</h3><button class="link" id="nAll">${esc(S.notif.readAll)}</button><button class="btn small" data-close>${esc(S.common.close)}</button></header>
    ${list.length ? `<ul class="nlist">${list.map((n) => `<li><button class="nitem${n.read_at ? '' : ' unread'}" data-nid="${esc(n.id)}" data-view="${esc(n.view)}" data-target="${esc(n.target || '')}"><span>${esc(n.body)}</span><small class="muted num">${esc(new Date(n.created_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</small></button></li>`).join('')}</ul>` : `<p class="empty">${esc(S.notif.empty)}</p>`}`,
    { label: S.notif.title },
  );
  m.el.querySelector('#nAll').onclick = async () => {
    await api('/notifications/read', { method: 'POST', body: { all: true } });
    m.close();
    refreshBell();
  };
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-nid]');
    if (!b) return;
    await api('/notifications/read', { method: 'POST', body: { ids: [b.dataset.nid] } });
    m.close();
    openTarget(b.dataset.view, b.dataset.target);
  });
}

/** 알림(앱 안·휴대폰 알림)을 눌렀을 때 그 화면으로 */
export function openTarget(view, target) {
  const v = String(view || 'home').replace(/[^a-z]/g, '');
  const t = String(target || '').replace(/[^A-Za-z0-9-]/g, '');
  go(t ? `#/${v}/${t}` : `#/${v}`);
}
try {
  window.Capacitor?.Plugins?.LocalNotifications?.addListener('localNotificationActionPerformed', (e) => openTarget(e?.notification?.extra?.view, e?.notification?.extra?.target));
} catch {
  /* 알림 기능이 없는 환경 */
}

// ---------------- 시작 화면 ----------------
async function startView() {
  const me = await loadMe();
  if (!me) return;
  const [l1, l2] = profileLines(me);
  const t = await api(`/today?date=${ymd()}`, { cache: true });
  const d = t.ok ? t.data : null;
  const first = d?.briefing?.[0];
  $app.innerHTML = `<main class="start">
    <div class="topbar">${brandHtml()}<div class="prof"><b>${esc(l1)}</b><span>${esc(l2)}</span>${langSwitchHtml()}</div></div>
    <p class="sdate">${esc(fDate(ymd()))}</p>
    <p class="sline">${d ? esc(d.classes.length ? S.start.today(d.classes.length, d.counts.materials_ready) : S.start.noLesson) : esc(S.common.offline)}</p>
    <div class="sbig">
      <a class="sb lesson" href="#/lesson"><small>${esc(S.start.lessonCap)}</small><b>${esc(S.shell.lessonMode)}</b></a>
      <a class="sb hw" href="#/homework"><small>${esc(S.start.hwCap)}</small><b>${esc(S.shell.homeworkMode)}</b></a>
    </div>
    ${first ? `<p class="sbrief"><span class="small-cap">${esc(S.shell.todayBriefing)}</span> ${first.strong ? `<b>${esc(first.strong)}</b> ` : ''}${esc(first.text)}</p>` : ''}
    <p class="foot"><a class="link" href="#/home">${esc(S.start.toHome)}</a></p>
  </main>`;
}

// ---------------- 홈(시안 2) ----------------
const FAV_DEF = ['lesson', 'homework', 'prep', 'classes', 'timetable', 'history'];
const FAV_POOL = ['start', 'lesson', 'homework', 'classes', 'timetable', 'prep', 'history', 'books', 'make', 'exam', 'stats', 'briefing', 'plan', 'settings'];
async function favList() {
  const r = await api('/prefs', { cache: true });
  const L = r.ok && Array.isArray(r.data.prefs.home_fav) ? r.data.prefs.home_fav : FAV_DEF;
  return L.filter((v) => FAV_POOL.includes(v)).slice(0, 8);
}

async function homeView() {
  await shell('home', async (main) => {
    const r = await api(`/today?date=${ymd()}`, { cache: true });
    if (!r.ok) {
      main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`;
      return;
    }
    const d = r.data;
    hwBadge = d.homework.needs_check; // 왼쪽 메뉴 숫자 = 선생님이 지금 확인할 것
    const H = S.home;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const next = d.classes.find((c) => !c.lesson?.ended_at && c.end_min > nowMin) || null;
    const ready = d.counts.materials_ready;
    const making = d.classes.reduce((n, c) => n + c.materials.filter((m) => m.status === 'requested').length, 0);
    const summary = d.classes.length ? H.summary(d.classes.length, ready, making) : d.class_count ? H.noLessonToday : S.shell.noClassYet;
    const until = next && next.start_min > nowMin ? H.untilNext(next.start_min - nowMin) : next ? H.inProgress : '&nbsp;';
    const nextLine = next ? `<p class="nl"><b class="num">${esc(hm(next.start_min))}</b> ${esc(next.name)}</p><p class="nd">${esc(H.nextDetail(next.students, next.prev?.next_plan, next.materials.filter((m) => m.status === 'ready').length))}</p>` : `<p class="nd">${esc(d.classes.length ? H.allDone : summary)}</p>`;
    const rows = d.classes
      .map((c) => {
        const ready = c.materials.filter((m) => m.status === 'ready').length;
        const req = c.materials.filter((m) => m.status === 'requested').length;
        const mat = ready ? `<span class="ok">${esc(H.ready(ready))}</span>` : req ? `<span class="acc">${esc(H.making)}</span>` : '—';
        const pa = c.prev_attendance;
        const att = !pa ? '—' : pa.absent ? H.absentN(pa.absent) : pa.late ? H.lateN(pa.late) : H.allPresent;
        return `<tr class="${c === next ? 'cur' : ''}"><td class="num">${esc(hm(c.start_min))}</td><td><b><a href="#/lesson/${esc(c.id)}/${esc(d.date)}">${esc(c.name)}</a></b></td><td>${esc(c.prev?.next_plan || '—')}</td><td>${mat}</td><td>${esc(att)}</td></tr>`;
      })
      .join('');
    // 위 숙제 칸과 겹치는 줄(확인 필요 숙제 수)은 브리핑에서 뺌
    d.briefing = d.briefing.filter((b) => b.key !== 'hwcheck');
    const brief = d.briefing.length ? `<ul class="brief">${d.briefing.slice(0, 4).map(briefLi).join('')}</ul>` : `<div class="empty">${esc(S.shell.noBriefing)}</div>`;
    main.innerHTML = `<div class="crumb">${esc(S.shell.nav.home)}</div>
      <div class="headrow"><div><div class="date">${esc(fDate(d.date))}</div><p class="summary">${esc(summary)}</p></div>
        ${d.briefing.length ? `<button class="btn" id="briefAll">${esc(H.briefAll)}</button>` : ''}</div>
      <section class="modes">
        <div class="mode-lesson"><span class="small-cap">${until}</span><h2>${esc(S.shell.lessonMode)}</h2>${nextLine}
          <div class="mact">${next ? `<a class="btn" href="#/lesson/${esc(next.id)}/${esc(d.date)}" id="startLesson">${esc(S.shell.startLesson)}</a><span class="hint">${esc(S.shell.startHint)}</span>` : d.class_count ? `<a class="btn" href="#/lesson">${esc(H.openLessonMode)}</a>` : `<a class="btn" href="#/classes">${esc(H.makeFirstClass)}</a>`}</div></div>
        <div class="mode-hw"><span class="small-cap">${esc(H.hwCap)}</span><h2>${esc(S.shell.homeworkMode)}</h2>
          <p class="big${d.homework.needs_check ? ' acc' : ''}"><b class="num">${d.homework.needs_check}</b><span>${esc(H.hwToCheck)}</span></p>
          <dl class="hwnums"><div><dt>${esc(H.autoDone)}</dt><dd class="num">${d.homework.graded}</dd></div></dl>
          <a class="btn" href="#/homework" id="checkHw">${esc(S.shell.checkHomework)}</a></div>
      </section>
      <section class="below">
        <div><div class="h3row"><h3>${esc(S.shell.todayLessons)}</h3><a class="link muted" href="#/timetable">${esc(H.toTimetable)}</a></div>
          ${d.classes.length ? `<table class="tbl"><thead><tr><th>${esc(H.colTime)}</th><th>${esc(H.colClass)}</th><th>${esc(H.colPlan)}</th><th>${esc(H.colMat)}</th><th>${esc(H.colAtt)}</th></tr></thead><tbody>${rows}</tbody></table>`
          : `<div class="empty">${esc(d.class_count ? H.noLessonToday : S.shell.noClassYet)} <a class="btn small" href="#/${d.class_count ? 'timetable' : 'classes'}">${esc(d.class_count ? H.toTimetable : H.makeFirstClass)}</a></div>`}</div>
        <div><h3>${esc(S.shell.todayBriefing)}</h3>${brief}</div>
      </section>
      <section class="fav" id="fav"></section>`;
    const ba = $('#briefAll');
    if (ba) ba.onclick = () => modal(`<header class="mh"><h3>${esc(S.shell.todayBriefing)}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header><ul class="brief">${d.briefing.map(briefLi).join('')}</ul>`, { label: S.shell.todayBriefing });
    const favEl = $('#fav');
    const favs = await favList();
    if (main.isConnected) renderFav(favEl, favs, false); // 그사이 다른 화면으로 갔으면 그리지 않음
  });
}
const briefLi = (b) => `<li><a href="#/${esc(b.view)}${b.target ? '/' + esc(b.target) : ''}">${b.strong ? `<b>${esc(b.strong)}</b> ` : ''}${esc(b.text)}</a></li>`;

/** 홈 '자주 쓰는 메뉴': 아이콘 + 화면 이름, [편집]으로 고르기·빼기 */
function renderFav(el, list, editing) {
  const F = S.fav;
  if (!editing) {
    el.innerHTML = `<div class="h3row"><h3>${esc(F.title)}</h3><button class="link" id="favEdit">${esc(F.edit)}</button></div>
      ${list.length ? `<div class="favs">${list.map((v) => `<a class="favT" href="#/${esc(v)}">${icon(v)}<span>${esc(VIEW_NAMES[v] || v)}</span></a>`).join('')}</div>` : `<p class="empty">${esc(F.empty)} <button class="btn small" id="favEdit2">${esc(F.edit)}</button></p>`}`;
    const on = () => renderFav(el, list, true);
    $('#favEdit', el).onclick = on;
    const b2 = $('#favEdit2', el);
    if (b2) b2.onclick = on;
    return;
  }
  let pick = [...list];
  const paint = () => {
    el.innerHTML = `<div class="h3row"><h3>${esc(F.title)}</h3><span class="muted">${esc(F.hint(pick.length))}</span></div>
      <div class="favs edit">${FAV_POOL.map((v) => `<button class="favT" data-fv="${v}" aria-pressed="${pick.includes(v)}">${icon(v)}<span>${esc(VIEW_NAMES[v] || v)}</span>${pick.includes(v) ? `<small class="num">${pick.indexOf(v) + 1}</small>` : ''}</button>`).join('')}</div>
      <div class="acts"><button class="btn" id="favCancel">${esc(S.common.cancel)}</button><button class="btn dark" id="favSave">${esc(S.common.save)}</button></div>`;
    $$('[data-fv]', el).forEach((b) => (b.onclick = () => {
      const v = b.dataset.fv;
      pick = pick.includes(v) ? pick.filter((x) => x !== v) : pick.length < 8 ? [...pick, v] : pick;
      paint();
    }));
    $('#favCancel', el).onclick = () => renderFav(el, list, false);
    $('#favSave', el).onclick = async () => {
      const r = await send('/prefs', { method: 'PUT', body: { key: 'home_fav', value: pick } });
      if (!r.ok) return toast(S.errors[r.code] || S.errors.network);
      await api('/prefs', { cache: true });
      renderFav(el, pick, false);
    };
  };
  paint();
}

/** 아직 열리지 않은 화면: 빈 화면 대신 할 수 있는 곳으로 안내 */
async function soonView(view) {
  await shell(view, async (main) => {
    main.innerHTML = `<div class="crumb">${esc(VIEW_NAMES[view] || '')}</div><h1 class="ptitle">${esc(VIEW_NAMES[view] || '')}</h1>
      <div class="empty">${esc(S.shell.comingSoon)} <a class="btn small" href="#/home">${esc(S.soon.toHome)}</a> <a class="btn small" href="#/lesson">${esc(S.soon.toLesson)}</a></div>`;
  });
}

// ---------------- 앱 종료 확인 (휴대폰 뒤로 가기 · Windows 창 닫기) ----------------
let asking = false;
async function askExit() {
  if (asking) return false;
  asking = true;
  try {
    return await ask({ title: S.exit.title, ok: S.exit.ok, cancel: S.common.cancel });
  } finally {
    asking = false;
  }
}
try {
  const App = window.Capacitor?.Plugins?.App;
  if (App && isNative())
    App.addListener('backButton', async () => {
      const open = [...document.querySelectorAll('.modal')].pop();
      if (open) return open.querySelector('[data-close]')?.click() ?? open.remove();
      const h = location.hash || '#/';
      if (['#/', '#/start', '#/home'].includes(h) || !getToken()) {
        if (await askExit()) App.exitApp();
      } else history.back();
    });
} catch {
  /* 앱 기능이 없는 환경(웹) */
}
if (window.rrDesktop?.onAskExit) window.rrDesktop.onAskExit(async () => (await askExit()) && window.rrDesktop.exit());

// ---------------- 길 찾기 ----------------
export function go(h) {
  if (location.hash === h) route();
  else location.hash = h;
}
// ---------------- 시연 모드 띠 ----------------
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
  bar.querySelector('#demoReset').onclick = async () => {
    if (!(await ask({ title: S.demo.resetAsk, body: S.demo.resetBody, ok: S.demo.resetOk }))) return;
    resetDemo();
    ME = null;
    toast(S.demo.resetDone);
    go('#/start');
  };
  bar.querySelector('#demoEnd').onclick = () => {
    setToken(null);
    ME = null;
    go('#/');
  };
}
// 시연에서 '몇 초 뒤 끝나는 일'(다음 수업 준비·밤사이 만들기)이 끝나면 알림 띠 + 종 숫자 + 보던 목록 새로 고침
window.addEventListener('rr-demo-change', (e) => {
  if (e.detail?.message) toast(e.detail.message);
  refreshBell();
  const h = location.hash || '#/';
  if (!document.querySelector('.modal') && /^#\/(prep|home|lesson)?$/.test(h)) route();
});

async function route() {
  paintDemoBar();
  window.scrollTo(0, 0);
  document.body.classList.remove('navOpen', 'modalOn');
  $$('.modal').forEach((m) => m.remove());
  const h = location.hash || '#/';
  if (h === '#/signup') return form('signup');
  if (h === '#/login') return form('login');
  if (h === '#/student') {
    $app.innerHTML = `<main class="form">${brandHtml()}<p class="notice">${esc(S.student.useStudentApp)}</p><button class="link" id="back">${esc(S.auth.back)}</button></main>`;
    $('#back').onclick = () => go('#/');
    return;
  }
  if (!getToken()) return welcome();
  flush();
  const [, v, a, b, c] = h.split('/');
  if (!v || v === 'start') return startView();
  if (v === 'home') return homeView();
  if (v === 'lesson') return a && b ? lessonScreen(a, b, c === 'end') : shell('lesson', (m) => lessonList(m, a));
  if (v === 'homework') return shell('homework', (m) => homeworkView(m, a, b));
  if (v === 'classes') return shell('classes', (m) => classesView(m, a));
  if (v === 'timetable') return shell('timetable', (m) => timetableView(m));
  if (v === 'prep') return shell('prep', (m) => prepView(m));
  if (v === 'history') return shell('history', (m) => historyView(m, a));
  if (v === 'books') return shell('books', (m) => booksView(m, a));
  if (v === 'make') return shell('make', (m) => makeView(m, a));
  if (v === 'settings') return shell('settings', (m) => settingsView(m));
  return soonView(v);
}
window.addEventListener('hashchange', route);
route();
