// 숙제 사진 줄이기(화면 공통): 긴 변 1600px JPEG로 — 올리는 시간·저장 공간·채점 비용을 줄임.
// 숙제 제출 사진은 채점 때 조각으로 나눠 크게 보도록 긴 변 3000px까지(shrinkForUpload) + 채점용 조각(piecesOf).
// 읽을 수 없는 형식(예: 일부 기기의 HEIC)이면 원본 그대로 돌려줍니다.
import { planPieces, PIECE_MAX,                } from './grading.js';

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
export const MAX_PHOTOS = 8;

export async function shrinkImage(file      , max = 1600, quality = 0.85)                {
  const g = globalThis       ;
  try {
    const bmp = await g.createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k);
    const h = Math.round(bmp.height * k);
    let out              = null;
    if (g.OffscreenCanvas) {
      const c = new g.OffscreenCanvas(w, h);
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      out = await c.convertToBlob({ type: 'image/jpeg', quality });
    } else if (g.document) {
      const c = g.document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      out = await new Promise             ((res) => c.toBlob(res, 'image/jpeg', quality));
    }
    bmp.close?.();
    return out && out.size < file.size ? out : file;
  } catch {
    return file;
  }
}

/** 서버 임시 주소로 올리기: urlFn() → {url, key}, put → key */
export async function putPhoto(blob      , getUrl                                                                              , full                       )                         {
  const type = PHOTO_TYPES.includes(blob.type) ? blob.type : 'image/jpeg';
  const u = await getUrl(type, blob.size);
  if (!u) return null;
  try {
    const r = await fetch(full(u.url), { method: 'PUT', headers: { 'content-type': type }, body: blob });
    return r.ok ? u.key : null;
  } catch {
    return null;
  }
}

/** 서명된 주소의 사진을 blob: 주소로(앱 화면 보안 규칙상 서버 주소 그림을 바로 못 붙이므로) */
export async function photoSrc(url        )                  {
  try {
    const r = await fetch(url);
    if (!r.ok) return '';
    return URL.createObjectURL(await r.blob());
  } catch {
    return '';
  }
}

async function drawTo(bmp     , sx        , sy        , sw        , sh        , w        , h        , quality        )                       {
  const g = globalThis       ;
  if (g.OffscreenCanvas) {
    const c = new g.OffscreenCanvas(w, h);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
    x.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
    return c.convertToBlob({ type: 'image/jpeg', quality });
  }
  if (!g.document) return null;
  const c = g.document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, w, h);
  x.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  return new Promise             ((res) => c.toBlob(res, 'image/jpeg', quality));
}

/** 숙제 사진 올리기용: 긴 변 3000px에서 시작해 서버·채점 한도(약 2.9MB) 안에 들 때까지 크기·화질을 조금씩 낮춤 */
export const UPLOAD_MAX_BYTES = 2.9 * 1024 * 1024;
export async function shrinkForUpload(file      )                {
  for (const [max, q] of [[3000, 0.85], [3000, 0.76], [2600, 0.76], [2200, 0.74], [1800, 0.72], [1600, 0.7]]) {
    const b = await shrinkImage(file, max, q);
    if (b.size <= UPLOAD_MAX_BYTES) return b;
  }
  return shrinkImage(file, 1400, 0.65);
}

/** 채점용 조각: 큰 사진을 긴 쪽으로 2~3조각(이웃 조각 약 10% 겹침), 조각마다 긴 변 1568px. 작은 사진은 [] (원본을 그대로 씀) */
export async function piecesOf(blob      )                                          {
  const g = globalThis       ;
  try {
    const bmp = await g.createImageBitmap(blob);
    const W = bmp.width;
    const H = bmp.height;
    const plan = planPieces(W, H);
    if (plan.length < 2) {
      bmp.close?.();
      return [];
    }
    const out                                 = [];
    for (const p of plan) {
      const L = p.axis === 'y' ? H : W;
      const s = Math.round(p.a * L);
      const e = Math.round(p.b * L);
      const sw = p.axis === 'y' ? W : e - s;
      const sh = p.axis === 'y' ? e - s : H;
      const k = Math.min(1, PIECE_MAX / Math.max(sw, sh));
      const b = await drawTo(bmp, p.axis === 'y' ? 0 : s, p.axis === 'y' ? s : 0, sw, sh, Math.round(sw * k), Math.round(sh * k), 0.9);
      if (!b) {
        bmp.close?.();
        return [];
      }
      out.push({ ...p, blob: b });
    }
    bmp.close?.();
    return out;
  } catch {
    return [];
  }
}

/** 사진 품질: 평균 밝기(어두움)·라플라시안 분산(흐림). 막지 않고 다시 찍을지만 물을 때 씀 */
export const QUALITY_LIMIT = { dark: 85, blur: 40 };
export async function photoQuality(blob      )                                                                                  {
  const g = globalThis       ;
  try {
    const bmp = await g.createImageBitmap(blob);
    const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
    const w = Math.max(8, Math.round(bmp.width * k));
    const h = Math.max(8, Math.round(bmp.height * k));
    const c = g.OffscreenCanvas ? new g.OffscreenCanvas(w, h) : Object.assign(g.document.createElement('canvas'), { width: w, height: h });
    const x = c.getContext('2d');
    x.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const d = x.getImageData(0, 0, w, h).data;
    const gray = new Float32Array(w * h);
    let sum = 0;
    for (let i = 0; i < w * h; i++) {
      const v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      gray[i] = v;
      sum += v;
    }
    let s1 = 0;
    let s2 = 0;
    let n = 0;
    for (let y = 1; y < h - 1; y++)
      for (let z = 1; z < w - 1; z++) {
        const i = y * w + z;
        const l = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
        s1 += l;
        s2 += l * l;
        n++;
      }
    const mean = sum / (w * h);
    const sharp = n ? s2 / n - (s1 / n) ** 2 : 0;
    return { mean, sharp, dark: mean < QUALITY_LIMIT.dark, blurry: sharp < QUALITY_LIMIT.blur };
  } catch {
    return null;
  }
}

/** 숙제 사진 하나 올리기(+ 채점용 조각): {key, parts:[{key,k,n,a,b,axis}]} — 조각을 못 올려도 사진은 냄 */
export async function putHomeworkPhoto(blob      , getUrl                                                                              , full                       ) {
  const key = await putPhoto(blob, getUrl, full);
  if (!key) return null;
  const parts                                                                              = [];
  for (const p of await piecesOf(blob)) {
    const pk = await putPhoto(p.blob, getUrl, full);
    if (!pk) return { key, parts: [] };
    parts.push({ key: pk, k: p.k, n: p.n, a: p.a, b: p.b, axis: p.axis });
  }
  return { key, parts };
}
