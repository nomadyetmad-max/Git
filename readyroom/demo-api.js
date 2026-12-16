// 시연 모드(강사 앱): 서버 없이 기기 안에서만 도는 가짜 서버.
// - 시연 중에는 네트워크를 전혀 쓰지 않습니다: api.js 의 모든 요청이 여기(demoCall)로 오고,
//   사진·자료 주소(rr-demo:…)도 아래 fetch 가로채기가 기기 안에서 돌려줍니다. 다른 주소로 나가는 fetch 는 막습니다.
// - 데이터는 메모리 + localStorage(rr.demo.state)에만. 실제 계정·실제 서버 데이터에는 쓰지 않습니다.
// - 자료·채점·교재 인식은 서버 가짜 생성기와 같은 방식의 예시(shared/demo-data)만 씁니다.
import { seedState, addMaterial, demoGenerate, demoGradeRows, demoOcr, demoPhotoSvg, renderDemoMaterial, normalizePrint, nextClassDate, addDays, weekdayOf, lessonKey, demoYmd, nosLabel, DEMO_ACADEMY, DEMO_TEACHER } from './shared/demo-data.js';
import { PLANS, PAGES_PER_PASSAGE } from './shared/plans.js';
import { parseNums } from './shared/passages.js';
import { scoreRows } from './shared/grading.js';
import { S } from './shared/i18n.js';

const FLAG = 'rr.demo';
const STATE = 'rr.demo.state';
export const DEMO_TOKEN = 'demo-session';
const PLAN = 'basic';
let memFlag = false;
let st = null;
const blobs = new Map(); // 시연 중 올린 사진·교재 쪽(메모리에만)

const ls = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 저장 공간이 없거나 막힘 — 메모리로만 */
    }
  },
  del: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* 무시 */
    }
  },
};

export const isDemo = () => memFlag || ls.get(FLAG) === '1';

export function enterDemo() {
  memFlag = true;
  ls.set(FLAG, '1');
  st = null;
  load();
}
export function exitDemo() {
  memFlag = false;
  ls.del(FLAG);
  ls.del(STATE);
  st = null;
  blobs.clear();
  timers.forEach(clearTimeout);
  timers.clear();
}
export function resetDemo() {
  ls.del(STATE);
  st = null;
  blobs.clear();
  timers.forEach(clearTimeout);
  timers.clear();
  load();
}

const today = () => demoYmd(new Date());
const nowMin = () => new Date().getHours() * 60 + new Date().getMinutes();
function load() {
  if (st && st.day === today()) return st;
  try {
    const s = JSON.parse(ls.get(STATE) || 'null');
    st = s && s.v === 2 && s.day === today() ? s : null; // 날짜가 바뀌면 새로 시작(오늘 수업이 늘 보이도록)
  } catch {
    st = null;
  }
  if (!st) {
    st = seedState(today(), Date.now(), nowMin());
    save();
  }
  return st;
}
const save = () => ls.set(STATE, JSON.stringify(st));
const nid = (p) => `demo-${p}-${++st.seq}${Math.random().toString(36).slice(2, 6)}`;

// 시간이 지나야 끝나는 일(밤사이 만들기·다음 수업 준비) — 시연에서는 몇 초 뒤 끝내고 화면에 알림
const timers = new Set();
function later(ms, fn) {
  const t = setTimeout(() => {
    timers.delete(t);
    if (!isDemo()) return;
    load();
    const msg = fn();
    save();
    window.dispatchEvent(new CustomEvent('rr-demo-change', { detail: { message: msg || '' } }));
  }, ms);
  timers.add(t);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- 읽기 도우미 ----------------
class E extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const cls = (id) => {
  const c = st.classes.find((x) => x.id === id && !x.archived);
  if (!c) throw new E('not_found');
  return c;
};
const roster = (cid) => st.students.filter((s) => s.class_id === cid && !s.left).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
const myClasses = () => st.classes.filter((c) => !c.archived).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
const lessonOn = (cid, d) => st.lessons[lessonKey(cid, d)] || null;
function prevLesson(cid, d) {
  const keys = Object.keys(st.lessons).filter((k) => k.startsWith(cid + '|') && k.split('|')[1] < d && st.lessons[k].ended_at);
  keys.sort();
  const k = keys.pop();
  return k ? { date: k.split('|')[1], ...st.lessons[k] } : null;
}
function ensureLesson(cid, d) {
  const k = lessonKey(cid, d);
  if (!st.lessons[k]) st.lessons[k] = { id: nid('les'), content: null, homework: null, next_plan: null, notes: null, started_at: null, ended_at: null, att: {}, hw: {} };
  return st.lessons[k];
}
const lessonView = (l, date) => (l ? { id: l.id, date, content: l.content, homework: l.homework, next_plan: l.next_plan, notes: l.notes, started_at: l.started_at, ended_at: l.ended_at } : null);
function missStreaks(cid, d) {
  const keys = Object.keys(st.lessons).filter((k) => k.startsWith(cid + '|') && k.split('|')[1] < d).sort().reverse();
  const out = {};
  const stopped = new Set();
  for (const k of keys)
    for (const [sid, v] of Object.entries(st.lessons[k].hw)) {
      if (stopped.has(sid)) continue;
      if (v === 'none') out[sid] = (out[sid] || 0) + 1;
      else stopped.add(sid);
    }
  return out;
}
const attCount = (l) => {
  const o = {};
  for (const a of Object.values(l?.att || {})) o[a.status] = (o[a.status] || 0) + 1;
  return o;
};
const matRef = (id) => {
  const m = st.materials.find((x) => x.id === id);
  return m ? { id: m.id, title: m.title } : null;
};
const preparedFor = (cid, d) => st.prep.filter((p) => p.class_id === cid && p.for_date === d && p.status !== 'canceled').map((p) => ({ id: p.id, status: p.status, kind: p.kind, note: p.note, material: p.material_id ? matRef(p.material_id) : null }));
const parseNum = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : Number.isFinite(Number(x)) && x !== '' && x != null ? Number(x) : null);

