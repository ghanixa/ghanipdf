import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eraser,
  ExternalLink,
  FileText,
  FolderPlus,
  Highlighter,
  LayoutGrid,
  Lock,
  Moon,
  PenTool,
  PlayCircle,
  Redo2,
  ShieldCheck,
  SquarePlus,
  Sun,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Annotation,
  EditorTool,
  PageItem,
  PageNumberConfig,
  SignatureAnnotation,
  SignaturePreset,
  SourceDocument,
  WatermarkConfig,
} from './types/pdf';
import {
  compressPagesToPdf,
  createBlankPage,
  exportPagesAsImages,
  exportPagesToPdf,
  getVisualDimensionsPt,
  loadImageAsPage,
  loadPdfFile,
  splitPagesAndDownload,
  triggerPdfDownload,
  uid,
  type SplitOptions,
} from './utils/pdfEngine';
import { PageGrid } from './components/PageGrid';
import { PageEditor } from './components/PageEditor';
import { SignatureModal } from './components/SignatureModal';
import { AddBlankPageModal } from './components/AddBlankPageModal';
import { PageNumbersModal } from './components/PageNumbersModal';
import { WatermarkModal } from './components/WatermarkModal';
import { CompressModal } from './components/CompressModal';
import { SplitPdfModal } from './components/SplitPdfModal';

interface WorkspaceSnapshot {
  pages: PageItem[];
  annotations: Annotation[];
}

