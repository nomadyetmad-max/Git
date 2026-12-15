// 자료 만들기(시안 5): 1 지문 넣기(끌어 놓기·고르기·붙여 넣기·교재 탭에서) → 2 프리셋 → 3 밤사이/지금
// 오른쪽: 이번 달 남은 양(숫자는 서버 계량 /billing/plan 그대로) + 이번에 만들면 몇 쪽인지
// 생성 요청은 gen.request(작업 종류, {프리셋 번호, 지문 또는 교재 문항 번호, 선택값})만 — 양식 글은 앱에 없음
import { S } from './shared/i18n.js';
import { PLANS, PLAN_IDS, PAGES_PER_PASSAGE } from './shared/plans.js';
import { splitPassages, parseNums } from './shared/passages.js';
import { api, gen, isDemo } from './api.js';
import { esc, $, $$, toast, modal, dropzone } from './ui.js';
import { kindOf, fileText } from './pdfread.js';
import { registerAndRead } from './books.js';
import { openMaterial } from './viewer.js';

const M = S.make;
const MAX = 20;
const ORDER = ['p_main', 'p_wb', 'p_vocab', 'p_exam', 'p_make', 'p_syn', 'p_review'];
let st = null;

const nosText = (nos) => {
  // 31,32,33,34,36 → 31~34·36번
  const n = nos.map(Number);
  if (n.some((x) => !Number.isFinite(x))) return S.fmt.nos(nos.join('·'));
  const out = [];
  for (let i = 0; i < n.length; i++) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    out.push(j > i ? `${n[i]}~${n[j]}` : `${n[i]}`);
    i = j;
  }
  return S.fmt.nos(out.join('·'));
};
const total = () => st.chips.reduce((a, c) => a + c.items.length, 0);
const singleBook = () => {
  const ids = [...new Set(st.chips.map((c) => c.bookId || ''))];
  return ids.length === 1 && ids[0] ? st.books.find((b) => b.id === ids[0]) || { id: ids[0], made_main: false } : null;
};
const firstPlanWith = (preset) => PLAN_IDS.find((p) => (preset === 'p_exam' ? PLANS[p].examPapers > 0 : PLANS[p].presets.includes(preset)));

