import { ChevronDown, ChevronUp, RotateCcw, Search } from 'lucide-react';
import { SpatialLayoutMode, WORK_TYPE_META, WorkType } from '../gallery/types';

interface BottomDockProps {
  topics: string[];
  selectedTopic: string;
  selectedType: WorkType | 'ALL';
  layoutMode: SpatialLayoutMode;
  searchQuery: string;
  visibleCount: number;
  totalCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTopic: (topic: string) => void;
  onSelectType: (type: WorkType | 'ALL') => void;
  onChangeLayout: (mode: SpatialLayoutMode) => void;
  onChangeSearch: (q: string) => void;
  onResetView: () => void;
}

const WORK_TYPES: Array<{ id: WorkType | 'ALL'; label: string }> = [
  { id: 'ALL', label: 'כל הסוגים' },
  { id: 'image', label: WORK_TYPE_META.image.shortLabel },
  { id: 'model3d', label: WORK_TYPE_META.model3d.shortLabel },
  { id: 'video', label: WORK_TYPE_META.video.shortLabel },
  { id: 'document', label: WORK_TYPE_META.document.shortLabel },
  { id: 'audio', label: WORK_TYPE_META.audio.shortLabel },
];

export function BottomDock({
  topics,
  selectedTopic,
  selectedType,
  layoutMode,
  searchQuery,
  visibleCount,
  totalCount,
  collapsed,
  onToggleCollapse,
  onSelectTopic,
  onSelectType,
  onChangeLayout,
  onChangeSearch,
  onResetView,
}: BottomDockProps) {
  return (
    <section
      aria-label="בקרי גלריה"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] flex flex-col items-center pointer-events-none"
    >
      {/* Top-edge collapse toggle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-[#10141E]/95 border border-b-0 border-white/12 rounded-t-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>הצג בקרים (H)</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>הסתר בקרים (H)</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-xl bg-[#0D1119]/95 border border-white/12 p-2.5 sm:p-3 shadow-2xl flex flex-col gap-2">
          {/* Row 1: Topics + Search + Reset */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto gallery-scroll pb-0.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => onSelectTopic('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedTopic === 'ALL'
                    ? 'bg-[#E5A93C] text-[#090B10]'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                כל הנושאים
              </button>
              {topics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => onSelectTopic(topic)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedTopic === topic
                      ? 'bg-[#E5A93C] text-[#090B10]'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label className="relative hidden sm:flex items-center">
                <span className="sr-only">חיפוש עבודה בגלריה</span>
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onChangeSearch(e.target.value)}
                  placeholder="חיפוש עבודה..."
                  className="w-36 sm:w-44 bg-[#151B27] border border-white/10 rounded-lg pr-8 pl-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5A93C]"
                />
              </label>

              <button
                type="button"
                onClick={onResetView}
                title="אפס זווית מצלמה"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">אפס מבט</span>
              </button>
            </div>
          </div>

          {/* Row 2: Types + Spatial Arrangement + Tabular Count */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/8">
            <div className="flex items-center gap-1 overflow-x-auto gallery-scroll flex-1 min-w-0">
              {WORK_TYPES.map((wt) => (
                <button
                  key={wt.id}
                  type="button"
                  onClick={() => onSelectType(wt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedType === wt.id
                      ? 'bg-white text-[#090B10]'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {wt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex md:hidden items-center gap-1">
                {(['constellation', 'helix', 'typeRings'] as SpatialLayoutMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeLayout(m)}
                    className={`px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap shrink-0 ${
                      layoutMode === m ? 'bg-[#E5A93C] text-[#090B10]' : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    {m === 'constellation' ? 'נושאים' : m === 'helix' ? 'ספירלה' : 'טבעות'}
                  </button>
                ))}
              </div>

              <span
                data-testid="visible-works-count"
                className="text-xs text-slate-400 font-mono-tabular whitespace-nowrap shrink-0"
              >
                {visibleCount} / {totalCount}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
