// 지각·결석 알림 문자 글 — 한 글상자에 모두 담습니다(Be Ready 방식).
//   지각: "(반)반 (이름), (이름) 안 왔습니다"           (지각 학생을 한 줄에)
//   결석: "(반)반 (이름)  사유로 결석합니다."            (결석 학생마다 한 줄, 사유 자리는 비워 둠)
// 학원 이름·선생님 이름은 넣지 않습니다(학원마다 다르게 쓰므로). 반 표시는 학년이 있으면 학년, 없으면 반 이름.

                                    
               
                                                  
                
                
 

export function classLabel(c                                         )         {
  const g = (c.grade || '').trim();
  const n = (c.name || '').trim();
  const base = g || n;
  return base.replace(/반$/, '');
}

export function buildAttendanceMessage(cls        , late          , absent          )                    {
  const lines           = [];
  if (late.length) lines.push(`${cls}반 ${late.join(', ')} 안 왔습니다`);
  for (const n of absent) lines.push(`${cls}반 ${n}  사유로 결석합니다.`);
  const text = lines.join('\n');
  const i = text.indexOf('  사유로');
  return { text, caret: i < 0 ? -1 : i + 1, lines: lines.length };
}

export function messageTitle(late        , absent        )         {
  return late && absent ? '지각·결석 알리기' : absent ? '결석 학생 알리기' : '지각 학생 알리기';
}
