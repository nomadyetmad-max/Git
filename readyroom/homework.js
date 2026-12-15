// 숙제 모드(시안 4): 반별 탭 · 자동 채점 끝/확인 필요/안 냄 · 제출 사진 확인 · 피드백 보내기 · 고치기 · N번 직접 채점
// · 안 낸 학생 알림 · 선생님이 대신 올리기(끌어 놓기 + 고르기 + 붙여 넣기) · 학생 질문 힌트 · 다음 수업까지 준비하기
import { S } from './shared/i18n.js';
import { shrinkImage, putPhoto, photoSrc } from './shared/image.js';
import { api, fullUrl } from './api.js';
import { esc, $, $$, md, toast, modal, dropzone } from './ui.js';
import { go } from './app.js';

const W = S.hw;
const err = (r) => toast(S.errors[r.code] || S.errors.network);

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
  // 숫자는 지금 고른 숙제 기준(예전 숙제를 골라도 목록과 숫자가 맞게) — 최근 숙제면 반 탭 숫자와 같음
  const n = { graded: sel.submissions.filter((s) => s.status === 'graded').length, needs: sel.submissions.filter((s) => s.status === 'needs_check' || s.status === 'submitted').length, missing: sel.missing.length };
  main.innerHTML = `${head}${tabHtml}
    <dl class="stat3"><div><dd class="num">${n.graded}</dd><dt>${esc(W.graded)}</dt></div><div class="acc"><dd class="num">${n.needs}</dd><dt>${esc(W.needsCheck)}</dt></div><div><dd class="num">${n.missing}</dd><dt>${esc(W.missing)}</dt></div></dl>
    <div class="hwline">${sel.homeworks.length > 1 ? `<select id="hwPick" aria-label="${esc(W.pickHomework)}">${sel.homeworks.map((h) => `<option value="${esc(h.id)}" ${h.id === hw.id ? 'selected' : ''}>${esc(h.title)}</option>`).join('')}</select>` : `<b>${esc(hw.title)}</b>`}${hw.due_date ? ` <span class="muted">${esc(W.due(md(hw.due_date)))}</span>` : ''}</div>
    <div class="subs" id="subs">${sel.submissions.map(subRow).join('')}${sel.missing.map(missRow).join('')}</div>
    ${sel.questions.length ? `<section class="box"><h3>${esc(W.questions)}</h3>${sel.questions.map(qRow).join('')}</section>` : ''}
    <div class="hwfoot"><button class="btn dark wide" id="reviewPrep">${esc(W.reviewPrep)}</button><p class="muted small">${esc(W.reviewHint)}</p></div>`;
  const pick = $('#hwPick');
  if (pick) pick.onchange = () => go(`#/homework/${sel.class_id}/${pick.value}`);
  $('#reviewPrep').onclick = async () => {
    const x = await api(`/classes/${sel.class_id}/review-prep`, { method: 'POST', body: {} });
    if (!x.ok) return err(x);
    toast(W.reviewDone(md(x.data.for_date)));
  };
  const subs = $('#subs');
  const first = sel.submissions.find((s) => s.status === 'needs_check' || s.status === 'submitted');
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
    loadPhotos(s.id, card.querySelector('.photos'));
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
function subRow(s) {
  const g = s.grade || {};
  const wrong = (g.wrong || []).map((w) => w.no);
  const check = (g.check || []).map((c) => c.no);
  const errLine = g.error ? W.gradeErr[g.error] || W.gradeErr.failed : '';
  const line = wrong.length || check.length ? W.wrongLine(wrong.concat(check), check) : s.status === 'graded' ? W.allRight : '';
  return `<div class="sub${s.status === 'needs_check' ? ' need' : ''}" data-sub="${esc(s.id)}">
    <button class="srow" aria-expanded="false"><span><b>${esc(s.name)}</b><small class="muted">${esc(W.photoN(s.photos))}${s.by_teacher ? ' · ' + esc(W.byTeacher) : ''}</small></span><span class="sc num${s.status === 'needs_check' ? ' acc' : ''}">${esc(scoreTxt(s))}</span></button>
    <div class="scard" hidden>
      <div class="photos"><p class="muted">${esc(S.common.loading)}</p></div>
      ${errLine ? `<p class="notice">${esc(errLine)}</p>` : ''}${line ? `<p class="wl">${esc(line)}</p>` : ''}
      <textarea class="fb" rows="3" maxlength="1000" aria-label="${esc(W.feedback)}" placeholder="${esc(W.feedbackPh)}">${esc(s.feedback || g.feedback || '')}</textarea>
      <div class="fix" hidden><label>${esc(W.score)} <input class="num" type="number" min="0" max="300" data-score value="${s.score ?? ''}"></label> / <label>${esc(W.total)} <input class="num" type="number" min="1" max="300" data-total value="${s.total ?? g.total ?? ''}"></label><button class="btn small" data-savefix="${esc(s.id)}">${esc(S.common.save)}</button></div>
      <div class="acts"><button class="btn endbtn" data-send="${esc(s.id)}">${esc(s.status === 'returned' ? W.resend : W.send)}</button><button class="btn" data-fixopen>${esc(W.fix)}</button>${check.map((no) => `<button class="btn" data-resolve="${esc(s.id)}|${esc(no)}">${esc(W.resolve(no))}</button>`).join('')}</div>
    </div></div>`;
}
function missRow(m) {
  return `<div class="sub nosub" data-miss="${esc(m.student_id)}"><div class="srow static"><span><b>${esc(m.name)}</b><small class="muted">${esc(W.notYet)}${m.streak >= 2 ? ' · ' + esc(S.lesson.streak(m.streak)) : ''}${m.joined ? '' : ' · ' + esc(W.noApp)}</small></span>
    <span class="mact">${m.joined ? `<button class="link acc strong" data-remind="${esc(m.student_id)}">${esc(W.remind)}</button>` : ''}<button class="link" data-upopen="${esc(m.student_id)}">${esc(W.uploadFor)}</button></span></div>
    <div class="upbox" hidden></div></div>`;
}
function qRow(q) {
  return `<div class="qrow" data-q="${esc(q.id)}"><p><b>${esc(q.name)}</b> <small class="muted">${esc(q.homework_title || '')}</small></p><p>${esc(q.text)}</p>
    ${q.photo_id ? `<button class="link" data-qphoto="${esc(q.id)}">${esc(W.qPhoto)}</button>` : ''}
    ${q.hint ? `<p class="muted">${esc(W.hintSent)}: ${esc(q.hint)}</p>` : `<textarea rows="2" maxlength="1000" data-hinttext aria-label="${esc(W.hint)}" placeholder="${esc(W.hintPh)}"></textarea><button class="btn small" data-hint="${esc(q.id)}">${esc(W.sendHint)}</button>`}</div>`;
}

