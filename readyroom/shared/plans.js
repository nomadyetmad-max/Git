// 플랜·한도 — 한 곳에서만 정의합니다(설계서 3.2 + 결정 4·12·13·14 추천안).
// 서버의 한도 계산과 앱의 한도 막대가 모두 이 표를 씁니다.

                                                                       
export const PLAN_IDS           = ['free', 'lite', 'basic', 'premium', 'academy'];

/** 앱이 보내는 프리셋 번호(공개해도 되는 이름표). 양식 글은 서버 비밀 보관소에만 있습니다. */
                                                                                                  

                             
               
                       
                                   
                     
                     
                         
                                                      
                      
                    
                     
                         
                      
                                  
                
                   
                       
                                          
                    
                            
                    
                
                       
                  
 

const ALL             = ['p_main', 'p_wb', 'p_vocab', 'p_make', 'p_syn', 'p_review', 'p_exam'];
/** 자료 만들기 프리셋(시험지 p_exam은 따로 '횟수'로 셈) */
const MATERIAL_ALL             = ['p_main', 'p_wb', 'p_vocab', 'p_make', 'p_syn', 'p_review'];

export const PLANS                             = {
  free: { name: '무료', priceMonthly: 0, pagesTotal: 20, pagesPerPreset: 20, presets: ['p_main'], examPapers: 0, gradePhotos: 100, books: 3, examAnalyses: 0, nowPerDay: 1, nowLifetimeOnly: true, seats: 1, shared: false },
  lite: { name: '라이트', priceMonthly: 9900, pagesTotal: 200, pagesPerPreset: 100, presets: ['p_main', 'p_wb'], examPapers: 1, gradePhotos: 500, books: 20, examAnalyses: 1, nowPerDay: 3, seats: 1, shared: false },
  basic: { name: '베이직', priceMonthly: 14900, pagesTotal: 400, pagesPerPreset: 200, presets: ['p_main', 'p_wb', 'p_vocab'], examPapers: 10, gradePhotos: 1500, books: Infinity, examAnalyses: 5, nowPerDay: 5, seats: 1, shared: false },
  premium: { name: '프리미엄', priceMonthly: 24900, pagesTotal: 600, pagesPerPreset: 300, presets: MATERIAL_ALL, examPapers: 30, gradePhotos: 3000, books: Infinity, examAnalyses: Infinity, nowPerDay: 10, seats: 1, shared: false },
  academy: { name: '학원', priceMonthly: 100000, pagesTotal: 1500, pagesPerPreset: 1500, presets: ['p_main', 'p_wb', 'p_vocab'], examPapers: 50, gradePhotos: 1500, books: Infinity, examAnalyses: 5, nowPerDay: 5, seats: 10, shared: true },
};

/** 연간 결제 가격(설계서 3.3) */
export const ANNUAL_PRICE                                  = { lite: 110500, basic: 160900, premium: 254000, academy: 1080000 };

/** 쪽당 예상 원가(원) — 무료 전체 월 예산 상한 계산용(설계서 4.1·4.2) */
export const COST_PER_PAGE_WON = { now: 31, night: 16 }         ;
/** 무료 사용자 전체 월 예산 상한(원) — 설계서 4.4 추천 */
export const FREE_MONTHLY_BUDGET_WON = 100000;

/** 프리셋 한 번에 지문 하나당 만들어지는 쪽수(서버가 실제 결과 쪽수로 다시 셈) */
export const PAGES_PER_PASSAGE                           = { p_main: 4, p_wb: 2, p_vocab: 1, p_make: 3, p_syn: 1, p_review: 2, p_exam: 3 };

export const isPlanId = (x         )              => typeof x === 'string' && (PLAN_IDS            ).includes(x);
export const isPresetId = (x         )                => typeof x === 'string' && (ALL            ).includes(x);