function usage() {
  const lim = PLANS[PLAN];
  const u = st.usage;
  return {
    period: today().slice(0, 7),
    pages: { used: u.pages, limit: lim.pagesTotal, per_preset_limit: lim.pagesPerPreset, by_preset: Object.fromEntries(lim.presets.map((p) => [p, u.by_preset[p] || 0])) },
    exam_paper: { used: u.exam, limit: lim.examPapers },
    grade_photo: { used: u.grade, limit: lim.gradePhotos },
    exam_analysis: { used: u.analysis, limit: lim.examAnalyses },
    presets: lim.presets,
  };
}
function homeworkCounts(cids) {
  const hs = new Set(st.homework.filter((h) => cids.includes(h.class_id)).map((h) => h.id));
  const subs = st.subs.filter((s) => hs.has(s.homework_id));
  return { graded: subs.filter((s) => s.status === 'graded').length, needs_check: subs.filter((s) => ['needs_check', 'submitted'].includes(s.status)).length, unchecked: subs.filter((s) => s.status !== 'returned').length };
}
const photoUrl = (key) => `/demo/photo/${encodeURIComponent(key)}`;
const notify = (kind, view, target, body) => st.notifs.unshift({ id: nid('n'), kind, view, target, body, created_at: Date.now(), read_at: null });

// ---------------- 화면별 처리 ----------------
function me() {
  return { user: { id: 'demo-teacher', display_name: DEMO_TEACHER, email: 'demo@example.invalid', email_verified: true, kind: 'teacher' }, workspace: { id: 'demo-ws', kind: 'academy', name: DEMO_ACADEMY }, role: 'teacher', workspaces: [{ id: 'demo-ws', kind: 'academy', name: DEMO_ACADEMY, role: 'teacher' }], plan: PLAN, usage: usage() };
}

function todayView(q) {
  const date = q.get('date') || today();
  const wd = weekdayOf(date);
  const classes = myClasses();
  const list = [];
  const briefing = [];
  for (const c of classes) {
    const slot = c.slots.find((x) => x.weekday === wd);
    if (!slot) continue;
    const lesson = lessonOn(c.id, date);
    const prev = prevLesson(c.id, date);
    const r = roster(c.id);
    if (prev?.notes) briefing.push({ key: 'note:' + c.id, strong: c.name, text: `지난 시간 특이사항: "${prev.notes.slice(0, 60)}"`, view: 'lesson', target: c.id });
    const streak = missStreaks(c.id, date);
    for (const s of r) if ((streak[s.id] || 0) >= 2) briefing.push({ key: `miss:${c.id}:${s.id}`, strong: c.name, text: `${s.name}: 숙제를 ${streak[s.id]}번 연속 안 해 왔어요. 수업 시작 창에 표시해 둘게요.`, view: 'lesson', target: c.id });
    list.push({
      id: c.id,
      name: c.name,
      grade: c.grade,
      start_min: slot.start_min,
      end_min: slot.end_min,
      students: r.length,
      lesson: lesson ? { id: lesson.id, started_at: lesson.started_at, ended_at: lesson.ended_at } : null,
      prev: prev ? { date: prev.date, content: prev.content, homework: prev.homework, next_plan: prev.next_plan } : null,
      prev_attendance: prev ? attCount(prev) : null,
      materials: preparedFor(c.id, date),
    });
  }
  list.sort((a, b) => a.start_min - b.start_min);
  const missing = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(date, -i);
    for (const c of classes) {
      if (!c.slots.some((x) => x.weekday === weekdayOf(d))) continue;
      const l = lessonOn(c.id, d);
      if (!l || !l.ended_at) missing.push({ class_id: c.id, name: c.name, date: d });
    }
  }
  if (missing.length) briefing.unshift({ key: 'missing', text: `기록 안 한 수업이 ${missing.length}개 있어요.`, view: 'history' });
  const hw = homeworkCounts(classes.map((c) => c.id));
  if (hw.needs_check) briefing.push({ key: 'hwcheck', text: `선생님 확인이 필요한 숙제가 ${hw.needs_check}장 있어요.`, view: 'homework' });
  return {
    date,
    weekday: wd,
    classes: list,
    class_count: classes.length,
    missing,
    briefing,
    counts: { prep_waiting: st.prep.filter((p) => p.status === 'requested').length, notifications: st.notifs.filter((n) => !n.read_at).length, materials_ready: list.reduce((n, c) => n + c.materials.filter((m) => m.status === 'ready').length, 0) },
    homework: hw,
  };
}

function lessonDetail(cid, date) {
  const c = cls(cid);
  const l = lessonOn(c.id, date);
  const prev = prevLesson(c.id, date);
  const streak = missStreaks(c.id, date);
  const att = {};
  const hw = {};
  if (l) {
    for (const [k, v] of Object.entries(l.att)) att[k] = { status: v.status, reason: v.reason, marked_at: v.marked_at };
    Object.assign(hw, l.hw);
  }
  return {
    class: { id: c.id, name: c.name, grade: c.grade },
    date,
    slot: c.slots.find((x) => x.weekday === weekdayOf(date)) || null,
    students: roster(c.id).map((s) => ({ id: s.id, name: s.name, joined: s.joined, streak: streak[s.id] || 0 })),
    lesson: lessonView(l, date),
    prev: prev ? { date: prev.date, content: prev.content, homework: prev.homework, next_plan: prev.next_plan, notes: prev.notes } : null,
    attendance: att,
    homework_check: hw,
    app_homework: appHomework(c.id, prev),
    materials: preparedFor(c.id, date),
  };
}

function requestPrep(cid, forDate, kind, note) {
  const ex = st.prep.find((p) => p.class_id === cid && p.for_date === forDate && p.kind === kind && p.status !== 'canceled');
  if (ex) {
    ex.note = note;
    return ex;
  }
  const p = { id: nid('prep'), class_id: cid, for_date: forDate, kind, note, status: 'requested', material_id: null, reason: null, created_at: Date.now() };
  st.prep.push(p);
  return p;
}

