/**
 * Client-side signature background removal, ink recoloring, and auto-trimming.
 * Runs 100% locally via HTML5 Canvas.
 */

export interface ProcessSignatureOptions {
  /** Luminance threshold (0-255). Pixels brighter than this become transparent. Default ~200 */
  threshold: number;
  /** Target ink hex color (e.g. '#0f172a', '#1d4ed8', '#dc2626') */
  inkColor: string;
  /** If true, preserves original alpha (used for canvas-drawn signatures) and only recolors non-transparent pixels */
  isAlreadyTransparent?: boolean;
}

export interface ProcessedSignatureResult {
  dataUrl: string;
  aspectRatio: number;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 15, g: 23, b: 42 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function processSignatureImage(
  rawDataUrl: string,
  options: ProcessSignatureOptions
): Promise<ProcessedSignatureResult> {
  const img = await loadImage(rawDataUrl);
  const maxDim = 1000;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const { r: targetR, g: targetG, b: targetB } = hexToRgb(options.inkColor);
  const threshold = options.threshold;
  const feather = 24;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      let outAlpha = a;
      if (!options.isAlreadyTransparent) {
        // Perceived luminance
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (a < 10 || lum >= threshold) {
          outAlpha = 0;
        } else if (lum > threshold - feather) {
          // Smooth anti-aliased edge
          const ratio = (threshold - lum) / feather;
          outAlpha = Math.round(Math.min(255, Math.max(0, ratio * a)));
        } else {
          // Boost contrast of dark ink
          const strength = Math.min(1, (threshold - lum) / Math.max(40, threshold * 0.6));
          outAlpha = Math.round(Math.min(255, Math.max(0, strength * a)));
        }
      }

      if (outAlpha > 8) {
        data[idx] = targetR;
        data[idx + 1] = targetG;
        data[idx + 2] = targetB;
        data[idx + 3] = outAlpha;

        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      } else {
        data[idx + 3] = 0;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // If image was completely blank, return as-is
  if (maxX < minX || maxY < minY) {
    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspectRatio: w / h,
    };
  }

  // Auto-trim transparent margins with a small 6px padding
  const pad = 6;
  const tx = Math.max(0, minX - pad);
  const ty = Math.max(0, minY - pad);
  const tw = Math.min(w - tx, maxX - minX + 1 + pad * 2);
  const th = Math.min(h - ty, maxY - minY + 1 + pad * 2);

  const trimCanvas = document.createElement('canvas');
  trimCanvas.width = tw;
  trimCanvas.height = th;
  const trimCtx = trimCanvas.getContext('2d');
  if (!trimCtx) {
    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspectRatio: w / h,
    };
  }
  trimCtx.drawImage(canvas, tx, ty, tw, th, 0, 0, tw, th);

  return {
    dataUrl: trimCanvas.toDataURL('image/png'),
    aspectRatio: tw / Math.max(1, th),
  };
}
