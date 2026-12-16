// 숙제 모드(시안 4): 반별 탭 · 자동 채점 끝/확인 필요/안 냄 · 제출 사진 확인 · 피드백 보내기 · 고치기 · N번 직접 채점
// · 안 낸 학생 알림 · 선생님이 대신 올리기(끌어 놓기 + 고르기 + 붙여 넣기) · 학생 질문 힌트 · 다음 수업까지 준비하기
import { S } from './shared/i18n.js';
import { shrinkForUpload, putHomeworkPhoto, photoSrc } from './shared/image.js';
import { api, fullUrl } from './api.js';
import { esc, $, $$, md, toast, modal, dropzone } from './ui.js';
import { go } from './app.js';

const W = S.hw;
const err = (r) => toast(S.errors[r.code] || S.errors.network);
let reopen = '';
const SUBS = new Map(); // 지금 화면의 제출(사진 부분 그리기용) // 다시 그린 뒤 다시 펼칠 제출(문항 확정·피드백 다시 쓰기 뒤)

export async function homeworkView(main, cid, hid) {
  const q = [cid && `class_id=${encodeURIComponent(cid)}`, hid && `homework_id=${encodeURIComponent(hid)}`].filter(Boolean).join('&');
  const r = await api(`/homework-mode${q ? '?' + q : ''}`, { cache: true });
  if (!r.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const { tabs, selected: sel } = r.data;
  const head = `<div class="crumb">${esc(S.shell.nav.homework)}</div><h1 class="ptitle hwt">${esc(S.shell.homeworkMode)}</h1>`;
  if (!tabs.length) return (main.innerHTML = `${head}<div class="empty">${esc(S.shell.noClassYet)} <a class="btn small" href="#/classes">${esc(S.home.makeFirstClass)}</a></div>`);
  const tabHtml = `<div class="tabs" role="tablist">${tabs.map((t) => `<a class="tab" role="tab" href="#/homework/${esc(t.id)}" aria-selected="${t.id === sel?.class_id}">${esc(t.name)}${t.to_check ? ` <span class="num">${t.to_check}</span>` : ''}</a>`).join('')}</div>`;
  const tab = tabs.find((t) => t.id === sel?.class_id);
  if (!sel?.homework) {
    main.innerHTML = `${head}${tabHtml}<div class="empty">${esc(W.noHomework)} <a class="btn small" href="#/lesson">${esc(S.soon.toLesson)}</a></div>`;
    return;
  }
  const hw = sel.homework;
  SUBS.clear();
  for (const x of sel.submissions) SUBS.set(x.id, x);
  // 숫자는 지금 고른 숙제 기준(예전 숙제를 골라도 목록과 숫자가 맞게) — 최근 숙제면 반 탭 숫자와 같음
  const n = { graded: sel.submissions.filter((s) => s.status === 'graded').length, needs: sel.submissions.filter((s) => s.status === 'needs_check' || s.status === 'submitted').length, missing: sel.missing.length };
  main.innerHTML = `${head}${tabHtml}
    <dl class="stat3"><div><dd class="num">${n.graded}</dd><dt>${esc(W.graded)}</dt></div><div class="${n.needs ? 'acc' : ''}"><dd class="num">${n.needs}</dd><dt>${esc(W.needsCheck)}</dt></div><div class="${n.missing ? 'acc' : ''}"><dd class="num">${n.missing}</dd><dt>${esc(W.missing)}</dt></div></dl>
    <div class="hwline">${sel.homeworks.length > 1 ? `<select id="hwPick" aria-label="${esc(W.pickHomework)}">${sel.homeworks.map((h) => `<option value="${esc(h.id)}" ${h.id === hw.id ? 'selected' : ''}>${esc(h.title)}</option>`).join('')}</select>` : `<b>${esc(hw.title)}</b>`}${hw.due_date ? ` <span class="muted">${esc(W.due(md(hw.due_date)))}</span>` : ''}</div>
    <div class="subs" id="subs">${sel.submissions.map(subRow).join('')}${sel.missing.map(missRow).join('')}</div>
    ${sel.questions.length ? `<section class="box"><h3>${esc(W.questions)}</h3>${sel.questions.map(qRow).join('')}</section>` : ''}
    <div class="hwfoot"><button class="btn wide" id="reviewPrep">${esc(W.reviewPrep)}</button><p class="muted small">${esc(W.reviewHint)}</p></div>`;
  const pick = $('#hwPick');
  if (pick) pick.onchange = () => go(`#/homework/${sel.class_id}/${pick.value}`);
  $('#reviewPrep').onclick = async () => {
    const x = await api(`/classes/${sel.class_id}/review-prep`, { method: 'POST', body: {} });
    if (!x.ok) return err(x);
    toast(W.reviewDone(md(x.data.for_date)));
  };
  const subs = $('#subs');
  const first = sel.submissions.find((s) => s.id === reopen) || sel.submissions.find((s) => s.status === 'needs_check' || s.status === 'submitted');
  reopen = '';
  if (first) openCard(first);
  subs.addEventListener('click', (e) => onClick(e, sel, hw));
  main.addEventListener('click', (e) => onQuestion(e));
  function openCard(s) {
    const row = subs.querySelector(`[data-sub="${CSS.escape(s.id)}"]`);
    if (!row) return;
    const card = row.querySelector('.scard');
    const btn = row.querySelector('.srow');
    if (!card.hidden) return;
    card.hidden = false;
    row.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    loadPhotos(s.id, card.querySelector('.photos'), card);
  }
  subs.addEventListener('click', (e) => {
    const b = e.target.closest('.srow');
    if (!b) return;
    const row = b.closest('[data-sub]');
    if (!row) return; // 안 낸 학생 줄
    const card = row.querySelector('.scard');
    if (card.hidden) openCard(sel.submissions.find((s) => s.id === row.dataset.sub));
    else {
      card.hidden = true;
      row.classList.remove('open');
      b.setAttribute('aria-expanded', 'false');
    }
  });
}

const scoreTxt = (s) => (s.status === 'returned' ? W.sent : s.score != null && s.total ? `${s.score}/${s.total}` : s.status === 'submitted' ? W.grading : W.checkShort);
// 점수만 큰 숫자, 상태 말(피드백 보냄·채점 중)은 회색 작은 글씨. 주황은 확인 필요가 남은 것만
const scoreCls = (s) => (s.status === 'returned' || (s.status === 'submitted' && s.score == null) ? 'stt' : `sc num${s.status === 'needs_check' ? ' acc' : ''}`);
function subRow(s) {
  const g = s.grade || {};
  const v2 = Array.isArray(g.rows);
  const wrong = (g.wrong || []).map((w) => w.no);
  const check = (g.check || []).map((c) => c.no);
  const errLine = g.error ? W.gradeErr[g.error] || W.gradeErr.failed : '';
  const line = v2 ? '' : wrong.length || check.length ? W.wrongLine(wrong.concat(check), check) : s.status === 'graded' ? W.allRight : '';
  const notes = v2 ? Object.keys(g.notes || {}).filter((k) => g.notes[k] && W.notes[k]).map((k) => W.notes[k]) : [];
  return `<div class="sub${s.status === 'needs_check' ? ' need' : ''}" data-sub="${esc(s.id)}">
    <button class="srow" aria-expanded="false"><span><b>${esc(s.name)}</b><small class="muted">${esc(W.photoN(s.photos))}${s.by_teacher ? ' · ' + esc(W.byTeacher) : ''}${v2 && g.checkN && s.status !== 'returned' ? ' · ' + esc(W.checkN(g.checkN)) : ''}</small></span><span class="${scoreCls(s)}">${esc(scoreTxt(s))}</span></button>
    <div class="scard" hidden>
      <div class="photos"><p class="muted">${esc(S.common.loading)}</p></div>
      ${errLine ? `<p class="notice">${esc(errLine)}</p>` : ''}${notes.map((n) => `<p class="notice">${esc(n)}</p>`).join('')}${line ? `<p class="wl">${esc(line)}</p>` : ''}
      ${v2 ? gradeTable(s, g) : ''}
      <textarea class="fb" rows="3" maxlength="1000" aria-label="${esc(W.feedback)}" placeholder="${esc(W.feedbackPh)}">${esc(s.feedback || g.feedback || '')}</textarea>
      <div class="fix" hidden><label>${esc(W.score)} <input class="num" type="number" min="0" max="300" data-score value="${s.score ?? ''}"></label> / <label>${esc(W.total)} <input class="num" type="number" min="1" max="300" data-total value="${s.total ?? g.total ?? ''}"></label><button class="btn small" data-savefix="${esc(s.id)}">${esc(S.common.save)}</button></div>
      <div class="acts"><button class="btn endbtn" data-send="${esc(s.id)}">${esc(s.status === 'returned' ? W.resend : W.send)}</button>${v2 ? `<button class="btn" data-refb="${esc(s.id)}">${esc(W.refb)}</button>` : `<button class="btn" data-fixopen>${esc(W.fix)}</button>${check.map((no) => `<button class="btn" data-resolve="${esc(s.id)}|${esc(no)}">${esc(W.resolve(no))}</button>`).join('')}`}<span class="muted small" data-gmsg aria-live="polite"></span></div>
    </div></div>`;
}
/** 문항별 표: 확정 점수 + 확인 필요 문항(사진 부분 + [맞음][틀림]) + 번호·학생 답·정답·결과(눌러서 바꾸기) */
function whyOf(r) {
  const base = r.result === 'check' ? W.why[r.reason] || W.why.read : r.result === 'wrong' ? r.why || '' : '';
  const alt = r.result !== 'check' || r.alt == null ? '' : r.reason === 'read' ? W.reread(r.alt) : r.reason === 'ans' ? W.resolve2(r.alt) : r.reason === 'keyamb' ? W.keyAlts(r.alt) : '';
  return [base, alt].filter(Boolean).join(' · ');
}
function gradeTable(s, g) {
  const src = g.keyed === 'text' ? W.keyText : g.keyed === 'material' ? W.keyMaterial(g.key_title || '') : W.keyNone;
  const chk = g.rows.map((r, i) => [r, i]).filter(([r]) => r.result === 'check');
  return `<div class="gsum"><b class="num">${esc(W.sumLine(g.score ?? 0, g.total ?? 0))}</b>${g.checkN ? ` <b class="acc">${esc(W.checkN(g.checkN))}</b>` : ''}<small class="muted">${esc(src)}</small></div>
    ${chk.length ? `<div class="gchk">${chk.map(([r, i]) => `<div class="gci"><button type="button" class="gcrop" data-cropbig="${i}" aria-label="${esc(W.cropOf(r.no))}"><canvas data-gcrop="${i}" width="10" height="10"></canvas></button>
      <div class="gcx"><p><b class="num">${esc(r.no)}</b> ${esc(W.colStudent)} <b>${esc(r.student || W.blankMark)}</b>${r.answer ? ` · ${esc(W.colAnswer)} <b>${esc(r.answer)}</b>` : ''}</p><p class="muted small">${esc(whyOf(r))}</p>
      <div class="acts"><button type="button" class="btn small" data-gset="${esc(s.id)}|${i}|ok">${esc(W.setOk)}</button><button type="button" class="btn small" data-gset="${esc(s.id)}|${i}|wrong">${esc(W.setWrong)}</button></div></div></div>`).join('')}</div>` : ''}
    <table class="gtab"><thead><tr><th>${esc(W.colNo)}</th><th>${esc(W.colStudent)}</th><th>${esc(W.colAnswer)}</th><th>${esc(W.colResult)}</th></tr></thead><tbody>${g.rows
      .map(
        (r, i) => `<tr class="g-${esc(r.result)}"><td class="num">${esc(r.no)}</td><td>${esc(r.result === 'blank' ? '—' : r.student || '—')}</td><td>${esc(r.answer || '?')}</td>
      <td>${r.result === 'check' ? `<b class="acc">${esc(W.res.check)}</b>` : `<button type="button" class="glink" data-gset="${esc(s.id)}|${i}|${r.result === 'ok' ? 'wrong' : 'ok'}" title="${esc(W.flip)}">${esc(W.res[r.result] || '')}${r.by === 'teacher' ? ' · ' + esc(W.byT) : ''}</button>`}${r.result === 'wrong' && r.why ? `<small class="muted"> ${esc(r.why)}</small>` : ''}</td></tr>`,
      )
      .join('')}</tbody></table>`;
}
function missRow(m) {
  return `<div class="sub nosub" data-miss="${esc(m.student_id)}"><div class="srow static"><span><b>${esc(m.name)}</b><small class="muted">${esc(W.notYet)}${m.streak >= 2 ? ' · ' + esc(S.lesson.streak(m.streak)) : ''}${m.joined ? '' : ' · ' + esc(W.noApp)}</small></span>
    <span class="mact">${m.joined ? `<button class="btn small" data-remind="${esc(m.student_id)}">${esc(W.remind)}</button>` : ''}<button class="btn small" data-upopen="${esc(m.student_id)}">${esc(W.uploadFor)}</button></span></div>
    <div class="upbox" hidden></div></div>`;
}
function qRow(q) {
  return `<div class="qrow" data-q="${esc(q.id)}"><p><b>${esc(q.name)}</b> <small class="muted">${esc(q.homework_title || '')}</small></p><p>${esc(q.text)}</p>
    ${q.photo_id ? `<button class="link" data-qphoto="${esc(q.id)}">${esc(W.qPhoto)}</button>` : ''}
    ${q.hint ? `<p class="muted">${esc(W.hintSent)}: ${esc(q.hint)}</p>` : `<textarea rows="2" maxlength="1000" data-hinttext aria-label="${esc(W.hint)}" placeholder="${esc(W.hintPh)}"></textarea><button class="btn small" data-hint="${esc(q.id)}">${esc(W.sendHint)}</button>`}</div>`;
}

/** 확인 필요 문항의 사진 부분(문항 위치 ±9%)을 그림 */
function drawCrops(card, sub, imgs) {
  const rows = sub?.grade?.rows || [];
  for (const cv of $$('canvas[data-gcrop]', card)) {
    const r = rows[Number(cv.dataset.gcrop)];
    const im = r && imgs[r.pi];
    if (!im || !im.naturalWidth) continue;
    const W0 = im.naturalWidth;
    const H0 = im.naturalHeight;
    const v = r.axis !== 'x';
    const y0 = Math.max(0, r.pos - 0.09);
    const y1 = Math.min(1, r.pos + 0.09);
    const sx = v ? 0 : Math.round(y0 * W0);
    const sy = v ? Math.round(y0 * H0) : 0;
    const sw = v ? W0 : Math.max(1, Math.round((y1 - y0) * W0));
    const sh = v ? Math.max(1, Math.round((y1 - y0) * H0)) : H0;
    const k = Math.min(1, 640 / sw);
    cv.width = Math.round(sw * k);
    cv.height = Math.round(sh * k);
    cv.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  }
}
const loadImg = (src) => new Promise((res) => {
  const im = new Image();
  im.onload = () => res(im);
  im.onerror = () => res(null);
  im.src = src;
});

async function loadPhotos(id, el, card) {
  const r = await api(`/submissions/${id}/photos`);
  if (!r.ok) return (el.innerHTML = `<p class="muted">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  if (!r.data.photos.length) return (el.innerHTML = `<p class="muted">${esc(W.noPhotos)}</p>`);
  el.innerHTML = r.data.photos.map((p, i) => `<button class="ph" data-big="${i}" aria-label="${esc(W.photoBig(i + 1))}"><img alt=""></button>`).join('');
  const srcs = await Promise.all(r.data.photos.map((p) => photoSrc(fullUrl(p.url))));
  $$('img', el).forEach((im, i) => (im.src = srcs[i]));
  if (card && $('canvas[data-gcrop]', card)) {
    const imgs = await Promise.all(srcs.map((x) => (x ? loadImg(x) : null)));
    drawCrops(card, SUBS.get(id), imgs);
    card.onclick = (e) => {
      const b = e.target.closest('[data-cropbig]');
      if (!b) return;
      const r = SUBS.get(id)?.grade?.rows?.[Number(b.dataset.cropbig)];
      if (r && srcs[r.pi]) modal(`<header class="mh"><h3>${esc(W.photoBig(r.pi + 1))}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header><img class="bigimg" alt="" src="${esc(srcs[r.pi])}">`, { wide: true });
    };
  }
  el.onclick = (e) => {
    const b = e.target.closest('[data-big]');
    if (b) modal(`<header class="mh"><h3>${esc(W.photoBig(Number(b.dataset.big) + 1))}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header><img class="bigimg" alt="" src="${esc(srcs[Number(b.dataset.big)])}">`, { wide: true });
  };
}

/** PC에서 선생님이 대신 올리기: 사진 줄이기 → 임시 주소로 올리기 → 제출(자동 채점) */
async function uploadFor(homeworkId, studentId, files, say) {
  const keys = [];
  const parts = [];
  for (const [i, f] of files.slice(0, 8).entries()) {
    say(W.uploading(i + 1, Math.min(files.length, 8)));
    const blob = await shrinkForUpload(f);
    const up = await putHomeworkPhoto(
      blob,
      async (type, size) => {
        const u = await api('/files/upload-url', { method: 'POST', body: { purpose: 'photo', content_type: type, size } });
        return u.ok ? u.data : null;
      },
      fullUrl,
    );
    if (!up) return say(S.errors.network);
    keys.push(up.key);
    for (const p of up.parts) parts.push({ of: up.key, ...p });
  }
  say(W.grading);
  const r = await api(`/homework/${homeworkId}/submissions`, { method: 'POST', body: { student_id: studentId, keys, ...(parts.length ? { parts } : {}) } });
  if (!r.ok) return say(S.errors[r.code] || S.errors.network);
  toast(W.uploaded);
  go(location.hash === '#/homework' ? '#/homework' : location.hash);
}

async function onClick(e, sel, hw) {
  const t = e.target;
  const gs = t.closest('[data-gset]');
  if (gs) {
    const [id, i, result] = gs.dataset.gset.split('|');
    gs.disabled = true;
    const r = await api(`/submissions/${id}/grade`, { method: 'POST', body: { resolve: { i: Number(i), result } } });
    if (!r.ok) {
      gs.disabled = false;
      return err(r);
    }
    reopen = id;
    return go(location.hash);
  }
  const rf = t.closest('[data-refb]');
  if (rf) {
    const card = rf.closest('.scard');
    const say = (m) => ($('[data-gmsg]', card).textContent = m);
    rf.disabled = true;
    say(W.refbDoing);
    const r = await api(`/submissions/${rf.dataset.refb}/feedback-draft`, { method: 'POST', body: {} });
    rf.disabled = false;
    if (!r.ok) return say(S.errors[r.code] || S.errors.network);
    $('.fb', card).value = r.data.feedback || '';
    const x = SUBS.get(rf.dataset.refb);
    if (x?.grade) Object.assign(x.grade, { feedback: r.data.feedback, summary: r.data.summary });
    return say(W.refbDone);
  }
  const send = t.closest('[data-send]');
  if (send) {
    const card = send.closest('.scard');
    const text = $('.fb', card).value.trim();
    if (!text) return toast(W.feedbackEmpty);
    const r = await api(`/submissions/${send.dataset.send}/feedback`, { method: 'POST', body: { text } });
    if (!r.ok) return err(r);
    toast(W.sentToast);
    return go(location.hash);
  }
  if (t.closest('[data-fixopen]')) {
    const fx = $('.fix', t.closest('.scard'));
    fx.hidden = !fx.hidden;
    return;
  }
  const sf = t.closest('[data-savefix]');
  if (sf) {
    const fx = sf.closest('.fix');
    const body = { score: Number($('[data-score]', fx).value), total: Number($('[data-total]', fx).value) };
    const r = await api(`/submissions/${sf.dataset.savefix}/grade`, { method: 'POST', body });
    if (!r.ok) return err(r);
    return go(location.hash);
  }
  const rs = t.closest('[data-resolve]');
  if (rs) {
    const [id, no] = rs.dataset.resolve.split('|');
    const m = modal(`<h3 class="mt">${esc(W.resolveAsk(no))}</h3><p class="muted">${esc(W.resolveHint)}</p><div class="acts end"><button class="btn" data-close>${esc(S.common.cancel)}</button><button class="btn" data-ok="0">${esc(W.wrongBtn)}</button><button class="btn dark" data-ok="1">${esc(W.rightBtn)}</button></div>`, { label: W.resolveAsk(no) });
    m.el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-ok]');
      if (!b) return;
      const r = await api(`/submissions/${id}/grade`, { method: 'POST', body: { resolve: { no, correct: b.dataset.ok === '1' } } });
      m.close();
      if (!r.ok) return err(r);
      go(location.hash);
    });
    return;
  }
  const rm = t.closest('[data-remind]');
  if (rm) {
    const r = await api(`/homework/${hw.id}/remind`, { method: 'POST', body: { student_id: rm.dataset.remind } });
    if (!r.ok) return err(r);
    rm.textContent = W.reminded;
    rm.disabled = true;
    return;
  }
  const up = t.closest('[data-upopen]');
  if (up) {
    const box = $('.upbox', up.closest('[data-miss]'));
    box.hidden = !box.hidden;
    if (!box.hidden && !box.dataset.ready) {
      box.dataset.ready = '1';
      box.innerHTML = '<div class="dzhost"></div><p class="muted small" aria-live="polite"></p>';
      const say = (m) => ($('p', box).textContent = m);
      dropzone($('.dzhost', box), { accept: 'image/*', label: W.dropLabel, onFiles: (files) => uploadFor(hw.id, up.dataset.upopen, files, say) });
      $('.dz', box).focus();
    }
  }
}

async function onQuestion(e) {
  const h = e.target.closest('[data-hint]');
  if (h) {
    const text = $('[data-hinttext]', h.closest('.qrow')).value.trim();
    if (!text) return toast(W.hintEmpty);
    const r = await api(`/questions/${h.dataset.hint}/hint`, { method: 'POST', body: { text } });
    if (!r.ok) return err(r);
    toast(W.hintDone);
    return go(location.hash);
  }
  const p = e.target.closest('[data-qphoto]');
  if (p) {
    const r = await api(`/questions/${p.dataset.qphoto}/photo`);
    if (!r.ok) return err(r);
    const src = await photoSrc(fullUrl(r.data.url));
    modal(`<header class="mh"><h3>${esc(W.qPhoto)}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header><img class="bigimg" alt="" src="${esc(src)}">`, { wide: true });
  }
}
