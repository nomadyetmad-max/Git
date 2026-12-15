// 반 관리(학생·시간표·초대 코드) · 시간표 · 수업 준비(자동 준비 결과 열기) · 지난 기록
import { S } from './shared/i18n.js';
import { api, send, fullUrl } from './api.js';
import { esc, $, $$, hm, ymd, md, DAYS, toast, modal, ask, copyText } from './ui.js';
import { go } from './app.js';
import { openMaterial } from './viewer.js';

const C = S.classes;
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const err = (r) => toast(S.errors[r.code] || S.errors.network);

// ---------------- 반 관리 ----------------
export async function classesView(main, selId) {
  const [cr, sr] = await Promise.all([api('/classes', { cache: true }), api('/schedule', { cache: true })]);
  if (!cr.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[cr.code] || S.errors.network)}</p>`);
  const classes = cr.data.classes;
  const slots = sr.ok ? sr.data.slots : [];
  const sel = classes.find((c) => c.id === selId) || null;
  const list = classes
    .map((c) => {
      const ss = slots.filter((s) => s.class_id === c.id);
      return `<li><a href="#/classes/${esc(c.id)}" ${c.id === sel?.id ? 'aria-current="page"' : ''}><b>${esc(c.name)}</b><small class="muted">${esc(ss.length ? ss.map((s) => `${DAYS[s.weekday]} ${hm(s.start_min)}`).join(' · ') : C.noSchedule)}</small></a></li>`;
    })
    .join('');
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.groupClass)}</div><h1 class="ptitle">${esc(S.shell.nav.classes)}</h1>
    <div class="split">
      <div class="lside">${classes.length ? `<ul class="clist">${list}</ul>` : `<p class="empty">${esc(S.shell.noClassYet)}</p>`}
        <form id="newCls" class="box"><h3>${esc(C.newClass)}</h3>
          <label class="field"><span>${esc(C.name)}</span><input name="name" required maxlength="40" placeholder="${esc(C.namePh)}"></label>
          <label class="field"><span>${esc(C.grade)}</span><input name="grade" maxlength="20" placeholder="${esc(C.gradePh)}"></label>
          <button class="btn dark">${esc(C.create)}</button></form></div>
      <div class="rside" id="clsDetail">${sel ? '' : `<p class="empty">${esc(classes.length ? C.pick : C.firstHint)}</p>`}</div>
    </div>`;
  $('#newCls').onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    const r = await api('/classes', { method: 'POST', body: b });
    if (!r.ok) return err(r);
    toast(C.created);
    go(`#/classes/${r.data.id}`);
  };
  if (sel) await classDetail($('#clsDetail'), sel, slots.filter((s) => s.class_id === sel.id));
}

