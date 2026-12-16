// 시연 모드용 가상 데이터와 가짜 생성기(강사 앱·학생 앱 공통). 서버·네트워크 없이 기기 안에서만 씁니다.
// - 학원·반·학생 이름은 모두 가상('가상 학원', '학생 A'…). 실제 학원명·학교명·실명 금지.
// - 지문은 시연용으로 새로 쓴 영어 글입니다(실제 시험지·교재 글 아님).
// - 자료·채점·교재 인식 결과는 서버 가짜 생성기(server/src/gen/mock.ts)와 같은 방식의 '예시'만 만듭니다.
//   실제 출제 양식·생성 지시 글은 여기에 없고, 넣어서도 안 됩니다(저장소 안내 파일 4장).
import { splitPassages, joinPassageLines } from './passages.js';
import { PAGES_PER_PASSAGE } from './plans.js';
                                           
import { scoreRows,               } from './grading.js';

// ---------------- 날짜 도우미(서버 lib/date 와 같은 규칙) ----------------
const pad = (n        ) => String(n).padStart(2, '0');
export const demoYmd = (d      ) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s        ) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const addDays = (s        , n        ) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return demoYmd(d);
};
export const weekdayOf = (s        ) => parse(s).getDay();
export function nextClassDate(ds        , weekdays          )         {
  for (let i = 1; i <= 14; i++) {
    const d = addDays(ds, i);
    if (weekdays.includes(weekdayOf(d))) return d;
  }
  return addDays(ds, 7);
}

// ---------------- 가상 이름 ----------------
export const DEMO_ACADEMY = '가상 학원';
export const DEMO_TEACHER = '시연';
export const DEMO_STUDENT = '학생 A';

// ---------------- 시연용으로 새로 쓴 지문 ----------------
                           
             
             
               
                           
                      
                            
 
const P1                             = [
  ['18', '목적', 'Dear members of the Riverside Reading Club, Thank you for joining our monthly meetings this year. Many of you have told us that the community room feels crowded on Thursday evenings. Starting next month, we will move our meetings to the larger hall on the second floor of the town library. The meeting time will stay the same, but please use the north entrance, as the main doors close at six. We hope the new space will make our discussions more comfortable for everyone. Warm regards, The Club Organizers'],
  ['19', '빈칸', 'People often believe that improvement requires long and intense sessions. A student may plan to study for five hours on Sunday, only to feel exhausted after two. In reality, progress tends to come from small actions repeated over time. Reading ten pages every night, for example, adds up to several books a year without ever feeling like a heavy burden. The key is not the size of each effort but its regularity. When an action becomes part of the daily routine, it no longer depends on motivation, which rises and falls from day to day.'],
  ['20', '순서', 'The octopus is famous for its ability to disappear in plain sight. Its skin contains thousands of tiny cells filled with colored pigment. By stretching or squeezing these cells, the animal can change its color in less than a second. Some species can even alter the texture of their skin, raising small bumps that look like rock or coral. What makes this more surprising is that most octopuses are thought to be colorblind. Scientists are still studying how they match their surroundings so precisely without seeing color the way we do.'],
  ['21', '삽입', 'When asked how long a project will take, most people give an answer that is far too short. This tendency appears even among people who have finished similar projects late many times before. One reason is that we imagine the task going smoothly, step by step, and forget the interruptions that almost always occur. A useful correction is to look at how long comparable tasks actually took in the past, rather than picturing the ideal case. Planners who rely on such records usually produce schedules that are less exciting but far more realistic.'],
  ['22', '어법', 'Before the eraser was invented, people who wanted to remove pencil marks used pieces of bread. The soft inside of a loaf was pressed against the paper and rubbed until the marks faded. Later, rubber was found to work much better, and rubber erasers soon became common. They had a serious problem, however: natural rubber turned sticky in summer and hard in winter. It was only after a method for making rubber more stable was developed that erasers became the reliable tools we know today.'],
  ['23', '주제', 'In some conversations, a few seconds of silence can feel uncomfortable, and speakers rush to fill the gap. Yet the meaning of a pause differs from place to place. In certain communities, a short silence before answering shows that the listener is considering the question seriously. Elsewhere, the same pause may be taken as a sign of doubt or disagreement. Because these expectations are rarely spoken aloud, misunderstandings can arise even when both people are trying to be polite. Paying attention to how others use silence is therefore as important as listening to their words.'],
];
const P2                             = [
  ['1', '요지', 'On a hot afternoon, a street lined with trees can be several degrees cooler than a street without them. Leaves block sunlight before it reaches the pavement, and they release water vapor that cools the surrounding air. For this reason, many cities now treat trees as part of their basic infrastructure, like roads and water pipes. Planting is only the first step, however. Young trees need regular watering and care for several years, and cities that ignore this stage often lose a large share of what they plant.'],
  ['2', '빈칸', 'Sleep is not simply a period of rest for the brain. During the night, the brain replays information gathered during the day and strengthens the connections that hold new memories. In one experiment, two groups learned the same list of words. One group slept before being tested, while the other stayed awake for the same number of hours. The group that slept remembered noticeably more. Such findings suggest that staying up all night before an exam may actually undo some of the work students have done.'],
  ['3', '순서', 'When a honeybee discovers a rich patch of flowers, it returns to the hive and performs a special movement known as the waggle dance. The bee moves in a figure-eight pattern, shaking its body during the straight part of the run. The angle of that straight line tells other bees the direction of the food in relation to the sun, while the length of the shaking shows how far away it is. In this way, a single bee can guide hundreds of others to a place it has visited only once.'],
  ['4', '제목', 'Many students prefer typing notes because it is faster than writing by hand. Speed, however, is not always an advantage. Fast typists tend to record a lecture almost word for word without thinking about what it means. Students who write by hand cannot keep up, so they are forced to choose the main ideas and put them in their own words. This extra mental effort appears to help them understand and remember the material better, even though their notes are shorter.'],
];

