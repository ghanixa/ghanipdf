import React, { useState } from 'react';
import { Check, Stamp, Upload, X } from 'lucide-react';
import type { WatermarkConfig } from '../types/pdf';

interface WatermarkModalProps {
  config: WatermarkConfig;
  onClose: () => void;
  onSave: (next: WatermarkConfig) => void;
}

const TEXT_PRESETS = ['CONFIDENTIAL', 'DRAFT', 'APPROVED', 'PAID', 'COPY'];

export const WatermarkModal: React.FC<WatermarkModalProps> = ({
  config,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<WatermarkConfig>({
    ...config,
    enabled: true,
  });

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDraft((d) => ({
        ...d,
        kind: 'image',
        imageDataUrl: String(reader.result),
      }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
            <Stamp className="h-5 w-5 text-[#B87B56]" />
            Watermark (All Pages)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, kind: 'text' }))}
            className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
              draft.kind === 'text'
                ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white shadow'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Text Watermark
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, kind: 'image' }))}
            className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
              draft.kind === 'image'
                ? 'bg-[#1E2F4D] dark:bg-[#B87B56] text-white shadow'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Logo / Image
          </button>
        </div>

        <div className="space-y-4 text-sm">
          {draft.kind === 'text' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Watermark Text
                </label>
                <input
                  type="text"
                  value={draft.text}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, text: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TEXT_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, text: p }))}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  Color
                  <input
                    type="color"
                    value={draft.color}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, color: e.target.value }))
                    }
                    className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  Size
                  <input
                    type="number"
                    min={14}
                    max={96}
                    value={draft.fontSize}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        fontSize: Math.max(14, Math.min(96, Number(e.target.value))),
                      }))
                    }
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
                <select
                  value={draft.angle}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, angle: Number(e.target.value) }))
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value={45}>Diagonal (45°)</option>
                  <option value={-45}>Diagonal (-45°)</option>
                  <option value={0}>Horizontal (0°)</option>
                </select>
              </div>
            </>
          ) : (
            <div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:border-[#B87B56] dark:border-slate-700 dark:bg-slate-950/60">
                <Upload className="mb-1.5 h-5 w-5 text-[#B87B56]" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Upload Logo / Stamp (PNG or JPG)
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {draft.imageDataUrl && (
                <div className="mt-2 flex h-16 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                  <img
                    src={draft.imageDataUrl}
                    alt="Watermark preview"
                    className="max-h-full object-contain"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Position
              </label>
              <select
                value={draft.position}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    position: e.target.value as 'center' | 'bottom-right',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="center">Center</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Opacity ({Math.round(draft.opacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.08}
                max={0.85}
                step={0.05}
                value={draft.opacity}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, opacity: Number(e.target.value) }))
                }
                className="w-full accent-indigo-600"
              />
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onSave({ ...draft, enabled: false })}
            className="mr-auto rounded-lg px-3 py-2 text-xs font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            Disable
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(draft)}
            className="flex items-center gap-1.5 rounded-lg bg-[#1E2F4D] dark:bg-[#B87B56] px-4 py-2 text-sm font-medium text-white hover:bg-[#152238] dark:hover:bg-[#9E6442]"
          >
            <Check className="h-4 w-4" />
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
