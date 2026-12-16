// 설정: 지금은 '위험한 작업'(숙제 제출·질문 기록 모두 지우기)만 — 학생별 목록 · 목록 복사 · 확인 글자를 적어야 지울 수 있음.
// 범위는 서버가 정함: 강사 = 내가 맡은 반, 원장 = 이 학원 전체. 시연 중에는 시연 기록만(기기 안 가짜 서버).
import { S } from './shared/i18n.js';
import { api, isDemo } from './api.js';
import { esc, $, toast } from './ui.js';

const T = S.settings;

export async function settingsView(main) {
  main.innerHTML = `<div class="crumb">${esc(S.shell.nav.groupSettings)}</div><h1 class="ptitle">${esc(T.title)}</h1>
    <p class="muted">${esc(T.more)}</p>
    <section class="danger" id="danger"><h2>${esc(T.danger)}</h2><p class="muted">${esc(S.common.loading)}</p></section>`;
  await paintPurge($('#danger'));
}

async function paintPurge(box) {
  const r = await api('/homework/records');
  if (!r.ok) return (box.innerHTML = `<h2>${esc(T.danger)}</h2><p class="muted">${esc(S.errors[r.code] || S.errors.network)}</p>`);
  const d = r.data;
  const t = d.totals;
  const any = t.submissions + t.photos + t.questions > 0;
  box.innerHTML = `<h2>${esc(T.danger)}</h2><h3>${esc(T.purgeTitle)}</h3>
    <p>${esc(T.purgeBody(d.scope))}</p><p class="muted small">${esc(T.purgeOther)}${isDemo() ? ' ' + esc(T.demoNote) : ''}</p>
    <h3>${esc(T.listTitle)}</h3>
    ${any ? `<table id="purgeList"><thead><tr><th>${esc(T.colName)}</th><th>${esc(T.colClass)}</th><th>${esc(T.colSubs)}</th><th>${esc(T.colPhotos)}</th><th>${esc(T.colQs)}</th></tr></thead>
      <tbody>${d.students.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.class_name)}</td><td class="num">${x.submissions}</td><td class="num">${x.photos}</td><td class="num">${x.questions}</td></tr>`).join('')}</tbody></table>
      <p><b>${esc(T.total(t.submissions, t.photos, t.questions))}</b> <button type="button" class="btn small" id="purgeCopy">${esc(T.copy)}</button></p>
      <p class="muted">${esc(T.typeAsk(T.word))}</p>
      <div class="confirm"><input id="purgeWord" autocomplete="off" aria-label="${esc(T.typeAsk(T.word))}"><button type="button" class="btn danger-go" id="purgeGo" disabled>${esc(T.go)}</button></div>`
      : `<p class="muted">${esc(T.none)}</p>`}
    <p class="muted small" id="purgeMsg" aria-live="polite"></p>`;
  if (!any) return;
  $('#purgeCopy', box).onclick = async () => {
    const lines = [[T.colName, T.colClass, T.colSubs, T.colPhotos, T.colQs].join('\t'), ...d.students.map((x) => [x.name, x.class_name, x.submissions, x.photos, x.questions].join('\t'))];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast(T.copied);
    } catch {
      toast(S.errors.network);
    }
  };
  const word = $('#purgeWord', box);
  const go = $('#purgeGo', box);
  word.oninput = () => (go.disabled = word.value.trim() !== T.word);
  go.onclick = async () => {
    if (word.value.trim() !== T.word) return;
    go.disabled = true;
    const x = await api('/homework/records/purge', { method: 'POST', body: { confirm: 'purge' } });
    if (!x.ok) {
      go.disabled = false;
      return ($('#purgeMsg', box).textContent = S.errors[x.code] || S.errors.network);
    }
    const n = x.data.deleted;
    toast(T.done(n.submissions, n.photos, n.questions));
    await paintPurge(box);
    $('#purgeMsg', box).textContent = T.done(n.submissions, n.photos, n.questions);
  };
}
