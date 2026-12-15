// 화면 공통 도우미: 글 이스케이프, 알림 띠(토스트), 확인 창, 끌어 놓기 + 파일 고르기 + 붙여 넣기, 선 아이콘
import { S } from './shared/i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const pad = (n) => String(n).padStart(2, '0');
export const hm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const pYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const DAYS = S.fmt.days;
export const fDate = (s) => {
  const d = pYmd(s);
  return S.fmt.dateLong(d.getMonth() + 1, d.getDate(), DAYS[d.getDay()]);
};
export const md = (s) => {
  const d = pYmd(s);
  return S.fmt.dateShort(d.getMonth() + 1, d.getDate(), DAYS[d.getDay()]);
};
export const clock = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const isNative = () => {
  try {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  } catch {
    return false;
  }
};

export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), 3200);
}

/** 창(모달). 닫기 함수를 돌려줌. Esc·바깥 누르기로 닫힘 */
export function modal(html, { onClose, wide = false, label = '' } = {}) {
  const ov = document.createElement('div');
  ov.className = 'modal';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  if (label) ov.setAttribute('aria-label', label);
  ov.innerHTML = `<div class="mbox${wide ? ' wide' : ''}">${html}</div>`;
  document.body.appendChild(ov);
  document.body.classList.add('modalOn');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    ov.remove();
    if (!document.querySelector('.modal')) document.body.classList.remove('modalOn');
    document.removeEventListener('keydown', key);
    onClose && onClose();
  };
  const key = (e) => {
    if (e.key === 'Escape' && ov === [...document.querySelectorAll('.modal')].pop()) close();
  };
  document.addEventListener('keydown', key);
  ov.addEventListener('click', (e) => {
    if (e.target === ov || e.target.closest('[data-close]')) close();
  });
  return { el: ov, close };
}

/** 확인 창 [취소] [확인] — Promise<boolean> */
export function ask({ title, body = '', ok, cancel = S.common.cancel, danger = false }) {
  return new Promise((res) => {
    let v = false;
    const m = modal(
      `<h3 class="mt">${esc(title)}</h3>${body ? `<p class="muted">${esc(body)}</p>` : ''}<div class="acts end"><button class="btn" data-close>${esc(cancel)}</button><button class="btn ${danger ? 'accent' : 'dark'}" id="askOk">${esc(ok)}</button></div>`,
      { onClose: () => res(v), label: title },
    );
    m.el.querySelector('#askOk').onclick = () => {
      v = true;
      m.close();
    };
    m.el.querySelector('#askOk').focus();
  });
}

/**
 * 파일 받는 곳: 끌어 놓기 + [파일 고르기] + 붙여 넣기(Ctrl+V) 모두 됨 (사용자 규칙 — 모든 업로드 공통)
 * el 안에 input[type=file]을 넣고, 파일이 들어오면 onFiles(File[]) 호출
 */
export function dropzone(el, { accept = 'image/*', multiple = true, onFiles, onText, label = S.common.dropHere, sub = '', pick = S.common.pickFile }) {
  el.classList.add('dz');
  el.tabIndex = 0;
  el.innerHTML = `<span class="dzl">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><button type="button" class="btn small" data-dzpick>${esc(pick)}</button><input type="file" hidden ${multiple ? 'multiple' : ''} accept="${esc(accept)}">`;
  const inp = el.querySelector('input');
  const ok = (f) =>
    !accept ||
    accept.split(',').some((x) => {
      const a = x.trim();
      if (a.startsWith('.')) return (f.name || '').toLowerCase().endsWith(a.toLowerCase()); // 확장자(.docx 등)
      return a.endsWith('/*') ? f.type.startsWith(a.slice(0, -1)) : f.type === a;
    });
  const give = (list) => {
    const files = [...list].filter(ok);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  el.querySelector('[data-dzpick]').onclick = () => inp.click();
  inp.onchange = () => {
    give(inp.files);
    inp.value = '';
  };
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.classList.add('over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    if (e.dataTransfer?.files?.length) give(e.dataTransfer.files);
  });
  el.addEventListener('paste', (e) => {
    const fs = [...(e.clipboardData?.items || [])].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter(Boolean);
    if (fs.length) {
      e.preventDefault();
      give(fs);
      return;
    }
    const t = onText && e.clipboardData?.getData('text/plain');
    if (t && t.trim()) {
      e.preventDefault();
      onText(t);
    }
  });
  return { input: inp };
}

/** 글을 클립보드에 복사(안 되면 글상자를 선택해 둠) */
export async function copyText(text, ta) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (ta) {
      ta.select();
      try {
        return document.execCommand('copy');
      } catch {
        return false;
      }
    }
    return false;
  }
}

// 선 아이콘(그림 문자 대신 선 하나로 그린 작은 그림, 색은 글자색을 따름)
const IC = {
  start: '<path d="M5 12h12"/><path d="M13 6l6 6-6 6"/><path d="M4 4v16"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  lesson: '<rect x="3" y="4" width="18" height="13"/><path d="M10 8.5v5l4.5-2.5z"/><path d="M8 21h8"/>',
  homework: '<rect x="5" y="4" width="14" height="17"/><path d="M9 4V3h6v1"/><path d="M8.5 13l2.5 2.5 4.5-5"/>',
  classes: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M18 14.4c1.8.8 3 2.6 3 4.6"/>',
  timetable: '<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18"/><path d="M8 3v4M16 3v4"/><path d="M7 14h3M14 14h3M7 17.5h3"/>',
  prep: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.2 1.2L7 5"/><path d="M3.5 12l1.2 1.2L7 11"/><circle cx="5" cy="18" r="1.3"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7.5V12l3 2"/>',
  books: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  make: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>',
  exam: '<path d="M4 20V10M10 20V4M16 20v-7"/><path d="M2.5 20.5h19"/>',
  stats: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  briefing: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>',
  plan: '<rect x="3" y="6" width="18" height="13"/><path d="M3 10h18"/><path d="M7 15h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
export const icon = (k, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${IC[k] || IC.home}</svg>`;
