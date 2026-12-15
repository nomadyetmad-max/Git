// 숙제 사진 줄이기(화면 공통): 긴 변 1600px JPEG로 — 올리는 시간·저장 공간·채점 비용을 줄임.
// 읽을 수 없는 형식(예: 일부 기기의 HEIC)이면 원본 그대로 돌려줍니다.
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
