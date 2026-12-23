import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { zipSync } from 'fflate';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import type {
  Annotation,
  PageItem,
  PageNumberConfig,
  SourceDocument,
  TextFontFamily,
  WatermarkConfig,
} from '../types/pdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const SOURCE_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
];

let docColorCounter = 0;

export function nextSourceColor(): string {
  const color = SOURCE_COLORS[docColorCounter % SOURCE_COLORS.length];
  docColorCounter += 1;
  return color;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

function hexToPdfRgb(hex: string) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0, 0, 0);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

/** Cache of loaded pdfjs documents by SourceDocument.id */
const pdfJsDocCache = new Map<string, pdfjsLib.PDFDocumentProxy>();

async function getPdfJsDoc(doc: SourceDocument): Promise<pdfjsLib.PDFDocumentProxy> {
  const cached = pdfJsDocCache.get(doc.id);
  if (cached) return cached;
  // Pass a copy of bytes so pdfjs transferring buffer to worker doesn't detach our Uint8Array
  const loadingTask = pdfjsLib.getDocument({ data: doc.bytes.slice() });
  const pdf = await loadingTask.promise;
  pdfJsDocCache.set(doc.id, pdf);
  return pdf;
}

export async function loadPdfFile(
  file: File
): Promise<{ sourceDoc: SourceDocument; pages: PageItem[] }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Validate with pdf-lib first to catch encryption or corruption cleanly
  let pdfLibDoc: PDFDocument;
  try {
    pdfLibDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('encrypt') || msg.toLowerCase().includes('password')) {
      throw new Error(
        `"${file.name}" is password-protected or encrypted. GhaniPDF cannot modify encrypted PDFs in the browser.`
      );
    }
    throw new Error(`Could not read "${file.name}": ${msg}`);
  }

  // Check for XFA dynamic forms
  try {
    const form = pdfLibDoc.getForm();
    if (form.hasXFA()) {
      throw new Error(
        `"${file.name}" uses dynamic XFA forms, which are not supported by browser PDF editors.`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('XFA')) {
      throw err;
    }
    // Ignore benign getForm errors on non-form PDFs
  }

  const docId = uid('doc');
  const colorTag = nextSourceColor();
  const pageCount = pdfLibDoc.getPageCount();

  const sourceDoc: SourceDocument = {
    id: docId,
    name: file.name,
    bytes,
    pageCount,
    colorTag,
  };

  // Pre-warm pdfjs doc
  await getPdfJsDoc(sourceDoc);

  const pages: PageItem[] = [];
  for (let i = 0; i < pageCount; i++) {
    const libPage = pdfLibDoc.getPage(i);
    const { width, height } = libPage.getSize();
    const rawRot = libPage.getRotation().angle % 360;
    const normRot = (((rawRot < 0 ? rawRot + 360 : rawRot) % 360) as 0 | 90 | 180 | 270);
    const validRot = [0, 90, 180, 270].includes(normRot) ? normRot : 0;

    pages.push({
      id: uid('pg'),
      kind: 'pdf',
      sourceDocId: docId,
      sourcePageIndex: i,
      widthPt: width,
      heightPt: height,
      rotation: validRot,
      sourceName: file.name,
      colorTag,
    });
  }

  return { sourceDoc, pages };
}

export async function loadImageAsPage(file: File): Promise<PageItem> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  const mime: 'image/png' | 'image/jpeg' = isPng ? 'image/png' : 'image/jpeg';

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.width || 595, h: img.height || 842 });
    img.onerror = reject;
    img.src = dataUrl;
  });

  // Normalize to ~A4 scale in points while preserving aspect ratio
  const maxWidthPt = 595.28;
  const scale = maxWidthPt / dims.w;
  const widthPt = Math.round(dims.w * scale * 100) / 100;
  const heightPt = Math.round(dims.h * scale * 100) / 100;

  return {
    id: uid('pg'),
    kind: 'image',
    imageBytes: bytes,
    imageMime: mime,
    imageDataUrl: dataUrl,
    widthPt,
    heightPt,
    rotation: 0,
    sourceName: file.name,
    colorTag: '#14b8a6',
  };
}

export function createBlankPage(
  colorHex: string,
  widthPt = 595.28,
  heightPt = 842.04
): PageItem {
  return {
    id: uid('pg'),
    kind: 'blank',
    blankColor: colorHex,
    widthPt,
    heightPt,
    rotation: 0,
    sourceName: `Blank (${colorHex.toUpperCase()})`,
    colorTag: '#64748b',
  };
}

