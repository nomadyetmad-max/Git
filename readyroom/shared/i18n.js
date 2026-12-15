// 화면 언어 고르기(한국어 | English) — 화면 글자만 바뀝니다. 만드는 자료·문자 글은 한국어 그대로.
// 고른 언어는 이 기기에 기억(localStorage 'rr.lang'), 처음에는 브라우저 언어가 ko면 한국어, 아니면 English.
// 앱 화면 코드는 strings.ko 대신 이 파일의 S 를 씁니다.
import { S as KO } from './strings.ko.js';
import { S as EN } from './strings.en.js';
import { APP_NAME, APP_NAME_EN } from './brand.js';

                               
const KEY = 'rr.lang';
// 공통 폴더는 화면 없는 환경(서버·테스트)에서도 읽히므로 화면 객체는 any 로 다룹니다
const g      = globalThis;

export function detectLang()       {
  try {
    const v = g.localStorage?.getItem(KEY);
    if (v === 'ko' || v === 'en') return v;
  } catch {
    /* 저장 공간을 못 쓰는 환경 */
  }
  const nav = String(g.navigator?.language || 'ko').toLowerCase();
  return nav.startsWith('ko') ? 'ko' : 'en';
}

export const LANG       = detectLang();
export const S = LANG === 'en' ? EN : KO;
export const APP_TITLE = LANG === 'en' ? APP_NAME_EN : APP_NAME;

try {
  if (g.document) g.document.documentElement.lang = LANG;
} catch {
  /* 화면 없는 환경 */
}

/** 언어 바꾸기: 기억하고 화면을 다시 엶 */
export function setLang(l      ) {
  try {
    g.localStorage?.setItem(KEY, l);
  } catch {
    /* 기억 못 해도 이번 화면은 바꿈 */
  }
  g.location?.reload();
}

/** '한국어 | English' 작은 전환(버튼 두 개). data-lang 버튼을 누르면 setLang */
export function langSwitchHtml()         {
  const b = (l      , t        ) => `<button type="button" class="langbtn" data-lang="${l}" lang="${l}" ${l === LANG ? 'aria-current="true"' : ''}>${t}</button>`;
  return `<span class="langsw" role="group" aria-label="${S.lang.label}" data-i18n-keep>${b('ko', S.lang.ko)}<span aria-hidden="true">|</span>${b('en', S.lang.en)}</span>`;
}

/** 문서 전체에서 언어 전환 버튼 누르기를 한 번만 연결 */
export function wireLangSwitch() {
  const d = g.document;
  if (!d || d.__rrLang) return;
  d.__rrLang = true;
  d.addEventListener('click', (e     ) => {
    const t = e.target?.closest?.('[data-lang]');
    if (!t) return;
    const l = t.dataset.lang        ;
    if (l !== LANG) setLang(l);
  });
}