export async function makeView(main, bookId) {
  st = { chips: [], preset: 'p_main', plan: 'free', usage: null, books: [], busy: false, main };
  main.innerHTML = `<div class="crumb">${esc(M.crumb)}</div><h1 class="ptitle big">${esc(S.shell.nav.make)}</h1>
    <div class="mk">
      <div class="mkl">
        <section class="step"><h2><span class="sn">1</span>${esc(M.step1)}</h2>
          <div id="mkDz" class="dz big"></div>
          <div class="acts"><button class="btn small" id="mkBook">${esc(M.fromBook)}</button><button class="btn small" id="mkPasteOpen">${esc(M.pasteOpen)}</button><span class="muted small" id="mkSay" aria-live="polite"></span></div>
          <div id="mkPaste" hidden><textarea id="mkPasteText" rows="5" placeholder="${esc(M.pastePh)}" aria-label="${esc(M.pasteOpen)}"></textarea><button class="btn small" id="mkPasteAdd">${esc(M.pasteAdd)}</button></div>
          <div class="chips" id="mkChips"></div></section>
        <section class="step"><h2><span class="sn">2</span>${esc(M.step2)}</h2><div class="presets" id="mkPresets" role="radiogroup" aria-label="${esc(M.step2)}"></div>
          <details class="opts"><summary>${esc(M.opts)}</summary>
            <div class="row3"><label class="field"><span>${esc(S.books.grade)}</span><input id="mkGrade" maxlength="10" placeholder="${esc(S.classes.gradePh)}"></label>
              <label class="field"><span>${esc(M.difficulty)}</span><select id="mkDiff">${Object.entries(M.diff).map(([k, v]) => `<option value="${k}" ${k === 'mid' ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
              <label class="field"><span>${esc(S.viewer.top)}</span><input type="number" id="mkTop" min="18" max="35" value="18"></label>
              <label class="field"><span>${esc(S.viewer.bottom)}</span><input type="number" id="mkBot" min="18" max="35" value="18"></label>
              <label class="field"><span>${esc(S.viewer.ul)}</span><input type="range" id="mkUl" min="0.05" max="0.5" step="0.01" value="0.18"></label></div>
            <label class="field"><span>${esc(M.request)}</span><input id="mkReq" maxlength="300" placeholder="${esc(M.requestPh)}"></label></details></section>
        <section class="step"><h2><span class="sn">3</span>${esc(M.step3)}</h2>
          <div class="acts"><button class="btn dark" id="mkNight">${esc(M.night)}</button><button class="btn" id="mkNow">${esc(M.now)}</button><span class="muted" id="mkNowNote"></span></div>
          ${isDemo() ? `<p class="muted small">${esc(S.demo.makeNote)}</p>` : ''}<p class="err" id="mkErr"></p></section>
        <section class="step list"><h2>${esc(M.list)}</h2><div id="mkList"></div></section>
      </div>
      <aside class="mkr" id="mkSide"></aside>
    </div>`;
  const say = (t) => ($('#mkSay').textContent = t);
  dropzone($('#mkDz'), {
    accept: 'application/pdf,image/jpeg,image/png,image/webp,.docx,.hwpx,.hwp,.txt,text/plain',
    label: M.drop,
    sub: M.dropSub,
    pick: S.common.pickFile,
    onFiles: (files) => addFiles(files, say),
    onText: (t) => addText(t, M.chipPaste),
  });
  $('#mkBook').onclick = () => pickFromBook(null);
  $('#mkPasteOpen').onclick = () => {
    $('#mkPaste').hidden = !$('#mkPaste').hidden;
    if (!$('#mkPaste').hidden) $('#mkPasteText').focus();
  };
  $('#mkPasteAdd').onclick = () => {
    addText($('#mkPasteText').value, M.chipPaste);
    $('#mkPasteText').value = '';
    $('#mkPaste').hidden = true;
  };
  $('#mkChips').onclick = (e) => {
    const b = e.target.closest('[data-chip]');
    if (!b) return;
    st.chips = st.chips.filter((c) => c.id !== b.dataset.chip);
    paint();
  };
  $('#mkPresets').onchange = (e) => {
    if (e.target.name === 'preset') {
      st.preset = e.target.value;
      paint();
    }
  };
  $('#mkNight').onclick = () => submit('night');
  $('#mkNow').onclick = () => submit('now');
  await Promise.all([loadUsage(), loadBooks(), loadList()]);
  if (!main.isConnected) return;
  paint();
  if (bookId) pickFromBook(bookId);
}

async function loadUsage() {
  const r = await api('/billing/plan', { cache: true });
  if (r.ok) {
    st.plan = r.data.plan;
    st.usage = r.data.usage;
  }
}
async function loadBooks() {
  const r = await api('/books', { cache: true });
  st.books = r.ok ? r.data.books : [];
}

// ---------------- 1. 지문 넣기 ----------------
function addChip(chip) {
  const room = MAX - total();
  if (room <= 0) return toast(M.tooManyP(MAX));
  if (chip.items.length > room) {
    toast(M.tooManyP(MAX));
    chip.items = chip.items.slice(0, room);
    chip.label = chip.bookId ? M.chipBook(chip.title, nosText(chip.items.map((i) => i.no))) : chip.label;
  }
  st.chips.push({ id: Math.random().toString(36).slice(2), ...chip });
  $('#mkErr').textContent = '';
  paint();
}
function addText(text, label) {
  const ps = splitPassages(text).filter((p) => p.text.length >= 20);
  if (!ps.length) return toast(M.fileFail(''));
  addChip({ kind: 'text', label: typeof label === 'function' ? label(ps.length) : label, items: ps.map((p) => ({ no: p.no, text: p.text })) });
}
async function addFiles(files, say) {
  const books = files.filter((f) => ['pdf', 'image'].includes(kindOf(f)));
  for (const f of files) {
    const k = kindOf(f);
    if (k === 'hwp') toast(M.hwpOld);
    if (!['docx', 'hwpx', 'text'].includes(k)) continue;
    const t = await fileText(f).catch(() => '');
    const ps = splitPassages(t).filter((p) => p.text.length >= 20);
    if (!ps.length) toast(M.fileFail(f.name));
    else addChip({ kind: 'text', label: M.chipFile(f.name, ps.length), items: ps.map((p) => ({ no: p.no, text: p.text })) });
  }
  if (!books.length) return;
  // PDF·사진은 교재로 등록해 번호별 지문으로 나눔(교재 탭에도 남음)
  const pdfs = books.filter((f) => kindOf(f) === 'pdf');
  const groups = pdfs.length ? pdfs.map((p) => [p]) : [books];
  for (const g of groups) {
    say(M.readingBook);
    const out = await registerAndRead(g, { grade: $('#mkGrade').value.trim() }, say);
    if (!out) continue;
    await loadBooks();
    const r = await api(`/books/${out.bookId}`);
    if (!r.ok) continue;
    const items = r.data.items.slice(0, MAX);
    say(M.bookAdded(r.data.book.title, r.data.items.length));
    if (items.length) addChip({ kind: 'book', bookId: out.bookId, title: r.data.book.title, label: M.chipBook(r.data.book.title, nosText(items.map((i) => i.no))), items });
  }
}

/** 교재 탭에서 고르기: 교재 → 번호(범위 글 또는 체크) */
async function pickFromBook(bookId) {
  if (!st.books.length) await loadBooks();
  if (!st.books.length) {
    modal(`<header class="mh"><h3>${esc(M.pickTitle)}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header><p class="empty">${esc(M.noBooks)} <a class="btn small" href="#/books">${esc(M.toBooks)}</a></p>`);
    return;
  }
  const m = modal(
    `<header class="mh"><h3>${esc(M.pickTitle)}</h3><button class="btn small" data-close>${esc(S.common.close)}</button></header>
    <div class="row2"><label class="field"><span>${esc(M.pickBook)}</span><select id="pkBook">${st.books.map((b) => `<option value="${esc(b.id)}" ${b.id === bookId ? 'selected' : ''}>${esc(b.title)} (${b.items})</option>`).join('')}</select></label>
      <label class="field"><span>${esc(M.pickRange)}</span><input id="pkRange" placeholder="${esc(M.pickRangePh)}"></label></div>
    <div class="acts"><button class="link" id="pkAll">${esc(M.pickAll)}</button><button class="link" id="pkNone">${esc(M.pickNone)}</button></div>
    <div class="pklist" id="pkList"></div>
    <div class="acts end"><button class="btn" data-close>${esc(S.common.cancel)}</button><button class="btn dark" id="pkAdd">${esc(M.pickAdd(0))}</button></div>`,
    { wide: true, label: M.pickTitle },
  );
  const el = m.el;
  let items = [];
  let cur = null;
  const count = () => ($('#pkAdd', el).textContent = M.pickAdd($$('[data-it]:checked', el).length));
  let seq = 0;
  const load = async () => {
    const my = ++seq;
    const r = await api(`/books/${$('#pkBook', el).value}`);
    if (!r.ok || my !== seq) return; // 교재를 빨리 바꿨으면 늦게 온 앞 교재 목록은 버림
    cur = r.data.book;
    items = r.data.items;
    $('#pkList', el).innerHTML = items.map((it) => `<label class="check pk"><input type="checkbox" data-it="${esc(it.id)}" data-no="${esc(it.no)}"> <b class="num">${esc(it.no)}</b> <span class="muted">${esc(it.orig_type || '')}</span> <span class="pkt">${esc(it.text.slice(0, 70))}</span></label>`).join('');
    byRange();
  };
  const byRange = () => {
    const v = $('#pkRange', el).value;
    if (v.trim()) {
      const want = new Set(parseNums(v));
      $$('[data-it]', el).forEach((c) => (c.checked = want.has(c.dataset.no)));
    }
    count();
  };
  $('#pkBook', el).onchange = load;
  $('#pkList', el).onchange = count;
  $('#pkRange', el).oninput = byRange;
  $('#pkAll', el).onclick = () => ($$('[data-it]', el).forEach((c) => (c.checked = true)), count());
  $('#pkNone', el).onclick = () => ($$('[data-it]', el).forEach((c) => (c.checked = false)), count());
  $('#pkAdd', el).onclick = () => {
    const ids = new Set($$('[data-it]:checked', el).map((c) => c.dataset.it));
    const pick = items.filter((i) => ids.has(i.id));
    if (!pick.length) return;
    // 같은 교재 칩이 있으면 합침(같은 문항은 한 번만)
    const ex = st.chips.find((c) => c.bookId === cur.id);
    if (ex) {
      const have = new Set(ex.items.map((i) => i.id));
      ex.items = [...ex.items, ...pick.filter((i) => !have.has(i.id))].slice(0, MAX);
      ex.items.sort((a, b) => items.findIndex((x) => x.id === a.id) - items.findIndex((x) => x.id === b.id));
      ex.label = M.chipBook(cur.title, nosText(ex.items.map((i) => i.no)));
      paint();
    } else addChip({ kind: 'book', bookId: cur.id, title: cur.title, label: M.chipBook(cur.title, nosText(pick.map((i) => i.no))), items: pick });
    if (!$('#mkGrade').value && cur.grade) $('#mkGrade').value = cur.grade;
    m.close();
  };
  await load(); // 버튼은 먼저 연결해 두고 목록을 불러옴(빨리 눌러도 동작)
}

// ---------------- 그리기 ----------------
function presetRow(p) {
  const [name, desc] = M.presets[p];
  const u = st.usage;
  let ok = true;
  let right = '';
  let note = desc;
  if (p === 'p_exam') {
    const lim = u?.exam_paper.limit ?? 0;
    ok = lim > 0;
    right = ok ? M.examLeft(Math.max(0, lim - u.exam_paper.used)) : M.fromPlan(S.planShort[firstPlanWith(p)]);
    const sb = singleBook();
    if (ok && st.chips.length && !sb) note = M.examNeedBook;
    else if (ok && sb && !sb.made_main) note = M.examNeedMain;
  } else {
    ok = !!u?.presets.includes(p);
    const first = firstPlanWith(p);
    right = ok ? S.planShort[st.plan] : first === 'premium' ? S.planShort[first] : M.fromPlan(S.planShort[first]);
    if (!ok && first === 'premium') note = M.onlyPlan(S.planShort[first]);
  }
  return `<label class="prow2${ok ? '' : ' off'}"><input type="radio" name="preset" value="${p}" ${st.preset === p ? 'checked' : ''} ${ok ? '' : 'disabled'}>
    <span><b>${esc(name)}</b><small>${esc(note)}</small></span><span class="pr">${esc(right)}</span></label>`;
}

function bar(label, used, limit, unit, accent) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return `<div class="bar${accent ? ' acc' : ''}"><div class="bl"><span>${esc(label)}</span><span class="num"><b data-used>${used.toLocaleString('ko-KR')}</b> / <span data-limit>${limit == null ? '—' : limit.toLocaleString('ko-KR')}</span>${esc(unit)}</span></div>
    <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="${limit ?? 0}" aria-valuenow="${used}" aria-label="${esc(label)}"><i style="width:${pct}%"></i></div></div>`;
}

function side() {
  const u = st.usage;
  if (!u) return `<p class="muted">${esc(S.errors.network)}</p>`;
  const nextM = ((Number(u.period.slice(5, 7)) % 12) + 1);
  const names = u.presets.map((p) => M.short[p]).join(' + ');
  const p = st.preset;
  const n = total();
  let est = '';
  if (p === 'p_exam') {
    const left = (u.exam_paper.limit ?? 0) - u.exam_paper.used;
    est = `<div class="est" id="mkEst"><p class="muted">${esc(M.estExam(Math.max(0, left - (n ? 1 : 0))))}</p></div>`;
  } else if (u.presets.includes(p)) {
    const per = PAGES_PER_PASSAGE[p];
    const pages = n * per;
    const perUsed = u.pages.by_preset[p] || 0;
    const left = Math.min(u.pages.limit - u.pages.used, u.pages.per_preset_limit - perUsed) - pages;
    est = `<div class="est" id="mkEst"><p>${esc(M.est(pages)).replace(String(pages), `<b class="num">${pages}</b>`)}</p><p class="muted">${esc(M.estSub(n, per, Math.max(0, left)))}</p>${left < 0 ? `<p class="err">${esc(M.over)}</p>` : ''}</div>`;
  }
  const perUsed = u.pages.by_preset[p] || 0;
  const near = u.pages.per_preset_limit && perUsed / u.pages.per_preset_limit >= 0.8;
  return `<h3>${esc(M.left)}</h3><p class="muted">${esc(M.refill(S.planShort[st.plan], nextM))}</p>
    <div id="mkBars">
    ${bar(M.barTotal(names), u.pages.used, u.pages.limit, M.unitPage)}
    ${u.presets.includes(p) && u.presets.length > 1 ? bar(M.barPreset(M.short[p], near), perUsed, u.pages.per_preset_limit, M.unitPage, near) : ''}
    ${bar(M.barExam, u.exam_paper.used, u.exam_paper.limit, M.unitTimes)}
    ${bar(M.barGrade, u.grade_photo.used, u.grade_photo.limit, M.unitPhoto)}</div>
    ${est}
    <p class="muted small">${esc(M.regenNote)}<br>${esc(M.planNote1)}<a class="link" href="#/plan">${esc(M.planLink)}</a>${esc(M.planNote2)}</p>`;
}

function paint() {
  if (!st || !document.getElementById('mkChips')) return;
  $('#mkChips').innerHTML = st.chips.length
    ? `<span class="muted">${esc(M.inLabel)}</span>${st.chips.map((c) => `<span class="srcchip">${esc(c.label)}<button class="x" data-chip="${esc(c.id)}" aria-label="${esc(M.chipRemove(c.label))}">×</button></span>`).join('')}`
    : `<span class="muted">${esc(M.none)}</span>`;
  const sel = ORDER.find((p) => p === st.preset);
  if (!sel) st.preset = 'p_main';
  $('#mkPresets').innerHTML = ORDER.map(presetRow).join('');
  $('#mkSide').innerHTML = side();
  const lim = PLANS[st.plan];
  $('#mkNowNote').textContent = M.nowNote(lim.nowPerDay, !!lim.nowLifetimeOnly);
}

// ---------------- 3. 만들기 ----------------
function payload() {
  const sb = singleBook();
  const options = {
    grade: $('#mkGrade').value.trim() || undefined,
    difficulty: $('#mkDiff').value,
    print: { marginTopMm: Number($('#mkTop').value), marginBottomMm: Number($('#mkBot').value), underlineOffsetEm: Number($('#mkUl').value) },
  };
  const request = $('#mkReq').value.trim() || undefined;
  if (sb) return { source: { book_id: sb.id, item_ids: st.chips.flatMap((c) => c.items.map((i) => i.id)) }, options, request };
  const passages = st.chips.flatMap((c) => c.items.map((i) => ({ no: String(i.no), text: i.text, orig_type: i.orig_type || undefined })));
  const seen = new Set();
  for (const p of passages) {
    if (seen.has(p.no)) return { dup: p.no };
    seen.add(p.no);
  }
  return { passages, options, request };
}

async function submit(when) {
  const errEl = $('#mkErr');
  errEl.textContent = '';
  if (!total()) return (errEl.textContent = M.needInput);
  if (st.busy) return;
  const p = payload();
  if (p.dup) return (errEl.textContent = S.books.dupNo(p.dup));
  const kind = st.preset === 'p_exam' ? 'exam_paper' : 'material';
  st.busy = true;
  $$('#mkNight, #mkNow').forEach((b) => (b.disabled = true));
  if (when === 'now') errEl.textContent = M.making;
  const r = await gen.request(kind, { preset: st.preset, ...p, when });
  st.busy = false;
  $$('#mkNight, #mkNow').forEach((b) => (b.disabled = false));
  if (!r.ok) return (errEl.textContent = S.errors[r.code] || S.errors.network);
  const j = r.data.job;
  errEl.textContent = '';
  if (when === 'night') toast(M.queued);
  else toast(j.status === 'done' ? M.madeNow : M.failed);
  await Promise.all([loadUsage(), loadList(), loadBooks()]);
  paint();
  if (j.status === 'done' && j.material) openMaterial(j.material.id, { title: j.material.title, regenFree: true, onChange: refresh });
}

async function refresh() {
  await Promise.all([loadUsage(), loadList()]);
  paint();
}
// 시연: 밤사이 만들기가 몇 초 뒤 끝나면 목록·남은 양을 새로 그림
window.addEventListener('rr-demo-change', () => {
  if (st && document.getElementById('mkList')) refresh();
});

async function loadList() {
  const el = document.getElementById('mkList');
  if (!el) return;
  const r = await gen.list();
  const jobs = r.ok ? r.data.jobs : [];
  el.innerHTML = jobs.length
    ? `<table class="tbl jobs"><tbody>${jobs
        .map(
          (j) => `<tr><td><b>${esc(j.material?.title || M.presets[j.preset]?.[0] || j.preset)}</b><small class="muted"> ${esc(M.short[j.preset] || '')} · ${esc(nosText(j.nos))}</small></td>
        <td class="${j.status === 'done' ? 'ok' : j.status === 'failed' ? 'acc' : 'muted'}">${esc(M.st[j.status] || j.status)}${j.material ? ` <span class="num muted">${j.material.pages}${esc(M.unitPage)}</span>` : ''}</td>
        <td>${j.material ? `<button class="btn small" data-open="${esc(j.material.id)}" data-title="${esc(j.material.title)}" data-free="${j.regen_free ? 1 : ''}">${esc(M.open)}</button>` : ''}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : `<p class="empty">${esc(M.listEmpty)}</p>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-open]');
    if (b) openMaterial(b.dataset.open, { title: b.dataset.title, regenFree: !!b.dataset.free, onChange: refresh });
  };
}
