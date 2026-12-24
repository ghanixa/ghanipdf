import React, { useState } from 'react';
import { X, Plus } from 'lucide-react';

interface AddBlankPageModalProps {
  totalPages: number;
  defaultInsertIndex: number;
  currentPageSize?: { widthPt: number; heightPt: number };
  onClose: () => void;
  onAdd: (options: {
    color: string;
    widthPt: number;
    heightPt: number;
    insertIndex: number;
  }) => void;
}

const COLOR_PRESETS = [
  { label: 'White', hex: '#ffffff' },
  { label: 'Black', hex: '#000000' },
  { label: 'Blue', hex: '#1d4ed8' },
  { label: 'Navy', hex: '#0f172a' },
  { label: 'Cream', hex: '#fefce8' },
  { label: 'Slate', hex: '#334155' },
];

const SIZE_PRESETS = [
  { id: 'match', label: 'Match Current Document' },
  { id: 'a4p', label: 'A4 Portrait (595 × 842 pt)', w: 595.28, h: 842.04 },
  { id: 'letterp', label: 'US Letter Portrait (612 × 792 pt)', w: 612, h: 792 },
  { id: 'a4l', label: 'A4 Landscape (842 × 595 pt)', w: 842.04, h: 595.28 },
];

export const AddBlankPageModal: React.FC<AddBlankPageModalProps> = ({
  totalPages,
  defaultInsertIndex,
  currentPageSize,
  onClose,
  onAdd,
}) => {
  const [color, setColor] = useState('#ffffff');
  const [sizeId, setSizeId] = useState(currentPageSize ? 'match' : 'a4p');
  const [insertIndex, setInsertIndex] = useState(
    Math.min(Math.max(0, defaultInsertIndex), totalPages)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let widthPt = 595.28;
    let heightPt = 842.04;
    if (sizeId === 'match' && currentPageSize) {
      widthPt = currentPageSize.widthPt;
      heightPt = currentPageSize.heightPt;
    } else {
      const found = SIZE_PRESETS.find((s) => s.id === sizeId);
      if (found && 'w' in found && found.w && found.h) {
        widthPt = found.w;
        heightPt = found.h;
      }
    }
    onAdd({ color, widthPt, heightPt, insertIndex });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Add Blank / Colored Page
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Color Picker */}
          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Page Background Color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => setColor(preset.hex)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    color.toLowerCase() === preset.hex.toLowerCase()
                      ? 'border-[#B87B56] bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-slate-400 dark:border-slate-500"
                    style={{ backgroundColor: preset.hex }}
                  />
                  {preset.label}
                </button>
              ))}
              <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 cursor-pointer hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500">
                <span>Custom</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>

          {/* Page Size */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Page Dimensions
            </label>
            <select
              value={sizeId}
              onChange={(e) => setSizeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#B87B56] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SIZE_PRESETS.filter((s) => s.id !== 'match' || currentPageSize).map(
                (s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                )
              )}
            </select>
          </div>

          {/* Insert Position */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Insert Position
            </label>
            <select
              value={insertIndex}
              onChange={(e) => setInsertIndex(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#B87B56] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value={0}>At the Beginning (Before Page 1)</option>
              {Array.from({ length: totalPages }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  After Page {i + 1}
                </option>
              ))}
            </select>
          </div>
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
            className="flex items-center gap-1.5 rounded-lg bg-[#1E2F4D] dark:bg-[#B87B56] px-4 py-2 text-sm font-medium text-white hover:bg-[#152238] dark:hover:bg-[#9E6442]"
          >
            <Plus className="h-4 w-4" />
            Insert Page
          </button>
        </div>
      </form>
    </div>
  );
};
