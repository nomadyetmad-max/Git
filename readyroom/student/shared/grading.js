// 숙제 채점 공통 계산(서버 채점·강사 앱·시연이 같이 씀) — 생성 양식 글은 없음, 숫자·글자 비교만.
// 흐름: 사진 조각 → ① 읽기(학생 답만) → 겹친 조각의 같은 문항 합치기 → 애매한 문항만 다시 읽기
//       → ② 정답표가 있으면 코드로 비교, 없으면 풀기 결과와 비교 → 확정 점수 + '확인 필요' 문항

                                        
                                      
                                      
                                                           

export const RANK                       = { 높음: 3, 보통: 2, 낮음: 1 };
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩';

/** 문항 번호: 글 속 첫 숫자(앞 0 제거) */
export const qNo = (v         ) => {
  const m = String(v ?? '').match(/\d{1,3}/);
  return m ? String(Number(m[0])) : '';
};
/** 비교용으로 다듬기: 원문자 → 숫자, 소문자, 띄어쓰기·문장 부호 빼기 */
export const normAns = (v         ) =>
  String(v ?? '')
    .replace(/[①-⑩]/g, (c) => String(CIRC.indexOf(c) + 1))
    .toLowerCase()
    .replace(/[\s.,'"“”‘’`!?;:()[\]{}]/g, '');
/** 객관식에서 고른 번호들: "②" "2" "2번" → "2", "2,4" → "2,4" */
export const choiceOf = (v         ) => {
  const m = String(v ?? '')
    .replace(/[①-⑩]/g, (c) => ' ' + (CIRC.indexOf(c) + 1) + ' ')
    .match(/(?<!\d)\d{1,2}(?!\d)/g);
  return m ? [...new Set(m.map(Number))].sort((a, b) => a - b).join(',') : '';
};
/** 정답표의 객관식 정답: 맨 앞 원문자·숫자 하나("③ (c)" → "3") */
export const keyChoice = (v         ) => {
  const m = String(v ?? '')
    .trim()
    .match(/^([①-⑩]|\d{1,2}(?!\d))/);
  return m ? (/\d/.test(m[1]) ? String(Number(m[1])) : String(CIRC.indexOf(m[1]) + 1)) : '';
};
export const qType = (t         )        => {
  const s = String(t ?? '');
  return /객관/.test(s) ? '객관식' : /서술|영작|쓰기/.test(s) ? '서술' : /단답|주관/.test(s) ? '단답' : '객관식';
};
/** 정답과 학생 답이 같은지(객관식은 번호, 단답은 글자 — '또는'·'/'로 여러 답 허용) */
export function sameAnswer(type       , ans         , stu         )          {
  if (type === '객관식') {
    const k = keyChoice(ans) || choiceOf(ans);
    const s = choiceOf(stu);
    if (k && s) return k === s;
  }
  const s = normAns(stu);
  if (!s) return false;
  return String(ans ?? '')
    .split(/\s*(?:\/|\bor\b|또는)\s*/i)
    .map(normAns)
    .filter(Boolean)
    .some((a) => a === s);
}

/** 숙제 글에서 문항 번호 범위: '3~12번', '3, 5, 7번'. 쪽 표시(p.12~15·12쪽)는 번호가 아님 */
export function hwRange(t         )                  {
  const noPg = String(t ?? '')
    .replace(/\d{1,4}(?:\s*[~∼\-–]\s*\d{1,4})?\s*(?:p\b|p\.|쪽|페이지)/gi, ' ')
    .replace(/(?:\bp\.?|쪽|페이지)\s*\d{1,4}(?:\s*[~∼\-–]\s*\d{1,4})?/gi, ' ');
  const out           = [];
  for (const m of noPg.matchAll(/([\d\s,·~∼\-–]+)번/g))
    for (const seg of m[1].split(/[,·]/)) {
      const r = seg.match(/(\d{1,3})\s*(?:[~∼\-–]\s*(\d{1,3}))?/);
      if (!r) continue;
      const a = Number(r[1]);
      const b = r[2] ? Number(r[2]) : a;
      if (b >= a && b - a < 200) for (let n = a; n <= b; n++) out.push(n);
    }
  return out.length ? [...new Set(out)].sort((a, b) => a - b) : null;
}

                           
             
              
               
                
 
/** 선생님이 적은 정답 글 → 정답표: "1 ③ 2 ⑤", "1. ③, 2-⑤", "3) went" (한 줄에 하나면 단답도) */
export function parseKeyText(text         )             {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const out             = [];
  const lines = s.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const one = lines.filter((l) => /^\d{1,3}\s*(?:[.)\]:\-번]\s*)?\S/.test(l));
  if (lines.length > 1 && one.length === lines.length && lines.every((l) => (l.match(/(?<!\d)\d{1,3}\s*[.)\]:\-번]?\s*[①-⑩]/g) || []).length <= 1)) {
    for (const l of lines) {
      const m = l.match(/^(\d{1,3})\s*(?:[.)\]:\-번]\s*)?(.+)$/);
      if (m) out.push({ no: String(Number(m[1])), ans: m[2].trim().slice(0, 120) });
    }
    return out;
  }
  for (const m of s.matchAll(/(?<!\d)(\d{1,3})\s*(?:[.)\]:\-번]\s*)?([①-⑩]|\d(?!\d))/g)) out.push({ no: String(Number(m[1])), ans: m[2] });
  return out;
}
/** 번호 하나의 정답: 하나면 그것, 같은 번호에 다른 정답이 여럿이면 {amb} */
export function keyFor(key                   , no        )                                      {
  const c = (key || []).filter((k) => k.no === no);
  if (!c.length) return null;
  const u = [...new Map(c.map((k) => [normAns(k.ans), k])).values()];
  return u.length === 1 ? u[0] : { amb: u.map((k) => k.ans) };
}

