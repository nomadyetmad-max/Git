// 교재 탭: 교재 등록(끌어 놓기·고르기·붙여 넣기) → 쪽 글 읽기(pdf.js) → 문항 인식(gen ocr_book, 몇 쪽씩) → 확인·고치기 → 쓰는 반
// 생성은 gen.readBook(작업 종류 ocr_book)으로만 — 앱에는 인식 양식 글이 없습니다.
import { S } from './shared/i18n.js';
import { shrinkImage } from './shared/image.js';
import { api, gen, uploadFile } from './api.js';
import { esc, $, $$, toast, ask, dropzone } from './ui.js';
import { openPdf, kindOf } from './pdfread.js';
import { go } from './app.js';

const B = S.books;
const err = (r) => toast(S.errors[r.code] || S.errors.network);
const CHUNK = { text: 10, images: 4 };
const MAX_PAGES = 200;
const MIN_TEXT = 40; // 이보다 글자가 적은 쪽은 스캔으로 보고 그림으로 읽음
const baseName = (n) => String(n || '').replace(/\.[^.]+$/, '').slice(0, 80) || S.books.colTitle;

/**
 * 교재 등록 + 읽기(교재 탭·자료 만들기 공통)
 * files: PDF 하나 또는 쪽 사진 여러 장 / meta: {title, grade, class_ids} / say: 진행 글
 * → {bookId, total} 또는 null
 */
export async function registerAndRead(files, meta, say) {
  const pdf = files.find((f) => kindOf(f) === 'pdf');
  const imgs = pdf ? [] : files.filter((f) => kindOf(f) === 'image');
  if (!pdf && !imgs.length) return null;
  let doc = null;
  if (pdf) {
    try {
      doc = await openPdf(pdf);
    } catch {
      say(B.pdfFail);
      return null;
    }
  }
  const pages = doc ? doc.pages : imgs.length;
  const c = await api('/books', { method: 'POST', body: { title: meta.title || baseName((pdf || imgs[0]).name), grade: meta.grade || undefined, pages, class_ids: meta.class_ids || [] } });
  if (!c.ok) {
    err(c);
    say(S.errors[c.code] || S.errors.network);
    doc?.close();
    return null;
  }
  const bookId = c.data.id;
  const n = Math.min(pages, MAX_PAGES);
  if (pages > MAX_PAGES) toast(B.tooMany(MAX_PAGES));
  let tx = [];
  let im = [];
  let total = 0;
  let saidScan = false;
  const flush = async (last) => {
    if (!tx.length && !im.length) return true;
    const r = await gen.readBook({ book_id: bookId, pages: tx, images: im, last });
    tx = [];
    im = [];
    if (!r.ok) return false;
    total = r.data.items_total;
    return true;
  };
  let ok = true;
  for (let i = 1; i <= n && ok; i++) {
    say(B.reading(i, n));
    if (doc) {
      const t = await doc.text(i);
      if (t.length >= MIN_TEXT) tx.push({ page: i, text: t.slice(0, 20000) });
      else {
        if (!saidScan) toast(B.noText);
        saidScan = true;
        const key = await uploadFile(await doc.image(i), 'book', 'image/jpeg');
        if (key) im.push({ page: i, key });
      }
    } else {
      say(B.uploading(i, n));
      const blob = await shrinkImage(imgs[i - 1]);
      const key = await uploadFile(blob, 'book', ['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) ? blob.type : 'image/jpeg');
      if (key) im.push({ page: i, key });
    }
    if (tx.length >= CHUNK.text || im.length >= CHUNK.images) ok = await flush(i === n);
  }
  if (ok) ok = await flush(true);
  doc?.close();
  say(ok ? B.readDone(total) : B.readFail);
  return { bookId, total, ok };
}

// ---------------- 교재 목록 ----------------
export async function booksView(main, id) {
  if (id) return bookDetail(main, id);
  const [r, cr] = await Promise.all([api('/books', { cache: true }), api('/classes', { cache: true })]);
  if (!main.isConnected) return; // 그사이 다른 화면으로 감
  if (!r.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const classes = cr.ok ? cr.data.classes : [];
  const list = r.data.books;
  const row = (b) => `<tr><td><a href="#/books/${esc(b.id)}"><b>${esc(b.title)}</b></a>${b.grade ? ` <small class="muted">${esc(b.grade)}</small>` : ''}</td>
    <td class="num">${b.items}</td><td><span class="${b.status === 'review' || b.status === 'reading' ? 'acc' : b.status === 'ready' ? 'ok' : ''}">${esc(B.st[b.status] || b.status)}</span>${b.made_main ? ` <small class="muted">· ${esc(B.madeMain)}</small>` : ''}</td>
    <td>${esc(b.classes.map((c) => c.name).join(', ') || '—')}</td></tr>`;
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.groupPrep)}</div><h1 class="ptitle">${esc(S.shell.nav.books)}</h1>
    <p class="muted">${esc(B.hint)}</p>
    <section class="reg">
      <div id="bkDz" class="dz big"></div>
      <div class="regf"><label class="field"><span>${esc(B.title)}</span><input id="bkTitle" maxlength="80" placeholder="${esc(B.titlePh)}"></label>
        <label class="field"><span>${esc(B.grade)}</span><input id="bkGrade" maxlength="20" placeholder="${esc(S.classes.gradePh)}"></label>
        <div class="field"><span>${esc(B.classes)}</span><div class="ckl">${classes.length ? classes.map((c) => `<label class="check"><input type="checkbox" data-cls="${esc(c.id)}"> ${esc(c.name)}</label>`).join('') : `<small class="muted">${esc(B.noClasses)}</small>`}</div></div></div>
      <p class="muted say" id="bkSay" aria-live="polite"></p>
    </section>
    <div class="h3row"><h3>${esc(S.shell.nav.books)}</h3><span class="muted num">${esc(B.count(r.data.used, r.data.limit))}</span></div>
    ${list.length ? `<table class="tbl books"><thead><tr><th>${esc(B.colTitle)}</th><th>${esc(B.colItems)}</th><th>${esc(B.colState)}</th><th>${esc(B.colClasses)}</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>` : `<div class="empty">${esc(B.empty)}</div>`}`;
  const say = (t) => ($('#bkSay').textContent = t);
  dropzone($('#bkDz'), {
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    label: B.drop,
    sub: B.dropSub,
    onFiles: async (files) => {
      const meta = { title: $('#bkTitle').value.trim(), grade: $('#bkGrade').value.trim(), class_ids: $$('[data-cls]:checked').map((x) => x.dataset.cls) };
      const out = await registerAndRead(files, meta, say);
      if (out) go(`#/books/${out.bookId}`);
    },
  });
}