async function classDetail(el, c, slots) {
  const r = await api(`/classes/${c.id}`, { cache: true });
  if (!r.ok) return (el.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const studs = r.data.students;
  const srow = (wd) => {
    const s = slots.find((x) => x.weekday === wd);
    return `<div class="srow${s ? '' : ' off'}" data-wd="${wd}"><label class="check"><input type="checkbox" data-on ${s ? 'checked' : ''}> ${esc(DAYS[wd])}</label>
      <input type="time" data-st value="${s ? hm(s.start_min) : '16:00'}" aria-label="${esc(C.startAt(DAYS[wd]))}"><span>~</span><input type="time" data-en value="${s ? hm(s.end_min) : '17:30'}" aria-label="${esc(C.endAt(DAYS[wd]))}"></div>`;
  };
  el.innerHTML = `<form id="clsForm" class="row2"><label class="field"><span>${esc(C.name)}</span><input name="name" required maxlength="40" value="${esc(c.name)}"></label>
      <label class="field"><span>${esc(C.grade)}</span><input name="grade" maxlength="20" value="${esc(c.grade || '')}"></label>
      <div class="acts"><button class="btn">${esc(S.common.save)}</button><button type="button" class="link muted" id="clsArchive">${esc(C.archive)}</button></div></form>
    <section class="box"><h3>${esc(C.schedule)}</h3><p class="muted">${esc(C.scheduleHint)}</p><div id="sched">${WEEK.map(srow).join('')}</div><button class="btn" id="schedSave">${esc(C.saveSchedule)}</button></section>
    <section class="box"><div class="h3row"><h3>${esc(C.students)} <span class="num muted">${studs.length}</span></h3><button class="btn small" id="inviteAny">${esc(C.inviteCode)}</button></div>
      ${studs.length ? `<ul class="slist">${studs.map((s) => `<li><span><b>${esc(s.display_name)}</b> <small class="muted">${esc(s.grade || '')} ${esc(s.joined ? C.joined : C.notJoined)}</small></span><span>${s.joined ? '' : `<button class="btn small" data-inv="${esc(s.id)}">${esc(C.codeFor)}</button>`}<button class="link muted" data-rm="${esc(s.id)}" data-nm="${esc(s.display_name)}">${esc(C.remove)}</button></span></li>`).join('')}</ul>` : `<p class="empty">${esc(C.noStudents)}</p>`}
      <form id="addStu" class="row3"><label class="field"><span>${esc(C.sName)}</span><input name="display_name" required maxlength="30"></label>
        <label class="field"><span>${esc(C.sGrade)}</span><input name="grade" maxlength="20" value="${esc(c.grade || '')}"></label>
        <label class="field"><span>${esc(C.sBirth)}</span><input name="birth_year" inputmode="numeric" maxlength="4"></label>
        <label class="field"><span>${esc(C.sGuardian)}</span><input name="guardian_contact" maxlength="40" inputmode="tel"></label>
        <button class="btn dark">${esc(C.addStudent)}</button></form>
      <p class="muted small">${esc(C.privacy)}</p></section>
    <section class="box" id="clsBooks"></section>`;
  classBooksBox($('#clsBooks'), c);
  $('#clsForm').onsubmit = async (e) => {
    e.preventDefault();
    const r2 = await api(`/classes/${c.id}`, { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) });
    if (!r2.ok) return err(r2);
    toast(S.common.saved);
    go(`#/classes/${c.id}`);
  };
  $('#clsArchive').onclick = async () => {
    if (!(await ask({ title: C.archiveAsk(c.name), body: C.archiveBody, ok: C.archive, danger: true }))) return;
    const r2 = await api(`/classes/${c.id}/archive`, { method: 'POST', body: {} });
    if (!r2.ok) return err(r2);
    go('#/classes');
  };
  $('#sched').addEventListener('change', (e) => {
    const row = e.target.closest('.srow');
    if (row) row.classList.toggle('off', !$('[data-on]', row).checked);
  });
  $('#schedSave').onclick = async () => {
    const out = [];
    for (const row of $$('#sched .srow')) {
      if (!$('[data-on]', row).checked) continue;
      const s = toMin($('[data-st]', row).value);
      const en = toMin($('[data-en]', row).value);
      if (s == null || en == null || en <= s) return toast(C.badTime(DAYS[Number(row.dataset.wd)]));
      out.push({ weekday: Number(row.dataset.wd), start_min: s, end_min: en });
    }
    const r2 = await send(`/classes/${c.id}/schedule`, { method: 'PUT', body: { slots: out } });
    if (!r2.ok) return err(r2);
    toast(r2.queued ? S.offline.savedLocal : S.common.saved);
    go(`#/classes/${c.id}`);
  };
  $('#addStu').onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    const body = { display_name: b.display_name, grade: b.grade || undefined, birth_year: b.birth_year ? Number(b.birth_year) : undefined, guardian_contact: b.guardian_contact || undefined, class_id: c.id };
    const r2 = await api('/students', { method: 'POST', body });
    if (!r2.ok) return err(r2);
    toast(C.added(b.display_name));
    go(`#/classes/${c.id}`);
  };
  const invite = async (sid) => {
    const r2 = await api(`/classes/${c.id}/invite`, { method: 'POST', body: sid ? { student_id: sid } : {} });
    if (!r2.ok) return err(r2);
    const text = C.inviteText(r2.data.code);
    const m = modal(
      `<header class="mh"><h3>${esc(C.inviteTitle)}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header>
      <p class="code num">${esc(r2.data.code)}</p><p class="muted">${esc(C.inviteHint)}</p><textarea id="invText" rows="3">${esc(text)}</textarea>
      <div class="acts"><button class="btn dark" id="invCopy">${esc(S.lesson.copy)}</button></div><p class="muted" id="invSay"></p>`,
      { label: C.inviteTitle },
    );
    m.el.querySelector('#invCopy').onclick = async () => (m.el.querySelector('#invSay').textContent = (await copyText(text, m.el.querySelector('#invText'))) ? S.lesson.copied : S.lesson.copyFail);
  };
  $('#inviteAny').onclick = () => invite(null);
  el.addEventListener('click', async (e) => {
    const iv = e.target.closest('[data-inv]');
    if (iv) return invite(iv.dataset.inv);
    const rm = e.target.closest('[data-rm]');
    if (!rm) return;
    if (!(await ask({ title: C.removeAsk(rm.dataset.nm, c.name), body: C.removeBody, ok: C.remove, danger: true }))) return;
    const r2 = await api(`/classes/${c.id}/students/${rm.dataset.rm}/remove`, { method: 'POST', body: {} });
    if (!r2.ok) return err(r2);
    go(`#/classes/${c.id}`);
  });
}