/** 다음 수업 준비를 '밤사이' 대신 몇 초 뒤 끝냄: 반의 쓰는 교재에서 진도 번호를 찾아 예시 자료를 붙임 */
function finishPrepSoon(prepId) {
  later(3500, () => {
    const p = st.prep.find((x) => x.id === prepId);
    if (!p || p.status !== 'requested') return '';
    const c = st.classes.find((x) => x.id === p.class_id);
    let book = st.books.find((b) => c?.book_ids.includes(b.id) && !b.archived) || null;
    let picked = [];
    if (p.kind === 'review') {
      const h = st.homework.filter((x) => x.class_id === p.class_id).sort((a, b) => b.created_at - a.created_at)[0];
      const nos = parseNums(p.note || '').slice(0, 4);
      picked = (book?.items || []).filter((i) => nos.includes(i.no));
      if (!picked.length) picked = [{ no: '1', text: `Review sheet for "${h?.title || 'homework'}". Read each sentence again and explain why the answer is correct in your own words.` }];
    } else {
      const want = parseNums(p.note || '');
      picked = (book?.items || []).filter((i) => want.includes(i.no));
      if (!picked.length) {
        book = book || st.books.find((b) => !b.archived) || null;
        picked = (book?.items || []).slice(0, 2);
      }
    }
    const preset = c?.auto_preset && c.auto_preset !== 'off' ? c.auto_preset : 'p_main';
    const mid = addMaterial(st, p.kind === 'review' ? 'p_review' : preset, book?.id || null, book?.title || '', picked, Date.now());
    const m = st.materials.find((x) => x.id === mid);
    if (p.kind === 'review') m.title = `확인지 · ${c?.name || ''} ${nosLabel(picked.map((x) => x.no))}`;
    addUsage(m.preset, m.pages);
    p.status = 'ready';
    p.material_id = mid;
    const d = p.for_date.slice(5).replace('-', '/');
    notify('prep', 'prep', null, S.demo.prepReady(c?.name || '', d));
    return S.demo.prepReady(c?.name || '', d);
  });
}
function addUsage(preset, pages) {
  if (preset === 'p_exam') st.usage.exam += 1;
  else {
    st.usage.pages += pages;
    st.usage.by_preset[preset] = (st.usage.by_preset[preset] || 0) + pages;
  }
}

function endLesson(cid, date, b) {
  const c = cls(cid);
  const l = ensureLesson(c.id, date);
  const t = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 2000) : null);
  Object.assign(l, { content: t(b.content), homework: t(b.homework), next_plan: t(b.next_plan), notes: t(b.notes) });
  l.started_at = l.started_at || Date.now();
  l.ended_at = l.ended_at || Date.now();
  let autoAbsent = 0;
  for (const s of roster(c.id))
    if (!l.att[s.id]) {
      l.att[s.id] = { status: 'absent', reason: null, marked_at: Date.now() };
      autoAbsent++;
    }
  const nextDate = nextClassDate(date, c.slots.map((x) => x.weekday));
  let homeworkId = null;
  if (l.homework) {
    const key = lessonKey(c.id, date);
    const ex = st.homework.find((h) => h.lesson_key === key);
    const total = (String(b.answer_key || '').match(/\d+\s*[①②③④⑤]/g) || []).length || 20;
    if (ex) Object.assign(ex, { title: l.homework, due_date: nextDate });
    else st.homework.push({ id: nid('hw'), class_id: c.id, lesson_key: key, title: l.homework, due_date: nextDate, created_at: Date.now(), total });
    homeworkId = (ex || st.homework[st.homework.length - 1]).id;
  }
  let prepId = null;
  if (b.prep === true) {
    const p = requestPrep(c.id, nextDate, 'next', l.next_plan);
    prepId = p.id;
    finishPrepSoon(p.id);
  }
  return { lesson_id: l.id, next_date: nextDate, auto_absent: autoAbsent, prep_id: prepId, homework_id: homeworkId };
}

function missStreak(recent, got, sid) {
  let n = 0;
  for (const h of recent) {
    if (got.has(h + '|' + sid)) break;
    n++;
  }
  return n;
}
function homeworkMode(q) {
  const classes = myClasses();
  const tabs = classes.map((c) => {
    const h = st.homework.filter((x) => x.class_id === c.id).sort((a, b) => b.created_at - a.created_at)[0];
    const subs = h ? st.subs.filter((s) => s.homework_id === h.id) : [];
    const by = (k) => subs.filter((s) => s.status === k).length;
    return { id: c.id, name: c.name, homework_id: h?.id ?? null, graded: by('graded'), needs_check: by('needs_check') + by('submitted'), returned: by('returned'), missing: h ? Math.max(0, roster(c.id).length - subs.length) : 0, to_check: by('graded') + by('needs_check') + by('submitted') };
  });
  const want = q.get('class_id');
  const sel = tabs.find((t) => t.id === want) || tabs.find((t) => t.to_check) || tabs.find((t) => t.homework_id) || tabs[0];
  if (!sel) return { tabs, selected: null };
  const hws = st.homework.filter((x) => x.class_id === sel.id).sort((a, b) => b.created_at - a.created_at).slice(0, 10);
  const hw = hws.find((h) => h.id === q.get('homework_id')) || hws[0] || null;
  const r = roster(sel.id);
  let subs = [];
  let missing = [];
  if (hw) {
    const order = { needs_check: 0, submitted: 1, graded: 2 };
    const rows = st.subs.filter((s) => s.homework_id === hw.id).sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || a.submitted_at - b.submitted_at);
    const name = (id) => r.find((x) => x.id === id)?.name || '';
    subs = rows.map((s) => ({ id: s.id, student_id: s.student_id, name: name(s.student_id), status: s.status, score: s.score, total: s.total, photos: s.photos.length, feedback: s.feedback, feedback_sent_at: s.feedback_sent_at, by_teacher: s.by_teacher, grade: s.grade }));
    const done = new Set(rows.map((x) => x.student_id));
    const recent = hws.map((h) => h.id);
    const got = new Set(st.subs.filter((s) => recent.includes(s.homework_id)).map((s) => s.homework_id + '|' + s.student_id));
    missing = r.filter((x) => !done.has(x.id)).map((x) => ({ student_id: x.id, name: x.name, joined: x.joined, streak: missStreak(recent, got, x.id) }));
  }
  const questions = st.questions
    .filter((x) => x.class_id === sel.id)
    .sort((a, b) => (a.hint ? 1 : 0) - (b.hint ? 1 : 0) || b.created_at - a.created_at)
    .map((x) => ({ id: x.id, student_id: x.student_id, name: st.students.find((s) => s.id === x.student_id)?.name || '', text: x.text, hint: x.hint, hint_at: x.hint_at, created_at: x.created_at, photo_id: x.photo ? 'p-' + x.id : null, homework_title: st.homework.find((h) => h.id === x.homework_id)?.title || '' }));
  return { tabs, selected: { class_id: sel.id, homework: hw ? { id: hw.id, title: hw.title, due_date: hw.due_date, created_at: hw.created_at } : null, homeworks: hws.map((h) => ({ id: h.id, title: h.title, due_date: h.due_date, created_at: h.created_at })), submissions: subs, missing, questions } };
}
const subOf = (id) => {
  const s = st.subs.find((x) => x.id === id);
  if (!s) throw new E('not_found');
  return s;
};
const hwOf = (id) => {
  const h = st.homework.find((x) => x.id === id);
  if (!h) throw new E('not_found');
  return h;
};

