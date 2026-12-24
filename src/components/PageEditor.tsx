import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  ChevronLeft,
  ChevronRight,
  CopyCheck,
  Eraser,
  Highlighter,
  Italic,
  Layers,
  MousePointer2,
  PenTool,
  RotateCw,
  Square,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Annotation,
  EditorTool,
  HighlightAnnotation,
  PageItem,
  PageNumberConfig,
  SignatureAnnotation,
  SignaturePreset,
  SourceDocument,
  TextAlign,
  TextAnnotation,
  TextFontFamily,
  WatermarkConfig,
  WhiteoutAnnotation,
} from '../types/pdf';
import {
  formatPageNumberLabel,
  getVisualDimensionsPt,
  renderPageToCanvas,
  uid,
} from '../utils/pdfEngine';

interface PageEditorProps {
  pages: PageItem[];
  activePageId: string;
  tool: EditorTool;
  sourceDocs: Map<string, SourceDocument>;
  annotations: Annotation[];
  selectedPageIds: Set<string>;
  activeSignature: SignaturePreset | null;
  savedSignatures: SignaturePreset[];
  pageNumberConfig?: PageNumberConfig;
  watermarkConfig?: WatermarkConfig;
  onToolChange: (tool: EditorTool) => void;
  onSelectPage: (id: string) => void;
  onBackToGrid: () => void;
  onRotatePage: (id: string) => void;
  onAddAnnotation: (ann: Annotation) => void;
  onAddAnnotationsBatch: (anns: Annotation[]) => void;
  onUpdateAnnotation: (id: string, patch: Partial<Annotation>) => void;
  onPushUndoSnapshot: () => void;
  onDeleteAnnotation: (id: string) => void;
  onOpenSignatureModal: () => void;
  onSelectSignaturePreset: (id: string) => void;
}

const HIGHLIGHT_COLORS = [
  { label: 'Yellow', hex: '#facc15' },
  { label: 'Green', hex: '#4ade80' },
  { label: 'Blue', hex: '#60a5fa' },
  { label: 'Pink', hex: '#f472b6' },
  { label: 'Orange', hex: '#fb923c' },
];

const TEXT_COLORS = ['#0f172a', '#ffffff', '#1d4ed8', '#dc2626', '#047857'];

function parsePageRange(input: string, total: number): number[] {
  const indices = new Set<number>();
  const parts = input.split(',');
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-');
      const a = parseInt(aStr.trim(), 10);
      const b = parseInt(bStr.trim(), 10);
      if (!Number.isNaN(a) && !Number.isNaN(b)) {
        const start = Math.max(1, Math.min(a, b));
        const end = Math.min(total, Math.max(a, b));
        for (let p = start; p <= end; p++) indices.add(p - 1);
      }
    } else {
      const p = parseInt(part, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= total) {
        indices.add(p - 1);
      }
    }
  }
  return Array.from(indices).sort((a, b) => a - b);
}