/** 단어장 예시용 뜻(시연 지문에 나오는 낱말만) */
const VOCAB                         = {
  crowded: '붐비는', entrance: '입구', comfortable: '편안한', improvement: '향상', intense: '강렬한, 집중적인', exhausted: '지친', progress: '진전',
  burden: '부담', regularity: '규칙성', routine: '일상, 습관', motivation: '동기', pigment: '색소', squeezing: '짜내기, 오므리기', texture: '질감',
  surprising: '놀라운', colorblind: '색맹인', surroundings: '주변 환경', precisely: '정확하게', tendency: '경향', interruptions: '방해, 중단',
  comparable: '비슷한, 비교할 만한', realistic: '현실적인', invented: '발명된', reliable: '믿을 만한', stable: '안정된', serious: '심각한',
  silence: '침묵', uncomfortable: '불편한', considering: '고려하는', disagreement: '의견 차이', expectations: '기대', misunderstandings: '오해',
  polite: '예의 바른', pavement: '포장도로', infrastructure: '기반 시설', vapor: '증기', replays: '되풀이하다', strengthens: '강화하다',
  noticeably: '눈에 띄게', experiment: '실험', discovers: '발견하다', pattern: '무늬, 형태', direction: '방향', advantage: '이점', mental: '정신의',
  understand: '이해하다', lecture: '강의', organizers: '주최자', meetings: '모임', library: '도서관', species: '종(種)', schedules: '일정',
};

// ---------------- 상태(강사 앱 시연) ----------------
                            
            
              
              
                                                                                                                                                                                       
                                                                                                                                
                                                                                                                                                                                                                                                                                                              
                                                                                                                                       
                                                                                                                                                                                                                                                                              
                                                                                                                                                                                              
                                                                                                                                        
                                 
                                                                                                                                                                                    
                                                                                                                                                                                      
                                                                                                                                                                                                                                                                                               
                                                                                                                                                                                       
                                                                                                                                          
 

                            
                 
                 
                                       
                                       
                    
                 
        
                    
                  
                   
                 
                     
                                  
 
                            
                      
                         
                            
 
                       
                                     
                                  
                                                                                                              
                                                              
                          
                
                                                
 
export const DEFAULT_PRINT            = { marginTopMm: 18, marginBottomMm: 18, underlineOffsetEm: 0.18 };

export function normalizePrint(p                                )            {
  const num = (v         , d        , lo        , hi        ) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return { marginTopMm: num(p?.marginTopMm, 18, 18, 35), marginBottomMm: num(p?.marginBottomMm, 18, 18, 35), underlineOffsetEm: num(p?.underlineOffsetEm, 0.18, 0.05, 0.5) };
}