async function loadPhotos(id, el) {
  const r = await api(`/submissions/${id}/photos`);
  if (!r.ok) return (el.innerHTML = `<p class="muted">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  if (!r.data.photos.length) return (el.innerHTML = `<p class="muted">${esc(W.noPhotos)}</p>`);
  el.innerHTML = r.data.photos.map((p, i) => `<button class="ph" data-big="${i}" aria-label="${esc(W.photoBig(i + 1))}"><img alt=""></button>`).join('');
  const srcs = await Promise.all(r.data.photos.map((p) => photoSrc(fullUrl(p.url))));
  $$('img', el).forEach((im, i) => (im.src = srcs[i]));
  el.onclick = (e) => {
    const b = e.target.closest('[data-big]');
    if (b) modal(`<header class="mh"><h3>${esc(W.photoBig(Number(b.dataset.big) + 1))}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header><img class="bigimg" alt="" src="${esc(srcs[Number(b.dataset.big)])}">`, { wide: true });
  };
}

/** PC에서 선생님이 대신 올리기: 사진 줄이기 → 임시 주소로 올리기 → 제출(자동 채점) */
async function uploadFor(homeworkId, studentId, files, say) {
  const keys = [];
  for (const [i, f] of files.slice(0, 8).entries()) {
    say(W.uploading(i + 1, Math.min(files.length, 8)));
    const blob = await shrinkImage(f);
    const key = await putPhoto(
      blob,
      async (type, size) => {
        const u = await api('/files/upload-url', { method: 'POST', body: { purpose: 'photo', content_type: type, size } });
        return u.ok ? u.data : null;
      },
      fullUrl,
    );
    if (!key) return say(S.errors.network);
    keys.push(key);
  }
  say(W.grading);
  const r = await api(`/homework/${homeworkId}/submissions`, { method: 'POST', body: { student_id: studentId, keys } });
  if (!r.ok) return say(S.errors[r.code] || S.errors.network);
  toast(W.uploaded);
  go(location.hash === '#/homework' ? '#/homework' : location.hash);
}

async function onClick(e, sel, hw) {
  const t = e.target;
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