/** 반의 쓰는 교재 + 다음 수업 자료 자동 만들기(교재 탭의 '쓰는 반'과 같은 표) */
async function classBooksBox(el, c) {
  const P = S.prep;
  const [r, br, pr] = await Promise.all([api(`/classes/${c.id}/books`), api('/books', { cache: true }), api('/billing/plan', { cache: true })]);
  if (!r.ok) return (el.innerHTML = '');
  const books = br.ok ? br.data.books : [];
  const on = new Set(r.data.books.map((b) => b.id));
  const presets = (pr.ok ? pr.data.usage.presets : ['p_main']).filter((p) => p !== 'p_exam');
  el.innerHTML = `<h3>${esc(P.autoTitle)}</h3><p class="muted">${esc(P.autoHint)}</p>
    <div class="ckl">${books.length ? books.map((b) => `<label class="check"><input type="checkbox" data-bk="${esc(b.id)}" ${on.has(b.id) ? 'checked' : ''}> ${esc(b.title)}</label>`).join('') : `<small class="muted">${esc(P.noBooks)}</small> <a class="btn small" href="#/books">${esc(S.make.toBooks)}</a>`}</div>
    <label class="field inline"><span>${esc(P.autoPreset)}</span><select id="autoP">${[...presets, 'off'].map((p) => `<option value="${p}" ${r.data.auto_preset === p ? 'selected' : ''}>${esc(p === 'off' ? P.autoOff : S.make.short[p])}</option>`).join('')}</select></label>
    <button class="btn small" id="autoSave">${esc(P.saveAuto)}</button>`;
  $('#autoSave', el).onclick = async () => {
    const x = await api(`/classes/${c.id}/books`, { method: 'PUT', body: { book_ids: $$('[data-bk]:checked', el).map((b) => b.dataset.bk), auto_preset: $('#autoP', el).value } });
    if (!x.ok) return err(x);
    toast(S.common.saved);
  };
}

// ---------------- 시간표 ----------------
export async function timetableView(main) {
  const r = await api('/schedule', { cache: true });
  if (!r.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const slots = r.data.slots;
  const today = new Date().getDay();
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.groupClass)}</div><h1 class="ptitle">${esc(S.shell.nav.timetable)}</h1>
    ${slots.length ? `<div class="week">${WEEK.map((wd) => `<div class="wcol${wd === today ? ' today' : ''}"><h4>${esc(DAYS[wd])}</h4>${slots.filter((s) => s.weekday === wd).map((s) => `<a class="wslot" href="#/classes/${esc(s.class_id)}"><b class="num">${esc(hm(s.start_min))}</b><span>${esc(s.name)}</span><small class="num muted">~${esc(hm(s.end_min))}</small></a>`).join('') || '<p class="muted">—</p>'}</div>`).join('')}</div>`
    : `<div class="empty">${esc(C.noTimetable)} <a class="btn small" href="#/classes">${esc(C.toClasses)}</a></div>`}`;
}

// ---------------- 수업 준비 ----------------
export async function prepView(main) {
  const P = S.prep;
  const [r, mr] = await Promise.all([api('/prep', { cache: true }), api('/materials')]);
  if (!r.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const mats = mr.ok ? mr.data.materials : [];
  const list = r.data.prep;
  const why = (p) => (p.reason && P.reason[p.reason] ? `<p class="acc small">${esc(P.reason[p.reason])}${p.reason === 'no_items' ? ` <a class="link" href="#/classes/${esc(p.class_id)}">${esc(P.toClass)}</a>` : ''}</p>` : '');
  const row = (p) => `<li class="prow"><div><b class="num">${esc(md(p.for_date))}</b> <b>${esc(p.class_name)}</b> <small class="muted">${esc(p.kind === 'review' ? P.review : P.next)}</small>
      <p class="muted">${esc(p.note || P.noNote)}</p>${p.status !== 'ready' ? why(p) : ''}</div>
      <div class="pstate">${p.status === 'ready' ? `<span class="ok">${esc(P.ready)}</span> ${esc(p.material?.title || '')} <button class="btn small" data-open="${esc(p.material?.id || '')}" data-title="${esc(p.material?.title || '')}">${esc(S.lesson.open)}</button>`
        : `<span class="acc">${esc(p.status === 'failed' ? P.failed : P.making)}</span>${mats.length ? ` <select data-pick="${esc(p.id)}" aria-label="${esc(P.attach)}"><option value="">${esc(P.attachPh)}</option>${mats.map((m) => `<option value="${esc(m.id)}">${esc(m.title)}</option>`).join('')}</select><button class="btn small" data-attach="${esc(p.id)}">${esc(P.attach)}</button>` : ''}`}
        <button class="link muted" data-cancel="${esc(p.id)}">${esc(P.cancel)}</button></div></li>`;
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.groupPrep)}</div><h1 class="ptitle">${esc(S.shell.nav.prep)}</h1><p class="muted">${esc(P.hint)}</p>
    ${list.length ? `<ul class="plist">${list.map(row).join('')}</ul>` : `<div class="empty">${esc(P.empty)} <a class="btn small" href="#/lesson">${esc(S.soon.toLesson)}</a></div>`}`;
  main.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]');
    if (o) return openMaterial(o.dataset.open, { title: o.dataset.title, onChange: () => go('#/prep') });
    const a = e.target.closest('[data-attach]');
    if (a) {
      const mid = $(`[data-pick="${CSS.escape(a.dataset.attach)}"]`).value;
      if (!mid) return toast(P.attachPh);
      const x = await api(`/prep/${a.dataset.attach}/attach`, { method: 'POST', body: { material_id: mid } });
      if (!x.ok) return err(x);
      return go('#/prep');
    }
    const c = e.target.closest('[data-cancel]');
    if (c && (await ask({ title: P.cancelAsk, ok: P.cancel, danger: true }))) {
      const x = await api(`/prep/${c.dataset.cancel}/cancel`, { method: 'POST', body: {} });
      if (!x.ok) return err(x);
      go('#/prep');
    }
  });
}