export function getVisualDimensionsPt(page: PageItem): { width: number; height: number } {
  if (page.rotation === 90 || page.rotation === 270) {
    return { width: page.heightPt, height: page.widthPt };
  }
  return { width: page.widthPt, height: page.heightPt };
}

export async function renderPageToCanvas(
  page: PageItem,
  sourceDocs: Map<string, SourceDocument>,
  canvas: HTMLCanvasElement,
  targetWidthPx: number
): Promise<void> {
  const visual = getVisualDimensionsPt(page);
  const aspect = visual.height / Math.max(1, visual.width);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(40, Math.round(targetWidthPx));
  const cssH = Math.max(40, Math.round(cssW * aspect));

  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (page.kind === 'blank') {
    ctx.fillStyle = page.blankColor || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }

  if (page.kind === 'image' && page.imageDataUrl) {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = page.imageDataUrl!;
    });
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((page.rotation * Math.PI) / 180);
    const drawW = page.rotation === 90 || page.rotation === 270 ? canvas.height : canvas.width;
    const drawH = page.rotation === 90 || page.rotation === 270 ? canvas.width : canvas.height;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return;
  }

  if (page.kind === 'pdf' && page.sourceDocId && page.sourcePageIndex !== undefined) {
    const srcDoc = sourceDocs.get(page.sourceDocId);
    if (!srcDoc) return;
    const pdfJsDoc = await getPdfJsDoc(srcDoc);
    const pdfPage = await pdfJsDoc.getPage(page.sourcePageIndex + 1);

    const baseViewport = pdfPage.getViewport({ scale: 1, rotation: page.rotation });
    const scale = canvas.width / baseViewport.width;
    const viewport = pdfPage.getViewport({ scale, rotation: page.rotation });

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await pdfPage.render({
      canvasContext: ctx,
      viewport,
    }).promise;
  }
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  const safeMax = Math.max(20, maxWidth);

  for (const para of paragraphs) {
    if (para === '') {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      const width = font.widthOfTextAtSize(candidate, fontSize);
      if (width <= safeMax || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function dataUrlToBytes(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export function formatPageNumberLabel(
  config: PageNumberConfig,
  pageIndexZeroBased: number,
  totalPages: number
): string {
  const num = config.startAt + pageIndexZeroBased;
  const total = config.startAt + totalPages - 1;
  let core = `${num}`;
  if (config.format === 'num-of-total') core = `${num} / ${total}`;
  else if (config.format === 'page-num-of-total')
    core = `Page ${num} of ${total}`;
  return config.prefix ? `${config.prefix} ${core}` : core;
}

export async function exportPagesToPdf(
  pagesToExport: PageItem[],
  sourceDocs: Map<string, SourceDocument>,
  annotations: Annotation[],
  pageNumberConfig?: PageNumberConfig,
  watermarkConfig?: WatermarkConfig
): Promise<Uint8Array> {
  const outPdf = await PDFDocument.create();

  // Cache loaded source PDFDocuments and embedded fonts/images
  const loadedSources = new Map<string, PDFDocument>();
  const fontCache = new Map<string, PDFFont>();
  const sigImageCache = new Map<string, PDFImage>();

  const getFont = async (
    family: TextFontFamily,
    bold = false,
    italic = false
  ): Promise<PDFFont> => {
    const key = `${family}_${bold ? 'B' : ''}_${italic ? 'I' : ''}`;
    const cached = fontCache.get(key);
    if (cached) return cached;

    let std = StandardFonts.Helvetica;
    if (family === 'TimesRoman') {
      std =
        bold && italic
          ? StandardFonts.TimesRomanBoldItalic
          : bold
            ? StandardFonts.TimesRomanBold
            : italic
              ? StandardFonts.TimesRomanItalic
              : StandardFonts.TimesRoman;
    } else if (family === 'Courier') {
      std =
        bold && italic
          ? StandardFonts.CourierBoldOblique
          : bold
            ? StandardFonts.CourierBold
            : italic
              ? StandardFonts.CourierOblique
              : StandardFonts.Courier;
    } else {
      std =
        bold && italic
          ? StandardFonts.HelveticaBoldOblique
          : bold
            ? StandardFonts.HelveticaBold
            : italic
              ? StandardFonts.HelveticaOblique
              : StandardFonts.Helvetica;
    }
    const font = await outPdf.embedFont(std);
    fontCache.set(key, font);
    return font;
  };

  for (let exportIdx = 0; exportIdx < pagesToExport.length; exportIdx++) {
    const pageItem = pagesToExport[exportIdx];
    let outPage: PDFPage;

    if (pageItem.kind === 'blank') {
      const vis = getVisualDimensionsPt(pageItem);
      outPage = outPdf.addPage([vis.width, vis.height]);
      const bg = pageItem.blankColor || '#ffffff';
      if (bg.toLowerCase() !== '#ffffff' && bg.toLowerCase() !== '#fff') {
        outPage.drawRectangle({
          x: 0,
          y: 0,
          width: vis.width,
          height: vis.height,
          color: hexToPdfRgb(bg),
        });
      }
    } else if (pageItem.kind === 'image' && pageItem.imageBytes) {
      const vis = getVisualDimensionsPt(pageItem);
      outPage = outPdf.addPage([vis.width, vis.height]);
      const embeddedImg =
        pageItem.imageMime === 'image/png'
          ? await outPdf.embedPng(pageItem.imageBytes)
          : await outPdf.embedJpg(pageItem.imageBytes);

      if (pageItem.rotation === 0) {
        outPage.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: vis.width,
          height: vis.height,
        });
      } else if (pageItem.rotation === 90) {
        outPage.drawImage(embeddedImg, {
          x: 0,
          y: vis.height,
          width: pageItem.widthPt,
          height: pageItem.heightPt,
          rotate: degrees(-90),
        });
      } else if (pageItem.rotation === 180) {
        outPage.drawImage(embeddedImg, {
          x: vis.width,
          y: vis.height,
          width: pageItem.widthPt,
          height: pageItem.heightPt,
          rotate: degrees(180),
        });
      } else {
        outPage.drawImage(embeddedImg, {
          x: vis.width,
          y: 0,
          width: pageItem.widthPt,
          height: pageItem.heightPt,
          rotate: degrees(90),
        });
      }
    } else if (
      pageItem.kind === 'pdf' &&
      pageItem.sourceDocId &&
      pageItem.sourcePageIndex !== undefined
    ) {
      let srcPdf = loadedSources.get(pageItem.sourceDocId);
      if (!srcPdf) {
        const srcDoc = sourceDocs.get(pageItem.sourceDocId);
        if (!srcDoc) continue;
        srcPdf = await PDFDocument.load(srcDoc.bytes);
        loadedSources.set(pageItem.sourceDocId, srcPdf);
      }

      if (pageItem.rotation === 0) {
        const [copied] = await outPdf.copyPages(srcPdf, [pageItem.sourcePageIndex]);
        copied.setRotation(degrees(0));
        outPage = outPdf.addPage(copied);
      } else {
        // Embed page so rotated output has upright 0-deg coordinate space for annotations
        const srcPage = srcPdf.getPage(pageItem.sourcePageIndex);
        const embedded = await outPdf.embedPage(srcPage);
        const vis = getVisualDimensionsPt(pageItem);
        outPage = outPdf.addPage([vis.width, vis.height]);

        if (pageItem.rotation === 90) {
          outPage.drawPage(embedded, {
            x: 0,
            y: vis.height,
            width: pageItem.widthPt,
            height: pageItem.heightPt,
            rotate: degrees(-90),
          });
        } else if (pageItem.rotation === 180) {
          outPage.drawPage(embedded, {
            x: vis.width,
            y: vis.height,
            width: pageItem.widthPt,
            height: pageItem.heightPt,
            rotate: degrees(180),
          });
        } else {
          outPage.drawPage(embedded, {
            x: vis.width,
            y: 0,
            width: pageItem.widthPt,
            height: pageItem.heightPt,
            rotate: degrees(90),
          });
        }
      }
    } else {
      continue;
    }

    const { width: pageW, height: pageH } = outPage.getSize();
    // Draw whiteout & highlight underneath text & signatures
    const layerOrder = (t: Annotation['type']) =>
      t === 'whiteout' ? 0 : t === 'highlight' ? 1 : 2;
    const pageAnns = annotations
      .filter((a) => a.pageId === pageItem.id)
      .sort((a, b) => layerOrder(a.type) - layerOrder(b.type));

    for (const ann of pageAnns) {
      const boxX = ann.x * pageW;
      const boxW = ann.width * pageW;
      const boxH = ann.height * pageH;
      const boxY = (1 - ann.y - ann.height) * pageH;

      if (ann.type === 'whiteout') {
        outPage.drawRectangle({
          x: boxX,
          y: boxY,
          width: boxW,
          height: boxH,
          color: hexToPdfRgb(ann.color),
          opacity: 1,
        });
      } else if (ann.type === 'highlight') {
        outPage.drawRectangle({
          x: boxX,
          y: boxY,
          width: boxW,
          height: boxH,
          color: hexToPdfRgb(ann.color),
          opacity: ann.opacity,
        });
      } else if (ann.type === 'signature') {
        let img = sigImageCache.get(ann.dataUrl);
        if (!img) {
          const pngBytes = await dataUrlToBytes(ann.dataUrl);
          img = await outPdf.embedPng(pngBytes);
          sigImageCache.set(ann.dataUrl, img);
        }
        outPage.drawImage(img, {
          x: boxX,
          y: boxY,
          width: boxW,
          height: boxH,
        });
      } else if (ann.type === 'text') {
        if (ann.hasBox) {
          outPage.drawRectangle({
            x: boxX,
            y: boxY,
            width: boxW,
            height: boxH,
            color: hexToPdfRgb(ann.boxFillColor),
            opacity: ann.boxFillOpacity,
            borderColor:
              ann.boxBorderWidth > 0 ? hexToPdfRgb(ann.boxBorderColor) : undefined,
            borderWidth: ann.boxBorderWidth,
          });
        }

        const font = await getFont(ann.fontFamily, ann.bold, ann.italic);
        const padX = ann.hasBox ? 6 : 2;
        const padY = ann.hasBox ? 6 : 2;
        const availW = Math.max(10, boxW - padX * 2);
        const lines = wrapTextLines(ann.text, font, ann.fontSize, availW);
        const lineHeight = ann.fontSize * 1.25;
        let cursorY = boxY + boxH - padY - ann.fontSize;
        const align = ann.textAlign || 'left';

        for (const line of lines) {
          if (cursorY < boxY + 2) break;
          if (line.length > 0) {
            let lineX = boxX + padX;
            if (align !== 'left') {
              const lineW = font.widthOfTextAtSize(line, ann.fontSize);
              if (align === 'center') {
                lineX = boxX + padX + Math.max(0, (availW - lineW) / 2);
              } else if (align === 'right') {
                lineX = boxX + padX + Math.max(0, availW - lineW);
              }
            }
            outPage.drawText(line, {
              x: lineX,
              y: cursorY,
              size: ann.fontSize,
              font,
              color: hexToPdfRgb(ann.textColor),
            });
          }
          cursorY -= lineHeight;
        }
      }
    }
    // Optional Watermark overlay
    if (watermarkConfig?.enabled) {
      if (watermarkConfig.kind === 'text' && watermarkConfig.text.trim()) {
        const font = await getFont('Helvetica');
        const sz = watermarkConfig.fontSize;
        const txt = watermarkConfig.text;
        const textW = font.widthOfTextAtSize(txt, sz);
        if (watermarkConfig.position === 'bottom-right') {
          outPage.drawText(txt, {
            x: Math.max(16, pageW - textW - 24),
            y: 22,
            size: sz,
            font,
            color: hexToPdfRgb(watermarkConfig.color),
            opacity: watermarkConfig.opacity,
          });
        } else {
          const rad = (watermarkConfig.angle * Math.PI) / 180;
          const cx = pageW / 2 - (textW / 2) * Math.cos(rad);
          const cy = pageH / 2 - (textW / 2) * Math.sin(rad);
          outPage.drawText(txt, {
            x: cx,
            y: cy,
            size: sz,
            font,
            color: hexToPdfRgb(watermarkConfig.color),
            opacity: watermarkConfig.opacity,
            rotate: degrees(watermarkConfig.angle),
          });
        }
      } else if (
        watermarkConfig.kind === 'image' &&
        watermarkConfig.imageDataUrl
      ) {
        let wmImg = sigImageCache.get(watermarkConfig.imageDataUrl);
        if (!wmImg) {
          const bytes = await dataUrlToBytes(watermarkConfig.imageDataUrl);
          wmImg = watermarkConfig.imageDataUrl.includes('image/png')
            ? await outPdf.embedPng(bytes)
            : await outPdf.embedJpg(bytes);
          sigImageCache.set(watermarkConfig.imageDataUrl, wmImg);
        }
        const imgAspect = wmImg.width / Math.max(1, wmImg.height);
        const targetW =
          watermarkConfig.position === 'bottom-right'
            ? pageW * 0.18
            : pageW * 0.45;
        const targetH = targetW / Math.max(0.2, imgAspect);
        const x =
          watermarkConfig.position === 'bottom-right'
            ? pageW - targetW - 20
            : (pageW - targetW) / 2;
        const y =
          watermarkConfig.position === 'bottom-right'
            ? 20
            : (pageH - targetH) / 2;
        outPage.drawImage(wmImg, {
          x,
          y,
          width: targetW,
          height: targetH,
          opacity: watermarkConfig.opacity,
        });
      }
    }

    // Optional Page Numbers overlay
    if (pageNumberConfig?.enabled) {
      const font = await getFont('Helvetica');
      const label = formatPageNumberLabel(
        pageNumberConfig,
        exportIdx,
        pagesToExport.length
      );
      const sz = pageNumberConfig.fontSize;
      const textW = font.widthOfTextAtSize(label, sz);
      const marginX = 24;
      const marginY = 18;
      const isTop = pageNumberConfig.position.startsWith('top');
      const y = isTop ? pageH - marginY - sz : marginY;
      let x = marginX;
      if (pageNumberConfig.position.endsWith('center')) {
        x = (pageW - textW) / 2;
      } else if (pageNumberConfig.position.endsWith('right')) {
        x = Math.max(marginX, pageW - textW - marginX);
      }
      outPage.drawText(label, {
        x,
        y,
        size: sz,
        font,
        color: hexToPdfRgb(pageNumberConfig.color),
      });
    }
  }

  return await outPdf.save();
}

export async function compressPagesToPdf(
  pagesToExport: PageItem[],
  sourceDocs: Map<string, SourceDocument>,
  annotations: Annotation[],
  options: { quality: number; renderWidthPx: number },
  pageNumberConfig?: PageNumberConfig,
  watermarkConfig?: WatermarkConfig
): Promise<Uint8Array> {
  // First bake annotations/numbers/watermarks into a clean PDF, or render directly
  const fullBytes = await exportPagesToPdf(
    pagesToExport,
    sourceDocs,
    annotations,
    pageNumberConfig,
    watermarkConfig
  );
  const loaded = await pdfjsLib.getDocument({ data: fullBytes.slice() }).promise;
  const compressedPdf = await PDFDocument.create();

  for (let i = 1; i <= loaded.numPages; i++) {
    const page = await loaded.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = options.renderWidthPx / Math.max(1, baseVp.width);
    const vp = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const jpgDataUrl = canvas.toDataURL('image/jpeg', options.quality);
    const jpgBytes = await dataUrlToBytes(jpgDataUrl);
    const jpgImg = await compressedPdf.embedJpg(jpgBytes);

    const outPg = compressedPdf.addPage([baseVp.width, baseVp.height]);
    outPg.drawImage(jpgImg, {
      x: 0,
      y: 0,
      width: baseVp.width,
      height: baseVp.height,
    });
  }

  return await compressedPdf.save();
}

export async function exportPagesAsImages(
  pagesToExport: PageItem[],
  sourceDocs: Map<string, SourceDocument>,
  annotations: Annotation[],
  format: 'png' | 'jpeg',
  baseName: string,
  pageNumberConfig?: PageNumberConfig,
  watermarkConfig?: WatermarkConfig
): Promise<void> {
  const fullBytes = await exportPagesToPdf(
    pagesToExport,
    sourceDocs,
    annotations,
    pageNumberConfig,
    watermarkConfig
  );
  const loaded = await pdfjsLib.getDocument({ data: fullBytes.slice() }).promise;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';

  const zipFiles: Record<string, Uint8Array> = {};

  for (let i = 1; i <= loaded.numPages; i++) {
    const page = await loaded.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = 1400 / Math.max(1, baseVp.width);
    const vp = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const dataUrl = canvas.toDataURL(mime, 0.92);
    if (loaded.numPages === 1) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${baseName}_page_${i}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    const bytes = await dataUrlToBytes(dataUrl);
    zipFiles[`${baseName}_page_${String(i).padStart(3, '0')}.${ext}`] = bytes;
  }

  const zipped = zipSync(zipFiles, { level: 0 });
  triggerBlobDownload(zipped, `${baseName}_${ext}_pages.zip`, 'application/zip');
}

export type SplitMode = 'every-n' | 'ranges' | 'max-size' | 'even-odd';

export interface SplitOptions {
  mode: SplitMode;
  everyN?: number;
  rangesText?: string;
  maxSizeMb?: number;
}

export async function splitPagesAndDownload(
  pages: PageItem[],
  sourceDocs: Map<string, SourceDocument>,
  annotations: Annotation[],
  baseName: string,
  options: SplitOptions,
  pageNumberConfig?: PageNumberConfig,
  watermarkConfig?: WatermarkConfig
): Promise<number> {
  const chunks: { name: string; pages: PageItem[] }[] = [];

  if (options.mode === 'every-n') {
    const n = Math.max(1, options.everyN || 1);
    for (let i = 0; i < pages.length; i += n) {
      const slice = pages.slice(i, i + n);
      const partNum = Math.floor(i / n) + 1;
      chunks.push({
        name: `${baseName}_part_${String(partNum).padStart(2, '0')}.pdf`,
        pages: slice,
      });
    }
  } else if (options.mode === 'even-odd') {
    const oddPages = pages.filter((_, idx) => idx % 2 === 0);
    const evenPages = pages.filter((_, idx) => idx % 2 === 1);
    if (oddPages.length > 0) {
      chunks.push({ name: `${baseName}_odd_pages.pdf`, pages: oddPages });
    }
    if (evenPages.length > 0) {
      chunks.push({ name: `${baseName}_even_pages.pdf`, pages: evenPages });
    }
  } else if (options.mode === 'ranges') {
    const parts = (options.rangesText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    let idxCounter = 1;
    for (const part of parts) {
      const slice: PageItem[] = [];
      if (part.includes('-')) {
        const [aStr, bStr] = part.split('-');
        const a = parseInt(aStr.trim(), 10);
        const b = parseInt(bStr.trim(), 10);
        if (!Number.isNaN(a) && !Number.isNaN(b)) {
          const start = Math.max(1, Math.min(a, b));
          const end = Math.min(pages.length, Math.max(a, b));
          for (let p = start; p <= end; p++) {
            if (pages[p - 1]) slice.push(pages[p - 1]);
          }
        }
      } else {
        const p = parseInt(part, 10);
        if (!Number.isNaN(p) && p >= 1 && p <= pages.length && pages[p - 1]) {
          slice.push(pages[p - 1]);
        }
      }
      if (slice.length > 0) {
        chunks.push({
          name: `${baseName}_range_${idxCounter}_${part.replace(/[^0-9-]/g, '')}.pdf`,
          pages: slice,
        });
        idxCounter++;
      }
    }
  } else if (options.mode === 'max-size') {
    const maxBytes = Math.max(0.1, options.maxSizeMb || 2) * 1024 * 1024;
    let currentBatch: PageItem[] = [];
    let partNum = 1;

    for (const pg of pages) {
      const candidate = [...currentBatch, pg];
      const testBytes = await exportPagesToPdf(
        candidate,
        sourceDocs,
        annotations,
        pageNumberConfig,
        watermarkConfig
      );
      if (testBytes.byteLength > maxBytes && currentBatch.length > 0) {
        chunks.push({
          name: `${baseName}_part_${String(partNum).padStart(2, '0')}.pdf`,
          pages: currentBatch,
        });
        partNum++;
        currentBatch = [pg];
      } else {
        currentBatch = candidate;
      }
    }
    if (currentBatch.length > 0) {
      chunks.push({
        name: `${baseName}_part_${String(partNum).padStart(2, '0')}.pdf`,
        pages: currentBatch,
      });
    }
  }

  if (chunks.length === 0) {
    throw new Error('No pages matched the split criteria.');
  }

  if (chunks.length === 1) {
    const bytes = await exportPagesToPdf(
      chunks[0].pages,
      sourceDocs,
      annotations,
      pageNumberConfig,
      watermarkConfig
    );
    triggerPdfDownload(bytes, chunks[0].name);
    return 1;
  }

  const zipFiles: Record<string, Uint8Array> = {};
  for (const ch of chunks) {
    zipFiles[ch.name] = await exportPagesToPdf(
      ch.pages,
      sourceDocs,
      annotations,
      pageNumberConfig,
      watermarkConfig
    );
  }
  const zipped = zipSync(zipFiles, { level: 0 });
  triggerBlobDownload(zipped, `${baseName}_split_pdfs.zip`, 'application/zip');
  return chunks.length;
}

export function triggerBlobDownload(
  bytes: Uint8Array,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  triggerBlobDownload(
    bytes,
    filename.endsWith('.pdf') ? filename : `${filename}.pdf`,
    'application/pdf'
  );
}
