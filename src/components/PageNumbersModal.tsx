import React, { useState } from 'react';
import { Check, Hash, X } from 'lucide-react';
import type {
  PageNumberConfig,
  PageNumberFormat,
  PageNumberPosition,
} from '../types/pdf';

interface PageNumbersModalProps {
  config: PageNumberConfig;
  totalPages: number;
  onClose: () => void;
  onSave: (next: PageNumberConfig) => void;
}

const POSITIONS: { id: PageNumberPosition; label: string }[] = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-center', label: 'Top Center' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

export const PageNumbersModal: React.FC<PageNumbersModalProps> = ({
  config,
  totalPages,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<PageNumberConfig>({
    ...config,
    enabled: true,
  });

  const previewText = () => {
    const n = draft.startAt;
    const t = draft.startAt + totalPages - 1;
    const core =
      draft.format === 'num'
        ? `${n}`
        : draft.format === 'num-of-total'
          ? `${n} / ${t}`
          : `Page ${n} of ${t}`;
    return draft.prefix ? `${draft.prefix} ${core}` : core;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
            <Hash className="h-5 w-5 text-[#B87B56]" />
            Page Numbers & Footer
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Enable Page Numbers on Export
            </span>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) =>
                setDraft((d) => ({ ...d, enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-indigo-600"
            />
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Format
            </label>
            <select
              value={draft.format}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  format: e.target.value as PageNumberFormat,
                }))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="page-num-of-total">Page 1 of {totalPages}</option>
              <option value="num-of-total">1 / {totalPages}</option>
              <option value="num">1</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Optional Prefix
              </label>
              <input
                type="text"
                placeholder="e.g. Doc A -"
                value={draft.prefix}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, prefix: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Start Number
              </label>
              <input
                type="number"
                min={1}
                value={draft.startAt}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    startAt: Math.max(1, Number(e.target.value)),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Position
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {POSITIONS.map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, position: pos.id }))}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                    draft.position === pos.id
                      ? 'border-[#B87B56] bg-[#1E2F4D] dark:bg-[#B87B56] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              Size
              <input
                type="number"
                min={8}
                max={24}
                value={draft.fontSize}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    fontSize: Math.max(8, Math.min(24, Number(e.target.value))),
                  }))
                }
                className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>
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
            <span className="rounded bg-slate-100 px-2.5 py-1 text-xs font-mono text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {previewText()}
            </span>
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