const STORAGE_SIG_KEY = 'ghanipdf_saved_signature_v1';
const STORAGE_SIGS_KEY = 'ghanipdf_saved_signatures_v1';
const STORAGE_THEME_KEY = 'ghanipdf_theme_v1';

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const [sourceDocs, setSourceDocs] = useState<Map<string, SourceDocument>>(
    () => new Map()
  );
  const [pages, setPages] = useState<PageItem[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [past, setPast] = useState<WorkspaceSnapshot[]>([]);
  const [future, setFuture] = useState<WorkspaceSnapshot[]>([]);

  const [viewMode, setViewMode] = useState<'grid' | 'editor'>('grid');
  const [editorTool, setEditorTool] = useState<EditorTool>('select');
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [selectedPageIds, setSelectedPageIds] = useState<Set<string>>(
    () => new Set()
  );
  const lastSelectedIdRef = useRef<string | null>(null);

  const [savedSignatures, setSavedSignatures] = useState<SignaturePreset[]>(() => {
    try {
      const multiRaw = localStorage.getItem(STORAGE_SIGS_KEY);
      if (multiRaw) {
        const parsed = JSON.parse(multiRaw) as SignaturePreset[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      const singleRaw = localStorage.getItem(STORAGE_SIG_KEY);
      return singleRaw ? [JSON.parse(singleRaw) as SignaturePreset] : [];
    } catch {
      return [];
    }
  });
  const [activeSignature, setActiveSignature] =
    useState<SignaturePreset | null>(() => savedSignatures[0] || null);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [blankModalInsertIndex, setBlankModalInsertIndex] = useState<
    number | null
  >(null);
  const [showPageNumbersModal, setShowPageNumbersModal] = useState(false);
  const [showWatermarkModal, setShowWatermarkModal] = useState(false);
  const [showCompressModal, setShowCompressModal] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [isSplitting, setIsSplitting] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);

  const [pageNumberConfig, setPageNumberConfig] = useState<PageNumberConfig>({
    enabled: false,
    format: 'page-num-of-total',
    prefix: '',
    position: 'bottom-right',
    fontSize: 10,
    color: '#334155',
    startAt: 1,
  });

  const [watermarkConfig, setWatermarkConfig] = useState<WatermarkConfig>({
    enabled: false,
    kind: 'text',
    text: 'CONFIDENTIAL',
    imageDataUrl: '',
    color: '#dc2626',
    opacity: 0.25,
    fontSize: 48,
    angle: 45,
    position: 'center',
  });

  const [isExporting, setIsExporting] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const pendingOneClickSignRef = useRef<{ onlySelected: boolean } | null>(null);

  const mainFileInputRef = useRef<HTMLInputElement>(null);

  // Warn before closing tab if user has unsaved edits
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges && pages.length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges, pages.length]);

  const pushUndoSnapshot = useCallback(() => {
    setPast((prev) => [...prev.slice(-29), { pages, annotations }]);
    setFuture([]);
    setHasUnsavedChanges(true);
  }, [pages, annotations]);

  const commitChange = useCallback(
    (nextPages: PageItem[], nextAnnotations: Annotation[]) => {
      setPast((prev) => [...prev.slice(-29), { pages, annotations }]);
      setFuture([]);
      setPages(nextPages);
      setAnnotations(nextAnnotations);
      setHasUnsavedChanges(true);
    },
    [pages, annotations]
  );

  const handleUndo = () => {
    if (past.length === 0) return;
    const prevSnap = past[past.length - 1];
    setFuture((f) => [{ pages, annotations }, ...f.slice(0, 29)]);
    setPast((p) => p.slice(0, -1));
    setPages(prevSnap.pages);
    setAnnotations(prevSnap.annotations);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const nextSnap = future[0];
    setPast((p) => [...p.slice(-29), { pages, annotations }]);
    setFuture((f) => f.slice(1));
    setPages(nextSnap.pages);
    setAnnotations(nextSnap.annotations);
  };

  const handleLoadFiles = async (
    fileList: FileList | File[],
    insertAt?: number
  ) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsLoadingFiles(true);
    setErrorMsg(null);

    try {
      const newDocs = new Map(sourceDocs);
      const addedPages: PageItem[] = [];

      for (const file of files) {
        const lower = file.name.toLowerCase();
        if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
          const { sourceDoc, pages: loadedPages } = await loadPdfFile(file);
          newDocs.set(sourceDoc.id, sourceDoc);
          addedPages.push(...loadedPages);
        } else if (
          file.type === 'image/png' ||
          file.type === 'image/jpeg' ||
          lower.endsWith('.png') ||
          lower.endsWith('.jpg') ||
          lower.endsWith('.jpeg')
        ) {
          const imgPage = await loadImageAsPage(file);
          addedPages.push(imgPage);
        } else {
          throw new Error(
            `Unsupported file "${file.name}". Please choose PDF, PNG, or JPG files.`
          );
        }
      }

      setSourceDocs(newDocs);

      if (addedPages.length > 0) {
        const idx =
          insertAt !== undefined
            ? Math.min(Math.max(0, insertAt), pages.length)
            : pages.length;
        const nextPages = [
          ...pages.slice(0, idx),
          ...addedPages,
          ...pages.slice(idx),
        ];
        commitChange(nextPages, annotations);
        if (!activePageId) {
          setActivePageId(addedPages[0].id);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleToggleSelect = (id: string, shiftKey: boolean) => {
    setSelectedPageIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedIdRef.current) {
        const a = pages.findIndex((p) => p.id === lastSelectedIdRef.current);
        const b = pages.findIndex((p) => p.id === id);
        if (a !== -1 && b !== -1) {
          const [start, end] = a < b ? [a, b] : [b, a];
          for (let i = start; i <= end; i++) {
            next.add(pages[i].id);
          }
          return next;
        }
      }
      if (next.has(id)) next.delete(id);
      else next.add(id);
      lastSelectedIdRef.current = id;
      return next;
    });
  };

  const handleRotatePage = (id: string) => {
    const nextPages = pages.map((p) =>
      p.id === id
        ? { ...p, rotation: ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270 }
        : p
    );
    commitChange(nextPages, annotations);
  };

  const handleDuplicatePage = (id: string) => {
    const idx = pages.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const orig = pages[idx];
    const clone: PageItem = { ...orig, id: uid('pg') };
    const nextPages = [
      ...pages.slice(0, idx + 1),
      clone,
      ...pages.slice(idx + 1),
    ];
    // Clone annotations on that page too
    const pageAnns = annotations
      .filter((a) => a.pageId === orig.id)
      .map((a) => ({ ...a, id: uid('ann'), pageId: clone.id }));
    commitChange(nextPages, [...annotations, ...pageAnns]);
  };

  const handleDeletePage = (id: string) => {
    const nextPages = pages.filter((p) => p.id !== id);
    const nextAnns = annotations.filter((a) => a.pageId !== id);
    commitChange(nextPages, nextAnns);
    setSelectedPageIds((prev) => {
      const n = new Set(prev);
      n.delete(id);
      return n;
    });
    if (activePageId === id) {
      setActivePageId(nextPages[0]?.id || null);
      if (nextPages.length === 0) setViewMode('grid');
    }
  };

  const handleDeleteSelected = () => {
    if (selectedPageIds.size === 0) return;
    const nextPages = pages.filter((p) => !selectedPageIds.has(p.id));
    const nextAnns = annotations.filter((a) => !selectedPageIds.has(a.pageId));
    commitChange(nextPages, nextAnns);
    setSelectedPageIds(new Set());
    if (activePageId && selectedPageIds.has(activePageId)) {
      setActivePageId(nextPages[0]?.id || null);
    }
  };

  const handleReorderPages = (fromIndex: number, toIndex: number) => {
    const nextPages = [...pages];
    const [moved] = nextPages.splice(fromIndex, 1);
    nextPages.splice(toIndex, 0, moved);
    commitChange(nextPages, annotations);
  };

  const handleAddBlankPage = (opts: {
    color: string;
    widthPt: number;
    heightPt: number;
    insertIndex: number;
  }) => {
    const blank = createBlankPage(opts.color, opts.widthPt, opts.heightPt);
    const nextPages = [
      ...pages.slice(0, opts.insertIndex),
      blank,
      ...pages.slice(opts.insertIndex),
    ];
    commitChange(nextPages, annotations);
    if (!activePageId) setActivePageId(blank.id);
    setBlankModalInsertIndex(null);
  };

  const stampSignatureOnPages = (
    sig: SignaturePreset,
    onlySelected: boolean
  ) => {
    const targetPages = onlySelected
      ? pages.filter((p) => selectedPageIds.has(p.id))
      : pages;
    if (targetPages.length === 0) return;

    const batch: SignatureAnnotation[] = targetPages.map((pg) => {
      const vis = getVisualDimensionsPt(pg);
      const normW = 0.22;
      const pageAspect = vis.width / Math.max(1, vis.height);
      const normH = (normW * pageAspect) / Math.max(0.2, sig.aspectRatio);
      return {
        id: uid('sigann'),
        type: 'signature',
        pageId: pg.id,
        x: 0.72,
        y: Math.max(0.05, 0.92 - normH),
        width: normW,
        height: normH,
        dataUrl: sig.processedDataUrl,
        label: 'Signature',
      };
    });

    commitChange(pages, [...annotations, ...batch]);
    setStatusMsg(
      `Stamped signature onto ${batch.length} page${batch.length > 1 ? 's' : ''} (bottom-right). Click any page to reposition if needed.`
    );
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleSignPagesOneClick = (onlySelected: boolean) => {
    if (!activeSignature) {
      pendingOneClickSignRef.current = { onlySelected };
      setShowSignatureModal(true);
      return;
    }
    stampSignatureOnPages(activeSignature, onlySelected);
  };

  const getBaseFilename = () =>
    sourceDocs.size === 1
      ? Array.from(sourceDocs.values())[0].name.replace(/\.pdf$/i, '')
      : 'GhaniPDF_Document';

  const handleExport = async (onlySelected: boolean) => {
    const targetPages = onlySelected
      ? pages.filter((p) => selectedPageIds.has(p.id))
      : pages;
    if (targetPages.length === 0) return;

    setIsExporting(true);
    setErrorMsg(null);
    try {
      const pdfBytes = await exportPagesToPdf(
        targetPages,
        sourceDocs,
        annotations,
        pageNumberConfig,
        watermarkConfig
      );
      const suffix = onlySelected ? '_extracted' : '_edited';
      triggerPdfDownload(pdfBytes, `${getBaseFilename()}${suffix}.pdf`);
      if (!onlySelected) setHasUnsavedChanges(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const handleCompressExport = async (options: {
    quality: number;
    renderWidthPx: number;
  }) => {
    if (pages.length === 0) return;
    setIsCompressing(true);
    setErrorMsg(null);
    try {
      const bytes = await compressPagesToPdf(
        pages,
        sourceDocs,
        annotations,
        options,
        pageNumberConfig,
        watermarkConfig
      );
      triggerPdfDownload(bytes, `${getBaseFilename()}_compressed.pdf`);
      const mb = (bytes.byteLength / (1024 * 1024)).toFixed(2);
      setStatusMsg(`Compressed PDF downloaded (${mb} MB).`);
      setTimeout(() => setStatusMsg(null), 4000);
      setShowCompressModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSplitExport = async (options: SplitOptions) => {
    if (pages.length === 0) return;
    setIsSplitting(true);
    setErrorMsg(null);
    try {
      const partCount = await splitPagesAndDownload(
        pages,
        sourceDocs,
        annotations,
        getBaseFilename(),
        options,
        pageNumberConfig,
        watermarkConfig
      );
      setStatusMsg(
        `Split into ${partCount} PDF file${partCount > 1 ? 's' : ''} and downloaded.`
      );
      setTimeout(() => setStatusMsg(null), 4000);
      setShowSplitModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSplitting(false);
    }
  };

  const handleExportImages = async (
    format: 'png' | 'jpeg',
    onlySelected: boolean
  ) => {
    const targetPages = onlySelected
      ? pages.filter((p) => selectedPageIds.has(p.id))
      : pages;
    if (targetPages.length === 0) return;
    setIsExporting(true);
    setErrorMsg(null);
    try {
      await exportPagesAsImages(
        targetPages,
        sourceDocs,
        annotations,
        format,
        getBaseFilename(),
        pageNumberConfig,
        watermarkConfig
      );
      setStatusMsg(
        `Exported ${targetPages.length} page(s) as ${format.toUpperCase()}.`
      );
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const jumpToTool = (nextTool: EditorTool) => {
    if (pages.length === 0) return;
    if (!activePageId && pages[0]) setActivePageId(pages[0].id);
    if (nextTool === 'signature' && !activeSignature) {
      setShowSignatureModal(true);
    }
    setEditorTool(nextTool);
    setViewMode('editor');
  };

  return (
    <div
      className="flex h-screen flex-col bg-[#F8F9FB] text-[#1E2F4D] dark:bg-[#0B111D] dark:text-slate-100"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingOver(true);
        }
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handleLoadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden Primary File Picker */}
      <input
        ref={mainFileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleLoadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-[#1E2F4D]/60 dark:bg-[#101829]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E2F4D] font-bold text-white border border-[#B87B56]/40">
              <FileText className="h-4 w-4 text-[#B87B56]" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-[#1E2F4D] dark:text-white leading-none">
                GhaniPDF
              </h1>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Local PDF Workspace
              </span>
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-1.5 rounded-md border border-[#B87B56]/35 bg-[#FBF6F2] px-2.5 py-1 text-[11px] font-medium text-[#9E6442] dark:border-[#B87B56]/30 dark:bg-[#1E2F4D]/40 dark:text-[#D49B78]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#B87B56]" />
            Browser-Only · No Uploads
          </div>
        </div>

        {/* Unified 5-Tool Navigation Bar */}
        {pages.length > 0 && (
          <nav className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-[#1E2F4D] dark:bg-[#0B111D]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'grid'
                  ? 'bg-[#1E2F4D] text-white shadow-sm dark:bg-[#B87B56] dark:text-white'
                  : 'text-slate-600 hover:text-[#1E2F4D] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Organize
            </button>
            <button
              type="button"
              onClick={() => jumpToTool('signature')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'editor' && editorTool === 'signature'
                  ? 'bg-[#1E2F4D] text-white shadow-sm dark:bg-[#B87B56] dark:text-white'
                  : 'text-slate-600 hover:text-[#1E2F4D] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <PenTool className="h-3.5 w-3.5" />
              Sign
            </button>
            <button
              type="button"
              onClick={() => jumpToTool('highlight')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'editor' && editorTool === 'highlight'
                  ? 'bg-[#1E2F4D] text-white shadow-sm dark:bg-[#B87B56] dark:text-white'
                  : 'text-slate-600 hover:text-[#1E2F4D] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Highlighter className="h-3.5 w-3.5" />
              Highlight
            </button>
            <button
              type="button"
              onClick={() => jumpToTool('whiteout')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'editor' && editorTool === 'whiteout'
                  ? 'bg-[#1E2F4D] text-white shadow-sm dark:bg-[#B87B56] dark:text-white'
                  : 'text-slate-600 hover:text-[#1E2F4D] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              Whiteout
            </button>
            <button
              type="button"
              onClick={() => jumpToTool('text')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'editor' && editorTool === 'text'
                  ? 'bg-[#1E2F4D] text-white shadow-sm dark:bg-[#B87B56] dark:text-white'
                  : 'text-slate-600 hover:text-[#1E2F4D] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Text
            </button>
          </nav>
        )}

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTutorialModal(true)}
            title="Watch 3-minute GhaniPDF walkthrough"
            className="flex items-center gap-1.5 rounded-lg border border-[#B87B56]/40 bg-[#FBF6F2] px-2.5 py-1.5 text-xs font-medium text-[#9E6442] hover:bg-[#F5EBE3] dark:border-[#B87B56]/35 dark:bg-[#152238] dark:text-[#D49B78] dark:hover:bg-[#1E2F4D]"
          >
            <PlayCircle className="h-3.5 w-3.5 text-[#B87B56]" />
            <span className="hidden sm:inline">Watch Tutorial</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={
              theme === 'dark'
                ? 'Switch to Light Mode'
                : 'Switch to Black / Dark Mode'
            }
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E2F4D] hover:bg-slate-50 dark:border-[#1E2F4D] dark:bg-[#152238] dark:text-slate-200 dark:hover:bg-[#1E2F4D]"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#B87B56]" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#1E2F4D]" />
                <span className="hidden sm:inline">Black</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => mainFileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1E2F4D] hover:bg-slate-50 dark:border-[#1E2F4D] dark:bg-[#152238] dark:text-slate-200 dark:hover:bg-[#1E2F4D]"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#B87B56]" />
            Add PDF / Images
          </button>

          {pages.length > 0 && (
            <>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-[#1E2F4D] dark:bg-[#152238]">
                <button
                  type="button"
                  disabled={past.length === 0}
                  onClick={handleUndo}
                  title="Undo"
                  className="rounded p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-[#1E2F4D]"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={future.length === 0}
                  onClick={handleRedo}
                  title="Redo"
                  className="rounded p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-[#1E2F4D]"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => handleExport(false)}
                className="flex items-center gap-1.5 rounded-lg bg-[#1E2F4D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#152238] disabled:opacity-50 dark:bg-[#B87B56] dark:hover:bg-[#9E6442]"
              >
                <Download className="h-3.5 w-3.5" />
                {isExporting ? 'Exporting...' : `Export PDF (${pages.length})`}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Error Banner */}
      {errorMsg && (
        <div className="flex items-center justify-between gap-3 border-b border-red-900/60 bg-red-950/70 px-4 py-2.5 text-xs text-red-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="rounded px-2 py-0.5 text-red-300 hover:bg-red-900/50"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Success Status Banner */}
      {statusMsg && (
        <div className="flex items-center justify-between gap-3 border-b border-emerald-900/60 bg-emerald-950/70 px-4 py-2 text-xs text-emerald-200">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="rounded px-2 py-0.5 text-emerald-300 hover:bg-emerald-900/50"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      {pages.length === 0 ? (
        <main className="flex flex-1 flex-col items-center justify-center p-6">
          {/* Hero Product Name & Logo */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1E2F4D] text-white border border-[#B87B56]/40 shadow-sm">
                <FileText className="h-6 w-6 text-[#B87B56]" />
              </div>
              <h2 className="text-3xl font-bold tracking-tight text-[#1E2F4D] dark:text-white leading-tight">
                GhaniPDF
              </h2>
              <div className="rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-[#1E2F4D]">
                <img
                  src="/ghanixa-logo.jpg"
                  alt="Ghani XA"
                  className="h-10 w-10 rounded-lg object-contain"
                />
              </div>
            </div>
          </div>

          <div
            className={`w-full max-w-xl rounded-2xl border-2 border-dashed p-9 text-center transition ${
              isDraggingOver
                ? 'border-[#B87B56] bg-[#FBF6F2] dark:bg-[#1E2F4D]/30'
                : 'border-slate-300 bg-white dark:border-[#1E2F4D] dark:bg-[#101829]'
            }`}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#FBF6F2] text-[#B87B56] border border-[#B87B56]/30 dark:bg-[#1E2F4D]/50">
              <Upload className="h-6 w-6" />
            </div>

            <div className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-[#B87B56]/35 bg-[#FBF6F2] px-2.5 py-0.5 text-xs font-semibold text-[#9E6442] dark:border-[#B87B56]/30 dark:bg-[#1E2F4D]/50 dark:text-[#D49B78]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B87B56]" />
              100% Free & Local
            </div>

            <h3 className="text-xl font-bold text-[#1E2F4D] dark:text-white">
              Drop your PDFs or Images here
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
              Organize pages, stamp transparent signatures, highlight, whiteout,
              and export directly in your browser.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={isLoadingFiles}
                onClick={() => mainFileInputRef.current?.click()}
                className="flex items-center gap-2 rounded-lg bg-[#1E2F4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#152238] disabled:opacity-50 dark:bg-[#B87B56] dark:hover:bg-[#9E6442]"
              >
                <FolderPlus className="h-4 w-4" />
                {isLoadingFiles ? 'Loading...' : 'Choose PDF / Image Files'}
              </button>

              <button
                type="button"
                onClick={() => setBlankModalInsertIndex(0)}
                className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-[#1E2F4D] hover:bg-slate-50 dark:border-[#1E2F4D] dark:bg-[#152238] dark:text-slate-200 dark:hover:bg-[#1E2F4D]"
              >
                <SquarePlus className="h-4 w-4 text-[#B87B56]" />
                Start with Blank / Color Page
              </button>
            </div>

            <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Lock className="h-3.5 w-3.5 text-[#B87B56]" />
              <span>
                All processing happens in browser memory. Files never leave your
                device.
              </span>
            </div>
          </div>

          <p className="mt-5 text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
            Powered by <span className="font-semibold text-slate-700 dark:text-slate-200">Ghani XA</span>
          </p>
        </main>
      ) : viewMode === 'grid' ? (
        <PageGrid
          pages={pages}
          sourceDocs={sourceDocs}
          annotations={annotations}
          selectedPageIds={selectedPageIds}
          activePageId={activePageId}
          onToggleSelect={handleToggleSelect}
          onSelectAll={() =>
            setSelectedPageIds(new Set(pages.map((p) => p.id)))
          }
          onClearSelection={() => setSelectedPageIds(new Set())}
          onOpenEditor={(id) => {
            setActivePageId(id);
            setViewMode('editor');
          }}
          onRotatePage={handleRotatePage}
          onDuplicatePage={handleDuplicatePage}
          onDeletePage={handleDeletePage}
          onDeleteSelected={handleDeleteSelected}
          onReorderPages={handleReorderPages}
          onInsertFilesAt={(files, idx) => handleLoadFiles(files, idx)}
          onOpenBlankModal={(idx) => setBlankModalInsertIndex(idx)}
          onExportSelected={() => handleExport(true)}
          onExportImages={handleExportImages}
          onOpenPageNumbers={() => setShowPageNumbersModal(true)}
          onOpenWatermark={() => setShowWatermarkModal(true)}
          onOpenCompress={() => setShowCompressModal(true)}
          onOpenSplit={() => setShowSplitModal(true)}
          hasPageNumbers={pageNumberConfig.enabled}
          hasWatermark={watermarkConfig.enabled}
          onSignPagesOneClick={handleSignPagesOneClick}
        />
      ) : (
        <PageEditor
          pages={pages}
          activePageId={activePageId || pages[0].id}
          tool={editorTool}
          sourceDocs={sourceDocs}
          annotations={annotations}
          selectedPageIds={selectedPageIds}
          activeSignature={activeSignature}
          savedSignatures={savedSignatures}
          pageNumberConfig={pageNumberConfig}
          watermarkConfig={watermarkConfig}
          onToolChange={setEditorTool}
          onSelectPage={(id) => setActivePageId(id)}
          onBackToGrid={() => setViewMode('grid')}
          onRotatePage={handleRotatePage}
          onAddAnnotation={(ann) =>
            commitChange(pages, [...annotations, ann])
          }
          onAddAnnotationsBatch={(batch) =>
            commitChange(pages, [...annotations, ...batch])
          }
          onUpdateAnnotation={(id, patch) => {
            setAnnotations((prev) =>
              prev.map((a) =>
                a.id === id ? ({ ...a, ...patch } as Annotation) : a
              )
            );
            setHasUnsavedChanges(true);
          }}
          onPushUndoSnapshot={pushUndoSnapshot}
          onDeleteAnnotation={(id) =>
            commitChange(
              pages,
              annotations.filter((a) => a.id !== id)
            )
          }
          onOpenSignatureModal={() => setShowSignatureModal(true)}
          onSelectSignaturePreset={(id) => {
            const found = savedSignatures.find((s) => s.id === id);
            if (found) setActiveSignature(found);
          }}
        />
      )}

      {/* Subtle Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-1.5 text-[11px] text-slate-500 dark:border-[#1E2F4D]/60 dark:bg-[#101829]">
        <span>
          Built by Ghani XA ·{' '}
          <a
            href="https://dev.ghanixa.com"
            target="_blank"
            rel="noreferrer"
            className="text-[#1E2F4D] underline decoration-slate-300 hover:text-[#B87B56] dark:text-[#D49B78] dark:decoration-[#1E2F4D] dark:hover:text-white"
          >
            dev.ghanixa.com
          </a>
        </span>
        <span>MIT License · Client-Side Processing</span>
      </footer>

      {/* Modals */}
      {showSignatureModal && (
        <SignatureModal
          initialPreset={activeSignature}
          onClose={() => {
            pendingOneClickSignRef.current = null;
            setShowSignatureModal(false);
          }}
          onApply={(preset, saveToBrowser) => {
            setActiveSignature(preset);
            if (saveToBrowser) {
              const nextTray = [
                preset,
                ...savedSignatures.filter((s) => s.id !== preset.id),
              ].slice(0, 3);
              setSavedSignatures(nextTray);
              try {
                localStorage.setItem(STORAGE_SIGS_KEY, JSON.stringify(nextTray));
              } catch {
                // Ignore quota errors
              }
            } else {
              const nextTray = savedSignatures.filter((s) => s.id !== preset.id);
              setSavedSignatures(nextTray);
              try {
                localStorage.setItem(STORAGE_SIGS_KEY, JSON.stringify(nextTray));
              } catch {
                // Ignore
              }
            }
            setShowSignatureModal(false);
            if (pendingOneClickSignRef.current) {
              const { onlySelected } = pendingOneClickSignRef.current;
              pendingOneClickSignRef.current = null;
              stampSignatureOnPages(preset, onlySelected);
            }
          }}
        />
      )}

      {blankModalInsertIndex !== null && (
        <AddBlankPageModal
          totalPages={pages.length}
          defaultInsertIndex={blankModalInsertIndex}
          currentPageSize={
            pages[0]
              ? { widthPt: pages[0].widthPt, heightPt: pages[0].heightPt }
              : undefined
          }
          onClose={() => setBlankModalInsertIndex(null)}
          onAdd={handleAddBlankPage}
        />
      )}

      {showPageNumbersModal && (
        <PageNumbersModal
          config={pageNumberConfig}
          totalPages={pages.length}
          onClose={() => setShowPageNumbersModal(false)}
          onSave={(next) => {
            setPageNumberConfig(next);
            setHasUnsavedChanges(true);
            setShowPageNumbersModal(false);
          }}
        />
      )}

      {showWatermarkModal && (
        <WatermarkModal
          config={watermarkConfig}
          onClose={() => setShowWatermarkModal(false)}
          onSave={(next) => {
            setWatermarkConfig(next);
            setHasUnsavedChanges(true);
            setShowWatermarkModal(false);
          }}
        />
      )}

      {showCompressModal && (
        <CompressModal
          pageCount={pages.length}
          isCompressing={isCompressing}
          onClose={() => setShowCompressModal(false)}
          onCompress={handleCompressExport}
        />
      )}

      {showSplitModal && (
        <SplitPdfModal
          totalPages={pages.length}
          isSplitting={isSplitting}
          onClose={() => setShowSplitModal(false)}
          onSplit={handleSplitExport}
        />
      )}

      {showTutorialModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowTutorialModal(false)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1E2F4D] dark:bg-[#101829]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#1E2F4D]">
              <div className="flex items-center gap-2">
                <PlayCircle className="h-5 w-5 text-[#B87B56]" />
                <h2 className="text-sm font-semibold text-[#1E2F4D] dark:text-white">
                  GhaniPDF Walkthrough (3 Min)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="https://www.youtube.com/watch?v=k28dQZtt4rM"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#1E2F4D] hover:bg-slate-50 dark:border-[#1E2F4D] dark:text-[#D49B78] dark:hover:bg-[#152238]"
                >
                  Open on YouTube
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowTutorialModal(false)}
                  aria-label="Close tutorial"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#152238] dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src="https://www.youtube-nocookie.com/embed/k28dQZtt4rM?rel=0"
                title="GhaniPDF Full Tutorial"
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