export const lessonKey = (cid        , date        ) => `${cid}|${date}`;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** 처음 상태 만들기. today = 오늘(YYYY-MM-DD), now = 지금(ms), nowMin = 지금 몇 분(0~1439) */
export function seedState(today        , now        , nowMin        )            {
  const wd = weekdayOf(today);
  const MIN = 60000;
  // 오늘 수업 3개: 지금부터 조금 뒤에 시작하게(언제 시연해도 '다음 수업'이 보이도록), 늦어도 23:40 안에 끝나게
  const base = Math.min(Math.max(Math.ceil(nowMin / 10) * 10 + 20, 9 * 60), 1440 - 330);
  const cls = [
    { id: 'demo-cls-a', name: '고1 내신 A반', grade: '고1', other: (wd + 3) % 7, start: base, n: 7, from: 0 },
    { id: 'demo-cls-b', name: '고2 내신 B반', grade: '고2', other: (wd + 4) % 7, start: base + 110, n: 7, from: 7 },
    { id: 'demo-cls-c', name: '중2 영어', grade: '중2', other: (wd + 2) % 7, start: base + 220, n: 6, from: 14 },
  ];
  const s            = {
    v: 2,
    day: today,
    seq: 100,
    classes: cls.map((c) => ({
      id: c.id,
      name: c.name,
      grade: c.grade,
      slots: [
        { weekday: wd, start_min: c.start, end_min: c.start + 90 },
        { weekday: c.other, start_min: 960 + (c.from % 3) * 60, end_min: 1050 + (c.from % 3) * 60 },
      ].sort((a, b) => a.weekday - b.weekday),
      book_ids: [],
      auto_preset: 'p_main',
      archived: false,
    })),
    students: [],
    lessons: {},
    homework: [],
    subs: [],
    questions: [],
    notifs: [],
    prefs: {},
    books: [],
    materials: [],
    jobs: [],
    prep: [],
    usage: { pages: 132, by_preset: { p_main: 96, p_wb: 24, p_vocab: 12 }, exam: 2, grade: 184, analysis: 1, now: {} },
  };
  for (const c of cls)
    for (let i = 0; i < c.n; i++)
      s.students.push({ id: `demo-stu-${LETTERS[c.from + i].toLowerCase()}`, name: `학생 ${LETTERS[c.from + i]}`, grade: c.grade, joined: i !== c.n - 1, birth_year: c.grade === '중2' ? 2012 : c.grade === '고1' ? 2010 : 2009, class_id: c.id, left: false });
  const sid = (L        ) => `demo-stu-${L.toLowerCase()}`;
  const att = (cid        , date        , special                        ) => {
    const out                                                                               = {};
    const t = parse(date).getTime() - 12 * 3600000 + (s.classes.find((x) => x.id === cid) .slots[0].start_min + 2) * MIN;
    for (const st of s.students.filter((x) => x.class_id === cid)) {
      const k = special[st.name.slice(-1)] || 'present';
      out[st.id] = { status: k, reason: k === 'absent' ? '병원' : null, marked_at: t + (k === 'late' ? 12 * MIN : 0) };
    }
    return out;
  };
  const hwc = (cid        , special                        ) => {
    const out                         = {};
    for (const st of s.students.filter((x) => x.class_id === cid)) out[st.id] = special[st.name.slice(-1)] || 'done';
    return out;
  };
  const ended = (date        , h = 17) => parse(date).getTime() - 12 * 3600000 + h * 3600000;
  const rec = (cid        , date        , l                                                                                                                                     ) => {
    s.lessons[lessonKey(cid, date)] = { id: `demo-les-${cid.slice(-1)}${date.replace(/-/g, '')}`, content: l.content, homework: l.homework, next_plan: l.next_plan, notes: l.notes || null, started_at: ended(date, 16), ended_at: ended(date), att: att(cid, date, l.att || {}), hw: hwc(cid, l.hw || {}) };
  };
  const [A, B, C] = cls.map((c) => c.id);
  rec(A, addDays(today, -7), { content: '가상 모의고사 연습 1회 18~19번 지문 분석', homework: '워크북 18~19번', next_plan: '20~21번', att: { F: 'late' }, hw: { D: 'none' } });
  rec(A, addDays(today, -4), { content: '20~21번 · 순서·삽입 연습', homework: '워크북 20~23번 p.6~9', next_plan: '22~23번', notes: '학생 C 결석 — 다음 시간 앞 10분 보강', att: { C: 'absent', F: 'late' }, hw: { D: 'none', E: 'partial' } });
  rec(B, addDays(today, -7), { content: '가상 독해 연습 2강 1~2번', homework: '단어 시험 준비 + 워크북 1~2번', next_plan: '3~4번', hw: { L: 'partial' } });
  rec(C, addDays(today, -7), { content: 'Lesson 3 본문 1~2단락', homework: '본문 따라 쓰기 1회', next_plan: 'Lesson 3 대화문', att: { R: 'late' } });
  rec(C, addDays(today, -5), { content: 'Lesson 3 대화문 · to부정사', homework: '문법 확인 문제 10문항', next_plan: 'Lesson 3 단어 시험 · 본문 3단락', hw: { S: 'partial' } });

  // 숙제(학생 앱 '오늘 할 일'에 나간 것)와 제출
  const wdOf = (cid        ) => s.classes.find((x) => x.id === cid) .slots.map((x) => x.weekday);
  const hw = (cid        , date        , total        ) => {
    const l = s.lessons[lessonKey(cid, date)];
    const h = { id: `demo-hw-${cid.slice(-1)}${date.replace(/-/g, '')}`, class_id: cid, lesson_key: lessonKey(cid, date), title: l.homework || '', due_date: nextClassDate(date, wdOf(cid)), created_at: l.ended_at || now, total };
    s.homework.push(h);
    return h;
  };
  const hA0 = hw(A, addDays(today, -7), 10);
  const hA = hw(A, addDays(today, -4), 20);
  const hB = hw(B, addDays(today, -7), 12);
  const hC = hw(C, addDays(today, -5), 10);
  const W = (...nos          ) => nos.map((no) => ({ no, why: no === '3' ? '빈칸 뒤 문장이 결과를 말함' : '선지 비교 필요' }));
  const K = (...nos          ) => nos.map((no) => ({ no, why: '글씨가 흐려 확인 필요' }));
  const sub = (h                               , L        , status        , wrong                               , check                               , photos        , ago        , feedback         ) => {
    const score = h.total - wrong.length - check.length;
    const fb = feedback || (wrong.length ? `${wrong.map((w) => w.no).join('·')}번을 다시 풀어 보고, 틀린 이유를 한 줄씩 적어 오세요.` : '모두 맞았어요. 이대로만 해요.');
    const g = demoGradeRows(h.total, wrong.map((w) => w.no), check.map((c) => c.no), photos, fb);
    s.subs.push({
      id: `demo-sub-${h.id.slice(-9)}${L.toLowerCase()}`,
      homework_id: h.id,
      student_id: sid(L),
      status,
      score: g.score ?? score,
      total: g.total ?? h.total, // 확정 점수: 확인 필요 문항은 분모에서 뺌
      feedback: status === 'returned' ? fb : null,
      feedback_sent_at: status === 'returned' ? now - ago * MIN + 30 * MIN : null,
      grade: g,
      photos: Array.from({ length: photos }, (_v, i) => `draw:${h.id}:${L}:${i + 1}`),
      by_teacher: false,
      submitted_at: now - ago * MIN,
    });
  };
  for (const L of 'ABCEF') sub(hA0, L, 'returned', L === 'B' ? W('7') : [], [], 1, 6 * 1440);
  sub(hA0, 'G', 'returned', W('3'), [], 1, 6 * 1440);
  sub(hA, 'B', 'needs_check', W('3', '7'), K('12'), 2, 25);
  sub(hA, 'C', 'needs_check', W('5'), K('12'), 2, 18);
  sub(hA, 'A', 'graded', W('3', '7'), [], 1, 140);
  sub(hA, 'E', 'graded', W('7'), [], 1, 95);
  sub(hA, 'F', 'returned', [], [], 1, 300, '모두 맞았어요. 22번 어법은 다음 시간에 한 번 더 볼게요.');
  sub(hB, 'H', 'graded', W('5'), [], 1, 200);
  sub(hB, 'I', 'needs_check', [], K('9'), 2, 60);
  sub(hB, 'J', 'graded', [], [], 1, 150);
  sub(hB, 'K', 'graded', W('3', '8'), [], 1, 120);
  sub(hC, 'O', 'returned', W('4'), [], 1, 2 * 1440);
  sub(hC, 'P', 'returned', [], [], 1, 2 * 1440);
  sub(hC, 'Q', 'graded', W('6'), [], 1, 300);
  sub(hC, 'R', 'needs_check', W('2'), K('9'), 2, 40);

  s.questions.push({ id: 'demo-q-a1', class_id: A, student_id: sid('B'), homework_id: hA.id, text: '7번은 왜 ②가 아니라 ④예요? 두 문장이 같은 말 같아요.', hint: null, hint_at: null, created_at: now - 22 * MIN, photo: `draw:${hA.id}:B:q` });
  s.questions.push({ id: 'demo-q-b1', class_id: B, student_id: sid('H'), homework_id: hB.id, text: '5번 빈칸에 들어갈 말이 헷갈려요.', hint: '빈칸 앞 문장의 however 뒤를 다시 읽어 보세요.', hint_at: now - 3 * 60 * MIN, created_at: now - 5 * 60 * MIN, photo: null });

  // 교재 2권 + 만든 자료 + 수업 준비
  const items = (bk        , list                            , page0        )             => list.map(([no, t, text], i) => ({ id: `demo-it-${bk}${no.padStart(2, '0')}`, no, text, orig_type: t, page: page0 + Math.floor(i / 2), check_note: null }));
  s.books.push({ id: 'demo-book-1', title: '가상 모의고사 연습 1회', grade: '고1', status: 'ready', pages: 3, items: items('1', P1, 1), class_ids: [A], created_at: now - 9 * 1440 * MIN, archived: false });
  const b2 = items('2', P2, 1);
  b2[3].check_note = '사진 쪽: 글자를 확인해 주세요';
  s.books.push({ id: 'demo-book-2', title: '가상 독해 연습 2강', grade: '고2', status: 'review', pages: 2, items: b2, class_ids: [B], created_at: now - 8 * 1440 * MIN, archived: false });
  s.classes[0].book_ids = ['demo-book-1'];
  s.classes[1].book_ids = ['demo-book-2'];
  const b1 = s.books[0].items;
  const m1 = addMaterial(s, 'p_main', 'demo-book-1', '가상 모의고사 연습 1회', b1.filter((i) => ['22', '23'].includes(i.no)), now - 9 * 60 * MIN);
  addMaterial(s, 'p_vocab', 'demo-book-1', '가상 모의고사 연습 1회', b1.slice(0, 4), now - 2 * 1440 * MIN);
  const m3 = addMaterial(s, 'p_wb', 'demo-book-2', '가상 독해 연습 2강', b2.slice(2, 4), now - 8 * 60 * MIN);
  s.prep.push({ id: 'demo-prep-a', class_id: A, for_date: today, kind: 'next', note: '22~23번', status: 'ready', material_id: m1, reason: null, created_at: now - 4 * 1440 * MIN });
  s.prep.push({ id: 'demo-prep-b', class_id: B, for_date: today, kind: 'next', note: '3~4번', status: 'ready', material_id: m3, reason: null, created_at: now - 7 * 1440 * MIN });
  s.prep.push({ id: 'demo-prep-c', class_id: C, for_date: nextClassDate(today, wdOf(C)), kind: 'next', note: 'Lesson 3 단어 시험 · 본문 3단락', status: 'requested', material_id: null, reason: null, created_at: now - 5 * 1440 * MIN });

  const n = (kind        , view        , target               , body        , ago        , read = false) =>
    s.notifs.push({ id: `demo-n-${s.notifs.length + 1}xx`, kind, view, target, body, created_at: now - ago * MIN, read_at: read ? now - ago * MIN + MIN : null });
  n('submission', 'homework', A, '고1 내신 A반 · 학생 C: 숙제 사진을 냈어요.', 18);
  n('question', 'homework', A, '고1 내신 A반 · 학생 B: 숙제 질문을 보냈어요.', 22);
  n('submission', 'homework', C, '중2 영어 · 학생 R: 숙제 사진을 냈어요.', 40);
  n('prep', 'prep', null, '오늘 수업 자료 2개가 밤사이 준비됐어요.', 9 * 60, true);
  return s;
}