// ---------------- 사진 조각(긴 쪽으로 2~3조각, 이웃 조각 약 10% 겹침) ----------------
export const SPLIT_OVER = 1960; // 긴 변이 이보다 크면 조각으로
export const PIECE_MAX = 1568; // 조각 하나의 긴 변(보내는 크기)
                            
            
            
                              
                      
                  
 
export function planPieces(w        , h        )              {
  const L = Math.max(w, h);
  const S = Math.min(w, h);
  const axis = h >= w ? 'y' : 'x';
  if (L <= SPLIT_OVER || S <= 0) return [{ k: 1, n: 1, a: 0, b: 1, axis }];
  const n = Math.min(3, Math.max(2, Math.ceil((2 * L) / S - 0.2)));
  const step = L / n;
  const ov = step * 0.1;
  const out              = [];
  for (let i = 0; i < n; i++) {
    const s = Math.max(0, Math.round(i * step - ov / 2));
    const e = Math.min(L, Math.round((i + 1) * step + ov / 2));
    out.push({ k: i + 1, n, a: s / L, b: e / L, axis });
  }
  return out;
}

// ---------------- 읽은 문항 합치기·점수 ----------------
                          
             
              
                  
             
             
                
                           
                               
                              
                  
                 
 

/** 같은 사진에서 같은 번호가 두 번(조각 겹침) 읽히면 하나로: 더 확실한 쪽, 둘 다 확실한데 다르면 '애매' */
export function mergeReads(list           )            {
  const out            = [];
  for (const it of list) {
    if (!it.no) continue;
    const o = out.find((z) => z.no === it.no && z.pi === it.pi);
    if (!o) {
      out.push({ ...it, pcs: [it.pc] });
      continue;
    }
    if (!o.pcs .includes(it.pc)) o.pcs .push(it.pc);
    if (normAns(o.student) !== normAns(it.student) && RANK[o.conf] >= 2 && RANK[it.conf] >= 2) {
      o.mark = '애매';
      o.conf = '낮음';
      o.where = `${o.student || '-'} / ${it.student || '-'}`;
      continue;
    }
    if (RANK[it.conf] > RANK[o.conf]) Object.assign(o, { ...it, pcs: o.pcs });
  }
  return out.sort((a, b) => a.pi - b.pi || Number(a.no) - Number(b.no));
}

                           
             
              
                  
                 
                    
                                             
                                                                            
               
                             
             
              
                  
                 
 

export function scoreRows(rows            ) {
  const ok = rows.filter((r) => r.result === 'ok').length;
  const bad = rows.filter((r) => r.result === 'wrong' || r.result === 'blank');
  const chk = rows.filter((r) => r.result === 'check');
  // 확정 점수: 확인 필요 문항은 아직 확정이 아니라 분모에서 뺌(예: 17/19 확정 · 확인 필요 1개)
  return {
    score: ok,
    total: ok + bad.length,
    checkN: chk.length,
    wrong: bad.slice(0, 100).map((r) => ({ no: r.no, why: r.result === 'blank' ? 'blank' : r.why || '' })),
    check: chk.slice(0, 100).map((r) => ({ no: r.no, why: r.reason || 'read' })),
  };
}