// ---------------- 교재 하나: 인식 결과 확인·고치기, 쓰는 반 ----------------
async function bookDetail(main, id) {
  const [r, cr] = await Promise.all([api(`/books/${id}`), api('/classes', { cache: true })]);
  if (!main.isConnected) return; // 그사이 다른 화면으로 감
  if (!r.ok) return (main.innerHTML = `<p class="empty">${esc(S.errors[r.code] || S.errors.network)} <a class="btn small" href="#/books">${esc(B.back)}</a></p>`);
  const { book, classes: linked } = r.data;
  let items = r.data.items.map((x) => ({ ...x }));
  const classes = cr.ok ? cr.data.classes : [];
  const on = new Set(linked.map((c) => c.id));
  const mainN = book.made?.p_main || 0;
  const other = Object.entries(book.made || {}).reduce((a, [k, v]) => a + (k === 'p_main' ? 0 : v), 0);
  main.innerHTML = `<div class="crumb"><a class="link muted" href="#/books">${esc(B.back)}</a></div>
    <div class="headrow"><div><h1 class="ptitle">${esc(book.title)}</h1><p class="muted">${esc([book.grade, B.st[book.status], mainN || other ? B.madeLine(mainN, other) : ''].filter(Boolean).join(' · '))}</p></div>
      <a class="btn dark" href="#/make/${esc(book.id)}" id="toMake">${esc(B.toMake)}</a></div>
    ${book.mine ? `<section class="box"><h3>${esc(B.classes)}</h3><div class="ckl">${classes.length ? classes.map((c) => `<label class="check"><input type="checkbox" data-cls="${esc(c.id)}" ${on.has(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('') : `<small class="muted">${esc(B.noClasses)}</small>`}</div>
      ${classes.length ? `<button class="btn small" id="clsSave">${esc(B.saveClasses)}</button>` : ''}</section>` : ''}
    <section class="box"><div class="h3row"><h3>${esc(B.review)} <span class="num muted">${items.length}</span></h3>${book.mine ? `<button class="link muted" id="bkArchive">${esc(B.archive)}</button>` : ''}</div>
      <p class="muted">${esc(B.reviewHint)}</p>
      <div id="items"></div>
      ${book.mine ? `<div class="acts"><button class="btn small" id="addItem">${esc(B.addItem)}</button><span class="grow"></span><button class="btn" id="saveItems">${esc(B.saveItems)}</button><button class="btn dark" id="doneItems">${esc(B.done)}</button></div>` : ''}
      <p class="err" id="itErr"></p></section>`;
  const ro = book.mine ? '' : 'readonly';
  const paint = () => {
    $('#items').innerHTML = items
      .map(
        (it, i) => `<div class="item${it.check_note ? ' chk' : ''}" data-i="${i}">
        <div class="ihead"><label><span class="sr">${esc(B.no)}</span><input class="no num" data-f="no" value="${esc(it.no)}" maxlength="10" aria-label="${esc(B.no)}" ${ro}></label>
          <input class="ot" data-f="orig_type" value="${esc(it.orig_type || '')}" maxlength="20" placeholder="${esc(B.origPh)}" aria-label="${esc(B.origType)}" ${ro}>
          ${it.page ? `<small class="muted num">${esc(B.page(it.page))}</small>` : ''}${it.check_note ? `<small class="acc">${esc(B.checkNote)}: ${esc(it.check_note)}</small>` : ''}
          <span class="grow"></span>${book.mine ? `<button class="link muted" data-rm="${i}">${esc(B.removeItem)}</button>` : ''}</div>
        <textarea data-f="text" rows="3" maxlength="12000" aria-label="${esc(B.text)} ${esc(it.no)}" ${ro}>${esc(it.text)}</textarea></div>`,
      )
      .join('');
  };
  paint();
  if (!book.mine) return;
  $('#items').addEventListener('input', (e) => {
    const box = e.target.closest('[data-i]');
    if (box && e.target.dataset.f) items[Number(box.dataset.i)][e.target.dataset.f] = e.target.value;
  });
  $('#items').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    items.splice(Number(b.dataset.rm), 1);
    paint();
  });
  $('#addItem').onclick = () => {
    const last = Number(items[items.length - 1]?.no) || 0;
    items.push({ id: null, no: String(last + 1), text: '', orig_type: '' });
    paint();
    $$('#items textarea').pop()?.focus();
  };
  const save = async (done) => {
    $('#itErr').textContent = '';
    const seen = new Set();
    for (const it of items) {
      const no = String(it.no).trim();
      if (seen.has(no)) return ($('#itErr').textContent = B.dupNo(no)); // 같은 번호 두 번 금지
      seen.add(no);
    }
    const body = { items: items.filter((it) => String(it.text).trim()).map((it) => ({ id: it.id || undefined, no: String(it.no).trim(), text: it.text, orig_type: it.orig_type || undefined })), done };
    const x = await api(`/books/${book.id}/items`, { method: 'PUT', body });
    if (!x.ok) return ($('#itErr').textContent = S.errors[x.code] || S.errors.network);
    toast(done ? B.doneSaved : B.saved);
    go(`#/books/${book.id}`);
  };
  $('#saveItems').onclick = () => save(false);
  $('#doneItems').onclick = () => save(true);
  const cs = $('#clsSave');
  if (cs)
    cs.onclick = async () => {
      const x = await api(`/books/${book.id}`, { method: 'PUT', body: { class_ids: $$('[data-cls]:checked').map((c) => c.dataset.cls) } });
      if (!x.ok) return err(x);
      toast(S.common.saved);
    };
  $('#bkArchive').onclick = async () => {
    if (!(await ask({ title: B.archiveAsk(book.title), body: B.archiveBody, ok: B.archive, danger: true }))) return;
    const x = await api(`/books/${book.id}/archive`, { method: 'POST', body: {} });
    if (!x.ok) return err(x);
    go('#/books');
  };
}
