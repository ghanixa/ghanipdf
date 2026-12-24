import React, { useState } from 'react';
import { Scissors, X } from 'lucide-react';
import type { SplitMode, SplitOptions } from '../utils/pdfEngine';

interface SplitPdfModalProps {
  totalPages: number;
  isSplitting: boolean;
  onClose: () => void;
  onSplit: (options: SplitOptions) => void;
}

export const SplitPdfModal: React.FC<SplitPdfModalProps> = ({
  totalPages,
  isSplitting,
  onClose,
  onSplit,
}) => {
  const [mode, setMode] = useState<SplitMode>('every-n');
  const [everyN, setEveryN] = useState(1);
  const [rangesText, setRangesText] = useState(
    totalPages >= 2 ? `1-${Math.ceil(totalPages / 2)}, ${Math.ceil(totalPages / 2) + 1}-${totalPages}` : '1'
  );
  const [maxSizeMb, setMaxSizeMb] = useState(2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSplit({
      mode,
      everyN,
      rangesText,
      maxSizeMb,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
            <Scissors className="h-5 w-5 text-[#B87B56]" />
            Split PDF ({totalPages} pages)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Split your document locally into multiple PDFs (bundled into one clean
          ZIP download).
        </p>

        <div className="space-y-2.5 text-sm">
          {/* Mode 1: Every N Pages / Burst */}
          <label
            className={`block cursor-pointer rounded-xl border p-3 transition ${
              mode === 'every-n'
                ? 'border-[#B87B56] bg-indigo-50 dark:bg-indigo-950/40'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="splitMode"
                checked={mode === 'every-n'}
                onChange={() => setMode('every-n')}
                className="accent-indigo-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                Split Every N Pages
              </span>
            </div>
            {mode === 'every-n' && (
              <div className="mt-2 flex items-center gap-2 pl-5 text-xs text-slate-600 dark:text-slate-300">
                <span>Pages per PDF:</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, totalPages)}
                  value={everyN}
                  onChange={(e) => setEveryN(Math.max(1, Number(e.target.value)))}
                  className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <span className="text-slate-400">
                  ({Math.ceil(totalPages / Math.max(1, everyN))} file
                  {Math.ceil(totalPages / Math.max(1, everyN)) > 1 ? 's' : ''})
                </span>
              </div>
            )}
          </label>

          {/* Mode 2: By Page Ranges */}
          <label
            className={`block cursor-pointer rounded-xl border p-3 transition ${
              mode === 'ranges'
                ? 'border-[#B87B56] bg-indigo-50 dark:bg-indigo-950/40'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="splitMode"
                checked={mode === 'ranges'}
                onChange={() => setMode('ranges')}
                className="accent-indigo-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                Split by Page Ranges
              </span>
            </div>
            {mode === 'ranges' && (
              <div className="mt-2 pl-5">
                <input
                  type="text"
                  placeholder="e.g. 1-3, 4-6, 7"
                  value={rangesText}
                  onChange={(e) => setRangesText(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Each comma-separated range becomes its own PDF.
                </p>
              </div>
            )}
          </label>

          {/* Mode 3: By Max File Size */}
          <label
            className={`block cursor-pointer rounded-xl border p-3 transition ${
              mode === 'max-size'
                ? 'border-[#B87B56] bg-indigo-50 dark:bg-indigo-950/40'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="splitMode"
                checked={mode === 'max-size'}
                onChange={() => setMode('max-size')}
                className="accent-indigo-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                Split by Max File Size (MB)
              </span>
            </div>
            {mode === 'max-size' && (
              <div className="mt-2 flex items-center gap-2 pl-5 text-xs text-slate-600 dark:text-slate-300">
                <span>Max size per PDF:</span>
                <input
                  type="number"
                  min={0.2}
                  step={0.5}
                  value={maxSizeMb}
                  onChange={(e) =>
                    setMaxSizeMb(Math.max(0.2, Number(e.target.value)))
                  }
                  className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <span>MB</span>
              </div>
            )}
          </label>

          {/* Mode 4: Odd & Even Pages */}
          <label
            className={`block cursor-pointer rounded-xl border p-3 transition ${
              mode === 'even-odd'
                ? 'border-[#B87B56] bg-indigo-50 dark:bg-indigo-950/40'
                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="splitMode"
                checked={mode === 'even-odd'}
                onChange={() => setMode('even-odd')}
                className="accent-indigo-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                Split Odd & Even Pages
              </span>
            </div>
            <p className="mt-0.5 pl-5 text-[11px] text-slate-500 dark:text-slate-400">
              Separates odd pages (1, 3, 5...) and even pages (2, 4, 6...) into
              2 PDFs.
            </p>
          </label>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSplitting}
            className="flex items-center gap-1.5 rounded-lg bg-[#1E2F4D] dark:bg-[#B87B56] px-4 py-2 text-sm font-medium text-white hover:bg-[#152238] dark:hover:bg-[#9E6442] disabled:opacity-50"
          >
            <Scissors className="h-4 w-4" />
            {isSplitting ? 'Splitting...' : 'Split & Download'}
          </button>
        </div>
      </form>
    </div>
  );
};