function manualGrade(id, b) {
  const s = subOf(id);
  if (s.grade?.rows && b.resolve) {
    const rows = s.grade.rows;
    let i = Number.isInteger(b.resolve.i) ? b.resolve.i : rows.findIndex((x) => x.no === String(b.resolve.no ?? '') && x.result === 'check');
    const result = ['ok', 'wrong', 'blank'].includes(b.resolve.result) ? b.resolve.result : b.resolve.correct === true ? 'ok' : b.resolve.correct === false ? 'wrong' : null;
    if (i < 0 || i >= rows.length || !result) throw new E('bad_request');
    rows[i] = { ...rows[i], result, by: 'teacher' };
    Object.assign(s.grade, scoreRows(rows));
    s.score = s.grade.score;
    s.total = s.grade.total;
    s.status = s.status === 'returned' ? 'returned' : s.grade.checkN ? 'needs_check' : 'graded';
    return { status: s.status, score: s.score, total: s.total, grade: s.grade };
  }
  const g = s.grade || { wrong: [], check: [] };
  g.wrong = g.wrong || [];
  g.check = g.check || [];
  let total = parseNum(b.total) ?? s.total ?? g.total ?? null;
  let score = parseNum(b.score) ?? s.score ?? g.score ?? null;
  if (b.resolve) {
    const no = String(b.resolve.no ?? '');
    if (!g.check.some((c) => c.no === no)) throw new E('bad_request');
    g.check = g.check.filter((c) => c.no !== no);
    if (b.resolve.correct === true) score = (score ?? 0) + 1;
    else g.wrong.push({ no, why: '선생님 채점' });
  }
  if (total != null && score != null && score > total) throw new E('bad_request');
  Object.assign(g, { total: total ?? undefined, score: score ?? undefined });
  delete g.error;
  s.grade = g;
  s.score = score;
  s.total = total;
  s.status = s.status === 'returned' ? 'returned' : g.check.length ? 'needs_check' : 'graded';
  return { status: s.status, score, total };
}

function feedbackDraft(id) {
  const s = subOf(id);
  const rows = s.grade?.rows;
  if (!rows) throw new E('bad_request');
  const bad = rows.filter((r) => r.result === 'wrong' || r.result === 'blank').map((r) => r.no);
  const feedback = bad.length ? `${bad.join('·')}번을 다시 풀어 보고, 틀린 이유를 한 줄씩 적어 오세요. 나머지는 잘했어요.` : '모두 맞았어요. 이대로만 해요.';
  Object.assign(s.grade, { feedback, summary: bad.length ? `틀린 문항 ${bad.join('·')}` : '모두 맞음' });
  return { feedback, summary: s.grade.summary };
}

// 위험한 작업(시연): 시연 기록만 — 내 반(시연 반)의 제출·질문을 지움
function recordsSummary() {
  const cids = new Set(st.classes.map((c) => c.id));
  const hws = new Map(st.homework.filter((h) => cids.has(h.class_id)).map((h) => [h.id, h]));
  const map = new Map();
  const row = (sid, cid) => {
    const k = sid + '|' + cid;
    if (!map.has(k)) map.set(k, { student_id: sid, name: st.students.find((x) => x.id === sid)?.name || '', class_id: cid, class_name: st.classes.find((c) => c.id === cid)?.name || '', submissions: 0, photos: 0, questions: 0 });
    return map.get(k);
  };
  for (const x of st.subs) {
    const h = hws.get(x.homework_id);
    if (!h) continue;
    const r = row(x.student_id, h.class_id);
    r.submissions++;
    r.photos += x.photos.length;
  }
  for (const q of st.questions) if (cids.has(q.class_id)) row(q.student_id, q.class_id).questions++;
  const students = [...map.values()].sort((a, b) => a.class_name.localeCompare(b.class_name, 'ko') || a.name.localeCompare(b.name, 'ko'));
  const sum = (k) => students.reduce((n, x) => n + x[k], 0);
  return { scope: 'mine', classes: cids.size, students, totals: { submissions: sum('submissions'), photos: sum('photos'), questions: sum('questions') } };
}
function purgeRecords(b) {
  if (b.confirm !== 'purge') throw new E('bad_request');
  const t = recordsSummary().totals;
  st.subs = [];
  st.questions = [];
  return { deleted: { ...t, files: t.photos } };
}
// 수업 시작: 지난 수업 숙제를 앱으로 낸 학생
function appHomework(cid, prev) {
  const out = {};
  if (!prev) return out;
  const h = st.homework.find((x) => x.lesson_key === lessonKey(cid, prev.date));
  if (!h) return out;
  for (const x of st.subs.filter((y) => y.homework_id === h.id)) out[x.student_id] = { status: x.status, score: x.score, total: x.total, check: x.grade?.checkN || 0 };
  return out;
}

function submit(hwId, sid, keys, byTeacher) {
  const h = hwOf(hwId);
  if (!roster(h.class_id).some((r) => r.id === sid)) throw new E('not_found');
  if (!Array.isArray(keys) || !keys.length) throw new E('bad_request');
  const g = demoGradeRows(h.total, ['3', '7'], keys.length >= 2 && h.total >= 12 ? ['12'] : [], keys.length, "3번은 빈칸 뒤 문장이 '결과'를 말해요. 앞 문장과의 관계를 다시 보고 고쳐 오세요. 7번은 수업 때 같이 봐요.");
  let s = st.subs.find((x) => x.homework_id === h.id && x.student_id === sid);
  if (!s) {
    s = { id: nid('sub'), homework_id: h.id, student_id: sid, photos: [] };
    st.subs.push(s);
  }
  Object.assign(s, { status: g.checkN ? 'needs_check' : 'graded', score: g.score, total: g.total, feedback: null, feedback_sent_at: null, grade: g, photos: [...s.photos, ...keys].slice(-8), by_teacher: byTeacher, submitted_at: Date.now() });
  st.usage.grade += keys.length;
  return { id: s.id, status: s.status };
}

