// Client-side photo intake (FR-07, NFR-05).
// 1) accept only real JPEG/PNG (checked by file signature, not only the name)
// 2) max 5 MiB
// 3) decode; a corrupt file is rejected
// 4) re-encode to a new JPEG through a canvas. This drops EXIF and any GPS
//    location metadata. The backend must re-encode again on its side.

export const MAX_BYTES = 5 * 1024 * 1024; // 5 MiB
export const ACCEPT = 'image/jpeg,image/png';
const MAX_DIM = 1600;

async function sniff(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return 'png';
  return null;
}

async function decode(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      // some browsers reject the options object
      return await createImageBitmap(blob);
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Average brightness 0-255 from a small sample; used as a simple "usable image" hint. */
function brightness(canvas) {
  const s = document.createElement('canvas');
  s.width = 32;
  s.height = 32;
  const ctx = s.getContext('2d');
  ctx.drawImage(canvas, 0, 0, 32, 32);
  const { data } = ctx.getImageData(0, 0, 32, 32);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  return sum / (data.length / 4);
}

/**
 * Returns { ok: false, reason } with reason 'type' | 'size' | 'corrupt' | 'empty'
 * or { ok: true, blob, width, height, brightness }.
 */
export async function prepareImage(file, { maxDim = MAX_DIM } = {}) {
  if (!file || file.size === 0) return { ok: false, reason: 'empty' };
  if (file.size > MAX_BYTES) return { ok: false, reason: 'size' };
  const kind = await sniff(file);
  if (!kind) return { ok: false, reason: 'type' };

  let bitmap;
  try {
    bitmap = await decode(file);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  const w0 = bitmap.width;
  const h0 = bitmap.height;
  if (!w0 || !h0) return { ok: false, reason: 'corrupt' };

  const scale = Math.min(1, maxDim / Math.max(w0, h0));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w0 * scale);
  canvas.height = Math.round(h0 * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // PNG transparency -> white
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) return { ok: false, reason: 'corrupt' };
  return { ok: true, blob, width: w0, height: h0, brightness: brightness(canvas) };
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
