// 수업 모드: 오늘 수업 목록(수업 시작/수업 종료/자료 + [자세히 보기]) → 수업 화면(시안 3: 끌어서 출결 · 숙제 확인 · 오늘 자료)
// → 수업 종료 기록('더 적기') → 지각·결석 문자 글(한 글상자, 사유 자리에 커서) 복사 / 문자 앱 열기(휴대폰 앱에서만)
import { S } from './shared/i18n.js';
import { buildAttendanceMessage, classLabel } from './shared/attendance.js';
import { api, send, patchCache, fullUrl, isDemo } from './api.js';
import { openMaterial as openInViewer } from './viewer.js';
import { esc, $, $$, hm, ymd, fDate, md, clock, pad, toast, modal, copyText, isNative } from './ui.js';
import { go } from './app.js';

const L = S.lesson;

// ---------------- 오늘 수업 목록 ----------------
export async function lessonList(main, focus) {
  const r = await api(`/today?date=${ymd()}`, { cache: true });
  if (!r.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const d = r.data;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const card = (c) => {
    const done = !!c.lesson?.ended_at;
    const started = !!c.lesson?.started_at;
    const now = nowMin >= c.start_min && nowMin < c.end_min;
    const state = done ? L.stateDone : started ? L.stateLive : now ? L.stateNow : nowMin < c.start_min ? L.stateBefore : L.stateAfter;
    const ready = c.materials.filter((m) => m.status === 'ready');
    const open = focus === c.id;
    const prev = c.prev;
    const pa = c.prev_attendance;
    return `<article class="lcard${now && !done ? ' now' : ''}" id="lc-${esc(c.id)}">
      <div class="time num">${esc(hm(c.start_min))}<small>~${esc(hm(c.end_min))}</small></div>
      <div class="lcm"><h3>${esc(c.name)} <span class="muted">${esc(L.nStudents(c.students))}</span></h3><p class="state">${esc(state)}</p>
        <div class="lacts">
          <a class="btn dark" href="#/lesson/${esc(c.id)}/${esc(d.date)}">${esc(started && !done ? L.reopen : L.start)}</a>
          <a class="btn${done ? '' : ' accent'}" href="#/lesson/${esc(c.id)}/${esc(d.date)}/end">${esc(done ? L.fixEnd : L.end)}</a>
          <button class="btn" data-ldet="${esc(c.id)}" data-mat="1">${esc(L.materials)}${ready.length ? ` <span class="num">${ready.length}</span>` : ''}</button>
          <button class="link" data-ldet="${esc(c.id)}" aria-expanded="${open}">${esc(open ? L.fold : L.more)}</button>
        </div>
        <div class="ldet" id="ldet-${esc(c.id)}" ${open ? '' : 'hidden'}>
          ${prev ? `<dl class="prev"><div><dt>${esc(L.prevDone(md(prev.date)))}</dt><dd>${esc(prev.content || '—')}</dd></div><div><dt>${esc(L.prevHw)}</dt><dd>${esc(prev.homework || '—')}</dd></div><div><dt>${esc(L.prevNext)}</dt><dd>${esc(prev.next_plan || '—')}</dd></div></dl>` : `<p class="muted">${esc(L.noPrev)}</p>`}
          ${pa ? `<p class="muted">${esc(L.prevAtt(pa.present || 0, pa.late || 0, pa.absent || 0))}</p>` : ''}
          <div class="mats">${c.materials.length ? c.materials.map(matRow).join('') : `<p class="muted">${esc(L.noMaterials)} <a class="btn small" href="#/prep">${esc(L.toPrep)}</a></p>`}</div>
        </div></div></article>`;
  };
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.lesson)}</div><h1 class="ptitle">${esc(L.listTitle(fDate(d.date)))}</h1>
    ${d.briefing.length ? `<ul class="brief top">${d.briefing.slice(0, 3).map((b) => `<li><a href="#/${esc(b.view)}${b.target ? '/' + esc(b.target) : ''}">${b.strong ? `<b>${esc(b.strong)}</b> ` : ''}${esc(b.text)}</a></li>`).join('')}</ul>` : ''}
    ${d.missing.length ? `<div class="miss"><b>${esc(L.missing)}</b>${d.missing.slice(0, 8).map((m) => `<a class="btn small" href="#/lesson/${esc(m.class_id)}/${esc(m.date)}/end">${esc(L.recordIt(md(m.date), m.name))}</a>`).join('')}</div>` : ''}
    <div class="lcards">${d.classes.length ? d.classes.map(card).join('') : `<div class="empty">${esc(d.class_count ? L.noLessonToday : S.shell.noClassYet)} <a class="btn small" href="#/${d.class_count ? 'timetable' : 'classes'}">${esc(d.class_count ? L.toTimetable : S.home.makeFirstClass)}</a></div>`}</div>`;
  main.addEventListener('click', onListClick);
  if (focus) document.getElementById('lc-' + focus)?.scrollIntoView({ block: 'center' });
}
function onListClick(e) {
  const b = e.target.closest('[data-ldet]');
  if (b) {
    const det = document.getElementById('ldet-' + b.dataset.ldet);
    if (!det) return;
    const open = b.dataset.mat ? true : det.hidden;
    det.hidden = !open;
    const t = $(`.link[data-ldet="${CSS.escape(b.dataset.ldet)}"]`);
    if (t) {
      t.textContent = open ? L.fold : L.more;
      t.setAttribute('aria-expanded', String(open));
    }
    return;
  }
  const o = e.target.closest('[data-openmat]');
  if (o) openMaterial(o.dataset.openmat, o.dataset.mid, o.dataset.title);
}
const matRow = (m) =>
  `<div class="mat"><div><b>${esc(m.material?.title || (m.kind === 'review' ? L.reviewMat : L.nextMat))}</b><small class="muted">${esc(m.status === 'ready' ? L.matReady : m.status === 'requested' ? L.matMaking : L.matFailed)}${m.note ? ' · ' + esc(m.note) : ''}</small></div>${m.status === 'ready' ? `<button class="btn small" data-openmat="${esc(m.id)}" data-mid="${esc(m.material?.id || '')}" data-title="${esc(m.material?.title || '')}">${esc(L.open)}</button>` : ''}</div>`;

async function openMaterial(prepId, materialId, title) {
  // 시연: 새 창(서버 주소) 대신 앱 안 미리보기 창(인쇄·인쇄 설정)으로
  if (isDemo() && materialId) return openInViewer(materialId, { title });
  const r = await api(`/prep/${prepId}/url`);
  if (!r.ok) return toast(S.errors[r.code] || S.errors.network);
  window.open(fullUrl(r.data.url), '_blank', 'noopener');
}

// ---------------- 수업 화면(시안 3) ----------------
const COLS = ['present', 'late', 'absent'];
let st = null; // { det, att, hw, path }
let timer = 0;

export async function lessonScreen(cid, date, openEnd = false) {
  const $app = document.getElementById('app');
  const path = `/classes/${cid}/lessons/${date}`;
  let r = await api(path, { cache: true });
  if (!r.ok) {
    $app.innerHTML = `<main class="main"><p class="empty">${esc(S.errors[r.code] || S.errors.network)} <a class="btn small" href="#/lesson">${esc(L.back)}</a></p></main>`;
    return;
  }
  const isToday = date === ymd();
  if (isToday && !r.data.lesson?.started_at && !openEnd) {
    const s = await send(`${path}/start`, { method: 'POST', body: {} });
    if (s.ok && !s.queued) {
      r = { ok: true, data: s.data };
      patchCache(path, (c) => Object.assign(c, s.data));
    } else patchCache(path, (c) => (c.lesson = { ...(c.lesson || {}), started_at: Date.now() }));
    if (s.queued) r.data.lesson = { ...(r.data.lesson || {}), started_at: Date.now() };
  }
  const det = r.data;
  st = { det, path, att: { ...det.attendance }, hw: { ...det.homework_check }, app: det.app_homework || {} };
  const sub = [det.prev?.next_plan, L.nStudents(det.students.length)].filter(Boolean).join(' · ');
  $app.innerHTML = `<div class="lscreen">
    <header class="lhead"><div><a class="link muted" href="#/lesson">${esc(L.back)}</a>
      <h1>${esc(det.class.name)} · ${esc(isToday ? L.screenTitle : L.recordTitle(md(date)))} <small>${esc(sub)}</small></h1></div>
      ${isToday && det.lesson?.started_at && !det.lesson?.ended_at ? `<div class="timer"><small>${esc(L.running)}</small><b class="num" id="tmr">00:00</b></div>` : det.lesson?.ended_at ? `<div class="timer"><small>${esc(L.stateDone)}</small></div>` : ''}
    </header>
    <div class="lcols${det.materials.length ? '' : ' nomat'}">
      <section class="latt"><h2>${esc(L.att)}</h2><p class="muted">${esc(L.attHint)}</p><div id="attBox"></div></section>
      <section class="lhw"><h2>${esc(L.hwCheck)}</h2><p class="muted">${esc(det.prev?.homework ? L.prevHwLine(det.prev.homework) : L.noPrevHw)}</p><div id="hwBox"></div>
        <button class="btn wide" id="hwAll">${esc(L.allDone)}</button><p class="muted small">${esc(L.allDoneHint)}</p></section>
      <section class="lmat"><h2>${esc(L.todayMat)}</h2><p class="muted">${esc(L.matHint)}</p><div class="mats">${det.materials.length ? det.materials.map(matRow).join('') : `<div class="empty">${esc(L.noMaterials)} <a class="btn small" href="#/prep">${esc(L.toPrep)}</a></div>`}</div></section>
    </div>
    <footer class="lbar"><div id="msgLine"></div><button class="btn endbtn" id="endBtn">${esc(det.lesson?.ended_at ? L.fixEnd : L.endRecord)}</button></footer>
  </div>`;
  if (!det.students.length) {
    $('#attBox').innerHTML = `<div class="empty">${esc(L.noStudents)} <a class="btn small" href="#/classes/${esc(cid)}">${esc(L.addStudents)}</a></div>`;
    $('#hwAll').hidden = true;
  } else {
    paintAtt();
    paintHw();
    appFill();
    attDrag($('#attBox'));
    hwDrag($('#hwBox'));
  }
  $('#hwAll').onclick = allDone;
  $('#endBtn').onclick = () => endModal();
  $('.lmat').addEventListener('click', (e) => {
    const o = e.target.closest('[data-openmat]');
    if (o) openMaterial(o.dataset.openmat, o.dataset.mid, o.dataset.title);
  });
  paintMsgLine();
  clearInterval(timer);
  const t0 = det.lesson?.started_at;
  if (t0 && $('#tmr')) {
    const tick = () => {
      const el = document.getElementById('tmr');
      if (!el) return clearInterval(timer);
      const s = Math.max(0, Math.floor((Date.now() - t0) / 1000));
      el.textContent = s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
    };
    tick();
    timer = setInterval(tick, 1000);
  }
  if (openEnd) endModal();
}

const nameOf = (sid) => st.det.students.find((s) => s.id === sid)?.name || '';
const attOf = (sid) => st.att[sid]?.status || '';

// ----- 출결: 이름 끌어서 옮기기 -----
function chip(s, dragSid) {
  if (s.id === dragSid) return `<div class="chip ph">${esc(L.dropHere)}</div>`;
  const a = st.att[s.id];
  const extra = a?.status === 'late' && a.marked_at ? `<small class="num">${esc(clock(a.marked_at))}</small>` : a?.status === 'absent' ? `<small>${esc(a.reason || L.reasonBlank)}</small>` : '';
  return `<button type="button" class="chip" data-sid="${esc(s.id)}" aria-label="${esc(L.chipLabel(s.name, L.attName[a?.status || 'none']))}"><b>${esc(s.name)}</b>${extra}</button>`;
}
function paintAtt(dragSid = null, overCol = null) {
  const ss = st.det.students;
  const pool = ss.filter((s) => !attOf(s.id));
  const col = (k) => {
    const list = ss.filter((s) => attOf(s.id) === k);
    return `<div class="col c-${k}${overCol === k ? ' over' : ''}" data-col="${k}"><h4>${esc(L.attName[k])}<span class="num">${list.filter((s) => s.id !== dragSid).length}</span></h4>${list.map((s) => chip(s, dragSid)).join('')}</div>`;
  };
  $('#attBox').innerHTML = `<div class="pool${overCol === '' ? ' over' : ''}" data-col=""><h4>${esc(L.notYet)}<span class="num">${pool.filter((s) => s.id !== dragSid).length}</span>${pool.length ? `<button type="button" class="btn small" id="allPresent">${esc(L.allPresent)}</button>` : ''}</h4><div class="pchips">${pool.map((s) => chip(s, dragSid)).join('')}</div></div>
    <div class="cols3">${COLS.map(col).join('')}</div>`;
  const ap = $('#allPresent');
  if (ap) ap.onclick = () => {
    const ch = ss.filter((s) => !attOf(s.id)).map((s) => s.id);
    for (const sid of ch) st.att[sid] = { status: 'present', reason: null, marked_at: Date.now() };
    saveAtt(ch);
  };
}
function setAtt(sid, status) {
  if (attOf(sid) === status) return false;
  if (!status) delete st.att[sid];
  else st.att[sid] = { status, reason: status === 'absent' ? st.att[sid]?.reason || null : null, marked_at: Date.now() };
  return true;
}
async function saveAtt(sids) {
  const items = sids.map((sid) => ({ student_id: sid, status: attOf(sid) || null, reason: st.att[sid]?.reason || undefined, marked_at: st.att[sid]?.marked_at }));
  paintAtt();
  paintHw();
  paintMsgLine();
  patchCache(st.path, (c) => (c.attendance = { ...st.att }));
  const r = await send(`${st.path}/attendance`, { method: 'PUT', body: { items } });
  if (!r.ok) toast(S.errors[r.code] || S.errors.network);
}
const NEXT = { '': 'present', present: 'late', late: 'absent', absent: 'present' };

/** 끌기: 마우스는 조금 움직이면 바로, 손가락은 0.25초 눌렀다가. 끄는 동안 지나간 칸으로 바로바로 옮겨짐(drag.last) — 몇 번이든 왔다 갔다 */
function attDrag(box) {
  let drag = null;
  let swallow = 0;
  const colAt = (x, y) => document.elementFromPoint(x, y)?.closest('#attBox [data-col]') || null;
  const begin = () => {
    if (!drag || drag.on) return;
    drag.on = true;
    document.body.classList.add('dragging');
    const g = document.createElement('div');
    g.className = 'chip ghost';
    g.innerHTML = `<b>${esc(nameOf(drag.sid))}</b>`;
    document.body.appendChild(g);
    drag.ghost = g;
    move(drag.x, drag.y);
    paintAtt(drag.sid, attOf(drag.sid));
    try {
      if (drag.touch) navigator.vibrate?.(12);
    } catch {
      /* 진동 없음 */
    }
  };
  const move = (x, y) => {
    drag.ghost.style.transform = `translate(${x - 40}px, ${y - 22}px) rotate(-2deg)`;
    const col = colAt(x, y);
    if (!col || col === drag.last) return;
    drag.last = col;
    const k = col.dataset.col;
    if (setAtt(drag.sid, k)) drag.changed = true;
    paintAtt(drag.sid, k);
  };
  const finish = () => {
    if (!drag) return;
    clearTimeout(drag.t);
    const d = drag;
    drag = null;
    document.body.classList.remove('dragging');
    d.ghost?.remove();
    if (d.on) {
      swallow = Date.now();
      paintAtt();
      if (d.changed) saveAtt([d.sid]);
    }
  };
  box.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.chip[data-sid]');
    if (!c || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { sid: c.dataset.sid, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, touch: e.pointerType !== 'mouse', last: null, changed: false };
    if (drag.touch) drag.t = setTimeout(begin, 250);
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dist = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (!drag.on) {
      if (drag.touch) {
        if (dist > 8) {
          clearTimeout(drag.t);
          drag = null;
        }
        return;
      }
      if (dist < 4) return;
      begin();
    }
    e.preventDefault();
    move(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  box.addEventListener('touchmove', (e) => drag?.on && e.preventDefault(), { passive: false });
  box.addEventListener('contextmenu', (e) => drag && e.preventDefault());
  // 끌지 않고 누르기(또는 키보드): 아직 → 출석 → 지각 → 결석 → 출석
  box.addEventListener('click', (e) => {
    const c = e.target.closest('.chip[data-sid]');
    if (!c) return;
    if (swallow && Date.now() - swallow < 400) return;
    const sid = c.dataset.sid;
    setAtt(sid, NEXT[attOf(sid)]);
    saveAtt([sid]);
    $(`.chip[data-sid="${CSS.escape(sid)}"]`)?.focus();
  });
}

// ----- 숙제 확인: 해 옴 / 덜 함 / 안 함, 누른 채 지나가면 그 칸 값으로 -----
const HWK = ['done', 'partial', 'none'];
function paintHw() {
  const box = $('#hwBox');
  if (!box) return;
  box.innerHTML = st.det.students
    .map((s) => {
      const absent = attOf(s.id) === 'absent';
      const v = st.hw[s.id] || '';
      const streak = (s.streak || 0) + (v === 'none' ? 1 : 0);
      return `<div class="hwrow${absent ? ' off' : ''}" data-row="${esc(s.id)}"><span class="nm">${esc(s.name)}${appTag(s.id)}${streak >= 2 ? `<span class="tagacc">${esc(L.streak(streak))}</span>` : ''}${absent ? `<small class="muted">${esc(L.attName.absent)}</small>` : ''}</span>
        <span class="seg" role="group" aria-label="${esc(s.name)}">${HWK.map((k) => `<button type="button" data-hw="${esc(s.id)}|${k}" class="h-${k}" aria-pressed="${v === k}" ${absent ? 'disabled' : ''}>${esc(L.hwName[k])}</button>`).join('')}</span></div>`;
    })
    .join('');
}
/** 학생 앱으로 지난 숙제를 낸 학생: 아직 비어 있는 칸만 '해 옴'으로(선생님이 정한 값이 먼저, 안 낸 학생은 비워 둠) */
function appFill() {
  if (st.det.lesson?.ended_at || !st.det.prev?.homework) return;
  const fill = st.det.students.filter((s) => st.app[s.id] && !st.hw[s.id] && attOf(s.id) !== 'absent').map((s) => s.id);
  if (!fill.length) return;
  for (const sid of fill) st.hw[sid] = 'done';
  saveHw(fill);
}
function appTag(sid) {
  const a = st.app[sid];
  if (!a) return '';
  const t = a.score != null && a.total ? L.appTagScore(a.score, a.total) : L.appTag;
  return `<small class="apptag" title="${esc(L.appTagTitle)}">${esc(t)}</small>`;
}
async function saveHw(sids) {
  paintHw();
  patchCache(st.path, (c) => (c.homework_check = { ...st.hw }));
  const r = await send(`${st.path}/homework-check`, { method: 'PUT', body: { items: sids.map((sid) => ({ student_id: sid, status: st.hw[sid] || null })) } });
  if (!r.ok) toast(S.errors[r.code] || S.errors.network);
}
function allDone() {
  const ch = st.det.students.filter((s) => !st.hw[s.id] && attOf(s.id) !== 'absent').map((s) => s.id);
  for (const sid of ch) st.hw[sid] = 'done';
  saveHw(ch);
}
function hwDrag(box) {
  let drag = null;
  const btnAt = (x, y) => {
    const b = document.elementFromPoint(x, y)?.closest('#hwBox [data-hw]');
    return b && !b.disabled ? b : null;
  };
  const set = (b, toggle = false) => {
    const [sid, k] = b.dataset.hw.split('|');
    const nv = toggle && st.hw[sid] === k ? '' : k;
    if ((st.hw[sid] || '') === nv) return;
    if (nv) st.hw[sid] = nv;
    else delete st.hw[sid];
    drag?.changed.add(sid);
    for (const x of $$(`[data-hw^="${CSS.escape(sid)}|"]`)) x.setAttribute('aria-pressed', String(x.dataset.hw === `${sid}|${nv}`));
  };
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-hw]');
    if (!b || b.disabled || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { start: b, last: b, x: e.clientX, y: e.clientY, id: e.pointerId, on: e.pointerType === 'mouse', touch: e.pointerType !== 'mouse', moved: false, changed: new Set() };
    if (drag.on) e.preventDefault();
    else drag.t = setTimeout(() => drag && (drag.on = true), 250);
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
        clearTimeout(drag.t);
        drag.cancel = true;
      }
      return;
    }
    const b = btnAt(e.clientX, e.clientY);
    if (!b || b === drag.last) return;
    if (!drag.moved) {
      drag.moved = true;
      set(drag.start);
    }
    drag.last = b;
    set(b);
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    clearTimeout(drag.t);
    const d = drag;
    drag = null;
    if (d.cancel) return;
    if (!d.moved) {
      d.changed = new Set();
      drag = d;
      set(d.start, true);
      drag = null;
    }
    if (d.changed.size) saveHw([...d.changed]);
    else paintHw();
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', () => {
    if (drag) clearTimeout(drag.t);
    drag = null;
  });
  box.addEventListener('touchmove', (e) => drag?.on && e.preventDefault(), { passive: false });
  // 키보드(Enter·Space)로 누른 경우만 여기서 처리(마우스·손가락은 위 pointer 이벤트가 처리)
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hw]');
    if (!b || e.detail !== 0) return;
    drag = { changed: new Set() };
    set(b, true);
    const ch = [...drag.changed];
    drag = null;
    saveHw(ch);
  });
}

// ----- 지각·결석 문자 글 -----
function lateAbsent() {
  const ss = st.det.students;
  return { late: ss.filter((s) => attOf(s.id) === 'late').map((s) => s.name), absent: ss.filter((s) => attOf(s.id) === 'absent').map((s) => s.name) };
}
function paintMsgLine() {
  const el = $('#msgLine');
  if (!el) return;
  const { late, absent } = lateAbsent();
  el.innerHTML = late.length || absent.length ? `${esc(L.msgReady)} · <button class="link strong" id="msgOpen">${esc(L.copyIt)}</button>` : '';
  const b = $('#msgOpen');
  if (b) b.onclick = () => showMessage();
}
export function showMessage(after) {
  const { late, absent } = lateAbsent();
  const msg = buildAttendanceMessage(classLabel(st.det.class), late, absent);
  const m = modal(
    `<header class="mh"><h3>${esc(L.msgTitle(late.length, absent.length))}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header>
    ${absent.length ? `<p class="muted">${esc(L.msgHint)}</p>` : ''}
    <textarea id="msgText" rows="${Math.max(2, msg.lines)}" aria-label="${esc(L.msgLabel)}">${esc(msg.text)}</textarea>
    <div class="acts"><button class="btn dark" id="msgCopy">${esc(L.copy)}</button>${isNative() ? `<button class="btn" id="msgSms">${esc(L.sms)}</button>` : ''}</div>
    <p class="muted" id="msgSay" aria-live="polite"></p>`,
    { onClose: after, label: L.msgLabel },
  );
  const ta = m.el.querySelector('#msgText');
  m.el.querySelector('#msgCopy').onclick = async () => {
    const ok = await copyText(ta.value, ta);
    m.el.querySelector('#msgSay').textContent = ok ? L.copied : L.copyFail;
  };
  const sms = m.el.querySelector('#msgSms');
  if (sms) sms.onclick = () => (location.href = 'sms:?body=' + encodeURIComponent(ta.value));
  ta.focus();
  if (msg.caret >= 0) ta.setSelectionRange(msg.caret, msg.caret);
}

// ----- 수업 종료 기록 -----
const MORE_KEY = 'rr.endMore';
function endModal() {
  const det = st.det;
  const l = det.lesson || {};
  const moreOpen = localStorage.getItem(MORE_KEY) === '1' || !!(l.next_plan || l.notes);
  const m = modal(
    `<header class="mh"><h3>${esc(det.class.name)} · ${esc(md(det.date))} ${esc(l.ended_at ? L.fixEnd : L.endTitle)}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header>
    <form id="endForm">
      <label class="field"><span>${esc(L.fContent)}</span><textarea name="content" rows="2" maxlength="2000" placeholder="${esc(det.prev?.next_plan || L.fContentPh)}">${esc(l.content || '')}</textarea></label>
      <label class="field"><span>${esc(L.fHomework)}</span><input name="homework" maxlength="1000" value="${esc(l.homework || '')}" placeholder="${esc(L.fHomeworkPh)}"></label>
      <details id="endMore" ${moreOpen ? 'open' : ''}><summary id="endMoreSum">${esc(L.more2)}</summary>
        <label class="field"><span>${esc(L.fNext)}</span><input name="next_plan" maxlength="1000" value="${esc(l.next_plan || '')}" placeholder="${esc(L.fNextPh)}"></label>
        <label class="field"><span>${esc(L.fNotes)}</span><textarea name="notes" rows="2" maxlength="2000">${esc(l.notes || '')}</textarea></label>
        <label class="field"><span>${esc(L.fAnswer)}</span><textarea name="answer_key" rows="2" maxlength="4000" placeholder="${esc(L.fAnswerPh)}"></textarea></label>
      </details>
      <label class="check"><input type="checkbox" name="prep" checked> ${esc(L.fPrep)}</label>
      <p class="err" id="endErr"></p>
      <div class="acts end"><button type="button" class="btn" data-close>${esc(S.common.cancel)}</button><button class="btn endbtn" id="endSave">${esc(L.saveEnd)}</button></div>
    </form>`,
    { wide: true, label: L.endTitle },
  );
  const f = m.el.querySelector('#endForm');
  const det2 = m.el.querySelector('#endMore');
  const sum = m.el.querySelector('#endMoreSum');
  const upd = () => {
    const n = ['next_plan', 'notes', 'answer_key'].filter((k) => String(f.elements[k].value).trim()).length;
    sum.textContent = n ? L.more2Filled(n) : L.more2;
  };
  upd();
  f.addEventListener('input', upd);
  det2.addEventListener('toggle', () => localStorage.setItem(MORE_KEY, det2.open ? '1' : '0'));
  f.elements.content.focus();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const body = { content: v.content, homework: v.homework, next_plan: v.next_plan, notes: v.notes, answer_key: v.answer_key || undefined, prep: !!v.prep };
    m.el.querySelector('#endSave').disabled = true;
    const r = await send(`${st.path}/end`, { method: 'POST', body });
    if (!r.ok) {
      m.el.querySelector('#endSave').disabled = false;
      m.el.querySelector('#endErr').textContent = S.errors[r.code] || S.errors.network;
      return;
    }
    patchCache(st.path, (c) => (c.lesson = { ...(c.lesson || {}), ...body, ended_at: Date.now() }));
    m.close();
    toast(r.queued ? S.offline.savedLocal : r.data.prep_id ? L.savedPrep(md(r.data.next_date)) : L.saved);
    const { late, absent } = lateAbsent();
    if (late.length || absent.length) showMessage(() => go('#/lesson'));
    else go('#/lesson');
  };
}
