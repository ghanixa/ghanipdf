import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  PenTool,
  Sliders,
  Upload,
  X,
} from 'lucide-react';
import type { SignaturePreset } from '../types/pdf';
import { processSignatureImage } from '../utils/signatureProcessor';
import { uid } from '../utils/pdfEngine';

interface SignatureModalProps {
  initialPreset?: SignaturePreset | null;
  onClose: () => void;
  onApply: (preset: SignaturePreset, saveToBrowser: boolean) => void;
}

const INK_COLORS = [
  { label: 'Black', hex: '#0f172a' },
  { label: 'Blue', hex: '#1d4ed8' },
  { label: 'Red', hex: '#dc2626' },
  { label: 'Emerald', hex: '#047857' },
];

export const SignatureModal: React.FC<SignatureModalProps> = ({
  initialPreset,
  onClose,
  onApply,
}) => {
  const [tab, setTab] = useState<'upload' | 'draw'>('upload');
  const [rawDataUrl, setRawDataUrl] = useState<string>(
    initialPreset?.rawDataUrl || ''
  );
  const [isDrawnSource, setIsDrawnSource] = useState<boolean>(false);
  const [inkColor, setInkColor] = useState<string>(
    initialPreset?.inkColor || '#0f172a'
  );
  const [threshold, setThreshold] = useState<number>(
    initialPreset?.threshold ?? 205
  );
  const [processedDataUrl, setProcessedDataUrl] = useState<string>(
    initialPreset?.processedDataUrl || ''
  );
  const [aspectRatio, setAspectRatio] = useState<number>(
    initialPreset?.aspectRatio || 2.5
  );
  const [saveToBrowser, setSaveToBrowser] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Drawing canvas state
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasDrawnStrokes, setHasDrawnStrokes] = useState(false);

  // Re-process whenever rawDataUrl, threshold, or inkColor changes
  useEffect(() => {
    if (!rawDataUrl) return;
    let cancelled = false;
    setIsProcessing(true);
    processSignatureImage(rawDataUrl, {
      threshold,
      inkColor,
      isAlreadyTransparent: isDrawnSource,
    })
      .then((res) => {
        if (!cancelled) {
          setProcessedDataUrl(res.dataUrl);
          setAspectRatio(res.aspectRatio);
          setIsProcessing(false);
        }
      })
      .catch((err) => {
        console.error('Signature process error:', err);
        if (!cancelled) setIsProcessing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rawDataUrl, threshold, inkColor, isDrawnSource]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setIsDrawnSource(false);
      setRawDataUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  // Drawing helpers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPointRef.current = getCanvasPoint(e);
    setHasDrawnStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !drawCanvasRef.current || !lastPointRef.current)
      return;
    const ctx = drawCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !drawCanvasRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    const dataUrl = drawCanvasRef.current.toDataURL('image/png');
    setIsDrawnSource(true);
    setRawDataUrl(dataUrl);
  };

  const clearDrawCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnStrokes(false);
    if (isDrawnSource) {
      setRawDataUrl('');
      setProcessedDataUrl('');
    }
  };

  const handleConfirm = () => {
    if (!processedDataUrl) return;
    onApply(
      {
        id: initialPreset?.id || uid('sig'),
        name: 'Signature',
        rawDataUrl,
        processedDataUrl,
        inkColor,
        threshold,
        aspectRatio,
      },
      saveToBrowser
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Smart Auto-Transparent Signature
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically strips paper background & lets you switch ink color
              locally.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mb-4 flex gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition ${
              tab === 'upload'
                ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white shadow'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload Photo / Scan
          </button>
          <button
            type="button"
            onClick={() => setTab('draw')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition ${
              tab === 'draw'
                ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white shadow'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <PenTool className="h-4 w-4" />
            Draw Signature
          </button>
        </div>

        {/* Upload or Draw Area */}
        {tab === 'upload' ? (
          <div className="mb-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-[#B87B56] dark:border-slate-700 dark:bg-slate-950/60">
              <Upload className="mb-2 h-6 w-6 text-[#B87B56] dark:text-[#B87B56]" />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Click to choose signature image (PNG, JPG, WebP)
              </span>
              <span className="mt-0.5 text-xs text-slate-500">
                White/gray paper background is removed automatically
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        ) : (
          <div className="mb-4">
            <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-white">
              <canvas
                ref={drawCanvasRef}
                width={640}
                height={200}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="h-40 w-full touch-none cursor-crosshair"
              />
              {!hasDrawnStrokes && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                  Sign here with mouse, trackpad, or touch
                </div>
              )}
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={clearDrawCanvas}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Pad
              </button>
            </div>
          </div>
        )}

        {/* Controls: Ink Color + BG Removal Threshold */}
        <div className="mb-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Signature Ink Color
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {INK_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setInkColor(c.hex)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    inkColor.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-[#B87B56] bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/20"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.label}
                </button>
              ))}
              <label
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500"
                title="Custom ink color"
              >
                <input
                  type="color"
                  value={inkColor}
                  onChange={(e) => setInkColor(e.target.value)}
                  className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
                <span>Custom</span>
              </label>
            </div>
          </div>

          {!isDrawnSource && rawDataUrl && (
            <div className="flex items-center gap-3 pt-1">
              <span className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 shrink-0">
                <Sliders className="h-3.5 w-3.5" />
                BG Cleanup
              </span>
              <input
                type="range"
                min={100}
                max={245}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer accent-indigo-500"
              />
              <span className="w-8 text-right text-xs font-mono text-slate-600 dark:text-slate-400">
                {threshold}
              </span>
            </div>
          )}
        </div>

        {/* Live Transparent Preview */}
        {processedDataUrl && (
          <div className="mb-4">
            <div className="mb-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Transparent Output Preview</span>
              {isProcessing && (
                <span className="text-[#B87B56] dark:text-[#B87B56]">Processing...</span>
              )}
            </div>
            <div
              className="flex h-24 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 p-3"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                backgroundColor: '#ffffff',
              }}
            >
              <img
                src={processedDataUrl}
                alt="Transparent signature preview"
                className="max-h-full max-w-full object-contain"
              />
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={saveToBrowser}
              onChange={(e) => setSaveToBrowser(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 bg-white text-indigo-600 dark:border-slate-600 dark:bg-slate-800"
            />
            Remember in browser (local only)
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!processedDataUrl || isProcessing}
              onClick={handleConfirm}
              className="flex items-center gap-1.5 rounded-lg bg-[#1E2F4D] dark:bg-[#B87B56] px-4 py-2 text-sm font-medium text-white hover:bg-[#152238] dark:hover:bg-[#9E6442] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              Use Signature
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
