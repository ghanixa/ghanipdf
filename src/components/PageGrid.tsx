import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  Hash,
  Image as ImageIcon,
  ImagePlus,
  Minimize2,
  PenTool,
  Scissors,
  Square,
  SquarePlus,
  Stamp,
  Trash2,
} from 'lucide-react';
import type { Annotation, PageItem, SourceDocument } from '../types/pdf';
import { PageThumbnail } from './PageThumbnail';

interface PageGridProps {
  pages: PageItem[];
  sourceDocs: Map<string, SourceDocument>;
  annotations: Annotation[];
  selectedPageIds: Set<string>;
  activePageId: string | null;
  onToggleSelect: (id: string, shiftKey: boolean) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onOpenEditor: (id: string) => void;
  onRotatePage: (id: string) => void;
  onDuplicatePage: (id: string) => void;
  onDeletePage: (id: string) => void;
  onDeleteSelected: () => void;
  onReorderPages: (fromIndex: number, toIndex: number) => void;
  onInsertFilesAt: (files: FileList, insertIndex: number) => void;
  onOpenBlankModal: (insertIndex: number) => void;
  onExportSelected: () => void;
  onExportImages: (format: 'png' | 'jpeg', onlySelected: boolean) => void;
  onOpenPageNumbers: () => void;
  onOpenWatermark: () => void;
  onOpenCompress: () => void;
  onOpenSplit: () => void;
  hasPageNumbers: boolean;
  hasWatermark: boolean;
  onSignPagesOneClick: (onlySelected: boolean) => void;
}

export const PageGrid: React.FC<PageGridProps> = ({
  pages,
  sourceDocs,
  annotations,
  selectedPageIds,
  activePageId,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onOpenEditor,
  onRotatePage,
  onDuplicatePage,
  onDeletePage,
  onDeleteSelected,
  onReorderPages,
  onInsertFilesAt,
  onOpenBlankModal,
  onExportSelected,
  onExportImages,
  onOpenPageNumbers,
  onOpenWatermark,
  onOpenCompress,
  onOpenSplit,
  hasPageNumbers,
  hasWatermark,
  onSignPagesOneClick,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [pendingInsertIndex, setPendingInsertIndex] = useState<number>(pages.length);
  const insertFileInputRef = useRef<HTMLInputElement>(null);

  const handleInsertAfter = (index: number) => {
    setPendingInsertIndex(index + 1);
    insertFileInputRef.current?.click();
  };

  const handleDragStart = (index: number) => {
    setDragIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null && dragIndex !== targetIndex) {
      onReorderPages(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const selectedCount = selectedPageIds.size;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Hidden file input for inserting PDF/images at specific index */}
      <input
        ref={insertFileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onInsertFilesAt(e.target.files, pendingInsertIndex);
            e.target.value = '';
          }
        }}
      />

      {/* Organizer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={selectedCount === pages.length ? onClearSelection : onSelectAll}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {selectedCount === pages.length ? (
              <>
                <CheckSquare className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                Deselect All
              </>
            ) : (
              <>
                <Square className="h-3.5 w-3.5 text-slate-400" />
                Select All ({pages.length})
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenBlankModal(pages.length)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-sky-700 hover:border-sky-400 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-300 dark:hover:border-sky-500/50 dark:hover:bg-slate-700"
          >
            <SquarePlus className="h-3.5 w-3.5" />
            + Blank / Color Page
          </button>

          {selectedCount === 0 && (
            <>
              <button
                type="button"
                onClick={() => onSignPagesOneClick(false)}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/25 dark:border-emerald-600/50 dark:bg-emerald-600/20 dark:text-emerald-300 dark:hover:bg-emerald-600/30"
                title="Stamp your transparent signature onto all pages in one click"
              >
                <PenTool className="h-3.5 w-3.5" />
                Sign All ({pages.length})
              </button>

              <button
                type="button"
                onClick={onOpenPageNumbers}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  hasPageNumbers
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                Page Numbers
              </button>

              <button
                type="button"
                onClick={onOpenWatermark}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  hasWatermark
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Stamp className="h-3.5 w-3.5" />
                Watermark
              </button>

              <button
                type="button"
                onClick={onOpenCompress}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Compress
              </button>

              <button
                type="button"
                onClick={onOpenSplit}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Scissors className="h-3.5 w-3.5" />
                Split PDF
              </button>

              <button
                type="button"
                onClick={() => onExportImages('png', false)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Download all pages as PNG images"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Export PNG
              </button>
            </>
          )}
        </div>

        {/* Selection Bulk Actions (shown only when 1+ pages selected) */}
        {selectedCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
              {selectedCount} selected
            </span>
            <button
              type="button"
              onClick={() => onSignPagesOneClick(true)}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              <PenTool className="h-3.5 w-3.5" />
              Sign Selected ({selectedCount})
            </button>
            <button
              type="button"
              onClick={onExportSelected}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF ({selectedCount})
            </button>
            <button
              type="button"
              onClick={() => onExportImages('png', true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => onExportImages('jpeg', true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              JPG
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="flex items-center gap-1.5 rounded-lg bg-red-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        )}
      </div>

      {/* Thumbnail Grid */}
      <div className="flex-1 overflow-y-auto p-5 bg-slate-50 dark:bg-slate-950">
        <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Drag & drop thumbnails to reorder • Click any page to edit • Shift+Click to select range
          </span>
          <span className="flex items-center gap-1 text-slate-400 dark:text-slate-500">
            <ImagePlus className="h-3.5 w-3.5" />
            Supports PDF, PNG, JPG
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {pages.map((page, index) => (
            <PageThumbnail
              key={page.id}
              page={page}
              index={index}
              sourceDocs={sourceDocs}
              isSelected={selectedPageIds.has(page.id)}
              isActive={activePageId === page.id}
              annotationCount={
                annotations.filter((a) => a.pageId === page.id).length
              }
              onToggleSelect={onToggleSelect}
              onOpenEditor={onOpenEditor}
              onRotate={onRotatePage}
              onDuplicate={onDuplicatePage}
              onDelete={onDeletePage}
              onInsertAfter={handleInsertAfter}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              isDragTarget={dragOverIndex === index && dragIndex !== index}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