/** 자료 하나를 만들어 상태에 넣고 자료 번호를 돌려줌(가짜 생성기 결과) */
export function addMaterial(s           , preset        , bookId               , bookTitle        , passages                                , at        , kind = 'material')         {
  const doc = demoGenerate(preset, passages, bookTitle);
  const id = `demo-mat-${++s.seq}`;
  const job = `demo-job-${s.seq}`;
  s.materials.unshift({ id, kind, preset, title: doc.title, pages: doc.pages.length, book_id: bookId, doc, print: { ...DEFAULT_PRINT }, job_id: job, created_at: at });
  s.jobs.unshift({ id: job, kind, preset, mode: 'night', status: 'done', created_at: at, finished_at: at, nos: passages.map((p) => p.no), material_id: id, book_id: bookId, regen_free: true, prep_id: null, passages: passages.map((p) => ({ no: p.no, text: p.text })) });
  return id;
}

// ---------------- 가짜 생성기 ----------------
const SHORT                         = { p_main: '본교재', p_wb: '워크북', p_vocab: '단어장', p_exam: '시험지', p_make: '심화 변형', p_syn: '유의어·반의어', p_review: '복습 문항' };
const STEMS = ['다음 글의 요지로 가장 적절한 것은?', '다음 글의 내용과 일치하지 <u>않는</u> 것은?', '다음 글의 제목으로 가장 적절한 것은?', '다음 글의 내용과 일치하는 것은?'];
const CIRCLED = ['①', '②', '③', '④', '⑤'];

