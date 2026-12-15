// 지문 번호·붙여 넣은 글 나누기 — 서버(다음 수업 자동 준비)와 앱(자료 만들기)이 같은 규칙을 씁니다.
// 생성 없이 글자 규칙만으로 나눕니다(양식과 무관).

/**
 * '31~34번, 36', '25-27', '18번 19번' → ['31','32','33','34','36'] (최대 60개)
 * '고2 11월 모의고사 31~34번'처럼 섞인 숫자 중 글자에 붙은 숫자(고2·p.12)와 단위가 붙은 숫자(11월·3과·12쪽)는 뺍니다.
 */
export function parseNums(s                           )           {
  const text = String(s || '').replace(/[〜～∼]/g, '~');
  const out           = [];
  const add = (n        ) => {
    const v = String(n);
    if (n > 0 && n < 1000 && !out.includes(v) && out.length < 60) out.push(v);
  };
  const re = /(?<![\d.\p{L}~\-–])(\d{1,3})(?!\d)\s*(?:번)?\s*(?:[~\-–]\s*(\d{1,3})(?!\d))?(?!\s*(?:월|일|학년|과|쪽|회|시|분|%|\.\d|p\b))/gu;
  for (const m of text.matchAll(re)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b >= a && b - a <= 40) for (let n = a; n <= b; n++) add(n);
    else add(a);
  }
  return out;
}

/** 줄을 나누지 않고 그대로 두는 줄 머리: 대화문 화자(W: / Jane:), (A)(B)(C) 단락, 원문자 */
const KEEP_BREAK = /^(?:[A-Z][A-Za-z .'-]{0,19}:\s|\([A-E]\)|[①-⑩])/;

/**
 * 지문 안의 줄바꿈(교재 PDF·사진에서 읽을 때 생긴 줄 끝)을 없애고 문장을 한 문단으로 이어 붙입니다.
 * 사용자 규칙: 지문은 문단 구분(엔터) 없이 모든 문장을 이어서 싣습니다.
 * 단, 대화문 화자·(A)(B)(C) 단락·원문자로 시작하는 줄은 줄을 그대로 둡니다.
 */
export function joinPassageLines(s                           )         {
  const lines = String(s || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  let out = '';
  for (const line of lines) {
    if (!out) out = line;
    else if (KEEP_BREAK.test(line)) out += '\n' + line;
    else if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(line)) out = out.slice(0, -1) + line; // 줄 끝 하이픈으로 끊긴 낱말
    else out += ' ' + line;
  }
  return out.replace(/[ \t]{2,}/g, ' ');
}

                               
             
               
 

const HEAD = /^\s*(?:\[\s*)?(\d{1,3})\s*(?:번|[.)\]]|\s*:)\s*/;

/**
 * 붙여 넣은 글 → 지문 목록. 줄 맨 앞의 '18.', '19번', '20)' 같은 번호로 나누고,
 * 번호가 없으면 빈 줄로 나눕니다. 너무 짧은 조각(20자 미만)은 앞 지문에 붙입니다.
 */
export function splitPassages(raw        , startNo = 1)                 {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
  const out                 = [];
  let cur                      = null;
  const numbered = lines.filter((l) => HEAD.test(l)).length >= 2;
  let auto = startNo;
  for (const line of lines) {
    const m = numbered ? HEAD.exec(line) : null;
    if (m) {
      cur = { no: m[1], text: line.slice(m[0].length).trim() };
      out.push(cur);
      continue;
    }
    if (!numbered && !line.trim()) {
      cur = null;
      continue;
    }
    if (!cur) {
      if (numbered) continue; // 번호가 있는 글에서 첫 번호 앞(제목·안내)은 지문이 아님
      cur = { no: String(auto++), text: '' };
      out.push(cur);
    }
    cur.text = (cur.text ? cur.text + '\n' : '') + line.trim();
  }
  const merged                 = [];
  for (const p of out) {
    p.text = p.text.replace(/\n{2,}/g, '\n').trim();
    if (!p.text) continue;
    if (p.text.length < 20 && merged.length) merged[merged.length - 1].text += '\n' + p.text;
    else merged.push(p);
  }
  // 같은 번호가 두 번 나오면 뒤의 것을 앞에 이어 붙임(쪽이 넘어간 지문)
  const seen = new Map                      ();
  const uniq                 = [];
  for (const p of merged) {
    const prev = seen.get(p.no);
    if (prev) prev.text += '\n' + p.text;
    else {
      seen.set(p.no, p);
      uniq.push(p);
    }
  }
  for (const p of uniq) p.text = joinPassageLines(p.text);
  return uniq;
}
