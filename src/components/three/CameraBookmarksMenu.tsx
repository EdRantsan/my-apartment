import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Camera, Footprints, Plus, Trash2 } from 'lucide-react';
import type { CameraBookmark } from '../../types/floorplan';

interface BuiltInPreset {
  id: string;
  label: string;
  mode: 'orbit' | 'walk';
}

interface CameraBookmarksMenuProps {
  cameraMode: 'orbit' | 'walk';
  builtInOrbitPresets: BuiltInPreset[];
  builtInWalkPresets: BuiltInPreset[];
  customBookmarks: CameraBookmark[];
  onSelectBuiltInOrbit: (id: string) => void;
  onSelectBuiltInWalk: (id: string) => void;
  onSelectCustomBookmark: (bookmark: CameraBookmark) => void;
  onSaveCurrentBookmark: (label: string) => void;
  onDeleteCustomBookmark: (id: string) => void;
}

export const CameraBookmarksMenu: React.FC<CameraBookmarksMenuProps> = ({
  cameraMode,
  builtInOrbitPresets,
  builtInWalkPresets,
  customBookmarks,
  onSelectBuiltInOrbit,
  onSelectBuiltInWalk,
  onSelectCustomBookmark,
  onSaveCurrentBookmark,
  onDeleteCustomBookmark,
}) => {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setAdding(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setAdding(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (adding) {
      inputRef.current?.focus();
    }
  }, [adding]);

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftLabel.trim() || `Ракурс ${customBookmarks.length + 1}`;
    onSaveCurrentBookmark(cleaned);
    setDraftLabel('');
    setAdding(false);
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
          open
            ? 'bg-[#27272A] text-[#FAF8F3] border-[#27272A]'
            : 'bg-[#F6F4EE] text-[#1C1917] border-[#D6D3CB] hover:bg-[#EAE6DC]'
        }`}
        title="Готовые ракурсы и сохранённые точки камеры"
      >
        <Bookmark className="w-3.5 h-3.5 text-[#B45309]" />
        Ракурсы
        {customBookmarks.length > 0 && (
          <span
            className={`ml-0.5 rounded px-1 text-[10px] font-mono-num ${
              open ? 'bg-[#FAF8F3]/20 text-[#FAF8F3]' : 'bg-[#EAE6DC] text-[#57534E]'
            }`}
          >
            {customBookmarks.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 w-72 rounded-xl border border-[#DFDBD0] bg-[#FCFBF8]/98 p-2.5 shadow-xl backdrop-blur-md z-30">
          {/* Built-in Walk Viewpoints */}
          <div className="mb-2">
            <div className="mb-1 flex items-center gap-1.5 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
              <Footprints className="w-3 h-3" />
              Точки прогулки (1-е лицо)
            </div>
            <div className="grid grid-cols-2 gap-1">
              {builtInWalkPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectBuiltInWalk(p.id);
                    setOpen(false);
                  }}
                  className="truncate rounded-lg border border-transparent bg-[#F4F1EA] px-2 py-1.5 text-left text-[11px] font-medium text-[#292524] hover:border-[#D97706]/40 hover:bg-[#FEF3C7]/60 transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Built-in Orbit Views */}
          <div className="mb-2 border-t border-[#EAE6DC] pt-2">
            <div className="mb-1 flex items-center gap-1.5 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
              <Camera className="w-3 h-3" />
              Орбитальные ракурсы
            </div>
            <div className="flex flex-wrap gap-1">
              {builtInOrbitPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectBuiltInOrbit(p.id);
                    setOpen(false);
                  }}
                  className="rounded-lg border border-transparent bg-[#F4F1EA] px-2 py-1 text-[11px] font-medium text-[#292524] hover:border-[#D97706]/40 hover:bg-[#FEF3C7]/60 transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Saved Custom Bookmarks */}
          <div className="border-t border-[#EAE6DC] pt-2">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
                Мои закладки
              </span>
              {!adding && (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#27272A] px-2 py-0.5 text-[10px] font-medium text-[#FAF8F3] hover:bg-[#3F3F46] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Сохранить ракурс
                </button>
              )}
            </div>

            {adding && (
              <form onSubmit={handleConfirmSave} className="mb-2 flex items-center gap-1.5">
                <input
                  ref={inputRef}
                  type="text"
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  placeholder={cameraMode === 'walk' ? 'Напр. Вид с дивана' : 'Напр. Угол кухни'}
                  maxLength={32}
                  className="flex-1 rounded-lg border border-[#D6D3CB] bg-white px-2 py-1 text-xs text-[#1C1917] outline-none focus:border-[#D97706]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#D97706] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#B45309] transition-colors cursor-pointer"
                >
                  ОК
                </button>
              </form>
            )}

            {customBookmarks.length === 0 ? (
              <p className="px-1.5 py-1 text-[11px] text-[#78716C]">
                Нет сохранённых точек. Наведите камеру и нажмите «Сохранить ракурс».
              </p>
            ) : (
              <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
                {customBookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="group flex items-center justify-between gap-1 rounded-lg bg-[#F4F1EA] px-2 py-1 hover:bg-[#FEF3C7]/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCustomBookmark(bm);
                        setOpen(false);
                      }}
                      className="flex flex-1 items-center gap-1.5 truncate text-left text-[11px] font-medium text-[#1C1917] cursor-pointer"
                    >
                      {bm.mode === 'walk' ? (
                        <Footprints className="w-3 h-3 shrink-0 text-[#B45309]" />
                      ) : (
                        <Camera className="w-3 h-3 shrink-0 text-[#57534E]" />
                      )}
                      <span className="truncate">{bm.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomBookmark(bm.id);
                      }}
                      className="rounded p-1 text-[#78716C] opacity-70 hover:bg-[#FEE2E2] hover:text-[#DC2626] hover:opacity-100 transition-colors cursor-pointer"
                      title="Удалить закладку"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