// ---------- 교재 ----------
const bookOf = (id) => {
  const b = st.books.find((x) => x.id === id && !x.archived);
  if (!b) throw new E('not_found');
  return b;
};
const madeMain = (bid) => st.materials.some((m) => m.book_id === bid && m.preset === 'p_main');
function listBooks() {
  const books = st.books
    .filter((b) => !b.archived)
    .sort((a, b) => b.created_at - a.created_at)
    .map((b) => ({ id: b.id, title: b.title, grade: b.grade, status: b.status, pages: b.pages, read_pages: b.pages || 0, owner_user_id: 'demo-teacher', created_at: b.created_at, items: b.items.length, mine: true, made_main: madeMain(b.id), classes: b.class_ids.map((cid) => st.classes.find((c) => c.id === cid && !c.archived)).filter(Boolean).map((c) => ({ id: c.id, name: c.name })) }));
  return { limit: null, used: books.length, books };
}
function getBook(id) {
  const b = bookOf(id);
  const made = {};
  for (const m of st.materials.filter((x) => x.book_id === b.id)) made[m.preset] = (made[m.preset] || 0) + 1;
  return {
    book: { id: b.id, title: b.title, grade: b.grade, status: b.status, pages: b.pages, read_pages: b.pages || 0, created_at: b.created_at, owner_user_id: 'demo-teacher', mine: true, made },
    items: b.items.map((i) => ({ ...i })),
    classes: b.class_ids.map((cid) => st.classes.find((c) => c.id === cid && !c.archived)).filter(Boolean).map((c) => ({ id: c.id, name: c.name })),
  };
}
function readBook(b) {
  const book = bookOf(b.book_id);
  const pages = (b.pages || []).filter((p) => String(p.text || '').trim());
  const imgs = b.images || [];
  if (!pages.length && !imgs.length) throw new E('bad_request');
  const startNo = book.items.reduce((n, i) => (/^\d+$/.test(i.no) && Number(i.no) < 900 ? Math.max(n, Number(i.no) + 1) : n), 1);
  const found = demoOcr(pages, imgs, startNo);
  for (const it of found) {
    const ex = book.items.find((i) => i.no === it.no);
    if (ex) ex.text += '\n' + it.text;
    else book.items.push({ id: nid('it'), ...it });
  }
  book.pages = Math.max(book.pages || 0, ...pages.map((p) => p.page), ...imgs.map((p) => p.page));
  book.status = b.last === true ? 'review' : 'reading';
  return { added: found.length, items_total: book.items.length, status: book.status };
}

// ---------- 생성 ----------
function jobView(j) {
  const m = j.material_id ? st.materials.find((x) => x.id === j.material_id) : null;
  return { id: j.id, kind: j.kind, preset: j.preset, mode: j.mode, status: j.status, error: null, created_at: j.created_at, finished_at: j.finished_at, free_regen: false, book_id: j.book_id, prep_id: j.prep_id, nos: j.nos, material: m ? { id: m.id, title: m.title, pages: m.pages, has_pdf: false, url: `/demo/material/${m.id}` } : null };
}
async function createJob(kind, b) {
  if (kind === 'ocr_book') return readBook(b);
  if (!['material', 'exam_paper'].includes(kind)) throw new E('not_found');
  const preset = String(b.preset || '');
  const lim = PLANS[PLAN];
  if (kind === 'exam_paper' ? preset !== 'p_exam' : !lim.presets.includes(preset)) throw new E('plan_locked');
  let passages = [];
  let book = null;
  if (b.source?.book_id) {
    book = bookOf(b.source.book_id);
    const want = new Set(b.source.item_ids || []);
    passages = book.items.filter((i) => want.has(i.id)).map((i) => ({ no: i.no, text: i.text }));
    if (kind === 'exam_paper' && !madeMain(book.id)) throw new E('exam_needs_main');
  } else {
    if (kind === 'exam_paper') throw new E('exam_needs_main');
    passages = (b.passages || []).map((p) => ({ no: String(p.no), text: String(p.text || '') })).filter((p) => p.text.trim());
  }
  if (!passages.length || passages.length > 20) throw new E('bad_request');
  if (new Set(passages.map((p) => p.no)).size !== passages.length) throw new E('duplicate');
  const u = st.usage;
  const pages = passages.length * PAGES_PER_PASSAGE[preset];
  if (kind === 'exam_paper' ? u.exam >= lim.examPapers : u.pages + pages > lim.pagesTotal || (u.by_preset[preset] || 0) + pages > lim.pagesPerPreset) throw new E('limit_reached');
  const when = b.when === 'now' ? 'now' : 'night';
  if (when === 'now') {
    const d = today();
    if ((u.now[d] || 0) >= lim.nowPerDay) throw new E('now_limit');
    u.now = { [d]: (u.now[d] || 0) + 1 };
  }
  const job = { id: nid('job'), kind, preset, mode: when, status: when === 'now' ? 'running' : 'queued', created_at: Date.now(), finished_at: null, nos: passages.map((p) => p.no), material_id: null, book_id: book?.id || null, regen_free: true, prep_id: null, passages, print: normalizePrint(b.options?.print) };
  st.jobs.unshift(job);
  const finish = () => {
    const j = st.jobs.find((x) => x.id === job.id);
    if (!j || j.status === 'done') return '';
    const mid = addMaterial(st, preset, j.book_id, book?.title || '', j.passages, Date.now(), kind);
    // addMaterial 이 만든 작업 줄은 지우고, 이 작업에 자료를 붙임
    const made = st.jobs.findIndex((x) => x.material_id === mid);
    if (made >= 0) st.jobs.splice(made, 1);
    const m = st.materials.find((x) => x.id === mid);
    m.job_id = j.id;
    m.print = j.print || m.print;
    Object.assign(j, { status: 'done', finished_at: Date.now(), material_id: mid });
    addUsage(preset, m.pages);
    return '';
  };
  if (when === 'now') {
    save();
    await wait(2200); // '지금 만들기'는 2~3초 뒤 완성(시연)
    load();
    finish();
  } else
    later(5000, () => {
      finish();
      return S.demo.nightDone;
    });
  return { job: jobView(st.jobs.find((x) => x.id === job.id)) };
}
const matOf = (id) => {
  const m = st.materials.find((x) => x.id === id);
  if (!m) throw new E('not_found');
  return m;
};
async function remake(id, b) {
  const m = matOf(id);
  const j = st.jobs.find((x) => x.id === m.job_id);
  const used = st.jobs.filter((x) => x.preset === m.preset && x.nos.join() === (j?.nos || []).join()).length > 1;
  if (used && b.confirm_paid !== true) throw new E('regen_used');
  const passages = j?.passages?.length ? j.passages : [{ no: '1', text: m.doc.pages[0]?.blocks.find((x) => x.type === 'text')?.text || 'Example passage.' }];
  return createJob(m.kind === 'exam_paper' ? 'exam_paper' : 'material', { preset: m.preset, passages, when: 'now', options: { print: m.print } });
}

