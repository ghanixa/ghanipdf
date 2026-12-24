import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FilePlus2,
  RotateCw,
  Trash2,
  Maximize2,
} from 'lucide-react';
import type { PageItem, SourceDocument } from '../types/pdf';
import { renderPageToCanvas } from '../utils/pdfEngine';

interface PageThumbnailProps {
  page: PageItem;
  index: number;
  sourceDocs: Map<string, SourceDocument>;
  isSelected: boolean;
  isActive: boolean;
  annotationCount: number;
  onToggleSelect: (id: string, shiftKey: boolean) => void;
  onOpenEditor: (id: string) => void;
  onRotate: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onInsertAfter: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (index: number) => void;
  isDragTarget: boolean;
}

export const PageThumbnail: React.FC<PageThumbnailProps> = ({
  page,
  index,
  sourceDocs,
  isSelected,
  isActive,
  annotationCount,
  onToggleSelect,
  onOpenEditor,
  onRotate,
  onDuplicate,
  onDelete,
  onInsertAfter,
  onDragStart,
  onDragOver,
  onDrop,
  isDragTarget,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  // Lazy rendering: only render canvas when thumbnail enters viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible || !canvasRef.current) return;
    let cancelled = false;
    renderPageToCanvas(page, sourceDocs, canvasRef.current, 190).catch((err) => {
      if (!cancelled) console.error('Thumbnail render error:', err);
    });
    return () => {
      cancelled = true;
    };
  }, [isVisible, page, page.rotation, page.blankColor, sourceDocs]);

  return (
    <div
      ref={containerRef}
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={() => onDrop(index)}
      className={`group relative flex flex-col rounded-xl border p-2.5 transition-all cursor-grab active:cursor-grabbing ${
        isDragTarget
          ? 'border-[#B87B56] ring-2 ring-[#B87B56]/40 scale-[1.02] bg-white dark:bg-[#101829]'
          : isSelected
            ? 'border-[#B87B56] bg-[#FBF6F2] dark:bg-[#1E2F4D]/40 ring-1 ring-[#B87B56]/40'
            : isActive
              ? 'border-[#1E2F4D] bg-white dark:border-[#B87B56]/70 dark:bg-[#101829]'
              : 'border-slate-200 bg-white hover:border-[#1E2F4D]/50 dark:border-[#1E2F4D]/60 dark:bg-[#101829] dark:hover:border-[#B87B56]/50'
      }`}
    >
      {/* Top Bar: Checkbox + Source Badge + Annotations Count */}
      <div className="mb-2 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(page.id, e.shiftKey);
          }}
          title="Select page (Shift+Click for range)"
          className={`flex h-5 w-5 items-center justify-center rounded border text-xs transition ${
            isSelected
              ? 'border-[#1E2F4D] bg-[#1E2F4D] text-white dark:border-[#B87B56] dark:bg-[#B87B56]'
              : 'border-slate-300 bg-slate-100 text-transparent hover:border-slate-500 dark:border-slate-600 dark:bg-[#152238] dark:hover:border-slate-400'
          }`}
        >
          <Check className="h-3.5 w-3.5" />
        </button>

        <div className="flex items-center gap-1.5 min-w-0">
          {annotationCount > 0 && (
            <span
              className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
              title={`${annotationCount} annotation(s)`}
            >
              {annotationCount} edit{annotationCount > 1 ? 's' : ''}
            </span>
          )}
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: page.colorTag }}
            title={page.sourceName}
          />
        </div>
      </div>

      {/* Canvas Preview */}
      <div
        onClick={() => onOpenEditor(page.id)}
        title="Click to edit, sign, highlight, or add text"
        className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-950/80 p-2 cursor-pointer min-h-[210px]"
      >
        <canvas
          ref={canvasRef}
          className="max-h-[220px] w-auto rounded shadow-md object-contain"
        />

        {/* Hover Edit Overlay */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/40 opacity-0 transition group-hover:opacity-100">
          <span className="flex items-center gap-1.5 rounded-full bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-white shadow-lg border border-slate-700">
            <Maximize2 className="h-3.5 w-3.5 text-[#B87B56]" />
            Edit Page
          </span>
        </div>
      </div>

      {/* Bottom Bar: Page Number & Quick Actions */}
      <div className="mt-2.5 flex items-center justify-between gap-1">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Page {index + 1}
        </span>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate(page.id);
            }}
            title="Rotate 90° clockwise"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(page.id);
            }}
            title="Duplicate page"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInsertAfter(index);
            }}
            title="Insert pages/blank after this page"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(page.id);
            }}
            title="Remove page"
            className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/70 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