export function nosLabel(nos          )         {
  const n = nos.map(Number);
  if (n.some((x) => !Number.isFinite(x))) return nos.join('·') + '번';
  const out           = [];
  for (let i = 0; i < n.length; i++) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    out.push(j > i ? `${n[i]}~${n[j]}` : `${n[i]}`);
    i = j;
  }
  return out.join('·') + '번';
}

/** 지문 → 예시 자료(서버 가짜 생성기와 같은 방식: 지문마다 프리셋 쪽수만큼, 문항·해설은 예시) */
export function demoGenerate(preset        , passages                                , source = '')          {
  const per = PAGES_PER_PASSAGE[(preset in PAGES_PER_PASSAGE ? preset : 'p_main')            ];
  const title = `${SHORT[preset] || '자료'} · ${source ? source + ' ' : ''}${nosLabel(passages.map((p) => p.no))}`;
  const pages = passages.flatMap((p) => {
    const text = joinPassageLines(p.text);
    const sentences = text.split(/(?<=[.!?])\s+/).filter((x) => x.length > 12);
    const words = [...new Set((text.match(/[A-Za-z]{6,}/g) || ['example']).map((w) => w.toLowerCase()))];
    return Array.from({ length: per }, (_v, k) => {
      if (preset === 'p_vocab') {
        const list = words.slice(0, 14).map((w) => ({ en: w, ko: VOCAB[w] || '뜻 확인(시연 예시)' }));
        return { tag: `${p.no}번`, blocks: [{ type: 'heading', text: `${p.no}번 단어` }, { type: 'wordlist', items: list }]                };
      }
      const pick = (i        ) => {
        const s0 = sentences[(i + k) % Math.max(1, sentences.length)] || text;
        const w = s0.split(/\s+/).slice(0, 9).join(' ');
        return w.replace(/[,.;:]$/, '') + (s0.split(/\s+/).length > 9 ? ' …' : '');
      };
      const key = words[k % words.length];
      return {
        tag: `${p.no}번`,
        blocks: [
          { type: 'heading', text: `${p.no}번 · ${k + 1}쪽` },
          { type: 'text', text: k === 0 ? text : text.slice(0, 420) + (text.length > 420 ? ' …' : '') },
          { type: 'question', no: String(k + 1), stem: STEMS[(Number(p.no) + k) % STEMS.length], choices: [0, 1, 2, 3, 4].map(pick), answer: CIRCLED[(Number(p.no) + k) % 5], explanation: `해설(시연 예시): <u>${key}</u>가 이 지문의 핵심어예요. 밑줄은 y·g·p 꼬리에서 끊기지 않아요 — <u>typography</u>.` },
        ]               ,
      };
    });
  });
  return { title, pages };
}