// ---------------- 주소 목록 ----------------
const ID = '([A-Za-z0-9-]{4,64})';
const DATE = '(\\d{4}-\\d{2}-\\d{2})';
const R = (method, re, fn) => ({ method, re: new RegExp('^' + re + '$'), fn });
const ROUTES = [
  R('GET', '/me', () => me()),
  R('POST', '/auth/logout', () => ({})),
  R('POST', '/auth/(login|signup)', () => {
    throw new E('network');
  }),
  R('GET', '/today', (_m, _b, q) => todayView(q)),
  R('GET', '/classes', () => ({ classes: myClasses().map((c) => ({ id: c.id, name: c.name, grade: c.grade, teacher_user_id: 'demo-teacher', created_at: 0 })) })),
  R('POST', '/classes', (_m, b) => {
    const name = String(b.name || '').trim();
    if (!name) throw new E('bad_request');
    const id = nid('cls');
    st.classes.push({ id, name: name.slice(0, 40), grade: String(b.grade || '').trim(), slots: [], book_ids: [], auto_preset: 'p_main', archived: false });
    return { id };
  }),
  R('GET', `/classes/${ID}`, (m) => {
    const c = cls(m[1]);
    return { class: { id: c.id, name: c.name, grade: c.grade }, students: roster(c.id).map((s) => ({ id: s.id, display_name: s.name, grade: s.grade, joined: s.joined ? 1 : 0 })) };
  }),
  R('PUT', `/classes/${ID}`, (m, b) => {
    const c = cls(m[1]);
    if (b.name) c.name = String(b.name).slice(0, 40);
    if (b.grade !== undefined) c.grade = String(b.grade || '');
    return {};
  }),
  R('POST', `/classes/${ID}/archive`, (m) => {
    cls(m[1]).archived = true;
    return {};
  }),
  R('PUT', `/classes/${ID}/schedule`, (m, b) => {
    cls(m[1]).slots = (b.slots || []).map((x) => ({ weekday: Number(x.weekday), start_min: Number(x.start_min), end_min: Number(x.end_min) }));
    return {};
  }),
  R('POST', '/students', (_m, b) => {
    const c = cls(String(b.class_id || ''));
    const name = String(b.display_name || '').trim();
    if (!name) throw new E('bad_request');
    const id = nid('stu');
    st.students.push({ id, name: name.slice(0, 30), grade: String(b.grade || c.grade || ''), joined: false, birth_year: Number(b.birth_year) || 0, class_id: c.id, left: false });
    return { id };
  }),
  R('POST', `/classes/${ID}/invite`, (m) => {
    cls(m[1]);
    return { code: 'DEMO' + String(1000 + (st.seq % 9000)), expires_at: Date.now() + 7 * 86400000 };
  }),
  R('POST', `/classes/${ID}/students/${ID}/remove`, (m) => {
    const s = st.students.find((x) => x.id === m[2] && x.class_id === m[1]);
    if (!s) throw new E('not_found');
    s.left = true;
    return {};
  }),
  R('GET', '/schedule', () => ({ slots: myClasses().flatMap((c) => c.slots.map((s) => ({ class_id: c.id, name: c.name, grade: c.grade, ...s }))).sort((a, b) => a.weekday - b.weekday || a.start_min - b.start_min) })),
  R('GET', `/classes/${ID}/books`, (m) => {
    const c = cls(m[1]);
    return { books: c.book_ids.map((id) => st.books.find((b) => b.id === id && !b.archived)).filter(Boolean).map((b) => ({ id: b.id, title: b.title, status: b.status })), auto_preset: c.auto_preset };
  }),
  R('PUT', `/classes/${ID}/books`, (m, b) => {
    const c = cls(m[1]);
    c.book_ids = (b.book_ids || []).filter((id) => st.books.some((x) => x.id === id));
    if (b.auto_preset) c.auto_preset = String(b.auto_preset);
    for (const bk of st.books) bk.class_ids = bk.class_ids.filter((x) => x !== c.id).concat(c.book_ids.includes(bk.id) ? [c.id] : []);
    return {};
  }),
  R('GET', `/classes/${ID}/lessons/${DATE}`, (m) => lessonDetail(m[1], m[2])),
  R('POST', `/classes/${ID}/lessons/${DATE}/start`, (m) => {
    const l = ensureLesson(cls(m[1]).id, m[2]);
    l.started_at = l.started_at || Date.now();
    return lessonDetail(m[1], m[2]);
  }),
  R('PUT', `/classes/${ID}/lessons/${DATE}/attendance`, (m, b) => {
    const c = cls(m[1]);
    const l = ensureLesson(c.id, m[2]);
    for (const x of b.items || []) {
      if (!roster(c.id).some((r) => r.id === x.student_id)) throw new E('not_found');
      if (!x.status) delete l.att[x.student_id];
      else l.att[x.student_id] = { status: x.status, reason: x.reason || null, marked_at: l.att[x.student_id]?.status === x.status ? l.att[x.student_id].marked_at : x.marked_at || Date.now() };
    }
    return {};
  }),
  R('PUT', `/classes/${ID}/lessons/${DATE}/homework-check`, (m, b) => {
    const l = ensureLesson(cls(m[1]).id, m[2]);
    for (const x of b.items || []) {
      if (!x.status) delete l.hw[x.student_id];
      else l.hw[x.student_id] = x.status;
    }
    return {};
  }),
  R('POST', `/classes/${ID}/lessons/${DATE}/end`, (m, b) => endLesson(m[1], m[2], b)),
  R('GET', '/lessons', (_m, _b, q) => {
    const cid = q.get('class_id');
    const ids = cid ? [cls(cid).id] : myClasses().map((c) => c.id);
    const out = Object.entries(st.lessons)
      .filter(([k, l]) => l.ended_at && ids.includes(k.split('|')[0]))
      .map(([k, l]) => {
        const [c, date] = k.split('|');
        return { ...lessonView(l, date), class_id: c, class_name: st.classes.find((x) => x.id === c)?.name || '', attendance: attCount(l) };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.class_name.localeCompare(b.class_name, 'ko'))
      .slice(0, 30);
    return { lessons: out };
  }),
  R('GET', '/prep', () => ({
    prep: st.prep
      .filter((p) => p.status !== 'canceled' && p.for_date >= addDays(today(), -7))
      .map((p) => ({ id: p.id, class_id: p.class_id, class_name: st.classes.find((c) => c.id === p.class_id)?.name || '', for_date: p.for_date, kind: p.kind, note: p.note, status: p.status, material_id: p.material_id, title: matRef(p.material_id)?.title || null, reason: p.reason, job_id: null, material: p.material_id ? matRef(p.material_id) : null }))
      .sort((a, b) => a.for_date.localeCompare(b.for_date) || a.class_name.localeCompare(b.class_name, 'ko')),
  })),
  R('POST', `/prep/${ID}/attach`, (m, b) => {
    const p = st.prep.find((x) => x.id === m[1]);
    if (!p) throw new E('not_found');
    matOf(String(b.material_id || ''));
    Object.assign(p, { material_id: b.material_id, status: 'ready' });
    return {};
  }),
  R('POST', `/prep/${ID}/cancel`, (m) => {
    const p = st.prep.find((x) => x.id === m[1]);
    if (!p) throw new E('not_found');
    p.status = 'canceled';
    return {};
  }),
  R('GET', `/prep/${ID}/url`, (m) => {
    const p = st.prep.find((x) => x.id === m[1]);
    if (!p?.material_id) throw new E('not_found');
    return { url: `/demo/material/${p.material_id}` };
  }),
  R('GET', '/notifications', () => ({ notifications: st.notifs.slice(0, 50), unread: st.notifs.filter((n) => !n.read_at).length })),
  R('POST', '/notifications/read', (_m, b) => {
    for (const n of st.notifs) if (!n.read_at && (b.all === true || (b.ids || []).includes(n.id))) n.read_at = Date.now();
    return {};
  }),
  R('GET', '/prefs', () => ({ prefs: st.prefs })),
  R('PUT', '/prefs', (_m, b) => {
    st.prefs[String(b.key)] = b.value;
    return {};
  }),
  R('GET', '/homework-mode', (_m, _b, q) => homeworkMode(q)),
  R('GET', `/submissions/${ID}/photos`, (m) => ({ photos: subOf(m[1]).photos.map((k, i) => ({ id: `${m[1]}-${i}`, url: photoUrl(k) })) })),
  R('POST', `/submissions/${ID}/feedback`, (m, b) => {
    const s = subOf(m[1]);
    const text = String(b.text || '').trim();
    if (!text) throw new E('bad_request');
    Object.assign(s, { feedback: text, status: 'returned', feedback_sent_at: Date.now() });
    if (parseNum(b.score) != null) s.score = parseNum(b.score);
    return {};
  }),
  R('POST', `/submissions/${ID}/grade`, (m, b) => manualGrade(m[1], b)),
  R('POST', `/submissions/${ID}/feedback-draft`, (m) => feedbackDraft(m[1])),
  R('GET', '/homework/records', () => recordsSummary()),
  R('POST', '/homework/records/purge', (_m, b) => purgeRecords(b)),
  R('POST', `/homework/${ID}/remind`, (m, b) => {
    const h = hwOf(m[1]);
    const s = roster(h.class_id).find((x) => x.id === b.student_id);
    if (!s) throw new E('not_found');
    return { sent: s.joined };
  }),
  R('POST', `/homework/${ID}/submissions`, (m, b) => ({ submission: submit(m[1], String(b.student_id || ''), b.keys, true) })),
  R('POST', `/questions/${ID}/hint`, (m, b) => {
    const q = st.questions.find((x) => x.id === m[1]);
    if (!q) throw new E('not_found');
    const text = String(b.text || '').trim();
    if (!text) throw new E('bad_request');
    Object.assign(q, { hint: text, hint_at: Date.now() });
    return {};
  }),
  R('GET', `/questions/${ID}/photo`, (m) => {
    const q = st.questions.find((x) => x.id === m[1]);
    if (!q?.photo) throw new E('not_found');
    return { url: photoUrl(q.photo) };
  }),
  R('POST', `/classes/${ID}/review-prep`, (m) => {
    const c = cls(m[1]);
    const h = st.homework.filter((x) => x.class_id === c.id).sort((a, b) => b.created_at - a.created_at)[0];
    if (!h) throw new E('not_found');
    const rows = st.subs.filter((s) => s.homework_id === h.id);
    const count = new Map();
    for (const r of rows) for (const w of r.grade?.wrong || []) count.set(w.no, (count.get(w.no) || 0) + 1);
    const nos = [...count.entries()].sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0])).map(([n]) => n);
    const forDate = nextClassDate(today(), c.slots.map((x) => x.weekday));
    const note = nos.length ? `${h.title} · 틀린 문항 ${nos.slice(0, 15).join('·')} (${rows.length}명 제출)` : `${h.title} · 틀린 문항 없음`;
    const p = requestPrep(c.id, forDate, 'review', note);
    finishPrepSoon(p.id);
    return { prep_id: p.id, for_date: forDate, wrong: nos };
  }),
  R('GET', '/books', () => listBooks()),
  R('POST', '/books', (_m, b) => {
    const title = String(b.title || '').trim();
    if (!title) throw new E('bad_request');
    const id = nid('book');
    st.books.push({ id, title: title.slice(0, 80), grade: b.grade || null, status: 'new', pages: b.pages || null, items: [], class_ids: (b.class_ids || []).filter((c) => st.classes.some((x) => x.id === c)), created_at: Date.now(), archived: false });
    for (const c of st.classes) if ((b.class_ids || []).includes(c.id)) c.book_ids.push(id);
    return { id };
  }),
  R('GET', `/books/${ID}`, (m) => getBook(m[1])),
  R('PUT', `/books/${ID}`, (m, b) => {
    const bk = bookOf(m[1]);
    if (Array.isArray(b.class_ids)) {
      bk.class_ids = b.class_ids.filter((c) => st.classes.some((x) => x.id === c));
      for (const c of st.classes) c.book_ids = c.book_ids.filter((x) => x !== bk.id).concat(bk.class_ids.includes(c.id) ? [bk.id] : []);
    }
    return {};
  }),
  R('PUT', `/books/${ID}/items`, (m, b) => {
    const bk = bookOf(m[1]);
    const list = b.items || [];
    if (new Set(list.map((i) => String(i.no))).size !== list.length) throw new E('duplicate');
    const old = new Map(bk.items.map((i) => [i.id, i]));
    bk.items = list.map((i) => ({ id: i.id && old.has(i.id) ? i.id : nid('it'), no: String(i.no), text: String(i.text), orig_type: i.orig_type || null, page: old.get(i.id)?.page ?? null, check_note: null }));
    if (b.done === true) bk.status = 'ready';
    return { items: bk.items.length };
  }),
  R('POST', `/books/${ID}/archive`, (m) => {
    bookOf(m[1]).archived = true;
    return {};
  }),
  R('POST', '/files/upload-url', (_m, b) => {
    const key = `demo/${b.purpose === 'book' ? 'book' : 'photo'}/${nid('f')}`;
    return { url: `/demo/put/${encodeURIComponent(key)}`, key, expires_at: Date.now() + 600000 };
  }),
  R('GET', '/billing/plan', () => ({ plan: PLAN, usage: usage() })),
  R('GET', '/gen/jobs', () => ({ jobs: st.jobs.filter((j) => ['material', 'exam_paper'].includes(j.kind)).slice(0, 30).map((j) => ({ ...jobView(j), regen_free: j.status === 'done' && st.jobs.filter((x) => x.preset === j.preset && x.nos.join() === j.nos.join()).length === 1 })) })),
  R('GET', `/gen/jobs/${ID}`, (m) => {
    const j = st.jobs.find((x) => x.id === m[1]);
    if (!j) throw new E('not_found');
    return { job: jobView(j) };
  }),
  R('POST', '/gen/([a-z_]{3,20})', (m, b) => createJob(m[1], b)),
  R('GET', '/materials', () => ({ materials: st.materials.map((m) => ({ id: m.id, kind: m.kind, preset: m.preset, title: m.title, pages: m.pages, book_id: m.book_id, has_pdf: 0, created_at: m.created_at })) })),
  R('GET', `/materials/${ID}/url`, (m, _b, q) => {
    const x = matOf(m[1]);
    if (q.get('type') === 'pdf') throw new E('not_found'); // 시연에는 PDF 파일이 없음 → 인쇄 창에서 'PDF로 저장'
    return { url: `/demo/material/${x.id}`, print: x.print, has_pdf: false, remakable: true };
  }),
  R('POST', `/materials/${ID}/render`, (m, b) => {
    const x = matOf(m[1]);
    x.print = normalizePrint(b.print);
    return { print: x.print, has_pdf: false, url: `/demo/material/${x.id}?v=${Date.now()}` };
  }),
  R('POST', `/materials/${ID}/remake`, (m, b) => remake(m[1], b)),
];