const MiniPageThumb: React.FC<{
  page: PageItem;
  index: number;
  isActive: boolean;
  sourceDocs: Map<string, SourceDocument>;
  onSelect: () => void;
}> = ({ page, index, isActive, sourceDocs, onSelect }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !canvasRef.current) return;
    renderPageToCanvas(page, sourceDocs, canvasRef.current, 76).catch(() => {});
  }, [visible, page, page.rotation, page.blankColor, sourceDocs]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      className={`flex w-full flex-col items-center rounded-lg border p-1.5 transition ${
        isActive
          ? 'border-[#B87B56] bg-[#FBF6F2] ring-1 ring-[#B87B56] dark:bg-[#1E2F4D]/60'
          : 'border-slate-200 bg-white hover:border-[#1E2F4D]/40 dark:border-[#1E2F4D]/60 dark:bg-[#0B111D] dark:hover:border-[#B87B56]/50'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="max-h-24 w-auto rounded shadow-sm bg-white"
      />
      <span className="mt-1 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
        {index + 1}
      </span>
    </button>
  );
};

export const PageEditor: React.FC<PageEditorProps> = ({
  pages,
  activePageId,
  tool,
  sourceDocs,
  annotations,
  selectedPageIds,
  activeSignature,
  savedSignatures,
  pageNumberConfig,
  watermarkConfig,
  onToolChange: setTool,
  onSelectPage,
  onBackToGrid,
  onRotatePage,
  onAddAnnotation,
  onAddAnnotationsBatch,
  onUpdateAnnotation,
  onPushUndoSnapshot,
  onDeleteAnnotation,
  onOpenSignatureModal,
  onSelectSignaturePreset,
}) => {
  const activeIndex = Math.max(
    0,
    pages.findIndex((p) => p.id === activePageId)
  );
  const activePage = pages[activeIndex];

  const [zoom, setZoom] = useState<number>(1.0);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  // Tool defaults
  const [hlColor, setHlColor] = useState('#facc15');
  const [hlOpacity, setHlOpacity] = useState(0.38);
  const [whiteoutColor, setWhiteoutColor] = useState('#ffffff');

  const [textHasBox, setTextHasBox] = useState(true);
  const [textColor, setTextColor] = useState('#0f172a');
  const [textFontSize, setTextFontSize] = useState(14);
  const [textFontFamily, setTextFontFamily] =
    useState<TextFontFamily>('Helvetica');
  const [textBold, setTextBold] = useState(false);
  const [textItalic, setTextItalic] = useState(false);
  const [textAlign, setTextAlign] = useState<TextAlign>('left');
  const [boxFillColor, setBoxFillColor] = useState('#ffffff');
  const [boxBorderColor, setBoxBorderColor] = useState('#0f172a');
  const [boxBorderWidth, setBoxBorderWidth] = useState(1);

  // Multi-page signature stamping state
  const [rangeInput, setRangeInput] = useState('');
  const [stampFeedback, setStampFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Drag-to-draw state
  const [drawDraft, setDrawDraft] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  // Drag-to-move / resize existing annotation
  const interactionRef = useRef<{
    mode: 'move' | 'resize';
    annId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const baseRenderWidthPx = Math.round(720 * zoom);

  useEffect(() => {
    if (!activePage || !canvasRef.current) return;
    let cancelled = false;
    renderPageToCanvas(
      activePage,
      sourceDocs,
      canvasRef.current,
      baseRenderWidthPx
    ).catch((err) => {
      if (!cancelled) console.error('Page render error:', err);
    });
    return () => {
      cancelled = true;
    };
  }, [activePage, activePage?.rotation, activePage?.blankColor, sourceDocs, baseRenderWidthPx]);

  if (!activePage) {
    return null;
  }

  const pageAnns = annotations.filter((a) => a.pageId === activePage.id);
  const selectedAnn = annotations.find((a) => a.id === selectedAnnId) || null;
  const visualPt = getVisualDimensionsPt(activePage);
  const ptToPxScale = baseRenderWidthPx / Math.max(1, visualPt.width);

  const getNormCoords = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return { x: 0, y: 0 };
    }
    return {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
    };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== overlayRef.current) return;
    setSelectedAnnId(null);
    setEditingTextId(null);

    const pt = getNormCoords(e.clientX, e.clientY);

    if (tool === 'signature') {
      if (!activeSignature) {
        onOpenSignatureModal();
        return;
      }
      const normW = 0.22;
      const pageAspect = visualPt.width / Math.max(1, visualPt.height);
      const normH = (normW * pageAspect) / Math.max(0.2, activeSignature.aspectRatio);
      const sigAnn: SignatureAnnotation = {
        id: uid('sigann'),
        type: 'signature',
        pageId: activePage.id,
        x: Math.min(1 - normW, Math.max(0, pt.x - normW / 2)),
        y: Math.min(1 - normH, Math.max(0, pt.y - normH / 2)),
        width: normW,
        height: normH,
        dataUrl: activeSignature.processedDataUrl,
        label: 'Signature',
      };
      onAddAnnotation(sigAnn);
      setSelectedAnnId(sigAnn.id);
      setTool('select');
      return;
    }

    if (tool === 'highlight' || tool === 'whiteout' || tool === 'text') {
      overlayRef.current?.setPointerCapture(e.pointerId);
      setDrawDraft({
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
      });
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactionRef.current) {
      const rect = overlayRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dx = (e.clientX - interactionRef.current.startClientX) / rect.width;
      const dy = (e.clientY - interactionRef.current.startClientY) / rect.height;
      const inter = interactionRef.current;

      if (inter.mode === 'move') {
        const nextX = Math.min(1 - inter.origW, Math.max(0, inter.origX + dx));
        const nextY = Math.min(1 - inter.origH, Math.max(0, inter.origY + dy));
        onUpdateAnnotation(inter.annId, { x: nextX, y: nextY });
      } else {
        const nextW = Math.min(1 - inter.origX, Math.max(0.03, inter.origW + dx));
        const nextH = Math.min(1 - inter.origY, Math.max(0.025, inter.origH + dy));
        onUpdateAnnotation(inter.annId, { width: nextW, height: nextH });
      }
      return;
    }

    if (drawDraft) {
      const pt = getNormCoords(e.clientX, e.clientY);
      setDrawDraft((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
    }
  };

  const handleOverlayPointerUp = () => {
    if (interactionRef.current) {
      interactionRef.current = null;
      return;
    }
    if (!drawDraft) return;

    const x = Math.min(drawDraft.startX, drawDraft.curX);
    const y = Math.min(drawDraft.startY, drawDraft.curY);
    let width = Math.abs(drawDraft.curX - drawDraft.startX);
    let height = Math.abs(drawDraft.curY - drawDraft.startY);

    if (tool === 'highlight') {
      if (width < 0.015 || height < 0.01) {
        setDrawDraft(null);
        return;
      }
      const hl: HighlightAnnotation = {
        id: uid('hl'),
        type: 'highlight',
        pageId: activePage.id,
        x,
        y,
        width,
        height,
        color: hlColor,
        opacity: hlOpacity,
      };
      onAddAnnotation(hl);
      setSelectedAnnId(hl.id);
    } else if (tool === 'whiteout') {
      if (width < 0.015 || height < 0.01) {
        setDrawDraft(null);
        return;
      }
      const wo: WhiteoutAnnotation = {
        id: uid('wo'),
        type: 'whiteout',
        pageId: activePage.id,
        x,
        y,
        width,
        height,
        color: whiteoutColor,
      };
      onAddAnnotation(wo);
      setSelectedAnnId(wo.id);
    } else if (tool === 'text') {
      // Allow single-click text placement with sensible default box size
      if (width < 0.04) width = 0.28;
      if (height < 0.03) height = 0.07;
      const clampedX = Math.min(1 - width, x);
      const clampedY = Math.min(1 - height, y);

      const txt: TextAnnotation = {
        id: uid('txt'),
        type: 'text',
        pageId: activePage.id,
        x: clampedX,
        y: clampedY,
        width,
        height,
        text: 'Double-click to edit text',
        fontSize: textFontSize,
        fontFamily: textFontFamily,
        bold: textBold,
        italic: textItalic,
        textAlign,
        textColor,
        hasBox: textHasBox,
        boxFillColor,
        boxFillOpacity: 0.95,
        boxBorderColor,
        boxBorderWidth,
      };
      onAddAnnotation(txt);
      setSelectedAnnId(txt.id);
      setEditingTextId(txt.id);
      setTool('select');
    }

    setDrawDraft(null);
  };

  const handleStampAcrossPages = (target: 'all' | 'selected' | 'range') => {
    // Use currently selected signature annotation, or fallback to activeSignature at bottom-right
    let templateX = 0.68;
    let templateY = 0.82;
    let templateW = 0.22;
    let templateH = 0.08;
    let dataUrl = activeSignature?.processedDataUrl || '';

    if (selectedAnn && selectedAnn.type === 'signature') {
      templateX = selectedAnn.x;
      templateY = selectedAnn.y;
      templateW = selectedAnn.width;
      templateH = selectedAnn.height;
      dataUrl = selectedAnn.dataUrl;
    } else if (activeSignature) {
      const pageAspect = visualPt.width / Math.max(1, visualPt.height);
      templateH = (templateW * pageAspect) / Math.max(0.2, activeSignature.aspectRatio);
    }

    if (!dataUrl) {
      onOpenSignatureModal();
      return;
    }

    let targetPages: PageItem[] = [];
    if (target === 'all') {
      targetPages = pages;
    } else if (target === 'selected') {
      targetPages = pages.filter((p) => selectedPageIds.has(p.id));
    } else {
      const idxs = parsePageRange(rangeInput, pages.length);
      targetPages = idxs.map((i) => pages[i]).filter(Boolean);
    }

    if (targetPages.length === 0) {
      setStampFeedback('No target pages matched.');
      setTimeout(() => setStampFeedback(null), 2500);
      return;
    }

    const batch: SignatureAnnotation[] = [];
    for (const pg of targetPages) {
      // Skip if this exact page already has the selected signature at this spot
      if (
        selectedAnn &&
        selectedAnn.type === 'signature' &&
        pg.id === selectedAnn.pageId
      ) {
        continue;
      }
      batch.push({
        id: uid('sigann'),
        type: 'signature',
        pageId: pg.id,
        x: templateX,
        y: templateY,
        width: templateW,
        height: templateH,
        dataUrl,
        label: 'Signature',
      });
    }

    if (batch.length > 0) {
      onAddAnnotationsBatch(batch);
    }
    setStampFeedback(`Stamped onto ${batch.length} page(s).`);
    setTimeout(() => setStampFeedback(null), 2500);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Top Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 dark:border-[#1E2F4D]/60 dark:bg-[#101829]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onBackToGrid}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1E2F4D] hover:bg-slate-50 dark:border-[#1E2F4D] dark:bg-[#152238] dark:text-slate-200 dark:hover:bg-[#1E2F4D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Pages
          </button>

          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-[#1E2F4D]" />

          {/* Tools */}
          <button
            type="button"
            onClick={() => setTool('select')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tool === 'select'
                ? 'bg-[#1E2F4D] text-white dark:bg-[#B87B56]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#152238]'
            }`}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            Select
          </button>

          <button
            type="button"
            onClick={() => setTool('highlight')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tool === 'highlight'
                ? 'bg-[#1E2F4D] text-white dark:bg-[#B87B56]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#152238]'
            }`}
          >
            <Highlighter className="h-3.5 w-3.5" />
            Highlight
          </button>

          <button
            type="button"
            onClick={() => setTool('whiteout')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tool === 'whiteout'
                ? 'bg-[#1E2F4D] text-white dark:bg-[#B87B56]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#152238]'
            }`}
            title="Cover old text or sensitive info with an opaque box"
          >
            <Eraser className="h-3.5 w-3.5" />
            Whiteout
          </button>

          <button
            type="button"
            onClick={() => setTool('text')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tool === 'text'
                ? 'bg-[#1E2F4D] text-white dark:bg-[#B87B56]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#152238]'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            Text
          </button>

          <button
            type="button"
            onClick={() => {
              if (!activeSignature) {
                onOpenSignatureModal();
              } else {
                setTool('signature');
              }
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              tool === 'signature'
                ? 'bg-[#1E2F4D] text-white dark:bg-[#B87B56]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#152238]'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            Stamp Sig
          </button>

          <button
            type="button"
            onClick={onOpenSignatureModal}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#1E2F4D] hover:bg-slate-50 dark:border-[#1E2F4D] dark:bg-[#152238] dark:text-slate-200 dark:hover:bg-[#1E2F4D]"
          >
            {activeSignature ? 'Change / Recolor Sig' : 'Setup Signature'}
          </button>
        </div>

        {/* Page Navigation & Zoom */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onRotatePage(activePage.id)}
            title="Rotate current page 90° CW"
            className="rounded-lg border border-slate-300 bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onSelectPage(pages[activeIndex - 1].id)}
              className="rounded p-0.5 text-slate-600 hover:bg-slate-200 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
              {activeIndex + 1} / {pages.length}
            </span>
            <button
              type="button"
              disabled={activeIndex >= pages.length - 1}
              onClick={() => onSelectPage(pages[activeIndex + 1].id)}
              className="rounded p-0.5 text-slate-600 hover:bg-slate-200 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
              className="rounded p-0.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center text-xs text-slate-700 dark:text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
              className="rounded p-0.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Contextual Tool Options Bar */}
      {(tool === 'highlight' ||
        tool === 'whiteout' ||
        tool === 'text' ||
        tool === 'signature' ||
        selectedAnn) && (
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/80">
          {/* Whiteout Options */}
          {(tool === 'whiteout' || selectedAnn?.type === 'whiteout') && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Cover Color:
              </span>
              {['#ffffff', '#000000', '#fefce8', '#f1f5f9'].map((hex) => {
                const current =
                  selectedAnn?.type === 'whiteout'
                    ? selectedAnn.color
                    : whiteoutColor;
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      if (selectedAnn?.type === 'whiteout') {
                        onUpdateAnnotation(selectedAnn.id, { color: hex });
                      } else {
                        setWhiteoutColor(hex);
                      }
                    }}
                    className={`h-5 w-5 rounded-full border-2 transition ${
                      current.toLowerCase() === hex.toLowerCase()
                        ? 'border-[#B87B56] scale-110'
                        : 'border-slate-400'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
              <input
                type="color"
                value={
                  selectedAnn?.type === 'whiteout'
                    ? selectedAnn.color
                    : whiteoutColor
                }
                onChange={(e) => {
                  if (selectedAnn?.type === 'whiteout') {
                    onUpdateAnnotation(selectedAnn.id, {
                      color: e.target.value,
                    });
                  } else {
                    setWhiteoutColor(e.target.value);
                  }
                }}
                className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                title="Custom cover color"
              />
            </div>
          )}
          {/* Highlight Options */}
          {(tool === 'highlight' || selectedAnn?.type === 'highlight') && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-400">Highlight:</span>
              {HIGHLIGHT_COLORS.map((c) => {
                const current =
                  selectedAnn?.type === 'highlight'
                    ? selectedAnn.color
                    : hlColor;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      if (selectedAnn?.type === 'highlight') {
                        onUpdateAnnotation(selectedAnn.id, { color: c.hex });
                      } else {
                        setHlColor(c.hex);
                      }
                    }}
                    className={`h-5 w-5 rounded-full border-2 transition ${
                      current.toLowerCase() === c.hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.label}
                  />
                );
              })}
              <span className="ml-2 text-slate-400">Opacity</span>
              <input
                type="range"
                min={0.15}
                max={0.75}
                step={0.05}
                value={
                  selectedAnn?.type === 'highlight'
                    ? selectedAnn.opacity
                    : hlOpacity
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (selectedAnn?.type === 'highlight') {
                    onUpdateAnnotation(selectedAnn.id, { opacity: val });
                  } else {
                    setHlOpacity(val);
                  }
                }}
                className="w-20 accent-amber-400"
              />
            </div>
          )}

          {/* Text Options (Boxed or Borderless) */}
          {(tool === 'text' || selectedAnn?.type === 'text') && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={
                    selectedAnn?.type === 'text'
                      ? selectedAnn.hasBox
                      : textHasBox
                  }
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (selectedAnn?.type === 'text') {
                      onUpdateAnnotation(selectedAnn.id, { hasBox: checked });
                    } else {
                      setTextHasBox(checked);
                    }
                  }}
                  className="rounded border-slate-600 text-sky-500"
                />
                <Square className="h-3.5 w-3.5 text-sky-400" />
                Inside Box
              </label>

              <div className="flex items-center gap-1">
                <span className="text-slate-400">Text:</span>
                {TEXT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      if (selectedAnn?.type === 'text') {
                        onUpdateAnnotation(selectedAnn.id, { textColor: hex });
                      } else {
                        setTextColor(hex);
                      }
                    }}
                    className="h-4 w-4 rounded-full border border-slate-500"
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  value={
                    selectedAnn?.type === 'text'
                      ? selectedAnn.textColor
                      : textColor
                  }
                  onChange={(e) => {
                    if (selectedAnn?.type === 'text') {
                      onUpdateAnnotation(selectedAnn.id, {
                        textColor: e.target.value,
                      });
                    } else {
                      setTextColor(e.target.value);
                    }
                  }}
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  title="Custom text color"
                />
              </div>

              <select
                value={
                  selectedAnn?.type === 'text'
                    ? selectedAnn.fontFamily
                    : textFontFamily
                }
                onChange={(e) => {
                  const fam = e.target.value as TextFontFamily;
                  if (selectedAnn?.type === 'text') {
                    onUpdateAnnotation(selectedAnn.id, { fontFamily: fam });
                  } else {
                    setTextFontFamily(fam);
                  }
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="Helvetica">Sans (Helvetica)</option>
                <option value="TimesRoman">Serif (Times)</option>
                <option value="Courier">Mono (Courier)</option>
              </select>

              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400">Size:</span>
                <input
                  type="number"
                  min={8}
                  max={64}
                  value={
                    selectedAnn?.type === 'text'
                      ? selectedAnn.fontSize
                      : textFontSize
                  }
                  onChange={(e) => {
                    const sz = Math.max(8, Math.min(64, Number(e.target.value)));
                    if (selectedAnn?.type === 'text') {
                      onPushUndoSnapshot();
                      onUpdateAnnotation(selectedAnn.id, { fontSize: sz });
                    } else {
                      setTextFontSize(sz);
                    }
                  }}
                  className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>

              {/* Bold, Italic, Align */}
              <div className="flex items-center gap-0.5 rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  title="Bold"
                  onClick={() => {
                    if (selectedAnn?.type === 'text') {
                      onPushUndoSnapshot();
                      onUpdateAnnotation(selectedAnn.id, {
                        bold: !selectedAnn.bold,
                      });
                    } else {
                      setTextBold((b) => !b);
                    }
                  }}
                  className={`rounded p-1 ${
                    (selectedAnn?.type === 'text' ? selectedAnn.bold : textBold)
                      ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Italic"
                  onClick={() => {
                    if (selectedAnn?.type === 'text') {
                      onPushUndoSnapshot();
                      onUpdateAnnotation(selectedAnn.id, {
                        italic: !selectedAnn.italic,
                      });
                    } else {
                      setTextItalic((i) => !i);
                    }
                  }}
                  className={`rounded p-1 ${
                    (selectedAnn?.type === 'text'
                      ? selectedAnn.italic
                      : textItalic)
                      ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                {(['left', 'center', 'right'] as TextAlign[]).map((al) => {
                  const activeAl =
                    (selectedAnn?.type === 'text'
                      ? selectedAnn.textAlign
                      : textAlign) || 'left';
                  const Icon =
                    al === 'center'
                      ? AlignCenter
                      : al === 'right'
                        ? AlignRight
                        : AlignLeft;
                  return (
                    <button
                      key={al}
                      type="button"
                      title={`Align ${al}`}
                      onClick={() => {
                        if (selectedAnn?.type === 'text') {
                          onPushUndoSnapshot();
                          onUpdateAnnotation(selectedAnn.id, { textAlign: al });
                        } else {
                          setTextAlign(al);
                        }
                      }}
                      className={`rounded p-1 ${
                        activeAl === al
                          ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>

              {(selectedAnn?.type === 'text'
                ? selectedAnn.hasBox
                : textHasBox) && (
                <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                  <label className="flex items-center gap-1 text-slate-400">
                    Fill
                    <input
                      type="color"
                      value={
                        selectedAnn?.type === 'text'
                          ? selectedAnn.boxFillColor
                          : boxFillColor
                      }
                      onChange={(e) => {
                        if (selectedAnn?.type === 'text') {
                          onUpdateAnnotation(selectedAnn.id, {
                            boxFillColor: e.target.value,
                          });
                        } else {
                          setBoxFillColor(e.target.value);
                        }
                      }}
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    Border
                    <input
                      type="color"
                      value={
                        selectedAnn?.type === 'text'
                          ? selectedAnn.boxBorderColor
                          : boxBorderColor
                      }
                      onChange={(e) => {
                        if (selectedAnn?.type === 'text') {
                          onUpdateAnnotation(selectedAnn.id, {
                            boxBorderColor: e.target.value,
                          });
                        } else {
                          setBoxBorderColor(e.target.value);
                        }
                      }}
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                  <select
                    value={
                      selectedAnn?.type === 'text'
                        ? selectedAnn.boxBorderWidth
                        : boxBorderWidth
                    }
                    onChange={(e) => {
                      const bw = Number(e.target.value);
                      if (selectedAnn?.type === 'text') {
                        onUpdateAnnotation(selectedAnn.id, {
                          boxBorderWidth: bw,
                        });
                      } else {
                        setBoxBorderWidth(bw);
                      }
                    }}
                    className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    title="Box border thickness"
                  >
                    <option value={0}>No Border</option>
                    <option value={1}>1px Border</option>
                    <option value={2}>2px Border</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Multi-Page Signature Stamping & Saved Tray */}
          {(tool === 'signature' || selectedAnn?.type === 'signature') && (
            <div className="flex flex-wrap items-center gap-2">
              {savedSignatures.length > 0 && (
                <div className="flex items-center gap-1.5 border-r border-slate-300 pr-3 dark:border-slate-700">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Saved:
                  </span>
                  {savedSignatures.map((sig, i) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => onSelectSignaturePreset(sig.id)}
                      title={`Use Saved Signature ${i + 1}`}
                      className={`flex h-7 w-14 items-center justify-center rounded border bg-white p-0.5 transition ${
                        activeSignature?.id === sig.id
                          ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                          : 'border-slate-300 hover:border-slate-400 dark:border-slate-700'
                      }`}
                    >
                      <img
                        src={sig.processedDataUrl}
                        alt={`Sig ${i + 1}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}
              <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <CopyCheck className="h-3.5 w-3.5" />
                Multi-Page Stamp:
              </span>
              <button
                type="button"
                onClick={() => handleStampAcrossPages('all')}
                className="rounded bg-emerald-600/90 px-2.5 py-1 font-medium text-white hover:bg-emerald-500"
              >
                Stamp All ({pages.length})
              </button>
              {selectedPageIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => handleStampAcrossPages('selected')}
                  className="rounded bg-[#1E2F4D] dark:bg-[#B87B56] px-2.5 py-1 font-medium text-white hover:bg-[#152238] dark:hover:bg-[#9E6442]"
                >
                  Stamp Selected ({selectedPageIds.size})
                </button>
              )}
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  placeholder="e.g. 1-3, 5"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => handleStampAcrossPages('range')}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Apply Range
                </button>
              </div>
              {stampFeedback && (
                <span className="text-emerald-600 dark:text-emerald-300 font-medium">
                  {stampFeedback}
                </span>
              )}
            </div>
          )}

          {selectedAnn && (
            <button
              type="button"
              onClick={() => {
                onDeleteAnnotation(selectedAnn.id);
                setSelectedAnnId(null);
              }}
              className="ml-auto flex items-center gap-1 rounded bg-red-600/80 px-2.5 py-1 text-white hover:bg-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Item
            </button>
          )}
        </div>
      )}

      {/* Main Split: Left Page Strip + Canvas Workspace + Annotations Jump List */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Page Strip */}
        <aside className="hidden w-28 shrink-0 flex-col gap-2 overflow-y-auto border-r border-slate-200 bg-white/80 p-2 sm:flex dark:border-slate-800 dark:bg-slate-900/60">
          {pages.map((pg, idx) => (
            <MiniPageThumb
              key={pg.id}
              page={pg}
              index={idx}
              isActive={pg.id === activePage.id}
              sourceDocs={sourceDocs}
              onSelect={() => onSelectPage(pg.id)}
            />
          ))}
        </aside>

        {/* Canvas Scroll Area */}
        <div className="flex-1 overflow-auto bg-slate-200/80 dark:bg-slate-950 p-6 flex justify-center items-start">
          <div
            className="relative shadow-2xl ring-1 ring-slate-300 dark:ring-slate-800 select-none"
            style={{ width: baseRenderWidthPx }}
          >
            <canvas ref={canvasRef} className="block" />

            {/* Interactive Annotation Overlay */}
            <div
              ref={overlayRef}
              onPointerDown={handleOverlayPointerDown}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerUp}
              className={`absolute inset-0 ${
                tool === 'highlight' ||
                tool === 'whiteout' ||
                tool === 'text' ||
                tool === 'signature'
                  ? 'cursor-crosshair'
                  : 'cursor-default'
              }`}
            >
              {/* Live Watermark Preview */}
              {watermarkConfig?.enabled && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                  {watermarkConfig.kind === 'text' && watermarkConfig.text ? (
                    <div
                      className={`absolute whitespace-nowrap font-bold select-none ${
                        watermarkConfig.position === 'bottom-right'
                          ? 'bottom-4 right-5'
                          : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2'
                      }`}
                      style={{
                        color: watermarkConfig.color,
                        opacity: watermarkConfig.opacity,
                        fontSize: `${watermarkConfig.fontSize * ptToPxScale}px`,
                        transform:
                          watermarkConfig.position === 'center'
                            ? `translate(-50%, -50%) rotate(${-watermarkConfig.angle}deg)`
                            : undefined,
                      }}
                    >
                      {watermarkConfig.text}
                    </div>
                  ) : watermarkConfig.kind === 'image' &&
                    watermarkConfig.imageDataUrl ? (
                    <img
                      src={watermarkConfig.imageDataUrl}
                      alt=""
                      className={`absolute object-contain ${
                        watermarkConfig.position === 'bottom-right'
                          ? 'bottom-4 right-4 w-[18%]'
                          : 'left-1/2 top-1/2 w-[45%] -translate-x-1/2 -translate-y-1/2'
                      }`}
                      style={{ opacity: watermarkConfig.opacity }}
                    />
                  ) : null}
                </div>
              )}

              {/* Live Page Number Preview */}
              {pageNumberConfig?.enabled && (
                <div
                  className={`pointer-events-none absolute z-0 font-sans ${
                    pageNumberConfig.position.startsWith('top')
                      ? 'top-3'
                      : 'bottom-3'
                  } ${
                    pageNumberConfig.position.endsWith('left')
                      ? 'left-5'
                      : pageNumberConfig.position.endsWith('right')
                        ? 'right-5'
                        : 'left-1/2 -translate-x-1/2'
                  }`}
                  style={{
                    color: pageNumberConfig.color,
                    fontSize: `${pageNumberConfig.fontSize * ptToPxScale}px`,
                  }}
                >
                  {formatPageNumberLabel(
                    pageNumberConfig,
                    activeIndex,
                    pages.length
                  )}
                </div>
              )}
              {pageAnns.map((ann) => {
                const isSel = ann.id === selectedAnnId;
                const style: React.CSSProperties = {
                  left: `${ann.x * 100}%`,
                  top: `${ann.y * 100}%`,
                  width: `${ann.width * 100}%`,
                  height: `${ann.height * 100}%`,
                };

                return (
                  <div
                    key={ann.id}
                    style={style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedAnnId(ann.id);
                      if (editingTextId && editingTextId !== ann.id) {
                        setEditingTextId(null);
                      }
                      if (editingTextId === ann.id) return;
                      onPushUndoSnapshot();
                      overlayRef.current?.setPointerCapture(e.pointerId);
                      interactionRef.current = {
                        mode: 'move',
                        annId: ann.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: ann.x,
                        origY: ann.y,
                        origW: ann.width,
                        origH: ann.height,
                      };
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (ann.type === 'text') {
                        onPushUndoSnapshot();
                        setEditingTextId(ann.id);
                      }
                    }}
                    className={`absolute group ${
                      isSel
                        ? 'ring-2 ring-[#B87B56] z-20'
                        : 'hover:ring-1 hover:ring-indigo-400/60 z-10'
                    }`}
                  >
                    {ann.type === 'highlight' && (
                      <div
                        className="h-full w-full"
                        style={{
                          backgroundColor: ann.color,
                          opacity: ann.opacity,
                        }}
                      />
                    )}

                    {ann.type === 'whiteout' && (
                      <div
                        className="h-full w-full"
                        style={{
                          backgroundColor: ann.color,
                        }}
                      />
                    )}

                    {ann.type === 'signature' && (
                      <img
                        src={ann.dataUrl}
                        alt="Signature"
                        draggable={false}
                        className="h-full w-full object-contain pointer-events-none"
                      />
                    )}

                    {ann.type === 'text' && (
                      <div
                        className="h-full w-full overflow-hidden"
                        style={{
                          backgroundColor: ann.hasBox
                            ? ann.boxFillColor
                            : 'transparent',
                          opacity: ann.hasBox ? ann.boxFillOpacity : 1,
                          border:
                            ann.hasBox && ann.boxBorderWidth > 0
                              ? `${ann.boxBorderWidth}px solid ${ann.boxBorderColor}`
                              : 'none',
                          padding: ann.hasBox
                            ? `${Math.round(6 * ptToPxScale)}px`
                            : '2px',
                          color: ann.textColor,
                          fontSize: `${ann.fontSize * ptToPxScale}px`,
                          fontWeight: ann.bold ? 700 : 400,
                          fontStyle: ann.italic ? 'italic' : 'normal',
                          textAlign: ann.textAlign || 'left',
                          lineHeight: 1.25,
                          fontFamily:
                            ann.fontFamily === 'TimesRoman'
                              ? 'Georgia, Times, serif'
                              : ann.fontFamily === 'Courier'
                                ? 'monospace'
                                : 'Inter, Helvetica, Arial, sans-serif',
                        }}
                      >
                        {editingTextId === ann.id ? (
                          <textarea
                            autoFocus
                            value={ann.text}
                            onChange={(e) =>
                              onUpdateAnnotation(ann.id, {
                                text: e.target.value,
                              })
                            }
                            onBlur={() => setEditingTextId(null)}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="h-full w-full resize-none bg-transparent outline-none"
                            style={{ color: ann.textColor }}
                          />
                        ) : (
                          <div className="whitespace-pre-wrap break-words">
                            {ann.text}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bottom-Right Resize Handle */}
                    {isSel && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onPushUndoSnapshot();
                          overlayRef.current?.setPointerCapture(e.pointerId);
                          interactionRef.current = {
                            mode: 'resize',
                            annId: ann.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: ann.x,
                            origY: ann.y,
                            origW: ann.width,
                            origH: ann.height,
                          };
                        }}
                        className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-[#1E2F4D] dark:bg-[#B87B56] shadow"
                      />
                    )}
                  </div>
                );
              })}

              {/* Active Drag-to-Draw Draft Box */}
              {drawDraft && (
                <div
                  className="pointer-events-none absolute border-2 border-dashed border-indigo-400"
                  style={{
                    left: `${Math.min(drawDraft.startX, drawDraft.curX) * 100}%`,
                    top: `${Math.min(drawDraft.startY, drawDraft.curY) * 100}%`,
                    width: `${Math.abs(drawDraft.curX - drawDraft.startX) * 100}%`,
                    height: `${Math.abs(drawDraft.curY - drawDraft.startY) * 100}%`,
                    backgroundColor:
                      tool === 'highlight'
                        ? hlColor
                        : tool === 'whiteout'
                          ? whiteoutColor
                          : 'rgba(56,189,248,0.15)',
                    opacity:
                      tool === 'highlight'
                        ? hlOpacity
                        : tool === 'whiteout'
                          ? 0.95
                          : 0.8,
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar: Annotations Jump List */}
        <aside className="hidden w-64 shrink-0 flex-col border-l border-slate-200 bg-white/80 lg:flex dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Layers className="h-3.5 w-3.5 text-[#B87B56] dark:text-[#B87B56]" />
              Edits Jump List ({annotations.length})
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {annotations.length === 0 ? (
              <p className="p-3 text-center text-xs text-slate-500">
                No highlights, text boxes, or signatures yet. Pick a tool above
                to annotate this page.
              </p>
            ) : (
              annotations.map((ann) => {
                const pgIdx = pages.findIndex((p) => p.id === ann.pageId);
                if (pgIdx === -1) return null;
                const isCurrent =
                  ann.pageId === activePage.id && ann.id === selectedAnnId;
                return (
                  <div
                    key={ann.id}
                    onClick={() => {
                      onSelectPage(ann.pageId);
                      setSelectedAnnId(ann.id);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition ${
                      isCurrent
                        ? 'border-[#B87B56] bg-indigo-50 text-indigo-950 dark:bg-indigo-950/50 dark:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        P{pgIdx + 1}
                      </span>
                      <span className="truncate">
                        {ann.type === 'highlight'
                          ? 'Area Highlight'
                          : ann.type === 'whiteout'
                            ? 'Whiteout Cover'
                            : ann.type === 'signature'
                              ? 'Signature Stamp'
                              : ann.text.slice(0, 22) || 'Text Box'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAnnotation(ann.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                      title="Delete"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