/**
 * 가짜 문항별 채점(서버 단계별 채점과 같은 모양): 정답은 ①~⑤ 예시, wrong 번호는 다음 선지를 고른 것처럼,
 * check 번호는 '다시 읽으니 4로 보여요'(사진에서 확인 필요). 사진이 여러 장이면 번호를 나눠 가짐.
 */
export function demoGradeRows(total        , wrongNos          , checkNos          , photos        , feedback        )            {
  const C = '①②③④⑤';
  const per = Math.ceil(total / Math.max(1, photos));
  const rows             = Array.from({ length: total }, (_v, i) => {
    const no = String(i + 1);
    const ans = C[(i * 3 + 1) % 5];
    const pi = Math.min(photos - 1, Math.floor(i / per));
    const pos = Math.round((((i % per) + 0.5) / per) * 0.8 * 1000 + 150) / 1000;
    const base = { no, type: '객관식'         , answer: ans, src: 'key'         , pi, pos, axis: 'y'          };
    if (checkNos.includes(no)) return { ...base, student: String(C.indexOf(ans) + 1), result: 'check', why: '', reason: 'read', alt: '4' };
    if (wrongNos.includes(no)) return { ...base, student: String(((C.indexOf(ans) + 1) % 5) + 1), result: 'wrong', why: no === '3' ? '빈칸 뒤 문장이 결과를 말함' : '선지 비교 필요' };
    return { ...base, student: String(C.indexOf(ans) + 1), result: 'ok', why: '' };
  });
  const sc = scoreRows(rows);
  return { v: 2, rows, ...sc, feedback, summary: '', keyed: 'text', key_title: '', notes: {} };
}