/** api.js 가 시연 중 부르는 곳: {ok, data} 또는 {ok:false, code} — 실제 서버와 같은 응답 모양 */
export async function demoCall(path, method = 'GET', body) {
  load();
  const u = new URL(path, 'https://demo.invalid');
  await wait(60); // 화면이 실제처럼 '불러오는 중'을 잠깐 거치게
  for (const r of ROUTES) {
    if (r.method !== method) continue;
    const m = r.re.exec(u.pathname);
    if (!m) continue;
    try {
      const data = await r.fn(m, body ? JSON.parse(JSON.stringify(body)) : {}, u.searchParams);
      save();
      return { ok: true, data: { ok: true, ...data } };
    } catch (e) {
      save();
      return { ok: false, code: e instanceof E ? e.code : 'bad_request', status: e instanceof E && e.code === 'not_found' ? 404 : 400 };
    }
  }
  return { ok: false, code: 'not_found', status: 404 };
}

// ---------------- 기기 안 파일(사진·자료 HTML) ----------------
const svgBlob = (svg) => new Blob([svg], { type: 'image/svg+xml' });
function photoFor(key) {
  if (blobs.has(key)) return blobs.get(key);
  const [, hid, L, page] = String(key).split(':');
  const h = st.homework.find((x) => x.id === hid);
  const name = /^[A-Z]$/.test(L || '') ? `학생 ${L}` : '학생';
  if (page === 'q') return svgBlob(demoPhotoSvg({ seed: key, title: h?.title || '숙제', name, total: h?.total, page: 1, mark: '7번 질문' }));
  return svgBlob(demoPhotoSvg({ seed: key, title: h?.title || '숙제', name, total: h?.total, page: Number(page) || 1 }));
}
async function demoFetch(path, init = {}) {
  load();
  const u = new URL(path, 'https://demo.invalid');
  const p = decodeURIComponent(u.pathname);
  const method = (init.method || 'GET').toUpperCase();
  if (method === 'PUT' && p.startsWith('/demo/put/')) {
    const key = p.slice('/demo/put/'.length);
    if (init.body instanceof Blob) blobs.set(key, init.body);
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (p.startsWith('/demo/photo/')) return new Response(photoFor(p.slice('/demo/photo/'.length)), { status: 200 });
  if (p.startsWith('/demo/material/')) {
    const m = st.materials.find((x) => x.id === p.slice('/demo/material/'.length));
    if (!m) return new Response('', { status: 404 });
    return new Response(renderDemoMaterial(m.doc, m.print), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  return new Response('', { status: 404 });
}

/** 시연 중 사진·자료 주소: 'rr-demo:' 로 시작하면 기기 안에서 돌려줌 */
export const DEMO_SCHEME = 'rr-demo:';

// fetch 가로채기: 시연 중에는 rr-demo: 주소만 기기 안에서 처리하고, 앱 파일(같은 출처) 말고는 어디로도 나가지 않게 막음
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url || '';
  if (url.startsWith(DEMO_SCHEME)) return demoFetch(url.slice(DEMO_SCHEME.length), init);
  if (isDemo()) {
    let same = false;
    try {
      const t = new URL(url, document.baseURI);
      const server = (window.RR_SERVER || '').replace(/\/$/, '');
      same = t.protocol === location.protocol && t.host === location.host && !(server && t.href.startsWith(server));
    } catch {
      same = false;
    }
    if (!same) return Promise.reject(new TypeError('demo mode: network off'));
  }
  return realFetch(input, init);
};
