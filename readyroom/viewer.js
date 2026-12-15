// 만든 자료 미리보기 창: 인쇄(앱 안 인쇄 창 — PDF로 저장도 여기서) · PDF 받기(서버 PDF가 있을 때) · 인쇄 설정(여백·밑줄 높이, 다시 그리기)
// · 다시 만들기(1번 무료) · 수업 준비에 붙이기. 자료는 서버가 만든 완성본(HTML/PDF)만 받습니다.
import { S } from './shared/i18n.js';
import { api, fullUrl } from './api.js';
import { esc, $, toast, modal, ask, md } from './ui.js';

const V = S.viewer;
const err = (r) => toast(S.errors[r.code] || S.errors.network);

async function loadHtml(url) {
  try {
    const r = await fetch(fullUrl(url));
    return r.ok ? await r.text() : '';
  } catch {
    return '';
  }
}

/** 자료 열기. opts: {title, regenFree, onChange} */
export async function openMaterial(materialId, opts = {}) {
  const [u, pr] = await Promise.all([api(`/materials/${materialId}/url`), api('/prep')]);
  if (!u.ok) return err(u);
  const preps = pr.ok ? pr.data.prep.filter((p) => p.status !== 'ready' || p.material?.id !== materialId) : [];
  const print = u.data.print || { marginTopMm: 18, marginBottomMm: 18, underlineOffsetEm: 0.18 };
  const m = modal(
    `<header class="mh"><h3>${esc(opts.title || '')}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header>
    <div class="vbar">
      <button class="btn small dark" id="vPrint">${esc(V.print)}</button>
      <button class="btn small" id="vPdf">${esc(V.pdf)}</button>
      ${u.data.remakable ? `<button class="btn small" id="vRemake">${esc(opts.regenFree ? V.remakeFree : V.remake)}</button>` : ''}
      ${preps.length ? `<span class="vatt"><select id="vPrep" aria-label="${esc(V.attach)}"><option value="">${esc(V.attachPh)}</option>${preps.map((p) => `<option value="${esc(p.id)}">${esc(md(p.for_date))} ${esc(p.class_name)}</option>`).join('')}</select><button class="btn small" id="vAttach">${esc(V.attach)}</button></span>` : ''}
    </div>
    <details class="vset"><summary>${esc(V.printSet)}</summary>
      <div class="row3"><label class="field"><span>${esc(V.top)}</span><input type="number" id="vTop" min="18" max="35" step="1" value="${esc(print.marginTopMm)}"></label>
      <label class="field"><span>${esc(V.bottom)}</span><input type="number" id="vBot" min="18" max="35" step="1" value="${esc(print.marginBottomMm)}"></label>
      <label class="field"><span>${esc(V.ul)} <b class="num" id="vUlN">${esc(print.underlineOffsetEm)}</b></span><input type="range" id="vUl" min="0.05" max="0.5" step="0.01" value="${esc(print.underlineOffsetEm)}"></label></div>
      <p class="muted small">${esc(V.ulHint)}</p><button class="btn small" id="vApply">${esc(V.apply)}</button></details>
    <p class="muted small" id="vSay" aria-live="polite">${esc(V.loading)}</p>
    <iframe class="vframe" id="vFrame" title="${esc(opts.title || '')}" sandbox="allow-same-origin allow-modals"></iframe>`,
    { wide: true, label: opts.title || V.print },
  );
  const el = m.el;
  el.querySelector('.mbox').classList.add('viewer');
  const frame = $('#vFrame', el);
  const say = (t) => ($('#vSay', el).textContent = t);
  const show = async (url) => {
    frame.srcdoc = (await loadHtml(url)) || `<p>${esc(S.errors.network)}</p>`;
    say('');
  };
  await show(u.data.url);
  $('#vPrint', el).onclick = () => frame.contentWindow?.print();
  $('#vPdf', el).onclick = async () => {
    const p = await api(`/materials/${materialId}/url?type=pdf`);
    if (!p.ok) return say(V.noPdf);
    window.open(fullUrl(p.data.url), '_blank', 'noopener');
  };
  $('#vUl', el).oninput = (e) => ($('#vUlN', el).textContent = e.target.value);
  $('#vApply', el).onclick = async () => {
    const body = { print: { marginTopMm: Number($('#vTop', el).value), marginBottomMm: Number($('#vBot', el).value), underlineOffsetEm: Number($('#vUl', el).value) } };
    const r = await api(`/materials/${materialId}/render`, { method: 'POST', body });
    if (!r.ok) return err(r);
    $('#vTop', el).value = r.data.print.marginTopMm; // 18mm 아래는 18로
    $('#vBot', el).value = r.data.print.marginBottomMm;
    await show(r.data.url);
    toast(V.applied);
  };
  const rb = $('#vRemake', el);
  if (rb) rb.onclick = async () => {
    let r = await api(`/materials/${materialId}/remake`, { method: 'POST', body: { when: 'now' } });
    if (!r.ok && r.code === 'regen_used') {
      if (!(await ask({ title: V.remakeAsk, ok: V.remakeOk }))) return;
      r = await api(`/materials/${materialId}/remake`, { method: 'POST', body: { when: 'now', confirm_paid: true } });
    }
    if (!r.ok) return err(r);
    m.close();
    toast(r.data.job.status === 'done' ? V.remade : S.make.st[r.data.job.status] || '');
    opts.onChange?.();
    if (r.data.job.material) openMaterial(r.data.job.material.id, { title: r.data.job.material.title, regenFree: false, onChange: opts.onChange });
  };
  const at = $('#vAttach', el);
  if (at)
    at.onclick = async () => {
      const pid = $('#vPrep', el).value;
      if (!pid) return toast(V.attachPh);
      const r = await api(`/prep/${pid}/attach`, { method: 'POST', body: { material_id: materialId } });
      if (!r.ok) return err(r);
      toast(V.attached);
      opts.onChange?.();
    };
  return m;
}