/** 가짜 채점(서버 mockGrade 와 같은 규칙): 사진 1장이면 3·7번 틀림, 2장 이상이면 12번은 '확인 필요' */
export function demoGrade(photos        , total        )            {
  const check = photos >= 2 && total >= 12 ? [{ no: '12', why: '글씨가 흐려 확인 필요' }] : [];
  const wrong = [
    { no: '3', why: '빈칸 뒤 문장이 결과를 말함' },
    { no: '7', why: '선지 비교 필요' },
  ];
  return { total, score: total - wrong.length - check.length, wrong, check, feedback: "3번은 빈칸 뒤 문장이 '결과'를 말해요. 앞 문장과의 관계를 다시 보고 고쳐 오세요. 7번은 수업 때 같이 봐요." };
}

/** 가짜 교재 인식(서버 mockOcr 와 같은 규칙): 쪽 글을 줄 앞 번호로 나눔, 사진 쪽은 '확인 필요' 지문 하나 */
export function demoOcr(pages                                  , images                    , startNo        )                         {
  const out                         = [];
  let auto = startNo;
  for (const pg of pages) {
    for (const p of splitPassages(pg.text, auto)) {
      const t = /\((빈칸|순서|삽입|요지|주제|제목|어법|어휘)\)/.exec(p.text);
      out.push({ no: p.no, text: p.text.slice(0, 12000), orig_type: t ? t[1] : '', page: pg.page, check_note: null });
      if (/^\d+$/.test(p.no)) auto = Math.max(auto, Number(p.no) + 1);
    }
  }
  images.forEach((im, i) => out.push({ no: String(900 + i), text: 'The photographed page was read by the practice reader. Please check every word before using it.', orig_type: '', page: im.page, check_note: '사진 쪽: 글자를 확인해 주세요' }));
  return out;
}

// ---------------- 인쇄용 자료 HTML(서버 템플릿과 같은 모양 · 시연 표시) ----------------
const esc = (s        ) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = (s        ) => esc(s).replace(/&lt;(\/?)([ub])&gt;/g, '<$1$2>').replace(/\n/g, '<br>');

function blockHtml(b           )         {
  if (b.type === 'heading') return `<h2>${rich(b.text)}</h2>`;
  if (b.type === 'text') return `<p class="tx">${rich(b.text)}</p>`;
  if (b.type === 'wordlist') return `<table class="wl">${b.items.map((it) => `<tr><td class="en">${esc(it.en)}</td><td>${esc(it.ko)}</td></tr>`).join('')}</table>`;
  return `<div class="q"><p class="stem">${b.no ? `<span class="no">${esc(b.no)}.</span> ` : ''}${rich(b.stem)}</p>${b.choices?.length ? `<ol class="ch">${b.choices.map((c, i) => `<li><span>${CIRCLED[i]}</span> ${rich(c)}</li>`).join('')}</ol>` : ''}</div>`;
}