// ---------------- 지난 기록 ----------------
export async function historyView(main, cid) {
  const Hh = S.history;
  const [cr, lr, tr] = await Promise.all([api('/classes', { cache: true }), api(`/lessons${cid ? `?class_id=${encodeURIComponent(cid)}` : ''}`, { cache: true }), api(`/today?date=${ymd()}`, { cache: true })]);
  if (!lr.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[lr.code] || S.errors.network)}</p>`);
  const classes = cr.ok ? cr.data.classes : [];
  const missing = tr.ok ? tr.data.missing.filter((m) => !cid || m.class_id === cid) : [];
  const a = (x) => [x.present ? Hh.present(x.present) : '', x.late ? Hh.late(x.late) : '', x.absent ? Hh.absent(x.absent) : ''].filter(Boolean).join(' · ') || '—';
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.groupPrep)}</div><h1 class="ptitle">${esc(S.shell.nav.history)}</h1>
    <label class="field inline"><span>${esc(Hh.filter)}</span><select id="hCls"><option value="">${esc(Hh.all)}</option>${classes.map((c) => `<option value="${esc(c.id)}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    ${missing.length ? `<div class="miss"><b>${esc(S.lesson.missing)}</b>${missing.map((m) => `<a class="btn small" href="#/lesson/${esc(m.class_id)}/${esc(m.date)}/end">${esc(S.lesson.recordIt(md(m.date), m.name))}</a>`).join('')}</div>` : ''}
    ${lr.data.lessons.length ? `<table class="tbl hist"><thead><tr><th>${esc(Hh.date)}</th><th>${esc(Hh.cls)}</th><th>${esc(Hh.content)}</th><th>${esc(Hh.hw)}</th><th>${esc(Hh.next)}</th><th>${esc(Hh.att)}</th></tr></thead><tbody>
      ${lr.data.lessons.map((l) => `<tr><td class="num">${esc(md(l.date))}</td><td><b>${esc(l.class_name)}</b></td><td>${esc(l.content || '—')}${l.notes ? `<small class="muted">${esc(l.notes)}</small>` : ''}</td><td>${esc(l.homework || '—')}</td><td>${esc(l.next_plan || '—')}</td><td>${esc(a(l.attendance))} <a class="link muted" href="#/lesson/${esc(l.class_id)}/${esc(l.date)}/end">${esc(Hh.fix)}</a></td></tr>`).join('')}</tbody></table>`
    : `<div class="empty">${esc(Hh.empty)} <a class="btn small" href="#/lesson">${esc(S.soon.toLesson)}</a></div>`}`;
  $('#hCls').onchange = (e) => go(e.target.value ? `#/history/${e.target.value}` : '#/history');
}
