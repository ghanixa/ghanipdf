import React, { useState } from 'react';
import { Minimize2, X } from 'lucide-react';

interface CompressModalProps {
  pageCount: number;
  isCompressing: boolean;
  onClose: () => void;
  onCompress: (options: { quality: number; renderWidthPx: number }) => void;
}

const PRESETS = [
  {
    id: 'high',
    label: 'High Quality (Light Compression)',
    desc: '1400px width • 82% JPEG quality',
    quality: 0.82,
    renderWidthPx: 1400,
  },
  {
    id: 'balanced',
    label: 'Balanced (Recommended)',
    desc: '1100px width • 65% JPEG quality',
    quality: 0.65,
    renderWidthPx: 1100,
  },
  {
    id: 'max',
    label: 'Maximum Shrink (Smallest File)',
    desc: '850px width • 45% JPEG quality',
    quality: 0.45,
    renderWidthPx: 850,
  },
];

export const CompressModal: React.FC<CompressModalProps> = ({
  pageCount,
  isCompressing,
  onClose,
  onCompress,
}) => {
  const [presetId, setPresetId] = useState('balanced');
  const selected = PRESETS.find((p) => p.id === presetId) || PRESETS[1];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
            <Minimize2 className="h-5 w-5 text-[#B87B56]" />
            Compress & Export PDF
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
          Optimizes heavy scanned PDFs locally ({pageCount} page
          {pageCount > 1 ? 's' : ''}) by flattening and re-encoding pages at
          reduced size.
        </p>

        <div className="space-y-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPresetId(p.id)}
              className={`w-full rounded-xl border p-3 text-left transition ${
                presetId === p.id
                  ? 'border-[#B87B56] bg-indigo-50 dark:bg-indigo-950/40'
                  : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50'
              }`}
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {p.label}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {p.desc}
              </div>
            </button>
          ))}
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
            type="button"
            disabled={isCompressing}
            onClick={() =>
              onCompress({
                quality: selected.quality,
                renderWidthPx: selected.renderWidthPx,
              })
            }
            className="flex items-center gap-1.5 rounded-lg bg-[#1E2F4D] dark:bg-[#B87B56] px-4 py-2 text-sm font-medium text-white hover:bg-[#152238] dark:hover:bg-[#9E6442] disabled:opacity-50"
          >
            <Minimize2 className="h-4 w-4" />
            {isCompressing ? 'Compressing...' : 'Compress & Download'}
          </button>
        </div>
      </div>
    </div>
  );
};