export function renderDemoMaterial(doc         , print           , mark = `시연 자료 · ${DEMO_ACADEMY} · 수업용`)         {
  const p = normalizePrint(print);
  const foot = `<footer class="wm">${esc(mark)}</footer>`;
  const pages = doc.pages.map((pg, i) => `<section class="page"><div class="tag">${esc(pg.tag)}</div>${i === 0 ? `<h1>${esc(doc.title)}</h1>` : ''}${pg.blocks.map(blockHtml).join('')}${foot}</section>`).join('\n');
  const rows           = [];
  doc.pages.forEach((pg) => pg.blocks.forEach((b) => b.type === 'question' && (b.answer || b.explanation) && rows.push(`<tr><td>${esc(pg.tag)}</td><td>${esc(b.no || '')}</td><td>${rich(b.answer || '')}</td><td>${rich(b.explanation || '')}</td></tr>`)));
  const key = rows.length ? `<section class="page key"><h1>정답 및 해설</h1><table class="tb"><tr><th>지문</th><th>번호</th><th>정답</th><th>해설</th></tr>${rows.join('')}</table>${foot}</section>` : '';
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
<style>
@page { size: A4; margin: ${p.marginTopMm}mm 15mm ${p.marginBottomMm}mm 15mm; }
:root { --ul: ${p.underlineOffsetEm}em; }
body { margin: 0; color: #1D1B18; background: #fff; font-family: "Noto Sans CJK KR", "Noto Sans KR", sans-serif; font-size: 10.5pt; line-height: 1.65; }
.page { break-after: page; position: relative; min-height: ${297 - p.marginTopMm - p.marginBottomMm - 3}mm; }
.page:last-child { break-after: auto; }
.tag { font-size: 9pt; font-weight: 700; border-bottom: 1px solid #1D1B18; padding-bottom: 2px; margin-bottom: 8px; }
h1 { font-size: 15pt; margin: 0 0 10px; } h2 { font-size: 11.5pt; margin: 12px 0 6px; }
u { text-decoration: underline; text-decoration-skip-ink: none; text-underline-offset: var(--ul); text-decoration-thickness: 1px; }
.q { margin: 10px 0 14px; break-inside: avoid; } .stem { font-weight: 700; margin: 0 0 6px; }
.ch { list-style: none; padding-left: 6px; margin: 4px 0; } .ch li { margin: 2px 0; }
table { width: 100%; border-collapse: collapse; margin: 6px 0; } td, th { border: 1px solid #8a8478; padding: 4px 6px; vertical-align: top; text-align: left; }
.wl td.en { width: 40%; font-weight: 700; }
.wm { position: absolute; bottom: 0; left: 0; right: 0; font-size: 7.5pt; color: #6b665d; border-top: 1px solid #CFC8BA; padding-top: 2px; }
@media screen { body { background: #F4F1EA; padding: 12px 0; } .page { background: #fff; max-width: 180mm; margin: 0 auto 12px; padding: ${p.marginTopMm}mm 15mm ${p.marginBottomMm}mm; box-sizing: content-box; } .page .wm { left: 15mm; right: 15mm; bottom: ${p.marginBottomMm / 2}mm; } }
</style></head><body>
${pages}
${key}
</body></html>`;
}

// ---------------- 가짜 숙제 사진(직접 그린 그림 — 학생 실물 사진 아님) ----------------
function rand(seed        ) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** 연습 문제지를 책상 위에서 찍은 것처럼 그린 SVG. seed 가 같으면 같은 그림 */
export function demoPhotoSvg(o                                                                                             )         {
  const r = rand(o.seed);
  const total = Math.min(o.total || 20, 20);
  const page = o.page || 1;
  const from = page === 1 ? 1 : 11;
  const to = page === 1 ? Math.min(10, total) : total;
  const rot = (r() * 4 - 2).toFixed(2);
  const rows           = [];
  for (let i = from; i <= to; i++) {
    const y = 250 + (i - from) * 84;
    const a = CIRCLED[Math.floor(r() * 5)];
    const dx = Math.round(r() * 30);
    rows.push(
      `<text x="140" y="${y}" font-size="30" fill="#2b2925" font-family="sans-serif">${i}.</text>` +
        `<line x1="200" y1="${y + 12}" x2="700" y2="${y + 12}" stroke="#d8d2c4" stroke-width="2"/>` +
        `<text x="${560 + dx}" y="${y + 2}" font-size="44" fill="#45434d" font-family="cursive, serif" transform="rotate(${(r() * 8 - 4).toFixed(1)} ${560 + dx} ${y})">${a}</text>` +
        (r() > 0.55 ? `<path d="M${230 + Math.round(r() * 60)} ${y + 4} q 40 -${10 + Math.round(r() * 10)} 90 0 t 90 0" stroke="#6e6c75" stroke-width="2.5" fill="none"/>` : ''),
    );
  }
  const mark = o.mark ? `<ellipse cx="590" cy="${250 + 84 * 6}" rx="70" ry="44" stroke="#B8441F" stroke-width="4" fill="none"/><text x="470" y="${250 + 84 * 6 + 80}" font-size="26" fill="#B8441F" font-family="sans-serif">${esc(o.mark)}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
<rect width="900" height="1200" fill="#7f776b"/>
<rect x="0" y="1080" width="900" height="120" fill="#6f685d"/>
<g transform="rotate(${rot} 450 600)">
<rect x="96" y="66" width="720" height="1070" fill="#efebe2"/>
<rect x="90" y="60" width="720" height="1070" fill="#fbfaf5"/>
<text x="130" y="128" font-size="32" font-weight="700" fill="#1D1B18" font-family="sans-serif">${esc(o.title)}</text>
<text x="640" y="128" font-size="24" fill="#6b665d" font-family="sans-serif">p.${page}</text>
<text x="130" y="178" font-size="24" fill="#6b665d" font-family="sans-serif">이름</text>
<text x="200" y="180" font-size="34" fill="#45434d" font-family="cursive, serif">${esc(o.name)}</text>
<line x1="130" y1="198" x2="770" y2="198" stroke="#1D1B18" stroke-width="2"/>
${rows.join('\n')}
${mark}
<text x="130" y="1110" font-size="18" fill="#9a958b" font-family="sans-serif">시연용 가상 연습 쪽</text>
</g></svg>`;
}
