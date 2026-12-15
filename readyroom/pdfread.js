// 파일에서 글 꺼내기(앱 안에서만, 인터넷 없이):
// - PDF: pdf.js(vendor/, Apache-2.0 — Be Ready에서 쓰던 그대로)로 쪽마다 글자 읽기, 글자가 없는 쪽(스캔)은 그림(JPEG)으로
// - 워드(.docx)·한글(.hwpx): 압축 파일 속 글(XML)만 읽기 — 예전 HWP 형식은 읽지 않음
// - .txt
let libP = null;
const base = () => new URL('./vendor/', import.meta.url).href; // 이 파일 옆 vendor/ (웹 /readyroom 아래에서도 맞게)
function lib() {
  if (!libP)
    libP = import(base() + 'pdf.min.js')
      .then((m) => {
        m.GlobalWorkerOptions.workerSrc = base() + 'pdf.worker.min.js';
        return m;
      })
      .catch((e) => {
        libP = null;
        throw e;
      });
  return libP;
}

/** PDF 열기 → { pages, text(i), image(i, width) , close() } */
export async function openPdf(blob) {
  const m = await lib();
  const doc = await m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: base() + 'cmaps/', cMapPacked: true, isEvalSupported: false, useSystemFonts: false }).promise;
  return {
    pages: doc.numPages,
    async text(i) {
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      let s = '';
      for (const it of tc.items) {
        if (typeof it.str !== 'string') continue;
        s += it.str + (it.hasEOL ? '\n' : ' ');
      }
      pg.cleanup();
      return s.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
    },
    async image(i, width = 1400) {
      const pg = await doc.getPage(i);
      const v0 = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: width / v0.width });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvas: c, canvasContext: x, viewport: vp }).promise;
      pg.cleanup();
      return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    },
    async close() {
      try {
        await doc.destroy();
      } catch {
        /* 무시 */
      }
    },
  };
}

// ---------- 압축(zip) 속 글 읽기: 브라우저 기본 기능(DecompressionStream)만 씀 ----------
async function unzipEntries(blob, want) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) return [];
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  const dec = new TextDecoder();
  for (let k = 0; k < n && p + 46 <= buf.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true);
    const el = dv.getUint16(p + 30, true);
    const cl = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (!want.test(name)) continue;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const data = buf.subarray(start, start + csize);
    let text;
    if (method === 0) text = dec.decode(data);
    else if (method === 8) text = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    else continue;
    out.push({ name, text });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

const xmlText = (xml, para) =>
  xml
    .replace(new RegExp(`</${para}>`, 'g'), '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

/** 파일 종류 알아보기 */
export function kindOf(f) {
  const n = (f.name || '').toLowerCase();
  if (f.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (/^image\/(jpeg|png|webp)$/.test(f.type)) return 'image';
  if (n.endsWith('.docx')) return 'docx';
  if (n.endsWith('.hwpx')) return 'hwpx';
  if (n.endsWith('.hwp')) return 'hwp';
  if (f.type.startsWith('text/') || n.endsWith('.txt')) return 'text';
  return 'other';
}

/** 워드·한글(HWPX)·텍스트 → 글 */
export async function fileText(f) {
  const k = kindOf(f);
  if (k === 'text') return (await f.text()).trim();
  if (k === 'docx') return (await unzipEntries(f, /^word\/document\.xml$/)).map((e) => xmlText(e.text, 'w:p')).join('\n');
  if (k === 'hwpx') return (await unzipEntries(f, /^Contents\/section\d+\.xml$/)).map((e) => xmlText(e.text, 'hp:p')).join('\n');
  return '';
}
